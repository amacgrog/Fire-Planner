// UI check (CI: `npm run test:ui`) of the first screen, both planners (UI brainstorm Q4, Q7, Q8): the headline tiles on a
// neutral surface with colour only on a status figure and four in a row at 1440 px; the status bar that appears, over the
// content column only, once the verdict card has scrolled behind it (above 820 px; checked with real wheel scrolls); the
// one "example household" card on a first visit, which hides the guidance card until the first recorded edit (but not
// Reset); 1100 px, 390x844 and the dark theme.
//   node test_first_screen.js
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');

const KEYS = { 'Planner_US.html': 'fireCouplePlanner.massachusettsOffline.v1', 'Planner_Canada.html': 'fireCouplePlanner.canadaOffline.v1' };
let pass = 0,
  fail = 0;
function ok(desc, cond, detail) {
  if (cond) {
    pass++;
    console.log(`  ok   ${desc}`);
  } else {
    fail++;
    console.log(`  FAIL ${desc}${detail === undefined ? '' : ' — ' + JSON.stringify(detail)}`);
  }
}

async function open(browser, file, viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, colorScheme: opts.dark ? 'dark' : 'light' });
  // For the "verdict is behind the bar" detail: each flip of the status bar's hidden class since load, with the scroll and
  // the heights the verdict observer's margin is built from at that moment.
  await ctx.addInitScript(() => {
    window.__barFlips = [];
    const watch = () => {
      const bar = document.getElementById('planStatusBar');
      if (!bar) return false;
      new MutationObserver(() => {
        const tb = document.querySelector('.topbar'), v = document.getElementById('planVerdict');
        window.__barFlips.push({ t: Math.round(performance.now()), hidden: bar.classList.contains('verdict-in-view'), y: scrollY, tb: tb && tb.offsetHeight, bar: bar.offsetHeight, vBottom: v && Math.round(v.getBoundingClientRect().bottom * 10) / 10 });
      }).observe(bar, { attributes: true, attributeFilter: ['class'] });
      return true;
    };
    if (!watch()) document.addEventListener('DOMContentLoaded', watch);
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function' && window.__test_planVerdict() !== null);
  await page.evaluate(() => window.__test_flushRender());
  return { ctx, page, errors };
}
const box = (page, sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
}, sel);
const barShown = (page) => page.evaluate(() => getComputedStyle(document.getElementById('planStatusBar')).visibility === 'visible');
const exampleMode = (page) => page.evaluate(() => ({
  banner: !document.getElementById('firstRunBanner').hidden,
  guidance: getComputedStyle(document.getElementById('guidanceCard')).display !== 'none',
}));
const near = (a, b) => Math.abs(a - b) <= 1;

async function runSuite(browser, file) {
  console.log(`\n== ${file} ==`);

  // 1. 1440x900, first visit: the example card, the guidance card hidden, the tiles.
  {
    const { ctx, page, errors } = await open(browser, file, { width: 1440, height: 900 });
    const who = await page.locator('#firstRunWho').textContent();
    ok('example card names the example household', /a couple aged 48 and 43/.test(who) && /\$100K each/.test(who), who);
    ok('first visit: card shown, guidance card hidden', JSON.stringify(await exampleMode(page)) === '{"banner":true,"guidance":false}');
    const tiles = await page.evaluate(() => [...document.querySelectorAll('.metrics-primary > .metric')].map((t) => {
      const r = t.getBoundingClientRect(),
        s = t.querySelector('strong');
      return { top: Math.round(r.top), bg: getComputedStyle(t).backgroundColor, over: s.scrollWidth > s.clientWidth || s.getBoundingClientRect().right > r.right, color: getComputedStyle(s).color };
    }));
    const card = await page.evaluate(() => getComputedStyle(document.querySelector('.result-card')).backgroundColor);
    ok('three tiles in one row at 1440 px', tiles.length === 3 && tiles.every((t) => t.top === tiles[0].top), tiles.map((t) => t.top));
    ok('no tile figure overflows', tiles.every((t) => !t.over));
    ok('every tile has the card surface', tiles.every((t) => t.bg === card), { card, bgs: tiles.map((t) => t.bg) });
    const green = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--green').trim());
    ok('"Investments last through" figure is green (a status)', tiles[2].color === 'rgb(22, 163, 74)', { color: tiles[2].color, green });
    ok('a figure with no status is not coloured', tiles[0].color !== tiles[2].color && tiles[1].color === tiles[0].color, tiles.map((t) => t.color));
    const chip = await page.evaluate(() => getComputedStyle(document.getElementById('dashRetireChip')).backgroundColor);
    ok('retire chip has the card surface', chip === card, chip);

    // 2. The status bar (above 820 px): hidden at the top, the sidebar lined up with the content column.
    ok('status bar hidden while the verdict is in view', !(await barShown(page)));
    const panel0 = await box(page, '.panel'),
      content0 = await box(page, '.content');
    ok('sidebar top lines up with the content column at the top', near(panel0.top, content0.top), { panel: panel0.top, content: content0.top });
    // The verdict's history sentence arrives after the backtest (500 ms) and can add a line to the card (it does with CI's
    // fonts), moving the verdict's bottom down past the bar after the bar showed: let it land before scrolling.
    await page.evaluate(() => { window.__test_flushRender(); window.__test_flushVerdictHist(); });
    await page.mouse.move(900, 600);
    let panelBefore = null;
    for (let i = 0; i < 30 && !(await barShown(page)); i++) {
      panelBefore = await box(page, '.panel');
      await page.mouse.wheel(0, 40);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(300);
    ok('status bar shows once the verdict scrolled behind it (wheel)', await barShown(page));
    const bar = await box(page, '#planStatusBar'),
      topbar = await box(page, '.topbar'),
      content = await box(page, '.content'),
      panel = await box(page, '.panel'),
      verdict = await box(page, '#planVerdict');
    ok('bar is stuck under the top bar', near(bar.top, topbar.bottom), { bar: bar.top, topbar: topbar.bottom });
    ok('bar covers the content column only', near(bar.left, content.left) && near(bar.right, content.right) && bar.left >= panel.right, { bar, content, panelRight: panel.right });
    const layout = await page.evaluate(async () => {
      const cs = getComputedStyle(document.documentElement);
      const margin = document.querySelector('.topbar').offsetHeight + document.getElementById('planStatusBar').offsetHeight;
      const fresh = await new Promise((resolve) => {
        const io = new IntersectionObserver((es) => { io.disconnect(); resolve(es[es.length - 1].isIntersecting); }, { rootMargin: `-${margin}px 0px 0px 0px` });
        io.observe(document.getElementById('planVerdict'));
      });
      return { margin, freshObserverSaysInView: fresh, flips: window.__barFlips.slice(-6), y: scrollY, topbarH: cs.getPropertyValue('--topbar-h'), statusH: cs.getPropertyValue('--plan-status-h'), topbarOffset: document.querySelector('.topbar').offsetHeight, barOffset: document.getElementById('planStatusBar').offsetHeight, banner: !document.getElementById('firstRunBanner').hidden };
    });
    ok('verdict is behind the bar', verdict.bottom <= bar.bottom + 1, { verdict: verdict.bottom, bar: bar.bottom, verdictTop: verdict.top, topbar: topbar.bottom, ...layout });
    ok('sidebar was already stuck, so the bar appearing moved it by no more than the last wheel step', panelBefore && panel.top >= panelBefore.top - 41, { before: panelBefore && panelBefore.top, after: panel.top });
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(300);
    const stuck1 = (await box(page, '.panel')).top;
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(300);
    ok('sidebar stays stuck while the bar shows', near(stuck1, (await box(page, '.panel')).top));
    await page.click('#planStatusBar');
    await page.waitForTimeout(900);
    const metricsTop = (await box(page, '.metrics-primary')).top;
    ok('clicking the bar scrolls to the tiles', metricsTop > 0 && metricsTop < 400, metricsTop);
    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -300);
    await page.waitForTimeout(500);
    ok('wheel back to the top: bar hidden again', !(await barShown(page)));

    // The panel closed, the bar following the content column: test_input_rail.js check 19.
    ok('no page errors (1440)', errors.length === 0, errors);
    await ctx.close();
  }

  // 3. A wide window: .content stops at 1400 px, the bar with it.
  {
    const { ctx, page } = await open(browser, file, { width: 2000, height: 900 });
    await page.mouse.move(1200, 600);
    for (let i = 0; i < 30 && !(await barShown(page)); i++) {
      await page.mouse.wheel(0, 60);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(300);
    const bar = await box(page, '#planStatusBar'),
      content = await box(page, '.content');
    ok('2000 px: bar matches the content column', near(bar.left, content.left) && near(bar.right, content.right), { bar, content });
    await ctx.close();
  }

  // 4. What ends example mode: a click-only sidebar button, the withdrawal-rate box; not Reset.
  {
    const { ctx, page } = await open(browser, file, { width: 1440, height: 900 });
    await page.evaluate(() => document.getElementById('rentBtn').click());
    ok('a click-only sidebar button ends example mode', JSON.stringify(await exampleMode(page)) === '{"banner":false,"guidance":true}');
    await ctx.close();
  }
  {
    const { ctx, page } = await open(browser, file, { width: 1440, height: 900 });
    await page.locator('.swr-input').first().fill('3.5');
    await page.locator('.swr-input').first().dispatchEvent('change');
    ok('the withdrawal-rate box ends example mode', JSON.stringify(await exampleMode(page)) === '{"banner":false,"guidance":true}');
    await ctx.close();
  }
  {
    const { ctx, page } = await open(browser, file, { width: 1440, height: 900 });
    await page.click('#resetBtn');
    await page.evaluate(() => window.__test_flushRender());
    await page.waitForTimeout(400);
    ok('Reset keeps example mode', JSON.stringify(await exampleMode(page)) === '{"banner":true,"guidance":false}');
    ok('Reset on a first visit saves nothing', (await page.evaluate((k) => localStorage.getItem(k), KEYS[file])) === null);
    await ctx.close();
  }

  // 5. 1000 px: two tiles in row 1, the last full width under them.
  {
    const { ctx, page } = await open(browser, file, { width: 1000, height: 900 });
    const tops = await page.evaluate(() => [...document.querySelectorAll('.metrics-primary > .metric')].map((t) => Math.round(t.getBoundingClientRect().top)));
    ok('1000 px: tiles two to a row', tops.length === 3 && tops[0] === tops[1] && tops[2] > tops[0], tops);
    await ctx.close();
  }

  // 6. 390x844: the card, the bar as before, no overflow, tiles two to a row.
  {
    const { ctx, page, errors } = await open(browser, file, { width: 390, height: 844 });
    ok('390: example card visible', await page.locator('#firstRunBanner').isVisible());
    ok('390: status bar visible on the section screen (the show-all start)', await barShown(page));
    ok('390: no horizontal overflow', !(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)));
    await page.evaluate(() => window.__test_phoneScreen('dashboard'));
    await page.evaluate(() => window.__test_flushRender());
    const tl = await page.evaluate(() => [...document.querySelectorAll('.metrics-primary > .metric')].map((t) => ({ left: Math.round(t.getBoundingClientRect().left), top: Math.round(t.getBoundingClientRect().top) })));
    ok('390: tiles two to a row', tl.length === 3 && new Set(tl.map((t) => t.left)).size === 2 && tl[0].top === tl[1].top, tl);
    ok('390: no horizontal overflow on the dashboard', !(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)));
    ok('no page errors (390)', errors.length === 0, errors);
    await ctx.close();
  }

  // 7. Dark theme: dark card surface, no old pastel figure colour.
  {
    const { ctx, page } = await open(browser, file, { width: 1440, height: 900 }, { dark: true });
    const r = await page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      card: getComputedStyle(document.querySelector('.result-card')).backgroundColor,
      tiles: [...document.querySelectorAll('.metric')].map((t) => getComputedStyle(t).backgroundColor),
      colors: [...document.querySelectorAll('.metric strong')].map((s) => getComputedStyle(s).color),
    }));
    ok('dark: tiles use the dark card surface', r.theme === 'dark' && r.tiles.every((c) => c === r.card), r);
    ok('dark: no old pastel figure colour', !r.colors.some((c) => ['rgb(110, 231, 183)', 'rgb(252, 211, 77)', 'rgb(253, 164, 175)'].includes(c)), r.colors);
    await ctx.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  await runSuite(browser, 'Planner_US.html');
  await runSuite(browser, 'Planner_Canada.html');
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
