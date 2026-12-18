import { test, expect } from '@playwright/test';

// callbackery.ui.form.DateTime without a date: a form loads null into a
// field when the backend has no date, and a field nobody filled in must
// read as null, not as today 00:00.

const appReady = async (page) => {
  await page.goto('/');
  await expect(page.locator('input[name="cbUsername"]')).toBeVisible();
};

// make a field, run steps on it, report what it shows and reads
const run = (page, steps) => page.evaluate((steps) => {
  const field = new callbackery.ui.form.DateTime().set({
    dateFormat: new qx.util.format.DateFormat('dd.MM.yyyy'),
  });
  const events = [];
  field.addListener('changeValue', (e) => {
    const v = e.getData();
    events.push(v === null ? null : v.getTime());
  });
  const read = () => {
    const v = field.getValue();
    return {
      date: field.getChildControl('datefield').getValue() ?? '',
      time: field.getChildControl('timefield').getValue() ?? '',
      value: v === null ? null : v.getTime(),
    };
  };
  const out = [];
  for (const step of steps) {
    if (step === 'null') {
      field.setValue(null);
    }
    else if (step !== 'read') {
      field.setValue(new Date(step));
    }
    out.push(read());
  }
  field.dispose();
  return { out, events };
}, steps);

test('a new date-time field reads as no date', async ({ page }) => {
  await appReady(page);
  const { out } = await run(page, ['read']);
  expect(out).toEqual([{ date: '', time: '', value: null }]);
});

test('setValue(null) empties a filled date-time field', async ({ page }) => {
  await appReady(page);
  const when = new Date(2027, 2, 1, 8, 5).getTime();
  const { out, events } = await run(page, [when, 'null']);
  expect(out[0]).toEqual({ date: '01.03.2027', time: '08:05', value: when });
  expect(out[1]).toEqual({ date: '', time: '', value: null });
  expect(events.at(-1), 'the last change event says: no date').toBeNull();
});

test('a time without a date reads as no date', async ({ page }) => {
  await appReady(page);
  const got = await page.evaluate(() => {
    const field = new callbackery.ui.form.DateTime().set({
      dateFormat: new qx.util.format.DateFormat('dd.MM.yyyy'),
    });
    field.getChildControl('timefield').setValue('08:00');
    const v = field.getValue();
    field.getChildControl('datefield').setValue('01.03.2027');
    const w = field.getValue();
    field.dispose();
    return { before: v, after: w && w.getTime() };
  });
  expect(got.before).toBeNull();
  expect(got.after, 'the time typed first is kept').toBe(new Date(2027, 2, 1, 8, 0).getTime());
});
