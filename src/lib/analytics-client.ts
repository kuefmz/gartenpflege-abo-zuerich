type EventName = 'page_view' | 'quote_cta_click' | 'form_start' | 'generate_lead' | 'form_error' | 'click_email' | 'click_phone';
const allowed = new Set<EventName>(['page_view', 'quote_cta_click', 'form_start', 'generate_lead', 'form_error', 'click_email', 'click_phone']);
const storageKey = 'gartenpflege-statistik-v1';
type GoogleWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [key: `ga-disable-${string}`]: boolean;
};

export function enableAnalytics() {
  const pref = document.querySelector<HTMLElement>('#analytics-preferences[data-id]');
  const id = pref?.dataset.id;
  if (!pref || !id || !/^G-[A-Z0-9]+$/.test(id) || location.origin !== 'https://gartenpflege-abo-zuerich.ch') return;

  const win = window as unknown as GoogleWindow;
  const disable = `ga-disable-${id}` as const;
  const canonical = document.querySelector<HTMLLinkElement>('link[rel=canonical]');
  const pageLocation = canonical?.href || location.origin + location.pathname;
  let granted = false;
  let initialized = false;

  function track(name: EventName) {
    if (!granted || !allowed.has(name)) return;
    win.gtag?.('event', name, { page_location: pageLocation, page_referrer: '', send_to: id });
  }

  function allow() {
    granted = true;
    win[disable] = false;
    if (!initialized) {
      initialized = true;
      win.dataLayer ??= [];
      win.gtag = function () { win.dataLayer!.push(arguments); };
      win.gtag('js', new Date());
      win.gtag('config', id, {
        send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
        page_location: pageLocation, page_referrer: '', cookie_domain: 'none'
      });
      const script = document.createElement('script');
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id!);
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      document.head.append(script);
    }
    track('page_view');
  }

  function deny() {
    granted = false;
    win[disable] = true;
    for (const item of document.cookie.split(';')) {
      const name = item.split('=', 1)[0].trim();
      if (name === '_ga' || name.startsWith('_ga_')) {
        document.cookie = name + '=; Max-Age=0; Path=/; SameSite=Lax; Secure';
        document.cookie = name + '=; Max-Age=0; Path=/; Domain=' + location.hostname + '; SameSite=Lax; Secure';
      }
    }
  }

  function save(value: 'yes' | 'no') {
    try { localStorage.setItem(storageKey, value); } catch { /* allow a choice for this page */ }
    pref!.hidden = true;
  }

  let saved: string | null = null;
  try { saved = localStorage.getItem(storageKey); } catch { /* default to no measurement */ }
  if (saved === 'yes') allow();
  else if (saved === 'no') deny();
  else { deny(); pref.hidden = false; }

  pref.querySelector('[data-analytics-accept]')?.addEventListener('click', () => {
    save('yes');
    if (!granted) allow();
  });
  pref.querySelector('[data-analytics-reject]')?.addEventListener('click', () => {
    const wasGranted = granted;
    deny();
    save('no');
    // Unload an already initialized tag on withdrawal; next load never requests it.
    if (wasGranted) location.reload();
  });
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('[data-analytics-settings]')) { pref.hidden = false; return; }
    const link = event.target.closest<HTMLAnchorElement>('a[href]');
    if (!link) return;
    if (link.href === location.origin + '/offerte/') track('quote_cta_click');
    else if (link.protocol === 'mailto:') track('click_email');
    else if (link.protocol === 'tel:') track('click_phone');
  });
  document.addEventListener('garden:analytics', (event) => {
    const name = (event as CustomEvent<unknown>).detail;
    if (typeof name === 'string' && allowed.has(name as EventName)) track(name as EventName);
  });
}
