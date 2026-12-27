// Per-partner 401(k) and IRA contribution types: the eight buttons, Partner B's hidden in single-person mode,
// clicking one changes the projection, the group summary for differing types, and a 390x844 width check. Then, on both planners, the
// line under the verdict for contributions paid for by withdrawals (first-time user fixes, W6).
// Root Playwright script: node test_contribution_types.js (build first: npm run build)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

// Invented early retirees (tests/unit/us|canada/bond-working-years.test.js), loaded as a saved plan at 390 px. Contributions of 100% of the
// limit are more than the pay covers; `low` is what it does cover.
const EARLY = {
  'Planner_US.html': {
    key: 'fireCouplePlanner.massachusettsOffline.v1', high: { k401PctA: 100 }, low: { k401PctA: 25 },
    plan: { singlePerson: true, ageA: 34, retireAgeA: 60, stateTax: 'tx', incomeA: 62000, spending: 28000, tenure: 'rent', rent: 1300, trad401kA: 40000, rothIraA: 15000,
      taxable: 10000, cash: 10000, healthcare: 9000, medicareYearly: 5000, ssMonthlyA: 2000, ssStartAgeA: 67, iraPctA: 0, catchupPctA: 0 },
  },
  'Planner_Canada.html': {
    key: 'fireCouplePlanner.canadaOffline.v1', high: { rrspPctA: 100, tfsaPctA: 100 }, low: { rrspPctA: 15, tfsaPctA: 0 },
    plan: { singlePerson: true, ageA: 34, retireAgeA: 60, province: 'on', incomeA: 62000, spending: 26000, tenure: 'rent', rent: 1300, rrspA: 40000, tfsaA: 15000,
      taxable: 10000, cash: 10000, healthcare: 1000, cppMonthlyA: 1000 },
  },
};
const PAYS = "you pay into retirement accounts and draw on them in the same year, because pay doesn't cover both.";

async function contributionLine(browser, file) {
  const { key, plan, high, low } = EARLY[file];
  const us = file === 'Planner_US.html';
  const load = async (patch) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify({ state: { ...plan, ...patch }, mode: 'real' })]);
    await page.goto('file://' + path.resolve(__dirname, 'dist', file));
    await page.waitForFunction(() => typeof window.__test_flushRender === 'function' && window.__test_planVerdict() !== null);
    await page.evaluate(() => { window.__test_flushRender(); });
    const read = () => page.evaluate(() => {
      const el = document.getElementById('planVerdictContrib');
      return { hidden: el.hidden, text: el.textContent, wide: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    });
    const line = await read();
    assert.strictEqual(line.wide, false, file + ': no horizontal scroll at 390');
    return { page, read, line, close: async () => { assert.deepStrictEqual(errors, [], file + ': no page errors'); await context.close(); } };
  };

  const at100 = await load(high);
  assert.strictEqual(at100.line.hidden, false, file + ': the line shows at 100%');
  const penalty = us ? " Early-withdrawal penalties in those years come to about \\$[\\d.]+K\\." : '';
  const whole = (when) => new RegExp('^' + when + ' ' + PAYS.replace(/\./g, '\\.') + penalty + ' Try lower contributions\\.$');
  assert.match(at100.line.text, whole('From age \\d+ to \\d+'), file + ': the whole line');
  // it collapses with the verdict
  await at100.page.evaluate(() => document.getElementById('planVerdict').classList.add('banner-collapsed'));
  assert.strictEqual(await at100.page.evaluate(() => getComputedStyle(document.getElementById('planVerdictContrib')).display), 'none', file + ': collapsed with the verdict');
  await at100.page.evaluate(() => document.getElementById('planVerdict').classList.remove('banner-collapsed'));
  assert.notStrictEqual(await at100.page.evaluate(() => getComputedStyle(document.getElementById('planVerdictContrib')).display), 'none', file + ': and back');
  // hidden inside a market scenario, back after it
  await at100.page.evaluate(() => {
    window.__test_runMarketScenario({ kind: 'crash', crashes: [{ age: 40, drop: 40, fallYears: 2, recoverPct: 50, recoverYears: 3, inflation: 9, bondReturn: 2 }] });
    window.__test_flushRender();
  });
  const inScenario = await at100.read();
  assert.deepStrictEqual([inScenario.hidden, inScenario.text], [true, ''], file + ': hidden under a market scenario');
  await at100.page.evaluate(() => { window.__test_revertMarketScenario(); window.__test_flushRender(); });
  assert.strictEqual((await at100.read()).text, at100.line.text, file + ': back after the scenario');
  await at100.close();

  // retiring soon leaves one such year, whose draw costs no penalty
  const oneYear = await load({ ...high, retireAgeA: us ? 36 : 37 });
  assert.strictEqual(oneYear.line.text, `At age ${us ? 35 : 36} ` + PAYS + ' Try lower contributions.', file + ': one year, no penalty');
  await oneYear.close();

  // near misses: contributions the pay covers, also with a one-time expense at 40 that savings pay for
  const roof = { lumpExpenses: [{ name: 'Roof', amount: 60000, age: 40, repeatEvery: 0, untilAge: 85, flat: false, followGrowth: true, growth: 3 }] };
  for (const patch of [low, { ...low, ...roof }]) {
    const near = await load(patch);
    if (patch.lumpExpenses) {
      const drew = await near.page.evaluate(() => { const r = window.fireProjectionRows.find((x) => x.age === 40); return r.lumpExpense > 1 && r.contributions > 1 && r.traditionalWithdrawn + r.rothWithdrawn > 1; });
      assert.strictEqual(drew, true, file + ': the expense is paid from the retirement accounts (the premise)');
    }
    assert.deepStrictEqual([near.line.hidden, near.line.text], [true, ''], file + ': hidden with ' + JSON.stringify(patch));
    await near.close();
  }

  // a couple whose younger partner's life expectancy ends the plan: the ages are B's, named once
  const couple = await load({ ...high, singlePerson: false, ageB: 30, retireAgeB: 60, lifeExpectancyA: 95, lifeExpectancyB: 95, incomeB: 0 });
  assert.match(couple.line.text, whole("From B's age \\d+ to \\d+"), file + ": a couple's ages are on B's scale");
  await couple.close();
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', 'Planner_US.html'));
  await page.waitForFunction(() => window.__test_getState && window.fireProjectionRows && window.fireProjectionRows.length > 0);
  const st = (k) => page.evaluate((k) => window.__test_getState()[k], k);
  const flush = () => page.evaluate(() => window.__test_flushRender && window.__test_flushRender());
  // IRA deduction PR 2: B has no workplace plan (no 401(k) dollars), so B's traditional IRA is deductible (A is covered, so B
  // reads the spouse range, $242,000-$252,000 of joint MAGI, above this couple's); a fully phased-out traditional IRA would be
  // taxed like a Roth and the type click below would change nothing.
  await page.evaluate(() => {
    window.__test_editState((s) => Object.assign(s, { singlePerson: false, incomeA: 120000, incomeB: 120000, iraPctA: 100, iraPctB: 100, iraTypeA: 'traditional', iraTypeB: 'traditional', k401TypeA: 'traditional', k401TypeB: 'traditional', k401PctB: 0, catchupPctB: 0, matchB: 0 }));
    window.__test_syncControls();
    document.querySelectorAll('details').forEach((d) => d.setAttribute('open', ''));
  });
  await flush();
  const active = (id) => page.evaluate((id) => document.getElementById(id).classList.contains('active'), id);
  assert.strictEqual(await active('iraTraditionalBtnB'), true, 'B IRA traditional is selected');

  // A real render of the patched state first (the setup patch did not render), so taxBefore and taxAfter differ only by the type.
  await page.click('#iraTraditionalBtnB');
  await flush();
  const taxBefore = await page.evaluate(() => window.fireProjectionRows[0].tax);
  // the premise: some of the year-1 traditional IRA dollars are deducted (B's)
  const ded = await page.evaluate(() => { const r = window.fireProjectionRows[0]; return { deducted: r.iraDeducted, nondeductible: r.iraNondeductible, magi: r.iraMagi }; });
  assert.ok(ded.deducted > 0, "B's traditional IRA is deducted: " + JSON.stringify(ded));
  await page.click('#iraTraditionalBtnB');
  await flush();
  assert.strictEqual(await page.evaluate(() => window.fireProjectionRows[0].tax), taxBefore, 'clicking the already-active button leaves the tax unchanged (control: the later change is the type)');
  await page.click('#iraRothBtnB');
  await flush();
  assert.strictEqual(await st('iraTypeB'), 'roth', 'click writes iraTypeB');
  assert.strictEqual(await st('iraTypeA'), 'traditional', 'and leaves A alone');
  assert.strictEqual(await active('iraRothBtnB'), true);
  assert.strictEqual(await active('iraTraditionalBtnB'), false);
  const taxAfter = await page.evaluate(() => window.fireProjectionRows[0].tax);
  assert.notStrictEqual(taxAfter, taxBefore, 'B IRA Roth changes the first-year tax');

  await page.click('#k401RothBtnA');
  assert.strictEqual(await st('k401TypeA'), 'roth');
  assert.strictEqual(await st('k401TypeB'), 'traditional');
  const summary = await page.evaluate(() => document.getElementById('retireContribGroupState').textContent);
  assert.ok(/Roth\/Traditional \(A\/B\)/.test(summary), 'summary shows A/B when they differ: ' + summary);
  await page.click('#k401RothBtnB');
  const same = await page.evaluate(() => document.getElementById('retireContribGroupState').textContent);
  assert.ok(/401\(k\) · Roth/.test(same) && !/\//.test(same.split('·')[1]), 'summary shows one type when they match: ' + same);

  const visible = (id) => page.evaluate((id) => { const e = document.getElementById(id); return !!(e.offsetParent); }, id);
  for (const id of ['k401TraditionalBtnB', 'k401RothBtnB', 'iraTraditionalBtnB', 'iraRothBtnB']) assert.strictEqual(await visible(id), true, id + ' visible for a couple');
  await page.check('#singlePerson');
  await flush();
  for (const id of ['k401TraditionalBtnB', 'k401RothBtnB', 'iraTraditionalBtnB', 'iraRothBtnB']) assert.strictEqual(await visible(id), false, id + ' hidden in single-person mode');
  for (const id of ['k401TraditionalBtnA', 'iraRothBtnA']) assert.strictEqual(await visible(id), true, id + ' still visible');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.uncheck('#singlePerson');
  await flush();
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'no horizontal overflow at 390x844');

  assert.deepStrictEqual(errors, [], 'no page errors');
  for (const file of Object.keys(EARLY)) await contributionLine(browser, file);
  await browser.close();
  console.log('test_contribution_types: OK');
})().catch((e) => { console.error(e); process.exit(1); });
