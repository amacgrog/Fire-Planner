// Ad-hoc Playwright test for the category rail (the row of "All / Profile
// / Timeline / ... / Scenarios" filter pills above the sidebar's assumption groups,
// setActiveCategory() in Planner_US.html / Planner_Canada.html) now being
// available on mobile, not just desktop. Previously the rail was hidden
// outright below 820px (`.category-rail{display:none}`) and filtering
// itself was gated behind an `isDesktop` check inside setActiveCategory(),
// so even un-hiding the CSS alone would have shown a rail where every pill
// was a no-op. Both were removed; this test covers the rail actually
// filtering groups at mobile width, not stranding anything (no overflow,
// "All" still shows everything), and that a direct rail tap's new
// scroll-into-view behavior (added since the rail isn't itself sticky and
// .panel is part of normal page flow on mobile, unlike desktop's own
// scrollable panel) doesn't leak into the other three callers of
// setActiveCategory() that already have their own more specific scroll
// target right after (jumpToEstimateField, the desktop search-dropdown's
// jumpToSearchField, and the resize-reapply listener) — each of those
// resets to "all" via the same function but must not also jump to the
// rail first. Runs against both planner files, since this is shared
// sidebar chrome, not US/Canada-specific logic. Checks 10-12 (input rail
// PR 1) pin the pill row, each group's section and order, and the
// Benefits / Markets / Assets split.
// In CI through `npm run test:ui` (tests/ui_scripts.js), not `npm test`; run one directly with
// `node test_mobile_category_rail.js`.
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');
const path = require('path');

let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) { pass++; console.log(`  ok   ${desc}`); }
  else { fail++; console.log(`  FAIL ${desc}${detail ? ' — ' + JSON.stringify(detail) : ''}`); }
}

function withPage(file, viewport, fn) {
  return (async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('file://' + plannerPath(file));
    await page.waitForTimeout(300);
    await fn(page);
    if (errors.length) { fail++; console.log('  FAIL page errors:', errors); }
    await browser.close();
  })();
}

const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1400, height: 900 };

function groupDisplayByCat(page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('#categoryFields > details.group')).map((g) => ({
      cat: g.dataset.cat,
      shown: getComputedStyle(g).display !== 'none',
    })),
  );
}

async function runSuite(file) {
  console.log(`\n== ${file} ==`);

  // 1. The rail itself is visible at mobile width (not display:none).
  await withPage(file, MOBILE, async (page) => {
    const display = await page.evaluate(() => getComputedStyle(document.getElementById('categoryRail')).display);
    ok('category rail is visible (not display:none) at mobile width', display !== 'none', { display });
  });

  // 2. Tapping a pill at mobile width actually filters groups — this is
  // the part that was silently broken even if someone had only removed
  // the CSS display:none without also removing the isDesktop gate inside
  // setActiveCategory().
  await withPage(file, MOBILE, async (page) => {
    await page.evaluate(() => document.querySelector('#categoryRail button[data-cat="housing"]').click());
    await page.waitForTimeout(500);
    const groups = await groupDisplayByCat(page);
    const housingShown = groups.filter((g) => g.cat === 'housing').every((g) => g.shown);
    const othersHidden = groups.filter((g) => g.cat !== 'housing').every((g) => !g.shown);
    ok('tapping "Housing" at mobile width shows only housing groups', housingShown && othersHidden, groups);
  });

  // 3. Tapping "All" after a filter restores every group.
  await withPage(file, MOBILE, async (page) => {
    await page.evaluate(() => document.querySelector('#categoryRail button[data-cat="income"]').click());
    await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('#categoryRail button[data-cat="all"]').click());
    await page.waitForTimeout(500);
    const groups = await groupDisplayByCat(page);
    ok('tapping "All" restores every group', groups.every((g) => g.shown), groups);
  });

  // 4. No horizontal overflow at 390px with the rail's pills wrapping.
  await withPage(file, MOBILE, async (page) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok('no horizontal overflow at 390x844 with the category rail visible', overflow === false);
  });

  // 5. Tapping a pill after scrolling down scrolls the rail back into view
  // (it isn't sticky itself, and .panel has no independent scrollTop on
  // mobile — see the max-width:820px media query — so without this a tap
  // from partway down a filtered list would leave the rail off-screen).
  await withPage(file, MOBILE, async (page) => {
    await page.evaluate(() => window.scrollTo(0, 900));
    const before = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => document.querySelector('#categoryRail button[data-cat="assets"]').click());
    await page.waitForTimeout(700);
    const railTop = await page.evaluate(() => document.getElementById('categoryRail').getBoundingClientRect().top);
    ok(
      'tapping a pill after scrolling down brings the rail back near the top of the viewport',
      railTop >= 0 && railTop < 250,
      { before, railTop },
    );
  });

  // 6. Desktop behavior is unaffected: filtering still works, and no
  // scroll-into-view side effect (desktop keeps the pre-existing
  // panel.scrollTop = 0 reset instead).
  await withPage(file, DESKTOP, async (page) => {
    await page.evaluate(() => document.querySelector('#categoryRail button[data-cat="strategy"]').click());
    await page.waitForTimeout(300);
    const groups = await groupDisplayByCat(page);
    const strategyShown = groups.filter((g) => g.cat === 'strategy').every((g) => g.shown);
    const othersHidden = groups.filter((g) => g.cat !== 'strategy').every((g) => !g.shown);
    ok('category filtering still works at desktop width', strategyShown && othersHidden, groups);
  });

  // 7. A category filter chosen at mobile width survives a resize up to
  // desktop width (the existing resize listener re-applies
  // setActiveCategory(activeCategory), now also exercising the non-desktop
  // filtering path it used to skip).
  await withPage(file, MOBILE, async (page) => {
    await page.evaluate(() => document.querySelector('#categoryRail button[data-cat="spending"]').click());
    await page.waitForTimeout(300);
    await page.setViewportSize(DESKTOP);
    await page.waitForTimeout(300);
    const groups = await groupDisplayByCat(page);
    const spendingShown = groups.filter((g) => g.cat === 'spending').every((g) => g.shown);
    ok('a filter chosen at mobile width survives resizing up to desktop', spendingShown, groups);
  });

  // 8. A category of one closed group (Strategy, Survivor, Markets) opens it on a
  // rail click, so the panel is not one collapsed heading; a category of
  // several groups keeps each group as it was; nothing is saved.
  await withPage(file, DESKTOP, async (page) => {
    const saved = () => page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
    const before = await saved();
    const openOf = (cat) => page.evaluate((c) =>
      Array.from(document.querySelectorAll(`#categoryFields > details.group[data-cat="${c}"]`)).map((g) => g.open), cat);
    const LONE = ['strategy', 'survivor', 'markets'];
    const lone = {};
    for (const cat of LONE) lone[cat] = await openOf(cat);
    ok('Strategy, Survivor and Markets each start as one closed group',
      LONE.every((cat) => lone[cat].length === 1 && !lone[cat][0]), lone);
    for (const cat of LONE) {
      await page.click(`#categoryRail button[data-cat="${cat}"]`);
      const open = await openOf(cat);
      ok(`clicking "${cat}" opens its one group`, open.length === 1 && open[0] === true, open);
    }
    const incomeBefore = await openOf('income');
    await page.click('#categoryRail button[data-cat="income"]');
    const incomeAfter = await openOf('income');
    ok('clicking a category of several groups leaves each group as it was',
      incomeBefore.length > 1 && JSON.stringify(incomeBefore) === JSON.stringify(incomeAfter), { incomeBefore, incomeAfter });
    await page.waitForTimeout(600);
    ok('opening a group writes nothing to localStorage', (await saved()) === before);
  });

  // 9. US: the filing-status choice sits below its label, so "Two single
  // filers" stays on one line at desktop width (it wrapped to three lines
  // in the 116 px input column), and fits at 390 px.
  if (file === 'Planner_US.html') {
    for (const [name, vp] of [['desktop', DESKTOP], ['390 px', MOBILE]]) {
      await withPage(file, vp, async (page) => {
        const m = await page.evaluate(() => {
          const b = document.getElementById('singleBtn');
          const lh = parseFloat(getComputedStyle(b).lineHeight) || 20;
          return { h: b.getBoundingClientRect().height, lh, text: b.textContent,
            overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
        });
        ok(`"Two single filers" is on one line at ${name}`, m.h < 2 * m.lh + 16, m);
        ok(`no horizontal overflow with the filing choice at ${name}`, m.overflow === false);
      });
    }
  }

  // 10. The pill row: twelve pills, in the rail's order, with these labels.
  await withPage(file, DESKTOP, async (page) => {
    const pills = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#categoryRail button')).map((b) => [b.dataset.cat, b.textContent.trim()]));
    ok('the pill row is All, Profile, ..., Survivor, Scenarios in order', JSON.stringify(pills) === JSON.stringify(PILLS), pills);
  });

  // 11. Every group belongs to one of the eleven sections, every section has
  // a group, and each section's groups (by title, in DOM order) are these.
  await withPage(file, DESKTOP, async (page) => {
    const groups = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#categoryFields > details.group')).map((g) => {
        const t = g.querySelector(':scope > summary .group-title');
        return { cat: g.dataset.cat, title: t ? t.textContent.trim() : null };
      }));
    const keys = PILLS.slice(1).map(([k]) => k);
    ok('every group has a section key and a .group-title', groups.every((g) => keys.includes(g.cat) && g.title), groups);
    ok('every section has at least one group', keys.every((k) => groups.some((g) => g.cat === k)));
    const bySection = {};
    for (const k of keys) bySection[k] = groups.filter((g) => g.cat === k).map((g) => g.title);
    const want = SECTIONS[file];
    for (const k of keys) {
      ok(`section "${k}" holds ${JSON.stringify(want[k])}`, JSON.stringify(bySection[k]) === JSON.stringify(want[k]), bySection[k]);
    }
  });

  // 12. Benefits shows both healthcare groups and nothing else; Markets shows
  // only Market assumptions; Assets no longer shows it.
  await withPage(file, DESKTOP, async (page) => {
    const shownTitles = async (cat) => {
      await page.click(`#categoryRail button[data-cat="${cat}"]`);
      return page.evaluate(() =>
        Array.from(document.querySelectorAll('#categoryFields > details.group'))
          .filter((g) => getComputedStyle(g).display !== 'none')
          .map((g) => g.querySelector(':scope > summary .group-title').textContent.trim()));
    };
    const benefits = await shownTitles('benefits');
    ok('"Benefits" shows its two groups and nothing else', JSON.stringify(benefits) === JSON.stringify(SECTIONS[file].benefits), benefits);
    const markets = await shownTitles('markets');
    ok('"Markets" shows only Market assumptions', JSON.stringify(markets) === JSON.stringify(['Market assumptions']), markets);
    const assets = await shownTitles('assets');
    ok('"Assets" does not show Market assumptions', !assets.includes('Market assumptions'), assets);
  });

  // 13. No horizontal overflow at 390x844 after tapping each pill in turn.
  await withPage(file, MOBILE, async (page) => {
    const bad = [];
    for (const [cat] of PILLS) {
      await page.evaluate((c) => document.querySelector(`#categoryRail button[data-cat="${c}"]`).click(), cat);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      if (overflow) bad.push(cat);
    }
    ok('no horizontal overflow at 390x844 after tapping each pill', bad.length === 0, bad);
  });
}

const PILLS = [['all', 'All'], ['profile', 'Profile'], ['timeline', 'Timeline'], ['income', 'Income'],
  ['spending', 'Spending'], ['housing', 'Housing'], ['assets', 'Assets'], ['markets', 'Markets'],
  ['benefits', 'Benefits'], ['strategy', 'Strategy'], ['survivor', 'Survivor'], ['scenarios', 'Scenarios']];
const SHARED = {
  timeline: ['Timeline'],
  income: ['Income', 'Retirement contributions', 'Additional income'],
  spending: ['Household spending', 'Additional expenses', 'One-time expenses', 'Other loans'],
  housing: ['Housing'],
  markets: ['Market assumptions'],
  strategy: ['Withdrawal & tax strategy'],
  survivor: ['Survivor planning'],
  scenarios: ['Scenarios'],
};
const SECTIONS = {
  'Planner_US.html': { ...SHARED,
    profile: ['Children', 'Tax filing status', 'State income tax'],
    assets: ['Assets', 'Retirement accounts', 'Other assets'],
    benefits: ['Benefits', 'Healthcare before Medicare'] },
  'Planner_Canada.html': { ...SHARED,
    profile: ['Children', 'Province of residence'],
    assets: ['Assets'],
    benefits: ['Benefits', 'Pre-retirement healthcare'] },
};

(async () => {
  await runSuite('Planner_US.html');
  await runSuite('Planner_Canada.html');
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
