// UI check of the typed fields on Chrome for Android (src/shared/ui/inputs/autofill-bar.js), both planners at 915x412 with an
// Android user agent: every number, money and name box is a search box (the type Chrome keeps its passwords / cards / addresses
// bar off) with the decimal keypad where it takes a number, looks as it did, and still writes the state; a desktop browser
// keeps its number boxes. The bar itself is the browser's own and cannot be seen here.
// In CI through `npm run test:ui`; alone: `node -r ./tests/helpers/show-all-sections.js test_autofill_bar.js` after a build.
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');

const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) { pass++; console.log(`  ok   ${desc}`); }
  else { fail++; console.log(`  FAIL ${desc}${detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); }
}
const plain = (page) => page.evaluate(() => [...document.querySelectorAll('input[type=number],input[type=text]')].map((el) => el.id));
const stateOf = (page, key) => page.evaluate((k) => { window.__test_flushRender(); let v; window.__test_editState((s) => { v = s[k]; }); return v; }, key);
const LOOK = ['width', 'height', 'textAlign', 'fontWeight', 'fontSize', 'color', 'backgroundColor', 'borderTopWidth', 'borderTopColor', 'borderTopLeftRadius', 'paddingLeft', 'paddingRight', 'boxSizing', 'outlineOffset'];
const look = (page, id) => page.evaluate(([i, keys]) => { const c = getComputedStyle(document.getElementById(i)); return keys.map((k) => c[k]).join('|'); }, [id, LOOK]);

async function open(browser, file, userAgent) {
  const context = await browser.newContext({ viewport: { width: 915, height: 412 }, ...(userAgent ? { userAgent } : {}) });
  const page = await context.newPage();
  page._errors = [];
  page.on('pageerror', (e) => page._errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  await page.evaluate(() => { window.__test_flushRender(); document.querySelectorAll('details').forEach((d) => { d.open = true; }); });
  page.setDefaultTimeout(5000);
  return { context, page };
}

async function suite(browser, file) {
  console.log(file);
  const desk = await open(browser, file), phone = await open(browser, file, ANDROID), page = phone.page;
  const age = file.includes('US') ? 'ssStartAgeA' : 'cppStartAgeA';
  ok('desktop: number boxes stay', (await desk.page.evaluate(() => document.querySelectorAll('input[type=number]').length)) > 20);
  ok('Android: no number or text box is left', (await plain(page)).length === 0, await plain(page));
  const el = await page.evaluate((id) => { const e = document.getElementById(id); return [e.type, e.inputMode, e.enterKeyHint, e.getAttribute('role'), e.min]; }, age);
  ok('Android: an age box is a search box with the decimal keypad', el[0] === 'search' && el[1] === 'decimal' && el[2] === 'done' && el[3] === 'textbox' && el[4] !== '', el);
  for (const id of [age, 'returnRate', 'cash', 'scenarioName', 'msDrop']) {
    const a = await look(desk.page, id), b = await look(page, id);
    ok(`Android: ${id} looks as it does on the desktop`, a === b, { a, b });
  }

  const type = async (id, text) => { await page.locator('#' + id).fill(''); await page.locator('#' + id).pressSequentially(text); };
  await type(age, '66');
  ok('typing an age writes it', (await stateOf(page, age)) === 66);
  await type('returnRate', '6,5x');
  ok('a comma is the decimal point and a letter is dropped', (await page.inputValue('#returnRate')) === '6.5' && (await stateOf(page, 'returnRate')) === 6.5, await page.inputValue('#returnRate'));
  await type('returnRate', '-2.5');
  ok('a field that may be negative takes a minus', (await stateOf(page, 'returnRate')) === -2.5);
  await type('inflation', '-.5');
  ok('one that may not drops it, and a bare point is held as 0.', (await page.inputValue('#inflation')) === '0.5' && (await stateOf(page, 'inflation')) === 0.5);
  await type('cash', '12345');
  ok('a money box still formats', (await page.inputValue('#cash')) === '$12,345' && (await stateOf(page, 'cash')) === 12345);

  await page.evaluate(() => [...document.querySelectorAll('[data-dyn-add]')].map((b) => b.dataset.dynAdd).forEach((n) => document.querySelector(`[data-dyn-add="${n}"]`).click()));
  ok('an added row of every list is converted too', (await plain(page)).length === 0, await plain(page));
  const name = page.locator('input[data-dyn-k="name"]:visible').first();
  await name.fill('A 401(k), old');
  ok('a name box keeps its text and the letter keyboard', (await name.inputValue()) === 'A 401(k), old' && (await name.getAttribute('inputmode')) === null);
  ok('no page errors', page._errors.length + desk.page._errors.length === 0, page._errors);
  await desk.context.close();
  await phone.context.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html']) await suite(browser, file);
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
