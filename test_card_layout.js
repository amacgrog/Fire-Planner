// UI check (CI: `npm run test:ui`) of the card preferences and the Layout list (input rail PR 3b), both planners. The numbers
// are the plan's (docs/superpowers/plans/2026-12-19-input-rail-pr3.md, "Tests (3b)"): 1 the Layout item on the rail (twelve
// buttons, the list shown in place of the fields, saved and reopened by a reload, Ctrl+B reopening the last input section,
// never Layout); 2 the rows (page order, titles, the cards that cannot hide, the absent ones greyed with their reason); 3 hide
// (by the hook and by the list: a class, the `hidden` attribute untouched, saved under `<storageKey>.layout`, kept by a
// reload); 6 order (Down and Up in the list, focus kept on the row, an arrow that becomes disabled handing focus to the
// other); 9 a hidden card a goal answer's link points at (shown again for good); 10 Reset layout (by the hook and the list's
// button); 11 not the plan (no undo entry, nothing in the autosave, example mode kept); 12 bad saved values; 13 the scroll
// compensation on the list's checkboxes (docked and on the phone); 14 the Layout item's tooltip; 15 the phone's twelfth tile
// and its section screen. In tests/ui_scripts.js's SHOW_ALL_OFF (it tests the real sections); a single run is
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
  'Planner_Canada.html': ['moreResultsCard', 'scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'],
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
  await set(page, 'setCardHidden', 'moreResultsCard', false);
  await page.evaluate(() => window.__test_flushRender());
  ok('shown again: More results displayed', await shown(page, 'moreResultsCard'));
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
  // claiming card; Canada: Methodology). Up then passes only that card: the cards passed over on the way down stay above.
  ok('moveCard: down again passes over the cards not displayed', (await set(page, 'moveCard', 'moreResultsCard', 1)) === true);
  ok('moveCard: up comes back before the card it passed', (await set(page, 'moveCard', 'moreResultsCard', -1)) === true);
  await set(page, 'setCardSize', 'mainChartCard', { w: 'half', h: 'tall' });
  await set(page, 'setCardSize', 'sankeyCard', { w: 'half' });
  await page.evaluate(() => window.__test_flushRender());
  const mid = await layout(page);
  ok('set up: pinned first (Cash flow diagram, then the table)', mid.placed[0] === 'sankeyCard' && mid.placed[1] === 'timelineTableCard', mid.placed);
  ok('set up: the order after the moves (the cards passed over keep their places)', same(mid.prefs.order, file === 'Planner_US.html'
    ? ['scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'moreResultsCard', 'claimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard']
    : ['scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'moreResultsCard', 'methodologyCard']), mid.prefs.order);
  ok('set up: the sizes are on the cards', same(await page.evaluate(() => [document.getElementById('mainChartCard').dataset.width, document.getElementById('mainChartCard').dataset.height, document.getElementById('sankeyCard').dataset.width]), ['half', 'tall', 'half']));
  const savedMid = await stored(page, file);
  ok('set up: saved', same(savedMid?.cards?.pinned, ['sankeyCard', 'timelineTableCard']) && same(savedMid?.cards?.hidden, ['marketScenarioCard', 'overlayCard']) && same(savedMid?.cards?.size, { mainChartCard: { w: 'half', h: 'tall' }, sankeyCard: { w: 'half' } }), savedMid?.cards);
  await set(page, 'resetCardLayout');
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
        size: { mainChartCard: { w: 'half', h: 'tall' }, sankeyCard: { w: 'half', h: 'tall' }, overlayCard: { w: 'full' }, timelineTableCard: { w: 'half' }, nope: { w: 'half' } },
        extra: 1,
      },
      prefs: {
        order: us
          ? ['sankeyCard', 'methodologyCard', 'claimingCard', 'planOptimizerCard', 'marketScenarioCard', 'moreResultsCard', 'scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard']
          : ['sankeyCard', 'methodologyCard', 'moreResultsCard', 'scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'marketScenarioCard'],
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
  timelineTableCard: 'Retirement timeline table', claimingCard: 'When to claim Social Security', planOptimizerCard: 'Plan optimizer',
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
  ok('1. the last input section stays Housing', st.last === 'housing', st);
  const saved = await stored(page, file);
  ok('1. saved as section "layout", last "housing"', saved?.section === 'layout' && saved?.last === 'housing', saved);
  const closeThenCtrlB = async (what) => {
    await railClick(page, 'layout');
    const closed = await showing();
    ok(`1. ${what}: a second click on Layout closes the panel`, closed.open === null && !closed.list, closed);
    await page.keyboard.press('Control+b');
    const re = await showing();
    ok(`1. ${what}: Ctrl+B reopens the last input section (Housing), not Layout`, re.open === 'housing' && re.fields && !re.list && re.title === 'Housing', re);
  };
  await closeThenCtrlB('first visit');
  await railClick(page, 'layout');
  await page.reload();
  await ready(page);
  st = await showing();
  ok('1. a reload reopens Layout (the last input section still Housing)', st.open === 'layout' && st.title === 'Layout' && st.list && !st.fields && st.last === 'housing', st);
  await closeThenCtrlB('after the reload');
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
  ok('6. Up at the top of its group is disabled (the main chart; the comparison above it is absent)', await page.isDisabled(rowSel('mainChartCard', '.layout-up')));
  await page.focus(rowSel('moreResultsCard', '.layout-up'));
  await page.keyboard.press('Enter');
  L = await layout(page);
  ok('6. Up: More results back above the main chart', L.placed.indexOf('moreResultsCard') < L.placed.indexOf('mainChartCard') && same(await rowsNow(page), L.placed), L.placed);
  ok('6. its Up, now disabled at the top of the group, handed the focus to its Down', (await page.isDisabled(rowSel('moreResultsCard', '.layout-up'))) && (await active(rowSel('moreResultsCard', '.layout-down'))));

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

// 13 (phone), 15. The phone: twelve tiles, the Layout section screen, no overflow.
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
  ok('15. the grid: twelve tiles in rows of 4, 4 and 4, Layout last', tiles.length === 12 && same(tops.map((tp) => tiles.filter((x) => x.top === tp).length), [4, 4, 4]) && tiles[11].key === 'layout', tiles);
  await railClick(page, 'layout');
  const scr = await page.evaluate(() => {
    const shows = (q) => { const el = document.querySelector(q); return !!el && el.getClientRects().length > 0; };
    return {
      sec: window.__test_inputSection(), list: shows('#layoutList'), fields: shows('#categoryFields'), back: shows('#panelBackBtn'),
      results: shows('#panelResultsBtn') && document.getElementById('panelResultsBtn').textContent.trim(), title: document.getElementById('panelSectionTitle').textContent,
      sizes: [...document.querySelectorAll('#layoutList .layout-size, #layoutList .layout-note')].some((el) => el.getClientRects().length > 0),
    };
  });
  ok('15. the Layout tile: the list on a section screen with the back arrow and "Results"', scr.sec.phone === 'section' && scr.sec.open === 'layout' && scr.list && !scr.fields && scr.back && scr.results === 'Results' && scr.title === 'Layout', scr);
  ok('15. no size selects and no size note on the phone', !scr.sizes, scr);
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

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of Object.keys(IDS)) {
      await checkRail(browser, file);
      await checkList(browser, file);
      await checkHiddenLink(browser, file);
      await checkPhone(browser, file);
      await checkStorage(browser, file);
      await checkReset(browser, file);
      await checkBad(browser, file);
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
