import { test, expect } from '@playwright/test';

// The theme hooks of callbackery.util.ThemeHook, run in the compiled test
// application. The login screen is enough: the classes and the root
// blocker exist from the start.

const appReady = async (page) => {
  await page.goto('/');
  await expect(page.locator('input[name="cbUsername"]')).toBeVisible();
};

test('isTranslucent tells translucent colours from opaque ones', async ({ page }) => {
  await appReady(page);
  const cases = [
    ['#abc', false],
    ['#abcd', true],
    ['#abcf', false],
    ['#aabbcc', false],
    ['#aabbcc80', true],
    ['#aabbccff', false],
    ['rgb(1, 2, 3)', false],
    ['rgba(1, 2, 3, 1)', false],
    ['rgba(1, 2, 3, 0.5)', true],
    ['rgba(1,2,3,0)', true],
    ['rgb(1 2 3 / 0.5)', true],
    ['rgb(1 2 3 / 1)', false],
    ['rgb(1 2 3 / 50%)', true],
    ['rgb(1 2 3 / 100%)', false],
    ['hsl(120, 50%, 50%)', false],
    ['hsla(120, 50%, 50%, 0.3)', true],
    ['hsla(120, 50%, 50%, 1)', false],
    ['transparent', true],
    ['red', false],
  ];
  const got = await page.evaluate((cases) => cases.map(
    ([c]) => [c, callbackery.util.ThemeHook.isTranslucent(c)]), cases);
  expect(got).toEqual(cases);
});

// A qooxdoo colour theme only takes named colours, hex forms and
// comma-separated rgb()/rgba(), so only those go through a theme here.
test('colorHasAlpha reads the colour from the theme', async ({ page }) => {
  await appReady(page);
  const cases = [
    ['#abc', false],
    ['#abcd', true],
    ['#aabbcc', false],
    ['#aabbcc80', true],
    ['#aabbccff', false],
    ['rgb(1, 2, 3)', false],
    ['rgba(1, 2, 3, 1)', false],
    ['rgba(1, 2, 3, 0.5)', true],
    ['transparent', true],
    ['red', false],
  ];
  const got = await page.evaluate((cases) => {
    const colors = {};
    cases.forEach(([c], i) => { colors['cb-test-' + i] = c; });
    const mgr = qx.theme.manager.Color.getInstance();
    qx.Theme.define('cbe2e.test.AlphaColors', { extend: mgr.getTheme(), colors });
    mgr.setTheme(cbe2e.test.AlphaColors);
    return cases.map(([c], i) => [c, callbackery.util.ThemeHook.colorHasAlpha('cb-test-' + i)]);
  }, cases);
  expect(got).toEqual(cases);
});

test('a colour theme switch alone updates the blocker', async ({ page }) => {
  await appReady(page);
  const got = await page.evaluate(() => {
    const mgr = qx.theme.manager.Color.getInstance();
    const root = qx.core.Init.getApplication().getRoot();
    const read = () => [
      root.getBlocker().getBlockerElement().getStyle('backgroundColor'),
      root.getBlockerOpacity(),
    ];
    const base = mgr.getTheme();
    const before = read();
    qx.Theme.define('cbe2e.test.BlockerA', { extend: base, colors: { 'cb-blocker': '#123456' } });
    qx.Theme.define('cbe2e.test.BlockerB', { extend: base, colors: { 'cb-blocker': 'rgba(1, 2, 3, 0.5)' } });
    mgr.setTheme(cbe2e.test.BlockerA);
    const a = read();
    mgr.setTheme(cbe2e.test.BlockerB);
    const b = read();
    mgr.setTheme(base);
    const back = read();
    return { before, a, b, back };
  });
  expect(got.before).toEqual(['#fff', 0.7]);
  expect(got.a).toEqual(['#123456', 0.7]);
  expect(got.b).toEqual(['rgba(1, 2, 3, 0.5)', 1]);
  expect(got.back).toEqual(['#fff', 0.7]);
});
