// UI check (CI: `npm run test:ui`) of the result cards (input rail PR 3a), both planners: the registry, the default places
// (the timeline table above the tools, one tool shelf), the tiles and their state lines (the claiming card's dynamic line in
// the US), a tile opened by a click or by a script leaving the shelf for a full-width place right after it and going back
// when closed, the focus kept on a tile's summary when it moves, every tool open (no shelf, no empty grid row) and the phone's
// two tiles to a row. Runs under the show-all-sections preload in CI; it acts on no sidebar field (the Strategy checkbox it
// turns on is clicked by script), so a single run is
//   npm run build && node test_result_cards.js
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

const IDS = {
  'Planner_US.html': ['moreResultsCard', 'scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'claimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'],
  'Planner_Canada.html': ['moreResultsCard', 'scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'],
};
const SHELF = ['rothOptimizerCard', 'claimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'];
const LADDER = { 'Planner_US.html': 'rothConvEnabled', 'Planner_Canada.html': 'meltdownEnabled' };

async function open(browser, file, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function' && typeof window.__test_cardLayout === 'function');
  await page.evaluate(() => window.__test_flushRender());
  return { ctx, page, errors };
}
const layout = (page) => page.evaluate(() => window.__test_cardLayout());
// Waits until the card is (inShelf) or is not (!inShelf) a tile of a shelf.
const waitShelf = (page, id, inShelf) =>
  page.waitForFunction(([cid, want]) => window.__test_cardLayout().shelves.some((s) => s.includes(cid)) === want, [id, inShelf], { timeout: 5000 });

// Where an open tool is: a child of .content, after its shelf with only earlier open members of its run between them, and as
// wide as .content.
const openPlace = (page, id) =>
  page.evaluate(([cid, shelfIds]) => {
    const card = document.getElementById(cid),
      content = document.querySelector('.content');
    const between = [];
    let el = card.previousElementSibling;
    while (el && !el.classList.contains('tool-shelf')) {
      between.push(el.id);
      el = el.previousElementSibling;
    }
    const mine = shelfIds.indexOf(cid);
    const earlierOpen = between.every((b) => shelfIds.indexOf(b) >= 0 && shelfIds.indexOf(b) < mine && document.getElementById(b).open);
    return {
      parentIsContent: card.parentElement === content,
      afterShelf: !!el,
      earlierOpen,
      between,
      width: Math.round(card.getBoundingClientRect().width),
      contentWidth: Math.round(content.getBoundingClientRect().width),
    };
  }, [id, SHELF]);
// The ids of the closed shelf cards, in registry order: a shelf's tiles in run order.
const closedRun = (page, ids) => page.evaluate((list) => list.filter((id) => !document.getElementById(id).open), ids.filter((id) => SHELF.includes(id)));

async function desktopChecks(browser, file) {
  const { ctx, page, errors } = await open(browser, file, { width: 1400, height: 900 });
  const ids = IDS[file];

  // 1. The registry.
  let L = await layout(page);
  ok('1. the registry: the ids present, in registry order', JSON.stringify(L.ids) === JSON.stringify(ids), L.ids);
  ok('1. #timelineTableCard exists', await page.evaluate(() => !!document.getElementById('timelineTableCard')));

  // 2. The default page, with the bracket search shown by its real checkbox.
  await page.evaluate((id) => document.getElementById(id).click(), LADDER[file]);
  await page.evaluate(() => window.__test_flushRender());
  L = await layout(page);
  ok('2. placed equals ids (the timeline table above the tools)', JSON.stringify(L.placed) === JSON.stringify(ids), L.placed);
  ok('2. one shelf', L.shelves.length === 1, L.shelves);
  const loose = await page.evaluate((shelf) => shelf.filter((id) => {
    const el = document.getElementById(id);
    return el && !el.open && !el.hidden && !el.parentElement.classList.contains('tool-shelf');
  }), SHELF);
  ok('2. every closed shelf card that is not hidden is in a .tool-shelf', loose.length === 0, loose);
  const bracket = await page.evaluate(() => {
    const el = document.getElementById('rothOptimizerCard');
    return { hidden: el.hidden, inShelf: el.parentElement.classList.contains('tool-shelf') };
  });
  ok('2. the bracket search is shown and its tile is in the shelf', !bracket.hidden && bracket.inShelf, bracket);

  // 3. The tiles.
  const tiles = await page.evaluate(() => {
    const content = document.querySelector('.content').getBoundingClientRect();
    return [...document.querySelectorAll('.tool-shelf > details')].filter((d) => d.getClientRects().length).map((d) => {
      const r = d.getBoundingClientRect(),
        line = d.querySelector(':scope > summary > .shelf-line');
      return { id: d.id, h: r.height, w: r.width, half: content.width / 2, top: Math.round(r.top), line: line ? line.textContent : null, lineShown: !!line && line.checkVisibility() };
    });
  });
  ok(`3. ${tiles.length} tiles displayed`, tiles.length >= 4, tiles);
  const badTiles = tiles.filter((t) => !(t.h < 100 && t.w < t.half && t.lineShown && t.line && t.line.trim()));
  ok('3. each tile is under 100 px tall, narrower than half of .content, with its line displayed and not empty', badTiles.length === 0, badTiles);
  const tops = new Set(tiles.map((t) => t.top));
  ok('3. the tiles of the shelf are on at most two rows (panel open)', tops.size <= 2, [...tops]);

  // 6. The lines: the claiming card's dynamic line (US) while its status shows, else each summary's data-shelf-line.
  const lines = () => page.evaluate((shelf) => shelf.filter((id) => document.getElementById(id)).map((id) => {
    const el = document.getElementById(id),
      summary = el.querySelector(':scope > summary');
    const status = id === 'claimingCard' && !document.getElementById('claimingStatus').hidden ? document.getElementById('claimingStatusLine').textContent.trim() : null;
    return { id, line: summary.querySelector('.shelf-line').textContent, want: status ?? summary.dataset.shelfLine, dynamic: status !== null };
  }), SHELF);
  if (file === 'Planner_US.html') {
    let shown = await page.evaluate(() => !document.getElementById('claimingStatus').hidden && !document.getElementById('claimingCard').hidden);
    if (!shown) {
      // A benefit entered at the claim age: the card shows its status line ('atClaim').
      await page.evaluate(() => {
        window.__test_editState((s) => { s.ssBenefitBasisA = 'atClaim'; });
        document.getElementById('realBtn').click();
      });
      await page.evaluate(() => window.__test_flushRender());
      shown = await page.evaluate(() => !document.getElementById('claimingStatus').hidden && !document.getElementById('claimingCard').hidden);
    }
    const l = await lines();
    const claim = l.find((x) => x.id === 'claimingCard');
    ok('6. US: with the claiming status showing, the claiming tile\'s line is #claimingStatusLine\'s text', shown && claim.dynamic && claim.line === claim.want && claim.line.length > 0, claim);
    const others = l.filter((x) => x.id !== 'claimingCard' && x.line !== x.want);
    ok('6. US: every other line is its data-shelf-line', others.length === 0, others);
    // With both benefits at full retirement age the status line goes; the tile falls back to its static line.
    await page.evaluate(() => {
      window.__test_editState((s) => { s.ssBenefitBasisA = 'pia'; s.ssBenefitBasisB = 'pia'; });
      document.getElementById('realBtn').click();
    });
    await page.evaluate(() => window.__test_flushRender());
    const after = (await lines()).find((x) => x.id === 'claimingCard');
    ok('6. US: the claiming line follows the full render (now ' + (after.dynamic ? 'the status line' : 'the static line') + ')', after.line === after.want, after);
  } else {
    const l = await lines();
    const off = l.filter((x) => x.line !== x.want || !x.line);
    ok('6. Canada: every line equals its data-shelf-line', off.length === 0, l);
  }

  // 4. Open a tile by clicking its summary; close it.
  await page.click('#sankeyCard > summary');
  await waitShelf(page, 'sankeyCard', false);
  let place = await openPlace(page, 'sankeyCard');
  ok('4. a clicked tile leaves the shelf: a child of .content right after the shelf (or its run\'s earlier open members)', place.parentIsContent && place.afterShelf && place.earlierOpen, place);
  ok('4. it is as wide as .content', Math.abs(place.width - place.contentWidth) <= 1, place);
  let drew = true;
  try {
    await page.waitForFunction(() => document.querySelectorAll('#sankeySvg path').length > 0, null, { timeout: 5000 });
  } catch {
    drew = false;
  }
  ok('4. the Cash flow diagram draws its paths', drew);
  await page.click('#sankeyCard > summary');
  await waitShelf(page, 'sankeyCard', true);
  L = await layout(page);
  const run = await closedRun(page, ids);
  ok('4. closed again, it is back in the shelf, in run order', JSON.stringify(L.shelves[0]) === JSON.stringify(run), { shelf: L.shelves[0], run });

  // 5. Opened from a script: the same place once the toggle arrives.
  await page.evaluate(() => { document.getElementById('sankeyCard').open = true; });
  await waitShelf(page, 'sankeyCard', false);
  place = await openPlace(page, 'sankeyCard');
  ok('5. open = true from a script: the same place, full width', place.parentIsContent && place.afterShelf && place.earlierOpen && Math.abs(place.width - place.contentWidth) <= 1, place);
  // A second open member of the run goes after the earlier one (Market scenario comes before the Cash flow diagram).
  await page.evaluate(() => { document.getElementById('marketScenarioCard').open = true; });
  await waitShelf(page, 'marketScenarioCard', false);
  const two = await page.evaluate(() => {
    const shelf = document.querySelector('.content > .tool-shelf');
    return [shelf.nextElementSibling?.id, shelf.nextElementSibling?.nextElementSibling?.id];
  });
  ok('5. two open tools follow the shelf in run order', JSON.stringify(two) === JSON.stringify(['marketScenarioCard', 'sankeyCard']), two);
  await page.evaluate(() => {
    document.getElementById('sankeyCard').open = false;
    document.getElementById('marketScenarioCard').open = false;
  });
  await waitShelf(page, 'sankeyCard', true);
  await waitShelf(page, 'marketScenarioCard', true);

  // 8. Focus: Tab to a tile's summary and press Enter; the focus stays on it through the move, and back.
  const pair = await page.evaluate(() => [...document.querySelectorAll('.tool-shelf > details')].filter((d) => d.getClientRects().length).slice(0, 2).map((d) => d.id));
  await page.evaluate((id) => document.querySelector(`#${id} > summary`).focus(), pair[0]);
  await page.keyboard.press('Tab');
  const tabbed = await page.evaluate((id) => document.activeElement === document.querySelector(`#${id} > summary`), pair[1]);
  ok(`8. Tab reaches the next tile's summary (#${pair[1]})`, tabbed);
  await page.keyboard.press('Enter');
  await waitShelf(page, pair[1], false);
  const focusOpen = await page.evaluate((id) => document.activeElement === document.querySelector(`#${id} > summary`), pair[1]);
  ok('8. after Enter moves the card out of the shelf, the focus is still on its summary', focusOpen);
  await page.keyboard.press('Enter');
  await waitShelf(page, pair[1], true);
  const focusBack = await page.evaluate((id) => document.activeElement === document.querySelector(`#${id} > summary`), pair[1]);
  ok('8. closed again by Enter, back in the shelf, the focus is still on its summary', focusBack);

  // 9. Every shelf card open: no shelf displayed, and only the .content grid's own row gap (12 px: `.content{gap:12px}` overrides
  // the 18 px of its first rule) before the first open tool.
  await page.evaluate((shelf) => { for (const id of shelf) { const el = document.getElementById(id); if (el) el.open = true; } }, SHELF);
  await page.waitForFunction(() => window.__test_cardLayout().shelves.every((s) => s.length === 0));
  const all = await page.evaluate((shelf) => {
    const shelves = [...document.querySelectorAll('.content > .tool-shelf')];
    const first = shelf.map((id) => document.getElementById(id)).find((el) => el && el.getClientRects().length);
    const before = document.getElementById('timelineTableCard').getBoundingClientRect();
    return { shown: shelves.filter((s) => s.getClientRects().length).length, gap: first.getBoundingClientRect().top - before.bottom, rowGap: parseFloat(getComputedStyle(document.querySelector('.content')).rowGap), first: first.id };
  }, SHELF);
  ok('9. with every tool open, no .tool-shelf is displayed', all.shown === 0, all);
  ok('9. the gap between the timeline table and the first open tool is the .content grid row gap (no empty row)', all.rowGap > 0 && Math.abs(all.gap - all.rowGap) < 0.5, all);
  await page.evaluate((shelf) => { for (const id of shelf) { const el = document.getElementById(id); if (el) el.open = false; } }, SHELF);
  await page.waitForFunction((n) => window.__test_cardLayout().shelves[0].length === n, ids.filter((id) => SHELF.includes(id)).length);

  ok(`no page errors (${file}, 1400x900)`, errors.length === 0, errors);
  await ctx.close();
}

async function phoneChecks(browser, file) {
  const { ctx, page, errors } = await open(browser, file, { width: 390, height: 844 });
  // Under the show-all preload a first visit at 390 px starts on the inputs view.
  await page.evaluate(() => window.__test_phoneScreen('dashboard'));
  const tiles = await page.evaluate(() => [...document.querySelectorAll('.tool-shelf > details')].filter((d) => d.getClientRects().length).map((d) => {
    const r = d.getBoundingClientRect();
    return { id: d.id, left: Math.round(r.left), top: Math.round(r.top) };
  }));
  const lefts = new Set(tiles.map((t) => t.left));
  const rows = {};
  for (const t of tiles) rows[t.top] = (rows[t.top] || 0) + 1;
  ok('10. 390x844: the tiles are two to a row', tiles.length >= 3 && lefts.size === 2 && Object.values(rows).every((n) => n <= 2) && tiles[0].top === tiles[1].top, tiles);
  const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  ok('10. 390x844: no horizontal overflow', !over);
  ok(`no page errors (${file}, 390x844)`, errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
      console.log(`\n== ${file} ==`);
      await desktopChecks(browser, file);
      await phoneChecks(browser, file);
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
