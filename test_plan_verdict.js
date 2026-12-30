// UI check (CI: `npm run test:ui`) of the plan verdict card, both planners: the word, the spending room being the edge of
// what lasts, the short case, the unfixable case (US), differing retirement ages, guardrails, future dollars, the Tight that history
// alone sets (feedback B4), a debt left at the end (feedback B5), the sentences that agree with each other (first-time user fixes W1-W4: the
// history line when none failed and beside Short, a run-out while still working, the nest egg's share), mobile width.
//   node test_plan_verdict.js
const { chromium } = require('playwright');
const assert = require('assert');
const { plannerPath } = require('./tests/helpers/planner-path');
// the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6)
const { PRE_STEP6_BOND } = require('./tests/helpers/pre-step6-bond.js');

// A monthly rent at which the default household runs out even with no household spending at all.
const RENT = 20000;
// Invented early retirees (tests/unit/us|canada/bond-working-years.test.js). At the default 7% each is Short while history holds up
// in every starting year; `atRetirement` is a spending at which the money runs out in the first retired year, 60.
// `hist`: Canada's share is 92% for a plan that starts in 2026 and 95% for one in 2027.
const PLANNERS = {
  'Planner_US.html': {
    key: 'fireCouplePlanner.massachusettsOffline.v1', hist: /^Held up in all 41 past starting years \(1928–1968\) · see them on the chart$/, share: 15, atRetirement: 38500,
    early: { singlePerson: true, ageA: 34, retireAgeA: 60, stateTax: 'tx', incomeA: 62000, spending: 28000, tenure: 'rent', rent: 1300, trad401kA: 40000, rothIraA: 15000,
      taxable: 10000, cash: 10000, healthcare: 9000, medicareYearly: 5000, ssMonthlyA: 2000, ssStartAgeA: 67, iraPctA: 0, catchupPctA: 0 },
  },
  'Planner_Canada.html': {
    key: 'fireCouplePlanner.canadaOffline.v1', hist: /^Held up in 9[25]% of 41 past starting years \(1928–1968\) · see the bad ones$/, share: 19, atRetirement: 37000,
    early: { singlePerson: true, ageA: 34, retireAgeA: 60, province: 'on', incomeA: 62000, spending: 27000, tenure: 'rent', rent: 1300, rrspA: 40000, tfsaA: 15000,
      taxable: 10000, cash: 10000, healthcare: 1000, cppMonthlyA: 1000 },
  },
};
// The rate in a history line, as a number: "all 41" is 100.
const heldUp = (line) => { const m = line.match(/Held up in (?:(\d+)% of|all) \d+/); return m[1] === undefined ? 100 : Number(m[1]); };
const WORDS = { comfortable: 'Comfortable', tight: 'Tight', short: 'Short' };

async function run(browser, file) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function' && window.__test_planVerdict() !== null);
  const flush = () => page.evaluate(() => window.__test_flushRender());
  const setField = async (id, value) => {
    await page.evaluate(({ id, value }) => {
      const el = document.getElementById(id);
      if (el.type === 'checkbox') el.checked = Boolean(value);
      else el.value = String(value);
      // The state is written on `input`; `change` then commits the field and runs the full render.
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, { id, value });
    await flush();
  };
  // W1 and W4 on the untouched example: the history line, and the nest egg's share of today's savings.
  await page.evaluate(() => { window.__test_flushRender(); window.__test_flushVerdictHist(); });
  assert.match(await page.locator('#planVerdictHist').textContent(), PLANNERS[file].hist, file + ': the example\'s history line');
  assert.strictEqual(await page.locator('#fireNumberFunded').textContent(), `you have ${PLANNERS[file].share}% today`, file + ': the nest egg\'s share');
  // picked and recorded at the old default of 5 reserve years (bond reserve Step 0b); the other three are the pre-Step-6 settings
  if (file === 'Planner_US.html') {
    await page.evaluate((pre) => { window.__test_editState((s) => Object.assign(s, pre)); window.__test_syncControls(); }, PRE_STEP6_BOND);
    await setField('bondYears', 5);
  }
  const verdict = () => page.evaluate(() => window.__test_planVerdict());
  const text = () => page.locator('#planVerdictText').textContent();
  const attr = () => page.locator('#planVerdict').getAttribute('data-verdict');

  // default verdict
  const v0 = await verdict();
  assert(['comfortable', 'tight', 'short'].includes(await attr()), file + ': data-verdict is set');
  assert.strictEqual(await page.locator('#planVerdictWord').textContent(), WORDS[v0.word], file + ': the word matches the verdict');
  assert.strictEqual(await attr(), v0.word, file + ': data-verdict matches the verdict');

  // room is the edge
  if (!v0.atCap && !v0.guardrails && v0.word !== 'short') {
    await setField('spending', v0.spending + v0.room);
    assert.strictEqual(await page.evaluate(() => window.fireProjection.depletedAge), null, file + ': base + room lasts');
    await setField('spending', v0.spending + v0.room + 1000);
    assert.notStrictEqual(await page.evaluate(() => window.fireProjection.depletedAge), null, file + ': base + room + 1000 runs out');
    await setField('spending', v0.spending);
  }

  // A Comfortable plan leads with the spending that keeps it so: typed in, with history and (US) its own plan counted, the word stays;
  // the most the money lasts with, told second, does not keep it.
  if (v0.word === 'comfortable' && !v0.guardrails) {
    await page.evaluate(() => { window.__test_flushVerdictHist(); window.__test_flushGuidance(); });
    const v = await verdict();
    const [extra, most] = await page.evaluate((ns) => ns.map((n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(n)), [v.comfortable, v.shown]);
    assert(v.comfortable > 0 && v.comfortable < v.shown, file + ': a Comfortable amount under the most: ' + JSON.stringify([v.comfortable, v.shown]));
    assert((await text()).includes(`You could spend about ${extra} more a year (today's dollars) and stay Comfortable. The most your money lasts with is about ${most} more`), file + ': leads with it: ' + (await text()));
    for (const [d, word] of [[v.comfortable, 'comfortable'], [v.shown, 'tight']]) {
      await setField('spending', v0.spending + d);
      await page.evaluate(() => { window.__test_flushVerdictHist(); window.__test_flushGuidance(); });
      assert.strictEqual((await verdict()).word, word, `${file}: ${d} more a year reads ${word}`);
    }
    await setField('spending', v0.spending);
    await page.evaluate(() => { window.__test_flushVerdictHist(); window.__test_flushGuidance(); });
  }

  // historical line (arrives after the 500 ms debounce), then the status bar
  const HIST_RE = /Held up in (\d+% of|all) \d+ past starting years \(1928–\d{4}\)/;
  const BAR_RE = /^(Comfortable · \+\$[\d.]+K?\/yr comfortably|Tight · \+\$[\d.]+K\+?\/yr room) · \d+% historical$/;
  const histArrived = () => page.waitForFunction((src) => new RegExp(src).test(document.getElementById('planVerdictHist').textContent), HIST_RE.source);
  const bar = () => page.locator('#planStatusText').textContent();
  await histArrived();
  await page.locator('[data-verdict-action="bad-years"]').click();
  assert.strictEqual(await page.locator('#chartGroupHistBtn').getAttribute('aria-checked'), 'true', file + ': the link opens the historical chart view');
  await page.evaluate(() => document.getElementById('chartGroupProjectionBtn').click());
  await flush();
  const vNow = await verdict();
  assert((await bar()).startsWith(WORDS[vNow.word]), file + ': the bar starts with the word: ' + (await bar()));
  if (!vNow.guardrails && vNow.shown > 0 && vNow.word !== 'short') {
    await histArrived();
    assert(BAR_RE.test(await bar()), file + ': default bar text: ' + (await bar()));
  }

  // scenario: the verdict ignores history
  const crashMs = await page.evaluate(() => ({ kind: 'crash', crashes: [{ age: window.__test_getState().ageA + 3, drop: 40, fallYears: 2, recoverPct: 50, recoverYears: 3, inflation: 9, bondReturn: 2 }] }));
  await page.evaluate((ms) => window.__test_runMarketScenario(ms), crashMs);
  await flush();
  assert(/Inside the scenario:/.test(await page.locator('#planVerdictHist').textContent()), file + ': scenario line: ' + (await page.locator('#planVerdictHist').textContent()));
  assert(!/% historical/.test(await bar()), file + ': no historical clause in the bar under a scenario: ' + (await bar()));
  await page.evaluate(() => window.__test_revertMarketScenario());
  await flush();
  await histArrived();
  assert(!/Inside the scenario/.test(await page.locator('#planVerdictHist').textContent()), file + ': scenario line gone after revert');
  assert(/% historical/.test(await bar()), file + ': bar has history again: ' + (await bar()));

  // short
  await setField('spending', 250000);
  assert.strictEqual(await attr(), 'short', file + ': 250000 a year is short');
  const shortText = await text();
  assert(/runs out (at|during the plan's last year,) (A's |B's )?age \d+/.test(shortText), file + ': says when it runs out: ' + shortText);
  // A couple's ages are on one partner's scale, named: the default household ends on B's life expectancy (B is younger).
  const s0 = await page.evaluate(() => window.__test_getState());
  if (!s0.singlePerson && s0.lifeExpectancyB - s0.ageB > s0.lifeExpectancyA - s0.ageA) assert(/runs out at B's age \d+\. .*to make it through B's age \d+(, or about \$[\d.]+K less to keep your home)?\.$/.test(shortText), file + ': ages on the scale of B: ' + shortText);
  assert(/less a year/.test(shortText), file + ': says how much less: ' + shortText);
  assert.strictEqual(await page.locator('#shortfallBanner').count(), 0, file + ': no shortfall banner (the moves card replaces it)');
  // the cut figure pins the gauge open too, with today's spending past the most the plan supports; a second click unpins it
  const vs = await page.evaluate(() => window.__test_planVerdict());
  const fmt = (n) => page.evaluate((n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(n || 0), n);
  await page.locator('#planVerdictText .verdict-room').click();
  await page.locator('#planVerdictGauge').waitFor({ state: 'visible' });
  const shortGauge = await page.locator('#planVerdictGauge').textContent();
  assert(shortGauge.includes('you: ' + (await fmt(250000))), file + ': short gauge you label: ' + shortGauge);
  assert(shortGauge.includes('most it supports: ' + (await fmt(250000 + vs.shown))), file + ': short gauge most label: ' + shortGauge);
  await page.locator('#planVerdictText .verdict-room').click();
  await page.mouse.move(0, 0); // so a hover over the room figure cannot hold the gauge open
  await page.locator('#planVerdictGauge').waitFor({ state: 'hidden' });
  assert(!/\$0 less/.test(shortText), file + ': never $0 less');
  assert(/^Short · runs out at (A's |B's )?age \d+/.test(await bar()), file + ': short bar: ' + (await bar()));
  await setField('spending', v0.spending);
  await page.evaluate(() => window.__test_flushVerdictHist()); // or the last spending's history sets the word
  if (!v0.atCap && !v0.guardrails && v0.shown > 0) assert.strictEqual(await page.locator('#planVerdictGauge').isHidden(), true, file + ': the gauge is not pinned open after a Short plan');

  // The home takes over (trust review A2): a plan that lasts only by spending the home says when the savings run out, on the
  // verdict, the bar and the tile, and what keeps the home; the default one shows its room with and without the home.
  if (!v0.atCap && !v0.guardrails && v0.shown > 0) {
    assert(/The most your money lasts with is about \$[\d.]+K? more, or about \$[\d.]+K? and keep your home\./.test(await text()), file + ': room with and without the home: ' + (await text()));
    assert.strictEqual(await page.locator('#lastsLabel').textContent(), 'Investments last through', file + ': tile label');
    // Just under the edge the plan still needs the home: the gauge's green ends at the most that keeps it, left of today's spending.
    await setField('spending', v0.spending + v0.room - 2000);
    const g = await page.evaluate(() => {
      const el = document.getElementById('planVerdictGauge');
      return { home: window.__test_planVerdict().homeDrawAge, green: parseFloat(/var\(--green\) ([\d.]+)%/.exec(el.innerHTML)[1]), you: parseFloat(el.querySelector('.gauge-marker').style.left) };
    });
    assert(g.home !== null && g.green < g.you, file + ': the gauge is not green at a spending that needs the home: ' + JSON.stringify(g));
    // It names the most that keeps the home, the figure of the sentence, not the most the home pays for.
    assert(/^\$0most that keeps your home: \$[\d.]+Kyou: \$[\d.]+K$/.test(await page.locator('#planVerdictGauge').textContent()), file + ': the gauge\'s labels on the home: ' + (await page.locator('#planVerdictGauge').textContent()));
    await setField('spending', v0.spending + v0.room);
    const run = await page.evaluate(() => { const s = window.__test_planVerdict(); return { home: s.homeDrawAge, gone: s.depletedAge, end: window.fireProjectionRows.at(-1).investable, age: window.__test_getState().ageA, ageB: window.__test_getState().ageB }; });
    assert(run.gone === null && run.home !== null && run.end < 1, file + ': the edge plan ends on the home: ' + JSON.stringify(run));
    const at = `B's age ${run.home - run.age + run.ageB}`;
    assert.strictEqual(await attr(), 'tight', file + ': a plan that spends the home is Tight');
    await page.evaluate(() => window.__test_flushGuidance());
    assert((await page.locator('#movesHead').textContent()).startsWith(`Tight in the projection: your savings run out at ${at} and your home pays the rest.`), file + ': the moves head: ' + (await page.locator('#movesHead').textContent()));
    // Which of the two sentences depends on the year the plan starts in.
    const gaps = await page.evaluate(() => window.__test_planVerdict().homeFillsGaps);
    const retiring = await page.evaluate(() => window.__test_planVerdict().retiring);
    assert((await text()).startsWith(`${retiring}, your savings run out at ${at}. ${gaps ? "Your home's value then fills the gaps, and your plan lasts" : "From then on you live off your home's value,"} through B's age 100. To keep your home, spend about $`), file + ': the home takes over: ' + (await text()));
    assert(/ less a year \(today's dollars\)\.$/.test(await text()) && !/more a year|room to spend/.test(await text()), file + ': the cut that keeps the home, and no room offered: ' + (await text()));
    assert.deepStrictEqual(await page.locator('#lastsLabel, #lastsTo, #lastsSub').allTextContents(), ['Investments run out at', at, 'Then your home pays the rest'], file + ': the tile');
    assert((await bar()).startsWith(`Tight · savings run out at ${at}, ${gaps ? 'home fills the gaps' : 'then the home'}`) && !/room/.test(await bar()), file + ': the bar: ' + (await bar()));
    await histArrived();
    assert(/\), counting your home · /.test(await page.locator('#planVerdictHist').textContent()), file + ': the history line counts the home: ' + (await page.locator('#planVerdictHist').textContent()));
    await setField('spending', v0.spending);
  }

  // unfixable (US): rent so high that no spending cut helps
  if (file === 'Planner_US.html') {
    await page.evaluate(() => document.getElementById('rentBtn').click());
    await setField('spending', 0);
    await setField('rent', RENT);
    assert.strictEqual(await attr(), 'short', file + ': huge rent is short');
    assert(/Cutting household spending alone can't fix this/.test(await text()), file + ': unfixable wording: ' + (await text()));
    assert.strictEqual(await page.locator('#planVerdictGauge').count(), 0, file + ': no gauge when unfixable');
    await page.evaluate(() => document.getElementById('ownBtn').click());
    await setField('spending', v0.spending);
  }

  // gauge: the room figure pins a bar open; it never shows without a room to spend, with guardrails, or when unfixable
  if (!v0.atCap && !v0.guardrails && v0.shown > 0) {
    const gauge = page.locator('#planVerdictGauge');
    await page.locator('.verdict-room').click();
    await gauge.waitFor({ state: 'visible' });
    const gaugeText = await gauge.textContent();
    assert(gaugeText.includes('you: ' + (await fmt(v0.spending))), file + ': gauge you label: ' + gaugeText);
    assert(gaugeText.includes('most it supports: ' + (await fmt(v0.spending + v0.shown))), file + ': gauge most label: ' + gaugeText);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, file + ': no horizontal scroll with the gauge open');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator('.verdict-room').click();
    await gauge.waitFor({ state: 'hidden' });
  }

  // spending tiers: no gauge (a tier replaces the base spending the marker shows), the sentence stays
  if (!v0.atCap && !v0.guardrails && v0.shown > 0) {
    await page.evaluate(() => document.querySelector('[data-dyn-add="spendingTiers"]').click());
    await flush();
    assert.strictEqual(await page.evaluate(() => window.__test_getState().spendingTiers.length), 1, file + ': a spending tier was added');
    assert.strictEqual(await page.locator('#planVerdictGauge').count(), 0, file + ': no gauge with a spending tier');
    assert(/more a year|less a year/.test(await text()), file + ': the sentence still shows the room with a tier: ' + (await text()));
    await page.evaluate(() => document.querySelector('[data-dyn-remove="0"]').click());
    await flush();
    assert.strictEqual(await page.evaluate(() => window.__test_getState().spendingTiers.length), 0, file + ': the tier was removed');
  }

  // different retirement ages (couple)
  const single = await page.evaluate(() => window.__test_getState().singlePerson);
  if (!single) {
    await setField('retireAgeA', 55);
    await setField('retireAgeB', 57);
    assert(/Retiring at A 55 \/ B 57/.test(await text()), file + ': differing ages: ' + (await text()));
    await setField('retireAgeB', 55);
    assert(/Retiring at 55,/.test(await text()), file + ': equal ages read once: ' + (await text()));
  }

  // guardrails
  await setField('guardrailsEnabled', true);
  const vg = await verdict();
  if (!vg.depletedAge) {
    assert(/Guardrails/.test(await text()), file + ': guardrails sentence: ' + (await text()));
    assert.strictEqual(vg.guardrails, true, file + ': guardrails flagged');
    assert.strictEqual(await page.locator('#planVerdictGauge').count(), 0, file + ': no gauge with guardrails');
    assert(/cuts up to \d+%|no guardrail cuts/.test(await bar()), file + ': guardrail bar text: ' + (await bar()));
  }
  await setField('guardrailsEnabled', false);

  // nominal mode
  await page.evaluate(() => document.getElementById('nominalBtn').click());
  await flush();
  assert(/today's dollars/.test(await text()), file + ': the room is in today\'s dollars even in future-dollar view');
  await page.evaluate(() => document.getElementById('realBtn').click());

  // history sets the word (feedback B4): the backtest ignores the fixed return, so more spending drops it under 80% while a
  // higher return keeps the average-market room over 10%. Then a lower return makes the room small too: Tight on both.
  const histSpending = file.includes('Canada') ? 70000 : 66000;
  const returnRate0 = await page.evaluate(() => window.__test_getState().returnRate);
  const settle = () => page.evaluate(() => { window.__test_flushRender(); window.__test_flushVerdictHist(); });
  const HIST_SET_RE = /in an average market\. .*But it runs out in (\d+ of the|every one of the) \d+ historical starting years with a full record\.$/;
  await setField('returnRate', 10);
  await setField('spending', histSpending);
  await settle();
  const vh = await verdict();
  assert(vh.shown / vh.shareBase >= 0.10 && !vh.depletedAge && !vh.guardrails, file + ': the history case has 10% room: ' + JSON.stringify(vh));
  assert.strictEqual(vh.byHistory, true, file + ': history alone sets the word');
  assert.strictEqual(await attr(), 'tight', file + ': history alone makes it Tight');
  assert(HIST_SET_RE.test(await text()), file + ': the sentence says history set the word: ' + await text());
  assert(/^Tight \(history\) · \+\$[\d.]+K\+?\/yr room · \d+% historical$/.test(await bar()), file + ': history bar text: ' + (await bar()));
  const histPct = heldUp(await page.locator('#planVerdictHist').textContent());
  assert(histPct < 80, file + ': the line shows the rate under the line: ' + histPct);
  // While a newer backtest is pending, the history sentence dims with the line; it is undimmed when the backtest lands.
  await setField('spending', histSpending);
  assert.strictEqual(await page.locator('#planVerdictText .verdict-hist-reason.stale').count(), 1, file + ': the history sentence dims while the backtest is pending');
  await settle();
  assert.strictEqual(await page.locator('#planVerdictText .verdict-hist-reason.stale').count(), 0, file + ': the history sentence is undimmed after it lands');
  assert.strictEqual(await page.locator('#planVerdictText .verdict-hist-reason').count(), 1, file + ': the history sentence is still there');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, file + ': no horizontal scroll at 390 with the history sentence');
  await page.setViewportSize({ width: 1280, height: 900 });
  await setField('returnRate', 7);
  await settle();
  const vb = await verdict();
  assert(vb.shown > 0 && vb.shown / vb.shareBase < 0.10, file + ': the both case has some room under 10%: ' + JSON.stringify(vb));
  assert(heldUp(await page.locator('#planVerdictHist').textContent()) < 80, file + ': the both case is under 80% historical');
  assert.strictEqual(await attr(), 'tight', file + ': small room with weak history is Tight');
  assert.strictEqual(vb.byHistory, false, file + ': history does not alone set the word when the room is small too');
  assert(!/in an average market|But it runs out/.test(await text()), file + ': no history sentence when the room is small: ' + (await text()));
  assert(/^Tight · /.test(await bar()), file + ': no (history) in the bar when the room is small: ' + (await bar()));
  await setField('returnRate', returnRate0);
  await setField('spending', v0.spending);

  // feedback B5: a card at its minimum (2% / $25 at 22%, paid off in 96 years) outlives the plan, so the word is Tight with the
  // balance named, the bar says so, and the moves card names the debt with no moves (none of them clears it).
  await page.evaluate(() => (document.getElementById('otherLoansGroup').open = true));
  await page.click('[data-dyn-add="loans"]');
  await page.selectOption('#loan0Type', 'revolving');
  await setField('loan0Balance', 10000);
  await setField('loan0Rate', 22);
  await settle();
  const vd = await verdict();
  assert(vd.debtLeft > 0, file + ': the card is still owed at the end: ' + JSON.stringify(vd));
  assert.strictEqual(await attr(), vd.depletedAge ? 'short' : 'tight', file + ': debt left at the end is Tight (or Short when it runs out)');
  assert(/But \$[\d.,]+K? \(today's dollars\) of debt is still owed at (A's |B's )?age \d+(: the plan never pays it off|, more than everything you own then)\./.test(await text()),
    file + ': the sentence names the debt: ' + (await text()));
  assert(/ · debt left at end( · |$)/.test(await bar()), file + ': the bar names the debt: ' + (await bar()));
  if (!vd.depletedAge) {
    await page.evaluate(() => window.__test_flushGuidance());
    assert(/^Tight: \$[\d.,]+K? \(today's dollars\) of debt is still owed at /.test(await page.locator('#movesHead').textContent()),
      file + ': the moves head names the debt: ' + (await page.locator('#movesHead').textContent()));
    assert.strictEqual(await page.locator('#movesList .move-none').textContent(), 'None of the changes tested here helps on its own.', file + ': no moves for a debt');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, file + ': no horizontal scroll at 390 with the debt sentence');
  await page.setViewportSize({ width: 1280, height: 900 });
  await setField('loan0Balance', 0);
  await settle();
  assert.strictEqual((await verdict()).debtLeft, 0, file + ': a paid card leaves no debt');
  assert(!/of debt is still owed/.test(await text()), file + ': no debt sentence without the debt');

  // mobile
  await page.setViewportSize({ width: 390, height: 844 });
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, file + ': no horizontal scroll at 390');

  assert.deepStrictEqual(errors, [], file + ': page errors ' + errors);
  await page.close();
  console.log('OK ' + file);
}

// The early retirees, loaded as a saved plan: a Short plan that history holds up (W2), and one whose savings end in a working year (W3).
async function runEarly(browser, file) {
  const { key, early, atRetirement } = PLANNERS[file];
  const WORKING = " That is while you are still working: what comes in doesn't cover what goes out.";
  // Paints the saved plan and returns what the verdict says before and after the backtest lands.
  const open = async (patch, word = 'short') => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify({ state: { ...early, ...patch }, mode: 'real' })]);
    await page.goto('file://' + plannerPath(file));
    await page.waitForFunction(() => typeof window.__test_flushRender === 'function' && window.__test_planVerdict() !== null);
    const seen = await page.evaluate(() => {
      const text = (id) => document.getElementById(id).textContent;
      window.__test_flushRender();
      const before = text('planVerdictText');
      window.__test_flushVerdictHist();
      return { before, text: text('planVerdictText'), hist: text('planVerdictHist'), bar: text('planStatusText'), word: window.__test_planVerdict().word,
        wide: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    });
    assert.deepStrictEqual(errors, [], file + ': page errors ' + errors);
    assert.strictEqual(seen.wide, false, file + ': no horizontal scroll at 390');
    assert.strictEqual(seen.word, word, file + ': the early retiree\'s word: ' + JSON.stringify(seen));
    await context.close();
    return seen;
  };

  // W2: the line explains why the two differ, with the plan's own rate, and the bar leaves the rate out.
  for (const returnRate of [7, 6.5]) {
    const v = await open({ returnRate });
    assert.strictEqual(v.hist, `Held up in all 32 past starting years (1928–1959). These runs use what markets actually returned, not the ${returnRate}% this plan assumes. · see them on the chart`, file + ': Short beside a good history');
    assert(/^Short · runs out at age \d+$/.test(v.bar), file + ': the bar leaves the rate out: ' + v.bar);
    assert(!v.text.includes('still working'), file + ': the money runs out in retirement: ' + v.text);
  }

  // W3: after the run-out sentence, before and after the backtest lands; the weak history keeps its plain line and its place in the bar.
  const w = await open({ spending: 45000 });
  for (const t of [w.before, w.text]) assert(/^Retiring at 60, your money runs out at age (3[4-9]|[45]\d)\. /.test(t) && t.includes('.' + WORKING + ' You would need to spend'), file + ': runs out while working: ' + t);
  assert(/^Held up in \d+% of 32 past starting years \(1928–1959\) · see the bad ones$/.test(w.hist) && heldUp(w.hist) < 80, file + ': weak history: ' + w.hist);
  assert(/ · \d+% historical$/.test(w.bar), file + ': weak history stays in the bar: ' + w.bar);
  // With a home, the sentence follows the savings, not the later end of the money.
  const h = await open({ spending: 45000, tenure: 'own', homeValue: 400000 });
  assert(/your savings run out at age \d+\. That is while you are still working: [^.]+\. Then your home pays, and your money runs out at age \d+\. You would/.test(h.text), file + ': the home pays after a working-year end: ' + h.text);
  // A home worth enough pays to the end: the sentence follows the clause that says when the savings run out, and with pay still coming in the home only fills the gaps.
  const lasts = await open({ spending: 45000, tenure: 'own', homeValue: 3000000 }, 'tight');
  assert(/^Retiring at 60, your savings run out at age (3[4-9]|[45]\d)\. /.test(lasts.text) && lasts.text.includes('.' + WORKING + " Your home's value then fills the gaps, and your plan lasts through age 100. ") && /(To keep your home, spend about \$[\d.]+K? less a year \(today's dollars\)|No spending cut alone keeps your home out of it)\.$/.test(lasts.text), file + ': lasts on the home after a working-year end: ' + lasts.text);
  // Savings that come back (an inheritance at 70): the home does not pay every year from then on, so the sentence does not say it.
  const retired = { spending: 60000, ageA: 60, retireAgeA: 60, incomeA: 0, tenure: 'own', homeValue: 1500000, lifeExpectancyA: 95 };
  const ages = /^Retired now, your savings run out at age 6\d\. /;
  const heir = await open({ ...retired, oneTimeIncome: [{ name: 'Inheritance', amount: 900000, age: 70, type: 'inheritance' }] }, 'tight');
  assert(ages.test(heir.text) && heir.text.includes("Your home's value then fills the gaps, and your plan lasts through age 95. ") && !heir.text.includes('From then on') && /, home fills the gaps/.test(heir.bar), file + ': savings that come back: ' + heir.text + ' / ' + heir.bar);
  // Benefits pay most of the costs: nobody lives off the home, so neither the sentence nor the bar says it.
  const pensioner = { ...retired, spending: 32000, ageA: 70, retireAgeA: 70, homeValue: 500000, trad401kA: 0, rothIraA: 0, rrspA: 0, tfsaA: 0, taxable: 0, cash: 3000,
    ...(file === 'Planner_US.html' ? { ssMonthlyA: 3300, ssStartAgeA: 70 } : { cppMonthlyA: 1700, spending: 24000 }) };
  const small = await open(pensioner, 'tight');
  assert(/^Retired now, your savings run out at age \d+\. Your home's value then fills the gaps, and your plan lasts through age 95\. /.test(small.text) && /, home fills the gaps/.test(small.bar), file + ': the home pays a small share: ' + small.text + ' / ' + small.bar);
  // The savings end in the plan's last year: no "from then on".
  const last = await open({ ...pensioner, spending: 60000, lifeExpectancyA: 71, cash: 60000 }, 'tight');
  assert(/^Retired now, your savings run out during the plan's last year, age 71\. Your home's value covers the rest\. /.test(last.text) && /, home covers the rest/.test(last.bar), file + ': the last year: ' + last.text + ' / ' + last.bar);
  // An HSA left when the savings end is not savings that come back: the home still pays most of every year.
  if (file === 'Planner_US.html') {
    const hsa = await open({ ...pensioner, ageA: 66, retireAgeA: 66, cash: 60000, spending: 50000, homeValue: 2500000, ssMonthlyA: 1000, ssStartAgeA: 67, hsaEnabled: true, hsaBalanceA: 30000 }, 'tight');
    assert(/From then on you live off your home's value/.test(hsa.text) && /, then the home/.test(hsa.bar), file + ': an HSA left over: ' + hsa.text + ' / ' + hsa.bar);
  }
  if (file === 'Planner_Canada.html') {
    // Locked-in money that opens later: the bar says "available" as the sentence does.
    const lif = await open({ ...retired, lockedA: 400000, lockedStartAgeA: 66 }, 'tight');
    assert(/your available savings run out at age 6\d\. Your home's value then fills the gaps/.test(lif.text) && /^Tight · available savings run out at age 6\d, home fills the gaps/.test(lif.bar), file + ': locked-in money: ' + lif.text + ' / ' + lif.bar);
  }
  // The near miss: the money runs out in the first retired year (the second for a plan that starts in 2027). And the same household already retired, at 67.
  const near = await open({ spending: atRetirement });
  assert(/^Retiring at 60, your money runs out at age 6[01]\. You would need/.test(near.text), file + ': retired when it runs out: ' + near.text);
  const gone = await open({ spending: 45000, ageA: 67, retireAgeA: 67 });
  assert(/runs out at age \d+\. You would need/.test(gone.text), file + ': already retired: ' + gone.text);
  console.log('OK ' + file + ' (early retirees)');
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
      await run(browser, file);
      await runEarly(browser, file);
    }
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
