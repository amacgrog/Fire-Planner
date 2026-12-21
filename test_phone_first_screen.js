// UI check of the phone's first screen (the phone first-screen declutter, PR A), both planners at phone widths: the top bar in
// one row with its ⋯ menu (checks 1.x); the status bar hidden while the verdict shows, the retire ages in the verdict
// (checks 2.x). Not preloaded with the show-all-sections global (tests/ui_scripts.js SHOW_ALL_OFF): it tests the real first visit, which starts on the dashboard. Not in HOLD_OFF: a check that reads the guidance card, the
// goal answers or the chips calls __test_flushGuidance() after __test_flushRender().
// In CI through `npm run test:ui`; run alone with `npm run build && node test_phone_first_screen.js`.
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');

let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) { pass++; console.log(`  ok   ${desc}`); }
  else { fail++; console.log(`  FAIL ${desc}${detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); }
}

const PHONE = { width: 390, height: 844 };
const FILES = ['Planner_US.html', 'Planner_Canada.html'];

// A fresh context (empty localStorage) at a phone size, page errors collected, the planner loaded and rendered.
async function openPhone(browser, file, viewport = PHONE, { acceptDownloads } = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: !!acceptDownloads });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  await page.evaluate(() => window.__test_flushRender());
  return { context, page, errors };
}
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
const shown = (page, sel) => page.evaluate((q) => { const el = document.querySelector(q); return !!el && el.checkVisibility(); }, sel);
const rect = (page, sel) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; }, sel);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const inside = (page, sel) => page.evaluate((q) => { const el = document.querySelector(q); if (!el) return false; const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth; }, sel);
// Ends example mode with one real edit (spending −1000 through the field's own input and change events). The page stays on
// the dashboard (no screen change: a first visit without the show-all global starts there).
async function endExample(page) {
  await page.evaluate(() => {
    const el = document.getElementById('spending');
    el.value = String(window.__test_getState().spending - 1000);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    window.__test_flushRender();
    window.__test_flushGuidance();
    window.scrollTo(0, 0);
  });
  await settle(page);
}

// --- Check 1: the top bar in one row, and the ⋯ menu (A1) ---

const MENU_IDS = ['wizardBtn', 'themeToggleBtn', 'realBtn', 'nominalBtn', 'printReportBtn', 'exportCsvBtn', 'resetBtn'];
const DESKTOP_CHILDREN = ['saveStatus', 'wizardBtn', 'themeToggleBtn', 'printReportBtn', 'exportCsvBtn', 'undoDd', 'resetBtn', 'dollarModeDd'];
const menuOpen = (page) => page.evaluate(() => document.querySelector('.topbar').classList.contains('more-open') && document.querySelector('.topbar-actions').checkVisibility());
// Opens the ⋯ menu; false (no click, so no 30 s wait) when there is no displayed ⋯.
async function openMenu(page) {
  if (!(await shown(page, '#topbarMoreBtn'))) return false;
  if (!(await menuOpen(page))) await page.click('#topbarMoreBtn');
  return until(page, () => document.querySelector('.topbar').classList.contains('more-open'));
}
// The displayed menu items in their visual order (by their rect's top), with their boxes.
const menuItems = (page) => page.evaluate(() => [...document.querySelectorAll('.topbar-actions button')]
  .filter((b) => b.id !== 'dollarModeBtn' && b.checkVisibility())
  .map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, top: r.top, bottom: r.bottom, left: r.left, right: r.right, h: r.height }; })
  .sort((a, b) => a.top - b.top));
// Every page asserts it had no page errors before it closes.
async function closePage(context, errors, label) {
  ok(`no page errors (${label})`, errors.length === 0, errors);
  await context.close();
}
const activeId = (page) => page.evaluate(() => document.activeElement && document.activeElement.id);

// 1.1 at one width: the one-row bar, ⋯, Undo in the bar, the moved buttons not displayed, the title on one line.
async function topBarRow(page, width) {
  const s = await page.evaluate(() => {
    const bar = document.querySelector('.topbar'), br = bar.getBoundingClientRect();
    const more = document.getElementById('topbarMoreBtn');
    const mr = more && more.getBoundingClientRect();
    const undo = document.getElementById('undoBtn').getBoundingClientRect();
    const h1 = document.querySelector('.brand h1'), hr = h1.getBoundingClientRect(), cs = getComputedStyle(h1);
    const lh = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.2 : parseFloat(cs.lineHeight);
    const badge = [...h1.querySelectorAll('span')].find((sp) => /^V\d+$/.test(sp.textContent.trim()));
    const bdr = badge && badge.getBoundingClientRect();
    return {
      barH: br.height,
      more: more ? { shown: more.checkVisibility(), w: mr.width, h: mr.height, popup: more.getAttribute('aria-haspopup'), exp: more.getAttribute('aria-expanded') } : null,
      undoShown: document.getElementById('undoBtn').checkVisibility(),
      undoInBar: undo.top + undo.height / 2 >= br.top && undo.top + undo.height / 2 <= br.bottom,
      undoParentIsBar: document.getElementById('undoDd').parentElement === bar,
      hiddenShown: ['wizardBtn', 'themeToggleBtn', 'printReportBtn', 'exportCsvBtn', 'resetBtn', 'dollarModeDd', 'saveStatus'].filter((id) => document.getElementById(id).checkVisibility()),
      h1H: hr.height, lh,
      badge: badge ? { shown: badge.checkVisibility(), inH1: bdr.left >= hr.left - 0.5 && bdr.right <= hr.right + 0.5 && bdr.top >= hr.top - 0.5 && bdr.bottom <= hr.bottom + 0.5, inWin: bdr.left >= 0 && bdr.right <= window.innerWidth } : null,
    };
  });
  ok(`1.1 the top bar is one row, 64 px or less (${width} px; it was 212)`, s.barH <= 64, s.barH);
  ok(`1.1 ⋯ is displayed, 44×44 or larger, aria-haspopup="menu", aria-expanded="false" (${width} px)`, !!s.more && s.more.shown && s.more.w >= 44 && s.more.h >= 44 && s.more.popup === 'menu' && s.more.exp === 'false', s.more);
  ok(`1.1 Undo is displayed in the bar, its #undoDd a child of .topbar (${width} px)`, s.undoShown && s.undoInBar && s.undoParentIsBar, s);
  ok(`1.1 the menu's buttons, the dollar view and the save status are not displayed (${width} px)`, s.hiddenShown.length === 0, s.hiddenShown);
  ok(`1.1 the title is one line (${width} px)`, s.h1H < 1.5 * s.lh, { h1H: s.h1H, lh: s.lh });
  ok(`1.1 the version badge is displayed inside the title and the window (${width} px)`, !!s.badge && s.badge.shown && s.badge.inH1 && s.badge.inWin, s.badge);
}

async function check1(browser, file) {
  console.log(`\n${file}: check 1 (the top bar in one row, the ⋯ menu)`);
  let { context, page, errors } = await openPhone(browser, file, PHONE, { acceptDownloads: true });
  await endExample(page);
  await topBarRow(page, 390);

  // 1.2 The menu: the items in visual order, the keys.
  let opened = await openMenu(page);
  const m = await page.evaluate(() => {
    const a = document.querySelector('.topbar-actions');
    return { shown: a.checkVisibility(), role: a.getAttribute('role'), exp: document.getElementById('topbarMoreBtn')?.getAttribute('aria-expanded'),
      smalls: [...a.querySelectorAll('.dollar-mode-panel button small')].filter((s) => s.checkVisibility()).length };
  });
  ok('1.2 ⋯ opens the menu: .topbar-actions displayed with role="menu", aria-expanded="true"', opened && m.shown && m.role === 'menu' && m.exp === 'true', m);
  const items = opened ? await menuItems(page) : [];
  ok('1.2 the items in visual order', JSON.stringify(items.map((i) => i.id)) === JSON.stringify(MENU_IDS), items.map((i) => i.id));
  const vh = await page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }));
  ok('1.2 each item is 44 px or taller and inside the window', items.length > 0 && items.every((i) => i.h >= 44 && i.top >= 0 && i.bottom <= vh.h && i.left >= 0 && i.right <= vh.w), items);
  ok('1.2 the dollar rows\' descriptions are not displayed in the menu', opened && m.smalls === 0, m.smalls);
  ok('1.2 opening focuses the first item (Get started)', opened && (await activeId(page)) === 'wizardBtn', await activeId(page));
  if (opened) await page.keyboard.press('ArrowDown');
  ok('1.2 ArrowDown → Light/Dark', opened && (await activeId(page)) === 'themeToggleBtn', await activeId(page));
  if (opened) { await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); }
  ok('1.2 ArrowUp twice → Reset (wraps)', opened && (await activeId(page)) === 'resetBtn', await activeId(page));
  if (opened) await page.keyboard.press('Escape');
  ok('1.2 Escape closes the menu and focuses ⋯', opened && !(await menuOpen(page)) && (await activeId(page)) === 'topbarMoreBtn', await activeId(page));

  // 1.3 Each item does its button's job, the menu closed after each.
  const closedAfter = async () => !(await menuOpen(page));
  const theme0 = await page.evaluate(() => document.documentElement.dataset.theme);
  opened = await openMenu(page);
  if (opened) await page.click('#themeToggleBtn');
  const theme1 = await page.evaluate(() => document.documentElement.dataset.theme);
  ok('1.3 Light/Dark flips the theme and closes the menu', opened && theme1 !== theme0 && (await closedAfter()), { theme0, theme1 });
  if (opened && (await openMenu(page))) await page.click('#themeToggleBtn'); // back to the first theme

  const texts = () => page.evaluate(() => (window.__test_flushRender(), { cap: document.getElementById('viewCaption').textContent, assets: document.getElementById('retireAssets').textContent }));
  const before = await texts();
  opened = await openMenu(page);
  if (opened) await page.click('#nominalBtn');
  const fut = await page.evaluate(() => ({ checked: document.getElementById('nominalBtn').getAttribute('aria-checked'), btn: document.getElementById('dollarModeBtn').textContent.trim() }));
  const futTexts = await texts();
  ok('1.3 Future dollars: aria-checked, "Future dollars ▾", the caption and the assets change, the menu closed',
    opened && fut.checked === 'true' && fut.btn === 'Future dollars ▾' && futTexts.cap !== before.cap && futTexts.assets !== before.assets && (await closedAfter()), { fut, before, futTexts });
  opened = await openMenu(page);
  if (opened) await page.click('#realBtn');
  const realTexts = await texts();
  ok('1.3 Real dollars restores both, the menu closed', opened && realTexts.cap === before.cap && realTexts.assets === before.assets && (await page.evaluate(() => document.getElementById('realBtn').getAttribute('aria-checked'))) === 'true' && (await closedAfter()), realTexts);

  let msg = null;
  page.once('dialog', (d) => { msg = d.message(); d.dismiss(); });
  opened = await openMenu(page);
  if (opened) await page.click('#resetBtn');
  ok('1.3 Reset asks to confirm (dismissed), the menu closed', opened && typeof msg === 'string' && msg.includes('Reset all inputs') && (await closedAfter()), msg);
  if (!opened) page.removeAllListeners('dialog');

  await page.evaluate(() => { window.print = () => {}; document.getElementById('printReport').textContent = ''; });
  opened = await openMenu(page);
  if (opened) await page.click('#printReportBtn');
  ok('1.3 Print report fills the report, the menu closed', opened && (await page.evaluate(() => document.getElementById('printReport').textContent.trim().length > 0)) && (await closedAfter()));

  opened = await openMenu(page);
  let download = null;
  if (opened) [download] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), page.click('#exportCsvBtn')]);
  ok('1.3 Export CSV yields a download, the menu closed', opened && !!download && (await closedAfter()));

  opened = await openMenu(page);
  if (opened) await page.click('#wizardBtn');
  const wiz = opened && (await until(page, () => document.getElementById('wizardModal').checkVisibility()));
  ok('1.3 Get started opens the wizard, the menu closed', wiz && (await closedAfter()));
  ok('1.3 with the wizard open the focus is not on ⋯', wiz && (await activeId(page)) !== 'topbarMoreBtn', await activeId(page));
  if (wiz) await page.keyboard.press('Escape');
  const wizClosed = await until(page, () => !document.getElementById('wizardModal').checkVisibility());
  ok('1.3 Escape closes the wizard and the focus is on ⋯', wiz && wizClosed && (await activeId(page)) === 'topbarMoreBtn', await activeId(page));

  const scripted = await page.evaluate(() => {
    window.__test_openSection('spending');
    const el = document.getElementById('spending');
    el.focus();
    const theme = document.documentElement.dataset.theme;
    document.getElementById('themeToggleBtn').click();
    const r = { active: document.activeElement && document.activeElement.id, flipped: document.documentElement.dataset.theme !== theme };
    document.getElementById('themeToggleBtn').click();
    el.blur();
    window.__test_openSection(null);
    return r;
  });
  ok('1.3 a scripted Light/Dark click with the menu closed leaves the focus on a typed field', scripted.active === 'spending' && scripted.flipped, scripted);
  await settle(page);

  // 1.4 What closes the menu: a phone-screen change, a tap outside, Tab; a real tap on an item still lands.
  opened = await openMenu(page);
  if (opened) await page.evaluate(() => window.__test_phoneScreen('grid'));
  ok('1.4 a phone-screen change (to the grid) closes the menu', opened && !(await menuOpen(page)));
  await page.evaluate(() => window.__test_phoneScreen('dashboard'));
  await settle(page);
  opened = await openMenu(page);
  if (opened) await page.mouse.click(5, 700);
  ok('1.4 a tap outside closes the menu', opened && !(await menuOpen(page)));
  opened = await openMenu(page);
  const firstFocus = await activeId(page);
  if (opened) await page.keyboard.press('Tab');
  ok('1.4 Tab closes the menu and moves the focus on', opened && firstFocus === 'wizardBtn' && !(await menuOpen(page)) && (await activeId(page)) !== 'wizardBtn', { firstFocus, now: await activeId(page) });
  await page.evaluate(() => { window.print = () => {}; document.getElementById('printReport').textContent = ''; });
  opened = await openMenu(page);
  if (opened) {
    const r = await rect(page, '#printReportBtn');
    await page.mouse.click(r.left + r.width / 2, r.top + r.height / 2);
  }
  ok('1.4 a real tap on Print report still prints (the item\'s click lands before the menu closes)', opened && (await page.evaluate(() => document.getElementById('printReport').textContent.trim().length > 0)) && !(await menuOpen(page)));
  await closePage(context, errors, `${file}, check 1, 390 px`);

  // 1.1 at 320 px.
  ({ context, page, errors } = await openPhone(browser, file, { width: 320, height: 844 }));
  await endExample(page);
  await topBarRow(page, 320);
  await closePage(context, errors, `${file}, check 1, 320 px`);

  // 1.5 Example mode: no Get started in the menu; the example card's button still opens the wizard.
  ({ context, page, errors } = await openPhone(browser, file));
  opened = await openMenu(page);
  ok('1.5 example mode: Get started is not in the menu, the first item focused is Light/Dark',
    opened && !(await shown(page, '#wizardBtn')) && (await activeId(page)) === 'themeToggleBtn', await activeId(page));
  if (opened) await page.keyboard.press('Escape');
  await page.click('#firstRunGetStartedBtn');
  ok('1.5 "Enter your numbers" still opens the wizard', await until(page, () => document.getElementById('wizardModal').checkVisibility()));
  await page.keyboard.press('Escape');
  await closePage(context, errors, `${file}, 1.5 example mode`);

  // 1.6 Undo in the bar.
  ({ context, page, errors } = await openPhone(browser, file));
  const s0 = await page.evaluate(() => window.__test_getState().spending);
  await endExample(page);
  ok('1.6 after an edit Undo is enabled', await page.evaluate(() => !document.getElementById('undoBtn').disabled));
  await page.click('#undoBtn');
  ok('1.6 a click on Undo puts spending back', await until(page, (v) => window.__test_getState().spending === v, s0));
  await closePage(context, errors, `${file}, 1.6 Undo`);

  // 1.7 Crossing 820 px: the desktop's order and roles back; the displayed set as on a desktop load.
  const desk = await openPhone(browser, file, { width: 1280, height: 900 });
  const topbarState = (pg) => pg.evaluate((ids) => ({
    children: [...document.querySelector('.topbar-actions').children].map((c) => c.id),
    role: document.querySelector('.topbar-actions').getAttribute('role'),
    realRole: document.getElementById('realBtn').getAttribute('role'),
    panelRole: document.getElementById('dollarModePanel').getAttribute('role'),
    moreShown: !!document.getElementById('topbarMoreBtn') && document.getElementById('topbarMoreBtn').checkVisibility(),
    moreOpen: document.querySelector('.topbar').classList.contains('more-open'),
    shown: ids.map((id) => document.getElementById(id).checkVisibility()),
  }), DESKTOP_CHILDREN);
  const d = await topbarState(desk.page);
  ok('1.7 a page loaded at 1280: the desktop children order, no role on .topbar-actions', JSON.stringify(d.children) === JSON.stringify(DESKTOP_CHILDREN) && d.role === null && d.realRole === 'radio', d);
  ok('1.7 a page loaded at 1280: ⋯ is not displayed', !d.moreShown, d);
  await closePage(desk.context, desk.errors, `${file}, 1.7 loaded at 1280`);
  ({ context, page, errors } = await openPhone(browser, file));
  ok('1.7 the menu is open before the crossing', await openMenu(page));
  await page.setViewportSize({ width: 1280, height: 900 });
  await until(page, () => window.innerWidth === 1280);
  await settle(page);
  const c = await topbarState(page);
  ok('1.7 crossed to 1280: ⋯ not displayed, the menu closed', !c.moreShown && !c.moreOpen, c);
  ok('1.7 crossed to 1280: the children in the desktop order', JSON.stringify(c.children) === JSON.stringify(DESKTOP_CHILDREN), c.children);
  ok('1.7 crossed to 1280: no role on .topbar-actions, #realBtn role="radio", the panel role="radiogroup"', c.role === null && c.realRole === 'radio' && c.panelRole === 'radiogroup', c);
  ok('1.7 crossed to 1280: each of the eight displayed as on a page loaded at 1280', JSON.stringify(c.shown) === JSON.stringify(d.shown), { crossed: c.shown, loaded: d.shown });
  await closePage(context, errors, `${file}, 1.7 crossing`);

  // 1.8 No overflow, the open menu inside the window.
  for (const width of [320, 360, 375, 390, 600, 768]) {
    ({ context, page, errors } = await openPhone(browser, file, { width, height: width === 768 ? 1024 : 844 }));
    opened = await openMenu(page);
    ok(`1.8 the open menu at ${width} px: no overflow, inside the window`, opened && !(await overflow(page)) && (await inside(page, '.topbar-actions')));
    await closePage(context, errors, `${file}, 1.8 at ${width} px`);
  }

  // 1.9 The Undo panel inside the window.
  for (const width of [320, 360, 375, 600, 768]) {
    ({ context, page, errors } = await openPhone(browser, file, { width, height: width === 768 ? 1024 : 844 }));
    await endExample(page);
    await page.click('#undoMenuBtn');
    const open = await until(page, () => !document.getElementById('undoPanel').hidden);
    const r = await rect(page, '#undoPanel');
    ok(`1.9 the Undo panel is inside the window at ${width} px`, open && r.left >= 0 && r.right <= width && r.top >= 0, r);
    await closePage(context, errors, `${file}, 1.9 at ${width} px`);
  }

  // 1.10 On its side (667×375): the open menu fits above "Edit inputs" and scrolls to its last item.
  ({ context, page, errors } = await openPhone(browser, file, { width: 667, height: 375 }));
  await endExample(page);
  opened = await openMenu(page);
  const side = opened ? await page.evaluate(() => {
    const menu = document.querySelector('.topbar-actions'), mr = menu.getBoundingClientRect();
    const items = [...menu.querySelectorAll('button')].filter((b) => b.id !== 'dollarModeBtn' && b.checkVisibility()).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const last = items[items.length - 1];
    last.scrollIntoView({ block: 'nearest' });
    const lr = last.getBoundingClientRect(), mr2 = menu.getBoundingClientRect();
    const hit = document.elementFromPoint(lr.left + lr.width / 2, lr.top + lr.height / 2);
    return { bottom: mr.bottom, ih: window.innerHeight, last: last.id, lastInMenu: lr.top >= mr2.top - 0.5 && lr.bottom <= mr2.bottom + 0.5, hit: hit && (hit === last || last.contains(hit)), hitId: hit && hit.id };
  }) : null;
  ok('1.10 667×375: the open menu\'s bottom is inside the window', !!side && side.bottom <= side.ih, side);
  ok('1.10 667×375: the last item scrolls into view inside the menu and is what a tap there hits', !!side && side.lastInMenu && side.hit, side);
  await closePage(context, errors, `${file}, 1.10 667×375`);
}

// --- Check 2: the verdict first: the status bar hides while the verdict shows, the retire ages in the verdict (A2, A3) ---

// The verdict's history sentence arrives about 500 ms after a render (the backtest) and can wrap one more line, so every read
// of the verdict or the bar's visibility runs both flushes first.
const flushVerdict = (page) => page.evaluate(() => { window.__test_flushRender(); window.__test_flushVerdictHist(); });
// The bar's state: its computed visibility, opacity and bottom margin, offsetHeight, rect, and the class.
const barState = (page) => page.evaluate(() => {
  const bar = document.getElementById('planStatusBar'), cs = getComputedStyle(bar), r = bar.getBoundingClientRect();
  const v = document.getElementById('planVerdict').getBoundingClientRect();
  return { vis: cs.visibility, opacity: cs.opacity, mb: cs.marginBottom, h: bar.offsetHeight, top: r.top, bottom: r.bottom,
    inView: bar.classList.contains('verdict-in-view'), verdictTop: v.top, verdictBottom: v.bottom, scrollY: window.scrollY };
});
// The bar fades over 0.2 s and its visibility switches at the end: wait for the computed value.
const barVis = (page, vis) => until(page, (v) => getComputedStyle(document.getElementById('planStatusBar')).visibility === v, vis);
// Wheels down (200 px a step, 40 at most) until the verdict's bottom is above the window's top.
async function wheelPastVerdict(page) {
  await page.mouse.move(200, 500);
  for (let i = 0; i < 40; i++) {
    if (await page.evaluate(() => document.getElementById('planVerdict').getBoundingClientRect().bottom < 0)) break;
    await page.mouse.wheel(0, 200);
    await settle(page);
  }
  await settle(page);
}
async function wheelToTop(page) {
  await page.mouse.move(200, 500);
  for (let i = 0; i < 40 && (await page.evaluate(() => window.scrollY > 0)); i++) {
    await page.mouse.wheel(0, -2000);
    await settle(page);
  }
}
const wordTop = (page) => page.evaluate(() => document.getElementById('planVerdictWord').getBoundingClientRect().top);
// The sticky stack once it has settled (as test_phone_inputs.js: no running animation, --mobile-sticky-h current).
const stackBoxes = (page) => page.evaluate(() => new Promise((resolve) => {
  const t0 = performance.now(), root = document.documentElement.style, bar = document.getElementById('planStatusBar');
  const box = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; };
  const read = () => {
    const rest = bar.getAnimations({ subtree: true }).length === 0 && root.getPropertyValue('--mobile-sticky-h') === bar.offsetHeight + 'px';
    if (rest || performance.now() - t0 > 3000) resolve({ bar: box('#planStatusBar'), head: box('.panel-title') });
    else requestAnimationFrame(() => setTimeout(read, 0));
  };
  requestAnimationFrame(() => setTimeout(read, 0));
}));
// "Edit inputs", then a tile: a section screen.
async function toSection(page, cat) {
  await page.click('#editInputsBtn');
  await page.click(`#categoryRail button[data-cat="${cat}"]`);
  await until(page, () => document.getElementById('appBody').dataset.phoneScreen === 'section');
  await settle(page);
}
// The verdict word: its size, its colour, the colours of --green and --ink2 (computed through a probe), and the contrast ratio
// of the word's colour against #planVerdict's background.
const wordLook = (page) => page.evaluate(() => {
  const word = document.getElementById('planVerdictWord'), cs = getComputedStyle(word);
  const probe = (v) => { const el = document.createElement('span'); el.style.color = `var(${v})`; document.body.appendChild(el); const c = getComputedStyle(el).color; el.remove(); return c; };
  const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
  const lum = (c) => { const [r, g, b] = rgb(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bg = getComputedStyle(document.getElementById('planVerdict')).backgroundColor;
  const l1 = lum(cs.color), l2 = lum(bg);
  return { size: cs.fontSize, color: cs.color, green: probe('--green'), ink2: probe('--ink2'), bg, verdict: document.getElementById('planVerdict').dataset.verdict,
    ratio: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05), theme: document.documentElement.dataset.theme || '' };
});

// Puts the verdict's bottom at the bar's height + d (phone), settles, and reads the class once the observer has delivered.
async function phoneVerdictAt(page, d) {
  await flushVerdict(page);
  await page.evaluate((dd) => {
    const bar = document.getElementById('planStatusBar'), v = document.getElementById('planVerdict');
    window.scrollTo(0, v.getBoundingClientRect().bottom + window.scrollY - (bar.offsetHeight + dd));
  }, d);
  await settle(page);
  await flushVerdict(page);
  return page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve({
    inView: document.getElementById('planStatusBar').classList.contains('verdict-in-view'),
    verdictBottom: document.getElementById('planVerdict').getBoundingClientRect().bottom,
    barH: document.getElementById('planStatusBar').offsetHeight, topbarH: document.querySelector('.topbar').offsetHeight, scrollY: window.scrollY })))));
}
// The verdict word's colour for each verdict (data-verdict set by hand: a CSS check), against the variable meant for it.
const VERDICT_VARS = { comfortable: '--green', tight: '--amber-text', short: '--red' };
const verdictColours = (page) => page.evaluate((vars) => {
  const box = document.getElementById('planVerdict'), word = document.getElementById('planVerdictWord'), was = box.dataset.verdict;
  const probe = (v) => { const el = document.createElement('span'); el.style.color = `var(${v})`; document.body.appendChild(el); const c = getComputedStyle(el).color; el.remove(); return c; };
  const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
  const lum = (c) => { const [r, g, b] = rgb(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const out = {};
  for (const [verdict, v] of Object.entries(vars)) {
    box.dataset.verdict = verdict;
    const color = getComputedStyle(word).color, bg = getComputedStyle(box).backgroundColor, l1 = lum(color), l2 = lum(bg);
    out[verdict] = { color, want: probe(v), bg, size: getComputedStyle(word).fontSize, ratio: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) };
  }
  box.dataset.verdict = was;
  return { theme: document.documentElement.dataset.theme || '', out };
}, VERDICT_VARS);

async function check2(browser, file) {
  console.log(`\n${file}: check 2 (the status bar hides while the verdict shows, the retire ages in the verdict)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);
  await flushVerdict(page);
  await settle(page);

  // 2.1, 2.2 At scroll 0 the verdict shows, the bar is hidden and takes no space.
  const inView = await until(page, () => document.getElementById('planStatusBar').classList.contains('verdict-in-view'));
  const hidden = inView && (await barVis(page, 'hidden'));
  let b = await barState(page);
  ok('2.1 at scroll 0 the bar has verdict-in-view and is hidden', inView && hidden, b);
  let wt = await wordTop(page);
  ok('2.1 the verdict word\'s top is 110 px or less', wt <= 110, { wordTop: wt, bar: b });
  ok('2.2 the bar takes no flow space (bottom margin = −offsetHeight)', parseFloat(b.mb) === -b.h, b);

  // 2.3 Scrolled past the verdict the bar shows at the top; back at 0 it hides.
  await wheelPastVerdict(page);
  await flushVerdict(page);
  const visible = await barVis(page, 'visible');
  b = await barState(page);
  ok('2.3 scrolled past the verdict the bar is visible, its top at 0', visible && Math.abs(b.top) < 0.5 && b.verdictBottom < 0, b);
  await wheelToTop(page);
  await flushVerdict(page);
  const hiddenAgain = await barVis(page, 'hidden');
  ok('2.3 wheeled back to 0 the bar is hidden again', hiddenAgain, await barState(page));

  // 2.4 No flip at the observer's line: the verdict's bottom 1 px below the bar's height.
  const scrollTarget = await page.evaluate(() => {
    const bar = document.getElementById('planStatusBar'), v = document.getElementById('planVerdict');
    const target = v.getBoundingClientRect().bottom + window.scrollY - (bar.offsetHeight + 1);
    window.scrollTo(0, target);
    return target;
  });
  await settle(page);
  const flip = await page.evaluate(() => new Promise((resolve) => {
    const bar = document.getElementById('planStatusBar');
    let n = 0, frames = 0;
    const mo = new MutationObserver((list) => { n += list.filter((m) => m.attributeName === 'class').length; });
    mo.observe(bar, { attributes: true, attributeFilter: ['class'] });
    const tick = () => { if (++frames < 30) requestAnimationFrame(tick); else { mo.disconnect(); resolve({ n, verdictBottom: document.getElementById('planVerdict').getBoundingClientRect().bottom, barH: bar.offsetHeight }); } };
    requestAnimationFrame(tick);
  }));
  ok('2.4 at the verdict\'s edge the bar\'s class changes at most once over 30 frames', flip.n <= 1, { ...flip, scrolledTo: scrollTarget });
  // The phone's root margin is the bar's height alone (the top bar scrolls away): the verdict's bottom 1 px below it is in
  // view, 1 px above it is not.
  for (const [d, want] of [[1, true], [-1, false]]) {
    const st = await phoneVerdictAt(page, d);
    ok(`2.4 the verdict's bottom at the bar's height ${d > 0 ? '+' : '−'} 1: verdict-in-view ${want ? 'set' : 'absent'} (the root margin is the bar alone)`, st.inView === want, st);
  }

  // 2.5 A tap on the shown bar lands the tiles in the window.
  await wheelPastVerdict(page);
  await flushVerdict(page);
  await barVis(page, 'visible');
  await page.click('#planStatusBar');
  const landed = await until(page, () => { const r = document.querySelector('.metrics-primary').getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight; });
  ok('2.5 a tap on the shown bar lands .metrics-primary in the window', landed, await rect(page, '.metrics-primary'));
  await settle(page);

  // 2.7 The retire ages in the verdict; the chip not displayed; single; collapsed.
  const st = await page.evaluate(() => window.__test_getState());
  const retireText = () => page.evaluate(() => { const el = document.getElementById('planVerdictRetire'); return el ? { text: el.textContent, shown: el.checkVisibility() } : null; });
  let rt = await retireText();
  ok('2.7 #planVerdictRetire reads "Retire at A · B" (a couple)', !!rt && rt.shown && rt.text === `Retire at ${st.retireAgeA} · ${st.retireAgeB}`, { rt, a: st.retireAgeA, b: st.retireAgeB });
  ok('2.7 #dashRetireChip is not displayed', !(await shown(page, '#dashRetireChip')));
  const toggle = await page.evaluate(() => !!document.querySelector('#planVerdict > .banner-toggle'));
  if (toggle) {
    await page.evaluate(() => document.querySelector('#planVerdict > .banner-toggle').click());
    const collapsed = await page.evaluate(() => document.getElementById('planVerdict').classList.contains('banner-collapsed'));
    rt = await retireText();
    ok('2.7 collapsed, the retire line is still displayed', collapsed && !!rt && rt.shown, { collapsed, rt });
    await page.evaluate(() => document.querySelector('#planVerdict > .banner-toggle').click());
  } else ok('2.7 the verdict has a .banner-toggle', false);
  await page.evaluate(() => {
    const el = document.getElementById('singlePerson');
    el.checked = true;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    window.__test_flushRender();
  });
  const st1 = await page.evaluate(() => window.__test_getState());
  rt = await retireText();
  ok('2.7 single: "Retire at A"', st1.singlePerson === true && !!rt && rt.text === `Retire at ${st1.retireAgeA}`, { rt, single: st1.singlePerson });
  await closePage(context, errors, `${file}, check 2, 390 px`);

  // 2.6 A section screen: the bar in flow (8 px under it), the sticky header under the bar.
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  await toSection(page, 'income');
  await flushVerdict(page);
  const secVis = await barVis(page, 'visible');
  b = await barState(page);
  ok('2.6 on a section screen the bar is visible, its bottom margin 8px', secVis && b.mb === '8px', b);
  await page.mouse.move(200, 500);
  await page.mouse.wheel(0, 600);
  await settle(page);
  const sb = await stackBoxes(page);
  ok('2.6 scrolled, the section header\'s top is at or below the bar\'s bottom − 1', sb.head.top >= sb.bar.bottom - 1, sb);

  // 2.10 No flash coming back: in the first frame after Results the bar's opacity is 0.
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  const back = await page.evaluate(() => new Promise((resolve) => {
    document.getElementById('sectionResultsBtn').click();
    requestAnimationFrame(() => {
      const bar = document.getElementById('planStatusBar'), v = document.getElementById('planVerdict').getBoundingClientRect();
      resolve({ opacity: getComputedStyle(bar).opacity, verdictTop: v.top, verdictBottom: v.bottom, ih: window.innerHeight, screen: document.getElementById('appBody').dataset.phoneScreen });
    });
  }));
  ok('2.10 back from a section the bar\'s opacity is 0 in the first frame (the verdict in the window)',
    back.screen === 'dashboard' && back.verdictBottom > 0 && back.verdictTop < back.ih && back.opacity === '0', back);
  await settle(page);

  // 2.11 The inputs view set by hand (phoneScreen stays the dashboard): the bar in flow and visible.
  await page.evaluate(() => { document.getElementById('workspace').dataset.mobileView = 'inputs'; });
  const handVis = await barVis(page, 'visible');
  b = await barState(page);
  ok('2.11 inputs view set by hand: the bar\'s bottom margin is 8px and it is visible', handVis && b.mb === '8px', b);
  await page.evaluate(() => { document.getElementById('workspace').dataset.mobileView = 'dashboard'; });
  await closePage(context, errors, `${file}, check 2, section screen`);

  // 2.12 The verdict word: larger and in its colour, contrast 3:1 or more, light and dark.
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  const themes = [];
  for (const theme of ['first', 'second']) {
    if (theme === 'second') {
      const opened = await openMenu(page);
      if (opened) await page.click('#themeToggleBtn');
    }
    const w = await wordLook(page);
    themes.push(w.theme);
    ok(`2.12 the verdict word is 22.4px in --green, contrast 3:1 or more (${theme} theme: ${w.theme || 'light'})`,
      w.verdict === 'comfortable' && w.size === '22.4px' && w.color === w.green && w.ratio >= 3, w);
    const all = await verdictColours(page);
    for (const [verdict, c] of Object.entries(all.out)) {
      ok(`2.12 ${verdict}: the word in ${VERDICT_VARS[verdict]}, 22.4px, contrast 3:1 or more (${theme} theme: ${all.theme || 'light'})`,
        c.color === c.want && c.size === '22.4px' && c.ratio >= 3, c);
    }
  }
  ok('2.12 the second pass is in the other theme', themes[0] !== themes[1], themes);
  await closePage(context, errors, `${file}, 2.12`);

  // 2.13 Results and the back gesture go back to the top, the verdict first.
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  const longest = await page.evaluate(() => {
    const keys = [...document.querySelectorAll('#categoryRail button[data-cat]')].map((b) => b.dataset.cat).filter((k) => k !== 'layout');
    let best = null, h = -1;
    for (const k of keys) {
      window.__test_openSection(k);
      const sh = document.documentElement.scrollHeight;
      if (sh > h) { h = sh; best = k; }
    }
    window.__test_openSection(null);
    return { key: best, h };
  });
  await settle(page);
  for (const how of ['Results', 'the back gesture']) {
    await page.evaluate((k) => window.__test_openSection(k), longest.key);
    await settle(page);
    await page.mouse.move(200, 500);
    await page.mouse.wheel(0, 900);
    const scrolled = await until(page, () => window.scrollY >= 600);
    if (how === 'Results') await page.click('#sectionResultsBtn');
    else await page.goBack();
    const atTop = await until(page, () => window.scrollY === 0 && document.getElementById('appBody').dataset.phoneScreen === 'dashboard');
    await flushVerdict(page);
    await settle(page);
    wt = await wordTop(page);
    const hid = await barVis(page, 'hidden');
    ok(`2.13 ${how} from a scrolled section (${longest.key}): scroll 0, the verdict word at 110 px or less, the bar hidden`,
      scrolled && atTop && wt <= 110 && hid, { scrolled, atTop, wordTop: wt, bar: await barState(page) });
    await wheelPastVerdict(page);
    await flushVerdict(page);
    ok(`2.13 ${how}: wheeled past the verdict the bar is visible`, await barVis(page, 'visible'), await barState(page));
    await wheelToTop(page);
  }

  // 2.14 The status bar tap from a scrolled section screen still lands on the tiles.
  await page.evaluate((k) => window.__test_openSection(k), longest.key);
  await settle(page);
  await page.mouse.move(200, 500);
  await page.mouse.wheel(0, 900);
  await until(page, () => window.scrollY >= 600);
  await settle(page);
  await page.click('#planStatusBar');
  const tiles = await until(page, () => { const r = document.querySelector('.metrics-primary').getBoundingClientRect(); return document.getElementById('appBody').dataset.phoneScreen === 'dashboard' && r.top >= 0 && r.top < window.innerHeight && window.scrollY > 0; });
  ok('2.14 the status bar tap from a section lands .metrics-primary in the window (scrollY > 0)', tiles,
    { metrics: await rect(page, '.metrics-primary'), scrollY: await page.evaluate(() => window.scrollY) });
  await closePage(context, errors, `${file}, 2.13-2.14`);

  // 2.8 320×640: the verdict word near the top.
  ({ context, page, errors } = await openPhone(browser, file, { width: 320, height: 640 }));
  await endExample(page);
  await flushVerdict(page);
  await settle(page);
  wt = await wordTop(page);
  ok('2.8 320×640: the verdict word\'s top is 110 px or less', wt <= 110, { wordTop: wt, bar: await barState(page) });
  await closePage(context, errors, `${file}, 2.8 320×640`);

  // 2.9 1280×900: the chip, not the retire line; the desktop bar; the root margin counts the stuck top bar.
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }));
  await endExample(page);
  await flushVerdict(page);
  await settle(page);
  ok('2.9 1280: #dashRetireChip displayed, #planVerdictRetire not', (await shown(page, '#dashRetireChip')) && !(await shown(page, '#planVerdictRetire')));
  b = await barState(page);
  ok('2.9 1280: the bar\'s bottom margin is −offsetHeight', parseFloat(b.mb) === -b.h, b);
  // The verdict's bottom at a given distance from the window's top; then whether the bar is hidden (the class, once it settles).
  const verdictAt = async (y) => {
    await page.evaluate((yy) => {
      const v = document.getElementById('planVerdict');
      window.scrollTo(0, v.getBoundingClientRect().bottom + window.scrollY - yy);
    }, y);
    await settle(page);
    return page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve({
      inView: document.getElementById('planStatusBar').classList.contains('verdict-in-view'),
      verdictBottom: document.getElementById('planVerdict').getBoundingClientRect().bottom,
      topbarH: document.querySelector('.topbar').offsetHeight, barH: document.getElementById('planStatusBar').offsetHeight })))));
  };
  const hs = await page.evaluate(() => ({ topbarH: document.querySelector('.topbar').offsetHeight, barH: document.getElementById('planStatusBar').offsetHeight }));
  const under = await verdictAt(hs.topbarH + hs.barH + 1);
  ok('2.9 1280: the verdict 1 px under the stuck top bar and the bar: the bar hidden (verdict-in-view)', under.inView, under);
  const behind = await verdictAt(hs.topbarH + 1);
  ok('2.9 1280: the verdict 1 px under the top bar only (behind the bar): the bar shown (the root margin counts the top bar)', !behind.inView, behind);
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  const wd = await wordLook(page);
  ok('2.12 1280: the verdict word is 13.8px in --ink2 as before', Math.round(parseFloat(wd.size) * 10) / 10 === 13.8 && wd.color === wd.ink2, wd);
  await closePage(context, errors, `${file}, 2.9 1280`);
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of FILES) {
      await check1(browser, file);
      await check2(browser, file);
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
