// UI check (CI: `npm run test:ui`) of the one-year cash-flow diagram, both planners at 1280x900: five bar columns, the total
// over the hub, no plug bands, named and unnamed list rows as their own bands, the slider redrawing from the run render()
// gave it (one source), the future-dollars switch and unique gradient ids; full screen on a desktop (the overlay covers the
// window, Escape closes, focus returns); and a phone (390x844 and 844x390): the card shows only "View full screen", the
// overlay splits Money in above Money out upright and shows five columns at least 900 px wide sideways, re-laying out when
// the phone turns, and the page never scrolls sideways.
//   npm run build && node test_sankey.js
const { chromium } = require('playwright');
const path = require('path');

let failures = 0;
const check = (ok, msg) => {
  if (ok) console.log('  ok   ' + msg);
  else {
    failures++;
    console.log('  FAIL ' + msg);
  }
};

async function run(browser, file) {
  console.log(file);
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  // Two one-time expenses in the same year: the first unnamed, the second named.
  const base = await page.evaluate(() => JSON.parse(JSON.stringify(window.__test_getState())));
  const age = base.ageA + 6;
  const lump = (name, amount) => ({ name, amount, age, repeatEvery: 0, untilAge: 85, flat: false, followGrowth: true, growth: base.inflation });
  const patch = { lumpExpenses: [lump('', 30000), lump('New roof', 25000)] };
  const setState = (p) =>
    page.evaluate((s) => {
      window.__test_replaceState(s);
      document.getElementById('realBtn').click();
      window.__test_flushRender();
    }, { ...base, ...p });
  await setState(patch);
  await page.evaluate(() => {
    const d = document.getElementById('sankeyCard');
    d.open = true;
    d.dispatchEvent(new Event('toggle'));
  });
  await page.locator('#sankeySvg rect[data-col]').first().waitFor({ state: 'attached', timeout: 5000 });
  const slide = (i) =>
    page.evaluate((v) => {
      const el = document.getElementById('sankeyAge');
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, i);
  const idx = age - base.ageA;
  await slide(idx);
  const look = () =>
    page.evaluate(() => {
      const svg = document.getElementById('sankeySvg');
      const bars = [...svg.querySelectorAll('rect[data-col]')];
      const texts = [...svg.querySelectorAll('text')].map((t) => t.textContent);
      return {
        cols: [...new Set(bars.map((b) => b.getAttribute('data-col')))].sort(),
        xs: [...new Set(bars.map((b) => b.getAttribute('x')))].length,
        hub: svg.querySelector('text.sankey-total')?.textContent ?? '',
        texts,
        bold: svg.querySelectorAll('b').length,
        year: svg.getAttribute('data-year'),
        total: svg.getAttribute('data-total'),
        readout: document.getElementById('sankeyAgeOut').textContent,
        height: svg.getBoundingClientRect().height,
      };
    });
  let s = await look();
  check(s.cols.join() === '0,1,2,3,4', 'five bar columns: ' + s.cols.join());
  check(s.xs === 5, 'five distinct bar x positions: ' + s.xs);
  check(s.hub.startsWith('Total'), 'the hub label starts with "Total": ' + s.hub);
  check(!s.texts.some((t) => /From portfolio|To savings/.test(t)), 'no plug band');
  check(s.texts.includes('New roof'), 'the named one-time expense is its own band');
  check(s.texts.includes('One-time expense 1'), 'the unnamed one is "One-time expense 1"');
  check(/^Ages? \d+( \/ \d+)? · \d{4}$/.test(s.readout), 'the readout: ' + s.readout);
  check(s.height >= 300 && s.height <= 480, 'the card height is computed: ' + s.height);
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  check(!sideways, 'the page does not scroll sideways');
  const wrapScroll = await page.evaluate(() => {
    const w = document.getElementById('sankeySvg').closest('.chart-wrap');
    return w.scrollWidth > w.clientWidth;
  });
  check(!wrapScroll, 'the card does not scroll sideways at 1280');

  // A name with markup is literal text.
  await setState({ lumpExpenses: [lump('', 30000), lump('<b>Roof</b> & "gutters"', 25000)] });
  s = await look();
  check(s.bold === 0 && s.texts.some((t) => t.startsWith('<b>Roof')), 'a name with markup is text');
  await setState(patch);

  // One source: render() draws index idx; the slider away and back draws the same year from the same run, even when the
  // state has changed since without a render.
  const first = await look();
  check(first.year !== null && first.total !== null, 'data-year and data-total are set: ' + first.year + ' ' + first.total);
  await page.evaluate((s) => window.__test_replaceState(s), { ...base, ...patch, spending: base.spending * 2 });
  await slide(idx + 3);
  s = await look();
  check(s.year !== first.year, 'the slider moves the year: ' + s.year);
  await slide(idx);
  s = await look();
  check(s.year === first.year && s.total === first.total, 'back to the same year from the same run: ' + s.total + ' vs ' + first.total);
  await setState(patch);
  await slide(idx);

  // Future dollars change the hub label; gradient ids are unique.
  const realHub = (await look()).hub;
  await page.evaluate(() => {
    document.getElementById('nominalBtn').click();
    window.__test_flushRender();
  });
  s = await look();
  check(s.hub !== realHub, 'future dollars change the total: ' + realHub + ' -> ' + s.hub);
  const ids = await page.evaluate(() => [...document.querySelectorAll('linearGradient')].map((g) => g.id));
  check(ids.length > 0 && new Set(ids).size === ids.length, 'gradient ids are unique (' + ids.length + ')');
  await page.evaluate(() => document.getElementById('realBtn').click());

  // Hover a bar: the tooltip names it with its share.
  const bar = page.locator('#sankeySvg rect[data-col="4"]').first();
  await bar.hover();
  const tip = await page.evaluate(() => {
    const t = document.querySelector('#sankeyCard .sankey-tooltip');
    return t && t.style.display !== 'none' ? t.textContent : '';
  });
  check(/% of the year's money/.test(tip), 'hover shows the tooltip: ' + tip.slice(0, 80));

  // Full screen on a desktop: the overlay covers the window, five taller columns, Escape closes and focus goes back.
  const cardH = (await look()).height;
  const expand = page.locator('#sankeyExpandBtn');
  if (!(await expand.count())) {
    check(false, 'no expand button: the full-screen checks are skipped');
  } else {
    await expand.click();
    await page.locator('#sankeyFullSvg rect[data-col]').first().waitFor({ state: 'attached', timeout: 5000 });
    let o = await overlayLook(page);
    check(o.open && o.fixed && o.covers, 'the expand button opens the overlay over the window: ' + JSON.stringify(o.rect));
    check(o.full.cols === 5, 'the full-screen diagram has five bar columns: ' + o.full.cols);
    check(o.full.h > cardH, 'the full-screen diagram is taller than the card: ' + o.full.h + ' > ' + cardH);
    check(o.focus === 'sankeyCloseBtn', 'opening moves focus to the close button: ' + o.focus);
    check(o.yearInOverlay && o.locked, 'the year slider is in the overlay and the page is locked');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('sankeyOverlay').hidden, null, { timeout: 5000 });
    // Focus comes back once the browser has left its fullscreen (the page outside the fullscreen element is inert till then).
    await page.waitForFunction(() => document.activeElement?.id === 'sankeyExpandBtn', null, { timeout: 2000 }).catch(() => {});
    o = await overlayLook(page);
    check(!o.open && !o.locked, 'Escape closes the overlay and unlocks the page');
    check(o.focus === 'sankeyExpandBtn', 'closing returns focus to the expand button: ' + o.focus);
    check(o.yearInCard, 'the year slider is back in the card');
    s = await look();
    check(s.cols.join() === '0,1,2,3,4', 'the card diagram is back: ' + s.cols.join());
  }

  check(errors.length === 0, 'no page errors: ' + errors.join(' | '));
  await page.close();
}

// The overlay's state, for the desktop and phone checks.
function overlayLook(page) {
  return page.evaluate(() => {
    const o = document.getElementById('sankeyOverlay');
    const r = o.getBoundingClientRect();
    const svgLook = (id) => {
      const s = document.getElementById(id);
      const shown = !!s && s.getClientRects().length > 0 && s.getBoundingClientRect().height > 0;
      const bars = s ? [...s.querySelectorAll('rect[data-col]')] : [];
      const b = s ? s.getBoundingClientRect() : { top: 0, bottom: 0, height: 0 };
      return {
        shown,
        cols: new Set(bars.map((x) => x.getAttribute('data-col'))).size,
        hub: s?.querySelector('text.sankey-total')?.textContent ?? '',
        top: b.top,
        bottom: b.bottom,
        h: b.height,
        year: s?.getAttribute('data-year') ?? null,
      };
    };
    const year = document.querySelector('.sankey-year');
    const wrap = document.getElementById('sankeyFullWrap');
    return {
      open: !o.hidden,
      fixed: getComputedStyle(o).position === 'fixed',
      rect: { l: r.left, t: r.top, r: r.right, b: r.bottom },
      covers: r.left <= 0 && r.top <= 0 && r.right >= innerWidth && r.bottom >= innerHeight,
      locked: document.body.classList.contains('chart-scroll-locked'),
      focus: document.activeElement ? document.activeElement.id : '',
      yearInOverlay: o.contains(year),
      yearInCard: document.getElementById('sankeyCard').contains(year) && !o.contains(year),
      full: svgLook('sankeyFullSvg'),
      inn: svgLook('sankeyInSvg'),
      out: svgLook('sankeyOutSvg'),
      wrapScroll: wrap ? wrap.scrollWidth : 0,
      pageSideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
}

// A phone: a context with isMobile + hasTouch (confirmed in headless Chromium: matchMedia('(pointer: coarse)') is true in
// it, at 390x844 and at 844x390, so the phone rule's `(max-height: 500px) and (pointer: coarse)` half holds sideways).
// A tap on bars all over the diagram on show: the tooltip is on the screen, clear of the finger, and stays there after the tap's own
// mouse events.
async function tapsAreClear(page, label) {
  const spots = await page.evaluate(() => [...document.querySelectorAll('#sankeyFullWrap svg:not([hidden]) rect[data-col]')].map((r) => {
    const b = r.getBoundingClientRect();
    return [b.left + b.width / 2, b.top + b.height / 2];
  }).filter(([x, y]) => x > 0 && x < innerWidth && y > 0 && y < innerHeight && document.elementFromPoint(x, y)?.closest('#sankeyFullWrap svg')));
  const bad = [];
  for (const [x, y] of spots) {
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(60);
    const t = await page.evaluate(() => {
      const tip = document.querySelector('#sankeyFullWrap > .sankey-tooltip'), r = tip.getBoundingClientRect();
      return { shown: getComputedStyle(tip).display !== 'none', l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight };
    });
    const dx = Math.max(t.l - x, x - t.r, 0), dy = Math.max(t.t - y, y - t.b, 0);
    if (!t.shown || Math.max(dx, dy) < 60 || t.l < 0 || t.t < 0 || t.r > t.w || t.b > t.h) bad.push({ x: Math.round(x), y: Math.round(y), dx: Math.round(dx), dy: Math.round(dy), ...t });
  }
  check(spots.length >= 5 && bad.length === 0, `${label}: the tooltip of each of ${spots.length} taps is on the screen, away from the finger ${JSON.stringify(bad.slice(0, 3))}`);
}
async function phone(browser, file) {
  console.log(file + ' (phone)');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  await page.evaluate(() => {
    window.__test_phoneScreen('dashboard');
    const d = document.getElementById('sankeyCard');
    d.open = true;
    d.dispatchEvent(new Event('toggle'));
    window.__test_flushRender();
  });
  const cardLook = () =>
    page.evaluate(() => {
      const vis = (id) => {
        const e = document.getElementById(id);
        return !!e && e.getClientRects().length > 0;
      };
      return {
        btn: vis('sankeyPhoneBtn'),
        svg: vis('sankeySvg'),
        expand: vis('sankeyExpandBtn'),
        bars: document.querySelectorAll('#sankeySvg rect[data-col]').length,
        sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
  let c = await cardLook();
  check(c.btn && !c.svg && !c.expand, 'upright: the card shows only "View full screen" (button ' + c.btn + ', svg ' + c.svg + ', expand ' + c.expand + ')');
  check(c.bars === 0, 'upright: no diagram is drawn in the card: ' + c.bars);
  check(!c.sideways, 'upright, card open: the page does not scroll sideways');
  if (!c.btn) {
    check(false, 'no phone button: the rest of the phone checks are skipped');
    await ctx.close();
    return;
  }
  const btnText = await page.textContent('#sankeyPhoneBtn');
  check(btnText.trim() === 'View full screen', 'the button reads "View full screen": ' + btnText);

  await page.locator('#sankeyPhoneBtn').scrollIntoViewIfNeeded();
  await page.tap('#sankeyPhoneBtn');
  await page.locator('#sankeyOutSvg rect[data-col]').first().waitFor({ state: 'attached', timeout: 5000 });
  let o = await overlayLook(page);
  check(o.open && o.fixed && o.covers, 'upright: the button opens the overlay over the screen');
  check(o.inn.shown && o.inn.cols === 3 && o.inn.hub.startsWith('Money in'), 'upright: Money in has three columns: ' + o.inn.cols + ' ' + o.inn.hub);
  check(o.out.shown && o.out.cols === 3 && o.out.hub.startsWith('Money out'), 'upright: Money out has three columns: ' + o.out.cols + ' ' + o.out.hub);
  check(o.inn.bottom <= o.out.top, 'upright: Money in is above Money out: ' + o.inn.bottom + ' <= ' + o.out.top);
  check(!o.full.shown, 'upright: the five-column diagram is not shown');
  // The group labels (beside the middle bars, facing the total) are shown in full, never cut with an ellipsis: in a working
  // year and in a retirement year (index 20 of the default plan: "Retirement income" beside long Social Security names).
  for (const at of [0, 20]) {
    const groupLabels = await page.evaluate((i) => {
      const el = document.getElementById('sankeyAge');
      el.value = String(i);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return ['sankeyInSvg', 'sankeyOutSvg'].map((id) => {
        const svg = document.getElementById(id);
        const bar = svg.querySelector('rect[data-col="1"]');
        const x = Number(bar.getAttribute('x')),
          w = Number(bar.getAttribute('width'));
        const lx = id === 'sankeyInSvg' ? x + w + 6 : x - 6;
        return [...svg.querySelectorAll('text')].filter((t) => Math.abs(Number(t.getAttribute('x')) - lx) < 0.01).map((t) => t.textContent);
      });
    }, at);
    check(groupLabels.every((g) => g.length > 0) && !groupLabels.flat().some((t) => t.includes('…')),
      'upright, year index ' + at + ': the group labels are in full: ' + groupLabels.map((g) => g.join(' / ')).join(' | '));
  }
  check(!o.pageSideways, 'upright, overlay open: the page does not scroll sideways');
  check(o.focus === 'sankeyCloseBtn', 'upright: focus is on the close button: ' + o.focus);
  const y0 = o.inn.year;
  await page.evaluate(() => {
    const el = document.getElementById('sankeyAge');
    el.value = String(Number(el.value) + 5);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  o = await overlayLook(page);
  check(o.inn.year !== y0 && o.out.year === o.inn.year, 'upright: the slider moves the year: ' + y0 + ' -> ' + o.inn.year);
  // A tap (not a long press) on a band shows the tooltip and it stays, in both upright diagrams: they share one wrap, so the
  // other diagram's tap-outside handler (the tap's click) must not hide it.
  for (const id of ['sankeyInSvg', 'sankeyOutSvg']) {
    const bar = page.locator(`#${id} rect[data-col="1"]`).first();
    await bar.scrollIntoViewIfNeeded();
    const box = await bar.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    const tipShown = await page.evaluate(() => {
      const tip = document.querySelector('#sankeyFullWrap > .sankey-tooltip');
      return !!tip && getComputedStyle(tip).display !== 'none' && tip.textContent.length > 0;
    });
    check(tipShown, 'upright: a tap on a ' + id + ' band shows its tooltip');
  }

  await page.evaluate(() => document.getElementById('sankeyOverlay').scrollTo(0, 0));
  await tapsAreClear(page, 'upright');
  await page.evaluate(() => document.getElementById('sankeyOverlay').scrollTo(0, 1e6));
  await tapsAreClear(page, 'upright, scrolled down');

  // Turning the phone sideways re-lays the overlay out to five columns without closing it.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => document.querySelectorAll('#sankeyFullSvg rect[data-col]').length > 0, null, { timeout: 5000 });
  o = await overlayLook(page);
  check(o.open, 'turned: the overlay stays open');
  check(o.full.shown && o.full.cols === 5, 'sideways: five bar columns: ' + o.full.cols);
  check(!o.inn.shown && !o.out.shown, 'sideways: the split diagrams are not shown');
  check(o.wrapScroll >= 900, 'sideways: the diagram is at least 900 px wide: ' + o.wrapScroll);
  check(!o.pageSideways, 'sideways, overlay open: the page does not scroll sideways');
  await tapsAreClear(page, 'sideways');
  await page.evaluate(() => document.getElementById('sankeyFullWrap').scrollTo(1e6, 0));
  await tapsAreClear(page, 'sideways, scrolled across');

  await page.tap('#sankeyCloseBtn');
  await page.waitForFunction(() => document.activeElement?.id === 'sankeyPhoneBtn', null, { timeout: 2000 }).catch(() => {});
  o = await overlayLook(page);
  check(!o.open && !o.locked, 'the close button closes the overlay');
  check(o.focus === 'sankeyPhoneBtn', 'closing returns focus to "View full screen": ' + o.focus);
  check(o.yearInCard, 'the year slider is back in the card');
  c = await cardLook();
  check(c.btn && !c.svg && c.bars === 0, 'sideways: the card still shows only the button');
  check(!c.sideways, 'sideways, card open: the page does not scroll sideways');

  check(errors.length === 0, 'no page errors: ' + errors.join(' | '));
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
      await run(browser, file);
      await phone(browser, file);
    }
  } finally {
    await browser.close();
  }
  if (failures) {
    console.log(failures + ' failure(s)');
    process.exit(1);
  }
  console.log('test_sankey.js: all checks passed');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
