import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const origin = 'https://gartenpflege-abo-zuerich.ch';
const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'dist-pages-poc');
const tmp = mkdtempSync(join(tmpdir(), 'gartenpflege-poc-'));

const read = (path) => readFileSync(join(root, path), 'utf8');
function write(path, content) {
  const destination = join(tmp, path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, content);
}
function replace(source, search, replacement) {
  assert(source.includes(search), String(search) + ' missing from source');
  return source.replace(search, replacement);
}
function page(title, description, path, content) {
  return [
    '---',
    "import Base from '../layouts/Base.astro';",
    '---',
    '<Base title=' + JSON.stringify(title) + ' description=' + JSON.stringify(description) + ' path=' + JSON.stringify(path) + '>',
    '<section class="page-hero"><div class="shell"><h1>' + title.split(' | ')[0] + '</h1></div></section>',
    '<section><div class="shell text-width">' + content + '</div></section>',
    '</Base>',
    ''
  ].join('\n');
}

try {
  symlinkSync(join(root, 'node_modules'), join(tmp, 'node_modules'), 'dir');
  write('package.json', read('package.json'));
  write('astro.config.mjs', "import { defineConfig } from 'astro/config';\nexport default defineConfig({site: '" + origin + "', output: 'static', trailingSlash: 'always'});\n");
  for (const asset of ['favicon.svg', 'garden-hero.svg']) write('public/' + asset, read('public/' + asset));
  write('public/robots.txt', 'User-agent: *\nDisallow: /\n');
  write('public/.nojekyll', '');

  // Copy presentation only. Never import or copy production config, private email,
  // enquiry routes, Apps Script source, analytics modules or integration metadata.
  let base = read('src/layouts/Base.astro');
  const frontmatterEnd = base.indexOf('\n---', 4);
  assert(frontmatterEnd > 4);
  base = [
    '---',
    'interface Props { title: string; description: string; path?: string; }',
    'const { title, description, path = Astro.url.pathname } = Astro.props;',
    'const canonical = new URL(path, ' + JSON.stringify(origin) + ').href;',
    '---'
  ].join('\n') + base.slice(frontmatterEnd + 4);
  base = replace(base, "{live ? 'index,follow,max-image-preview:large' : 'noindex,nofollow,noarchive'}", '"noindex,nofollow,noarchive"');
  base = base.split('\n').filter((line) => !line.includes('application/ld+json')).join('\n');
  base = base.replace('---\ninterface Props', "---\nimport Analytics from '../components/Analytics.astro';\ninterface Props");
  base = replace(base, '{analyticsEnabled && <button type="button" class="button" data-analytics-settings>Statistik-Einstellungen</button>}', '<button hidden type="button" class="button" data-analytics-settings>Statistik-Einstellungen</button>');
  const notice = base.split('\n').find(line => line.includes('!live && <div class="notice"'));
  if (!notice) throw new Error('Expected production preview banner not found');
  base = replace(base, notice, '  <div class="notice" role="note"><div class="shell"><strong>Proof of Concept (Machbarkeitsdemo):</strong> Diese Website zeigt einen Entwurf. Sie sendet auf Wunsch nur fest vorgegebene Testdaten. Wir nehmen keine Kundenanfragen an und vermitteln keine Leistungen.</div></div>');
  base = replace(base, 'Unabhängiges Anfrageprojekt, kein eigener Gartenbaubetrieb.', 'Unverbindliche Demo ohne Anfrageannahme.');
  base = base.replaceAll('Offerte anfragen</a>', 'Offertanfrage (Demo)</a>').replaceAll('>Anfrage</a>', '>Anfrage (Demo)</a>');
  write('src/layouts/Base.astro', base);
  const measurementId = 'G-SL0ZSP1CKB';
  let analytics = replace(read('src/components/Analytics.astro'), "import { analyticsMeasurementId } from '../lib/production';\nconst id = analyticsMeasurementId(Astro.url);", 'const id = ' + JSON.stringify(measurementId) + ';');
  analytics = replace(analytics, 'Die Anfragefunktion funktioniert auch ohne Statistik.', 'Sie können diese Demo auch ohne Statistik ansehen.');
  write('src/components/Analytics.astro', analytics);
  let client = replace(read('src/lib/analytics-client.ts'), '  const win = window as unknown as GoogleWindow;', "  for (const el of document.querySelectorAll<HTMLElement>('[data-analytics-settings]')) el.hidden = false;\n  const win = window as unknown as GoogleWindow;");
  client = client.split('\n').filter((line) => !line.includes("else if (link.protocol")).join('\n');
  client = replace(client, 'gartenpflege-statistik-v1', 'gartenpflege-poc-statistik-v1');
  client = replace(client, "'page_view' | 'quote_cta_click' | 'form_start' | 'generate_lead' | 'form_error' | 'click_email' | 'click_phone'", "'page_view' | 'quote_cta_click' | 'poc_test_submit'");
  client = replace(client, "['page_view', 'quote_cta_click', 'form_start', 'generate_lead', 'form_error', 'click_email', 'click_phone']", "['page_view', 'quote_cta_click', 'poc_test_submit']");
  write('src/lib/analytics-client.ts', client);
  write('src/lib/poc-test-enquiry.ts', read('poc/test-enquiry.ts'));

  for (const name of ['index', 'leistungen', 'kosten']) {
    let source = read('src/pages/' + name + '.astro');
    source = source.replaceAll('>Unverbindliche Offerte anfragen</a>', '>Anfrage-Demo ansehen</a>');
    if (name === 'index') {
      source = replace(source, "import { productionReady } from '../lib/production';\nconst live = productionReady(Astro.url);", 'const live: boolean = false;');
    }
    write('src/pages/' + name + '.astro', source);
  }
  write('src/pages/offerte.astro', page('Offertanfrage: Demo | Gartenpflege Abo Zürich', 'Interaktive Demo mit fest vorgegebenen Beispieldaten, ohne Kundenanfragen.', '/offerte/', [
    '<p class="status"><strong>Nur ein Test:</strong> Hier können Sie keine eigenen Angaben eingeben. Gesendet werden ausschliesslich die festen Beispieldaten unten, ergänzt um künstliche Kontaktdaten.</p>',
    '<div class="form"><h2>So könnte eine Anfrage aussehen</h2>',
    '<dl><dt>Gemeinde</dt><dd>Zürich (Beispiel)</dd><dt>Gartenfläche</dt><dd>100–300 m² (Beispiel)</dd>',
    '<dt>Gewünschte Arbeiten</dt><dd>Rasenpflege und Hecken schneiden (Beispiel)</dd>',
    '<dt>Häufigkeit</dt><dd>Monatlich (Beispiel)</dd></dl>',
    '<button type="button" class="button" id="poc-submit" disabled>Synthetische Testanfrage senden</button><p id="poc-status" role="status" aria-live="polite">Der Test ist nur auf der offiziellen Demo-Domain verfügbar.</p></div>','<script>import "../lib/poc-test-enquiry";</script>'
  ].join('\n')));
  write('src/pages/datenschutz.astro', page('Datenschutz | Gartenpflege Abo Zürich', 'Datenschutz für die nicht interaktive Machbarkeitsdemo.', '/datenschutz/', [
    '<p>Diese statische Demo enthält kein aktives Kundenformular. Sie akzeptiert keine Kundendaten und vermittelt keine Anfragen. Die Demo-Schaltfläche sendet feste Beispieldaten ohne Personenbezug an Google Apps Script. Ein erfolgreich gespeicherter Test wird in einer privaten Google-Tabelle als synthetisch gekennzeichnet und kann eine interne Testbenachrichtigung auslösen.</p>',
    '<p id="statistik">Nur auf gartenpflege-abo-zuerich.ch und erst nach Ihrer ausdrücklichen Zustimmung lädt die Demo Google Analytics 4 zur Messung von Seitenaufrufen, Klicks und bestätigten synthetischen Tests. Synthetische Tests werden getrennt von echten Anfragen erfasst. Die Messung kann Cookies sowie technische Browser- und Nutzungsdaten verwenden. Wir übermitteln keine Kontaktdaten und keine Freitexte. Sie können die Einwilligung über <button hidden type="button" data-analytics-settings>Statistik-Einstellungen</button> jederzeit widerrufen. Sie können die Demo auch ohne Statistik ansehen.</p>',
    '<p>Die Demo wird über GitHub Pages bereitgestellt. Zur technischen Auslieferung können Verbindungsdaten wie IP-Adresse und Zeitpunkt verarbeitet werden. Informationen zum Hosting-Anbieter finden Sie in der <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">Datenschutzerklärung von GitHub</a>.</p>'
  ].join('\n')));
  write('src/pages/impressum.astro', page('Impressum | Gartenpflege Abo Zürich', 'Status und Zweck der nicht interaktiven Machbarkeitsdemo.', '/impressum/', [
    '<p>Gartenpflege Abo Zürich ist hier als Machbarkeitsdemo für eine mögliche spätere Website zu sehen. Diese Demo sendet nur feste Beispieldaten zur Prüfung der Technik. Sie nimmt keine Kundenanfragen entgegen, vermittelt keine Gartenpflege und bietet keine Buchungsmöglichkeit.</p>',
    '<p>Angaben für einen späteren produktiven Betrieb sind noch nicht freigegeben.</p>'
  ].join('\n')));

  execFileSync(process.execPath, [join(root, 'node_modules/astro/astro.js'), 'build'], {
    cwd: tmp, stdio: 'inherit', env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' }
  });
  const built = join(tmp, 'dist');
  const pages = ['', 'leistungen/', 'kosten/', 'offerte/', 'datenschutz/', 'impressum/'];
  for (const path of pages) {
    const html = readFileSync(join(built, path, 'index.html'), 'utf8');
    assert(html.includes('name="robots" content="noindex,nofollow,noarchive"'), path);
    assert(html.includes('rel="canonical" href="' + origin + '/' + path + '"'), path + ': ' + (html.match(/<link rel="canonical"[^>]+>/g)?.[0] ?? 'no canonical'));
    assert(html.includes('Proof of Concept (Machbarkeitsdemo)'), path);
  }
  const artifacts = readdirSync(built, { recursive: true, withFileTypes: true });
  for (const entry of artifacts) {
    if (!entry.isFile()) continue;
    const content = readFileSync(join(entry.parentPath, entry.name), 'utf8');
    const htmlOnly = content.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    const expectedBackend = 'https://script.google.com/macros/s/AKfycbzvns-kxu-wuKob1HVXQL09rSIK_XXa5_-Z8reYHVCw08JibuBLFJRJ6SA8uX8NNo3c/exec';
    assert.doesNotMatch(content.replaceAll(expectedBackend, ''), /script\.google(?:usercontent)?\.com|docs\.google\.com\/spreadsheets|\/api\/enquiry|generate_lead|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    assert.doesNotMatch(htmlOnly, /<form\b|<(?:input|select|textarea)\b|mailto:|tel:|script\.google(?:usercontent)?\.com|docs\.google\.com\/spreadsheets|\/api\/enquiry|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  }
  assert.equal(readFileSync(join(built, 'robots.txt'), 'utf8'), 'User-agent: *\nDisallow: /\n');
  for (const path of ['api', 'sitemap.xml', 'llms.txt', 'apps-script']) assert(!existsSync(join(built, path)), path);
  rmSync(output, { recursive: true, force: true });
  cpSync(built, output, { recursive: true });
  console.log('Verified six noindex/canonical static routes; no customer forms, API routes, real lead events, or public contact details.');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
