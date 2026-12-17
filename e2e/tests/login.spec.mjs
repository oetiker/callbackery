import { test, expect } from '@playwright/test';

// server.pl creates the user e2e with the password e2e-password and the
// admin right, and configures one plugin, the user manager on the tab Users.

// The tab label. qooxdoo measures label text in a hidden helper div, so a
// plain getByText('Users') can find that div as well.
const usersTab = (page) => page.locator('[qxclass="qx.ui.basic.Label"]')
  .filter({ hasText: /^Users$/ });

test('the login screen renders', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('input[name="cbUsername"]')).toBeVisible();
  await expect(page.locator('input[name="cbPassword"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
});

// The release line names the company only when one is configured; the
// server config has one, so the test answers getBaseConfig without it.
const withoutCompany = async (page, patch) => {
  await page.route(/QX-JSON-RPC/, async (route) => {
    if (!(route.request().postData() || '').includes('"getBaseConfig"')) {
      return route.continue();
    }
    const response = await route.fetch();
    const body = await response.json();
    Object.assign(body.result, patch);
    return route.fulfill({ response, json: body });
  });
};

const releaseLine = (page) => page.locator('[qxclass="qx.ui.basic.Label"]')
  .filter({ hasText: /^release / });

test('the release line names the company', async ({ page }) => {
  await page.goto('/');
  await expect(releaseLine(page)).toContainText(/ by CallBackery$/);
});

for (const [name, patch] of [
  ['no company name', { company_name: '' }],
  ['hide_company set', { hide_company: true }],
]) {
  test(`the release line has no "by" with ${name}`, async ({ page }) => {
    await withoutCompany(page, patch);
    await page.goto('/');
    await expect(releaseLine(page)).toHaveText(/^release \S+, .+$/);
    await expect(releaseLine(page)).not.toContainText(/ by |undefined/);
  });
}

test('a wrong password keeps the login screen', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[name="cbUsername"]').fill('e2e');
  await page.locator('input[name="cbPassword"]').fill('wrong');
  const answer = page.waitForResponse((r) => r.url().includes('/QX-JSON-RPC')
    && (r.request().postData() || '').includes('"login"'));
  await page.getByRole('button', { name: 'Login' }).click();
  await answer;
  await expect(page.locator('input[name="cbPassword"]')).toBeVisible();
  await expect(usersTab(page)).toHaveCount(0);
});

test('logging in shows the user manager', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[name="cbUsername"]').fill('e2e');
  await page.locator('input[name="cbPassword"]').fill('e2e-password');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page.locator('input[name="cbPassword"]')).toBeHidden();
  await expect(usersTab(page)).toBeVisible();
  await expect(page.getByText('e2e', { exact: true })).toBeVisible();
});
