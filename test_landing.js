// UI check of the landing page (dist/index.html): its links, the sketch's answer against hand-computed cases, and no sideways
// overflow on a phone, a tablet and a desktop.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

let failed = 0;
const ok = (name, pass, info) => {
  if (!pass) failed++;
  console.log(`${pass ? 'ok' : 'FAIL'} ${name}${pass ? '' : ' — ' + JSON.stringify(info)}`);
};
const dist = path.resolve(__dirname, 'dist');

(async () => {
  const browser = await chromium.launch();
  for (const width of [320, 390, 768, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('file://' + path.join(dist, 'index.html'));
    const set = (v) => page.evaluate((v) => {
      for (const [id, value] of Object.entries(v)) {
        document.getElementById(id).value = value;
        document.getElementById(id).dispatchEvent(new Event('input'));
      }
      return document.getElementById('answer').textContent;
    }, v);
    const links = await page.$$eval('.go a', (as) => as.map((a) => a.getAttribute('href')));
    ok(`${width}: both planners are linked and built`, links.length === 2 && links.every((l) => fs.existsSync(path.join(dist, l))), links);
    // $100,000 at $50,000: 50,000 x 1.03 = 51,500 after the first year, 1,500 x 1.03 = 1,545 after the second; the third is short.
    const short = await set({ savings: 100000, spending: 50000, age: 60 });
    ok(`${width}: two full years from 60 run out at 62`, short === 'Runs out at 62', short);
    // $4,000,000 at $20,000: the growth alone is more than the spending.
    const long = await set({ savings: 4000000, spending: 20000, age: 60 });
    ok(`${width}: spending under the growth lasts`, long === 'Lasts past 100', long);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`${width}: no sideways overflow, no errors`, over <= 0 && !errors.length, { over, errors });
    await page.close();
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
