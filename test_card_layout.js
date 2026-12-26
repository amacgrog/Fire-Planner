// UI check (CI: `npm run test:ui`) of the card preferences and the Layout list (input rail PR 3b), both planners. The numbers
// are the plan's (docs/superpowers/plans/2026-12-19-input-rail-pr3.md, "Tests (3b)"): 1 the Layout item on the rail (twelve
// buttons, the list shown in place of the fields, saved and reopened by a reload, Ctrl+B reopening Layout when it was the last
// open, a jump to a field opening the field's section); 2 the rows (page order, titles, the cards that cannot hide, the absent ones greyed with their reason); 3 hide
// (by the hook and by the list: a class, the `hidden` attribute untouched, saved under `<storageKey>.layout`, kept by a
// reload); 4 a hidden card stops drawing (the Cash flow diagram, the claiming card, the overlay); 5 the pins (the list's and
// the header's, in step; no overlap with the other header buttons); 6 order (Down and Up in the list, focus kept on the row, an arrow that becomes disabled handing focus to the
// other); 9 a hidden card a goal answer's link points at (shown again for good); 10 Reset layout (by the hook and the list's
// button); 11 not the plan (no undo entry, nothing in the autosave, example mode kept); 12 bad saved values; 13 the scroll
// compensation on the list's checkboxes (docked and on the phone); 14 the Layout item's tooltip; 15 the phone's grid (eleven tiles, no Layout), no Layout tile on Explore
// and the Layout section screen by the test hooks; 7 the sizes (Half side by side only while .content is at least 880 px wide; the main chart's
// heights and its canvas); 8 the expanded chart and the Sankey full screen with a pinned Half card. In tests/ui_scripts.js's SHOW_ALL_OFF (it tests the real sections); a single run is
//   npm run build && node test_card_layout.js
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');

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
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const IDS = {
  'Planner_US.html': ['moreResultsCard', 'scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'claimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'],
  'Planner_Canada.html': ['moreResultsCard', 'scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'cppClaimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'],
};
const KEY = { 'Planner_US.html': 'fireCouplePlanner.massachusettsOffline.v1', 'Planner_Canada.html': 'fireCouplePlanner.canadaOffline.v1' };

// A page whose `<storageKey>.layout` holds `layout` (a JSON-able value, or undefined for none) before the planner's scripts run.
async function open(browser, file, layout, viewport = { width: 1400, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  if (layout !== undefined) {
    await ctx.addInitScript(([key, value]) => {
      if (!sessionStorage.getItem('__seeded')) {
        sessionStorage.setItem('__seeded', '1');
        localStorage.setItem(key, value);
      }
    }, [KEY[file] + '.layout', JSON.stringify(layout)]);
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await ready(page);
  return { ctx, page, errors };
}
async function ready(page) {
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function' && typeof window.__test_cardLayoutSet === 'function');
  await page.evaluate(() => window.__test_flushRender());
}
const layout = (page) => page.evaluate(() => window.__test_cardLayout());
const set = (page, name, ...args) => page.evaluate(([n, a]) => window.__test_cardLayoutSet(n, ...a), [name, args]);
const stored = (page, file) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || 'null'), KEY[file] + '.layout');
const shown = (page, id) => page.evaluate((cid) => getComputedStyle(document.getElementById(cid)).display !== 'none', id);
const attrs = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.result-card')]
      .filter((el) => el.classList.contains('card-user-hidden') || el.hasAttribute('data-width') || el.hasAttribute('data-height'))
      .map((el) => el.id),
  );
const planSide = (page, file) =>
  page.evaluate((key) => ({ undo: window.__test_undoHistory(), autosave: localStorage.getItem(key) }), KEY[file]);

async function checkStorage(browser, file) {
  console.log(`${file}: 3. hide (by the hook), saved and kept by a reload`);
  const { ctx, page, errors } = await open(browser, file);
  const before = await planSide(page, file);
  ok('defaults: every card in registry order, nothing pinned, hidden or sized', same((await layout(page)).prefs, { order: IDS[file], pinned: [], hidden: [], size: {} }), (await layout(page)).prefs);
  await set(page, 'setCardHidden', 'moreResultsCard', true);
  const hiddenAttr = await page.evaluate(() => document.getElementById('moreResultsCard').hidden);
  ok('hidden: More results is not displayed', !(await shown(page, 'moreResultsCard')));
  ok('hidden: its `hidden` attribute is untouched', hiddenAttr === false);
  const saved = await stored(page, file);
  ok('hidden: saved in cards.hidden', same(saved?.cards?.hidden, ['moreResultsCard']), saved);
  ok('hidden: the open section is kept beside it', typeof saved?.section !== 'undefined');
  await set(page, 'setCardHidden', 'methodologyCard', true);
  await set(page, 'setCardHidden', 'mainChartCard', true);
  ok('a card that cannot hide is not hidden (Methodology, the main chart)', (await shown(page, 'methodologyCard')) && (await shown(page, 'mainChartCard')) && same((await layout(page)).prefs.hidden, ['moreResultsCard']));
  await page.reload();
  await ready(page);
  ok('reload: More results still hidden', !(await shown(page, 'moreResultsCard')) && same((await layout(page)).prefs.hidden, ['moreResultsCard']));
  const liveNow = await page.evaluate(() => { window.__test_cardLayoutSet('setCardHidden', 'moreResultsCard', false); return document.querySelector('.content').getAttribute('aria-live'); });
  await page.evaluate(() => window.__test_flushRender());
  ok('shown again: More results displayed', await shown(page, 'moreResultsCard'));
  const liveLater = await page.waitForFunction(() => document.querySelector('.content').getAttribute('aria-live') === 'polite', null, { timeout: 5000 }).then(() => true, () => false);
  ok("shown again: .content's aria-live off for the show, polite again a frame later", liveNow === 'off' && liveLater, liveNow);
  const after = await stored(page, file);
  ok('shown again: an all-default layout is saved as cards: null', after?.cards === null, after);
  const side = await planSide(page, file);
  ok('not the plan: no undo entry, the autosave unchanged', same(side, before), { before, side });
  ok('no page errors', errors.length === 0, errors);
  await ctx.close();
}

async function checkReset(browser, file) {
  console.log(`${file}: 10. Reset layout`);
  const { ctx, page, errors } = await open(browser, file);
  const before = await planSide(page, file);
  const section = await page.evaluate(() => window.__test_inputSection().open);
  await set(page, 'setCardHidden', 'overlayCard', true);
  await set(page, 'setCardHidden', 'marketScenarioCard', true);
  await set(page, 'setCardPinned', 'sankeyCard', true);
  await set(page, 'setCardPinned', 'timelineTableCard', true);
  const storedBefore = await stored(page, file);
  ok('moveCard: up at the top of the pinned is refused, nothing saved', (await set(page, 'moveCard', 'sankeyCard', -1)) === false && same(await stored(page, file), storedBefore));
  ok('moveCard: down at the end of the unpinned is refused', (await set(page, 'moveCard', 'methodologyCard', 1)) === false);
  // With no scenario compared the comparison is absent: Down on More results passes over it and over nothing else.
  ok('set up: the comparison and the bracket search are absent', (await page.evaluate(() => document.getElementById('scenarioCompareCard').hidden && document.getElementById('rothOptimizerCard').hidden)) === true);
  ok('moveCard: down within the unpinned', (await set(page, 'moveCard', 'moreResultsCard', 1)) === true);
  const movedPlaced = (await layout(page)).placed;
  ok('moveCard: More results now right after the main chart on the page (the absent comparison passed over)', movedPlaced.indexOf('moreResultsCard') === movedPlaced.indexOf('mainChartCard') + 1, movedPlaced);
  // Down again passes over the overlay (absent and hidden), the pinned table and every card not displayed after it (the bracket
  // search, absent with no ladder; Market scenario, hidden; the pinned Cash flow diagram) to the next displayed card (US: the
  // claiming card; Canada: the CPP and OAS start-age card). Up then passes only that card: the cards passed over on the way down stay above.
  ok('moveCard: down again passes over the cards not displayed', (await set(page, 'moveCard', 'moreResultsCard', 1)) === true);
  ok('moveCard: up comes back before the card it passed', (await set(page, 'moveCard', 'moreResultsCard', -1)) === true);
  await set(page, 'setCardSize', 'mainChartCard', { w: 'half', h: 'tall' });
  await set(page, 'setCardSize', 'sankeyCard', { w: 'half' });
  await page.evaluate(() => window.__test_flushRender());
  const mid = await layout(page);
  ok('set up: pinned first (Cash flow diagram, then the table)', mid.placed[0] === 'sankeyCard' && mid.placed[1] === 'timelineTableCard', mid.placed);
  ok('set up: the order after the moves (the cards passed over keep their places)', same(mid.prefs.order, file === 'Planner_US.html'
    ? ['scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'moreResultsCard', 'claimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard']
    : ['scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'moreResultsCard', 'cppClaimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard']), mid.prefs.order);
  ok('set up: the sizes are on the cards', same(await page.evaluate(() => [document.getElementById('mainChartCard').dataset.width, document.getElementById('mainChartCard').dataset.height, document.getElementById('sankeyCard').dataset.width]), ['half', 'tall', 'half']));
  const savedMid = await stored(page, file);
  ok('set up: saved', same(savedMid?.cards?.pinned, ['sankeyCard', 'timelineTableCard']) && same(savedMid?.cards?.hidden, ['marketScenarioCard', 'overlayCard']) && same(savedMid?.cards?.size, { mainChartCard: { w: 'half', h: 'tall' }, sankeyCard: { w: 'half' } }), savedMid?.cards);
  const resetLive = await page.evaluate(() => { window.__test_cardLayoutSet('resetCardLayout'); return document.querySelector('.content').getAttribute('aria-live'); });
  ok("reset: .content's aria-live off for the reset, polite again a frame later", resetLive === 'off' &&
    (await page.waitForFunction(() => document.querySelector('.content').getAttribute('aria-live') === 'polite', null, { timeout: 5000 }).then(() => true, () => false)), resetLive);
  await page.evaluate(() => window.__test_flushRender());
  const reset = await layout(page);
  ok('reset: every card back in registry order', same(reset.placed, IDS[file]) && same(reset.prefs.order, IDS[file]), reset.placed);
  ok('reset: none hidden or pinned, no size', same(reset.prefs, { order: IDS[file], pinned: [], hidden: [], size: {} }) && same(await attrs(page), []), { prefs: reset.prefs, attrs: await attrs(page) });
  ok('reset: Market scenario displayed again', await shown(page, 'marketScenarioCard'));
  const saved = await stored(page, file);
  ok('reset: cards is null in the stored value', saved && saved.cards === null, saved);
  ok('reset: the open section is kept', (await page.evaluate(() => window.__test_inputSection().open)) === section && saved.section === section, { section, saved });
  const side = await planSide(page, file);
  ok('not the plan: no undo entry, the autosave unchanged', same(side, before), { before, side });
  ok('no page errors', errors.length === 0, errors);
  await ctx.close();
}

async function checkBad(browser, file) {
  console.log(`${file}: 12. bad saved values`);
  const us = file === 'Planner_US.html';
  const cases = [
    { what: 'cards: "x"', cards: 'x', prefs: { order: IDS[file], pinned: [], hidden: [], size: {} } },
    { what: 'cards: an array', cards: ['sankeyCard'], prefs: { order: IDS[file], pinned: [], hidden: [], size: {} } },
    {
      what: 'unknown ids, cards that cannot hide, a bad size',
      cards: { order: ['nope', 'sankeyCard'], hidden: ['methodologyCard', 'mainChartCard'], size: { sankeyCard: { w: 'huge' } } },
      // `sankeyCard` alone: every other entry goes right after the nearest one before it in registry order (More results, with
      // none, first), which is the registry order again.
      prefs: { order: IDS[file], pinned: [], hidden: [], size: {} },
    },
    {
      what: 'half the ids missing, repeats, a US id (in Canada), bad member types',
      cards: {
        order: ['sankeyCard', 'claimingCard', 'moreResultsCard', 'mainChartCard', 'sankeyCard', 7, 'overlayCard', 'timelineTableCard'],
        pinned: 'sankeyCard',
        hidden: ['overlayCard', 'overlayCard', 'methodologyCard', 'nope'],
        size: { mainChartCard: { w: 'half', h: 'tall' }, sankeyCard: { w: 'half', h: 'tall' }, overlayCard: { w: 'full' }, timelineTableCard: { w: 'third' }, nope: { w: 'half' } },
        extra: 1,
      },
      prefs: {
        order: us
          ? ['sankeyCard', 'methodologyCard', 'claimingCard', 'planOptimizerCard', 'marketScenarioCard', 'moreResultsCard', 'scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard']
          : ['sankeyCard', 'methodologyCard', 'moreResultsCard', 'scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'cppClaimingCard', 'planOptimizerCard', 'marketScenarioCard'],
        pinned: [],
        hidden: ['overlayCard'],
        size: { mainChartCard: { w: 'half', h: 'tall' }, sankeyCard: { w: 'half' } },
      },
    },
  ];
  for (const c of cases) {
    const value = { v: 1, section: 'profile', last: 'profile', cards: c.cards };
    const { ctx, page, errors } = await open(browser, file, value);
    const got = await layout(page);
    ok(`${c.what}: loads with no page error`, errors.length === 0, errors);
    ok(`${c.what}: the bad parts at their defaults, the rest kept`, same(got.prefs, c.prefs), got.prefs);
    ok(`${c.what}: the page follows the order`, same(got.placed, c.prefs.order), got.placed);
    ok(`${c.what}: Methodology and the main chart shown`, (await shown(page, 'methodologyCard')) && (await shown(page, 'mainChartCard')));
    const sizes = await page.evaluate(() => [...document.querySelectorAll('.result-card')].filter((el) => el.dataset.width || el.dataset.height).map((el) => [el.id, el.dataset.width ?? '', el.dataset.height ?? '']));
    const want = Object.entries(c.prefs.size).map(([id, s]) => [id, s.w ?? '', s.h ?? '']);
    ok(`${c.what}: the size attributes`, same(sizes.sort(), want.sort()), sizes);
    ok(`${c.what}: the stored value is not rewritten by a load`, same(await stored(page, file), value), await stored(page, file));
    await ctx.close();
  }
}

const RAIL_KEYS = ['profile', 'timeline', 'income', 'spending', 'housing', 'assets', 'markets', 'benefits', 'strategy', 'survivor', 'scenarios', 'layout'];
const TITLES = {
  moreResultsCard: 'More results', scenarioCompareCard: 'Scenario comparison', mainChartCard: 'Main chart', overlayCard: 'Scenario overlay',
  timelineTableCard: 'Retirement timeline table', claimingCard: 'When to claim Social Security', cppClaimingCard: 'When to start CPP and OAS', planOptimizerCard: 'Plan optimizer',
  marketScenarioCard: 'Market scenario', sankeyCard: 'Cash flow diagram', methodologyCard: 'Methodology & assumptions',
};
const BRACKET = { 'Planner_US.html': 'Roth conversion bracket search', 'Planner_Canada.html': 'RRSP meltdown bracket search' };
const LADDER = { 'Planner_US.html': 'rothConvEnabled', 'Planner_Canada.html': 'meltdownEnabled' };
const COMPARE_WHEN = 'Shown while you compare scenarios (Scenarios, in the inputs)';
const rowSel = (id, part) => `#layoutRows > .layout-row[data-card="${id}"] ${part}`;
const rowsNow = (page) => page.evaluate(() => [...document.querySelectorAll('#layoutRows > .layout-row')].map((r) => r.dataset.card));
// Displayed: the element and all its ancestors take room (getClientRects is empty under any display:none).
const visible = (page, sel) => page.evaluate((q) => { const el = document.querySelector(q); return !!el && el.getClientRects().length > 0; }, sel);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const railClick = (page, key) => page.click(`#categoryRail button[data-cat="${key}"]`);
const section = (page) => page.evaluate(() => window.__test_inputSection());
// `n` animation frames (the scroll compensation adjusts two frames after the change).
const frames = (page, n = 4) => page.evaluate((k) => new Promise((res) => { let i = 0; const step = () => (++i >= k ? res() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
const banner = (page) => page.evaluate(() => { const b = document.getElementById('firstRunBanner'); return !b.hidden && b.getClientRects().length > 0; });

async function checkRail(browser, file) {
  console.log(`${file}: 1. the Layout item on the rail`);
  const { ctx, page, errors } = await open(browser, file);
  const rail = await page.evaluate(() => [...document.querySelectorAll('#categoryRail button[data-cat]')].map((b) => {
    const href = b.querySelector('use')?.getAttribute('href');
    return { key: b.dataset.cat, label: b.getAttribute('aria-label'), sym: !!(href && document.querySelector(`symbol${href}`)) };
  }));
  ok('1. twelve rail buttons: the eleven sections, then Layout last', same(rail.map((b) => b.key), RAIL_KEYS) && rail[11].label === 'Layout', rail);
  ok("1. the Layout item's <use> resolves to a <symbol>", rail[11]?.sym === true, rail[11]);
  const showing = () => page.evaluate(() => {
    const sec = window.__test_inputSection(), shows = (q) => document.querySelector(q).getClientRects().length > 0;
    return {
      open: sec.open, last: sec.last, title: document.getElementById('panelSectionTitle').textContent,
      list: shows('#layoutList'), fields: shows('#categoryFields'), search: shows('.field-search-wrap'), note: shows('.panel-title>div>span'),
      expanded: document.querySelector('#categoryRail button[data-cat="layout"]').getAttribute('aria-expanded'),
    };
  });
  await railClick(page, 'housing');
  await railClick(page, 'layout');
  let st = await showing();
  ok('1. a click on Layout: "Layout" in the header, the list shown; the fields, the search box and the dollars note not', st.open === 'layout' && st.title === 'Layout' && st.list && !st.fields && !st.search && !st.note && st.expanded === 'true', st);
  ok('1. the last panel key is Layout (D19, owner 2026-12-20)', st.last === 'layout', st);
  const saved = await stored(page, file);
  ok('1. saved as section "layout", last "layout"', saved?.section === 'layout' && saved?.last === 'layout', saved);
  // Closed with the second click, Ctrl+B reopens Layout (the last thing open); closed again, a click on Housing and a close,
  // Ctrl+B reopens Housing.
  const closeThenCtrlB = async (what) => {
    await railClick(page, 'layout');
    const closed = await showing();
    ok(`1. ${what}: a second click on Layout closes the panel`, closed.open === null && !closed.list, closed);
    await page.keyboard.press('Control+b');
    let re = await showing();
    ok(`1. ${what}: Ctrl+B reopens Layout, the last open`, re.open === 'layout' && re.list && !re.fields && re.title === 'Layout', re);
    await railClick(page, 'housing');
    await railClick(page, 'housing');
    await page.keyboard.press('Control+b');
    re = await showing();
    ok(`1. ${what}: Housing opened and closed after it, Ctrl+B reopens Housing`, re.open === 'housing' && re.fields && !re.list && re.title === 'Housing', re);
  };
  await closeThenCtrlB('first visit');
  await railClick(page, 'layout');
  await railClick(page, 'layout');
  await page.reload();
  await ready(page);
  st = await showing();
  ok('1. a reload with the panel closed after Layout: closed, the last panel key still Layout', st.open === null && st.last === 'layout' && !st.list, st);
  await page.keyboard.press('Control+b');
  st = await showing();
  ok('1. ... and Ctrl+B reopens Layout', st.open === 'layout' && st.list && st.title === 'Layout', st);
  await page.reload();
  await ready(page);
  st = await showing();
  ok('1. a reload reopens Layout', st.open === 'layout' && st.title === 'Layout' && st.list && !st.fields && st.last === 'layout', st);
  await closeThenCtrlB('after the reload');
  // A jump to a field from the Layout list opens the field's own section (it names it), never Layout.
  await railClick(page, 'layout');
  await page.evaluate(() => window.__test_revealField('spending'));
  st = await showing();
  ok("1. a jump to a field from Layout opens the field's section (Spending)", st.open === 'spending' && st.fields && !st.list && st.last === 'spending', st);
  ok('no page errors (check 1)', errors.length === 0, errors);
  await ctx.close();
}

// 2, 3, 6, 10, 11, 13, 14 in the docked list, on a first visit (example mode: nothing must end it).
async function checkList(browser, file) {
  console.log(`${file}: 2, 3, 6, 10, 11, 13, 14. the Layout list`);
  const { ctx, page, errors } = await open(browser, file);
  const before = await planSide(page, file);
  // The tooltip's lines once it shows for the Layout item (waited for, not read at once).
  const tip = async () => {
    await page.waitForFunction(() => { const t = document.getElementById('railTooltip'); return !t.hidden && t.firstChild?.textContent === 'Layout'; }, null, { timeout: 5000 }).catch(() => {});
    return page.evaluate(() => { const t = document.getElementById('railTooltip'); return t.hidden ? null : [...t.children].map((c) => c.textContent); });
  };
  // 14. The tooltip, default layout.
  await page.hover('#categoryRail button[data-cat="layout"]');
  let t = await tip();
  ok('14. hovering Layout: "Layout" and "Default layout"', same(t, ['Layout', 'Default layout']), t);
  await page.mouse.move(900, 600);
  await railClick(page, 'layout');

  // 2. The rows.
  const rows = await page.evaluate(() => [...document.querySelectorAll('#layoutRows > .layout-row')].map((r) => {
    const w = r.querySelector('.layout-when');
    return {
      id: r.dataset.card, title: r.querySelector('.layout-name').textContent.trim(),
      disabled: r.querySelector('.layout-show').disabled, checked: r.querySelector('.layout-show').checked,
      reason: r.querySelector('.layout-reason')?.textContent ?? null, absent: r.classList.contains('is-absent'),
      cardHidden: document.getElementById(r.dataset.card).hidden, when: w.getClientRects().length ? w.textContent : null,
    };
  }));
  let L = await layout(page);
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  ok('2. one row per card, in page order', same(rows.map((r) => r.id), L.placed) && same(L.placed, IDS[file]), rows.map((r) => r.id));
  ok('2. the rows carry the cards\' titles', same(rows.map((r) => r.title), rows.map((r) => (r.id === 'rothOptimizerCard' ? BRACKET[file] : TITLES[r.id]))), rows.map((r) => r.title));
  ok('2. Methodology and the main chart: checked, disabled, with their reasons',
    byId.methodologyCard.disabled && byId.methodologyCard.checked && byId.methodologyCard.reason === 'Always shown: it holds the limitations' &&
    byId.mainChartCard.disabled && byId.mainChartCard.checked && byId.mainChartCard.reason === 'Always shown', [byId.methodologyCard, byId.mainChartCard]);
  ok('2. every other row: checked and enabled', rows.filter((r) => !['methodologyCard', 'mainChartCard'].includes(r.id)).every((r) => r.checked && !r.disabled), rows);
  ok('2. no scenario compared: the comparison and overlay rows are absent with the reason',
    ['scenarioCompareCard', 'overlayCard'].every((id) => byId[id].absent && byId[id].when === COMPARE_WHEN), [byId.scenarioCompareCard, byId.overlayCard]);
  ok('2. a row is absent exactly while its card\'s `hidden` attribute is set', rows.every((r) => r.absent === r.cardHidden && (r.when !== null) === r.absent), rows);
  const described = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#layoutRows > .layout-row')].map((r) => [r.dataset.card, r.querySelector('.layout-show').getAttribute('aria-describedby')])));
  ok("2. a checkbox is described by its reason or its absent card's line while shown, by nothing otherwise",
    described.methodologyCard === 'layoutReason-methodologyCard' && described.mainChartCard === 'layoutReason-mainChartCard' &&
    described.scenarioCompareCard === 'layoutWhen-scenarioCompareCard' && described.overlayCard === 'layoutWhen-overlayCard' && described.sankeyCard === null, described);
  const intro = await page.evaluate(() => ({ text: document.querySelector('#layoutList .layout-intro').innerText, noteAbove: !!(document.querySelector('#layoutList .layout-note').compareDocumentPosition(document.getElementById('layoutRows')) & Node.DOCUMENT_POSITION_FOLLOWING) }));
  ok('2. docked: the intro names the sizes, and the Half note sits above the rows', intro.text.includes('order and size.') && intro.noteAbove, intro);

  // 3. Hide from the list.
  await page.click(rowSel('moreResultsCard', '.layout-show'));
  const hid = await page.evaluate(() => ({ attr: document.getElementById('moreResultsCard').hidden, shown: document.getElementById('moreResultsCard').getClientRects().length > 0 }));
  ok('3. unchecking More results: not displayed, its `hidden` attribute untouched', !hid.shown && hid.attr === false, hid);
  ok('3. saved in cards.hidden', same((await stored(page, file))?.cards?.hidden, ['moreResultsCard']), await stored(page, file));
  await page.reload();
  await ready(page);
  ok('3. a reload: still hidden, its row unchecked, the list still open', !(await shown(page, 'moreResultsCard')) && (await page.isChecked(rowSel('moreResultsCard', '.layout-show'))) === false && (await section(page)).open === 'layout');
  await page.click(rowSel('moreResultsCard', '.layout-show'));
  await page.evaluate(() => window.__test_flushRender());
  ok('3. checking it again shows it; cards back to null', (await shown(page, 'moreResultsCard')) && (await stored(page, file))?.cards === null);

  // 13. The scroll compensation in the docked panel: a row's checkbox stays in place, the page does not scroll.
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.panel').scrollTop = 120; });
  const box = rowSel('sankeyCard', '.layout-show');
  await page.locator(box).scrollIntoViewIfNeeded();
  const at = () => page.evaluate((q) => ({ top: document.querySelector(q).getBoundingClientRect().top, y: window.scrollY }), box);
  const a0 = await at();
  await page.click(box);
  await frames(page);
  const a1 = await at();
  ok('13. docked: unchecking a row leaves its checkbox within 1 px, window.scrollY unchanged (at 0)', Math.abs(a1.top - a0.top) <= 1 && a0.y === 0 && a1.y === 0 && !(await shown(page, 'sankeyCard')), { a0, a1 });
  // 14. The tooltip after one hide.
  await page.hover('#categoryRail button[data-cat="layout"]');
  t = await tip();
  ok('14. after one hide: "1 hidden"', same(t, ['Layout', '1 hidden']), t);
  await page.mouse.move(900, 600);
  await page.click(box);

  // 6. Order: Down on More results passes the absent comparison to after the main chart; Up comes back.
  const active = (q) => page.evaluate((sel) => document.activeElement === document.querySelector(sel), q);
  await page.focus(rowSel('moreResultsCard', '.layout-down'));
  await page.keyboard.press('Enter');
  L = await layout(page);
  ok('6. Down on More results: right after the main chart on the page (the next displayed card of its group)', L.placed.indexOf('moreResultsCard') === L.placed.indexOf('mainChartCard') + 1, L.placed);
  ok('6. ... and in the list', same(await rowsNow(page), L.placed), await rowsNow(page));
  ok("6. focus is on the same row's Down button", await active(rowSel('moreResultsCard', '.layout-down')));
  const nRows = IDS[file].length;
  ok('6. the status says where it went ("moved down, 3 of N")', (await page.textContent('#layoutStatus')) === `More results moved down, 3 of ${nRows}`, await page.textContent('#layoutStatus'));
  ok('6. Up at the top of its group is disabled (the main chart; the comparison above it is absent)', await page.isDisabled(rowSel('mainChartCard', '.layout-up')));
  await page.focus(rowSel('moreResultsCard', '.layout-up'));
  await page.keyboard.press('Enter');
  L = await layout(page);
  ok('6. Up: More results back above the main chart', L.placed.indexOf('moreResultsCard') < L.placed.indexOf('mainChartCard') && same(await rowsNow(page), L.placed), L.placed);
  ok('6. its Up, now disabled at the top of the group, handed the focus to its Down', (await page.isDisabled(rowSel('moreResultsCard', '.layout-up'))) && (await active(rowSel('moreResultsCard', '.layout-down'))));
  ok('6. the status after Up: "moved up, 2 of N" (before the main chart; the absent comparison stays first)', (await page.textContent('#layoutStatus')) === `More results moved up, 2 of ${nRows}`, await page.textContent('#layoutStatus'));

  // Pin and size from the list (11 below: none of it is the plan).
  await page.click(rowSel('marketScenarioCard', '.layout-pin'));
  L = await layout(page);
  ok('pin from the list: Market scenario first on the page and in the list, pressed', L.placed[0] === 'marketScenarioCard' && (await rowsNow(page))[0] === 'marketScenarioCard' && (await page.getAttribute(rowSel('marketScenarioCard', '.layout-pin'), 'aria-pressed')) === 'true', L.placed);
  ok('pin: focus stays on the pin', await active(rowSel('marketScenarioCard', '.layout-pin')));
  await page.selectOption(rowSel('sankeyCard', '.layout-width'), 'half');
  await page.selectOption(rowSel('mainChartCard', '.layout-height'), 'tall');
  ok('size from the list: data-width / data-height on the cards, saved', same(await page.evaluate(() => [document.getElementById('sankeyCard').dataset.width, document.getElementById('mainChartCard').dataset.height]), ['half', 'tall']) &&
    same((await stored(page, file))?.cards?.size, { sankeyCard: { w: 'half' }, mainChartCard: { h: 'tall' } }), (await stored(page, file))?.cards);
  await page.click(rowSel('overlayCard', '.layout-show'));

  // 10. Reset layout from the list's button.
  await page.click('#layoutResetBtn');
  await page.evaluate(() => window.__test_flushRender());
  L = await layout(page);
  ok('10. Reset: every card back in registry order, on the page and in the list', same(L.placed, IDS[file]) && same(await rowsNow(page), IDS[file]), L.placed);
  ok('10. Reset: none hidden or pinned, no size attributes', same(L.prefs, { order: IDS[file], pinned: [], hidden: [], size: {} }) && same(await attrs(page), []), { prefs: L.prefs, attrs: await attrs(page) });
  const resetRows = await page.evaluate(() => [...document.querySelectorAll('#layoutRows > .layout-row')].map((r) => [r.querySelector('.layout-show').checked, r.querySelector('.layout-pin').getAttribute('aria-pressed'), r.querySelector('.layout-width')?.value ?? 'full', r.querySelector('.layout-height')?.value ?? 'standard']));
  ok('10. Reset: every row checked, unpinned, Full and Standard', resetRows.every((r) => same(r, [true, 'false', 'full', 'standard'])), resetRows);
  // A second Reset (the same text again) clears the status and sets it again a frame later, so it is announced again.
  const again = await page.evaluate(() => { document.getElementById('layoutResetBtn').click(); return document.getElementById('layoutStatus').textContent; });
  await page.waitForFunction(() => document.getElementById('layoutStatus').textContent === 'Layout reset', null, { timeout: 5000 }).catch(() => {});
  ok('10. a second Reset: the status cleared, then "Layout reset" again', again === '' && (await page.textContent('#layoutStatus')) === 'Layout reset', again);
  const sv = await stored(page, file);
  ok('10. Reset: cards null in the stored value, the open section still Layout', sv?.cards === null && sv?.section === 'layout' && (await section(page)).open === 'layout', sv);

  // 11. Not the plan.
  ok('11. hide, move, pin, size and Reset: no undo entry, nothing under the autosave key', same(await planSide(page, file), before) && before.autosave === null, { before, after: await planSide(page, file) });
  ok('11. ... and the example household banner is still up', await banner(page));
  ok('no page errors (checks 2, 3, 6, 10, 11, 13, 14)', errors.length === 0, errors);
  await ctx.close();
}

// 9. A hidden card a goal answer's link points at: shown again for good, open and in view.
async function checkHiddenLink(browser, file) {
  console.log(`${file}: 9, 11. a hidden card a link points at`);
  const { ctx, page, errors } = await open(browser, file);
  await page.evaluate(() => window.__test_editState((s) => { s.spending = s.spending + 1000; }));
  await page.evaluate(() => window.__test_flushRender());
  await page.evaluate(() => document.querySelector('[data-goal="convert"]').click());
  if (!(await page.evaluate((id) => document.getElementById(id).checked, LADDER[file]))) await page.evaluate((id) => document.getElementById(id).click(), LADDER[file]);
  await page.evaluate(() => { window.__test_flushRender(); window.__test_flushVerdictHist(); window.__test_flushGuidance(); });
  await railClick(page, 'layout');
  // The edits above are saved 250 ms later (autosave.js's debounce): read the plan side once a save has landed (check 11 then
  // compares the undo history and checks the saved plan for a `cards` member, not the autosave text, which a pending save may
  // still rewrite).
  await page.waitForFunction((key) => localStorage.getItem(key) !== null, KEY[file]);
  const side0 = await planSide(page, file);
  ok('9. set up: the bracket search is present, its row not absent', await page.evaluate(() => !document.getElementById('rothOptimizerCard').hidden && !document.querySelector('[data-card="rothOptimizerCard"]').classList.contains('is-absent')));
  await page.click(rowSel('rothOptimizerCard', '.layout-show'));
  await page.evaluate(() => { window.__test_flushRender(); window.__test_flushGuidance(); });
  ok('9. hidden from the list', !(await shown(page, 'rothOptimizerCard')) && same((await stored(page, file))?.cards?.hidden, ['rothOptimizerCard']));
  const linkSel = '#goalAnswers [data-answer-link="card:rothOptimizerCard"]';
  ok('9. the convert goal answer links to the bracket search', (await page.locator(linkSel).count()) === 1);
  await page.evaluate(() => { window.__lt = undefined; window.__lc = 0; });
  await page.evaluate((q) => document.querySelector(q).click(), linkSel);
  const landed = await page.waitForFunction(() => {
    const el = document.getElementById('rothOptimizerCard'), bar = document.getElementById('planStatusBar');
    if (!el.getClientRects().length) return false;
    // Settled: the same top on three polls in a row (100 ms apart), below the status bar and inside the window.
    const top = el.getBoundingClientRect().top;
    window.__lc = window.__lt === top ? (window.__lc || 0) + 1 : 0;
    window.__lt = top;
    return window.__lc >= 2 && top >= bar.getBoundingClientRect().bottom - 0.5 && top < window.innerHeight;
  }, null, { timeout: 15000, polling: 100 }).then(() => true, () => false);
  const info = await page.evaluate(() => { const el = document.getElementById('rothOptimizerCard'); return { open: el.open, user: el.classList.contains('card-user-hidden'), top: el.getBoundingClientRect().top }; });
  ok('9. following the link: shown, open, in view below the status bar', landed && info.open && !info.user, info);
  const sv = await stored(page, file);
  ok('9. no longer in cards.hidden (shown for good), its row checked again', (sv?.cards ?? null) === null && (await page.isChecked(rowSel('rothOptimizerCard', '.layout-show'))), sv);
  const side = await planSide(page, file);
  ok('11. the hide and the link: no undo entry', same(side.undo, side0.undo), { side0: side0.undo, side: side.undo });
  ok('11. the autosave (the plan) exists and holds no cards member', side.autosave !== null && !Object.hasOwn(JSON.parse(side.autosave), 'cards'), side.autosave?.slice(0, 200));
  ok('no page errors (check 9)', errors.length === 0, errors);
  await ctx.close();
}

// 13 (phone), 15. The phone: eleven tiles and no Layout tile on Explore (Layout is not on the phone); the Layout section screen,
// reached by the test hooks only, no overflow.
async function checkPhone(browser, file) {
  console.log(`${file}: 13, 15. the phone`);
  const { ctx, page, errors } = await open(browser, file, undefined, { width: 390, height: 844 });
  // A first visit lands on the dashboard (under the show-all preload, which this script opts out of, on a section screen).
  await page.evaluate(() => window.__test_phoneScreen('dashboard'));
  await page.click('#editInputsBtn');
  const tiles = await page.evaluate(() => [...document.querySelectorAll('#categoryRail button[data-cat]')].filter((b) => b.getClientRects().length).map((b) => {
    const r = b.getBoundingClientRect();
    return { key: b.dataset.cat, left: Math.round(r.left), top: Math.round(r.top) };
  }));
  const tops = [...new Set(tiles.map((x) => x.top))];
  ok('15. the grid: eleven tiles in rows of 4, 4 and 3, no Layout', tiles.length === 11 && same(tops.map((tp) => tiles.filter((x) => x.top === tp).length), [4, 4, 3]) && !tiles.some((x) => x.key === 'layout'), tiles);
  // Explore has no Layout tile either: back to the dashboard first, then Explore.
  await page.click('#gridBackBtn');
  await page.waitForFunction(() => history.state && history.state.fp === 'dashboard');
  await page.click('#exploreBtn');
  await page.waitForFunction(() => window.__test_inputSection().phone === 'explore' && document.querySelectorAll('#exploreTiles .explore-tile').length > 0);
  const exploreKeys = await page.evaluate(() => [...document.querySelectorAll('#exploreTiles .explore-tile')].map((t) => t.dataset.explore));
  ok('15. the Layout section is not on the grid or on Explore', !exploreKeys.includes('layout'), exploreKeys);
  // The Layout section screen (not reachable by a person on the phone; its phone-only code still checked): by the test hooks.
  await page.evaluate(() => { window.__test_openSection('layout'); window.__test_phoneScreen('section'); });
  await page.waitForFunction(() => window.__test_inputSection().phone === 'section' && window.__test_inputSection().open === 'layout');
  const scr = await page.evaluate(() => {
    const shows = (q) => { const el = document.querySelector(q); return !!el && el.getClientRects().length > 0; };
    return {
      sec: window.__test_inputSection(), list: shows('#layoutList'), fields: shows('#categoryFields'), back: shows('#panelBackBtn'),
      backText: document.getElementById('panelBackBtn').textContent.replace(/\s+/g, ' ').trim(),
      results: shows('#sectionResultsBtn') && document.getElementById('sectionResultsBtn').textContent.trim(), prev: shows('#sectionPrevBtn'), next: shows('#sectionNextBtn'), title: document.getElementById('panelSectionTitle').textContent,
      sizes: [...document.querySelectorAll('#layoutList .layout-size, #layoutList .layout-note')].some((el) => el.getClientRects().length > 0),
    };
  });
  ok('15. the Layout section screen: the list, the back button and Results on the bottom bar (no Previous or Next)', scr.sec.phone === 'section' && scr.sec.open === 'layout' && scr.list && !scr.fields && scr.back && scr.results === 'Results' && !scr.prev && !scr.next && scr.title === 'Layout', scr);
  ok('15. no size selects and no size note on the phone', !scr.sizes, scr);
  const phoneIntro = await page.evaluate(() => document.querySelector('#layoutList .layout-intro').innerText);
  ok('15. the phone intro does not promise sizes', !/size/i.test(phoneIntro) && phoneIntro.includes('change their order.'), phoneIntro);
  const linkAbsent = await page.evaluate(() => ({ shown: window.__test_revealCard('scenarioCompareCard'), sec: window.__test_inputSection() }));
  ok('15. a link to an absent card changes nothing (still the Layout screen)', linkAbsent.shown === false && linkAbsent.sec.phone === 'section' && linkAbsent.sec.open === 'layout', linkAbsent);
  ok('15. no horizontal overflow on the Layout screen', !(await overflow(page)));
  // 13. The page scrolls here: the checkbox stays within 1 px.
  const box = rowSel('timelineTableCard', '.layout-show');
  await page.evaluate((q) => { const el = document.querySelector(q); window.scrollBy(0, el.getBoundingClientRect().top - 420); }, box);
  const at = () => page.evaluate((q) => document.querySelector(q).getBoundingClientRect().top, box);
  const t0 = await at();
  await page.click(box);
  await frames(page);
  const t1 = await at();
  ok('13. phone: unchecking a row on the Layout screen leaves its checkbox within 1 px', Math.abs(t1 - t0) <= 1 && (await page.isChecked(box)) === false, { t0, t1 });
  await set(page, 'setCardPinned', 'sankeyCard', true);
  await set(page, 'setCardSize', 'sankeyCard', { w: 'half' });
  await page.evaluate(() => { window.__test_phoneScreen('dashboard'); window.__test_flushRender(); });
  const L = await layout(page);
  ok('15. the dashboard with a pinned Half card: it is first, no horizontal overflow', L.placed[0] === 'sankeyCard' && (await visible(page, '#sankeyCard')) && !(await overflow(page)), L.placed);
  ok('no page errors (checks 13, 15)', errors.length === 0, errors);
  await ctx.close();
}

// Two saved scenarios, both checked for comparison (the Scenarios section opened for the name box; the overlay and the
// comparison are shown then).
async function compareTwo(page) {
  await railClick(page, 'scenarios');
  for (const name of ['Compare A', 'Compare B']) {
    await page.fill('#scenarioName', name);
    await page.click('#saveScenarioBtn');
  }
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('[data-compare]')) {
      el.checked = true;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await page.evaluate(() => window.__test_flushRender());
}
// Un-compares the scenario with index `i` (its checkbox in the Scenarios list).
async function uncompare(page, i) {
  await page.evaluate((k) => {
    const el = document.querySelectorAll('[data-compare]')[k];
    el.checked = false;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, i);
  await page.evaluate(() => window.__test_flushRender());
}
// A real field change: the spending box filled, then `change` (the Spending section opened for it).
async function editSpending(page, value) {
  await railClick(page, 'spending');
  await page.fill('#spending', String(value));
  await page.dispatchEvent('#spending', 'change');
  await page.evaluate(() => window.__test_flushRender());
}
const rectOf = (page, sel) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; }, sel);
const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// 4. A hidden card stops drawing: the Cash flow diagram, (US) the claiming card, the overlay.
async function checkHideStops(browser, file) {
  console.log(`${file}: 4. a hidden card stops drawing`);
  const us = file === 'Planner_US.html';
  const { ctx, page, errors } = await open(browser, file);
  await page.click('#sankeyCard > summary');
  // The card draws in its own `toggle` render (a queued event): wait for the drawing.
  await page.waitForFunction(() => document.getElementById('sankeySvg').innerHTML.length > 0, null, { timeout: 10000 }).catch(() => {});
  await page.evaluate(() => window.__test_flushRender());
  const svg0 = await page.evaluate(() => document.getElementById('sankeySvg').innerHTML);
  ok('4. set up: the open Cash flow diagram is drawn', svg0.length > 0);
  await set(page, 'setCardHidden', 'sankeyCard', true);
  ok('4. hiding the Cash flow diagram closes it', (await page.evaluate(() => document.getElementById('sankeyCard').open)) === false && !(await shown(page, 'sankeyCard')));
  let claim0 = null;
  if (us) {
    // The example household has no benefit amounts (the card asks for them and runs no search): synthetic ones.
    await page.evaluate(() => window.__test_editState((s) => { s.ssMonthlyA = 2000; s.ssMonthlyB = 1500; s.ssBenefitBasisA = 'pia'; s.ssBenefitBasisB = 'pia'; }));
    await page.click('#claimingCard > summary');
    await page.waitForFunction(() => document.getElementById('claimingCard').open);
    await page.evaluate(() => { window.__test_flushRender(); window.__test_flushClaimSearch(); });
    await page.waitForFunction(() => window.__test_claimingCard().searches > 0, null, { timeout: 10000 }).catch(() => {});
    claim0 = await page.evaluate(() => window.__test_claimingCard().searches);
    ok('4. set up (US): the open claiming card ran its search', claim0 > 0, claim0);
    await set(page, 'setCardHidden', 'claimingCard', true);
    ok('4. hiding the claiming card closes it', (await page.evaluate(() => document.getElementById('claimingCard').open)) === false);
  }
  await compareTwo(page);
  ok('4. set up: two scenarios compared, the overlay and the comparison shown', (await page.evaluate(() => !document.getElementById('overlayCard').hidden && !document.getElementById('scenarioCompareCard').hidden)) && (await layout(page)).overlayDraws > 0);
  await set(page, 'setCardHidden', 'overlayCard', true);
  await set(page, 'setCardHidden', 'scenarioCompareCard', true);
  const draws0 = (await layout(page)).overlayDraws;
  await editSpending(page, 70000);
  if (us) await page.evaluate(() => window.__test_flushClaimSearch());
  ok('4. after a field change: the hidden Cash flow diagram is not redrawn', (await page.evaluate(() => document.getElementById('sankeySvg').innerHTML)) === svg0);
  if (us) ok('4. after a field change (US): the hidden claiming card ran no search', (await page.evaluate(() => window.__test_claimingCard().searches)) === claim0);
  ok('4. after a field change: the hidden overlay is not drawn', (await layout(page)).overlayDraws === draws0, { draws0, now: (await layout(page)).overlayDraws });
  await railClick(page, 'scenarios');
  await uncompare(page, 0);
  ok('4. one scenario un-compared: the overlay and the comparison keep their `hidden` attribute off (one still compared)', (await page.evaluate(() => [document.getElementById('overlayCard').hidden, document.getElementById('scenarioCompareCard').hidden])).every((h) => h === false));
  await uncompare(page, 1);
  ok('4. both un-compared: their `hidden` attribute follows while they are user-hidden', (await page.evaluate(() => [document.getElementById('overlayCard').hidden, document.getElementById('scenarioCompareCard').hidden])).every((h) => h === true));
  ok('4. ... and the overlay was never drawn', (await layout(page)).overlayDraws === draws0);
  ok('no page errors (check 4)', errors.length === 0, errors);
  await ctx.close();
}

// 5. Pins: from the list and from a card's header, in step; the header pins overlap no other button.
async function checkPins(browser, file) {
  console.log(`${file}: 5. pins`);
  const { ctx, page, errors } = await open(browser, file);
  await railClick(page, 'layout');
  const pressed = (id) => page.evaluate((cid) => {
    const head = document.getElementById(cid).querySelector('.card-pin'), row = document.querySelector(`#layoutRows > .layout-row[data-card="${cid}"] .layout-pin`);
    return [head.getAttribute('aria-pressed'), row.getAttribute('aria-pressed')];
  }, id);
  const afterTiles = () => page.evaluate(() => {
    const ids = [];
    for (let el = document.querySelector('.content > .metrics-primary').nextElementSibling; el && ids.length < 3; el = el.nextElementSibling) ids.push(el.id);
    return ids;
  });
  await page.click(rowSel('sankeyCard', '.layout-pin'));
  ok('5. pinning the Cash flow diagram from the list: right after the headline tiles', (await afterTiles())[0] === 'sankeyCard', await afterTiles());
  await page.click(rowSel('marketScenarioCard', '.layout-pin'));
  ok('5. pinning Market scenario next: second', same((await afterTiles()).slice(0, 2), ['sankeyCard', 'marketScenarioCard']), await afterTiles());
  await page.locator('#mainChartCard .result-head .card-pin').scrollIntoViewIfNeeded();
  await page.click('#mainChartCard .result-head .card-pin');
  ok('5. the header pin of the main chart: third', same(await afterTiles(), ['sankeyCard', 'marketScenarioCard', 'mainChartCard']), await afterTiles());
  ok('5. focus stays on the header pin', await page.evaluate(() => document.activeElement === document.querySelector('#mainChartCard .card-pin')));
  const r = await rectOf(page, '#mainChartCard .card-pin');
  const barBottom = await page.evaluate(() => { const b = document.getElementById('planStatusBar'); return b.getClientRects().length ? b.getBoundingClientRect().bottom : 0; });
  ok('5. the header pin scrolled its card into view', r.top >= barBottom - 1 && r.bottom <= 900 && r.height > 0, { r, barBottom });
  ok('5. header and list agree: pinned (aria-pressed true), label stays "Pin Main chart to the top"', same(await pressed('mainChartCard'), ['true', 'true']) && same(await pressed('sankeyCard'), ['true', 'true']) &&
    (await page.getAttribute('#mainChartCard .card-pin', 'aria-label')) === 'Pin Main chart to the top');
  const others = await page.evaluate(() => {
    const pin = document.querySelector('#mainChartCard .card-pin').getBoundingClientRect();
    return [...document.querySelectorAll('#mainChartCard .result-head button:not(.card-pin)')].map((b) => b.getBoundingClientRect()).filter((x) => x.width > 0)
      .map((x) => x.left < pin.right && pin.left < x.right && x.top < pin.bottom && pin.top < x.bottom);
  });
  ok("5. the main chart's pin overlaps no other button of its head", others.length > 0 && others.every((x) => !x), others);
  await page.click(rowSel('sankeyCard', '.layout-pin'));
  const placed = (await layout(page)).placed;
  ok('5. unpinning the Cash flow diagram returns it to its slot (after Market scenario\'s, before Methodology)', placed.indexOf('sankeyCard') === placed.indexOf('methodologyCard') - 1 && placed[0] === 'marketScenarioCard' && placed[1] === 'mainChartCard', placed);
  ok('5. header and list agree: unpinned', same(await pressed('sankeyCard'), ['false', 'false']));
  await page.evaluate(() => { document.getElementById('sankeyCard').open = true; });
  await page.evaluate(() => window.__test_flushRender());
  await page.locator('#sankeyCard > .card-pin').scrollIntoViewIfNeeded();
  const pin = await rectOf(page, '#sankeyCard > .card-pin'),
    exp = await rectOf(page, '#sankeyExpandBtn'),
    sum = await rectOf(page, '#sankeyCard > summary');
  ok("5. the open Cash flow diagram: its pin and its ⤢ do not intersect", pin.width > 0 && exp.width > 0 && !meet(pin, exp), { pin, exp });
  ok("5. ... and the summary's text stops before the ⤢ (its padding)", sum.right - 92 <= exp.left + 0.5, { sum, exp });
  const closedTiles = await page.evaluate(() => { const tiles = [...document.querySelectorAll('.tool-shelf > details:not([open])')]; return { n: tiles.length, shown: tiles.filter((t) => [...t.querySelectorAll(':scope > .card-pin')].some((b) => b.getClientRects().length > 0)).length }; });
  ok('5. a closed tile carries no pin (and there are closed tiles to check)', closedTiles.n > 0 && closedTiles.shown === 0, closedTiles);
  ok('no page errors (check 5)', errors.length === 0, errors);
  await ctx.close();
}

// 7. Sizes: Half side by side while .content is at least 880 px wide, full width while it is not; the main chart's heights.
async function checkSizes(browser, file) {
  console.log(`${file}: 7. sizes`);
  const { ctx, page, errors } = await open(browser, file, undefined, { width: 1300, height: 900 });
  await compareTwo(page);
  await set(page, 'setCardSize', 'mainChartCard', { w: 'half' });
  await set(page, 'setCardSize', 'overlayCard', { w: 'half' });
  await set(page, 'setCardSize', 'moreResultsCard', { w: 'half' });
  await page.evaluate(() => { document.getElementById('moreResultsCard').open = true; });
  // The Half notes: with the panel open (.content under 880 px) a Half row says it cannot take effect, its width select
  // described by the note; a Full row says nothing.
  await railClick(page, 'layout');
  const halfNotes = () => page.evaluate(() => Object.fromEntries(['mainChartCard', 'overlayCard', 'moreResultsCard', 'sankeyCard'].map((id) => {
    const row = document.querySelector(`#layoutRows > .layout-row[data-card="${id}"]`), note = row.querySelector('.layout-half-note');
    return [id, { shown: note.getClientRects().length > 0, hidden: note.hidden, by: row.querySelector('.layout-width').getAttribute('aria-describedby') }];
  })));
  let notes = await halfNotes();
  ok('7. panel open: the Half rows show their note, described by it; a Full row has none',
    ['mainChartCard', 'overlayCard', 'moreResultsCard'].every((id) => notes[id].shown && notes[id].by === `layoutHalf-${id}`) && !notes.sankeyCard.shown && notes.sankeyCard.by === null, notes);
  const wideIs = (want) => page.waitForFunction((w) => window.__test_cardLayout().wide === w && document.querySelector('.content').getBoundingClientRect().width >= 880 === w, want, { timeout: 10000 }).then(() => true, () => false);
  // The panel closed (a click on its open rail item) and its column transition finished.
  await railClick(page, (await section(page)).open);
  ok('7. the panel closed: .content at least 880 px, cards-wide', await wideIs(true));
  await page.evaluate(() => window.__test_flushRender());
  const pair = async () => {
    const m = await rectOf(page, '#mainChartCard'), o = await rectOf(page, '#overlayCard'), c = await page.evaluate(() => document.querySelector('.content').getBoundingClientRect().width);
    return { m, o, c };
  };
  // The column transition can still move the cards: wait until two reads agree.
  await page.waitForFunction(() => { const t = document.getElementById('mainChartCard').getBoundingClientRect().width; const same = window.__pw === t; window.__pw = t; return same; }, null, { polling: 100, timeout: 10000 }).catch(() => {});
  // The chart's canvas is redrawn at its wrap's width (projection-chart.js: canvas-width.js: canvas.width = max(600, or 300 in a column, rect.width * dpr), dpr capped
  // at 2; the plan's "canvas.width / dpr equals max(600, wrap width)" is that with dpr 1). Polled: the redraw is a frame after the flip.
  const drawnAtWidth = () =>
    page.waitForFunction(() => {
      const canvas = document.getElementById('chart'), dpr = Math.min(2, window.devicePixelRatio || 1);
      return Math.abs(canvas.width - Math.max(canvas.closest('.card-col') ? 300 : 600, canvas.getBoundingClientRect().width * dpr)) <= 1;
    }, null, { timeout: 5000 }).then(() => true, () => false);
  let p = await pair();
  ok('7. the main chart canvas was redrawn at its new (Half) width', await drawnAtWidth());
  ok('7. Half on the main chart and the overlay: side by side (same top, different left)', Math.abs(p.m.top - p.o.top) <= 1 && p.o.left > p.m.left + 100 && p.m.width < p.c * 0.6 && p.o.width < p.c * 0.6, p);
  const halfStyle = await page.evaluate(() => ({
    cols: getComputedStyle(document.querySelector('#moreResultsCard .metrics')).gridTemplateColumns.split(' ').length,
    align: ['mainChartCard', 'overlayCard', 'moreResultsCard'].map((id) => getComputedStyle(document.getElementById(id).closest('.card-band')).alignItems),
  }));
  ok('7. a Half More results: its figures in two columns; the Half cards align to the top of their row', halfStyle.cols === 2 && halfStyle.align.every((a) => a === 'start'), halfStyle);
  notes = await halfNotes();
  ok('7. cards-wide: the Half notes are hidden', ['mainChartCard', 'overlayCard', 'moreResultsCard'].every((id) => notes[id].hidden && notes[id].by === null), notes);
  await railClick(page, 'profile');
  ok('7. the panel open: .content under 880 px, no cards-wide', await wideIs(false));
  await page.waitForFunction(() => { const t = document.getElementById('mainChartCard').getBoundingClientRect().width; const same = window.__pw === t; window.__pw = t; return same; }, null, { polling: 100, timeout: 10000 }).catch(() => {});
  p = await pair();
  ok('7. ... the main chart canvas was redrawn at its full width', await drawnAtWidth());
  ok('7. ... both full width, one above the other', Math.abs(p.m.width - p.c) <= 1 && Math.abs(p.o.width - p.c) <= 1 && p.o.top > p.m.bottom, p);
  const heightIs = async (h, px) => {
    await set(page, 'setCardSize', 'mainChartCard', { h });
    await page.evaluate(() => window.__test_flushRender());
    const got = await page.evaluate(() => {
      const wrap = document.querySelector('#mainChartCard .chart-wrap'), canvas = document.getElementById('chart'), dpr = Math.min(2, window.devicePixelRatio || 1);
      return { wrap: wrap.getBoundingClientRect().height, drawn: canvas.height / dpr, attr: document.getElementById('mainChartCard').dataset.height ?? null };
    });
    ok(`7. ${h}: the chart's wrap ${px} px high, the canvas drawn at its height`, Math.abs(got.wrap - px) <= 0.5 && Math.abs(got.drawn - got.wrap) <= 1, got);
  };
  await heightIs('tall', 560);
  await heightIs('compact', 300);
  await heightIs('standard', 390);
  ok('no page errors (check 7)', errors.length === 0, errors);
  await ctx.close();
}

// 8. Expanded: the main chart pinned, Half and Tall still covers the window; the Cash flow diagram, Half and pinned, opens its
// full screen overlay over the whole window.
async function checkExpanded(browser, file) {
  console.log(`${file}: 8. expanded`);
  const { ctx, page, errors } = await open(browser, file);
  await railClick(page, (await section(page)).open);
  await page.waitForFunction(() => window.__test_cardLayout().wide === true, null, { timeout: 10000 });
  await set(page, 'setCardPinned', 'mainChartCard', true);
  await set(page, 'setCardSize', 'mainChartCard', { w: 'half', h: 'tall' });
  await set(page, 'setCardPinned', 'sankeyCard', true);
  await set(page, 'setCardSize', 'sankeyCard', { w: 'half' });
  await page.evaluate(() => window.__test_flushRender());
  const vp = page.viewportSize();
  const covers = (r) => Math.abs(r.left) <= 0.5 && Math.abs(r.top) <= 0.5 && Math.abs(r.width - vp.width) <= 0.5 && Math.abs(r.height - vp.height) <= 0.5;
  await page.locator('#chartExpandBtn').scrollIntoViewIfNeeded();
  await page.click('#chartExpandBtn');
  await page.waitForFunction(() => document.getElementById('mainChartCard').classList.contains('chart-expanded'));
  const m = await rectOf(page, '#mainChartCard');
  ok('8. the main chart, pinned, Half and Tall: expanded, it covers the window', covers(m), { m, vp });
  ok('8. ... with no pin showing', (await page.evaluate(() => document.querySelector('#mainChartCard .card-pin').getClientRects().length)) === 0);
  await page.click('#chartCollapseBtn');
  await page.waitForFunction(() => !document.getElementById('mainChartCard').classList.contains('chart-expanded'));
  await page.evaluate(() => { document.getElementById('sankeyCard').open = true; });
  await page.evaluate(() => window.__test_flushRender());
  await page.locator('#sankeyExpandBtn').scrollIntoViewIfNeeded();
  await page.click('#sankeyExpandBtn');
  await page.waitForFunction(() => !document.getElementById('sankeyOverlay').hidden);
  const o = await rectOf(page, '#sankeyOverlay');
  ok('8. the Cash flow diagram, Half and pinned: its full screen overlay covers the window', covers(o), { o, vp });
  await page.click('#sankeyCloseBtn');
  await page.waitForFunction(() => document.getElementById('sankeyOverlay').hidden);
  const L = await layout(page);
  ok('8. after both: the pinned cards still first', same(L.placed.slice(0, 2), ['mainChartCard', 'sankeyCard']), L.placed);
  ok('no page errors (check 8)', errors.length === 0, errors);
  await ctx.close();
}

// 7b. A saved closed panel with a Half card: .content is wide already when start-up ends (the measurement follows the panel
// state), so the first render needs no second one a frame later.
async function checkWideAtStart(browser, file) {
  console.log(`${file}: 7b. wide at start-up`);
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem('__seeded')) {
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem(key, value);
    }
    // The inline start-up script has run to its end when DOMContentLoaded fires.
    document.addEventListener('DOMContentLoaded', () => {
      window.__wideAtStart = document.querySelector('.content')?.classList.contains('cards-wide') ?? null;
    });
  }, [KEY[file] + '.layout', JSON.stringify({ v: 1, section: null, last: 'profile', cards: { order: IDS[file], pinned: [], hidden: [], size: { mainChartCard: { w: 'half' } } } })]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await ready(page);
  ok('7b. a saved closed panel and a Half chart: cards-wide when start-up ends', (await page.evaluate(() => window.__wideAtStart)) === true);
  ok('7b. .content is at least 880 px wide', await page.evaluate(() => document.querySelector('.content').getBoundingClientRect().width >= 880));
  ok('no page errors (check 7b)', errors.length === 0, errors);
  await ctx.close();
}

// 6 (mouse). Two mouse clicks at one point on a row's Down move its card two places: after a move from a click the panel scrolls
// by the button's change in top, so the button stays under the pointer (a viewport where the list overflows the panel). Enter
// on a button scrolls nothing.
async function checkMouseMoves(browser, file) {
  console.log(`${file}: 6 (mouse). Up / Down from the mouse`);
  const { ctx, page, errors } = await open(browser, file, undefined, { width: 1400, height: 520 });
  await railClick(page, 'layout');
  const range = await page.evaluate(() => { const p = document.querySelector('.panel'); return p.scrollHeight - p.clientHeight; });
  ok('6m. set up: the list overflows the panel by more than four rows', range > 4 * 50, range);
  const down = rowSel('moreResultsCard', '.layout-down');
  // Bring the button to the middle of the panel first: with wider fonts (CI) the first row can sit below the panel's visible
  // part at this height, and a click there lands on the panel itself.
  await page.evaluate((q) => {
    const p = document.querySelector('.panel'), b = document.querySelector(q).getBoundingClientRect(), pr = p.getBoundingClientRect();
    p.scrollTop += (b.top + b.height / 2) - (pr.top + p.clientHeight / 2);
  }, down);
  // Late text (the verdict's history line, ~500 ms after a render) changes heights: let it land before measuring.
  await page.evaluate(() => { window.__test_flushRender?.(); window.__test_flushVerdictHist?.(); });
  // The panel may still be sliding in (a slow runner): measure the button once it holds still over a few frames, or the click
  // lands where it used to be.
  await page.waitForFunction((q) => {
    const r = document.querySelector(q)?.getBoundingClientRect();
    if (!r) return false;
    const key = `${r.left},${r.top}`;
    if (window.__downAt === key) window.__downStill = (window.__downStill || 0) + 1;
    else { window.__downAt = key; window.__downStill = 0; }
    return window.__downStill >= 3;
  }, down, { polling: 'raf', timeout: 10000 });
  const panelTop0 = await page.evaluate(() => document.querySelector('.panel').scrollTop);
  const r0 = await rectOf(page, down);
  const x = r0.left + r0.width / 2, y = r0.top + r0.height / 2;
  const under = () => page.evaluate(([px, py, q]) => document.elementFromPoint(px, py)?.closest('button') === document.querySelector(q), [x, y, down]);
  ok('6m. set up: the pointer is on More results\' Down', await under(), await page.evaluate(([px, py]) => {
    const e = document.elementFromPoint(px, py);
    return e ? `${e.tagName}#${e.id}.${e.className} "${(e.textContent || '').trim().slice(0, 40)}" at ${px},${py}` : `nothing at ${px},${py}`;
  }, [x, y]));
  await page.mouse.click(x, y);
  const where = () => page.evaluate(([px, py, q]) => {
    const e = document.elementFromPoint(px, py), b = document.querySelector(q).getBoundingClientRect();
    return { at: e ? `${e.tagName}.${e.className} "${(e.textContent || '').trim().slice(0, 30)}"` : null, down: [b.left, b.top, b.width, b.height],
      panelTop: document.querySelector('.panel').scrollTop, order: window.__test_cardLayout().prefs.order.slice(0, 5) };
  }, [x, y, down]);
  ok('6m. after the first click its Down is still under the pointer', await under(), await where());
  await page.mouse.click(x, y);
  ok('6m. ... and after the second', await under(), await where());
  const order = (await layout(page)).prefs.order;
  ok('6m. two clicks at one point: More results moved two places (past the main chart, then past the table)',
    same(order.slice(0, 5), ['scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'moreResultsCard']), order);
  ok('6m. the panel scrolled, the window did not', (await page.evaluate(() => document.querySelector('.panel').scrollTop)) > panelTop0 && (await page.evaluate(() => window.scrollY)) === 0);
  const top0 = await page.evaluate(() => document.querySelector('.panel').scrollTop);
  await page.focus(rowSel('moreResultsCard', '.layout-up'));
  await page.keyboard.press('Enter');
  const afterEnter = { at: (await layout(page)).prefs.order.indexOf('moreResultsCard'), top: await page.evaluate(() => document.querySelector('.panel').scrollTop) };
  ok('6m. Enter on Up: moved back before the table, the panel not scrolled', afterEnter.at === 3 && afterEnter.top === top0, { afterEnter, top0 });
  ok('no page errors (check 6m)', errors.length === 0, errors);
  await ctx.close();
}

// 16 (US). The plan optimizer hidden while a plan is applied: its row says so, its checkbox described by the hint; the hint
// follows the plan being applied and cleared, and goes when the card is shown again.
async function checkAppliedHint(browser, file) {
  console.log(`${file}: 16. the applied-plan hint`);
  const { ctx, page, errors } = await open(browser, file);
  await railClick(page, 'layout');
  const hint = () => page.evaluate(() => {
    const row = document.querySelector('#layoutRows > .layout-row[data-card="planOptimizerCard"]'), h = row.querySelector('.layout-hint');
    return { shown: h.getClientRects().length > 0, text: h.textContent, by: row.querySelector('.layout-show').getAttribute('aria-describedby') };
  });
  // A real render (the spending box's input and change, as typing does; the box is in another section, not displayed).
  const renderNow = (v) => page.evaluate((val) => {
    const el = document.getElementById('spending');
    el.value = String(val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    window.__test_flushRender();
  }, v);
  const hintIs = (want) => page.waitForFunction((w) => document.querySelector('#layoutRows > .layout-row[data-card="planOptimizerCard"] .layout-hint').hidden === !w, want, { timeout: 5000 }).then(() => true, () => false);
  await page.click(rowSel('planOptimizerCard', '.layout-show'));
  ok('16. hidden with no plan applied: no hint', (await hintIs(false)) && !(await hint()).shown);
  await page.evaluate(() => window.__test_editState((s) => {
    s.storedPlan = { v: 1, plan: window.__test_planForState(), objective: 'endValue', mult: null, madeFor: 'x', taxYear: 2026, summary: { gain: 100, success: { hist: [0.9, null], mc: [0.8, 0.85] } } };
  }));
  await renderNow(71000);
  ok('16. a plan applied: the status line is shown', await page.evaluate(() => !document.getElementById('planOptimizerStatus').hidden));
  let h = (await hintIs(true)) && (await hint());
  ok('16. ... the row shows the hint, its checkbox described by it', h && h.shown && h.text === 'A plan is applied — show this card to clear it' && h.by === 'layoutHint-planOptimizerCard', h);
  await page.evaluate(() => window.__test_clearStoredPlan());
  ok('16. the plan cleared: the hint goes, the description with it', (await hintIs(false)) && (await hint()).by === null, await hint());
  await page.evaluate(() => window.__test_editState((s) => {
    s.storedPlan = { v: 1, plan: window.__test_planForState(), objective: 'endValue', mult: null, madeFor: 'x', taxYear: 2026, summary: { gain: 100, success: { hist: [0.9, null], mc: [0.8, 0.85] } } };
  }));
  await renderNow(72000);
  ok('16. applied again: the hint is back', await hintIs(true));
  await page.click(rowSel('planOptimizerCard', '.layout-show'));
  ok('16. the card shown again: no hint', (await hintIs(false)) && (await hint()).by === null, await hint());
  ok('no page errors (check 16)', errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of Object.keys(IDS)) {
      await checkRail(browser, file);
      await checkList(browser, file);
      await checkMouseMoves(browser, file);
      if (file === 'Planner_US.html') await checkAppliedHint(browser, file);
      await checkHiddenLink(browser, file);
      await checkPhone(browser, file);
      await checkStorage(browser, file);
      await checkReset(browser, file);
      await checkBad(browser, file);
      await checkHideStops(browser, file);
      await checkPins(browser, file);
      await checkSizes(browser, file);
      await checkWideAtStart(browser, file);
      await checkExpanded(browser, file);
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
