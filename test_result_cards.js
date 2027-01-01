// UI check (CI: `npm run test:ui`) of the result cards (input rail PR 3a), both planners: the registry, the default places
// (the timeline table above the tools, one tool shelf), the tiles and their state lines (the claiming card's dynamic line in
// the US), a tile opened by a click or by a script leaving the shelf for a full-width place right after it and going back
// when closed, the focus kept on a tile's summary when it moves, every tool open (no shelf, no empty grid row), no tool shelf on the
// phone (its cards are on Explore), and the links that show a card (a goal answer's link, the disclaimer link, a phone section screen)
// landing on it below the sticky bars, and the two themes: links that can be read, the browser's own controls, a light print.
// Runs under the show-all-sections preload in CI; it acts on no sidebar field (the Strategy checkbox it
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
  'Planner_Canada.html': ['moreResultsCard', 'scenarioCompareCard', 'mainChartCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'cppClaimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'],
};
const SHELF = ['rothOptimizerCard', 'claimingCard', 'cppClaimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'];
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

// A card a link showed: open, a child of .content (out of the shelf), and, once the smooth scroll has settled (its top equal on
// two polls, after the page has moved at all: scrollY or the card's top changed from before the click), at or below the bottom of
// #planStatusBar and inside the window. `trigger` runs the click inside this call so the "before" position and the poll state
// are taken here and nothing carries over from an earlier call; `during` (optional) is a promise started right after the click.
async function expectLanded(page, id, what, trigger, during) {
  await page.evaluate((cid) => {
    window.__landedTop = undefined;
    window.__landedBefore = { y: window.scrollY, top: document.getElementById(cid).getBoundingClientRect().top };
  }, id);
  await trigger();
  const side = during ? during() : null;
  let settled = true;
  try {
    await page.waitForFunction((cid) => {
      const el = document.getElementById(cid),
        bar = document.getElementById('planStatusBar');
      const top = el.getBoundingClientRect().top;
      const moved = window.scrollY !== window.__landedBefore.y || top !== window.__landedBefore.top;
      const same = window.__landedTop === top;
      window.__landedTop = top;
      return moved && same && top >= bar.getBoundingClientRect().bottom - 0.5 && top < window.innerHeight;
    }, id, { timeout: 8000 });
  } catch {
    settled = false;
  }
  if (side) await side;
  const info = await page.evaluate((cid) => {
    const el = document.getElementById(cid);
    return { open: el.open, parent: el.parentElement.className, top: Math.round(el.getBoundingClientRect().top), bar: Math.round(document.getElementById('planStatusBar').getBoundingClientRect().bottom), h: window.innerHeight };
  }, id);
  ok(`${what}: #${id} is open and out of the shelf`, info.open && !info.parent.includes('tool-shelf'), info);
  ok(`${what}: #${id} lands below the status bar and inside the window`, settled, info);
}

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

  // 3. The tiles. Open the docked panel first: the "two rows" rule is about the page with the panel taking its width.
  await page.evaluate(() => window.__test_openSection('income'));
  ok('3. the panel is open for the tile measures', (await page.evaluate(() => window.__test_inputSection().open)) !== null);
  // A tile's height bound is computed from its own styles (text is wider on CI's Linux fonts than here): its padding and
  // borders, a title of at most two lines, the line's margin and its two clamped lines, and 2 px.
  const tiles = await page.evaluate(() => {
    const content = document.querySelector('.content').getBoundingClientRect();
    const px = (v) => parseFloat(v) || 0;
    const lineHeight = (cs) => (px(cs.lineHeight) > 0 ? px(cs.lineHeight) : 1.2 * px(cs.fontSize));
    return [...document.querySelectorAll('.tool-shelf > details')].filter((d) => d.getClientRects().length).map((d) => {
      const r = d.getBoundingClientRect(),
        cs = getComputedStyle(d),
        summary = d.querySelector(':scope > summary'),
        scs = getComputedStyle(summary),
        line = summary.querySelector(':scope > .shelf-line'),
        lcs = getComputedStyle(line);
      const range = document.createRange();
      // The title's lines: the distinct tops of its text's line boxes (a range's rects use the font's box, a little taller than
      // the line-height, so a height compare would be off by the difference).
      const lineTops = new Set();
      for (const node of summary.childNodes) {
        if (node.nodeType === 1 && node.classList.contains('shelf-line')) continue;
        range.selectNodeContents(node);
        for (const q of range.getClientRects()) if (q.height > 0) lineTops.add(Math.round(q.top));
      }
      const sl = lineHeight(scs);
      const bound = px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth) + px(scs.paddingTop) + px(scs.paddingBottom) + 2 * sl + px(lcs.marginTop) + 2 * lineHeight(lcs) + 2;
      return { id: d.id, h: r.height, bound, titleLines: lineTops.size, w: r.width, half: content.width / 2, top: Math.round(r.top), line: line.textContent, lineShown: line.checkVisibility() };
    });
  });
  ok(`3. ${tiles.length} tiles displayed`, tiles.length >= 4, tiles);
  const badTiles = tiles.filter((t) => !(t.h <= t.bound && t.w < t.half && t.lineShown && t.line && t.line.trim()));
  ok('3. each tile is no taller than its two-line title plus two-line state line, narrower than half of .content, with its line displayed and not empty', badTiles.length === 0, badTiles);
  console.log(`       tile heights ${tiles.map((t) => `${t.id} ${Math.round(t.h)}/${Math.round(t.bound)}`).join(', ')}`);
  const longTitles = tiles.filter((t) => t.titleLines > 2);
  ok('3. each tile\'s title wraps to at most two lines', longTitles.length === 0, longTitles);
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
        document.getElementById('realBtn').click(); // __test_editState alone does not render: a click forces a full render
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
      document.getElementById('realBtn').click(); // as above: a click forces a full render
    });
    await page.evaluate(() => window.__test_flushRender());
    const after = (await lines()).find((x) => x.id === 'claimingCard');
    ok('6. US: with the status line gone, the claiming tile falls back to its data-shelf-line', !after.dynamic && after.line === after.want && after.line.length > 0, after);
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

  // 11. A tile that opens or closes out of view is scrolled into view. Market scenario (long) open and scrolled to its top: the
  // Cash flow diagram opens below its body, and must be scrolled to; closing it puts its tile back above Market's body.
  await page.evaluate(() => { document.getElementById('marketScenarioCard').open = true; });
  await waitShelf(page, 'marketScenarioCard', false);
  await page.evaluate(() => document.getElementById('marketScenarioCard').scrollIntoView({ block: 'start', behavior: 'instant' }));
  await expectLanded(page, 'sankeyCard', '11. a tile opened below a long open card', () => page.evaluate(() => document.querySelector('#sankeyCard > summary').click()));
  await page.evaluate(() => document.querySelector('#sankeyCard > summary').click());
  let tileSeen = true;
  try {
    await page.waitForFunction(() => {
      const el = document.getElementById('sankeyCard');
      if (!el.parentElement.classList.contains('tool-shelf')) return false;
      const r = el.getBoundingClientRect();
      return r.bottom > document.getElementById('planStatusBar').getBoundingClientRect().bottom && r.top < window.innerHeight;
    }, null, { timeout: 8000 });
  } catch {
    tileSeen = false;
  }
  ok('11. a tile closed above a long open card is scrolled into the window', tileSeen, await page.evaluate(() => ({ top: document.getElementById('sankeyCard').getBoundingClientRect().top, h: window.innerHeight })));
  await page.evaluate(() => { document.getElementById('marketScenarioCard').open = false; });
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

  // 7. Links land: a goal answer's card link and the disclaimer link, with the card closed on the shelf. Landed: open, out of
  // the shelf, and once the smooth scroll settles (its rect stops moving) its top is at or below the status bar and in the window.
  await page.evaluate(() => window.__test_editState((s) => { s.spending = s.spending + 1000; })); // an edit without a render; the convert chip's click below is what ends example mode
  await page.evaluate(() => window.__test_flushRender());
  await page.evaluate(() => document.querySelector('[data-goal="convert"]').click());
  if (!(await page.evaluate((id) => document.getElementById(id).checked, LADDER[file]))) await page.evaluate((id) => document.getElementById(id).click(), LADDER[file]);
  await page.evaluate(() => { window.__test_flushRender(); window.__test_flushVerdictHist(); window.__test_flushGuidance(); });
  const linkSel = '#goalAnswers [data-answer-link="card:rothOptimizerCard"]';
  ok('7. the convert goal answer has a link to the bracket search card', (await page.locator(linkSel).count()) === 1);
  ok('7. the bracket search is closed on the shelf before the link', await page.evaluate(() => { const el = document.getElementById('rothOptimizerCard'); return !el.open && el.parentElement.classList.contains('tool-shelf'); }));
  await expectLanded(page, 'rothOptimizerCard', '7. goal answer link', () => page.evaluate((sel) => document.querySelector(sel).click(), linkSel));
  await page.evaluate(() => { document.getElementById('rothOptimizerCard').open = false; });
  await waitShelf(page, 'rothOptimizerCard', true);
  let flashed = false;
  await expectLanded(page, 'methodologyCard', '7. disclaimer link', () => page.evaluate(() => document.getElementById('disclaimerLinkBtn').click()), async () => {
    // The flash lasts 2600 ms: look for it now, not after the landing wait.
    flashed = await page.waitForFunction(() => document.getElementById('limitationsCallout').classList.contains('flash-highlight'), null, { timeout: 2000 }).then(() => true, () => false);
  });
  ok('7. the disclaimer link flashes the limitations callout', flashed);
  await page.evaluate(() => { document.getElementById('methodologyCard').open = false; });
  await waitShelf(page, 'methodologyCard', true);

  ok(`no page errors (${file}, 1400x900)`, errors.length === 0, errors);
  await ctx.close();
}

async function phoneChecks(browser, file) {
  const { ctx, page, errors } = await open(browser, file, { width: 390, height: 844 });
  // Under the show-all preload a first visit at 390 px starts on the inputs view.
  await page.evaluate(() => window.__test_phoneScreen('dashboard'));
  // The tool shelf is not displayed on the phone (Explore lists its cards; test_phone_first_screen.js check 11).
  const shelf = await page.evaluate(() => ({
    shelves: [...document.querySelectorAll('.content > .tool-shelf')].filter((s) => s.getClientRects().length).length,
    closed: [...document.querySelectorAll('.tool-shelf > details:not([open])')].length,
    closedShown: [...document.querySelectorAll('.tool-shelf > details:not([open])')].filter((d) => d.getClientRects().length).map((d) => d.id),
  }));
  ok('10. 390x844: no tool shelf (its cards are on Explore)', shelf.shelves === 0 && shelf.closed > 0 && shelf.closedShown.length === 0, shelf);
  const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  ok('10. 390x844: no horizontal overflow', !over);
  // 7 (phone). From a section screen, a link to a card shows the dashboard with the card in view below the status bar.
  await page.evaluate(() => window.__test_openSection('income'));
  let revealed = false;
  await page.evaluate(() => { window.__test_flushRender(); window.__test_flushVerdictHist(); });
  await expectLanded(page, 'sankeyCard', '7. phone, from a section screen', async () => { revealed = await page.evaluate(() => window.__test_revealCard('sankeyCard')); });
  ok('7. phone: the revealed card exists', revealed);
  ok('7. phone: the dashboard is showing', await page.evaluate(() => document.getElementById('sankeyCard').getClientRects().length > 0));
  ok(`no page errors (${file}, 390x844)`, errors.length === 0, errors);
  await ctx.close();
}

// 12. Light and dark: every visible text link (a real link, or a button that looks like one) on the opening page and in the open
// Methodology card has at least 4.5:1 contrast with what is behind it, the browser's own controls follow the theme, and a page
// printed from dark mode is light.
async function themeChecks(browser, file) {
  const { ctx, page, errors } = await open(browser, file, { width: 1400, height: 900 });
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  const links = (root) => page.evaluate((sel) => {
    const parts = (c) => c.match(/[\d.]+/g).map(Number);
    const lum = (c) => { const [r, g, b] = parts(c).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const behind = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const c = getComputedStyle(e).backgroundColor, p = parts(c);
        if (p.length < 4 || p[3] === 1) return c;
      }
      return 'rgb(255, 255, 255)';
    };
    return [...document.querySelectorAll(sel)].flatMap((r) => [...r.querySelectorAll('a[href], .link-btn')])
      .filter((el) => el.textContent.trim() && el.checkVisibility())
      .map((el) => {
        const color = getComputedStyle(el).color, bg = behind(el), [hi, lo] = [lum(color), lum(bg)].sort((a, b) => b - a);
        return { text: el.textContent.trim().slice(0, 40), color, bg, ratio: Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100 };
      });
  }, root);
  const cardLinks = file === 'Planner_US.html' ? 4 : 3; // the trust link, the report link and the checks link in both, the formulas link in the US: a new link changes this count
  // --blue as a computed color, to compare a link's with.
  const blue = () => page.evaluate(() => {
    const el = document.body.appendChild(document.createElement('i'));
    el.style.color = 'var(--blue)';
    const color = getComputedStyle(el).color;
    el.remove();
    return color;
  });
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => { if ((document.documentElement.dataset.theme || 'light') !== t) document.getElementById('themeToggleBtn').click(); }, theme);
    ok(`12. ${theme}: the browser's own controls are ${theme}`, (await scheme()) === theme, await scheme());
    await page.evaluate(() => { document.getElementById('methodologyCard').open = false; });
    const opening = await links('body');
    ok(`12. ${theme}: the opening page's links, 4.5:1 or more (${opening.length})`, opening.length > 0 && opening.every((l) => l.ratio >= 4.5), opening.filter((l) => l.ratio < 4.5));
    await page.evaluate(() => { document.getElementById('methodologyCard').open = true; });
    const card = await links('#methodologyCard');
    ok(`12. ${theme}: the open Methodology card's links, 4.5:1 or more (${card.length})`, card.length === cardLinks && card.every((l) => l.ratio >= 4.5), card);
    const link = await blue();
    ok(`12. ${theme}: the Methodology card's links are in the link color`, card.every((l) => l.color === link), { link, card });
  }
  await page.evaluate(() => { window.print = () => {}; document.getElementById('printReportBtn').click(); });
  await page.emulateMedia({ media: 'print' });
  ok('12. printed from dark mode: the page is light', (await scheme()) === 'light', await scheme());
  const heads = await page.evaluate(() => [...new Set([...document.querySelectorAll('#printReport th')].map((el) => getComputedStyle(el).color + ' ' + getComputedStyle(el).position))]);
  ok('12. printed from dark mode: the tables\' headings are black and stay above their rows', JSON.stringify(heads) === '["rgb(0, 0, 0) static"]', heads);
  ok(`no page errors (${file}, themes)`, errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
      console.log(`\n== ${file} ==`);
      await desktopChecks(browser, file);
      await phoneChecks(browser, file);
      await themeChecks(browser, file);
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
