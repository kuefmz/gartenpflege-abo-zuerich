import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const apex = 'https://gartenpflege-abo-zuerich.ch';
const endpoint = 'https://script.google.com/macros/s/AKfycbzvns-kxu-wuKob1HVXQL09rSIK_XXa5_-Z8reYHVCw08JibuBLFJRJ6SA8uX8NNo3c/exec';
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, headless: true });
const routes = ['', 'leistungen/', 'kosten/', 'offerte/', 'datenschutz/', 'impressum/'];

try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const page = await browser.newPage({ viewport });
    let tagRequests = 0;
    let payloads = 0;
    let success = false;
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.route(apex + '/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (routes.includes(path.slice(1))) {
        return route.fulfill({ contentType: 'text/html', body: readFileSync('dist-pages-poc' + path + 'index.html') });
      }
      if (!/^\/(?:_astro\/[^/]+\.css|favicon\.svg|garden-hero\.svg)$/.test(path)) return route.fulfill({ status: 404 });
      return route.fulfill({ contentType: path.endsWith('.css') ? 'text/css' : 'image/svg+xml', body: readFileSync('dist-pages-poc' + path) });
    });
    await page.route('https://www.googletagmanager.com/**', (route) => {
      tagRequests++;
      return route.fulfill({ body: '', contentType: 'application/javascript' });
    });
    await page.route(endpoint, (route) => {
      assert.equal(route.request().method(), 'POST');
      assert.match(route.request().headers()['content-type'], /^text\/plain/);
      assert.equal(route.request().postData(), 'gartenpflege-poc-synthetic-v1');
      payloads++;
      return route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: success
          ? { ok: true, mode: 'poc', reference: 'GP-20261215-0123456789ABCDEF' }
          : { ok: false, code: 'invalid' }
      });
    });
    for (const path of routes) {
      const response = await page.goto(apex + '/' + path);
      assert(response?.ok());
      assert.equal(await page.locator('main h1').count(), 1);
      assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex,nofollow,noarchive');
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), apex + '/' + path);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    }
    await page.goto(apex + '/offerte/?contact=fixture%40invalid.example');
    assert.equal(await page.locator('form,input,textarea,select').count(), 0);
    assert.equal(tagRequests, 0);
    await page.getByText('Nur notwendige Einstellungen', { exact: true }).click();
    await page.locator('#poc-submit').click();
    await page.getByText('Die Speicherung des Tests wurde nicht bestätigt.', { exact: true }).waitFor();
    assert.equal(payloads, 1);
    assert.equal(tagRequests, 0);
    await page.getByText('Statistik-Einstellungen', { exact: true }).click();
    await page.getByText('Statistik erlauben', { exact: true }).click();
    await page.waitForLoadState('networkidle');
    assert.equal(tagRequests, 1);
    success = true;
    await page.locator('#poc-submit').click();
    await page.getByText('Test gespeichert. Referenz: GP-20261215-0123456789ABCDEF', { exact: true }).waitFor();
    assert.equal(payloads, 2);
    const layer = await page.evaluate(() => window.dataLayer.map((argumentsObject) => Array.from(argumentsObject)));
    assert.equal(layer.filter(([cmd, name]) => cmd === 'event' && name === 'poc_test_submit').length, 1);
    assert(!JSON.stringify(layer).includes('fixture'));
    assert(!JSON.stringify(layer).includes('GP-20261215'));
    assert(!JSON.stringify(layer).includes('generate_lead'));
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Passed mobile and desktop browser fixture: all six routes, zero customer inputs, fixed marker, declined/accepted analytics, no false receipt and no personal data or real-lead event in analytics.');
} finally {
  await browser.close();
}
