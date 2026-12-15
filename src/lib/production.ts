import { articles } from './articles';
export const siteOrigin = 'https://gartenpflege-abo-zuerich.ch';
export const publicPaths = ['/', '/leistungen/', '/kosten/', '/offerte/', '/datenschutz/', '/impressum/', '/gartenpflege-kalender/', '/gartenunterhalt-kosten/', '/rasenpflege/', '/en/', '/blog/', '/en/blog/', ...articles.flatMap(a=>['/blog/'+a[0]+'/', '/en/blog/'+a[0]+'/'])];

// Fill only with operator-confirmed information, and leave launchApproved false
// until the production-path storage and notification checks pass.
export const release = {
  launchApproved: true as boolean,
  // Review legal operator disclosures and whether form-only contact is sufficient before enabling.
  legalReviewApproved: false as boolean,
  operator: { name: 'Gartenpflege Zürich', retention: 'Anfragedaten werden nur so lange aufbewahrt, wie dies zur Bearbeitung und zur Erfüllung gesetzlicher Pflichten erforderlich ist.' },
  appsScriptUrl: 'https://script.google.com/macros/s/AKfycbzvns-kxu-wuKob1HVXQL09rSIK_XXa5_-Z8reYHVCw08JibuBLFJRJ6SA8uX8NNo3c/exec',
  analyticsId: 'G-SL0ZSP1CKB'
};

export function appsScriptEndpoint(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.origin === 'https://script.google.com' && !url.username && !url.password &&
      /^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname) && !url.search && !url.hash ? url : null;
  } catch {
    return null;
  }
}

export function publicSite(url: URL) { return url.origin === siteOrigin; }

export function productionReady(url: URL) {
  const { name, retention } = release.operator;
  return url.origin === siteOrigin && release.launchApproved && Boolean(
    name.trim() && retention.trim() && appsScriptEndpoint(release.appsScriptUrl)
  );
}

export function analyticsMeasurementId(url: URL) {
  return productionReady(url) && /^G-[A-Z0-9]+$/.test(release.analyticsId) ? release.analyticsId : '';
}
