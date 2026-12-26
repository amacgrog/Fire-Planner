// UI check (CI: `npm run test:ui`) of the dashboard's columns (card-layout.js, card-bands.js, card-drag.js), both planners, with a
// real mouse: the column buttons and their ready-made arrangement; the grip (beside a full card, into a stack, back to the
// shelf, Esc); the edges (width by column, a chart's height); the grip's arrow keys; a tool placed on the page staying there,
// open, through a reload; the phone and a narrow window falling back to one column; bad saved values.
//   npm run build && node -r ./tests/helpers/show-all-sections.js test_card_columns.js
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');

let pass = 0,
  fail = 0;
function ok(desc, cond, detail) {
  if (cond) pass++;
  else fail++;
  console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${desc}${cond || detail === undefined ? '' : ' — ' + JSON.stringify(detail)}`);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const KEY = { 'Planner_US.html': 'fireCouplePlanner.massachusettsOffline.v1.layout', 'Planner_Canada.html': 'fireCouplePlanner.canadaOffline.v1.layout' };

const layout = (page) => page.evaluate(() => window.__test_cardLayout());
const set = (page, name, ...args) => page.evaluate(([n, a]) => window.__test_cardLayoutSet(n, ...a), [name, args]);
const stacks = async (page) => (await layout(page)).bands.map((b) => b.map((c) => `${c.at}: ${c.ids.join(' ')}`));
const box = (page, sel) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
// The verdict's history line lands about half a second after a render and moves everything below it: flushed here.
const settle = (page) => page.evaluate(() => { window.__test_flushRender(); window.__test_flushVerdictHist(); return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); });
// Waits until the page has stopped scrolling (an opened or closed card scrolls itself into view, smoothly).
const still = (page) => page.evaluate(async () => { for (let y = -1, n = 0; n < 6; ) { await new Promise(requestAnimationFrame); n = scrollY === y ? n + 1 : 0; y = scrollY; } });
// Presses on `sel` (at `at` of its box), moves to (x, y) in steps, optionally looks, and lets go.
async function drag(page, sel, x, y, { look, cancel } = {}) {
  const b = await box(page, sel);
  await page.mouse.move(b.x + b.w / 2, b.y + b.h / 2);
  await page.mouse.down();
  await page.mouse.move((b.x + x) / 2, (b.y + y) / 2, { steps: 3 });
  await page.mouse.move(x, y, { steps: 3 });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const seen = look ? await look() : null;
  if (cancel) await page.keyboard.press('Escape');
  await page.mouse.up();
  await settle(page);
  return seen;
}
async function open(browser, file, { width = 1440, height = 1400, saved } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  // Only for a saved value: an init script that reads or writes localStorage on a file:// page can make a later reload of the
  // context lose it (a blank page too, 3 of 24), so the checks that reload have none.
  if (saved) await ctx.addInitScript(([key, value]) => localStorage.setItem(key, value), [KEY[file], JSON.stringify(saved)]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_cardLayoutSet === 'function');
  if (!saved) await page.evaluate(() => window.__test_openSection(null));
  await page.waitForFunction(() => document.querySelector('.content').getBoundingClientRect().width >= 880);
  // The closing panel's column transition: until .content keeps its width for a few frames.
  await page.evaluate(async () => { for (let w = -1, n = 0; n < 12; ) { await new Promise(requestAnimationFrame); const now = document.querySelector('.content').getBoundingClientRect().width; n = now === w ? n + 1 : 0; w = now; } });
  await settle(page);
  return { ctx, page, errors };
}

async function checkMouse(browser, file) {
  const { ctx, page, errors } = await open(browser, file);
  const undo = () => page.evaluate(() => JSON.stringify(window.__test_undoHistory()));
  const undo0 = await undo();
  ok('default: no columns, nothing saved about them', (await layout(page)).bands.length === 0 && (await layout(page)).prefs.size && Object.keys((await layout(page)).prefs.size).length === 0);

  // Beside: the timeline table's grip dropped on the right third of the main chart.
  await page.evaluate(() => document.getElementById('mainChartCard').scrollIntoView());
  await page.evaluate(() => window.__test_cardLayoutSet('setCardSize', 'mainChartCard', { h: 'compact' }));
  await settle(page);
  let m = await box(page, '#mainChartCard');
  const mark = await drag(page, '#timelineTableCard .card-grip', m.x + m.w * 0.85, m.y + m.h / 2, { look: () => box(page, '.card-drop-mark') });
  ok('the mark shows the right half of the chart', Math.abs(mark.x + mark.w - (m.x + m.w)) <= 1 && Math.abs(mark.w - (m.w - 22) / 2) <= 1 && Math.abs(mark.h - m.h) <= 1, { mark, m });
  ok('dropped at the side of a full card: the two side by side', same(await stacks(page), [['1 / span 1: mainChartCard', '2 / span 1: timelineTableCard']]), await stacks(page));
  const a = await box(page, '#mainChartCard'),
    b = await box(page, '#timelineTableCard');
  ok('... at the same top, half as wide each', Math.abs(a.y - b.y) <= 1 && Math.abs(a.w - b.w) <= 1 && b.x > a.x + a.w, { a, b });
  ok('... the chart drawn at its new width', await page.evaluate(() => { const c = document.getElementById('chart'); return Math.abs(c.width - c.getBoundingClientRect().width * Math.min(2, devicePixelRatio)) <= 1; }));

  // Esc: nothing changes.
  const before = JSON.stringify((await layout(page)).prefs);
  await drag(page, '#timelineTableCard .card-grip', a.x + a.w / 2, a.y + 40, { cancel: true });
  ok('Esc during a drag: nothing changes, the mark is gone', JSON.stringify((await layout(page)).prefs) === before && (await page.evaluate(() => document.querySelector('.card-drop-mark').hidden && !document.querySelector('.is-dragged'))));

  // An opened tool into a stack: above the table, in the right column; it is off the shelf from then on.
  await page.evaluate(() => { document.getElementById('sankeyCard').open = true; });
  await page.waitForFunction(() => document.getElementById('sankeySvg').innerHTML.length > 0);
  await page.evaluate(() => document.getElementById('mainChartCard').scrollIntoView());
  await still(page); // the opened card's own smooth scroll into view
  await page.evaluate(() => document.getElementById('mainChartCard').scrollIntoView());
  const t = await box(page, '#timelineTableCard');
  await drag(page, '#sankeyCard > .card-grip', t.x + t.w / 2, t.y + 30);
  ok('a tool dropped on a stacked card: above it in the same stack', same(await stacks(page), [['1 / span 1: mainChartCard', '2 / span 1: sankeyCard timelineTableCard']]), await stacks(page));
  let L = await layout(page);
  ok('... placed: not on a shelf any more', same(L.columns.placed, ['sankeyCard']) && !L.shelves.flat().includes('sankeyCard'), L.columns);
  await page.reload();
  await page.waitForFunction(() => typeof window.__test_cardLayoutSet === 'function');
  await settle(page);
  ok('a reload keeps the arrangement and reopens the tool', same(await stacks(page), [['1 / span 1: mainChartCard', '2 / span 1: sankeyCard timelineTableCard']]) && (await page.evaluate(() => document.getElementById('sankeyCard').open && document.getElementById('sankeySvg').innerHTML.length > 0)), await stacks(page));
  await page.click('#sankeyCard > summary');
  await settle(page);
  ok('closed, it stays in its place', same(await stacks(page), [['1 / span 1: mainChartCard', '2 / span 1: sankeyCard timelineTableCard']]));

  // Height, by the chart's bottom edge, then a double click.
  await page.evaluate(() => document.getElementById('mainChartCard').scrollIntoView());
  await still(page);
  const c = await box(page, '#mainChartCard .card-edge-low');
  await drag(page, '#mainChartCard .card-edge-low', c.x + c.w / 2, c.y + c.h / 2 + 150);
  let h = (await box(page, '#mainChartCard .chart-wrap')).h;
  ok('the bottom edge dragged 150 px down: a 450 px chart, saved, drawn at it', Math.abs(h - 450) <= 1 && Math.abs((await layout(page)).prefs.size.mainChartCard.h - 450) <= 1 && (await page.evaluate(() => Math.abs(document.getElementById('chart').height / Math.min(2, devicePixelRatio) - document.getElementById('chart').getBoundingClientRect().height) <= 1)), h);
  await page.dblclick('#mainChartCard .card-edge-low');
  await settle(page);
  h = (await box(page, '#mainChartCard .chart-wrap')).h;
  ok('a double click: the standard height', h === 390, h);

  // Width: the right edge of the left card to the page's right edge: full width again.
  const e = await box(page, '#mainChartCard .card-edge-right');
  await drag(page, '#mainChartCard .card-edge-right', e.x + 640, e.y + e.h / 2);
  ok('the right edge dragged out: the chart at full width, the stack below it', (await layout(page)).prefs.size.mainChartCard === undefined && same(await stacks(page), [['2 / span 1: sankeyCard timelineTableCard']]), await stacks(page));

  // The grip's keys.
  await page.focus('#timelineTableCard .card-grip');
  await page.keyboard.press('ArrowLeft');
  await settle(page);
  ok('← on a grip: the left column, the focus kept', same(await stacks(page), [['1 / span 1: timelineTableCard', '2 / span 1: sankeyCard']]) && (await page.evaluate(() => document.activeElement === document.querySelector('#timelineTableCard .card-grip'))), await stacks(page));
  await page.keyboard.press('ArrowUp');
  await settle(page);
  L = await layout(page);
  ok('↑ passes the chart above, not the card of the other column', L.placed.indexOf('timelineTableCard') < L.placed.indexOf('mainChartCard'), L.placed);

  await set(page, 'returnToShelf', 'sankeyCard');
  L = await layout(page);
  ok('back to the shelf', L.columns.placed.length === 0 && L.shelves.flat().includes('sankeyCard'), L);
  ok('not the plan: no undo entry', (await undo()) === undo0);
  await set(page, 'resetCardLayout');
  ok('Reset: no columns, nothing saved', (await layout(page)).bands.length === 0 && (await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).cards, KEY[file])) === null);
  ok('no page errors (mouse)', errors.length === 0, errors);
  await ctx.close();
}

async function checkButtons(browser, file) {
  const { ctx, page, errors } = await open(browser, file, { width: 2200, height: 1200 });
  await page.evaluate(() => window.__test_openSection('layout'));
  await page.waitForTimeout(350); // the panel's column transition
  const pressed = () => page.evaluate(() => [...document.querySelectorAll('#layoutColumns button')].map((b) => b.getAttribute('aria-pressed')).join());
  ok('the buttons: 1 column pressed by default', (await pressed()) === 'true,false,false', await pressed());
  await page.click('#layoutColumns [data-columns="2"]');
  await settle(page);
  ok('2 columns: the chart on the left, More results and the table on the right', (await pressed()) === 'false,true,false' && same(await stacks(page), [['1 / span 1: mainChartCard', '2 / span 1: moreResultsCard timelineTableCard']]), await stacks(page));
  await page.click('#layoutColumns [data-columns="3"]');
  await settle(page);
  ok('3 columns: one card in each', (await pressed()) === 'false,false,true' && same(await stacks(page), [['1 / span 1: mainChartCard', '2 / span 1: moreResultsCard', '3 / span 1: timelineTableCard']]), await stacks(page));
  // A wider chart takes the empty part of nothing: its neighbour has one column and none to give, so only the chart moves.
  await set(page, 'setCardSpan', 'mainChartCard', 0, 2);
  await settle(page);
  ok('the chart across two of three columns', (await stacks(page)).flat().includes('1 / span 2: mainChartCard'), await stacks(page));
  await page.click('#layoutColumns [data-columns="1"]');
  await settle(page);
  ok('1 column: every card full width, the arrangement kept', (await stacks(page)).length === 0 && Object.keys((await layout(page)).prefs.size).length > 0);
  await page.click('#layoutColumns [data-columns="3"]');
  await settle(page);
  ok('3 columns again: the arrangement back', (await stacks(page)).flat().includes('1 / span 2: mainChartCard'), await stacks(page));

  // Narrower windows: two, then one, then the phone; the saved layout is not changed by any of them.
  const saved = await page.evaluate((k) => localStorage.getItem(k), KEY[file]);
  await page.setViewportSize({ width: 1500, height: 1000 });
  await page.waitForFunction(() => window.__test_cardLayout().columns.now === 2);
  ok('a narrower window: two columns, the note says why', (await page.textContent('#layoutColumnsNote')).startsWith('Showing 2 for now'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => window.__test_cardLayout().bands.length === 0);
  ok('the phone: one column, no sideways scroll, no grip or edge', await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth && [...document.querySelectorAll('.card-grip, .card-edge')].every((el) => !el.getClientRects().length)));
  await page.setViewportSize({ width: 2200, height: 1200 });
  await page.waitForFunction(() => window.__test_cardLayout().columns.now === 3 && window.__test_cardLayout().bands.length > 0);
  const strip = (v) => JSON.stringify(JSON.parse(v).cards);
  ok('back to the wide window: the same arrangement', strip(await page.evaluate((k) => localStorage.getItem(k), KEY[file])) === strip(saved));
  ok('no page errors (buttons)', errors.length === 0, errors);
  await ctx.close();
}

async function checkSaved(browser, file) {
  const cards = { order: ['nope'], size: { mainChartCard: { w: 'half', c: 9, h: 5000 }, timelineTableCard: { w: 'huge', c: 1 }, moreResultsCard: { w: 'half' } }, cols: 7, placed: ['mainChartCard', 'sankeyCard', 4], open: ['claimingCard', 'x'] };
  const { ctx, page, errors } = await open(browser, file, { saved: { v: 1, section: null, last: 'profile', cards } });
  const L = await layout(page);
  ok('bad saved values take their defaults, good ones are kept', same(L.columns, { now: 2, cols: null, placed: ['sankeyCard'], open: [] }) && same(L.prefs.size, { mainChartCard: { w: 'half', h: 800 }, moreResultsCard: { w: 'half' } }), L);
  ok('narrow cards saved with no column sit side by side', same(await stacks(page), [['1 / span 1: moreResultsCard', '2 / span 1: mainChartCard']]), await stacks(page));
  ok('no page errors (saved)', errors.length === 0, errors);
  await ctx.close();
}

// The cases of the review (a drag must change what the mark showed and nothing else), each on a fresh page.
async function checkReview(browser, file) {
  const half = (c) => ({ w: 'half', c });
  const start = async (cards, size) => {
    const o = await open(browser, file, { saved: { v: 1, section: null, last: 'profile', cards }, height: 2600, ...size });
    await o.page.evaluate(() => document.querySelector('.metrics-primary').scrollIntoView());
    await still(o.page);
    return o;
  };
  const end = async ({ ctx, errors }, name) => {
    ok(`no page errors (${name})`, errors.length === 0, errors);
    await ctx.close();
  };
  const two = { size: { mainChartCard: half(0), moreResultsCard: half(1), timelineTableCard: half(1) } };
  const grip = (id) => `#${id} .card-grip`;
  const above = async (page, id, target) => {
    const b = await box(page, '#' + target);
    return drag(page, grip(id), b.x + b.w / 2, b.y + 8);
  };

  // A plain reorder while one column shows (a narrow window, then "1 column") keeps every width and the choice.
  let o = await start(two, { width: 1440 });
  await o.page.setViewportSize({ width: 870, height: 2600 });
  await o.page.waitForFunction(() => window.__test_cardLayout().columns.now === 1 && window.__test_cardLayout().bands.length === 0);
  await above(o.page, 'timelineTableCard', 'moreResultsCard');
  let L = await layout(o.page);
  ok('one column by the window: a drag changes the order only', L.placed.indexOf('timelineTableCard') < L.placed.indexOf('moreResultsCard') && same(L.prefs.size, two.size), L.prefs);
  await end(o, 'narrow window');
  o = await start({ ...two, cols: 1 });
  await above(o.page, 'timelineTableCard', 'moreResultsCard');
  L = await layout(o.page);
  ok('"1 column" chosen: a drag changes the order only', L.placed.indexOf('timelineTableCard') < L.placed.indexOf('moreResultsCard') && same(L.prefs.size, two.size) && L.columns.cols === 1 && L.bands.length === 0, L);
  await end(o, '1 column');

  // A card two columns wide, moved while only two fit, is still two columns wide in the wide window.
  o = await start({ cols: 3, size: { mainChartCard: { w: 'wide', c: 0 } } });
  await above(o.page, 'mainChartCard', 'moreResultsCard');
  L = await layout(o.page);
  ok('a two-column card moved where two fit keeps its width', L.placed.indexOf('mainChartCard') < L.placed.indexOf('moreResultsCard') && same(L.prefs.size, { mainChartCard: { w: 'wide', c: 0 } }), L.prefs);
  await end(o, 'wide card');

  // The empty column beside the chart, with another band above that has the same column free.
  const wide = { width: 1900 };
  o = await start({ cols: 3, size: { moreResultsCard: half(1), mainChartCard: { w: 'wide', c: 1 } } }, wide);
  let m = await box(o.page, '#mainChartCard');
  await drag(o.page, grip('timelineTableCard'), m.x - 200, m.y + m.h / 2);
  ok('an empty column beside a wide card: in its band, not the one above', same(await stacks(o.page), [['2 / span 1: moreResultsCard'], ['1 / span 1: timelineTableCard', '2 / span 2: mainChartCard']]), await stacks(o.page));
  await end(o, 'empty column');

  // An edge drawn over a whole neighbouring stack: its cards join the stack that is left.
  o = await start({ cols: 3, size: { mainChartCard: half(0), moreResultsCard: half(1), timelineTableCard: half(2) } }, wide);
  const e = await box(o.page, '#mainChartCard .card-edge-right');
  m = await box(o.page, '#mainChartCard');
  await drag(o.page, '#mainChartCard .card-edge-right', e.x + m.w, e.y + e.h / 2);
  ok('an edge drawn over a neighbour: the chart grows in place, the neighbour joins the next stack', same(await stacks(o.page), [['1 / span 2: mainChartCard', '3 / span 1: moreResultsCard timelineTableCard']]), await stacks(o.page));
  await end(o, 'edge over a neighbour');

  // Beside a stack under a pinned full card: the pinned card is not the neighbour.
  o = await start({ pinned: ['mainChartCard'], size: { moreResultsCard: half(0) } });
  m = await box(o.page, '#moreResultsCard');
  await drag(o.page, grip('timelineTableCard'), m.x + m.w + 200, m.y + m.h / 2);
  L = await layout(o.page);
  ok('a drop under a pinned card pins nothing', same(L.prefs.pinned, ['mainChartCard']) && same(await stacks(o.page), [['1 / span 1: moreResultsCard', '2 / span 1: timelineTableCard']]), [L.prefs.pinned, await stacks(o.page)]);
  await end(o, 'pinned');

  // An open tool still on the shelf as the target: the mark is where the card goes, and at its side the two are together.
  for (const side of [false, true]) {
    o = await start({ hidden: ['moreResultsCard'], size: { mainChartCard: { h: 'compact' } } });
    await o.page.evaluate(() => { document.getElementById('sankeyCard').open = true; });
    await settle(o.page);
    await still(o.page);
    await o.page.evaluate(() => document.getElementById('timelineTableCard').scrollIntoView());
    await still(o.page);
    const t = await box(o.page, '#sankeyCard'),
      shelf = await box(o.page, '.tool-shelf');
    const mark = await drag(o.page, grip('timelineTableCard'), t.x + (side ? 60 : t.w / 2), t.y + (side ? t.h / 2 : 10), { look: () => box(o.page, '.card-drop-mark') });
    if (side) ok('at the left side of an open tool: side by side, the tool placed', same(await stacks(o.page), [['1 / span 1: timelineTableCard', '2 / span 1: sankeyCard']]) && (await layout(o.page)).shelves.length === 1, await stacks(o.page));
    else ok('above an open tool: the mark is above the shelf, where the card goes', mark.y < shelf.y && (await layout(o.page)).shelves.length === 1 && (await o.page.evaluate(() => document.querySelector('.tool-shelf').previousElementSibling.id)) === 'timelineTableCard', { mark, shelf });
    await end(o, 'open tool');
  }

  // A conditional chart that appears in a column is drawn at the column's width.
  o = await open(browser, file);
  await set(o.page, 'setColumns', 2);
  await o.page.evaluate(() => {
    window.__test_openSection('scenarios');
    document.getElementById('scenarioName').value = 'A';
    document.getElementById('saveScenarioBtn').click();
  });
  await o.page.waitForTimeout(500); // the panel's column transition and the render at its end, which would hide the fault
  await o.page.evaluate(() => { const el = document.querySelector('[data-compare]'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await o.page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
  const c = await o.page.evaluate(() => { const el = document.getElementById('overlayChart'); return { drawn: el.width, shown: el.getBoundingClientRect().width * Math.min(2, devicePixelRatio), column: !!el.closest('.card-col') }; });
  ok('a scenario overlay that appears in a column is drawn at its width', c.column && Math.abs(c.drawn - c.shown) <= 1, c);
  await end(o, 'overlay');

  // "3 columns" and back: the arrangement made by hand at two columns returns.
  const mine = { timelineTableCard: half(0), mainChartCard: half(1) };
  o = await start({ size: mine }, wide);
  await set(o.page, 'setColumns', 3);
  ok('"3 columns" from a hand-made two: three stacks', (await layout(o.page)).bands[0].length === 3, await stacks(o.page));
  await set(o.page, 'setColumns', 1);
  await set(o.page, 'setColumns', 2);
  L = await layout(o.page);
  ok('back at two columns: the hand-made arrangement', same(Object.entries(L.prefs.size).sort(), Object.entries(mine).sort()), L.prefs.size);
  await end(o, '3 and back');

  // → on a card alone in its column: the two change places.
  o = await start({ size: { moreResultsCard: half(0), mainChartCard: half(1) } });
  await o.page.evaluate(() => { document.getElementById('moreResultsCard').open = true; });
  await still(o.page);
  await o.page.focus(grip('moreResultsCard'));
  await o.page.keyboard.press('ArrowRight');
  await still(o.page);
  ok('→ on a card alone in its column: it changes places with its neighbour', same(await stacks(o.page), [['1 / span 1: mainChartCard', '2 / span 1: moreResultsCard']]), await stacks(o.page));
  await end(o, 'swap');

  // "Back to the tools" shows for a placed tool only; an open tool let go where it stands is not placed.
  o = await start({});
  await o.page.evaluate(() => { document.getElementById('methodologyCard').open = true; });
  await settle(o.page);
  await still(o.page);
  await o.page.evaluate(() => document.getElementById('methodologyCard').scrollIntoView({ block: 'center' }));
  await still(o.page);
  const mg = await box(o.page, grip('methodologyCard'));
  await drag(o.page, grip('methodologyCard'), mg.x + mg.w / 2 + 14, mg.y + mg.h / 2 + 8);
  await o.page.evaluate(() => window.__test_openSection('layout'));
  const back = () => o.page.evaluate(() => [...document.querySelectorAll('.layout-shelf')].filter((el) => el.getClientRects().length).map((el) => el.getAttribute('aria-label')));
  ok('an open tool let go where it stands stays on the shelf: no "Back to the tools" button', same(await back(), []), await back());
  await o.page.focus(grip('methodologyCard'));
  await o.page.keyboard.press('ArrowRight');
  await still(o.page);
  ok('→ on an open tool takes it off the shelf, and its button shows', (await back()).length === 1 && same(await stacks(o.page), [['2 / span 1: methodologyCard']]), [await stacks(o.page), await back()]);
  await end(o, 'back to the tools');

  // A note between the figures and the cards (More results is joined to the figures): the mark is where the card lands.
  for (const side of [false, true]) {
    o = await start({});
    await o.page.evaluate(() => {
      document.getElementById('moreResultsCard').open = true;
      const note = document.createElement('div');
      note.id = 'testNote';
      note.className = 'moves-card';
      note.style.height = '120px';
      document.querySelector('.metrics-primary').before(note);
    });
    await still(o.page);
    const r = await box(o.page, '#moreResultsCard');
    const at = await drag(o.page, grip('timelineTableCard'), r.x + r.w * (side ? 0.9 : 0.5), r.y + 20, { look: async () => (await box(o.page, '.card-drop-mark')).y - (await box(o.page, '#testNote')).y });
    const landed = (await box(o.page, '#timelineTableCard')).y - (await box(o.page, '#testNote')).y;
    ok(`a note under More results: the mark is where the card lands (${side ? 'side' : 'above'})`, at > 120 && Math.abs(at - landed) <= (side ? 1 : 14), { at, landed });
    await end(o, 'note');
  }

  // A finger does not resize: the edges are the mouse's.
  o = await start(two);
  const h0 = (await box(o.page, '#mainChartCard .chart-wrap')).h;
  const moved = await o.page.evaluate(() => {
    const low = document.querySelector('#mainChartCard .card-edge-low'), r = low.getBoundingClientRect();
    const send = (type, y) => low.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 5, button: 0, clientX: r.x + 50, clientY: y }));
    return !send('pointerdown', r.y);
  }).catch((err) => String(err));
  ok('a touch on an edge starts nothing', moved === false && (await box(o.page, '#mainChartCard .chart-wrap')).h === h0, moved);
  await o.ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
    console.log(file);
    const only = process.argv[2]; // one group: node ... test_card_columns.js Review
    for (const check of [checkMouse, checkButtons, checkSaved, checkReview]) if (!only || check.name === 'check' + only) await check(browser, file);
  }
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
