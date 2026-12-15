/** Gartenpflege Zürich Backend · bound Apps Script, V8 runtime. */
const HEADERS = [
  'Referenz', 'Eingangsdatum', 'Name', 'PLZ', 'Gemeinde', 'Gartengrösse',
  'Gewünschte Arbeiten', 'Häufigkeit', 'Kontaktmethode', 'Kontaktdaten',
  'Bemerkungen', 'Datenschutz akzeptiert', 'Status', 'E-Mail-Status'
];
const TAB = 'Anfragen';
const WORKBOOK_TITLE = 'Gartenpflege Abo Zürich – Kundenanfragen';
const SIZE = {under100:'Unter 100 m²', '100-300':'100–300 m²', '301-600':'301–600 m²', over600:'Über 600 m²', unknown:'Unbekannt'};
const TASK = {lawn:'Rasenpflege', hedges:'Hecken schneiden', weeding:'Unkraut entfernen', pruning:'Rückschnitt', leaves:'Laub entfernen', other:'Andere Arbeiten'};
const FREQ = {weekly:'Wöchentlich', biweekly:'Alle zwei Wochen', monthly:'Monatlich', seasonal:'Saisonal', unsure:'Noch offen'};
const METHOD = {email:'E-Mail', phone:'Telefon'};
const STATUS = {pending:'Ausstehend', sending:'In Bearbeitung', failed:'Fehlgeschlagen', sent:'Gesendet'};
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const DEDUPE_WINDOW = DAY;
const GLOBAL_DAY = 55;
const GLOBAL_HOUR = 15;
const CONTACT_DAY = 3;
const LEDGER_KEY = 'RECENT_SUBMISSIONS_V1';

function configureBackend() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book || book.getName() !== WORKBOOK_TITLE) throw new Error('Falsche Arbeitsmappe.');
  checkedSheet_(book);
  const mail = Session.getEffectiveUser().getEmail();
  if (!mail || !validEmail_(mail)) throw new Error('Kein gültiges E-Mail-Konto für Benachrichtigungen.');
  const p = PropertiesService.getScriptProperties();
  const prior = p.getProperty('WORKBOOK_ID');
  if (prior && prior !== book.getId()) throw new Error('Bereits mit anderer Arbeitsmappe verbunden.');
  p.setProperties({
    WORKBOOK_ID: book.getId(), NOTIFY_TO: mail,
    DIGEST_SALT: p.getProperty('DIGEST_SALT') || Utilities.getUuid() + Utilities.getUuid()
  });
  // Also requests and checks MailApp authorization, without sending a test message.
  return { sheetConnected:true, mailAuthorized:MailApp.getRemainingDailyQuota() >= 0 };
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Gartenpflege').addItem(
    'Benachrichtigung für ausgewählte Anfrage erneut senden', 'retrySelectedNotification'
  ).addToUi();
}

function doGet() { return json_({ok:true, service:'gartenpflege-api-v1'}); }

function doPost(e) {
  let data, poc = false;
  try {
    const post = e && e.postData;
    if (!post || typeof post.contents !== 'string' || post.contents.length > 12000) return error_('invalid');
    const type = post.type || '';
    if (/^application\/json(?:\s*;|$)/i.test(type)) {
      data = validate_(JSON.parse(post.contents));
    } else if (/^text\/plain(?:\s*;|$)/i.test(type) && post.contents === 'gartenpflege-poc-synthetic-v1') {
      // Public demo token, not authentication: accept no requester-provided fields.
      // One stable payload uses the existing rate limit and deduplication.
      poc = true;
      data = validate_({
        fullName: 'POC TEST – keine Kundenanfrage', postcode: '8003', municipality: 'Zürich',
        gardenSize: '100-300', tasks: ['lawn'], frequency: 'monthly', contactMethod: 'email',
        contact: 'poc-test@example.invalid', notes: 'Synthetischer Demo-Test ohne Personendaten.',
        privacyAccepted: 'yes', website: ''
      });
    } else {
      return error_('invalid');
    }
    if (!data) return error_('invalid');
  } catch (_) {
    return error_('invalid');
  }
  try {
    const ctx = context_();
    const stored = locked_(() => store_(ctx, data, Date.now()));
    if (!stored.ok) return json_(stored);
    // Storage already succeeded. Notification failures must not turn a saved record into a form failure.
    if (!stored.duplicate) {
      try { deliver_(ctx, stored.reference, false); }
      catch (_) { console.warn('Gartenpflege: notification status requires inspection.'); }
    }
    return json_(poc ? { ...stored, mode: 'poc' } : stored);
  } catch (_) {
    console.error('Gartenpflege: enquiry storage temporarily unavailable.');
    return error_('unavailable');
  }
}

function validate_(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const get = (key, min, max, optional) => {
    const v = raw[key] === undefined && optional ? '' : raw[key];
    if (typeof v !== 'string' || v.length > max * 2 + 20 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) return null;
    const t = v.trim().normalize('NFC');
    return t.length >= min && t.length <= max ? t : null;
  };
  const postcode = get('postcode', 4, 4), municipality = get('municipality', 2, 80);
  const fullName = get('fullName', 2, 120), notes = get('notes', 0, 1000, true);
  const contact = get('contact', 6, 160), method = raw.contactMethod;
  if (!(postcode && /^[1-9]\d{3}$/.test(postcode)) || !municipality || !fullName ||
      /[\r\n]/.test(municipality + fullName) || (raw.website !== undefined && raw.website !== '') ||
      raw.privacyAccepted !== 'yes' || !enum_(SIZE, raw.gardenSize) || !enum_(FREQ, raw.frequency) ||
      !enum_(METHOD, method) || !Array.isArray(raw.tasks) || raw.tasks.length < 1 || raw.tasks.length > 6 ||
      !raw.tasks.every(t => enum_(TASK, t)) || new Set(raw.tasks).size !== raw.tasks.length ||
      notes === null || !contact || (notes.match(/(?:https?:\/\/|www\.)/gi) || []).length > 2) return null;
  const key = method === 'email' ? (validEmail_(contact) && contact.toLowerCase()) : swissPhone_(contact);
  if (!key) return null;
  return {postcode, municipality, fullName, notes, contact:method === 'phone' ? key : contact,
          contactKey:method + ':' + key, gardenSize:raw.gardenSize, frequency:raw.frequency,
          tasks:raw.tasks.slice().sort(), contactMethod:method};
}

function validEmail_(v) {
  if (!/^[a-z0-9_+'-]+(?:\.[a-z0-9_+'-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(v)) return false;
  return v.split('@')[0].length <= 64;
}
function swissPhone_(v) {
  if (!/^\+?[\d ().-]{8,25}$/.test(v)) return null;
  const n = v.replace(/^(\+41|0041)\s*\(0\)/, '$1').replace(/[ ().-]/g, '');
  return /^0[1-9]\d{8}$/.test(n) ? '+41' + n.slice(1) :
    /^(?:\+41|0041)[1-9]\d{8}$/.test(n) ? '+41' + n.slice(-9) : null;
}
function enum_(lookup, key) {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(lookup, key);
}
function cell_(v) {
  // Sheets treats a leading apostrophe as an escape. Protect formula/CSV markers and preserve a phone's plus.
  return /^[\s\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]*[=+\-@'\t\r\n]/u.test(v) ? "'" + v : v;
}

function context_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('WORKBOOK_ID'), to = p.getProperty('NOTIFY_TO'), salt = p.getProperty('DIGEST_SALT');
  if (!id || !to || !salt) throw new Error('Backend not configured.');
  const book = SpreadsheetApp.openById(id);
  return {p, sheet:checkedSheet_(book), to, salt, url:book.getUrl()};
}
function checkedSheet_(book) {
  const sheet = book.getSheetByName(TAB);
  if (!sheet) throw new Error('Anfragen fehlt.');
  const observed = sheet.getRange(1, 1, 1, HEADERS.length).getDisplayValues()[0];
  if (HEADERS.some((h, i) => h !== observed[i])) throw new Error('Unerwartete Spalten in Anfragen.');
  return sheet;
}
function locked_(action) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Lock unavailable.');
  try { return action(); } finally { lock.releaseLock(); }
}
function digest_(salt, value) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, salt + ':' + value, Utilities.Charset.UTF_8
  )).replace(/=+$/, '');
}
function findRow_(sheet, ref) {
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const cell = sheet.getRange(2, 1, last - 1, 1).createTextFinder(ref).matchEntireCell(true).findNext();
  return cell ? cell.getRow() : 0;
}
function store_(ctx, data, now) {
  // Compact durable 24h ledger. Entries use fingerprints, never raw names, contacts or notes.
  const fingerprint = digest_(ctx.salt, JSON.stringify([
    data.postcode, data.municipality, data.fullName, data.notes, data.contactKey,
    data.gardenSize, data.frequency, data.tasks
  ]));
  const contact = digest_(ctx.salt, data.contactKey).slice(0, 22);
  const ledger = JSON.parse(ctx.p.getProperty(LEDGER_KEY) || '[]')
    .filter(entry => entry[0] > now - Math.max(DAY, DEDUPE_WINDOW));
  let entry = ledger.find(v => v[1] === fingerprint && v[0] > now - DEDUPE_WINDOW);
  if (entry) {
    // An interrupted write can be safely retried without appending twice.
    const prior = findRow_(ctx.sheet, entry[3]);
    if (prior) return {ok:true, reference:entry[3], duplicate:true};
  } else {
    if (ledger.length >= GLOBAL_DAY ||
        ledger.filter(v => v[0] > now - HOUR).length >= GLOBAL_HOUR ||
        ledger.filter(v => v[2] === contact).length >= CONTACT_DAY) return {ok:false, code:'rate_limited'};
    const day = Utilities.formatDate(new Date(now), 'Europe/Zurich', 'yyyyMMdd');
    const ref = 'GP-' + day + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16).toUpperCase();
    entry = [now, fingerprint, contact, ref];
    ledger.push(entry);
  }
  // Reserve before writing so a commit followed by a timed-out HTTP response cannot create another row.
  ctx.p.setProperty(LEDGER_KEY, JSON.stringify(ledger));
  const idx = ctx.sheet.getLastRow() + 1;
  if (idx > ctx.sheet.getMaxRows()) ctx.sheet.insertRowsAfter(ctx.sheet.getMaxRows(), 100);
  ctx.sheet.getRange(idx, 1, 1, 14).setValues([[
    entry[3], new Date(now), cell_(data.fullName), data.postcode, cell_(data.municipality),
    SIZE[data.gardenSize], data.tasks.map(t => TASK[t]).join(', '), FREQ[data.frequency],
    METHOD[data.contactMethod], cell_(data.contact), cell_(data.notes), 'Ja', 'Neu', STATUS.pending
  ]]);
  SpreadsheetApp.flush();
  return {ok:true, reference:entry[3]};
}

function deliver_(ctx, ref, retry) {
  const row = locked_(() => {
    const idx = findRow_(ctx.sheet, ref);
    if (!idx) return null;
    const values = ctx.sheet.getRange(idx, 1, 1, 14).getDisplayValues()[0];
    const current = values[13];
    if (current !== STATUS.pending && !(retry && current === STATUS.failed)) return null;
    ctx.sheet.getRange(idx, 14).setValue(STATUS.sending);
    SpreadsheetApp.flush();
    return values;
  });
  if (!row) return false;
  let sent = false;
  try {
    if (MailApp.getRemainingDailyQuota() > 0) {
      const body = [
        'Neue Gartenpflege-Anfrage: ' + ref, '',
        'Ort: ' + row[3] + ' ' + row[4], 'Gartengrösse: ' + row[5],
        'Arbeiten: ' + row[6], 'Häufigkeit: ' + row[7], 'Kontaktmethode: ' + row[8], '',
        'Kontaktdaten und Bemerkungen in der privaten Tabelle:',
        ctx.url + '#gid=' + ctx.sheet.getSheetId()
      ].join('\n');
      MailApp.sendEmail({to:ctx.to, subject:'Gartenpflege Zürich: Anfrage ' + ref, body});
      sent = true;
    }
  } catch (_) {
    console.warn('Gartenpflege: MailApp did not confirm sending.');
  }
  locked_(() => {
    const idx = findRow_(ctx.sheet, ref);
    if (idx && ctx.sheet.getRange(idx, 14).getDisplayValue() === STATUS.sending) {
      ctx.sheet.getRange(idx, 14).setValue(sent ? STATUS.sent : STATUS.failed);
      SpreadsheetApp.flush();
    }
  });
  return sent;
}
function retrySelectedNotification() {
  const ctx = context_();
  const active = SpreadsheetApp.getActiveRange();
  if (!active || active.getSheet().getSheetId() !== ctx.sheet.getSheetId() ||
      active.getSheet().getParent().getId() !== ctx.sheet.getParent().getId() ||
      active.getNumRows() !== 1 || active.getRow() < 2) throw new Error('Eine einzelne Anfrage auswählen.');
  const ref = ctx.sheet.getRange(active.getRow(), 1).getDisplayValue();
  if (!/^GP-\d{8}-[A-F0-9]{16}$/.test(ref)) throw new Error('Ungültige Referenz.');
  const sent = deliver_(ctx, ref, true);
  ctx.sheet.getParent().toast(sent ? 'Benachrichtigung gesendet.' : 'Nicht gesendet: Bitte E-Mail-Status prüfen.', 'Gartenpflege');
}
function error_(code) { return json_({ok:false, code}); }
function json_(v) { return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON); }
