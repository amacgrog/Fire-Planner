// UI check (CI: `npm run test:ui`) of the card preferences (input rail PR 3b), both planners: hide by the test hook (a class,
// the `hidden` attribute untouched, saved under `<storageKey>.layout` and kept by a reload), Reset layout (every card back in
// registry order, nothing hidden, pinned or sized, `cards` null in the stored value, the open section kept, no undo entry and
// nothing in the autosave), and bad saved values (a non-object, unknown ids, cards that cannot hide, bad sizes, half the ids
// missing, a US id in Canada) loading with no page error, the bad parts at their defaults and the rest kept. In
// tests/ui_scripts.js's SHOW_ALL_OFF (it tests the real sections); a single run is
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
async function open(browser, file, layout) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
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

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of Object.keys(IDS)) {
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
