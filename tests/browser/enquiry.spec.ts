import { test, expect } from '@playwright/test';
const complete = async (page: import('@playwright/test').Page) => {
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
test('mobile required fields and validation', async ({page}) => {
  await page.goto('/offerte/');
  await expect(page.getByRole('heading',{name:'Unverbindliche Offerte anfragen'})).toBeVisible();
  await page.getByRole('button',{name:'Unverbindliche Offerte anfragen'}).click();
  expect(await page.locator('#postcode').evaluate((el:HTMLInputElement)=>el.validity.valueMissing)).toBe(true);
});
test('mobile form confirms only on server success (mocked)', async ({page}) => {
  await page.route('**/api/enquiry',route=>route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({reference:'test-only-123'})}));
  await page.goto('/offerte/');
  await complete(page);
  await page.getByRole('button',{name:'Unverbindliche Offerte anfragen'}).click();
  await expect(page.locator('#form-status')).toContainText('test-only-123');
});
test('mobile form handles failed delivery (mocked)', async ({page}) => {
  await page.route('**/api/enquiry',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Unavailable'})}));
  await page.goto('/offerte/');
  await complete(page);
  await page.getByRole('button',{name:'Unverbindliche Offerte anfragen'}).click();
  await expect(page.locator('#form-status')).toContainText('konnte nicht bestätigt werden');
});
test('endpoint refuses requests without private storage', async ({request}) => {
  const r=await request.post('/api/enquiry',{multipart:{postcode:'8003',municipality:'Zürich'}});
  expect(r.status()).toBe(503);
});
