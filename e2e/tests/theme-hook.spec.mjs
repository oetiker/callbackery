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

// A NoteForm with a section title, a text field, a check box and a text
// field without a label, 600 px wide (labels beside their fields) and
// 300 px wide (labels above them). With hooks: the appearances cb-noteform
// (fieldGap 24), cb-noteform-label and cb-noteform-header in the theme.
const renderForm = (page, hooks) => page.evaluate((hooks) => {
  if (hooks) {
    const mgr = qx.theme.manager.Appearance.getInstance();
    qx.Theme.define('cbe2e.test.FormHooks', {
      extend: mgr.getTheme(),
      appearances: {
        'cb-noteform': { style: () => ({ fieldGap: 24 }) },
        'cb-noteform-label': { include: 'label', style: () => ({}) },
        'cb-noteform-header': { include: 'label', style: () => ({}) },
      },
    });
    mgr.setTheme(cbe2e.test.FormHooks);
  }
  const form = new qx.ui.form.Form();
  const title = new qx.ui.basic.Label();
  callbackery.util.ThemeHook.apply(title, 'cb-noteform-header', { font: 'bold' });
  form.addGroupHeader('Section', { widget: title });
  const name = new qx.ui.form.TextField();
  const on = new qx.ui.form.CheckBox();
  const extra = new qx.ui.form.TextField();
  // CallBackery's Auto form passes an options map with every field
  form.add(name, 'Name', null, 'name', null, {});
  form.add(on, 'On', null, 'on', null, {});
  form.add(extra, '', null, 'extra', null, {});
  const renderer = new callbackery.ui.form.renderer.NoteForm(form);
  const root = qx.core.Init.getApplication().getRoot();
  const read = (width) => {
    renderer.setWidth(width);
    qx.ui.core.queue.Manager.flush();
    renderer.fireDataEvent('resize', { width, height: 0 });
    qx.ui.core.queue.Manager.flush();
    const labels = renderer._getChildren().filter((w) => w instanceof qx.ui.basic.Label && w.getBuddy && w.getBuddy());
    const labelOf = (item) => labels.find((l) => l.getBuddy() === item);
    const field = (item) => {
      const l = labelOf(item);
      return {
        margins: [item.getMarginTop(), item.getMarginBottom()],
        label: l ? String(l.getValue()) : null,
        labelMarginTop: l ? l.getMarginTop() : null,
        states: l ? ['mobile', 'textfield', 'checkbox'].filter((s) => l.hasState(s)) : null,
      };
    };
    return {
      name: field(name), on: field(on), extra: field(extra),
      title: { font: title.getFont(), first: title.hasState('first'), paddingTop: title.getPaddingTop() },
    };
  };
  root.add(renderer, { left: 0, top: 0 });
  const wide = read(600);
  const narrow = read(300);
  renderer.destroy();
  return { wide, narrow, gap: renderer.isDisposed() ? null : renderer.getFieldGap() };
}, hooks);

test('NoteForm without form hooks looks as before', async ({ page }) => {
  await appReady(page);
  const got = await renderForm(page, false);
  expect(got.wide.name).toEqual({ margins: [2, 2], label: 'Name:', labelMarginTop: 2, states: [] });
  expect(got.wide.on.label).toBe('On:');
  // a field without a label text keeps its label, a bare colon
  expect(got.wide.extra.label).toBe(':');
  expect(got.wide.title).toEqual({ font: 'bold', first: false, paddingTop: 0 });
  expect(got.narrow.name.label).toBe('Name');
});

test('NoteForm with form hooks: no colon, theme gap, title states', async ({ page }) => {
  await appReady(page);
  const got = await renderForm(page, true);
  // beside the field: half the gap above and below, the label level with it
  expect(got.wide.name).toEqual({ margins: [12, 12], label: 'Name', labelMarginTop: 12, states: ['textfield'] });
  expect(got.wide.on).toEqual({ margins: [12, 12], label: 'On', labelMarginTop: 12, states: ['checkbox'] });
  // no label text: no label, half the gap to the field above
  expect(got.wide.extra).toEqual({ margins: [0, 12], label: null, labelMarginTop: null, states: null });
  // above the field: the gap above the label, the label close to its field
  expect(got.narrow.name).toEqual({ margins: [0, 12], label: 'Name', labelMarginTop: 12, states: ['mobile', 'textfield'] });
  expect(got.narrow.extra.margins).toEqual([0, 12]);
  // the theme styles the title; the first one of the form has the state first
  expect(got.wide.title.font).not.toBe('bold');
  expect(got.wide.title.first).toBe(true);
});
