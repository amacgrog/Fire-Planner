// Whole-number ages UI check (CI: `npm run test:ui`), both planners (fractional-age series PR 1, owner 2026-12-16: every age but the
// retirement ages is whole; a part-year is a month picker). Typing 54.5 into the current age (a resync field) and the death age (not
// one) stores 55 and both boxes read 55 after `change`; an extra expense's start age typed 52.3 stores 53 (a range row's start
// rounds up) and its end 60.7 stores 60, and the boxes read so; the assistant tool writes 54.5 as 55 and keeps a retirement age of
// 60.5; a plan saved with a current age of 70.5 loads as 71 through a real page load. Run: node test_whole_ages.js (after npm run build)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const PLANNERS = [
  { name: 'US', file: 'Planner_US.html', key: 'fireCouplePlanner.massachusettsOffline.v1' },
  { name: 'Canada', file: 'Planner_Canada.html', key: 'fireCouplePlanner.canadaOffline.v1' },
];

async function open(browser, p, seed) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } }),
    page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // A stub model context, so the MCP tools register (as test_ss_late_start.js does).
  await page.addInitScript(() => {
    window.__tools = [];
    document.modelContext = { registerTool: (t) => window.__tools.push(t) };
  });
  if (seed) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [p.key, JSON.stringify({ state: seed, mode: 'real' })]);
  await page.goto('file://' + path.resolve(__dirname, 'dist', p.file));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function');
  return { context, page, errors };
}
// Types a value into a box (input, then change, as a committed edit) and returns the box's text and the state's value after.
const typeInto = (page, sel, v, read) =>
  page.evaluate(({ sel, v, read }) => {
    const e = document.querySelector(sel);
    e.value = v;
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
    window.__test_flushRender();
    const s = window.__test_getState();
    return { box: document.querySelector(sel).value, held: read.reduce((o, k) => (o == null ? o : o[k]), s) };
  }, { sel, v, read });

(async () => {
  const browser = await chromium.launch();
  try {
    for (const p of PLANNERS) {
      const n = (t) => `${p.name}: ${t}`;
      {
        const { context, page, errors } = await open(browser, p, {
          singlePerson: false, ageA: 50, ageB: 50, retireAgeA: 60, retireAgeB: 60,
          extraExpenses: [{ name: 'boat', amount: 5000, startAge: 55, endAge: 65 }],
        });
        // a resync field and one that is not
        let r = await typeInto(page, '#ageA', '54.5', ['ageA']);
        assert.deepStrictEqual(r, { box: '55', held: 55 }, n('the current age typed 54.5'));
        r = await typeInto(page, '#survivorDeathAge', '74.5', ['survivorDeathAge']);
        assert.deepStrictEqual(r, { box: '75', held: 75 }, n('the death age typed 74.5'));
        // a planner's own field (not resync): the US conversion start, Canada's CPP start
        const own = p.name === 'US' ? 'rothConvStartAge' : 'cppStartAgeA';
        r = await typeInto(page, '#' + own, '63.4', [own]);
        assert.deepStrictEqual(r, { box: '63', held: 63 }, n(own + ' typed 63.4'));
        // a range row: the start rounds up, the end down
        r = await typeInto(page, '#extraExpenseFields [data-dyn-k="startAge"][data-dyn-i="0"]', '56.3', ['extraExpenses', 0, 'startAge']);
        assert.deepStrictEqual(r, { box: '57', held: 57 }, n('an expense start typed 56.3'));
        r = await typeInto(page, '#extraExpenseFields [data-dyn-k="endAge"][data-dyn-i="0"]', '64.7', ['extraExpenses', 0, 'endAge']);
        assert.deepStrictEqual(r, { box: '64', held: 64 }, n('an expense end typed 64.7'));
        // the assistant tool: a whole age field is written whole, a retirement age keeps its fraction
        const m = await page.evaluate(async () => {
          await window.__tools.find((t) => t.name === 'update_fire_assumptions').execute({ ageB: 52.5, retireAgeB: 60.5 });
          const s = window.__test_getState();
          return [s.ageB, s.retireAgeB];
        });
        assert.deepStrictEqual(m, [53, 60.5], n('the assistant tool: ageB 52.5 and retireAgeB 60.5'));
        assert.deepStrictEqual(errors, [], n('page errors'));
        await context.close();
      }
      {
        // a plan saved with a fractional current age loads whole (a real load: the autosave is read at start-up)
        const { context, page, errors } = await open(browser, p, { singlePerson: true, ageA: 70.5, retireAgeA: 60, lifeExpectancyA: 90 });
        const s = await page.evaluate(() => { const s = window.__test_getState(); return [s.ageA, s.retireAgeA, document.getElementById('ageA').value]; });
        assert.deepStrictEqual(s, [71, 71, '71'], n('a saved current age of 70.5'));
        assert.deepStrictEqual(errors, [], n('page errors (saved plan)'));
        await context.close();
      }
      console.log(`${p.name}: ok`);
    }
  } finally {
    await browser.close();
  }
  console.log('test_whole_ages: ok');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
