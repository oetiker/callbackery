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

// a field to try things on, in the page
const withField = (page, fn, arg) => page.evaluate(([fnSrc, arg]) => {
  const field = new callbackery.ui.form.DateTime().set({
    dateFormat: new qx.util.format.DateFormat('dd.MM.yyyy'),
  });
  try {
    return new Function('field', 'arg', fnSrc)(field, arg);
  }
  finally {
    field.dispose();
  }
}, [fn, arg]);

test('setValue shows hours and minutes with two digits', async ({ page }) => {
  await appReady(page);
  const time = await withField(page, `
    field.setValue(new Date(2027, 2, 1, 8, 5));
    return field.getChildControl('timefield').getValue();
  `);
  expect(time).toBe('08:05');
});

test('a time is tidied when it is typed, reading the value writes nothing', async ({ page }) => {
  await appReady(page);
  const got = await withField(page, `
    const tf = field.getChildControl('timefield');
    field.getChildControl('datefield').setValue('01.03.2027');
    tf.setValue('8:5');
    const shown = tf.getValue();
    let writes = 0;
    const set = tf.setValue;
    tf.setValue = function (v) { writes++; return set.call(this, v); };
    const v = field.getValue();
    field.getValue();
    tf.setValue = set;
    return { shown, writes, value: v.getTime() };
  `);
  expect(got.shown).toBe('08:05');
  expect(got.writes, 'getValue() leaves the time field alone').toBe(0);
  expect(got.value).toBe(new Date(2027, 2, 1, 8, 5).getTime());
});

test('a date that cannot be read stays as typed, marked, and reads as no date', async ({ page }) => {
  await appReady(page);
  const got = await withField(page, `
    const df = field.getChildControl('datefield');
    const events = [];
    field.addListener('changeValue', (e) => events.push(e.getData()));
    df.setValue('32.13.2027');
    const bad = {
      text: df.getValue(), value: field.getValue(), valid: field.getValid(),
      message: String(field.getInvalidMessage() || ''), last: events.at(-1),
    };
    df.setValue('01.03.2027');
    const good = { valid: field.getValid(), value: field.getValue() !== null };
    return { bad, good };
  `);
  expect(got.bad.text, 'the typed text is not replaced by today').toBe('32.13.2027');
  expect(got.bad.value).toBeNull();
  expect(got.bad.last).toBeNull();
  expect(got.bad.valid).toBe(false);
  expect(got.bad.message).not.toBe('');
  expect(got.good).toEqual({ valid: true, value: true });
});

test('a form with a date that cannot be read does not validate', async ({ page }) => {
  await appReady(page);
  const got = await page.evaluate(() => {
    const auto = new callbackery.ui.form.Auto(
      [{ key: 'when', label: 'When', widget: 'dateTime' }],
      null, callbackery.ui.form.renderer.NoteForm, null);
    const field = auto.getControl('when');
    const ok = auto.validate();
    field.getChildControl('datefield').setValue('32.13.2027');
    const bad = auto.validate();
    const marked = field.getValid();
    field.getChildControl('datefield').setValue('01.03.2027');
    const good = auto.validate();
    auto.dispose();
    return { ok, bad, marked, good };
  });
  expect(got).toEqual({ ok: true, bad: false, marked: false, good: true });
});

test('the server check leaves an unreadable date marked', async ({ page }) => {
  await appReady(page);
  const got = await page.evaluate(() => {
    const field = new callbackery.ui.form.DateTime().set({
      dateFormat: new qx.util.format.DateFormat('dd.MM.yyyy'),
    });
    field.getChildControl('datefield').setValue('32.13.2027');
    const server = callbackery.data.Server.getInstance();
    const call = server.callAsyncSmart;
    let calls = 0;
    server.callAsyncSmart = function () { calls++; };
    let result;
    try {
      result = callbackery.ui.plugin.Form.prototype._checkField.call(
        { _form: { getControl: () => field, getData: () => ({}) }, _cfg: { name: 'p' } }, { key: 'when', validator: true }, null);
    }
    finally {
      server.callAsyncSmart = call;
    }
    const out = { result, calls, valid: field.getValid() };
    field.dispose();
    return out;
  });
  expect(got).toEqual({ result: false, calls: 0, valid: false });
});
