// UI check of the year table's sideways scroll ("Selected retirement timeline"), both planners at desktop and phone widths: the age
// column stays put and opaque while the other columns pass under it, the right edge fades only while columns are cut off there, and
// the page itself does not scroll sideways. The scroll is a real wheel gesture.
// In CI through `npm run test:ui`; run alone with `npm run build && node -r ./tests/helpers/show-all-sections.js test_year_table.js`.
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');

let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) { pass++; console.log(`  ok   ${desc}`); }
  else { fail++; console.log(`  FAIL ${desc}${detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); }
}

const WRAP = '#timelineTableScroll .table-wrap';
const read = (page) => page.evaluate((sel) => {
  const box = document.getElementById('timelineTableScroll'), wrap = document.querySelector(sel), w = wrap.getBoundingClientRect();
  const row = document.querySelector('#projectionRows tr'), head = document.getElementById('ageAHead');
  const at = (el) => { // what is painted in the middle of the cell: the cell itself, not a column passing over it
    const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { left: r.left - w.left - wrap.clientLeft, onTop: !!hit && el.contains(hit), bg: getComputedStyle(el).backgroundColor };
  };
  return {
    ageWidths: [row.cells[0].offsetWidth, row.cells[1].offsetWidth], left: wrap.scrollLeft, hidden: wrap.scrollWidth - wrap.clientWidth - wrap.scrollLeft,
    more: box.classList.contains('more-right'), scrolled: box.classList.contains('scrolled'),
    age: at(row.cells[0]), head: at(head), next: at(row.cells[1]).left, nextWidth: row.cells[0].offsetWidth,
    pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
}, WRAP);
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 5000 }).then(() => true, () => false);
const hasClass = (page, cls, on) => until(page, ([c, v]) => document.getElementById('timelineTableScroll').classList.contains(c) === v, [cls, on]);
const opaque = (bg) => /^rgb\(/.test(bg);
const frozen = (c) => Math.abs(c.left) < 1 && c.onTop && opaque(c.bg);

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html'])
      for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
        console.log(`${file}, ${name}`);
        const page = await browser.newPage({ viewport });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto('file://' + plannerPath(file));
        await page.evaluate(() => { window.__test_flushRender(); window.__test_revealCard('timelineTableCard'); });
        await page.locator(WRAP).scrollIntoViewIfNeeded();
        ok('1 the fade shows at the start', await hasClass(page, 'more-right', true));
        let r = await read(page);
        ok('1 columns are cut off, and the frozen column has no shadow yet', r.hidden > 1 && !r.scrolled, r);

        await page.locator(WRAP).hover();
        await page.mouse.wheel(100, 0);
        ok('2 a sideways wheel scrolls the table', await until(page, (s) => document.querySelector(s).scrollLeft >= 99, WRAP));
        await hasClass(page, 'scrolled', true);
        r = await read(page);
        ok('2 the age cell and its header stay at the left edge, on top and opaque', frozen(r.age) && frozen(r.head), r);
        ok('2 the next column has moved under it', r.next < r.nextWidth - 90, r);
        ok('2 a couple\'s two age columns are narrow', r.ageWidths.every((w) => w < 80), r.ageWidths);
        ok('2 the shadow and the fade are both on', r.scrolled && r.more, r);

        await page.mouse.wheel(5000, 0);
        ok('3 the fade goes at the right end', await hasClass(page, 'more-right', false));
        r = await read(page);
        ok('3 the last column is reached with the age still shown', r.hidden <= 1 && frozen(r.age), r);

        await page.evaluate(() => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; });
        r = await read(page);
        ok('4 the frozen cells are opaque in the other theme too', opaque(r.age.bg) && opaque(r.head.bg), r);

        await page.evaluate((s) => { document.querySelector(s).scrollLeft = 0; }, WRAP);
        ok('5 back at the start: the fade is back, the shadow gone', (await hasClass(page, 'more-right', true)) && (await hasClass(page, 'scrolled', false)));
        // A card wide enough for every column: nothing is cut off, so no fade (the ResizeObserver, not a scroll).
        await page.evaluate(() => { document.getElementById('timelineTableScroll').style.width = '1400px'; });
        ok('6 no fade when every column fits', await hasClass(page, 'more-right', false));
        await page.evaluate(() => { document.getElementById('timelineTableScroll').style.width = ''; });
        ok('6 the fade returns when they no longer do', await hasClass(page, 'more-right', true));

        // Amounts of $10 million and more are written in full. The plan starts with a $12 million brokerage balance.
        await page.evaluate(() => { const el = document.getElementById('taxable'); el.value = '12,345,678'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); window.__test_flushRender(); });
        const cells = await page.evaluate(() => [...document.querySelectorAll('#projectionRows td')].map((c) => c.textContent).filter((t) => t.startsWith('$')));
        ok('8 amounts over $10 million show in full', cells.some((t) => /^\$\d{2,3},\d{3},\d{3}$/.test(t)) && !cells.some((t) => /[KMB]$/.test(t)), cells.slice(0, 10));

        r = await read(page);
        ok('7 the page does not scroll sideways', !r.pageOverflow);
        ok('7 no page errors', errors.length === 0, errors);
        await page.close();
      }
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
