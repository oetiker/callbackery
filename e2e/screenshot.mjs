// Write docs/screenshot.png, the image at the top of the README: the user
// manager after a login, in the test application of server.pl.
//
// Usage, in e2e/ after 'pnpm run build': node screenshot.mjs
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const port = Number(process.env.E2E_PORT || 3999);
const server = spawn('perl', ['server.pl', String(port)], { stdio: 'ignore' });
try {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 560 } });
  for (let i = 0; ; i += 1) {
    try {
      await page.goto(`http://127.0.0.1:${port}/`);
      break;
    } catch (e) {
      if (i > 50) throw e;
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  await page.locator('input[name="cbUsername"]').fill('e2e');
  await page.locator('input[name="cbPassword"]').fill('e2e-password');
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByText('e2e', { exact: true }).waitFor();
  await page.screenshot({ path: '../docs/screenshot.png' });
  await browser.close();
} finally {
  server.kill();
}
