// UI check of the phone's inputs (input rail PR 2), both planners at 390x844: a first visit lands on the dashboard, the fixed
// "Edit inputs" button opens the grid of the eleven sections, a tile shows one section, the back path (buttons and the
// system back gesture through history.pushState), the sticky stack by wheel, a jump to a field, the bottom edge (the button,
// the toasts, the review pill, the keyboard), the scroll compensation, crossing 820 px and overflow on every screen, a
// section with nothing to show (Survivor for a single person) and a search query left typed on a section screen. Not
// preloaded with the show-all-sections global (tests/ui_scripts.js SHOW_ALL_OFF): it tests the real start and filter.
// In CI through `npm run test:ui`; run alone with `node test_phone_inputs.js` after `npm run build`.
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');

let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) { pass++; console.log(`  ok   ${desc}`); }
  else { fail++; console.log(`  FAIL ${desc}${detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); }
}

const PHONE = { width: 390, height: 844 };
const KEYS = ['profile', 'timeline', 'income', 'spending', 'housing', 'assets', 'markets', 'benefits', 'strategy', 'survivor', 'scenarios'];
// The grid's tiles: the eleven input sections (KEYS), then the Layout item (input rail PR 3b).
const RAIL_KEYS = [...KEYS, 'layout'];

async function openPage(browser, file) {
  const context = await browser.newContext({ viewport: PHONE });
  const page = await context.newPage();
  page._errors = [];
  page.on('pageerror', (e) => page._errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  await page.evaluate(() => window.__test_flushRender());
  return { context, page };
}
const screen = (page) => page.evaluate(() => ({
  phone: window.__test_inputSection().phone,
  view: document.getElementById('workspace').dataset.mobileView,
  attr: document.getElementById('appBody').dataset.phoneScreen,
  open: window.__test_inputSection().open,
}));
const shown = (page, sel) => page.evaluate((q) => { const el = document.querySelector(q); return !!el && el.checkVisibility(); }, sel);
const box = (page, sel) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; }, sel);
// The status bar, the section header and the search bar, read in one evaluate once the bar is at rest. Its "Updated just now"
// line animates max-height for 0.3 s when the text changes (the historical backtest lands after the settle) and when it goes
// 3 s later, and --mobile-sticky-h follows through the bar's ResizeObserver, which runs after layout and before paint: a read
// mid-transition, or after a height change before the next frame's observers, can see the bar a few px off the header,
// though no painted frame does. So this waits (3 s at most) for no running transition in the bar and the variable equal to
// the bar's offsetHeight, read just after a frame; a variable that stays stale still fails the check after the wait.
const stackBoxes = (page) => page.evaluate(() => new Promise((resolve) => {
  const t0 = performance.now(), root = document.documentElement.style, bar = document.getElementById('planStatusBar');
  const box = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
  const read = () => {
    const rest = bar.getAnimations({ subtree: true }).length === 0 && root.getPropertyValue('--mobile-sticky-h') === bar.offsetHeight + 'px';
    if (rest || performance.now() - t0 > 3000) resolve({ bar: box('#planStatusBar'), head: box('.panel-title'), search: box('.field-search-wrap') });
    else requestAnimationFrame(() => setTimeout(read, 0));
  };
  requestAnimationFrame(() => setTimeout(read, 0));
}));
const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
// Waits until the page has stopped scrolling and laying out (scrollY and the page's height unchanged over 8 frames; 3 s at most).
const settle = (page) => page.evaluate(() => new Promise((resolve) => {
  const t0 = performance.now();
  let last = '', same = 0;
  const tick = () => {
    const now = window.scrollY + '|' + document.documentElement.scrollHeight + '|' + window.innerWidth;
    same = now === last ? same + 1 : 0;
    last = now;
    if (same < 8 && performance.now() - t0 < 3000) requestAnimationFrame(tick);
    else resolve();
  };
  requestAnimationFrame(tick);
}));
// Waits for a condition (3 s at most); true when it came.
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 3000 }).then(() => true, () => false);
const overlaps = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
// Ends example mode with one real edit (a field's input and change), then goes back to the dashboard.
async function endExample(page) {
  await page.evaluate(() => {
    window.__test_revealField('spending');
    const el = document.getElementById('spending');
    el.value = String(window.__test_getState().spending + 1000);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    window.__test_flushRender();
    window.__test_flushGuidance();
  });
  await page.click('#planStatusBar');
}

// 13. The example card's actions ("Enter your numbers" or "import a saved scenario") stay inside the card at 320, 375 and
// 390 px, on the dashboard and on a section screen (the card is in <main>, outside .content), and are 38 px or taller;
// above 820 px they stay on one line. Containment, not page overflow: html, body and the phone's .panel are
// overflow-x:clip, so scrollWidth never sees it.
const cardActions = (page) => page.evaluate(() => {
  const card = document.getElementById('firstRunBanner'), cs = getComputedStyle(card), r = card.getBoundingClientRect();
  const left = r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft), right = r.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
  const btn = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { left: b.left, right: b.right, h: b.height, cy: b.top + b.height / 2 }; };
  return { shown: card.checkVisibility(), left, right, a: btn('firstRunGetStartedBtn'), b: btn('firstRunImportBtn') };
});
async function exampleCardChecks(browser, file) {
  for (const width of [320, 375, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    const page = await context.newPage();
    await page.goto('file://' + plannerPath(file));
    await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
    await page.evaluate(() => window.__test_flushRender());
    for (const where of ['dashboard', 'section']) {
      if (where === 'section') {
        await page.click('#editInputsBtn');
        await page.click('#categoryRail button[data-cat="income"]');
      }
      const c = await cardActions(page);
      const inside = (x) => x.left >= c.left - 0.5 && x.right <= c.right + 0.5;
      ok(`13. the example card's actions stay inside the card at ${width} px (${where})`, c.shown && inside(c.a) && inside(c.b), c);
      ok(`13. ... are 38 px or taller (${width} px, ${where})`, c.a.h >= 38 && c.b.h >= 38, c);
    }
    await context.close();
  }
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  const c = await cardActions(page);
  ok('13. above 820 px the actions stay on one line', c.shown && Math.abs(c.a.cy - c.b.cy) < Math.min(c.a.h, c.b.h) / 2, c);
  await context.close();
}

// 14. A clear way out: the section header's "‹ All sections" and the grid's "‹ Results", 38 px or taller, inside the
// header at 320 and 390 px, and every section's name fits beside the back button (scrollWidth, since the title block's
// min-width:0 lets its box shrink while the text spills). There is no Results button in the header.
async function headerChecks(browser, file) {
  for (const width of [320, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    const page = await context.newPage();
    await page.goto('file://' + plannerPath(file));
    await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
    await page.click('#editInputsBtn');
    const grid = await page.evaluate(() => { const b = document.getElementById('gridBackBtn'); return { text: b.textContent.replace(/\s+/g, ' ').trim(), h: b.getBoundingClientRect().height }; });
    ok(`14. the grid's back button reads "‹ Results", 38 px or taller (${width} px)`, grid.text === '‹ Results' && grid.h >= 38, grid);
    const keys = await page.evaluate(() => [...document.querySelectorAll('#categoryRail button[data-cat]')].filter((b) => b.checkVisibility()).map((b) => b.dataset.cat));
    const bad = [];
    let first = null;
    for (const key of keys) {
      await page.evaluate(() => window.__test_phoneScreen('grid'));
      await page.click(`#categoryRail button[data-cat="${key}"]`);
      const h = await page.evaluate(() => {
        const head = document.querySelector('.panel-title'), cs = getComputedStyle(head), r = head.getBoundingClientRect();
        const left = r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft), right = r.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
        const back = document.getElementById('panelBackBtn'), b = back.getBoundingClientRect(), h2 = document.getElementById('panelSectionTitle'), t = h2.parentElement.getBoundingClientRect();
        return { shown: back.checkVisibility(), text: back.textContent.replace(/\s+/g, ' ').trim(), h: b.height,
          inside: b.left >= left - 0.5 && b.right <= right + 0.5 && t.left >= left - 0.5 && t.right <= right + 0.5,
          fits: h2.scrollWidth <= h2.clientWidth, name: h2.textContent };
      });
      if (!first) first = h;
      if (!(h.shown && h.inside && h.fits)) bad.push({ key, ...h });
    }
    ok(`14. the section header's back button reads "‹ All sections", 38 px or taller (${width} px)`, first.shown && first.text === '‹ All sections' && first.h >= 38, first);
    ok(`14. on every section screen the back button and the name sit inside the header and the name fits (${width} px)`, bad.length === 0, bad);
    ok(`14. there is no Results button in the header (${width} px)`, (await page.locator('#panelResultsBtn').count()) === 0);
    await context.close();
  }
}

async function suite(browser, file) {
  console.log(`\n== ${file} ==`);
  const { context, page } = await openPage(browser, file);

  // 1. A first visit lands on the dashboard.
  let s = await screen(page);
  const btn = await box(page, '#editInputsBtn');
  ok('1. a first visit lands on the dashboard', s.phone === 'dashboard' && s.view === 'dashboard' && s.attr === 'dashboard', s);
  ok('1. the example card and the tiles show', (await shown(page, '#firstRunBanner')) && (await shown(page, '.metrics-primary')));
  ok('1. "Edit inputs" shows at the bottom edge', (await shown(page, '#editInputsBtn')) && btn.bottom > 844 - 40 && btn.bottom <= 844, btn);
  ok('1. there is no "Change assumptions" button', (await page.locator('#changeAssumptionsBtn, .change-assumptions-btn').count()) === 0);
  ok('1. no rail on screen', !(await shown(page, '#categoryRail button[data-cat="profile"]')));
  ok('10. no horizontal overflow on the dashboard', !(await overflow(page)));

  // 2. The grid.
  await page.click('#editInputsBtn');
  const grid = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll('#categoryRail button[data-cat]')].map((b) => {
      const r = b.getBoundingClientRect();
      return { key: b.dataset.cat, left: Math.round(r.left), top: Math.round(r.top), name: b.querySelector('.rail-name').checkVisibility() };
    });
    return { tiles, main: getComputedStyle(document.querySelector('main')).display, focus: document.activeElement.id };
  });
  const lefts = [...new Set(grid.tiles.map((t) => t.left))], tops = [...new Set(grid.tiles.map((t) => t.top))];
  const rows = tops.map((t) => grid.tiles.filter((x) => x.top === t).length);
  ok('2. "Edit inputs" shows twelve tiles in four columns (rows of 4, 4 and 4), the eleven sections then Layout', grid.tiles.length === 12 && lefts.length === 4 && JSON.stringify(rows) === '[4,4,4]' && JSON.stringify(grid.tiles.map((t) => t.key)) === JSON.stringify(RAIL_KEYS), { lefts, rows });
  ok('2. every tile\'s name is visible, <main> is not displayed, the header is focused', grid.tiles.every((t) => t.name) && grid.main === 'none' && grid.focus === 'gridTitle', grid);
  ok('10. no horizontal overflow on the grid', !(await overflow(page)));
  ok('2. "Edit inputs" is not shown on the grid', !(await shown(page, '#editInputsBtn')));

  // 3. A tile shows its section.
  await page.click('#categoryRail button[data-cat="spending"]');
  s = await screen(page);
  const sec = await page.evaluate(() => ({
    cats: [...new Set([...document.querySelectorAll('#categoryFields > details.group')].filter((g) => g.checkVisibility()).map((g) => g.dataset.cat))],
    title: document.getElementById('panelSectionTitle').textContent,
  }));
  ok('3. a tile shows only its section', s.phone === 'section' && s.view === 'inputs' && JSON.stringify(sec.cats) === '["spending"]' && sec.title === 'Spending', { s, sec });
  const headKids = await page.evaluate(() => [...document.querySelector('.panel-title').children].filter((c) => c.checkVisibility()).map((c) => c.id || c.tagName));
  ok('3. the header holds "‹ All sections" and the name only, the search box under it',
    JSON.stringify(headKids) === '["panelBackBtn","DIV"]' && (await shown(page, '#panelSectionTitle')) && (await shown(page, '#fieldSearch')), headKids);
  ok('3. "Edit inputs" is not displayed and the status bar is', !(await shown(page, '#editInputsBtn')) && (await shown(page, '#planStatusBar')));

  // 5. Sticky, by wheel, on a long section (Spending): the status bar, the header, the search bar.
  await page.evaluate(() => document.querySelectorAll('#categoryFields > details.group[data-cat="spending"]').forEach((g) => (g.open = true)));
  await page.mouse.move(200, 600);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 150);
  await settle(page);
  for (let step = 0; step < 3; step++) {
    const { bar, head, search } = await stackBoxes(page);
    ok(`5. wheel step ${step}: status bar at 0, header under it, search bar under the header`, near(bar.top, 0) && near(head.top, bar.bottom) && near(search.top, head.bottom), { bar, head, search });
    await page.mouse.wheel(0, 200);
    await settle(page);
  }

  // 2 (end). Back to the grid: no tile is marked.
  await page.click('#panelBackBtn');
  const marks = await page.evaluate(() => {
    const look = (k) => { const b = document.querySelector(`#categoryRail button[data-cat="${k}"]`); return [getComputedStyle(b).color, getComputedStyle(b).backgroundColor, getComputedStyle(b.querySelector('.rail-icon')).backgroundColor].join('|'); };
    return { spending: look('spending'), income: look('income') };
  });
  ok('2. back on the grid, the Spending tile looks like the others', marks.spending === marks.income, marks);
  ok('2. ... and no tile is aria-expanded (the grid shows nothing expanded)', await page.evaluate(() => window.__test_inputSection().open === 'spending' && [...document.querySelectorAll('#categoryRail button[data-cat]')].every((b) => b.getAttribute('aria-expanded') === 'false')));
  s = await screen(page);
  ok('4. the back arrow goes from a section to the grid', s.phone === 'grid', s);
  ok('4. ... and focuses the tile of the open section', await page.evaluate(() => document.activeElement.dataset.cat === 'spending'));
  await page.click('#gridBackBtn');
  s = await screen(page);
  ok('4. the grid\'s back arrow goes to the dashboard', s.phone === 'dashboard' && (await page.evaluate(() => document.activeElement.id === 'editInputsBtn')), s);
  ok('4. ... and the history is back on the dashboard entry', await page.evaluate(() => history.state && history.state.fp === 'dashboard' && history.state.depth === 0));

  // 4. The system back gesture.
  await page.click('#editInputsBtn');
  await page.click('#categoryRail button[data-cat="housing"]');
  await page.goBack();
  await page.waitForFunction(() => window.__test_inputSection().phone === 'grid', null, { timeout: 3000 }).catch(() => {});
  ok('4. back from a section: the grid', (await screen(page)).phone === 'grid');
  await page.goBack();
  await page.waitForFunction(() => window.__test_inputSection().phone === 'dashboard', null, { timeout: 3000 }).catch(() => {});
  ok('4. back from the grid: the dashboard', (await screen(page)).phone === 'dashboard');
  await page.click('#editInputsBtn');
  await page.click('#categoryRail button[data-cat="housing"]');
  await page.click('#planStatusBar');
  ok('4. Results goes from a section to the dashboard', (await screen(page)).phone === 'dashboard');
  await page.waitForFunction(() => history.state && history.state.fp === 'dashboard', null, { timeout: 3000 }).catch(() => {});
  ok('4. ... and the history is on the dashboard entry, so one more back does not return to the section', await page.evaluate(() => history.state && history.state.fp === 'dashboard' && history.state.depth === 0));
  // The wizard open: back changes no screen.
  await page.click('#editInputsBtn');
  await page.evaluate(() => document.getElementById('wizardBtn').click());
  await page.waitForFunction(() => document.getElementById('wizardModal').getClientRects().length > 0);
  await page.goBack();
  // The history did step back (to the dashboard's entry); the screen did not follow.
  const stepped = await until(page, () => history.state && history.state.fp === 'dashboard');
  ok('4. with the wizard open, back changes no screen', stepped && (await screen(page)).phone === 'grid', { stepped });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('wizardModal').getClientRects().length === 0);
  await page.click('#gridBackBtn');
  ok('4. (the grid\'s back arrow after that still lands on the dashboard)', (await screen(page)).phone === 'dashboard');

  // 7. The bottom edge: the toasts above the button.
  const btnBox = await box(page, '#editInputsBtn');
  page.once('dialog', (d) => d.accept());
  await page.click('#resetBtn');
  await page.waitForFunction(() => !document.getElementById('undoToast').hidden);
  ok('7. the undo toast does not overlap "Edit inputs"', !overlaps(await box(page, '#undoToast'), btnBox), { toast: await box(page, '#undoToast'), btnBox });
  await page.evaluate(() => { document.getElementById('undoToast').hidden = true; document.getElementById('unusualToast').hidden = false; });
  ok('7. the unusual toast does not overlap "Edit inputs"', !overlaps(await box(page, '#unusualToast'), btnBox), { toast: await box(page, '#unusualToast'), btnBox });
  await page.evaluate(() => { document.getElementById('unusualToast').hidden = true; });
  // The keyboard (a dashboard field typed in) hides it.
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => window.innerHeight - 300 });
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  ok('7. with the on-screen keyboard up, "Edit inputs" is hidden', !(await shown(page, '#editInputsBtn')));
  await page.evaluate(() => {
    delete window.visualViewport.height;
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  ok('7. ... and shows again when it goes down', await shown(page, '#editInputsBtn'));

  // The review walk: the button is hidden while the pill shows; three Next steps add one history entry.
  await endExample(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('#reviewEstimatesBtn');
  ok('7. the review pill shows and "Edit inputs" is hidden', (await shown(page, '#reviewNav')) && !(await shown(page, '#editInputsBtn')) && (await screen(page)).phone === 'section');
  const walked = [(await screen(page)).open];
  // At least three Next steps, and on until the walk has left its first section (the first estimates share one).
  for (let i = 0; i < 40 && (i < 3 || new Set(walked).size < 2); i++) {
    await page.click('#reviewNavNext');
    walked.push((await screen(page)).open);
  }
  await page.goBack();
  await page.waitForFunction(() => window.__test_inputSection().phone === 'dashboard', null, { timeout: 3000 }).catch(() => {});
  ok('4. the walk of three or more Next steps crossed sections', new Set(walked).size > 1 && walked.every((k) => KEYS.includes(k)), walked);
  ok('4. ... and after it one back lands on the dashboard', (await screen(page)).phone === 'dashboard', walked);
  await page.click('#reviewNavClose');
  ok('7. the walk closed: "Edit inputs" is back', await shown(page, '#editInputsBtn'));

  // 6. A jump from the dashboard, then the status bar back.
  await page.evaluate(() => window.__test_revealField('returnRate'));
  await page.waitForFunction(() => {
    const el = document.getElementById('returnRate'), r = el.closest('.field, .range-field').getBoundingClientRect();
    return document.activeElement === el && r.top >= 0 && r.top < window.innerHeight;
  }, null, { timeout: 4000 }).then(() => true, () => false).then((v) => ok('6. a jump shows the field\'s section screen, the field in view and focused', v));
  s = await screen(page);
  ok('6. ... on the Markets section screen', s.phone === 'section' && s.open === 'markets', s);
  await page.click('#planStatusBar');
  const tiles = await page.waitForFunction(() => { const r = document.querySelector('.metrics-primary').getBoundingClientRect(); return window.__test_inputSection().phone === 'dashboard' && r.top >= 0 && r.top < window.innerHeight; }, null, { timeout: 4000 }).then(() => true, () => false);
  ok('4/6. a tap on the status bar from a section lands on the dashboard with the tiles in view', tiles);
  // A goal answer's card link, fired from a section screen, lands its card in view.
  await page.evaluate(() => { const c = document.querySelector('[data-goal="legacy"]'); if (c && c.getAttribute('aria-pressed') !== 'true') c.click(); window.__test_flushRender(); window.__test_flushGuidance(); });
  await page.evaluate(() => window.__test_revealField('returnRate'));
  const hasLink = await page.evaluate(() => !!document.querySelector('[data-goal-answer="legacy"] .goal-answer-link'));
  if (hasLink) {
    // Where the card is once the page has stopped scrolling (its top unchanged over 12 frames; 4 s at most): on the
    // dashboard, under the sticky status bar by the card's scroll margin (the bar's height plus 40 px).
    const landed = () => page.evaluate(() => new Promise((resolve) => {
      const card = document.getElementById('mainChartCard'), t0 = performance.now();
      let last = NaN, same = 0;
      const tick = () => {
        const top = card.getBoundingClientRect().top;
        same = top === last ? same + 1 : 0;
        last = top;
        if (same < 12 && performance.now() - t0 < 4000) return requestAnimationFrame(tick);
        const bar = document.getElementById('planStatusBar').getBoundingClientRect();
        resolve({ phone: window.__test_inputSection().phone, top, bar: bar.bottom, settled: same >= 12 });
      };
      requestAnimationFrame(tick);
    }));
    const inPlace = (l) => l.settled && l.phone === 'dashboard' && l.top >= l.bar && l.top <= l.bar + 60;
    await page.evaluate(() => document.querySelector('[data-goal-answer="legacy"] .goal-answer-link').click());
    let l = await landed();
    ok('4. a goal answer\'s card link from a section screen lands its card under the status bar', inPlace(l), l);
    // The same in the tick of a jump: the jump's own scroll (a frame later, to a field no longer displayed) does not
    // cancel the scroll to the card.
    await page.evaluate(() => { window.scrollTo(0, 0); window.__test_revealField('returnRate'); document.querySelector('[data-goal-answer="legacy"] .goal-answer-link').click(); });
    l = await landed();
    ok('4. ... and in the same tick as a jump to a field', inPlace(l), l);
  } else ok('4. the legacy goal answer has a card link', false);

  // 4. A reload on a section screen, then "Edit inputs" and the grid's back arrow: the dashboard, and it stays.
  await page.click('#editInputsBtn');
  await page.click('#categoryRail button[data-cat="income"]');
  await page.reload();
  await page.waitForFunction(() => typeof window.__test_inputSection === 'function');
  ok('4. a reload lands on the dashboard', (await screen(page)).phone === 'dashboard');
  // A marker on window: a second reload (history.go(0)) would lose it.
  await page.evaluate(() => { window.__sameLoad = 1; });
  await page.click('#editInputsBtn');
  await page.click('#gridBackBtn');
  // The button's own history step (back to this load's dashboard entry) has run, and the page is still this one.
  const onEntry = await until(page, () => history.state && history.state.fp === 'dashboard' && history.state.depth === 0 && typeof window.__test_inputSection === 'function');
  const stay = await page.evaluate(() => ({ marker: window.__sameLoad === 1, phone: window.__test_inputSection().phone }));
  ok('4. ... "Edit inputs" then back: the dashboard, and it stays (no reload)', onEntry && stay.marker && stay.phone === 'dashboard', { onEntry, ...stay });
  // The wizard's Done on the dashboard does not reload the page.
  await page.evaluate(() => { window.__noReload = 1; document.getElementById('wizardBtn').click(); });
  await page.waitForFunction(() => document.getElementById('wizardModal').getClientRects().length > 0);
  await page.evaluate(() => document.getElementById('wizardCloseBtn').click());
  await until(page, () => window.__noReload !== 1 || document.getElementById('wizardModal').getClientRects().length === 0);
  await settle(page);
  ok('4. the wizard\'s Done on the dashboard does not reload the page', await page.evaluate(() => window.__noReload === 1 && window.__test_inputSection().phone === 'dashboard'));

  // 8. The scroll compensation on a section screen (the page scrolls, not the panel); the last card clears the button.
  await page.click('#editInputsBtn');
  await page.click('#categoryRail button[data-cat="profile"]');
  await page.evaluate(() => window.scrollTo(0, 120));
  await settle(page);
  const t0 = (await box(page, '#singlePerson')).top;
  await page.click('#singlePerson');
  await settle(page);
  ok('8. ticking a checkbox that hides fields keeps it in place', near((await box(page, '#singlePerson')).top, t0, 1), { t0, t1: (await box(page, '#singlePerson')).top });
  await page.click('#singlePerson');
  await page.click('#planStatusBar');
  await page.mouse.move(200, 400);
  for (let i = 0; i < 80; i++) await page.mouse.wheel(0, 400);
  await until(page, () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1);
  await settle(page);
  const last = await page.evaluate(() => { const kids = [...document.querySelector('.content').children].filter((c) => c.checkVisibility()); return kids[kids.length - 1].getBoundingClientRect().bottom; });
  const bt = (await box(page, '#editInputsBtn')).top;
  ok('8. at the page\'s end the last card clears "Edit inputs"', last <= bt + 0.5, { last, bt });

  // 10. No overflow on any section screen.
  const bad = [];
  for (const key of RAIL_KEYS) {
    await page.evaluate(() => window.__test_phoneScreen('grid'));
    await page.click(`#categoryRail button[data-cat="${key}"]`);
    if (await overflow(page)) bad.push(key);
  }
  ok('10. no horizontal overflow on each of the eleven section screens and the Layout screen', bad.length === 0, bad);

  // 11. A section with nothing to show: Survivor for a single person.
  const setSingle = async (single) => {
    await page.evaluate((want) => { const b = document.getElementById('singlePerson'); if (b.checked !== want) b.click(); window.__test_flushRender(); }, single);
    await page.waitForFunction((want) => document.getElementById('survivorGroup').hidden === want, single);
  };
  const tileShows = (key) => shown(page, `#categoryRail button[data-cat="${key}"]`);
  await page.evaluate(() => window.__test_phoneScreen('grid'));
  ok('11. a couple: the grid has the Survivor tile', await tileShows('survivor'));
  await page.click('#categoryRail button[data-cat="survivor"]');
  await setSingle(true);
  s = await screen(page);
  ok('11. made single on the Survivor screen: back on the grid, Profile the open section', s.phone === 'grid' && s.open === 'profile', s);
  ok('11. a single person: no Survivor tile, the other ten sections and Layout show', !(await tileShows('survivor')) && (await Promise.all(RAIL_KEYS.filter((k) => k !== 'survivor').map(tileShows))).every(Boolean));
  ok('10. no horizontal overflow on the grid of eleven tiles', !(await overflow(page)));
  await setSingle(false);
  await page.evaluate(() => window.__test_phoneScreen('grid'));
  ok('11. a couple again: the Survivor tile is back', await tileShows('survivor'));
  await page.click('#categoryRail button[data-cat="survivor"]');
  s = await screen(page);
  ok('11. ... and it shows the Survivor screen', s.phone === 'section' && s.open === 'survivor' && (await shown(page, '#survivorGroup')), s);

  // 12. A search query typed on one section screen does not follow to another.
  const searchState = () => page.evaluate(() => ({ q: document.getElementById('fieldSearch').value, showAll: window.__test_inputSection().showAll,
    cats: [...new Set([...document.querySelectorAll('#categoryFields > details.group')].filter((g) => g.checkVisibility()).map((g) => g.dataset.cat))] }));
  await page.fill('#fieldSearch', 'rate');
  let q = await searchState();
  ok('12. a query on a section screen shows every section\'s matches', q.showAll === true && q.cats.length > 1, q);
  await page.click('#panelBackBtn');
  q = await searchState();
  ok('12. the back arrow to the grid clears the query', (await screen(page)).phone === 'grid' && q.q === '' && q.showAll === false, q);
  await page.click('#categoryRail button[data-cat="spending"]');
  await page.fill('#fieldSearch', 'rate');
  await page.goBack();
  await until(page, () => window.__test_inputSection().phone === 'grid');
  await page.click('#categoryRail button[data-cat="housing"]');
  q = await searchState();
  s = await screen(page);
  ok('12. after the system back with a query typed, a tile tap clears it and shows only its section', s.phone === 'section' && s.open === 'housing' && q.q === '' && q.showAll === false && JSON.stringify(q.cats) === '["housing"]', { s, q });
  await page.fill('#fieldSearch', 'rate');
  await page.goBack();
  await until(page, () => window.__test_inputSection().phone === 'grid');
  await page.click('#categoryRail button[data-cat="housing"]');
  q = await searchState();
  s = await screen(page);
  ok('12. ... and so does a tap on the tile of the section that was open', s.phone === 'section' && s.open === 'housing' && q.q === '' && JSON.stringify(q.cats) === '["housing"]', { s, q });

  // 9. Crossing 820 px.
  ok('9. at 390 px history.scrollRestoration is "manual"', (await page.evaluate(() => history.scrollRestoration)) === 'manual');
  await page.evaluate(() => window.__test_phoneScreen('grid'));
  await page.click('#categoryRail button[data-cat="spending"]');
  await page.setViewportSize({ width: 1400, height: 900 });
  await until(page, () => window.innerWidth === 1400 && getComputedStyle(document.querySelector('.panel')).display !== 'none');
  await settle(page);
  const wide = await page.evaluate(() => ({ open: window.__test_inputSection().open, exp: document.querySelector('#categoryRail button[data-cat="spending"]').getAttribute('aria-expanded'),
    panel: getComputedStyle(document.querySelector('.panel')).display, groups: [...document.querySelectorAll('#categoryFields > details.group')].filter((g) => g.checkVisibility()).map((g) => g.dataset.cat) }));
  ok('9. widened: the panel is docked on Spending and the rail shows it open', wide.open === 'spending' && wide.exp === 'true' && wide.panel !== 'none' && wide.groups.every((c) => c === 'spending') && wide.groups.length > 0, wide);
  ok('9. widened: history.scrollRestoration is "auto"', (await page.evaluate(() => history.scrollRestoration)) === 'auto');
  await page.setViewportSize(PHONE);
  await until(page, () => window.innerWidth === 390 && window.__test_inputSection().phone === 'dashboard');
  s = await screen(page);
  ok('9. narrowed back: the dashboard, with "Edit inputs"', s.phone === 'dashboard' && (await shown(page, '#editInputsBtn')), s);
  ok('9. narrowed back: "manual" again, and the Spending tile is not aria-expanded', await page.evaluate(() => history.scrollRestoration === 'manual' && document.querySelector('#categoryRail button[data-cat="spending"]').getAttribute('aria-expanded') === 'false'));
  await page.click('#editInputsBtn');
  await page.click('#categoryRail button[data-cat="spending"]');
  ok('9. "Edit inputs" then Spending shows it again', (await screen(page)).phone === 'section');
  await page.setViewportSize({ width: 1400, height: 900 });
  await until(page, () => window.innerWidth === 1400 && getComputedStyle(document.querySelector('.panel')).display !== 'none');
  await settle(page);
  await page.evaluate(() => window.__test_openSection(null));
  await page.setViewportSize(PHONE);
  await until(page, () => window.innerWidth === 390 && window.__test_inputSection().phone === 'dashboard');
  ok('9. from desktop with the panel closed, narrowed: the dashboard', (await screen(page)).phone === 'dashboard');
  // No screen leaves groups hidden without a control: either the panel is not shown, or every group of the open section is.
  const stranded = [];
  for (const scr of ['dashboard', 'grid', 'section']) {
    await page.evaluate((x) => window.__test_phoneScreen(x), scr);
    const st = await page.evaluate(() => {
      const panelShown = document.querySelector('.panel').checkVisibility(), open = window.__test_inputSection().open;
      const groups = [...document.querySelectorAll('#categoryFields > details.group')].filter((g) => g.dataset.cat === open);
      return { panelShown, open, allShown: groups.length > 0 && groups.every((g) => g.checkVisibility()) };
    });
    if (st.panelShown && !st.allShown) stranded.push({ scr, ...st });
  }
  ok('9. no screen shows the panel with its section\'s groups hidden', stranded.length === 0, stranded);

  ok(`no page errors (${file})`, page._errors.length === 0, page._errors);
  await context.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html']) { await suite(browser, file); await exampleCardChecks(browser, file); await headerChecks(browser, file); }
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
