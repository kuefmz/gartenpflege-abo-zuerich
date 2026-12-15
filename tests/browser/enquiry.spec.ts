import { test, expect, type Page } from '@playwright/test';
async function openFormFixture(page: Page) {
  // Enable the UI in a browser fixture only. The real server remains gated.
  await page.route('**/offerte/', async (route) => {
    const response = await route.fetch();
    const html = (await response.text())
      .replace('data-enabled="false"', 'data-enabled="true"').replace(/ disabled(?=[ >])/g, '');
    await route.fulfill({ response, body: html });
  });
  await page.goto('/offerte/');
  await expect(page.locator('#postcode')).toBeEnabled();
}
const complete = async (page: Page) => {
  await page.locator('#postcode').fill('8003');
  await page.locator('#municipality').fill('Zürich');
  await page.locator('#gardenSize').selectOption('100-300');
  await page.locator('input[name="tasks"][value="lawn"]').check();
  await page.locator('#frequency').selectOption('monthly');
  await page.locator('#fullName').fill('Test Person');
  await page.locator('#contactMethod').selectOption('email');
  await page.locator('#contact').fill('test@example.org');
  await page.locator('input[name="privacyAccepted"]').check();
};
const button = (page: Page) => page.getByRole('button', { name: 'Unverbindliche Offerte anfragen' });
test('empty fields do not submit', async ({ page }) => {
  await openFormFixture(page);
  await expect(page.getByRole('heading', { name: 'Unverbindliche Offerte anfragen' })).toBeVisible();
  await button(page).click();
  expect(await page.locator('#postcode').evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true);
});
test('confirmed storage displays reference and emits one event (mocked)', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('garden:analytics', (event) => {
      const detail = (event as CustomEvent<string>).detail;
      sessionStorage.setItem(detail, String(Number(sessionStorage.getItem(detail) || 0) + 1));
    });
  });
  await page.route('https://script.google.com/macros/s/**/exec', async (route) => {
    // Briefly keep the request pending to observe the loading state.
    await new Promise((resolve) => setTimeout(resolve, 250));
    await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, status: 201, json: { ok: true, reference: 'test-only-123', duplicate: false } });
  });
  await openFormFixture(page);
  await complete(page);
  await button(page).click();
  await expect(page.getByRole('button', { name: 'Wird gesendet …' })).toBeDisabled();
  await expect(page.locator('#form-status')).toContainText('test-only-123');
  expect(await page.evaluate(() => sessionStorage.getItem('generate_lead'))).toBe('1');
});
test('storage not confirmed if upstream response is malformed (mocked)', async ({ page }) => {
  await page.route('https://script.google.com/macros/s/**/exec', route => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, status: 200, json: { reference: 'never-render-this' } }));
  await openFormFixture(page);
  await complete(page);
  await button(page).click();
  await expect(page.locator('#form-status')).toContainText('konnte nicht bestätigt werden');
});
test('duplicate response displays reference without new lead event (mocked)', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('garden:analytics', (event) => {
      if ((event as CustomEvent<string>).detail === 'generate_lead') sessionStorage.setItem('lead', '1');
    });
  });
  await page.route('https://script.google.com/macros/s/**/exec', route => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, status: 200, json: { ok: true, duplicate: true, reference: 'test-duplicate' } }));
  await openFormFixture(page);
  await complete(page);
  await button(page).click();
  await expect(page.locator('#form-status')).toContainText('bereits gespeichert');
  expect(await page.evaluate(() => sessionStorage.getItem('lead'))).toBeNull();
});
test('preview form is disabled and the endpoint rejects submissions', async ({ page, request, baseURL }) => {
  await page.goto('/offerte/');
  await expect(button(page)).toBeDisabled();
  const response = await request.post('/api/enquiry/', { headers: { Origin: baseURL! }, multipart: { postcode: '8003', municipality: 'Zürich' } });
  expect(response.status()).toBe(503);
});
test('all preview pages render without console errors and every internal nav link works', async ({ page }) => {
  const errors: string[] = [];
  const paths = ['/', '/leistungen/', '/kosten/', '/offerte/', '/datenschutz/', '/impressum/'];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  for (const path of paths) {
    const response = await page.goto(path);
    expect(response?.ok()).toBe(true);
    expect(response?.headers()['x-robots-tag']).toContain('noindex');
    await expect(page.locator('head meta[name=robots]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('head link[rel=canonical]')).toHaveAttribute('href', 'https://gartenpflege-abo-zuerich.ch' + path);
    await expect(page.locator('main h1')).toHaveCount(1);
    expect(await page.locator('header a[href^="/"], footer a[href^="/"]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('href')))).toEqual(expect.arrayContaining(['/leistungen/', '/kosten/', '/offerte/', '/datenschutz/', '/impressum/']));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});
