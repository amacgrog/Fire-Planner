// Typing and pasting dollar amounts, real clicks, taps and keystrokes, both planners: click then type, "k" / "m", commas and cents in the sidebar and the wizard.
const { chromium, devices } = require('playwright');
const path = require('path');
const assert = require('assert');

const TYPED = [
  ['120k', '$120,000', 120000], ['120kk', '$120,000', 120000], ['1.5m', '$1,500,000', 1500000], ['1.234m', '$1,234,000', 1234000],
  ['120,000.00', '$120,000', 120000], ['4500.50', '$4,500.50', 4500.5], ['4500.5', '$4,500.50', 4500.5], ['75000', '$75,000', 75000],
];
const PASTED = [['$120,000.00', '$120,000', 120000], ['$4,500.50', '$4,500.50', 4500.5], ['120k', '$120,000', 120000]];

(async () => {
  const browser = await chromium.launch();
  for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('file://' + path.join(__dirname, 'dist', file));
    const stored = (key) => page.evaluate((k) => window.__test_getState()[k], key);
    const box = page.locator('#spending');
    // A click in the box, then typing, replaces the amount: at both ends and in the middle of the shown text
    const right = (await box.boundingBox()).width - 6;
    for (const x of [4, 30, 45, right]) {
      await page.locator('body').click({ position: { x: 1, y: 1 } });
      await box.click({ position: { x, y: 10 } });
      await page.keyboard.type('120000');
      assert.strictEqual(await box.inputValue(), '$120,000', `${file} click at ${x} then type`);
      assert.strictEqual(await stored('spending'), 120000, `${file} click at ${x} then type: stored`);
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type('60000');
    }
    // A second click places the caret instead, and so does a click after Tab
    await box.click({ position: { x: right, y: 10 } });
    await page.keyboard.type('5');
    assert.strictEqual(await box.inputValue(), '$600,005', `${file}: second click appends`);
    // Clicking the label counts as clicking the box
    await page.keyboard.press('Tab');
    await page.locator('label[for="spending"]').click({ position: { x: 5, y: 5 } });
    await page.keyboard.type('70000');
    assert.strictEqual(await box.inputValue(), '$70,000', `${file}: label click then type`);
    const check = async (how, text, shown, value) => {
      assert.strictEqual(await box.inputValue(), shown, `${file} ${how} ${text}: shown`);
      assert.strictEqual(await stored('spending'), value, `${file} ${how} ${text}: stored`);
    };
    for (const [text, shown, value] of TYPED) {
      await box.press('ControlOrMeta+a');
      await box.pressSequentially(text);
      await box.press('Tab');
      await check('typed', text, shown, value);
    }
    for (const [text, shown, value] of PASTED) {
      await box.press('ControlOrMeta+a');
      await page.keyboard.insertText(text);
      await box.press('Tab');
      await check('pasted', text, shown, value);
    }
    // Typing in the middle keeps the caret, a decimal included
    await box.press('ControlOrMeta+a');
    await box.pressSequentially('1234.5');
    await box.press('Home');
    for (let i = 0; i < 2; i++) await box.press('ArrowRight');
    await box.pressSequentially('99');
    assert.strictEqual(await box.inputValue(), '$199,234.5', `${file}: typed in the middle`);
    // The wizard's copy of the box
    await page.evaluate(() => document.getElementById('wizardBtn').click());
    const wiz = page.locator('#wizardIncomeA');
    await wiz.press('ControlOrMeta+a');
    await wiz.pressSequentially('95.5k');
    await wiz.press('Tab');
    assert.strictEqual(await wiz.inputValue(), '$95,500', `${file}: wizard`);
    assert.strictEqual(await stored('incomeA'), 95500, `${file}: wizard stored`);
    assert.deepStrictEqual(errors, []);
    await page.close();
    // On a phone: tap, then type
    const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 } });
    const phone = await ctx.newPage();
    await phone.goto('file://' + path.join(__dirname, 'dist', file));
    await phone.locator('#wizardBtn, #topbarMoreBtn').first().waitFor({ state: 'attached' });
    await phone.evaluate(() => document.getElementById('wizardBtn').click());
    const tapped = phone.locator('#wizardIncomeA');
    await tapped.tap();
    await phone.keyboard.type('120000');
    assert.strictEqual(await tapped.inputValue(), '$120,000', `${file} phone: tap then type`);
    await phone.waitForTimeout(600); // or the two taps are a double tap, which selects the number
    await tapped.tap();
    await phone.keyboard.type('5');
    assert.notStrictEqual(await tapped.inputValue(), '$5', `${file} phone: a second tap places the caret`);
    await ctx.close();
  }
  await browser.close();
  console.log('money entry OK');
})().catch((e) => { console.error(e); process.exit(1); });
