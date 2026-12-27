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
  let text = '', body = '';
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
    body = await page.evaluate(() => document.querySelector('main').innerText);
    await page.close();
  }
  // Who wrote the planner, what the Canadian one covers, and a homeowner example that pays its property tax and insurance.
  ok('the page says who wrote the planner', body.includes("I'm not a programmer or a tax professional: an AI, Claude, wrote the code and did the checks, and the help says what that means."), body);
  ok('the page tells Canadians what their planner covers', body.includes('The Canadian planner covers CPP, OAS, RRSPs and TFSAs. The example here is American.'), body);
  ok('the example pays property tax and home insurance', example.propertyTax > 0 && example.homeInsurance > 0, example);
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
    return {
      points: rows.map((r) => [r.age, Math.round(r.investable / price(r.year + 1))]),
      atRetirement: Math.round(window.fireProjection.investableAtRetirement),
      depletedAge: window.fireProjection.depletedAge,
      rmd: { age: rmd.age, amount: Math.round(rmd.rmd / price(rmd.year)) },
      history: { lasted: cycles.filter((c) => !c.depletedAge).length, of: cycles.length },
    };
  }, example);
  for (const key of Object.keys(planner)) ok(`the planner gives the same ${key}`, JSON.stringify(planner[key]) === JSON.stringify(shown[key]), { planner: planner[key], shown: shown[key] });
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
