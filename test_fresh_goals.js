// UI check (CI: `npm run test:ui`): somebody already retired is not offered "When can I retire?" (nor, past 65, cover before
// Medicare), on the page or in the setup, and without pay the chart draws the plan alone; going back to work brings both back.
//   node test_fresh_goals.js
const { chromium } = require('playwright');
const { PLANNERS, reporter, openPlanner } = require('./tests/helpers/fresh-page.js');
const { ok, done } = reporter('test_fresh_goals');

const read = (page) => page.evaluate(() => {
  window.__test_flushRender();
  return {
    chips: [...document.querySelectorAll('#guidanceGoals [data-goal]')].filter((e) => !e.hidden).map((e) => e.dataset.goal),
    boxes: [...document.querySelectorAll('[data-wizard-goal]')].filter((e) => !e.closest('.field').hidden).map((e) => e.dataset.wizardGoal),
    title: document.getElementById('chartTitle').textContent,
    lines: document.getElementById('chartLegend').children.length,
    shift: !document.getElementById('chartShiftModeRow').hidden,
  };
});
const set = (page, patch) => page.evaluate((p) => {
  window.__test_replaceState({ ...window.__test_getState(), ...p });
  window.__test_showState();
}, patch);

(async () => {
  const browser = await chromium.launch();
  for (const P of PLANNERS) {
    const page = await openPlanner(browser, P, { ok });
    await page.click('#setupExampleBtn');
    const retired = { singlePerson: false, ageA: 74, ageB: 70, retireAgeA: 74, retireAgeB: 70, incomeA: 0, incomeB: 0 };
    await set(page, retired);
    let s = await read(page);
    const gone = (list) => !list.includes('retire') && !list.includes('aca') && list.includes('spend') && list.includes('survivor');
    ok(`${P.name}, retired: the chips`, gone(s.chips), s.chips);
    ok(`${P.name}, retired: the setup's goals`, gone(s.boxes), s.boxes);
    ok(`${P.name}, retired: the plan's line alone`, s.title === 'Total assets by age' && s.lines === 1 && !s.shift, s);
    await set(page, { incomeA: 60000 });
    s = await read(page);
    ok(`${P.name}, still paid past 70: no other date, the plan's line alone`, s.title === 'Total assets by age' && s.lines === 1 && !s.shift, s);
    await set(page, { ageA: 68, ageB: 67, retireAgeA: 68, retireAgeB: 67 });
    s = await read(page);
    ok(`${P.name}, retired now with pay entered: no retirement-age goal, but the dates are compared`, gone(s.chips) && gone(s.boxes) && /^If you retired/.test(s.title) && s.lines === 3, s);
    await set(page, { ageA: 60, ageB: 58, retireAgeA: 64, retireAgeB: 62, incomeA: 60000 });
    s = await read(page);
    const all = ['retire', ...(P.name === 'US' ? ['aca'] : [])];
    ok(`${P.name}, working: offered again`, all.every((k) => s.chips.includes(k) && s.boxes.includes(k)), s);
    ok(`${P.name}, working: the dates are compared`, /^If you retired/.test(s.title) && s.lines === 3 && s.shift, s);
    await page.context().close();
  }
  await browser.close();
  done();
})();
