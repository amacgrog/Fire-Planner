// The full-screen chart: Key, Notes, double-tap, the header icons; and the touch readout (shown while a finger is down, at the edge away from it), both planners
const { chromium } = require('playwright');
const path = require('path');
const SHOTS = process.env.SHOTS_DIR;

let failed = 0;
function ok(name, cond, detail) {
  if (cond) return;
  failed++;
  console.error('FAIL ' + name + (detail === undefined ? '' : ' ' + JSON.stringify(detail)));
}
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));

async function open(browser, file, viewport) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2, colorScheme: 'dark' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', file));
  await page.waitForFunction(() => typeof window.__test_phoneScreen === 'function');
  await page.evaluate(() => window.__test_phoneScreen('dashboard'));
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  return { ctx, page, errors, touch };
}
const parts = (page) =>
  page.evaluate(() => {
    const shown = (s) => document.querySelector(s).getClientRects().length > 0;
    return {
      key: shown('#chartLegend'), notes: shown('#chartNotes'), options: shown('#chartToolbar #chartGroupRow'), xaxis: shown('#chartXAxisRow'),
      title: shown('#chartTitle'), close: shown('#chartCollapseBtn'), expand: shown('#chartExpandBtn'), keyBtn: shown('#chartKeyBtn'),
      keyPressed: document.getElementById('chartKeyBtn').getAttribute('aria-pressed'), notesPressed: document.getElementById('chartNotesBtn').getAttribute('aria-pressed'),
      wrap: document.querySelector('.chart-wrap').clientHeight,
    };
  });
// The point at a share (0 to 1) of the plot's width, at mid height.
const plotPoint = (page, share) =>
  page.evaluate((f) => {
    const r = document.getElementById('chart').getBoundingClientRect(), pads = window.__test_chartPads();
    const p = document.getElementById('chartGroupCashFlowBtn').classList.contains('active') ? pads.cashFlow : pads.projection;
    return { x: r.left + p.l + (r.width - p.l - p.r) * f, y: r.top + r.height / 2 };
  }, share);
const readout = (page, id) =>
  page.evaluate((i) => {
    const t = document.getElementById(i), r = t.getBoundingClientRect(), c = document.getElementById('chart').getBoundingClientRect(),
      m = document.getElementById('cashFlowMark').getBoundingClientRect();
    return { shown: r.width > 0, l: r.left, r: r.right, top: r.top, bottom: r.bottom, cl: c.left, cr: c.right, ctop: c.top, cbottom: c.bottom, mark: m.width > 0 ? { l: m.left, r: m.right, t: m.top, b: m.bottom } : null };
  }, id);
async function doubleTap(page, p) {
  await page.touchscreen.tap(p.x, p.y);
  await page.touchscreen.tap(p.x, p.y);
  await settle(page);
}

// A finger at each share: the readout is inside the chart, clear of the finger, and gone on release.
// Neighbours in the list are over 40 px apart: two quick touches closer than that are a double-tap in full screen (chart-toolbar.js,
// DOUBLE_TAP_MOVE), which hides the key and redraws the chart under the next touch. 0.47 then 0.53 failed that way on a fast machine.
async function checkTouch(t, tag, id) {
  for (const share of [0.03, 0.53, 0.3, 0.7, 0.47, 0.97]) {
    const p = await plotPoint(t.page, share);
    await t.touch('touchStart', [p]);
    const o = await readout(t.page, id);
    ok(`${tag} ${share}: shown`, o.shown, o);
    ok(`${tag} ${share}: clear of the finger, on the other side`, share < 0.5 ? o.l > p.x : o.r < p.x, { p, o });
    ok(`${tag} ${share}: inside the chart`, o.l >= o.cl - 0.5 && o.r <= o.cr + 0.5 && o.top >= o.ctop - 0.5 && o.bottom <= o.cbottom + 0.5, o);
    if (id === 'cashFlowTooltip') {
      ok(`${tag} ${share}: the bar under the finger is marked`, o.mark && o.mark.l <= p.x + 0.5 && o.mark.r >= p.x - 0.5, { p, o });
      ok(`${tag} ${share}: the readout does not cover the marked bar`, o.mark && (o.l >= o.mark.r || o.r <= o.mark.l), o);
    }
    if (SHOTS && (share === 0.3 || share === 0.97)) await t.page.screenshot({ path: path.join(SHOTS, `${tag.replace(/[^\w]+/g, '-')}-${share}.png`) });
    await t.touch('touchEnd', []);
    const after = await readout(t.page, id);
    ok(`${tag} ${share}: gone on release`, !after.shown && !after.mark, after);
  }
  // A quick tap leaves nothing behind (the browser's mouse events after a tap do not bring it back).
  const p = await plotPoint(t.page, 0.3);
  await t.page.touchscreen.tap(p.x, p.y);
  await settle(t.page);
  ok(`${tag}: nothing left after a tap`, !(await readout(t.page, id)).shown);
  // A second finger hides it.
  await t.touch('touchStart', [p]);
  await t.touch('touchStart', [p, { x: p.x + 40, y: p.y }]);
  ok(`${tag}: a second finger hides it`, !(await readout(t.page, id)).shown);
  await t.touch('touchEnd', []);
}

// The touched bar's mark ends at the bar (within its 2 px border and a pixel of rounding): the canvas is read just inside and just
// outside each end, in the middle of the bar. The style's lines are off (In / out), so what is outside is the plot's background (from 0.35 on, clear of the MONEY IN and MONEY OUT labels).
async function checkMark(t, tag) {
  for (const share of [0.35, 0.6, 0.95]) {
    await t.touch('touchStart', [await plotPoint(t.page, share)]);
    const o = await t.page.evaluate(() => {
      const c = document.getElementById('chart'), r = c.getBoundingClientRect(), m = document.getElementById('cashFlowMark').getBoundingClientRect(), pads = window.__test_chartPads().cashFlow;
      const kx = c.width / r.width, ky = c.height / r.height, x = Math.round((m.left + m.width / 2 - r.left) * kx);
      const at = (y) => { const d = c.getContext('2d').getImageData(x, Math.round((y - r.top) * ky), 1, 1).data; return [0, 1, 2].map((k) => Math.round((d[k] * d[3]) / 255)); };
      // A bar's color (weighted by its opacity, a pale hatch included) differs from the plot's background just past its end, which is dark.
      const lit = (d) => Math.max(...d) > 90, differs = (d, e) => d.reduce((n, v, k) => n + Math.abs(v - e[k]), 0) > 15;
      const [ti, to, bi, bo] = [m.top + 5, m.top - 2, m.bottom - 5, m.bottom + 2].map(at);
      return { h: m.height, plot: r.height - pads.t - pads.b, topIn: differs(ti, to), topOut: lit(to), botIn: differs(bi, bo), botOut: lit(bo), px: [ti, to, bi, bo] };
    });
    ok(`${tag} ${share}: the mark is as tall as its bar`, o.topIn && !o.topOut && o.botIn && !o.botOut && o.h < o.plot, o);
    await t.touch('touchEnd', []);
  }
}
// The phone's normal view: the head's buttons at the right, and Key folds the key, which stays folded after a reload.
async function checkKeyFold(t, us) {
  const read = () => t.page.evaluate(() => {
    const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width }; };
    const btn = document.getElementById('chartLegendBtn');
    return { legend: box('#chartLegend'), key: box('#chartLegendBtn'), expand: box('#chartExpandBtn'), pin: box('#mainChartCard .card-pin'), head: box('#mainChartCard .result-head'), text: btn.textContent, open: btn.getAttribute('aria-expanded'), wrap: box('.chart-wrap').t - box('#mainChartCard').t };
  });
  const a = await read();
  ok(us + ' key: open, under the buttons', a.legend.w > 0 && a.legend.t >= a.key.b && a.open === 'true' && a.text === 'Key ▴', a);
  ok(us + ' key: the buttons sit at the right edge', Math.abs(a.pin.r - a.head.r) <= 1 && a.expand.r <= a.pin.l && a.pin.l - a.expand.r <= 14 && Math.abs(a.key.l - a.head.l) <= 1, a);
  await t.page.click('#chartLegendBtn');
  const b = await read();
  ok(us + ' key: folded, the chart moves up', b.legend.w === 0 && b.open === 'false' && b.text === 'Key ▾' && b.wrap < a.wrap && Math.abs(b.pin.r - b.head.r) <= 1, b);
  await t.page.click('#chartExpandBtn');
  await settle(t.page);
  ok(us + ' key: the full screen shows its key all the same', (await parts(t.page)).key);
  await t.page.click('#chartCollapseBtn');
  await settle(t.page);
  await t.page.reload();
  await t.page.waitForFunction(() => typeof window.__test_phoneScreen === 'function');
  await t.page.evaluate(() => window.__test_phoneScreen('dashboard'));
  ok(us + ' key: folded after a reload', (await read()).legend.w === 0);
  await t.page.click('#chartLegendBtn');
  ok(us + ' key: open again', (await read()).legend.w > 0);
}

async function run(browser, file) {
  const us = file.includes('US') ? 'US' : 'CA';
  // 1. The normal view, upright.
  let t = await open(browser, file, { width: 390, height: 844 });
  await t.page.locator('#chart').scrollIntoViewIfNeeded();
  let o = await parts(t.page);
  ok(us + ' normal: key and notes shown, no Key button', o.key && o.notes && !o.keyBtn && o.expand, o);
  await checkKeyFold(t, us);
  await t.page.evaluate(() => document.querySelector('.chart-wrap').scrollIntoView({ block: 'center' }));
  await checkTouch(t, us + ' normal projection', 'chartTooltip');
  await t.page.click('#chartGroupCashFlowBtn');
  await openInOut(t.page);
  await t.page.evaluate(() => document.querySelector('.chart-wrap').scrollIntoView({ block: 'center' }));
  await settle(t.page);
  await checkTouch(t, us + ' normal cash flow', 'cashFlowTooltip');
  await checkMark(t, us + ' normal cash flow');
  // The same with a wide font (a phone's own font, or CI's): the readout wraps more and still ends inside the chart.
  const wide = await t.page.addStyleTag({ content: '#cashFlowTooltip{font-family:Verdana,"DejaVu Sans",sans-serif}' });
  await checkTouch(t, us + ' normal cash flow, wide font', 'cashFlowTooltip');
  await wide.evaluate((e) => e.remove());
  // A double-tap outside full screen changes nothing.
  await doubleTap(t.page, await plotPoint(t.page, 0.5));
  o = await parts(t.page);
  ok(us + ' normal: a double-tap changes nothing', o.key && o.notes, o);
  // The page shifting by itself under a still finger keeps the readout.
  const still = await plotPoint(t.page, 0.5);
  await t.touch('touchStart', [still]);
  await t.page.evaluate(() => scrollBy(0, 3));
  await settle(t.page);
  ok(us + ' normal: a small page shift under a still finger keeps the readout', (await readout(t.page, 'cashFlowTooltip')).shown);
  await t.touch('touchEnd', []);
  // A vertical swipe over the chart scrolls the page and leaves no readout.
  const sp = await plotPoint(t.page, 0.5);
  const y0 = await t.page.evaluate(() => scrollY);
  await t.touch('touchStart', [sp]);
  for (let i = 1; i <= 8; i++) await t.touch('touchMove', [{ x: sp.x, y: sp.y - i * 12 }]);
  await settle(t.page);
  ok(us + ' normal: no readout during a page scroll', !(await readout(t.page, 'cashFlowTooltip')).shown);
  await t.touch('touchEnd', []);
  await t.page.waitForFunction((y) => scrollY > y, y0).catch(() => ok(us + ' normal: the swipe scrolled the page', false));

  // 2. Full screen, opened upright.
  await t.page.click('#chartExpandBtn');
  await settle(t.page);
  o = await parts(t.page);
  ok(us + ' upright full screen: key shown, notes hidden, no expand button', o.key && !o.notes && !o.expand && o.keyBtn && o.close, o);
  if (SHOTS) await t.page.screenshot({ path: path.join(SHOTS, us + '-upright-full.png') });
  await checkTouch(t, us + ' upright full cash flow', 'cashFlowTooltip');
  await t.page.click('#chartCollapseBtn');
  await settle(t.page);
  o = await parts(t.page);
  ok(us + ' closed: the notes are back in the normal view', o.key && o.notes && !o.keyBtn, o);
  ok(us + ' upright: no page errors', t.errors.length === 0, t.errors);
  await t.ctx.close();

  // 3. Full screen on a phone held sideways, wider than 820 px.
  t = await open(browser, file, { width: 915, height: 412 });
  await t.page.locator('#chartExpandBtn').scrollIntoViewIfNeeded();
  await t.page.click('#chartGroupCashFlowBtn');
  await openInOut(t.page);
  await t.page.click('#chartExpandBtn');
  await settle(t.page);
  o = await parts(t.page);
  ok(us + ' sideways: key shown, notes hidden, options shown', o.key && !o.notes && o.options, o);
  const boxes = await t.page.evaluate(() => {
    const out = {};
    for (const id of ['chartKeyBtn', 'chartNotesBtn', 'chartToolbarToggleBtn', 'chartCollapseBtn', 'chartTitle']) {
      const r = document.getElementById(id).getBoundingClientRect();
      out[id] = { l: r.left, r: r.right, t: r.top, b: r.bottom };
    }
    for (const id of ['chartToolbarToggleBtn', 'chartCollapseBtn', 'chartExpandBtn', 'sankeyExpandBtn', 'sankeyCloseBtn']) {
      if (!document.querySelector(`#${id} > svg.chart-icon path`)) out.noIcon = id;
    }
    const b = document.getElementById('chartCollapseBtn').getBoundingClientRect(), i = document.querySelector('#chartCollapseBtn svg').getBoundingClientRect();
    out.off = [i.left + i.width / 2 - b.left - b.width / 2, i.top + i.height / 2 - b.top - b.height / 2];
    return out;
  });
  ok(us + ' sideways: the header buttons sit side by side', boxes.chartKeyBtn.r <= boxes.chartNotesBtn.l && boxes.chartNotesBtn.r <= boxes.chartToolbarToggleBtn.l && boxes.chartToolbarToggleBtn.r <= boxes.chartCollapseBtn.l, boxes);
  ok(us + ' the icons are drawn, the close icon centered', !boxes.noIcon && boxes.off.every((d) => Math.abs(d) <= 0.5), boxes);
  await t.page.click('#chartToolbarToggleBtn');
  await settle(t.page);
  const withKey = await parts(t.page);
  if (SHOTS) await t.page.screenshot({ path: path.join(SHOTS, us + '-sideways-key.png') });
  await checkTouch(t, us + ' sideways cash flow', 'cashFlowTooltip');
  await t.page.click('#chartNotesBtn');
  await settle(t.page);
  o = await parts(t.page);
  ok(us + ' Notes shows the notes', o.notes && o.notesPressed === 'true' && o.wrap < withKey.wrap, { o, withKey });
  await t.page.click('#chartKeyBtn');
  await settle(t.page);
  o = await parts(t.page);
  ok(us + ' Key hides the key', !o.key && o.keyPressed === 'false' && o.notes, o);
  await t.page.click('#chartKeyBtn');
  await settle(t.page);

  await t.page.click('#chartToolbarToggleBtn');
  await settle(t.page);

  // 4. Double-tap: everything but the title row goes, the canvas grows, and a second one restores the same parts.
  const before = await parts(t.page);
  await doubleTap(t.page, await plotPoint(t.page, 0.5));
  o = await parts(t.page);
  ok(us + ' double-tap hides all but the title row', !o.key && !o.notes && !o.options && !o.xaxis && o.title && o.close && o.keyBtn && o.wrap > before.wrap, { before, o });
  ok(us + ' the drawn chart fills the grown box', await t.page.evaluate(() => { const c = document.getElementById('chart'); return Math.abs(c.height / 2 - c.clientHeight) <= 1; }));
  if (SHOTS) await t.page.screenshot({ path: path.join(SHOTS, us + '-sideways-plain.png') });
  await doubleTap(t.page, await plotPoint(t.page, 0.5));
  o = await parts(t.page);
  ok(us + ' a second double-tap restores', JSON.stringify(o) === JSON.stringify(before), { before, o });
  // The restoring double-tap near the chart's top lands where the options come back: it must not press one of them.
  for (const f of [0.03, 0.15, 0.3, 0.45]) {
    await doubleTap(t.page, await plotPoint(t.page, 0.5));
    ok(us + ' the chevron says the options are hidden', (await t.page.getAttribute('#chartToolbarToggleBtn', 'aria-label')) === 'Show chart options');
    const picks = () => t.page.evaluate(() => JSON.stringify([...document.querySelectorAll('#mainChartCard .chart-view-toggle button')].map((b) => b.id + b.classList.contains('active'))) + document.getElementById('logScaleToggle').checked);
    const was = await picks();
    const top = await t.page.evaluate((x) => { const r = document.getElementById('chart').getBoundingClientRect(); return { x: r.left + r.width * x, y: r.top + 32 }; }, f);
    await doubleTap(t.page, top);
    await t.page.waitForTimeout(100);
    ok(`${us} a double-tap at the top ${f} presses no option`, (await picks()) === was && (await parts(t.page)).key, { was, now: await picks() });
  }
  // While all is hidden, a button brings back its own part only.
  await doubleTap(t.page, await plotPoint(t.page, 0.5));
  await t.page.click('#chartKeyBtn');
  await settle(t.page);
  o = await parts(t.page);
  ok(us + ' Key while all is hidden shows the key only', o.key && !o.notes && !o.options, o);
  await doubleTap(t.page, await plotPoint(t.page, 0.5));
  await t.page.click('#chartToolbarToggleBtn');
  await settle(t.page);
  o = await parts(t.page);
  ok(us + ' the chevron while all is hidden shows the options only', !o.key && !o.notes && o.options, o);
  await t.page.click('#chartKeyBtn');
  // Closing while all is hidden, then opening again: not a bare chart.
  await doubleTap(t.page, await plotPoint(t.page, 0.5));
  await t.page.click('#chartCollapseBtn');
  await settle(t.page);
  o = await parts(t.page);
  ok(us + ' closed from the bare chart: the normal view has it all', o.key && o.notes, o);
  await t.page.click('#chartExpandBtn');
  await settle(t.page);
  ok(us + ' opened again: the key is there', (await parts(t.page)).key);

  // 5. Historical has the readout; Monte Carlo has none, and the double-tap works in both.
  for (const [btn, name] of [['chartGroupHistBtn', 'historical'], ['chartGroupMcBtn', 'monte carlo']]) {
    if (!(await parts(t.page)).options) await t.page.click('#chartToolbarToggleBtn');
    await t.page.click('#' + btn);
    await t.page.evaluate(() => window.__test_flushRender());
    await settle(t.page);
    const p = await plotPoint(t.page, 0.3);
    await t.touch('touchStart', [p]);
    const shown = (await readout(t.page, 'chartTooltip')).shown;
    ok(`${us} ${name}: readout under a finger`, shown === (name === 'historical'), shown);
    await t.touch('touchEnd', []);
    ok(`${us} ${name}: none after`, !(await readout(t.page, 'chartTooltip')).shown);
    await t.page.waitForTimeout(400); // past the double-tap window
    await doubleTap(t.page, p);
    o = await parts(t.page);
    ok(`${us} ${name}: double-tap`, !o.key && !o.options, o);
    if (SHOTS) await t.page.screenshot({ path: path.join(SHOTS, `${us}-${name}-plain.png`) });
    await doubleTap(t.page, p);
  }
  if (SHOTS) {
    await t.page.click('#chartNotesBtn');
    await settle(t.page);
    await t.page.screenshot({ path: path.join(SHOTS, us + '-mc-notes.png') });
  }
  ok(us + ' sideways: no page errors', t.errors.length === 0, t.errors);
  await t.ctx.close();
}
// A tablet that is a phone upright and not sideways: one press of Notes shows them after it turns in full screen.
async function runTurned(browser, file) {
  const t = await open(browser, file, { width: 800, height: 1280 });
  await t.page.click('#chartExpandBtn');
  await settle(t.page);
  ok(file + ' tablet upright: notes hidden', !(await parts(t.page)).notes);
  await t.page.setViewportSize({ width: 1280, height: 800 });
  await settle(t.page);
  await t.page.click('#chartNotesBtn');
  await settle(t.page);
  ok(file + ' tablet turned: one press shows the notes', (await parts(t.page)).notes);
  ok(file + ' tablet: no page errors', t.errors.length === 0, t.errors);
  await t.ctx.close();
}
async function openInOut(page) {
  if (!(await page.locator('#cashFlowStyleInOutBtn').isVisible())) await page.click('#chartOptionsBtn');
  await page.click('#cashFlowStyleInOutBtn');
  await settle(page);
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
      await run(browser, file);
      await runTurned(browser, file);
    }
  } finally {
    await browser.close();
  }
  console.log(failed ? failed + ' failed' : 'chart full screen: all checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
