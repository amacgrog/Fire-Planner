// UI check of the landing page (dist/index.html): its links, no sideways overflow from a phone to a desktop, and its example plan
// against the real planner given the same inputs (scripts/landing-example.json).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

let failed = 0;
const ok = (name, pass, info) => {
  if (!pass) failed++;
  console.log(`${pass ? 'ok' : 'FAIL'} ${name}${pass ? '' : ' — ' + JSON.stringify(info)}`);
};
const dist = path.resolve(__dirname, 'dist');
const example = require('./scripts/landing-example.json');

(async () => {
  const browser = await chromium.launch();
  let text = '', body = '', trust = '', checked = '';
  for (const width of [320, 390, 768, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('file://' + path.join(dist, 'index.html'));
    const links = await page.$$eval('.go a', (as) => as.map((a) => a.getAttribute('href')));
    ok(`${width}: both planners are linked and built`, links.length === 2 && links.every((l) => fs.existsSync(path.join(dist, l))), links);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`${width}: no sideways overflow, no errors`, over <= 0 && !errors.length, { over, errors });
    const small = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.textContent));
    ok(`${width}: no text under 16px`, !small.length, small);
    text = await page.evaluate(() => document.querySelector('.sheet').innerText);
    trust = await page.evaluate(() => document.querySelector('.about a[href="Help.html#trust/fixed"]')?.textContent);
    checked = await page.evaluate(() => [...document.querySelectorAll('.hero .checked a')].map((a) => a.getAttribute('href')).join(' '));
    body = await page.evaluate(() => document.querySelector('main').innerText);
    await page.close();
  }
  // Who wrote the planner, what the Canadian one covers, and a homeowner example that pays its property tax and insurance.
  ok('the page says who wrote the planner', body.includes("I'm not a programmer or a tax professional: an AI, Claude, wrote the code and did the checks, and no tax professional has reviewed it. So the planners were compared with tax programs and retirement planners that other people wrote. That turned up mistakes, and the help pages list what was fixed and what's still off."), body);
  ok('the page says how a planner starts and what the Canadian one covers', body.includes('Each planner starts blank: six short steps, and rough figures are fine. Or open its example household first. The Canadian planner covers CPP, OAS, RRSPs and TFSAs; the example on this page is American.'), body);
  ok('the page links that to the help\'s trust page', trust === "what was fixed and what's still off", trust);
  ok('the page says beside the buttons what it was checked against', body.includes('Checked: US federal tax came within $1 of two outside tax programs in 1,224 test households. State tax is an estimate, and the Canadian planner has been checked less. How far to trust the US planner and the Canadian planner.') && checked === 'Help.html#trust Help.html#trust/canada', { checked, body });
  ok('the foot says when it was updated and where to report a mistake, and not to post real numbers', /Last updated [A-Z][a-z]+ \d{1,2}, \d{4}\. Found a mistake\? Report it on the project's page\..*never include your real numbers\./.test(body), body);
  ok('nothing on the sheet is missing', !/undefined|NaN|null|\{\{/.test(text), text);

  const shown = JSON.parse(/const ex = (\{.*\});/.exec(fs.readFileSync(path.join(dist, 'index.html'), 'utf8'))[1]);
  const page = await browser.newPage();
  await page.goto('file://' + path.join(dist, 'Planner_US.html'));
  const planner = await page.evaluate((patch) => {
    window.__test_replaceState(patch);
    document.getElementById('themeToggleBtn').click(); // a full render
    window.__test_flushRender();
    const s = window.__test_getState(), rows = window.fireProjectionRows;
    const price = (year) => Math.pow(1 + s.inflation / 100, year);
    const cycles = window.__test_runHistoricalCycles().cycles;
    const rmd = rows.find((r) => r.rmd > 0);
    const retired = rows.find((r) => r.age >= s.retireAgeA && r.ageB >= s.retireAgeB);
    return {
      besides: Math.round((retired.housing + retired.healthcare) / price(retired.year)),
      points: rows.map((r) => [r.age, Math.round(r.investable / price(r.year + 1))]),
      atRetirement: Math.round(window.fireProjection.investableAtRetirement),
      depletedAge: window.fireProjection.depletedAge,
      rmd: { age: rmd.age, amount: Math.round(rmd.rmd / price(rmd.year)) },
      history: { lasted: cycles.filter((c) => !c.depletedAge).length, of: cycles.length },
    };
  }, example);
  for (const key of Object.keys(planner)) ok(`the planner gives the same ${key}`, JSON.stringify(planner[key]) === JSON.stringify(shown[key]), { planner: planner[key], shown: shown[key] });
  // The household owns its home, and the planner charges the property tax and insurance the example names (first year, today's prices).
  const firstHousing = (patch) => page.evaluate((p) => {
    window.__test_replaceState(p);
    document.getElementById('themeToggleBtn').click();
    window.__test_flushRender();
    return window.fireProjectionRows[0].housing;
  }, patch);
  const costs = example.propertyTax + example.homeInsurance;
  const charged = (await firstHousing(example)) - (await firstHousing({ ...example, propertyTax: 0, homeInsurance: 0 }));
  ok('the example pays property tax and home insurance', costs > 0 && Math.abs(charged - costs) < 0.01, { costs, charged });
  // They save a normal share of their pay, which the page names, and the pay covers it (the example once paid in more than it had).
  const saves = await page.evaluate((patch) => {
    window.__test_replaceState(patch);
    document.getElementById('themeToggleBtn').click();
    window.__test_flushRender();
    const line = (id) => document.getElementById(id).textContent;
    return { paidIn: window.fireProjectionRows[0].contributions, budget: line('planVerdictBudget'), contrib: line('planVerdictContrib') };
  }, example);
  ok('the example saves 9% of its pay', Math.abs(saves.paidIn - 0.09 * (example.incomeA + example.incomeB)) < 0.01, saves);
  ok('the example lives within its pay', /^While you work, about \$[\d,]+ a year is left over/.test(saves.budget) && saves.contrib === '', saves);
  ok('the page says what they save and what their employers add', body.includes(`They each put ${example.k401PayPctA}% of their pay into a 401(k), and their employers add ${example.matchA}%.`) && example.k401PayPctB === example.k401PayPctA && example.matchA > 0 && example.matchB === example.matchA, body);
  // What the stated spending leaves out is on the sheet.
  const usd = (n) => '$' + n.toLocaleString('en-US');
  ok('the page names the home and its mortgage', text.includes(`They own a ${usd(example.homeValue)} home with ${usd(example.mortgage)} left on the mortgage.`), text);
  ok('the page says what spending leaves out', text.includes(`Spending leaves out housing and healthcare, which the plan also pays: about $${Math.round(planner.besides / 1e3)}K in their first retired year.`), { besides: planner.besides, text });
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
