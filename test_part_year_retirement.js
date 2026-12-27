// A plan with a part-year retirement age that no later retirement fixes loads, and opens again after a reload (CI: `npm run
// test:ui`), both planners. The moves card's bisection never ended on such a plan (fractional shift bounds), which froze the page
// at load; the plan was autosaved, so it could not be reopened. The measuring jobs run on their own timers here, as in a person's
// page: the runner's hold is lifted. Every wait has a time limit, so a frozen page fails the script instead of hanging it.
// Invented household. Run: node test_part_year_retirement.js (after npm run build)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const LIMIT = 20000;
const base = { singlePerson: true, ageA: 34, retireAgeA: 60.5, incomeA: 62000, tenure: 'rent', rent: 1300, taxable: 10000, cash: 10000, guidanceGoals: ['retire'] };
const US = { ...base, stateTax: 'tx', trad401kA: 40000, rothIraA: 15000, healthcare: 9000, medicareYearly: 5000, ssMonthlyA: 2000, ssStartAgeA: 67, k401PctA: 25, iraPctA: 0, catchupPctA: 0 };
const CASES = [
  { name: 'US 38,000', file: 'Planner_US.html', key: 'fireCouplePlanner.massachusettsOffline.v1', state: { ...US, spending: 38000 } },
  { name: 'US 38,500', file: 'Planner_US.html', key: 'fireCouplePlanner.massachusettsOffline.v1', state: { ...US, spending: 38500 } },
  { name: 'Canada 34,000', file: 'Planner_Canada.html', key: 'fireCouplePlanner.canadaOffline.v1',
    state: { ...base, province: 'on', spending: 34000, rrspA: 40000, tfsaA: 15000, healthcare: 1000, cppMonthlyA: 1000, rrspPctA: 15 } },
];

// `promise`, or an error after LIMIT: page.evaluate has no limit of its own.
const within = (promise, what) => {
  let timer;
  return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${what}: the page froze`)), LIMIT); })]).finally(() => clearTimeout(timer));
};
// The jobs have ended: the moves card shows and is no longer dimmed, and the retire answer is in.
const measured = () => {
  const card = document.getElementById('movesCard'), answer = document.querySelector('[data-goal-answer="retire"] .goal-answer-text');
  return Boolean(card && !card.hidden && !card.classList.contains('measuring') && answer && answer.textContent.startsWith('In the projection'));
};

(async () => {
  const browser = await chromium.launch();
  try {
    for (const p of CASES) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await context.newPage();
      page.setDefaultTimeout(LIMIT);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript(() => { globalThis.__testHoldGuidance = false; });
      const url = 'file://' + path.resolve(__dirname, 'dist', p.file);
      await page.goto(url);
      await within(page.evaluate(([k, v]) => localStorage.setItem(k, v), [p.key, JSON.stringify({ state: p.state, mode: 'real' })]), p.name);
      for (const visit of ['loaded', 'reloaded']) {
        await page.goto(url);
        await page.waitForFunction(measured).catch(() => { throw new Error(`${p.name}, ${visit}: the measuring jobs never ended (frozen page)`); });
        const t = await within(page.evaluate(() => ({
          age: window.__test_getState().retireAgeA,
          answer: document.querySelector('[data-goal-answer="retire"] .goal-answer-text').textContent,
          moves: [...document.querySelectorAll('#movesList .move-what')].map((x) => x.textContent),
        })), p.name);
        assert.strictEqual(t.age, 60.5, `${p.name}, ${visit}: the plan's own age`);
        assert(t.answer.startsWith('In the projection: runs out at every age up to 69.5.'), `${p.name}, ${visit}: the retire answer: ${t.answer}`);
        assert(t.moves.includes('Retire 5 years later (at 65.5)'), `${p.name}, ${visit}: the moves: ${t.moves.join(' | ')}`);
      }
      assert.deepStrictEqual(errors, [], p.name + ': page errors');
      console.log(`${p.name}: ok`);
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log('test_part_year_retirement: ok');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
