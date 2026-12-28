// UI check of the phone's first screen (the phone first-screen declutter, PR A), both planners at phone widths: the top bar in
// one row with its ⋯ menu (checks 1.x); the status bar hidden while the verdict shows, the retire ages in the verdict
// (checks 2.x); the goal chips in a pop-up opened by "Goals ✎", the goal answers one line each (checks 3.x); "Fill these in next" in one line (checks 4.x); the metric tiles two to a row, compact, each tile's detail in a row of its own behind a tap (checks 5.x); the chart card's secondary controls behind "Chart options", its subtitle one line, the view toggle in one row and the plot's pads (checks 6.x); the first screen's target, the widths and the unchanged desktop (checks 7.x). PR B (Explore): the dashboard's two-button bar (Edit inputs and Explore) and the Explore screen, its history, focus, cover and crossing (checks 8.x). Explore's tiles: Goals, Fill these in next and the result cards (dimmed while absent, listed when the person hid them), their lines, taps (a card on its own screen) and focus (checks 9.x). Layout is not on the phone: the grid of eleven tiles, no Layout tile on Explore, a section from Explore and its history and focus (checks 10.x). The tool shelf is not shown on the phone, a closed card leaves the page and the focus goes to Explore (checks 11.x). A card opens on its own screen from Explore: alone under a sticky "‹ Explore" head, its history, focus, a section from it, the card going away, the crossing and the stale forward entry (checks 13.x). The dashboard's bar on the card screen (its Explore and Edit inputs and their history) and an unpin on the phone taking an open card off the dashboard and leaving one open on its card screen, and a jump after a crossing (checks 14.x). ↑ ↓ beside each pin on the dashboard while two or more cards are pinned (checks 15.x). Not preloaded with the show-all-sections global (tests/ui_scripts.js SHOW_ALL_OFF): it tests the real first visit, which starts on the dashboard. Not in HOLD_OFF: a check that reads the guidance card, the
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
async function openPhone(browser, file, viewport = PHONE, { acceptDownloads, deviceScaleFactor } = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: !!acceptDownloads, ...(deviceScaleFactor ? { deviceScaleFactor } : {}) });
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

const MENU_IDS = ['wizardBtn', 'helpBtn', 'themeToggleBtn', 'realBtn', 'nominalBtn', 'printReportBtn', 'exportCsvBtn', 'exampleBtn', 'resetBtn'];
const DESKTOP_CHILDREN = ['saveStatus', 'wizardBtn', 'helpBtn', 'themeToggleBtn', 'printReportBtn', 'exportCsvBtn', 'exampleBtn', 'undoDd', 'resetBtn', 'dollarModeDd'];
const menuOpen = (page) => page.evaluate(() => document.querySelector('.topbar').classList.contains('more-open') && document.querySelector('.topbar-actions').checkVisibility());
// Opens the ⋯ menu; false (no click, so no 30 s wait) when there is no displayed ⋯.
async function openMenu(page) {
  if (!(await shown(page, '#topbarMoreBtn'))) return false;
  if (!(await menuOpen(page))) await page.click('#topbarMoreBtn');
  return until(page, () => document.querySelector('.topbar').classList.contains('more-open'));
}
// The displayed menu items in their visual order (by their rect's top), with their boxes.
const menuItems = (page) => page.evaluate(() => [...document.querySelectorAll('.topbar-actions button, #helpBtn')]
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
      hiddenShown: ['wizardBtn', 'helpBtn', 'themeToggleBtn', 'printReportBtn', 'exportCsvBtn', 'exampleBtn', 'resetBtn', 'dollarModeDd', 'saveStatus'].filter((id) => document.getElementById(id).checkVisibility()),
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
  ok('1.2 ArrowDown → Help', opened && (await activeId(page)) === 'helpBtn', await activeId(page));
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
  ok('1.3 Reset asks to confirm (dismissed), the menu closed', opened && typeof msg === 'string' && msg.startsWith('Start over with a blank plan?') && (await closedAfter()), msg);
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

  // 1.5 A blank first visit: Get started is in the menu too, and the welcome's button opens the setup.
  ({ context, page, errors } = await openPhone(browser, file));
  await page.addInitScript(() => { globalThis.__testExampleStart = false; });
  await page.reload();
  await settle(page);
  opened = await openMenu(page);
  ok('1.5 a blank first visit: the first item focused is Get started', opened && (await activeId(page)) === 'wizardBtn', await activeId(page));
  if (opened) await page.keyboard.press('Escape');
  await page.click('#setupStartBtn');
  ok('1.5 "Enter your numbers" opens the setup', await until(page, () => document.getElementById('wizardModal').checkVisibility()));
  await page.keyboard.press('Escape');
  await closePage(context, errors, `${file}, 1.5 a blank first visit`);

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

  // 1.8 No overflow, the open menu inside the window; 1.9 the Undo panel inside the window. One page, resized through the
  // widths (all phone widths: no 820 px crossing); each menu or panel is closed again before the next width.
  const resizeTo = async (pg, width, height) => {
    await pg.setViewportSize({ width, height });
    await until(pg, (w) => window.innerWidth === w, width);
    await settle(pg);
  };
  ({ context, page, errors } = await openPhone(browser, file, { width: 320, height: 844 }));
  for (const width of [320, 360, 375, 390, 600, 768]) {
    await resizeTo(page, width, width === 768 ? 1024 : 844);
    opened = await openMenu(page);
    ok(`1.8 the open menu at ${width} px: no overflow, inside the window`, opened && !(await overflow(page)) && (await inside(page, '.topbar-actions')),
      { opened, menu: opened ? await rect(page, '.topbar-actions') : null });
    if (opened) await page.keyboard.press('Escape');
    await until(page, () => !document.querySelector('.topbar').classList.contains('more-open'));
  }
  await endExample(page);
  for (const width of [320, 360, 375, 600, 768]) {
    await resizeTo(page, width, width === 768 ? 1024 : 844);
    await page.click('#undoMenuBtn', { timeout: 3000 });
    const open = await until(page, () => !document.getElementById('undoPanel').hidden);
    const r = await rect(page, '#undoPanel');
    ok(`1.9 the Undo panel is inside the window at ${width} px`, open && r.left >= 0 && r.right <= width && r.top >= 0, r);
    await page.keyboard.press('Escape');
    if (!(await until(page, () => document.getElementById('undoPanel').hidden))) await page.click('#undoMenuBtn', { timeout: 3000 });
  }
  await closePage(context, errors, `${file}, 1.8-1.9`);

  // 1.10 On its side (667×375): the open menu fits above "Edit inputs" and scrolls to its last item.
  ({ context, page, errors } = await openPhone(browser, file, { width: 667, height: 375 }));
  await endExample(page);
  opened = await openMenu(page);
  const side = opened ? await page.evaluate(() => {
    const menu = document.querySelector('.topbar-actions'), mr = menu.getBoundingClientRect();
    const items = [...menu.querySelectorAll('button, #helpBtn')].filter((b) => b.id !== 'dollarModeBtn' && b.checkVisibility()).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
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

  // 2.7 The retire ages: in the verdict's text, and on a line of their own only while it is collapsed; single; collapsed.
  const st = await page.evaluate(() => window.__test_getState());
  const retireText = () => page.evaluate(() => { const el = document.getElementById('planVerdictRetire'); return el ? { text: el.textContent, shown: el.checkVisibility() } : null; });
  let rt = await retireText();
  ok('2.7 #planVerdictRetire reads "Retire at A · B" (a couple), not displayed while the verdict is open', !!rt && !rt.shown && rt.text === `Retire at ${st.retireAgeA} · ${st.retireAgeB}`, { rt, a: st.retireAgeA, b: st.retireAgeB });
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
    ok(`2.12 the verdict word is 27.2px in --green, contrast 3:1 or more (${theme} theme: ${w.theme || 'light'})`,
      w.verdict === 'comfortable' && w.size === '27.2px' && w.color === w.green && w.ratio >= 3, w);
    const all = await verdictColours(page);
    for (const [verdict, c] of Object.entries(all.out)) {
      ok(`2.12 ${verdict}: the word in ${VERDICT_VARS[verdict]}, 27.2px, contrast 3:1 or more (${theme} theme: ${all.theme || 'light'})`,
        c.color === c.want && c.size === '27.2px' && c.ratio >= 3, c);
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
  ok('2.9 1280: #planVerdictRetire not displayed', !(await shown(page, '#planVerdictRetire')));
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
  ok('2.12 1280: the verdict word is 32px in its status colour too', wd.size === '32px' && wd.color === wd.green, wd);
  await closePage(context, errors, `${file}, 2.9 1280`);
}

// --- Check 3: the goal chips in a pop-up, "Goals ✎" on the dashboard (A4) ---

const noVs = (s) => (s || '').replace(/︎/g, '');
const goalsShown = (page) => page.evaluate(() => { const d = document.getElementById('goalsDialog'); return !!d && d.checkVisibility(); });
// Opens the pop-up with "Goals ✎"; false (no click, so no 30 s wait) when the button is not displayed.
async function openGoals(page) {
  if (!(await shown(page, '#goalsEditBtn'))) return false;
  await page.click('#goalsEditBtn');
  return until(page, () => { const d = document.getElementById('goalsDialog'); return !!d && d.checkVisibility(); });
}
const goalsView = (page) => page.evaluate(() => {
  const d = document.getElementById('goalsDialog');
  const a = document.activeElement;
  return {
    goals: [...window.__test_getState().guidanceGoals],
    parent: document.getElementById('guidanceGoals').parentElement.id,
    active: a && (a.id || (a.dataset && a.dataset.goal) || a.tagName),
    inDialog: !!(a && d && d.contains(a)),
    dialogShown: !!d && d.checkVisibility(),
    chipsShown: document.getElementById('guidanceGoals').checkVisibility(),
  };
});
// The displayed chips in the pop-up.
const dialogChips = (page) => page.evaluate(() => [...document.querySelectorAll('#goalsDialog .guidance-chip')]
  .filter((c) => c.checkVisibility()).map((c) => ({ key: c.dataset.goal, disabled: c.disabled, pressed: c.getAttribute('aria-pressed') })));
// Each answer: its content height (the box less its padding) against its computed line height, and its toggle's attributes.
const answerLines = (page) => page.evaluate(() => [...document.querySelectorAll('#goalAnswers .goal-answer')].map((a) => {
  const cs = getComputedStyle(a);
  const lh = parseFloat(cs.lineHeight);
  const h = a.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const q = a.querySelector('.goal-answer-q');
  return { key: a.dataset.goalAnswer, h, lh, one: h < 1.5 * lh, open: a.classList.contains('goal-answer-open'),
    role: q.getAttribute('role'), exp: q.getAttribute('aria-expanded'), tab: q.getAttribute('tabindex') };
}));
// Taps the i-th answer's text with the mouse at its first line's start (an open answer's text wraps, so its box's corner can be
// the question's line); false when there is no such answer.
async function tapAnswerText(page, i) {
  const p = await page.evaluate((n) => {
    const t = document.querySelectorAll('#goalAnswers .goal-answer .goal-answer-text')[n];
    const r = t && t.getClientRects()[0];
    return r ? { x: r.left + 4, y: r.top + r.height / 2 } : null;
  }, i);
  if (p) await page.mouse.click(p.x, p.y);
  return !!p;
}
const flushGuidance = (page) => page.evaluate(() => { window.__test_flushRender(); window.__test_flushGuidance(); });
// Chooses the first three enabled goals in the pop-up ("Goals ✎"), closes it and flushes the guidance; returns their keys and
// the number of answers then shown (the caller asserts both are 3).
async function pickThreeGoals(page) {
  const opened = await openGoals(page);
  const keys = opened ? (await dialogChips(page)).filter((c) => !c.disabled).slice(0, 3).map((c) => c.key) : [];
  for (const k of keys) await page.click(`#goalsDialog [data-goal="${k}"]`, { timeout: 3000 });
  if (await goalsShown(page)) await page.keyboard.press('Escape');
  await page.evaluate(() => { window.__test_flushRender(); window.__test_flushGuidance(); window.__test_flushVerdictHist(); window.scrollTo(0, 0); });
  await settle(page);
  const answers = await page.evaluate(() => document.querySelectorAll('#goalAnswers > .goal-answer').length);
  return { opened, keys, answers };
}
const threeOk = (p) => p.opened && p.keys.length === 3 && p.answers === 3;

// 3.13: scrolls to the page's foot, opens the wizard from the ⋯ menu, steps to Done and clicks it; the element flashed must be
// want (scrolled into the window once the smooth scroll ends), never #guidanceCard.
async function wizardDone(page, want, tag) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await settle(page);
  const opened = await openMenu(page);
  if (opened) await page.click('#wizardBtn', { timeout: 3000 });
  const wiz = opened && (await until(page, () => document.getElementById('wizardModal').checkVisibility()));
  if (wiz) {
    await page.click('#wizardNextBtn', { timeout: 3000 });
    await page.click('#wizardCloseBtn', { timeout: 3000 });
  }
  // The flashed ids, read in the frame the flash first shows (before its 2.6 s timer can end it).
  const flashed = wiz ? await page.waitForFunction(() => {
    const ids = [...document.querySelectorAll('.flash-highlight')].map((el) => el.id);
    return ids.length ? ids : null;
  }, null, { timeout: 3000 }).then((h) => h.jsonValue(), () => []) : [];
  await settle(page);
  const r = await page.evaluate((q) => {
    const b = document.querySelector(q).getBoundingClientRect();
    const bar = document.getElementById('planStatusBar'), barR = bar.getBoundingClientRect();
    const barShown = getComputedStyle(bar).visibility === 'visible' && barR.height > 0;
    return { rect: { top: b.top, bottom: b.bottom, height: b.height }, win: window.innerHeight, scrollY: window.scrollY,
      barBottom: barShown ? barR.bottom : 0,
      closed: !document.getElementById('wizardModal').checkVisibility(), goals: document.getElementById('goalsOverlay').classList.contains('open') };
  }, want);
  ok(`3.13 ${tag}: the wizard's Done flashes ${want} only, scrolls it inside the window below the status bar, opens no goals pop-up`,
    wiz && r.closed && !r.goals && flashed.length === 1 && flashed[0] === want.slice(1) && r.rect.height > 0 && r.rect.top >= r.barBottom - 0.5 && r.rect.bottom <= r.win, { wiz, flashed, ...r });
}

async function check3(browser, file) {
  console.log(`\n${file}: check 3 (the goal chips in a pop-up, Goals ✎)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);

  // 3.1 The chips leave the dashboard; "Pick your goals ✎" in their place.
  const btn = await page.evaluate(() => { const b = document.getElementById('goalsEditBtn'); return b ? { text: b.textContent, h: b.getBoundingClientRect().height } : null; });
  ok('3.1 #guidanceGoals is not displayed on the phone dashboard', !(await shown(page, '#guidanceGoals')));
  ok('3.1 #goalsEditRow is displayed', await shown(page, '#goalsEditRow'));
  ok('3.1 #goalsEditBtn reads "Pick your goals ✎", 38 px or taller', !!btn && noVs(btn.text) === 'Pick your goals ✎' && btn.h >= 38, btn);
  // 3.9 Its size and its pencil.
  const sizes = await page.evaluate(() => { const b = document.getElementById('goalsEditBtn'); return b ? { btn: getComputedStyle(b).fontSize, word: getComputedStyle(document.getElementById('planVerdictWord')).fontSize, text: b.textContent } : null; });
  ok('3.9 #goalsEditBtn is 13.12px (.82rem), smaller than the verdict word', !!sizes && sizes.btn === '13.12px' && parseFloat(sizes.btn) < parseFloat(sizes.word), sizes);
  ok('3.9 its text ends in the text pencil (✎ U+FE0E)', !!sizes && sizes.text.endsWith('✎︎'), sizes && [...sizes.text].map((c) => c.codePointAt(0).toString(16)));

  // 3.2 The pop-up: a modal dialog inside the window, the chip box moved in, the focus trapped.
  let opened = await openGoals(page);
  const dlg = await page.evaluate(() => { const d = document.getElementById('goalsDialog'); return d ? { role: d.getAttribute('role'), modal: d.getAttribute('aria-modal') } : null; });
  ok('3.2 "Goals ✎" opens #goalsDialog, role="dialog", aria-modal="true"', opened && !!dlg && dlg.role === 'dialog' && dlg.modal === 'true', { opened, dlg });
  let g = await goalsView(page);
  ok('3.2 #guidanceGoals is in #goalsDialogBody and the focus is in the pop-up', g.parent === 'goalsDialogBody' && g.inDialog, g);
  for (const w of [320, 375, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    await settle(page);
    const r = opened ? await rect(page, '#goalsDialog') : null;
    const ov = await overflow(page);
    ok(`3.2 the pop-up is inside the window at ${w} px, no page overflow`, !!r && r.left >= 0 && r.right <= w && r.top >= 0 && r.bottom <= 844 && !ov, { r, ov });
  }
  const chips = await dialogChips(page);
  for (let i = 0; i < chips.length + 2; i++) await page.keyboard.press('Tab');
  g = await goalsView(page);
  ok(`3.2 after Tab pressed ${chips.length + 2} times the focus is still in the pop-up`, opened && g.inDialog, g);

  // 3.3 A chip in the pop-up chooses a goal; its answer shows on the dashboard; the button reads "Goals ✎".
  if (opened) await page.click('#goalsDialog [data-goal="spend"]');
  await flushGuidance(page);
  g = await goalsView(page);
  const ans = await page.evaluate(() => { const b = document.getElementById('goalAnswers'); return { hidden: b.hidden, spend: !!b.querySelector('[data-goal-answer="spend"]') }; });
  const label = await page.evaluate(() => document.getElementById('goalsEditBtn')?.textContent);
  ok('3.3 a chip in the pop-up adds spend to guidanceGoals', g.goals.includes('spend'), g.goals);
  ok('3.3 #goalAnswers is shown with the spend answer', !ans.hidden && ans.spend, ans);
  ok('3.3 #goalsEditBtn reads "Goals ✎"', noVs(label) === 'Goals ✎', label);

  // 3.4 Escape, the overlay and × close it; the focus returns to the button; the chip box goes back to the card.
  if (await goalsShown(page)) await page.keyboard.press('Escape');
  await until(page, () => !document.getElementById('goalsDialog')?.checkVisibility());
  g = await goalsView(page);
  ok('3.4 Escape closes the pop-up, the focus on #goalsEditBtn, the chip box back in #guidanceCard', !g.dialogShown && g.active === 'goalsEditBtn' && g.parent === 'guidanceCard', g);
  opened = await openGoals(page);
  if (opened) await page.mouse.click(5, 5);
  const byOverlay = opened && await until(page, () => !document.getElementById('goalsDialog')?.checkVisibility());
  ok('3.4 a click on the overlay at (5, 5) closes it', byOverlay, await goalsView(page));
  opened = await openGoals(page);
  if (opened) await page.click('#goalsCloseBtn');
  const byX = opened && await until(page, () => !document.getElementById('goalsDialog')?.checkVisibility());
  ok('3.4 × closes it', byX, await goalsView(page));

  // 3.5 Under a market scenario every chip is locked: the focus has only × to go to, and a click changes nothing.
  await page.evaluate(() => {
    const ageA = window.__test_getState().ageA;
    window.__test_runMarketScenario({ kind: 'crash', crashes: [{ age: ageA + 3, drop: 40, fallYears: 2, recoverPct: 50, recoverYears: 3, inflation: 9, bondReturn: 2 }] });
    window.__test_flushRender();
    window.__test_flushGuidance();
  });
  opened = await openGoals(page);
  const locked = await dialogChips(page);
  ok('3.5 under a market scenario every chip in the pop-up is disabled', opened && locked.length > 0 && locked.every((c) => c.disabled), locked);
  ok('3.5 the focus is on #goalsCloseBtn', opened && (await activeId(page)) === 'goalsCloseBtn', await activeId(page));
  if (opened) await page.keyboard.press('Tab');
  ok('3.5 a Tab keeps it there', opened && (await activeId(page)) === 'goalsCloseBtn', await activeId(page));
  const before = (await goalsView(page)).goals;
  await page.evaluate(() => document.querySelector('#goalsDialog [data-goal]')?.click());
  const after = (await goalsView(page)).goals;
  ok('3.5 a DOM click on a locked chip leaves guidanceGoals unchanged', JSON.stringify(before) === JSON.stringify(after), { before, after });
  if (await goalsShown(page)) await page.keyboard.press('Escape');
  await page.evaluate(() => { window.__test_revertMarketScenario(); window.__test_flushRender(); window.__test_flushGuidance(); });

  // 3.6 Single: no couples-only chip in the pop-up.
  await page.evaluate(() => {
    const el = document.getElementById('singlePerson');
    el.checked = true;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    window.__test_flushRender();
    window.__test_flushGuidance();
  });
  opened = await openGoals(page);
  const single = await dialogChips(page);
  ok('3.6 single: the pop-up shows chips and no couples-only one (survivor)', opened && single.length > 0 && !single.some((c) => c.key === 'survivor'), single);
  if (await goalsShown(page)) await page.keyboard.press('Escape');
  await closePage(context, errors, `${file}, 3.1-3.6`);

  // 3.7 Example mode: "Goals ✎" works there too.
  ({ context, page, errors } = await openPhone(browser, file));
  await page.evaluate(() => document.getElementById('exampleBtn').click());
  ok('3.7 example mode: #goalsEditRow is displayed, the rest of the guidance card is not', (await shown(page, '#goalsEditRow')) && !(await shown(page, '#guidanceCard')));
  await closePage(context, errors, `${file}, 3.7`);

  // 3.8 Crossing 820 px with the pop-up open closes it and gives the card its chips back.
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  opened = await openGoals(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const crossed = await until(page, () => !document.getElementById('goalsDialog')?.checkVisibility() && document.getElementById('guidanceGoals').parentElement.id === 'guidanceCard');
  g = await goalsView(page);
  ok('3.8 390 → 1280 with the pop-up open: it closes, the chip box is back in #guidanceCard and displayed', opened && crossed && !g.dialogShown && g.parent === 'guidanceCard' && g.chipsShown, { opened, g });
  await closePage(context, errors, `${file}, 3.8 crossing`);
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }));
  await endExample(page);
  ok('3.8 1280: #goalsEditRow is not displayed', !(await shown(page, '#goalsEditRow')));
  ok('3.8 1280: the chips are displayed in the card', (await shown(page, '#guidanceGoals')) && (await page.evaluate(() => document.getElementById('guidanceGoals').parentElement.id)) === 'guidanceCard');
  await closePage(context, errors, `${file}, 3.8 1280`);

  // 3.10 The answers one line each; a tap opens one, a second folds it; the chart still starts in the first screen.
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  const picked = await pickThreeGoals(page);
  ok('3.10 three goals chosen, three answers', threeOk(picked), picked);
  let lines = await answerLines(page);
  ok('3.10 three goals: three answers, each one line, its question role="button" aria-expanded="false"',
    lines.length === 3 && lines.every((l) => l.one && l.role === 'button' && l.exp === 'false' && l.tab === '0'), lines);
  ok('3.10 the answers\' chevron is not displayed', !(await shown(page, '#goalAnswers > .banner-toggle')));
  if (lines.length >= 2) await tapAnswerText(page, 1);
  lines = await answerLines(page);
  ok('3.10 a tap on the second answer opens it (past one line, aria-expanded="true")', lines.length >= 2 && !lines[1].one && lines[1].open && lines[1].exp === 'true', lines[1]);
  await flushGuidance(page);
  lines = await answerLines(page);
  ok('3.10 a render keeps it open', lines.length >= 2 && !lines[1].one && lines[1].exp === 'true', lines[1]);
  if (lines.length >= 2) await tapAnswerText(page, 1);
  lines = await answerLines(page);
  ok('3.10 a second tap folds it to one line', lines.length >= 2 && lines[1].one && lines[1].exp === 'false', lines[1]);
  // The chart's top with three goals at scroll 0 is printed, not asserted, here: it reaches the first screen (804 of 844 in the
  // prototype) only once "Fill these in next" and the tiles fold too (Tasks 4 and 5), whose checks assert it.
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  console.log(`  info 3.10 three goals at 390×844, scroll 0: #mainChartCard top ${(await rect(page, '#mainChartCard')).top} (window ${await page.evaluate(() => window.innerHeight)})`);
  // 3.12 Focusing a folded answer's link (a tab stop cut off behind the ellipsis) opens its answer, so the link shows.
  const li = await page.evaluate(() => [...document.querySelectorAll('#goalAnswers > .goal-answer')].findIndex((a) => {
    const l = a.querySelector('.goal-answer-link');
    return !a.classList.contains('goal-answer-open') && l && !l.hidden;
  }));
  if (li >= 0) await page.evaluate((n) => document.querySelectorAll('#goalAnswers > .goal-answer')[n].querySelector('.goal-answer-link').focus(), li);
  const focused = li >= 0 ? await page.evaluate((n) => {
    const a = document.querySelectorAll('#goalAnswers > .goal-answer')[n], l = a.querySelector('.goal-answer-link');
    const ar = a.getBoundingClientRect(), lr = l.getBoundingClientRect();
    return { focused: document.activeElement === l, open: a.classList.contains('goal-answer-open'), exp: a.querySelector('.goal-answer-q').getAttribute('aria-expanded'),
      link: { top: lr.top, bottom: lr.bottom, left: lr.left, right: lr.right }, answer: { top: ar.top, bottom: ar.bottom, left: ar.left, right: ar.right },
      inside: lr.top >= ar.top - 0.5 && lr.bottom <= ar.bottom + 0.5 && lr.left >= ar.left - 0.5 && lr.right <= ar.right + 0.5 };
  }, li) : null;
  lines = await answerLines(page);
  ok('3.12 focusing a folded answer\'s link opens that answer (aria-expanded="true"), the link inside its box',
    li >= 0 && !!focused && focused.focused && focused.open && focused.exp === 'true' && focused.inside && !lines[li].one, { li, focused, line: li >= 0 ? lines[li] : null });
  // 3.13 The wizard's Done with goals chosen: the goal answers are scrolled to and flashed (not the folded guidance card).
  await wizardDone(page, '#goalAnswers', 'three goals');
  await closePage(context, errors, `${file}, 3.10`);
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  await wizardDone(page, '#goalsEditRow', 'no goal');
  await closePage(context, errors, `${file}, 3.13 no goal`);

  // 3.11 A collapse saved on the desktop does not lock the phone.
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }));
  await endExample(page);
  const two = await page.evaluate(() => [...document.querySelectorAll('#guidanceCard .guidance-chip')].filter((c) => c.checkVisibility() && !c.disabled).slice(0, 2).map((c) => c.dataset.goal));
  for (const k of two) await page.click(`#guidanceCard [data-goal="${k}"]`);
  await flushGuidance(page);
  if (await shown(page, '#goalAnswers > .banner-toggle')) await page.click('#goalAnswers > .banner-toggle');
  const collapsed = await page.evaluate(() => document.getElementById('goalAnswers').classList.contains('banner-collapsed'));
  ok('3.11 1280: the goal answers collapse with their chevron', collapsed);
  await page.setViewportSize(PHONE);
  await until(page, () => window.matchMedia('(max-width:820px)').matches);
  await settle(page);
  lines = await answerLines(page);
  ok('3.11 at 390 each answer is one line with a phone toggle', lines.length === 2 && lines.every((l) => l.one && l.role === 'button'), lines);
  if (lines.length) await tapAnswerText(page, 0);
  lines = await answerLines(page);
  ok('3.11 at 390 a tap opens one in full', lines.length > 0 && !lines[0].one && lines[0].exp === 'true', lines[0]);
  await page.setViewportSize({ width: 1280, height: 900 });
  await until(page, () => !window.matchMedia('(max-width:820px)').matches);
  await settle(page);
  lines = await answerLines(page);
  const still = await page.evaluate(() => document.getElementById('goalAnswers').classList.contains('banner-collapsed'));
  ok('3.11 back at 1280 the box is still collapsed, every answer one line, no phone toggle or open class',
    still && lines.length === 2 && lines.every((l) => l.one && !l.open && l.role === null && l.exp === null && l.tab === null), { still, lines });
  await closePage(context, errors, `${file}, 3.11`);
}

// --- Check 4: "Fill these in next" in one line (A5) ---
const guidanceView = (page) => page.evaluate(() => {
  const card = document.getElementById('guidanceCard');
  const head = document.getElementById('guidanceHeadText');
  const vis = (id) => { const el = document.getElementById(id); return !!el && el.checkVisibility(); };
  return {
    list: vis('guidanceList'), more: vis('guidanceMoreBtn'), other: vis('guidanceOther'),
    head: !!card.querySelector('.guidance-head') && card.querySelector('.guidance-head').checkVisibility(),
    review: vis('reviewEstimatesBtn'), cardH: card.getBoundingClientRect().height,
    open: card.hasAttribute('data-open'), none: card.hasAttribute('data-none'),
    chev: head ? getComputedStyle(head, '::after').content : null,
    role: head ? head.getAttribute('role') : 'no-element', exp: head ? head.getAttribute('aria-expanded') : 'no-element', tab: head ? head.getAttribute('tabindex') : 'no-element',
  };
});
const headLine = (page) => page.evaluate(() => {
  const h = document.querySelector('#guidanceCard > .guidance-head');
  const lh = parseFloat(getComputedStyle(h).lineHeight) || parseFloat(getComputedStyle(h).fontSize) * 1.2;
  const r = document.getElementById('reviewEstimatesBtn').getBoundingClientRect();
  return { h: h.getBoundingClientRect().height, lh, text: h.innerText.replace(/\s+/g, ' ').trim(), revLeft: r.left, revRight: r.right, win: window.innerWidth, revShown: r.width > 0 };
});

async function check4(browser, file) {
  console.log(`\n[${file}] check 4: Fill these in next in one line`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);
  let g = await guidanceView(page);
  ok('4.1 390: the list, "Show more" and "Everything else" are not displayed; the head and Review → are',
    !g.list && !g.more && !g.other && g.head && g.review, g);
  ok('4.1 390: the card is at most 90 px tall; the head text is a collapsed button', g.cardH <= 90 && g.role === 'button' && g.exp === 'false' && g.chev === '" ▾"', g);
  await page.click('#guidanceHeadText', { timeout: 3000 });
  g = await guidanceView(page);
  ok('4.2 a tap on the head opens the list (data-open, aria-expanded="true")', g.list && g.open && g.exp === 'true' && g.chev === '" ▴"', g);
  await page.click('#guidanceHeadText', { timeout: 3000 });
  g = await guidanceView(page);
  ok('4.2 a second tap closes it', !g.list && !g.open && g.exp === 'false', g);
  await page.focus('#guidanceHeadText', { timeout: 3000 });
  await page.keyboard.press('Enter');
  g = await guidanceView(page);
  ok('4.3 Enter on the focused head opens the list', g.list && g.open && g.exp === 'true', g);
  await page.keyboard.press('Space');
  g = await guidanceView(page);
  ok('4.3 Space closes it', !g.list && !g.open && g.exp === 'false', g);
  // 4.5 (first part): one line, text, the chevron
  const chev = await shown(page, '#guidanceCard > .banner-toggle');
  ok('4.5 the card\'s banner chevron is not displayed on the phone', !chev);
  await page.click('#reviewEstimatesBtn');
  const walk = await until(page, () => !document.getElementById('reviewNav').hidden && document.getElementById('reviewNav').checkVisibility());
  const scr = await page.evaluate(() => document.querySelector('.app-body').dataset.phoneScreen);
  g = await guidanceView(page);
  ok('4.4 Review → starts the walk (#reviewNav displayed, screen section) and does not open the list', walk && scr === 'section' && !g.open, { walk, scr, g });
  if (await shown(page, '#reviewNavClose')) await page.click('#reviewNavClose');
  await closePage(context, errors, `${file}, 4.1-4.4`);

  // One page, resized through the widths (no 820 px crossing).
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  for (const w of [390, 360, 320]) {
    await page.setViewportSize({ width: w, height: 844 });
    await until(page, (ww) => window.innerWidth === ww, w);
    await settle(page);
    const l = await headLine(page);
    ok(`4.5 ${w}: the head is one line, "Fill in next (N of M)" then " · Review →", Review → inside the window`,
      l.h < l.lh * 1.5 && /^Fill in next \(\d+ of \d+\)\s* · Review →$/.test(l.text) && l.revShown && l.revLeft >= 0 && l.revRight <= l.win, l);
    ok(`4.5 ${w}: no horizontal overflow`, !(await overflow(page)));
  }
  await closePage(context, errors, `${file}, 4.5 widths`);
  // A collapse saved at 1280 does not lock the phone; the desktop still shows it collapsed.
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }));
  await endExample(page);
  await page.click('#guidanceCard > .banner-toggle');
  await page.setViewportSize(PHONE);
  await until(page, () => window.matchMedia('(max-width:820px)').matches);
  await settle(page);
  await page.click('#guidanceHeadText', { timeout: 3000 });
  g = await guidanceView(page);
  ok('4.5 a collapse saved at 1280, then 390: a tap on the head still opens the list', g.list && g.open, g);
  await page.setViewportSize({ width: 1280, height: 900 });
  await until(page, () => !window.matchMedia('(max-width:820px)').matches);
  await settle(page);
  const openAttr = await page.evaluate(() => document.getElementById('guidanceCard').hasAttribute('data-open'));
  ok('4.8 the list open at 390, then crossed to 1280: no data-open on #guidanceCard', !openAttr, { openAttr });
  const collapsedBack = await page.evaluate(() => document.getElementById('guidanceCard').classList.contains('banner-collapsed'));
  g = await guidanceView(page);
  ok('4.5 back at 1280 the card is collapsed (list not displayed)', collapsedBack && !g.list, { collapsedBack, g });
  await closePage(context, errors, `${file}, 4.5 saved collapse`);

  // 4.6 Desktop: the list shows with no click; the head text is no button.
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }));
  await endExample(page);
  g = await guidanceView(page);
  ok('4.6 1280: the list is displayed with no click; the head text has no role and no tabindex', g.list && g.role === null && g.tab === null && g.exp === null, g);
  await closePage(context, errors, `${file}, 4.6`);

  // 4.7 Nothing ranked: the one line of the list shows, the head does not.
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  // Only the ranked rows are dismissed (the rows ranked next take their place, so a few rounds), leaving "Everything else"
  // non-empty under data-none.
  for (let round = 0; round < 8; round++) {
    if (await page.evaluate(() => document.getElementById('guidanceCard').hasAttribute('data-none'))) break;
    await page.evaluate(() => {
      const snap = window.__test_guidance();
      const ids = snap.ranked.map((r) => r.id);
      window.__test_editState((s) => { s.dismissedEstimates = [...new Set([...(s.dismissedEstimates || []), ...ids])]; });
      // A state edit alone repaints nothing: a one-dollar edit of spending (no longer an estimate) makes the full render.
      const el = document.getElementById('spending');
      el.value = String(window.__test_getState().spending + 1);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      window.__test_flushRender();
      window.__test_flushGuidance();
    });
  }
  g = await guidanceView(page);
  const txt = await page.evaluate(() => { const l = document.getElementById('guidanceList'); return { text: l.innerText.trim(), h: l.getBoundingClientRect().height }; });
  ok('4.7 nothing ranked: data-none, the head not displayed, the list displayed with text and a height',
    g.none && !g.head && g.list && txt.text.length > 0 && txt.h > 0, { g, txt });
  const other = await page.evaluate(() => { const o = document.getElementById('guidanceOther'); return { hidden: o.hidden, shown: o.checkVisibility(), other: window.__test_guidance().other.length, h: o.getBoundingClientRect().height }; });
  ok('4.7 nothing ranked, other rows left: "Everything else" is shown and displayed (not folded away)', !other.hidden && other.shown && other.other > 0, other);
  await closePage(context, errors, `${file}, 4.7`);
}

// --- Check 5: the metric tiles two to a row and compact, the detail behind a tap (A6) ---
const KICKERS = [
  ['Investable at retirement', 'At retirement'],
  ['Rule-of-thumb nest egg', 'Rule of thumb'],
  ['Investments last through', 'Lasts to'],
];
// The three tiles (by their figure's id, in DOM order), their boxes and states, the grid's box and the open detail.
const tilesView = (page) => page.evaluate(() => {
  const grid = document.querySelector('.metrics-primary'), gr = grid.getBoundingClientRect();
  const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
  const tiles = [...grid.querySelectorAll(':scope > .metric')].map((t) => {
    const k = t.querySelector(':scope > .kicker');
    return { fig: t.querySelector('strong').id, ...box(t), open: t.classList.contains('metric-open'), minH: t.style.minHeight,
      exp: k.getAttribute('aria-expanded'), controls: k.getAttribute('aria-controls'), role: k.getAttribute('role'),
      after: getComputedStyle(t, '::after').content, border: getComputedStyle(t).borderTopColor,
      children: [...t.children].map((c) => c.id || c.className) };
  });
  const d = document.getElementById('metricDetail');
  const detail = d ? { ...box(d), prev: d.previousElementSibling && d.previousElementSibling.querySelector('strong')?.id,
    parentIsGrid: d.parentElement === grid, count: document.querySelectorAll('#metricDetail').length,
    children: [...d.children].map((c) => ({ key: c.id || c.className, shown: c.checkVisibility(), text: c.textContent })),
    border: getComputedStyle(d).borderTopColor, notchX: parseFloat(getComputedStyle(d).getPropertyValue('--notch-x')),
    role: d.getAttribute('role'), label: d.getAttribute('aria-label') } : null;
  const probe = document.createElement('span');
  probe.style.color = 'var(--blue)';
  document.body.appendChild(probe);
  const blue = getComputedStyle(probe).color;
  probe.remove();
  return { grid: box(grid), gridH: gr.height, tiles, detail, blue, win: window.innerWidth };
});
// The closed tiles' compact look: what each hides, the funded lines one line, the short kickers, the ▾.
const compactView = (page) => page.evaluate(() => {
  const shownAll = (q) => [...document.querySelectorAll(q)].filter((el) => el.closest('.metrics-primary > .metric')).map((el) => el.checkVisibility());
  const funded = ['fireNumberLeavesOut'].map((id) => {
    const el = document.getElementById(id);
    if (!el) return { id, missing: true };
    const sub = el.parentElement, tile = sub.parentElement;
    return { id, text: el.textContent, shown: el.checkVisibility(), lines: el.getClientRects().length, cut: sub.scrollWidth > sub.clientWidth || tile.scrollWidth > tile.clientWidth };
  });
  // Each short kicker's ::before (a block): one line when the kicker's height is under 1.5 of its line height; the text's own
  // width (measured in its font) against the kicker's prints as info.
  const ctx = document.createElement('canvas').getContext('2d');
  const kickers = [...document.querySelectorAll('.metrics-primary > .metric > .kicker')].map((k) => {
    const b = getComputedStyle(k, '::before');
    const lh = b.lineHeight === 'normal' ? parseFloat(b.fontSize) * 1.2 : parseFloat(b.lineHeight);
    ctx.font = `${b.fontWeight} ${b.fontSize} ${b.fontFamily}`;
    const text = b.textTransform === 'uppercase' ? (k.dataset.short || '').toUpperCase() : (k.dataset.short || '');
    const textW = ctx.measureText(text).width + (parseFloat(b.letterSpacing) || 0) * text.length;
    return { text: k.textContent, short: k.dataset.short, size: getComputedStyle(k).fontSize, before: b.fontSize,
      h: k.getBoundingClientRect().height, lh, one: k.getBoundingClientRect().height < 1.5 * lh, ws: b.whiteSpace,
      textW: Math.round(textW * 10) / 10, boxW: Math.round(k.getBoundingClientRect().width * 10) / 10 };
  });
  return { hidden: { swr: shownAll('.swr-row'), basis: shownAll('.metric-basis'), sub: shownAll('#retireAssetsSub, #lastsSub'), rest: shownAll('.metric-rest') }, funded, kickers };
});
const sameNums = (a, b) => Math.abs(a - b) < 0.5;
// "$1.2M" → 1200000; "$850K" → 850000.
const compactNum = (s) => { const m = String(s).replace(/[$,\s]/g, '').match(/^(-?[\d.]+)([KMB]?)$/i); if (!m) return NaN; return parseFloat(m[1]) * ({ '': 1, K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()]); };
// The nest egg's line wraps in the narrow tile, to three lines at most, with none of its text cut.
const fundedFits = (c) => c.funded.every((f) => !f.missing && f.shown && /^Leaves out (Social Security|CPP and OAS)$/.test(f.text) && f.lines <= 3 && !f.cut);
const tileByFig = (v, fig) => v.tiles.find((t) => t.fig === fig);
const TILE_ORDER = ['retireAssets', 'fireNumber', 'lastsTo'];
// 5.1: each short kicker is one line (nowrap, cut with an ellipsis when it does not fit); the widths print as info.
function kickerLines(c, width) {
  console.log(`  info 5.1 ${width} px kickers (text width / box width): ${c.kickers.map((k) => `${k.short} ${k.textW}/${k.boxW}`).join(', ')}`);
  ok(`5.1 each short kicker is one line, nowrap (${width} px)`, c.kickers.length === 3 && c.kickers.every((k) => k.one && k.ws === 'nowrap'), c.kickers);
}

async function check5(browser, file) {
  console.log(`\n${file}: check 5 (the metric tiles three to a row, two under 360 px, the detail behind a tap)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);

  // 5.1 Three to a row, compact, equal heights; the closed tiles hide the detail; the short kickers and the ▾.
  let v = await tilesView(page);
  const lefts = [...new Set(v.tiles.map((t) => Math.round(t.left)))];
  ok('5.1 the three tiles in one row', v.tiles.length === 3 && lefts.length === 3 && v.tiles.every((t) => sameNums(t.top, v.tiles[0].top)), v.tiles);
  ok('5.1 .metrics-primary is 200 px tall or less', v.gridH <= 200, v.gridH);
  ok('5.1 the tiles are the same height', v.tiles.every((t) => sameNums(t.height, v.tiles[0].height)), v.tiles.map((t) => t.height));
  let c = await compactView(page);
  ok('5.1 closed tiles: .swr-row, .metric-basis, #retireAssetsSub, #lastsSub and .metric-rest are not displayed',
    [...c.hidden.swr, ...c.hidden.basis, ...c.hidden.sub, ...c.hidden.rest].every((s) => s === false) && c.hidden.rest.length === 1 && c.hidden.swr.length === 1, c.hidden);
  ok('5.1 #fireNumberLeavesOut displayed, what the target leaves out, not cut (390)', fundedFits(c), c.funded);
  ok('5.1 each kicker: font-size 0px, its ::before not, the full text, data-short the short one',
    c.kickers.length === 3 && c.kickers.every((k, i) => k.size === '0px' && k.before !== '0px' && k.text === KICKERS[i][0] && k.short === KICKERS[i][1]), c.kickers);
  ok('5.1 each tile\'s ::after starts with "▾"', v.tiles.every((t) => t.after.startsWith('"▾"')), v.tiles.map((t) => t.after));
  kickerLines(c, 390);

  // 5.2 A tap on tile 2 (the right column): the detail row under row 1; the tiles never move.
  const before = v;
  await page.click('#fireNumber');
  const checkOpen2 = async (tag) => {
    v = await tilesView(page);
    const t2 = tileByFig(v, 'fireNumber'), d = v.detail;
    ok(`5.2${tag} tile 2 has metric-open, its kicker aria-expanded="true" aria-controls="metricDetail"`, t2.open && t2.exp === 'true' && t2.controls === 'metricDetail', t2);
    ok(`5.2${tag} the tiles' order, lefts and widths unchanged; tiles 1-2 keep their top (in the grid: a render can move the grid)`,
      JSON.stringify(v.tiles.map((t) => t.fig)) === JSON.stringify(TILE_ORDER) && v.tiles.every((t, i) => sameNums(t.left, before.tiles[i].left) && sameNums(t.width, before.tiles[i].width)) &&
      sameNums(v.tiles[0].top - v.grid.top, before.tiles[0].top - before.grid.top) && sameNums(v.tiles[1].top - v.grid.top, before.tiles[1].top - before.grid.top), { now: v.tiles, grid: v.grid, before: before.tiles, gridBefore: before.grid });
    ok(`5.2${tag} each tile's height unchanged on open (the open tile keeps its short kicker)`,
      v.tiles.every((t, i) => Math.abs(t.height - before.tiles[i].height) <= 0.5), { now: v.tiles.map((t) => t.height), before: before.tiles.map((t) => t.height) });
    ok(`5.2${tag} #metricDetail is right after the row (its last tile), one of it, in the grid`, !!d && d.prev === 'lastsTo' && d.parentIsGrid && d.count === 1, d);
    ok(`5.2${tag} the detail sits under the row, spans the sheet inside its padding, inside the window`,
      !!d && d.top >= Math.max(...v.tiles.map((t) => t.bottom)) && sameNums(d.left, v.tiles[0].left) && sameNums(d.right, v.tiles[2].right) && d.left >= 0 && d.right <= v.win, { d, tiles: v.tiles, grid: v.grid });
    const keys = d ? d.children.map((ch) => ch.key) : [];
    ok(`5.2${tag} the detail: the title (the full kicker), #fireNumberSub, .metric-basis, .swr-row, all displayed`,
      !!d && JSON.stringify(keys) === JSON.stringify(['metric-detail-title', 'fireNumberSub', 'metric-basis', 'swr-row']) && d.children.every((ch) => ch.shown) &&
      d.children[0].text === KICKERS[1][0] && /^Leaves out (Social Security and|CPP and OAS, plus) pensions; the verdict counts them$/.test(d.children[1].text) && / · you have \d+% today$/.test(d.children[2].text), d && d.children);
    ok(`5.2${tag} the detail is a labelled region`, !!d && d.role === 'region' && d.label === `${KICKERS[1][0]} details`, d && { role: d.role, label: d.label });
    ok(`5.2${tag} the tile's and the detail's border are --blue`, !!d && t2.border === v.blue && d.border === v.blue, { tile: t2.border, detail: d && d.border, blue: v.blue });
    ok(`5.2${tag} the notch points inside tile 2`, !!d && Number.isFinite(d.notchX) && d.left + d.notchX >= t2.left && d.left + d.notchX <= t2.right, { notchX: d && d.notchX, dLeft: d && d.left, t2 });
    ok(`5.2${tag} tile 2's ::after starts with "▴"`, t2.after.startsWith('"▴"'), t2.after);
  };
  await checkOpen2('');
  await page.evaluate(() => window.__test_flushRender());
  await checkOpen2(' (after __test_flushRender)');

  // 5.3 A tap inside the detail keeps it open; a typed rate reaches the figure.
  const fig0 = compactNum(await page.textContent('#fireNumber'));
  // Clicked unconditionally (3 s timeout): a box or button that cannot be clicked fails the check, quickly.
  const clickIn = (sel) => page.click(sel, { timeout: 3000 }).then(() => true, (e) => e.message.split('\n')[0]);
  let clicked = await clickIn('#metricDetail .swr-input');
  ok('5.3 a click on the rate box keeps the tile open', clicked === true && (await tilesView(page)).tiles[1].open && (await page.$('#metricDetail')) !== null, clicked);
  clicked = await clickIn('#metricDetail .info-tip');
  if (clicked === true) await page.keyboard.press('Escape');
  ok('5.3 a click on its info button (then Escape) keeps it open', clicked === true && (await tilesView(page)).tiles[1].open && (await page.$('#metricDetail')) !== null, clicked);
  if (await shown(page, '#metricDetail .swr-input')) {
    await page.fill('#metricDetail .swr-input', '5');
    await page.evaluate(() => { document.querySelector('#metricDetail .swr-input').dispatchEvent(new Event('change', { bubbles: true })); window.__test_flushRender(); });
  }
  const rate = await page.evaluate(() => window.__test_getState().fiWithdrawalRate);
  const fig1 = compactNum(await page.textContent('#fireNumber'));
  v = await tilesView(page);
  ok('5.3 the typed rate is 5, the figure smaller, the tile still open', rate === 5 && fig1 < fig0 && v.tiles[1].open && !!v.detail, { rate, fig0, fig1, open: v.tiles[1].open });

  // 5.4 Tile 3 opens, tile 2 closes with its parts back in order; the detail stays under the row; a second tap closes it.
  await page.click('#lastsTo');
  v = await tilesView(page);
  let t2 = tileByFig(v, 'fireNumber'), t3 = tileByFig(v, 'lastsTo');
  ok('5.4 tile 3 open, tile 2 closed with #fireNumberSub, .metric-basis, .swr-row back after its strong',
    t3.open && !t2.open && t2.exp === 'false' && JSON.stringify(t2.children) === JSON.stringify(['kicker', 'fireNumber', 'fireNumberSub', 'metric-basis', 'swr-row']), { t2, t3 });
  ok('5.4 the closed tile 2 has no inline min-height left', t2.minH === '', t2.minH);
  ok('5.4 #metricDetail is right after tile 3, below the row', !!v.detail && v.detail.prev === 'lastsTo' && v.detail.top >= v.tiles[2].bottom && v.detail.count === 1, v.detail);
  ok('5.4 the tiles\' order and lefts unchanged', JSON.stringify(v.tiles.map((t) => t.fig)) === JSON.stringify(TILE_ORDER) && v.tiles.every((t, i) => sameNums(t.left, before.tiles[i].left)), v.tiles);
  await page.click('#lastsTo');
  v = await tilesView(page);
  ok('5.4 a second tap closes it: no #metricDetail, no open tile', !v.detail && v.tiles.every((t) => !t.open), v);

  // 5.5 The keyboard: Enter opens, Space closes.
  await page.evaluate(() => document.getElementById('retireAssets').parentElement.querySelector('.kicker').focus());
  await page.keyboard.press('Enter');
  v = await tilesView(page);
  ok('5.5 Enter on the focused kicker opens tile 1', v.tiles[0].open && v.tiles[0].exp === 'true' && !!v.detail && v.detail.prev === 'lastsTo', { t1: v.tiles[0], detail: v.detail });
  await page.keyboard.press('Space');
  v = await tilesView(page);
  ok('5.5 Space closes it', !v.tiles[0].open && v.tiles[0].exp === 'false' && !v.detail, v.tiles[0]);
  await closePage(context, errors, `${file}, check 5, 390 px`);

  // 5.6 (and 5.1 at the narrow widths): the nest egg's line whole, one-line kickers, equal heights; no overflow and the open detail inside
  // the window. One page, resized through the widths (no 820 px crossing); the tile is closed again before the next width.
  ({ context, page, errors } = await openPhone(browser, file, { width: 320, height: 844 }));
  await endExample(page);
  for (const width of [320, 360, 375, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await until(page, (w) => window.innerWidth === w, width);
    await settle(page);
    c = await compactView(page);
    ok(`5.1 the nest egg's line is not cut (${width} px)`, fundedFits(c), c.funded);
    console.log(`  info 5.1 ${width} px nest egg line: ${c.funded.map((f) => f.lines)} lines`);
    kickerLines(c, width);
    v = await tilesView(page);
    ok(`5.1 the tiles of a row are the same height; three to a row from 360 px (${width} px)`, v.tiles.length === 3 && sameNums(v.tiles[1].height, v.tiles[0].height) && sameNums(v.tiles[1].top, v.tiles[0].top) && (width < 360 ? v.tiles[2].top >= v.tiles[0].bottom : sameNums(v.tiles[2].top, v.tiles[0].top)), v.tiles.map((t) => t.height));
    await page.click('#fireNumber', { timeout: 3000 });
    const open = !!(await page.$('#metricDetail'));
    ok(`5.6 ${width} px: a tile open, no page overflow, the detail inside the window`, open && !(await overflow(page)) && (await inside(page, '#metricDetail')),
      { open, detail: open ? await rect(page, '#metricDetail') : null });
    if (open) await page.click('#fireNumber', { timeout: 3000 });
    ok(`5.6 ${width} px: a second tap closes it`, !(await page.$('#metricDetail')));
  }
  await closePage(context, errors, `${file}, 5.6`);

  // 5.7 A page loaded at 1280: no detail, a click opens nothing; the reference order of each tile's children.
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }));
  await endExample(page);
  const desk = await tilesView(page);
  const deskCheck = async (tag) => {
    await page.click('#fireNumber');
    const d = await tilesView(page);
    const k = await page.evaluate(() => [...document.querySelectorAll('.metrics-primary > .metric > .kicker')].map((el) => ({ role: el.getAttribute('role'), tab: el.getAttribute('tabindex'), size: getComputedStyle(el).fontSize })));
    const swr = await page.evaluate(() => [...document.querySelectorAll('.metrics-primary .swr-row')].map((r) => r.checkVisibility()));
    ok(`5.7 ${tag}: a click on #fireNumber opens nothing (no metric-open, no #metricDetail)`, !d.detail && d.tiles.every((t) => !t.open), d);
    ok(`5.7 ${tag}: the kickers have no role and no tabindex, their font-size is not 0px`, k.every((x) => x.role === null && x.tab === null && x.size !== '0px'), k);
    ok(`5.7 ${tag}: the tile's .swr-row is displayed`, swr.length === 1 && swr.every(Boolean), swr);
    return d;
  };
  ok('5.7 loaded at 1280: no #metricDetail', !desk.detail);
  await deskCheck('loaded at 1280');
  await closePage(context, errors, `${file}, 5.7 loaded at 1280`);

  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  await page.click('#fireNumber');
  ok('5.7 a tile is open before the crossing', !!(await page.$('#metricDetail')));
  await page.setViewportSize({ width: 1280, height: 900 });
  await until(page, () => !window.matchMedia('(max-width:820px)').matches);
  await settle(page);
  v = await tilesView(page);
  ok('5.7 crossed to 1280: no metric-open and no #metricDetail', !v.detail && v.tiles.every((t) => !t.open), v);
  ok('5.7 crossed to 1280: no tile has an inline min-height', v.tiles.every((t) => t.minH === ''), v.tiles.map((t) => t.minH));
  ok('5.7 crossed to 1280: each tile\'s children in the markup\'s order', JSON.stringify(v.tiles.map((t) => t.children)) === JSON.stringify(desk.tiles.map((t) => t.children)),
    { crossed: v.tiles.map((t) => t.children), loaded: desk.tiles.map((t) => t.children) });
  ok('5.7 crossed to 1280: no aria-expanded on the kickers', v.tiles.every((t) => t.exp === null && t.role === null), v.tiles.map((t) => [t.exp, t.role]));
  await deskCheck('crossed to 1280');
  await closePage(context, errors, `${file}, 5.7 crossing`);
}

// --- Check 6: the chart card: "Chart options", the one-line subtitle, the view toggle, the plot's pads (A7) ---

// The subtitle's lines: one line is under 1.6 line heights tall (whether the text is cut, scrollWidth > clientWidth, prints as info).
const subView = (page) => page.evaluate(() => {
  const el = document.getElementById('chartSub'), cs = getComputedStyle(el);
  const lh = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.2 : parseFloat(cs.lineHeight);
  return { sw: el.scrollWidth, cw: el.clientWidth, h: el.getBoundingClientRect().height, lh, open: el.classList.contains('chart-sub-open'),
    exp: el.getAttribute('aria-expanded'), role: el.getAttribute('role'), ws: cs.whiteSpace };
});
const subOneLine = (s) => s.h < 1.6 * s.lh;
const subInfo = (tag, s) => console.log(`  info ${tag}: #chartSub ${s.sw > s.cw ? 'cut' : 'not cut'} (scrollWidth ${s.sw}, clientWidth ${s.cw}, height ${s.h})`);
// "Chart options", the chevron and the rows it folds.
const optsView = (page) => page.evaluate(() => {
  const vis = (id) => { const el = document.getElementById(id); return !!el && el.checkVisibility(); };
  const b = document.getElementById('chartOptionsBtn'), r = b && b.getBoundingClientRect();
  return {
    btn: b ? { shown: b.checkVisibility(), h: r.height, text: b.textContent, exp: b.getAttribute('aria-expanded') } : null,
    chevron: vis('chartToolbarToggleBtn'), group: vis('chartGroupRow'), sub: vis('projectionSubToggle'), log: vis('chartLogScaleRow'), xaxis: vis('chartXAxisRow'),
    collapsed: document.getElementById('mainChartCard').classList.contains('chart-toolbar-collapsed'),
    tops: [...document.querySelectorAll('#chartGroupToggle button')].map((x) => Math.round(x.getBoundingClientRect().top)),
  };
});
const foldedRows = (o) => !o.sub && !o.log && !o.xaxis;
const openRows = (o) => o.sub && o.log && o.xaxis;
// A click with a 3 s timeout: a control that cannot be clicked fails its check quickly, not after 30 s.
const tap = (page, sel) => page.click(sel, { timeout: 3000 }).then(() => true, (e) => e.message.split('\n')[0]);
// The view toggle: its box, its scroll, the fade class and its buttons' boxes.
const groupView = (page) => page.evaluate(() => {
  const t = document.getElementById('chartGroupToggle'), r = t.getBoundingClientRect();
  return { left: r.left, right: r.right, sw: t.scrollWidth, cw: t.clientWidth, more: t.classList.contains('more-right'),
    btns: [...t.querySelectorAll('button')].map((b) => { const br = b.getBoundingClientRect(); return { id: b.id, left: br.left, right: br.right }; }) };
});
const btnInGroup = (g, b) => b.left >= g.left - 0.5 && b.right <= g.right + 0.5;
// The canvas charts' pads (__test_chartPads) and the chart wrap against the card's content box.
const pads = (page) => page.evaluate(() => window.__test_chartPads ? window.__test_chartPads() : null);
const wrapView = (page) => page.evaluate(() => {
  const card = document.getElementById('mainChartCard'), wrap = card.querySelector('.chart-wrap');
  const cr = card.getBoundingClientRect(), wr = wrap.getBoundingClientRect(), cs = getComputedStyle(card), ws = getComputedStyle(wrap);
  return { cardL: cr.left, cardR: cr.right, bl: parseFloat(cs.borderLeftWidth), br: parseFloat(cs.borderRightWidth), pl: parseFloat(cs.paddingLeft),
    pr: parseFloat(cs.paddingRight), wrapL: wr.left, wrapR: wr.right, ml: ws.marginLeft, mr: ws.marginRight };
});
const DESK_PAD = { l: 66, r: 18, t: 16, b: 40 };
// The phone's left pad from the labels drawn, measured in the chart's own font: the widest + 13 (plot-pad.js).
const expectL = (page, labels) => page.evaluate((ls) => {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = '12px "Libre Franklin",Arial,sans-serif';
  return Math.ceil(Math.max(0, ...ls.map((t) => ctx.measureText(t).width))) + 13;
}, labels || []);
// A phone pad: l is the labels' width + 13 (under the desktop's 66), r is 10; l prints as info (it depends on the font).
async function phonePad(page, tag, pad) {
  const want = pad ? await expectL(page, pad.labels) : null;
  console.log(`  info ${tag}: l ${pad && pad.l} (labels ${pad && JSON.stringify(pad.labels)})`);
  ok(`${tag}: l is the widest label + 13, under 66, and r is 10`, !!pad && Array.isArray(pad.labels) && pad.labels.length > 0 && pad.l === want && pad.l < 66 && pad.r === 10, { pad, want });
}
const samePad = (p) => !!p && p.l === DESK_PAD.l && p.r === DESK_PAD.r && p.t === DESK_PAD.t && p.b === DESK_PAD.b;
// Switches the chart's view and runs the render (the deferred pass draws the historical and Monte Carlo views).
async function chartViewTo(page, id) {
  const clicked = await tap(page, '#' + id);
  await page.evaluate(() => window.__test_flushRender());
  return clicked;
}

async function check6(browser, file) {
  console.log(`\n${file}: check 6 (the chart card: Chart options, the one-line subtitle)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);

  // 6.1 Folded by default on the phone: the view toggle shows, in one row; the rest does not.
  let o = await optsView(page);
  ok('6.1 #chartOptionsBtn displayed, 38 px or taller, "Chart options ▾", aria-expanded="false"',
    !!o.btn && o.btn.shown && o.btn.h >= 38 && o.btn.text === 'Chart options ▾' && o.btn.exp === 'false', o.btn);
  ok('6.1 #chartToolbarToggleBtn not displayed', !o.chevron, o);
  ok('6.1 #chartGroupRow displayed, the four view buttons on one top', o.group && o.tops.length === 4 && o.tops.every((t) => t === o.tops[0]), o.tops);
  ok('6.1 #projectionSubToggle, #chartLogScaleRow and #chartXAxisRow not displayed', foldedRows(o), o);

  // 6.2 Chart options opens and folds them.
  let clicked = o.btn && o.btn.shown ? await tap(page, '#chartOptionsBtn') : 'no button';
  o = await optsView(page);
  ok('6.2 a click shows the three, "Chart options ▴", aria-expanded="true"', clicked === true && openRows(o) && o.btn.text === 'Chart options ▴' && o.btn.exp === 'true', { clicked, o });
  clicked = o.btn && o.btn.shown ? await tap(page, '#chartOptionsBtn') : 'no button';
  o = await optsView(page);
  ok('6.2 a second click hides them', clicked === true && foldedRows(o) && o.btn.text === 'Chart options ▾', { clicked, o });

  // 6.3 The view toggle works folded.
  clicked = await chartViewTo(page, 'chartGroupHistBtn');
  const hist = await page.evaluate(() => ({ checked: document.getElementById('chartGroupHistBtn').getAttribute('aria-checked'), hidden: document.getElementById('histSuccessCard').hidden }));
  ok('6.3 Historical: aria-checked="true" and #histSuccessCard shown', clicked === true && hist.checked === 'true' && !hist.hidden, { clicked, hist });
  await chartViewTo(page, 'chartGroupProjectionBtn');

  // 6.4 The subtitle: one line, a tap opens it in full, a second folds it.
  let s = await subView(page);
  ok('6.4 #chartSub is one line', subOneLine(s), s);
  subInfo('6.4 390', s);
  const h0 = s.h;
  clicked = await tap(page, '#chartSub');
  s = await subView(page);
  ok('6.4 a click opens it: chart-sub-open, aria-expanded="true", taller', clicked === true && s.open && s.exp === 'true' && s.h > h0, { clicked, s, h0 });
  await tap(page, '#chartSub');
  s = await subView(page);
  ok('6.4 a second click folds it to one line', !s.open && s.exp === 'false' && subOneLine(s), s);

  // 6.5 The expanded view shows the chevron and the options open; closing it folds them again.
  clicked = await tap(page, '#chartExpandBtn');
  await until(page, () => document.getElementById('mainChartCard').classList.contains('chart-expanded'));
  o = await optsView(page);
  ok('6.5 expanded: the chevron displayed, Chart options not, the options open',
    clicked === true && o.chevron && !(o.btn && o.btn.shown) && o.sub && o.log && !o.collapsed, { clicked, o });
  clicked = await tap(page, '#chartCollapseBtn');
  await until(page, () => !document.getElementById('mainChartCard').classList.contains('chart-expanded'));
  o = await optsView(page);
  ok('6.5 closed: the options folded again ("Chart options ▾", the three hidden)', clicked === true && !!o.btn && o.btn.shown && o.btn.text === 'Chart options ▾' && foldedRows(o), { clicked, o });

  // 6.6 Opened, then a reload: folded (the phone default is never saved).
  if (o.btn && o.btn.shown) await tap(page, '#chartOptionsBtn');
  await page.reload();
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  await page.evaluate(() => window.__test_flushRender());
  o = await optsView(page);
  ok('6.6 a reload after opening the options starts folded', !!o.btn && o.btn.shown && o.btn.text === 'Chart options ▾' && o.collapsed && foldedRows(o), o);
  await closePage(context, errors, `${file}, check 6, 390 px`);

  // 6.7 1280: no Chart options, no chevron, every row shown, the subtitle wraps and is no button.
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }));
  await endExample(page);
  o = await optsView(page);
  s = await subView(page);
  ok('6.7 1280: #chartOptionsBtn displayed, #chartToolbarToggleBtn not, the options folded', !!o.btn && o.btn.shown && !o.chevron && foldedRows(o), o);
  await page.click('#chartOptionsBtn');
  o = await optsView(page);
  ok('6.7 1280: a press shows #projectionSubToggle, #chartLogScaleRow, #chartXAxisRow', openRows(o), o);
  ok('6.7 1280: #chartSub wraps (white-space normal) and has no role', s.ws === 'normal' && s.role === null, s);
  await closePage(context, errors, `${file}, 6.7 at 1280`);

  // 6.8 The phone's middle and short widths: the subtitle one line, the head's buttons inside the window.
  for (const vp of [{ width: 600, height: 844 }, { width: 768, height: 1024 }, { width: 667, height: 375 }]) {
    const tag = `${vp.width}×${vp.height}`;
    ({ context, page, errors } = await openPhone(browser, file, vp));
    await endExample(page);
    s = await subView(page);
    ok(`6.8 ${tag}: #chartSub is one line`, subOneLine(s), s);
    subInfo(`6.8 ${tag}`, s);
    const ins = { expand: await inside(page, '#chartExpandBtn'), options: await inside(page, '#chartOptionsBtn') };
    ok(`6.8 ${tag}: #chartExpandBtn and #chartOptionsBtn inside the window`, ins.expand && ins.options,
      { ins, expand: await rect(page, '#chartExpandBtn'), options: (await page.$('#chartOptionsBtn')) ? await rect(page, '#chartOptionsBtn') : null });
    ok(`6.8 ${tag}: no page overflow`, !(await overflow(page)));
    await closePage(context, errors, `${file}, 6.8 at ${tag}`);
  }

  // 6.9 The view toggle: one row, the fade exactly while it overflows (whether it fits at 390 depends on the font: CI's is
  // wider, so the fit prints as info); at 320 it scrolls, with the fade while there is more to the right.
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  let g = await groupView(page);
  const vw = await page.evaluate(() => window.innerWidth);
  console.log(`  info 6.9 390: the toggle ${g.sw > g.cw + 1 ? 'scrolls' : 'fits'} (scrollWidth ${g.sw}, clientWidth ${g.cw})`);
  o = await optsView(page);
  ok('6.9 390: the four view buttons share one top', o.tops.length === 4 && o.tops.every((t) => t === o.tops[0]), o.tops);
  ok('6.9 390: more-right exactly when the toggle overflows (scrollWidth > clientWidth + 1)', g.more === (g.sw > g.cw + 1), g);
  ok('6.9 390: the toggle\'s right edge inside the window, no page overflow', g.right <= vw && !(await overflow(page)), { right: g.right, vw });
  await closePage(context, errors, `${file}, 6.9 at 390`);
  ({ context, page, errors } = await openPhone(browser, file, { width: 320, height: 844 }));
  await endExample(page);
  g = await groupView(page);
  ok('6.9 320: the toggle scrolls (scrollWidth > clientWidth) and has more-right', g.sw > g.cw && g.more, g);
  await page.evaluate(() => document.getElementById('chartGroupCashFlowBtn').scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  const gone = await until(page, () => !document.getElementById('chartGroupToggle').classList.contains('more-right'));
  g = await groupView(page);
  const cf = g.btns.find((b) => b.id === 'chartGroupCashFlowBtn');
  ok('6.9 320: Cash flow scrolled into view is inside the toggle, and more-right is gone', gone && !!cf && btnInGroup(g, cf) && !g.more, g);
  ok('6.9 320: no page overflow', !(await overflow(page)));
  await closePage(context, errors, `${file}, 6.9 at 320`);

  // 6.10 The plot fills the card (2× pixels, so the canvas's logical width is its CSS width).
  ({ context, page, errors } = await openPhone(browser, file, PHONE, { deviceScaleFactor: 2 }));
  await endExample(page);
  let pd = await pads(page);
  await phonePad(page, '6.10 390 projection', pd && pd.projection);
  let wv = await wrapView(page);
  ok('6.10 390: .chart-wrap bleeds 8 px into the card\'s padding on each side',
    sameNums(wv.wrapL, wv.cardL + wv.bl + wv.pl - 8) && sameNums(wv.wrapR, wv.cardR - wv.br - wv.pr + 8), wv);
  await chartViewTo(page, 'chartGroupHistBtn');
  ok('6.10 390: the historical view drew (the projection chart\'s record is tagged hist)', await until(page, () => window.__test_chartPads().projection?.view === 'hist'), (await pads(page)).projection);
  pd = await pads(page);
  await phonePad(page, '6.10 390 historical', pd && pd.projection && pd.projection.view === 'hist' ? pd.projection : null);
  await chartViewTo(page, 'chartGroupMcBtn');
  await until(page, () => window.__test_chartPads && window.__test_chartPads().mc);
  pd = await pads(page);
  await phonePad(page, '6.10 390 Monte Carlo', pd && pd.mc);
  await chartViewTo(page, 'chartGroupCashFlowBtn');
  pd = await pads(page);
  await phonePad(page, '6.10 390 cash flow', pd && pd.cashFlow);
  await closePage(context, errors, `${file}, 6.10 at 390`);
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }, { deviceScaleFactor: 2 }));
  await endExample(page);
  pd = await pads(page);
  ok('6.10 1280: the projection pad is { l: 66, t: 16, b: 40 }, its right one widened for the line-end labels', !!pd && samePad({ ...pd.projection, r: 18 }) && pd.projection.r > 60 && pd.projection.r < 120, pd);
  wv = await wrapView(page);
  ok('6.10 1280: the wrap\'s margins are 0', wv.ml === '0px' && wv.mr === '0px', wv);
  await chartViewTo(page, 'chartGroupHistBtn');
  await until(page, () => window.__test_chartPads().projection?.view === 'hist');
  pd = await pads(page);
  ok('6.10 1280: the historical view drew, its pad the same', !!pd && !!pd.projection && pd.projection.view === 'hist' && samePad(pd.projection), pd);
  await chartViewTo(page, 'chartGroupMcBtn');
  await until(page, () => window.__test_chartPads && window.__test_chartPads().mc);
  pd = await pads(page);
  ok('6.10 1280: the Monte Carlo pad is the same', !!pd && samePad(pd.mc), pd);
  await chartViewTo(page, 'chartGroupCashFlowBtn');
  pd = await pads(page);
  ok('6.10 1280: the cash flow pad is the same', !!pd && samePad(pd.cashFlow), pd);
  await closePage(context, errors, `${file}, 6.10 at 1280`);

  // 6.11 Crossing 820 px leaves the options folded (the default at every width).
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await until(page, () => !window.matchMedia('(max-width:820px)').matches);
  await settle(page);
  o = await optsView(page);
  ok('6.11 crossed to 1280: still folded, "Chart options ▾" displayed', o.collapsed && !!o.btn && o.btn.shown && o.btn.text === 'Chart options ▾', o);
  await page.setViewportSize(PHONE);
  await until(page, () => window.matchMedia('(max-width:820px)').matches);
  await until(page, () => document.getElementById('mainChartCard').classList.contains('chart-toolbar-collapsed'));
  o = await optsView(page);
  ok('6.11 back at 390: chart-toolbar-collapsed, "Chart options ▾"', o.collapsed && !!o.btn && o.btn.text === 'Chart options ▾', o);
  await closePage(context, errors, `${file}, 6.11 crossing`);
}

// --- Check 7: the target, the widths, the desktop (the sum of Tasks 1-6) ---

// The verdict word's and the chart card's tops at scroll 0 on the dashboard.
const targetView = (page) => page.evaluate(() => ({
  word: document.getElementById('planVerdictWord').getBoundingClientRect().top,
  card: document.getElementById('mainChartCard').getBoundingClientRect().top,
  win: window.innerHeight,
}));
// One line: the element's content height (less its padding and border) against its line height.
const oneLine = (page, sel) => page.evaluate((q) => {
  const el = document.querySelector(q), cs = getComputedStyle(el);
  const lh = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.2 : parseFloat(cs.lineHeight);
  const h = el.getBoundingClientRect().height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth);
  return { h, lh, one: h < 1.5 * lh };
}, sel);
const WIDTHS_72 = [[320, 640], [320, 844], [360, 844], [375, 844], [390, 844], [600, 844], [768, 1024], [667, 375]];

async function check7(browser, file) {
  console.log(`\n${file}: check 7 (the target, the widths, the desktop)`);
  // 7.1 The target at 390×844, no goal and three goals.
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);
  let t = await targetView(page);
  console.log(`  info 7.1 390×844 no goal: verdict word top ${t.word}, #mainChartCard top ${t.card}`);
  ok('7.1 390×844, no goal: the verdict word top is 110 or less', t.word <= 110, t);
  ok('7.1 390×844, no goal: #mainChartCard top is inside the window', t.card < t.win, t);
  const three = await pickThreeGoals(page);
  t = await targetView(page);
  console.log(`  info 7.1 390×844 three goals (${three.keys.join(', ')}): verdict word top ${t.word}, #mainChartCard top ${t.card}`);
  ok('7.1 390×844, three goals chosen, three answers', threeOk(three), three);
  ok('7.1 390×844, three goals: the verdict word top is 110 or less', t.word <= 110, t);
  ok('7.1 390×844, three goals: #mainChartCard top is inside the window', t.card < t.win, t);
  await closePage(context, errors, `${file}, 7.1 390`);

  // 7.1 At 320×640: the word, the title and the disclaimer each on their own.
  ({ context, page, errors } = await openPhone(browser, file, { width: 320, height: 640 }));
  await endExample(page);
  t = await targetView(page);
  console.log(`  info 7.1 320×640 no goal: verdict word top ${t.word}, #mainChartCard top ${t.card}`);
  ok('7.1 320×640: the verdict word top is 110 or less', t.word <= 110, t);
  const h1 = await oneLine(page, '.brand h1');
  ok('7.1 320×640: the title is one line', h1.one, h1);
  const disc = await oneLine(page, '.top-disclaimer');
  ok('7.1 320×640: the disclaimer strip is one line', disc.one, disc);
  const three3 = await pickThreeGoals(page);
  ok('7.1 320×640, three goals chosen, three answers', threeOk(three3), three3);
  t = await targetView(page);
  console.log(`  info 7.1 320×640 three goals: verdict word top ${t.word}, #mainChartCard top ${t.card}`);
  await closePage(context, errors, `${file}, 7.1 320`);

  // 7.2 No page overflow, the controls inside, after endExample and in example mode: one page per mode, resized through the
  // widths (all phone widths: no 820 px crossing). Every control is displayed in both.
  const CONTROLS_72 = ['#topbarMoreBtn', '#undoBtn', '#chartExpandBtn', '#goalsEditBtn', '.metrics-primary > .metric:nth-child(1)', '.metrics-primary > .metric:nth-child(2)', '.metrics-primary > .metric:nth-child(3)'];
  for (const mode of ['example', 'ended']) {
    ({ context, page, errors } = await openPhone(browser, file, { width: WIDTHS_72[0][0], height: WIDTHS_72[0][1] }));
    if (mode === 'ended') await endExample(page);
    else await page.evaluate(() => document.getElementById('exampleBtn').click());
    for (const [w, h] of WIDTHS_72) {
      await page.setViewportSize({ width: w, height: h });
      await until(page, (ww) => window.innerWidth === ww, w);
      await settle(page);
      const ov = await overflow(page);
      ok(`7.2 ${mode}, ${w}×${h}: no page overflow`, !ov, await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })));
      const bad = await page.evaluate((sels) => sels.map((s) => {
        const el = document.querySelector(s);
        if (!el) return { s, missing: true };
        if (!el.checkVisibility()) return { s, notDisplayed: true };
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= window.innerWidth ? null : { s, left: r.left, right: r.right, win: window.innerWidth };
      }).filter(Boolean), CONTROLS_72);
      ok(`7.2 ${mode}, ${w}×${h}: the ⋯, Undo, the expand button, Goals and the four tiles are displayed and inside the window`, bad.length === 0, bad);
    }
    await closePage(context, errors, `${file}, 7.2 ${mode}`);
  }

  // 7.3 The desktop at 1280×900: unchanged. (Not "one row": the desktop bar is untouched and wraps on some fonts.)
  const load = await openPhone(browser, file, { width: 1280, height: 900 });
  const topState = (pg) => pg.evaluate((ids) => ({
    children: [...document.querySelector('.topbar-actions').children].map((c) => c.id),
    shown: ids.map((id) => document.getElementById(id).checkVisibility()),
  }), DESKTOP_CHILDREN);
  const loaded = await topState(load.page);
  await closePage(load.context, load.errors, `${file}, 7.3 load`);
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }));
  await endExample(page);
  const d = await topState(page);
  ok('7.3 1280: the top bar children in the desktop order', JSON.stringify(d.children) === JSON.stringify(DESKTOP_CHILDREN), d.children);
  ok('7.3 1280: the controls displayed as at load', JSON.stringify(d.shown) === JSON.stringify(loaded.shown), { d: d.shown, loaded: loaded.shown });
  ok('7.3 1280: no ⋯', !(await shown(page, '#topbarMoreBtn')));
  const rects = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [id, { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }]; })), DESKTOP_CHILDREN);
  console.log(`  info 7.3 1280 control rects: ${JSON.stringify(rects)}`);
  ok('7.3 1280: the goal chips are in the card', (await shown(page, '#guidanceGoals')) && (await page.evaluate(() => document.getElementById('guidanceGoals').parentElement.id)) === 'guidanceCard');
  const kick = await page.evaluate(() => [...document.querySelectorAll('.metrics-primary > .metric > .kicker')].map((k) => ({ fs: getComputedStyle(k).fontSize, shown: k.checkVisibility() })));
  ok('7.3 1280: three full tiles, kickers not 0px', kick.length === 3 && kick.every((k) => k.shown && k.fs !== '0px'), kick);
  ok('7.3 1280: #chartOptionsBtn is displayed', await shown(page, '#chartOptionsBtn'));
  await closePage(context, errors, `${file}, 7.3`);
}

// --- Check 8: the dashboard's two-button bar and the Explore screen (B1) ---

// Waits until the phone shows a screen (the test hook's phoneScreen), or until the history's own entry names it (the back
// steps are asynchronous). entryIs is asserted only on a path made by the screens' own buttons and the back gesture.
const screenIs = (page, s) => until(page, (x) => window.__test_inputSection().phone === x, s);
const entryIs = (page, s) => until(page, (x) => history.state && history.state.fp === x, s);
// The tiles of #exploreTiles (Task 2 builds them): key, dimmed, name, line and box.
const tiles = (page) => page.evaluate(() => [...document.querySelectorAll('#exploreTiles .explore-tile')].map((t) => {
  const r = t.getBoundingClientRect(), name = t.querySelector('[id^="exploreName-"]'), line = t.querySelector('[id^="exploreLine-"]');
  return { key: t.dataset.explore, off: t.getAttribute('aria-disabled') === 'true', name: name ? name.textContent.trim() : '', line: line ? line.textContent.trim() : '', left: r.left, top: r.top, height: r.height };
}));

// 8.1 at one width: the bar and its two buttons, side by side, equal, 44 px, inside the window, each label on one line.
async function dashBarAt(page, width) {
  const b = await page.evaluate(() => {
    const bar = document.getElementById('dashBar');
    const one = (id) => {
      const el = document.getElementById(id);
      if (!el) return null;
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el), icon = el.querySelector('.rail-icon');
      const text = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
      let label = 0, labelH = 0;
      if (text) { const rg = document.createRange(); rg.selectNodeContents(text); const lr = rg.getBoundingClientRect(); label = lr.width; labelH = lr.height; }
      const lh = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.2 : parseFloat(cs.lineHeight);
      const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - (icon ? icon.getBoundingClientRect().width : 0) - parseFloat(cs.columnGap || cs.gap || 0);
      return { shown: el.checkVisibility(), top: r.top, left: r.left, right: r.right, width: r.width, height: r.height, sw: el.scrollWidth, cw: el.clientWidth, label, labelH, lh, room };
    };
    const br = bar ? bar.getBoundingClientRect() : null;
    return {
      bar: bar ? bar.checkVisibility() : null, barTop: br && br.top, win: window.innerWidth, winH: window.innerHeight,
      edit: one('editInputsBtn'), explore: one('exploreBtn'),
      barH: document.documentElement.style.getPropertyValue('--phone-bar-h'),
    };
  });
  const e = b.edit, x = b.explore;
  ok(`8.1 #dashBar is displayed (${width} px)`, b.bar === true, b.bar);
  ok(`8.1 #editInputsBtn and #exploreBtn are displayed (${width} px)`, !!e && !!x && e.shown && x.shown, { e, x });
  if (!e || !x) return;
  ok(`8.1 the two buttons share a top, widths within 1 px (${width} px)`, Math.abs(e.top - x.top) < 0.5 && Math.abs(e.width - x.width) <= 1, { e, x });
  ok(`8.1 each button is 44 px or taller (${width} px)`, e.height >= 44 && x.height >= 44, { e: e.height, x: x.height });
  ok(`8.1 each button is inside the window (${width} px)`, e.left >= 0 && e.right <= b.win && x.left >= 0 && x.right <= b.win, { e, x, win: b.win });
  for (const [name, s] of [['Edit inputs', e], ['Explore', x]]) {
    console.log(`  info 8.1 ${width} px "${name}": label ${s.label.toFixed(1)} px, room ${s.room.toFixed(1)} px`);
    ok(`8.1 "${name}" is one line and not cut (${width} px)`, s.labelH < 1.5 * s.lh && s.sw <= s.cw, s);
  }
  const want = Math.ceil(b.winH - b.barTop) + 'px';
  ok(`8.1 --phone-bar-h is measured from #dashBar (${width} px)`, b.barH === want, { barH: b.barH, want });
}
const screenView = (page) => page.evaluate(() => ({
  phone: window.__test_inputSection().phone,
  attr: document.getElementById('appBody').dataset.phoneScreen,
  state: history.state && { fp: history.state.fp, depth: history.state.depth },
  explore: !!document.getElementById('exploreScreen') && document.getElementById('exploreScreen').checkVisibility(),
  main: document.querySelector('main').checkVisibility(),
  dashBar: !!document.getElementById('dashBar') && document.getElementById('dashBar').checkVisibility(),
  rail: document.getElementById('categoryRail').checkVisibility(),
  active: document.activeElement && document.activeElement.id,
  activeText: document.activeElement && document.activeElement.textContent.trim(),
  back: document.getElementById('exploreBackBtn') && { text: document.getElementById('exploreBackBtn').textContent.replace(/\s+/g, ' ').trim(), h: document.getElementById('exploreBackBtn').getBoundingClientRect().height },
  scrollY: window.scrollY,
}));
// Taps a button when it is displayed; false (no click, so no 30 s wait) when it is not.
async function tapShown(page, sel) {
  if (!(await shown(page, sel))) return false;
  await page.click(sel, { timeout: 3000 });
  return true;
}

async function check8(browser, file) {
  console.log(`\n${file}: check 8 (the two-button bar and the Explore screen)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);
  await dashBarAt(page, 390);
  await page.setViewportSize({ width: 320, height: 844 });
  await until(page, () => window.innerWidth === 320);
  await settle(page);
  await dashBarAt(page, 320);
  await page.setViewportSize(PHONE);
  await until(page, () => window.innerWidth === 390);
  await settle(page);

  // 8.2 Explore opens its screen, a depth-1 entry, the title focused.
  let tapped = await tapShown(page, '#exploreBtn');
  let onIt = tapped && (await screenIs(page, 'explore')) && (await entryIs(page, 'explore'));
  await settle(page);
  let v = await screenView(page);
  ok('8.2 Explore shows the Explore screen: phoneScreen, data-phone-screen and the history entry { fp: explore, depth: 1 }',
    onIt && v.attr === 'explore' && !!v.state && v.state.fp === 'explore' && v.state.depth === 1, v);
  ok('8.2 #exploreScreen displayed; main, #dashBar and #categoryRail not', v.explore && !v.main && !v.dashBar && !v.rail, v);
  ok('8.2 the focus is on #exploreTitle, "Explore"', v.active === 'exploreTitle' && v.activeText === 'Explore', v);
  ok('8.2 #exploreBackBtn reads "‹ Results" and is 38 px or taller', !!v.back && v.back.text === '‹ Results' && v.back.h >= 38, v.back);
  ok('8.2 scrolled to the top, no page overflow', v.scrollY === 0 && !(await overflow(page)), v.scrollY);

  // 8.3 ‹ Results goes back to the dashboard, the focus on Explore.
  tapped = await tapShown(page, '#exploreBackBtn');
  onIt = tapped && (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard'));
  v = await screenView(page);
  ok('8.3 ‹ Results: the dashboard, its entry, the focus on #exploreBtn, #dashBar displayed', onIt && v.active === 'exploreBtn' && v.dashBar, v);

  // 8.6 Crossing 820 px on Explore: the desktop unchanged; narrowing again lands on the dashboard.
  tapped = await tapShown(page, '#exploreBtn');
  onIt = tapped && (await screenIs(page, 'explore'));
  await page.setViewportSize({ width: 1280, height: 900 });
  const hid = await until(page, () => document.getElementById('dashBar') && document.getElementById('dashBar').hidden === true);
  await settle(page);
  v = await screenView(page);
  ok('8.6 Explore, then 1280: #exploreScreen and #dashBar not displayed, main displayed, #dashBar.hidden', onIt && hid && !v.explore && !v.dashBar && v.main, { onIt, hid, v });
  await page.setViewportSize(PHONE);
  const dash = await screenIs(page, 'dashboard');
  const barBack = await until(page, () => !!document.getElementById('dashBar') && document.getElementById('dashBar').checkVisibility());
  ok('8.6 back at 390: the dashboard, #dashBar displayed', dash && barBack, await screenView(page));
  await closePage(context, errors, `${file}, 8.1-8.3, 8.6`);

  // 8.4 The back gesture, on a fresh page: no stale entry piles up.
  ({ context, page, errors } = await openPhone(browser, file));
  await endExample(page);
  tapped = await tapShown(page, '#exploreBtn');
  onIt = tapped && (await screenIs(page, 'explore')) && (await entryIs(page, 'explore'));
  // No step back without an Explore entry: it would leave the page.
  if (onIt) await page.goBack();
  const backDash = onIt && (await screenIs(page, 'dashboard'));
  v = await screenView(page);
  ok('8.4 the back gesture from Explore: the dashboard (depth 0), the focus on #exploreBtn', onIt && backDash && !!v.state && v.state.depth === 0 && v.active === 'exploreBtn', v);
  const len1 = await page.evaluate(() => history.length);
  tapped = await tapShown(page, '#exploreBtn');
  onIt = tapped && (await screenIs(page, 'explore'));
  tapped = tapped && (await tapShown(page, '#exploreBackBtn'));
  const entry = tapped && (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard'));
  const len2 = await page.evaluate(() => history.length);
  ok('8.4 a second Explore and ‹ Results: the dashboard entry, history.length unchanged', onIt && entry && len1 === len2, { onIt, entry, len1, len2 });

  // 8.5 The review walk's pill covers the bar: both buttons hide, and come back when it closes.
  await page.evaluate(() => window.scrollTo(0, 0));
  tapped = await tapShown(page, '#reviewEstimatesBtn');
  const walking = tapped && (await screenIs(page, 'section')) && (await shown(page, '#reviewNav'));
  if (walking) await page.goBack();
  const walkDash = walking && (await screenIs(page, 'dashboard'));
  const cov = await page.evaluate(() => ({ hidden: document.getElementById('dashBar') && document.getElementById('dashBar').hidden, edit: document.getElementById('editInputsBtn').checkVisibility(), explore: !!document.getElementById('exploreBtn') && document.getElementById('exploreBtn').checkVisibility() }));
  ok('8.5 the walk open on the dashboard: #dashBar.hidden, neither button displayed', walking && walkDash && cov.hidden === true && !cov.edit && !cov.explore, { walking, walkDash, cov });
  tapped = await tapShown(page, '#reviewNavClose');
  const both = tapped && (await until(page, () => document.getElementById('editInputsBtn').checkVisibility() && !!document.getElementById('exploreBtn') && document.getElementById('exploreBtn').checkVisibility()));
  ok('8.5 the walk closed: both buttons displayed again', both, { tapped });
  await closePage(context, errors, `${file}, 8.4-8.5`);

  // 8.6 A page loaded at 1280: no tiles, no bar.
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }));
  const desk = await page.evaluate(() => ({ tiles: document.getElementById('exploreTiles') ? document.getElementById('exploreTiles').children.length : null, bar: !!document.getElementById('dashBar') && document.getElementById('dashBar').checkVisibility() }));
  ok('8.6 loaded at 1280: #exploreTiles is empty, #dashBar not displayed', desk.tiles === 0 && !desk.bar, desk);
  ok('8.6 loaded at 1280: no tiles', (await tiles(page)).length === 0);
  await closePage(context, errors, `${file}, 8.6 1280`);
}

// --- Check 9: Explore's tiles (B2) ---

const KEYS = {
  'Planner_US.html': ['goals', 'fill', 'scenarioCompareCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'claimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'],
  'Planner_Canada.html': ['goals', 'fill', 'scenarioCompareCard', 'overlayCard', 'timelineTableCard', 'rothOptimizerCard', 'cppClaimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'],
};
const BRACKET = { 'Planner_US.html': 'Roth conversion bracket search', 'Planner_Canada.html': 'RRSP meltdown bracket search' };
const LADDER = { 'Planner_US.html': 'rothConvEnabled', 'Planner_Canada.html': 'meltdownEnabled' };
// Opens Explore with its own button; true once the screen shows.
async function openExplore(page) {
  const tapped = await tapShown(page, '#exploreBtn');
  return tapped && (await screenIs(page, 'explore'));
}
// Each card tile's state against its card: dimmed exactly when the card's `hidden` is set, a dimmed tile's line its data-card-when.
const cardTruth = (page, keys) => page.evaluate((ks) => ks.map((k) => {
  const el = document.getElementById(k);
  const when = el ? el.dataset.cardWhen || (el.querySelector(':scope > summary') && el.querySelector(':scope > summary').dataset.cardWhen) || '' : null;
  return { key: k, hidden: el ? el.hidden : null, when };
}), keys);
async function cardTilesMatch(page, label, list) {
  const cards = list.filter((t) => !['goals', 'fill'].includes(t.key));
  const truth = await cardTruth(page, cards.map((t) => t.key));
  const bad = cards.filter((t, i) => t.off !== truth[i].hidden || (t.off && t.line !== truth[i].when));
  ok(`${label}: each card tile is dimmed exactly when its card is hidden, a dimmed tile's line its data-card-when`, cards.length > 0 && bad.length === 0, { bad, truth });
}
// 9.1 at one width: two columns, at most two a row, 44 px or taller, inside the window, no overflow.
async function tileGrid(page, width) {
  const list = await tiles(page);
  const rights = await page.evaluate(() => [...document.querySelectorAll('#exploreTiles .explore-tile')].map((t) => t.getBoundingClientRect().right));
  const lefts = new Set(list.map((t) => Math.round(t.left)));
  const rows = new Map();
  for (const t of list) rows.set(Math.round(t.top), (rows.get(Math.round(t.top)) || 0) + 1);
  const win = await page.evaluate(() => window.innerWidth);
  ok(`9.1 two columns, at most two tiles a row (${width} px)`, lefts.size === 2 && [...rows.values()].every((n) => n <= 2), { lefts: [...lefts], rows: [...rows] });
  ok(`9.1 every tile 44 px or taller and inside the window (${width} px)`, list.length > 0 && list.every((t, i) => t.height >= 44 && t.left >= 0 && rights[i] <= win), { list, rights, win });
  ok(`9.1 no page overflow (${width} px)`, !(await overflow(page)));
}
// Clicks a tile when there is one (a real mouse click, a dimmed one too); false (no click, so no 30 s wait) when there is none.
async function clickTile(page, key) {
  const off = await page.evaluate((k) => { const t = document.querySelector(`#exploreTiles [data-explore="${k}"]`); return t ? t.getAttribute('aria-disabled') === 'true' : null; }, key);
  if (off === null) return false;
  // Playwright counts aria-disabled as not enabled: a dimmed tile is clicked without the actionability wait.
  await page.click(`#exploreTiles [data-explore="${key}"]`, { timeout: 3000, force: off });
  return true;
}
const tileOf = async (page, key) => (await tiles(page)).find((t) => t.key === key);

async function check9(browser, file) {
  console.log(`\n${file}: check 9 (Explore's tiles)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);
  let onIt = await openExplore(page);
  ok('9.1 Explore shows', onIt);
  let list = await tiles(page);
  ok('9.1 the tiles in order', JSON.stringify(list.map((t) => t.key)) === JSON.stringify(KEYS[file]), list.map((t) => t.key));
  await cardTilesMatch(page, '9.1', list);
  const name = (k) => (list.find((t) => t.key === k) || {}).name;
  ok('9.1 the names: Goals, Fill these in next, the bracket search, Methodology & assumptions last',
    name('goals') === 'Goals' && name('fill') === 'Fill these in next' && name('rothOptimizerCard') === BRACKET[file] && list.length > 0 && list[list.length - 1].name === 'Methodology & assumptions',
    list.map((t) => t.name));
  await tileGrid(page, 390);
  await page.setViewportSize({ width: 320, height: 844 });
  await until(page, () => window.innerWidth === 320);
  await settle(page);
  await tileGrid(page, 320);
  await page.setViewportSize(PHONE);
  await until(page, () => window.innerWidth === 390);
  await settle(page);

  // 9.2 The lines.
  await flushGuidance(page);
  list = await tiles(page);
  const line = (k) => (list.find((t) => t.key === k) || {}).line;
  ok('9.2 the lines: the cash flow diagram, the timeline table, Goals, Fill these in next',
    line('sankeyCard') === "One year's money in and where it goes" && line('timelineTableCard') === 'Account balances at milestone ages' &&
    line('goals') === 'Pick what you want answered' && /^\d+ of \d+ estimated$/.test(line('fill') || ''),
    list.map((t) => [t.key, t.line]));

  // 9.3 A dimmed tile does nothing; its accessible name is its name alone.
  const over = list.find((t) => t.key === 'overlayCard');
  const overAttr = await page.evaluate(() => { const t = document.querySelector('[data-explore="overlayCard"]'); return t && t.getAttribute('aria-disabled'); });
  ok('9.3 the overlay tile is dimmed, aria-disabled="true"', !!over && over.off && overAttr === 'true', { over, overAttr });
  if (over) await clickTile(page, 'overlayCard');
  await settle(page);
  const after = await page.evaluate(() => ({ phone: window.__test_inputSection().phone, hidden: document.getElementById('overlayCard').hidden, active: document.activeElement && document.activeElement.dataset.explore }));
  ok('9.3 a tap on it: still Explore, #overlayCard still hidden, the focus on the tile', after.phone === 'explore' && after.hidden && after.active === 'overlayCard', after);
  const named = await page.getByRole('button', { name: 'Market scenario', exact: true }).count();
  const desc = await page.evaluate(() => { const t = document.querySelector('[data-explore="marketScenarioCard"]'); const d = t && document.getElementById(t.getAttribute('aria-describedby')); return { desc: d && d.textContent, line: t && t.querySelector('.explore-line').textContent }; });
  ok('9.3 the Market scenario tile is named "Market scenario" alone; its description is its line', named === 1 && !!desc.desc && desc.desc === desc.line, { named, desc });

  // 9.3b The ladder's switch flipped while Explore shows: the bracket search's tile follows, the focus kept.
  await page.evaluate(() => { const t = document.querySelector('[data-explore="rothOptimizerCard"]'); if (t) t.focus(); });
  const before = await tileOf(page, 'rothOptimizerCard');
  await page.evaluate((id) => { document.getElementById(id).click(); window.__test_flushRender(); }, LADDER[file]);
  const flipped = await page.evaluate(() => {
    const t = document.querySelector('[data-explore="rothOptimizerCard"]');
    return { off: !!t && t.getAttribute('aria-disabled') === 'true', hidden: document.getElementById('rothOptimizerCard').hidden, phone: window.__test_inputSection().phone, active: document.activeElement && document.activeElement.dataset.explore };
  });
  ok('9.3b the switch flipped on Explore: the tile follows #rothOptimizerCard.hidden, still Explore, the focus on the tile',
    !!before && flipped.off === flipped.hidden && flipped.off !== before.off && flipped.phone === 'explore' && flipped.active === 'rothOptimizerCard', { before, flipped });
  await page.evaluate((id) => { document.getElementById(id).click(); window.__test_flushRender(); }, LADDER[file]);
  const back = await tileOf(page, 'rothOptimizerCard');
  ok('9.3b flipped back: the tile as before', !!back && !!before && back.off === before.off, { before, back });

  // 9.4 Goals: the pop-up over Explore; the line follows the chip.
  const goalsCycle = async () => {
    await clickTile(page, 'goals');
    const open = await until(page, () => { const d = document.getElementById('goalsDialog'); return !!d && d.checkVisibility(); });
    const v = await page.evaluate(() => ({ phone: window.__test_inputSection().phone, screen: document.getElementById('exploreScreen').checkVisibility() }));
    const chip = open ? (await dialogChips(page)).find((c) => !c.disabled) : null;
    if (chip) await page.click(`#goalsDialog [data-goal="${chip.key}"]`, { timeout: 3000 });
    if (open) await page.keyboard.press('Escape');
    const closed = await until(page, () => !document.getElementById('goalsDialog').checkVisibility());
    return { open, v, chip, closed };
  };
  let g = await goalsCycle();
  ok('9.4 the Goals tile opens the pop-up over Explore', g.open && g.v.phone === 'explore' && g.v.screen, g);
  let lineOk = await until(page, () => { const l = document.getElementById('exploreLine-goals'); return !!l && l.textContent === '1 chosen'; });
  let gv = await page.evaluate(() => ({ phone: window.__test_inputSection().phone, active: document.activeElement && document.activeElement.dataset.explore, goals: window.__test_getState().guidanceGoals.length, line: document.getElementById('exploreLine-goals') && document.getElementById('exploreLine-goals').textContent }));
  ok('9.4 a chip and Escape: closed, still Explore, the focus on the Goals tile, its line "1 chosen", one goal', g.closed && !!g.chip && gv.phone === 'explore' && gv.active === 'goals' && lineOk && gv.goals === 1, { g, gv });
  g = await goalsCycle();
  lineOk = await until(page, () => { const l = document.getElementById('exploreLine-goals'); return !!l && l.textContent === 'Pick what you want answered'; });
  ok('9.4 the chip again: the Goals line back to "Pick what you want answered"', g.open && g.closed && lineOk, g);

  // 9.5 A card tile: the card screen and its entry, the card open off the shelf, displayed, the head's title focused; ‹ Explore
  // gives the focus back to the tile. No flash.
  await clickTile(page, 'sankeyCard');
  onIt = (await screenIs(page, 'card')) && (await entryIs(page, 'card'));
  let cv = await page.evaluate(() => { const c = document.getElementById('sankeyCard'); return { open: c.open, shelf: c.parentElement.classList.contains('tool-shelf'), shown: c.checkVisibility(), flash: c.classList.contains('flash-highlight'), focus: document.activeElement && document.activeElement.id }; });
  ok('9.5 the Cash flow diagram tile: the card screen and its entry, the card open, not on a shelf, displayed, not flashed, #cardScreenTitle focused', onIt && cv.open && !cv.shelf && cv.shown && !cv.flash && cv.focus === 'cardScreenTitle', { onIt, cv });
  onIt = (await tapShown(page, '#cardBackBtn')) && (await screenIs(page, 'explore')) && (await entryIs(page, 'explore'));
  ok('9.5 ‹ Explore: Explore and its entry, the focus on the tile', onIt && (await activeTile(page)) === 'sankeyCard', await activeTile(page));
  if (onIt) await clickTile(page, 'timelineTableCard');
  onIt = onIt && (await screenIs(page, 'card')) && (await entryIs(page, 'card'));
  const tv = await page.evaluate(() => ({ shown: document.getElementById('timelineTableCard').checkVisibility(), focus: document.activeElement && document.activeElement.id }));
  ok('9.5 the timeline table tile: the card screen, the card displayed, #cardScreenTitle focused', onIt && tv.shown && tv.focus === 'cardScreenTitle', { onIt, tv });
  onIt = (await tapShown(page, '#cardBackBtn')) && (await screenIs(page, 'explore'));
  ok('9.5 ‹ Explore: the focus on the timeline table tile', onIt && (await activeTile(page)) === 'timelineTableCard', await activeTile(page));

  // 9.6 Fill these in next: the card screen, the list open, the head's title focused; back, the focus on the tile.
  if (onIt) await clickTile(page, 'fill');
  onIt = onIt && (await screenIs(page, 'card')) && (await entryIs(page, 'card'));
  const fv = await page.evaluate(() => ({ open: document.getElementById('guidanceCard').hasAttribute('data-open'), list: document.getElementById('guidanceList').checkVisibility(), focus: document.activeElement && document.activeElement.id, title: document.getElementById('cardScreenTitle').textContent }));
  ok('9.6 Fill these in next: the card screen and its entry, data-open, the list displayed, #cardScreenTitle "Fill these in next" focused', onIt && fv.open && fv.list && fv.focus === 'cardScreenTitle' && fv.title === 'Fill these in next', { onIt, fv });
  onIt = (await tapShown(page, '#cardBackBtn')) && (await screenIs(page, 'explore'));
  ok('9.6 ‹ Explore: the focus on the Fill these in next tile', onIt && (await activeTile(page)) === 'fill', await activeTile(page));
  if (onIt) await tapShown(page, '#exploreBackBtn');
  await screenIs(page, 'dashboard');

  // 9.7 A card the person hid is still a tile; its card screen shows it without changing the preference, and back on the
  // dashboard it is still not displayed.
  await page.evaluate(() => window.__test_cardLayoutSet('setCardHidden', 'sankeyCard', true));
  onIt = await openExplore(page);
  list = await tiles(page);
  ok('9.7 the hidden Cash flow diagram is still a tile, not dimmed', onIt && list.some((t) => t.key === 'sankeyCard' && !t.off), list.map((t) => [t.key, t.off]));
  if (onIt) await clickTile(page, 'sankeyCard');
  onIt = onIt && (await screenIs(page, 'card'));
  ok('9.7 its tap: the card screen, #sankeyCard displayed', onIt && (await shown(page, '#sankeyCard')));
  onIt = onIt && (await tapShown(page, '#cardBackBtn')) && (await screenIs(page, 'explore'));
  const hv = await page.evaluate(() => window.__test_cardLayout().prefs.hidden);
  const sOpen = await page.evaluate(() => document.getElementById('sankeyCard').open);
  ok('9.7 ‹ Explore: the preference unchanged (cards.hidden still holds it), #sankeyCard closed', onIt && hv.includes('sankeyCard') && sOpen === false, { hv, sOpen });
  if (onIt) await tapShown(page, '#exploreBackBtn');
  onIt = onIt && (await screenIs(page, 'dashboard'));
  ok('9.7 on the dashboard: #sankeyCard not displayed', onIt && !(await shown(page, '#sankeyCard')));
  await page.evaluate(() => window.__test_cardLayoutSet('resetCardLayout'));

  // 9.7b The overlay hidden by the preference while two scenarios are compared: its card screen draws it.
  await page.evaluate(() => {
    for (const name of ['Compare A', 'Compare B']) {
      document.getElementById('scenarioName').value = name;
      document.getElementById('saveScenarioBtn').click();
    }
    for (const el of document.querySelectorAll('[data-compare]')) {
      el.checked = true;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    window.__test_flushRender();
  });
  await page.evaluate(() => window.__test_cardLayoutSet('setCardHidden', 'overlayCard', true));
  const ov0 = await page.evaluate(() => ({ hidden: document.getElementById('overlayCard').hidden, draws: window.__test_cardLayout().overlayDraws }));
  onIt = await openExplore(page);
  if (onIt) await clickTile(page, 'overlayCard');
  onIt = onIt && (await screenIs(page, 'card'));
  await page.evaluate(() => window.__test_flushRender());
  const ov1 = await page.evaluate(() => ({ shown: document.getElementById('overlayCard').checkVisibility(), draws: window.__test_cardLayout().overlayDraws }));
  ok('9.7b two scenarios compared, the overlay hidden by the preference: its tile opens its card screen, displayed and drawn (the draw count up)',
    !ov0.hidden && onIt && ov1.shown && ov1.draws > ov0.draws, { ov0, onIt, ov1 });
  if (onIt) await tapShown(page, '#cardBackBtn');
  await screenIs(page, 'explore');
  await page.evaluate(() => window.__test_cardLayoutSet('resetCardLayout'));
  // The comparison un-checked again, so nothing after this depends on it (the saved scenarios stay, uncompared).
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('[data-compare]')) {
      el.checked = false;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    window.__test_flushRender();
  });
  const unc = await page.evaluate(() => document.getElementById('overlayCard').hidden && document.getElementById('scenarioCompareCard').hidden);
  ok('9.7b un-compared after: the overlay and the comparison absent again', unc);

  // 9.7c A shelf card both pinned and hidden by the preference: shown from Explore, then left, it is closed (a hidden card
  // must not stay open and keep drawing).
  await page.evaluate(() => { window.__test_cardLayoutSet('setCardPinned', 'marketScenarioCard', true); window.__test_cardLayoutSet('setCardHidden', 'marketScenarioCard', true); });
  await page.evaluate(() => window.__test_flushRender());
  onIt = await screenIs(page, 'explore');
  if (onIt) await clickTile(page, 'marketScenarioCard');
  onIt = onIt && (await screenIs(page, 'card')) && (await shown(page, '#marketScenarioCard'));
  onIt = onIt && (await tapShown(page, '#cardBackBtn')) && (await screenIs(page, 'explore'));
  const msOpen = await page.evaluate(() => document.getElementById('marketScenarioCard').open);
  ok('9.7c Market scenario pinned and hidden: shown from Explore, then ‹ Explore: closed', onIt && msOpen === false, { onIt, msOpen });
  await page.evaluate(() => window.__test_cardLayoutSet('resetCardLayout'));

  // 9.8 The pop-up across 820 px.
  await clickTile(page, 'goals');
  const opened = await until(page, () => document.getElementById('goalsDialog').checkVisibility());
  await page.setViewportSize({ width: 1280, height: 900 });
  const shut = await until(page, () => !document.getElementById('goalsDialog').checkVisibility() && document.getElementById('guidanceGoals').parentElement.id === 'guidanceCard');
  ok('9.8 the pop-up from the Goals tile, then 1280: closed, the chips back in #guidanceCard', opened && shut, { opened, shut });
  await page.setViewportSize(PHONE);
  ok('9.8 back at 390: the dashboard', await screenIs(page, 'dashboard'));
  await closePage(context, errors, `${file}, 9.1-9.8`);

  // 9.9 Example mode: Goals works, Fill these in next is dimmed and says why; then Reset while Explore shows.
  ({ context, page, errors } = await openPhone(browser, file));
  await page.evaluate(() => document.getElementById('exampleBtn').click());
  const example = await page.evaluate(() => document.getElementById('workspace').classList.contains('example-mode'));
  onIt = await openExplore(page);
  list = await tiles(page);
  const ex = (k) => list.find((t) => t.key === k) || {};
  ok('9.9 example mode: Fill these in next dimmed, "Once you enter your numbers", Goals not',
    example && onIt && !ex('goals').off && ex('fill').off && ex('fill').line === 'Once you enter your numbers', { example, list });
  await clickTile(page, 'fill');
  await settle(page);
  ok('9.9 a tap on the dimmed tile says why, and opens nothing', /This list is for your own plan/.test(await page.textContent('.explore-note')) && (await page.evaluate(() => window.__test_inputSection().phone)) === 'explore');
  ok('9.9 example mode: the card tiles in order', JSON.stringify(list.map((t) => t.key)) === JSON.stringify(KEYS[file]), list.map((t) => t.key));
  await cardTilesMatch(page, '9.9 example mode', list);
  await tapShown(page, '#exploreBackBtn');
  await screenIs(page, 'dashboard');
  await page.evaluate(() => document.getElementById('exampleBackBtn').click());
  await page.keyboard.press('Escape'); // from an untouched page the button goes on to the setup
  await endExample(page);
  onIt = await openExplore(page);
  await clickTile(page, 'goals');
  const gOpen = await until(page, () => document.getElementById('goalsDialog').checkVisibility());
  const chip = gOpen ? (await dialogChips(page)).find((c) => !c.disabled) : null;
  if (chip) await page.click(`#goalsDialog [data-goal="${chip.key}"]`, { timeout: 3000 });
  if (gOpen) await page.keyboard.press('Escape');
  const chosen = await until(page, () => document.getElementById('exploreLine-goals').textContent === '1 chosen');
  const menu = await openMenu(page);
  page.once('dialog', (d) => d.accept());
  if (menu) await page.click('#resetBtn', { timeout: 3000 });
  await flushGuidance(page);
  const reset = await until(page, () => document.getElementById('exploreLine-goals').textContent === 'Pick what you want answered');
  const rs = await page.evaluate(() => ({ phone: window.__test_inputSection().phone, line: document.getElementById('exploreLine-goals') && document.getElementById('exploreLine-goals').textContent }));
  ok('9.9 a goal chosen, then Reset from the ⋯ menu on Explore: still Explore, the Goals line "Pick what you want answered"', onIt && chosen && menu && reset && rs.phone === 'explore', { onIt, chosen, menu, rs });
  await closePage(context, errors, `${file}, 9.9`);
}

// --- Check 10: no Layout on the phone (B2.4, E5) ---

const GRID_KEYS = ['profile', 'timeline', 'income', 'spending', 'housing', 'assets', 'markets', 'benefits', 'strategy', 'survivor', 'scenarios'];
// The grid's displayed tiles (the CSS-hidden Layout button is still in the query), with their rows.
const gridView = (page) => page.evaluate(() => {
  const t = [...document.querySelectorAll('#categoryRail button[data-cat]')].filter((b) => b.getClientRects().length > 0).map((b) => ({ key: b.dataset.cat, top: Math.round(b.getBoundingClientRect().top) }));
  const tops = [...new Set(t.map((x) => x.top))];
  return { keys: t.map((x) => x.key), rows: tops.map((tp) => t.filter((x) => x.top === tp).length) };
});
// The section screen's head and bar.
const sectionView = (page) => page.evaluate(() => {
  const showsQ = (q) => { const el = document.querySelector(q); return !!el && el.getClientRects().length > 0; };
  const back = document.getElementById('panelBackBtn'), name = back.querySelector('.panel-back-name');
  return {
    phone: window.__test_inputSection().phone, open: window.__test_inputSection().open,
    state: history.state && { fp: history.state.fp, depth: history.state.depth },
    back: back.textContent.replace(/\s+/g, ' ').trim(),
    nameSize: name ? getComputedStyle(name).fontSize : null, backSize: getComputedStyle(back).fontSize,
    results: showsQ('#sectionResultsBtn'), prev: showsQ('#sectionPrevBtn'), next: showsQ('#sectionNextBtn'),
    active: document.activeElement && document.activeElement.id,
  };
});
const activeTile = (page) => page.evaluate(() => document.activeElement && document.activeElement.dataset && document.activeElement.dataset.explore);
async function check10(browser, file) {
  console.log(`\n${file}: check 10 (no Layout on the phone)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);

  // 10.1 The grid: eleven tiles, no Layout.
  let tapped = await tapShown(page, '#editInputsBtn');
  let onIt = tapped && (await screenIs(page, 'grid'));
  await settle(page);
  const g = await gridView(page);
  ok('10.1 the grid: eleven tiles in rows of 4, 4 and 3, no Layout', onIt && JSON.stringify(g.keys) === JSON.stringify(GRID_KEYS) && JSON.stringify(g.rows) === '[4,4,3]', g);
  ok('10.1 no page overflow on the grid', !(await overflow(page)));
  tapped = await tapShown(page, '#gridBackBtn');
  ok('10.1 ‹ back from the grid: the dashboard entry', tapped && (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard')));

  // 10.2' Explore has no Layout tile.
  onIt = await openExplore(page);
  const keys = (await tiles(page)).map((t) => t.key);
  ok("10.2' Explore has no layout tile", onIt && keys.length > 0 && !keys.includes('layout'), keys);
  tapped = onIt && (await tapShown(page, '#exploreBackBtn'));
  onIt = tapped && (await screenIs(page, 'dashboard'));

  // 10.6 A section from the grid: "‹ All sections" and back to the grid; Scenarios has no Next.
  tapped = await tapShown(page, '#editInputsBtn');
  onIt = tapped && (await screenIs(page, 'grid'));
  if (onIt) await page.click('#categoryRail button[data-cat="income"]', { timeout: 3000 });
  onIt = onIt && (await screenIs(page, 'section'));
  let v = await sectionView(page);
  ok('10.6 Income from the grid: #panelBackBtn reads "‹ All sections"', onIt && v.open === 'income' && v.back === '‹ All sections', v);
  tapped = await tapShown(page, '#panelBackBtn');
  ok('10.6 its click: the grid', tapped && (await screenIs(page, 'grid')));
  if (await shown(page, '#categoryRail button[data-cat="scenarios"]')) await page.click('#categoryRail button[data-cat="scenarios"]', { timeout: 3000 });
  onIt = (await screenIs(page, 'section')) && (await until(page, () => window.__test_inputSection().open === 'scenarios'));
  v = await sectionView(page);
  ok('10.6 Scenarios (the last tile): Previous displayed, Next not', onIt && v.prev && !v.next, v);

  // 10.7 1280: the rail's Layout item as today.
  await page.setViewportSize({ width: 1280, height: 900 });
  await until(page, () => window.innerWidth === 1280);
  await settle(page);
  const railItem = await shown(page, '#categoryRail button[data-cat="layout"]');
  ok('10.7 1280: the rail\'s Layout item displayed', railItem);
  if (railItem) await page.click('#categoryRail button[data-cat="layout"]', { timeout: 3000 });
  const docked = await until(page, () => window.__test_inputSection().open === 'layout' && document.getElementById('layoutList').checkVisibility());
  ok('10.7 1280: a click on it opens #layoutList in the docked panel', docked, await page.evaluate(() => window.__test_inputSection()));
  await closePage(context, errors, `${file}, 10.1, 10.2', 10.6-10.7`);

  // 10.8 on a fresh page.
  ({ context, page, errors } = await openPhone(browser, file));

  // 10.8 Another section shown while Explore shows (a jump to a field, revealField: a depth-2 entry above Explore's): "‹ Explore"
  // back to Explore, the focus on the title.
  onIt = await openExplore(page);
  if (onIt) await page.evaluate(() => window.__test_revealField('spending'));
  onIt = onIt && (await screenIs(page, 'section')) && (await until(page, () => window.__test_inputSection().open === 'spending'));
  let sv = await sectionView(page);
  ok('10.8 a jump to a Spending field from Explore: the Spending screen, its entry (depth 2), "‹ Explore"', onIt && !!sv.state && sv.state.fp === 'section' && sv.state.depth === 2 && sv.back === '‹ Explore', sv);
  ok("10.8 .panel-back-name keeps #panelBackBtn's font size", !!sv.nameSize && sv.nameSize === sv.backSize, sv);
  tapped = onIt && (await tapShown(page, '#panelBackBtn'));
  onIt = tapped && (await screenIs(page, 'explore')) && (await entryIs(page, 'explore'));
  const st = await page.evaluate(() => history.state && history.state.depth);
  ok('10.8 ‹ Explore: Explore and its entry (depth 1), the focus on #exploreTitle', onIt && st === 1 && (await activeId(page)) === 'exploreTitle', { onIt, st, active: await activeId(page) });
  await closePage(context, errors, `${file}, 10.8`);
}

// --- Check 11: the tool shelf is not shown on the phone; its cards are on Explore (B2, D11) ---

const SHELF_IDS = ['rothOptimizerCard', 'claimingCard', 'cppClaimingCard', 'planOptimizerCard', 'marketScenarioCard', 'sankeyCard', 'methodologyCard'];
// The shelves and the shelf cards: which are displayed, which are inside a shelf, which are open.
const shelfView = (page) => page.evaluate((ids) => ({
  shelves: [...document.querySelectorAll('.content > .tool-shelf')].map((s) => s.checkVisibility()),
  cards: ids.map((id) => document.getElementById(id)).filter(Boolean).map((el) => ({ id: el.id, open: el.open, shown: el.checkVisibility(), onShelf: !!el.closest('.tool-shelf'), hidden: el.hidden })),
}), SHELF_IDS);

async function check11(browser, file) {
  console.log(`\n${file}: check 11 (no tool shelf on the phone)`);
  const { context, page, errors } = await openPhone(browser, file);
  await endExample(page);

  // 11.1 No shelf displayed, no closed shelf card displayed; the main chart, the timeline table and More results are.
  let s = await shelfView(page);
  ok('11.1 390: no .content > .tool-shelf displayed', s.shelves.length > 0 && s.shelves.every((x) => !x), s.shelves);
  const closedShown = s.cards.filter((c) => !c.open && c.shown);
  ok('11.1 390: no closed shelf card displayed', s.cards.length > 0 && closedShown.length === 0, closedShown);
  const main3 = await page.evaluate(() => ['mainChartCard', 'timelineTableCard', 'moreResultsCard'].map((id) => document.getElementById(id).checkVisibility()));
  ok('11.1 390: #mainChartCard, #timelineTableCard and #moreResultsCard displayed', main3.every(Boolean), main3);

  // 11.2 A link to a shelf card: open, displayed, off the shelf.
  const revealed = await page.evaluate(() => window.__test_revealCard('marketScenarioCard'));
  await settle(page);
  let c = await page.evaluate(() => { const el = document.getElementById('marketScenarioCard'); return { open: el.open, shown: el.checkVisibility(), onShelf: !!el.closest('.tool-shelf') }; });
  ok('11.2 __test_revealCard(marketScenarioCard): open, displayed, outside any .tool-shelf', revealed && c.open && c.shown && !c.onShelf, c);

  // 11.3 Closed by a click on its summary: it leaves the page and the focus goes to #exploreBtn.
  const sumShown = await shown(page, '#marketScenarioCard > summary');
  ok("11.3 the open card's summary is displayed", sumShown);
  if (sumShown) await page.click('#marketScenarioCard > summary', { timeout: 3000 });
  const gone = await until(page, () => !document.getElementById('marketScenarioCard').checkVisibility());
  const toExplore = await until(page, () => document.activeElement && document.activeElement.id === 'exploreBtn');
  ok('11.3 closed by its summary: not displayed', gone);
  ok('11.3 the focus then on #exploreBtn', toExplore, await activeId(page));
  // Closed by script with the focus elsewhere: the focus stays.
  await page.evaluate(() => window.__test_revealCard('marketScenarioCard'));
  await settle(page);
  await page.evaluate(() => { document.querySelector('#planVerdict > .banner-toggle').focus({ preventScroll: true }); document.getElementById('marketScenarioCard').open = false; });
  const noRects = await until(page, () => document.getElementById('marketScenarioCard').getClientRects().length === 0);
  const kept = await page.evaluate(() => document.activeElement === document.querySelector('#planVerdict > .banner-toggle'));
  ok('11.3 closed by script with the focus on the verdict\'s toggle: not displayed, the focus kept', noRects && kept, { noRects, active: await activeId(page) });
  // Explore still lists it, and its tile opens it again.
  const dashEntry = await entryIs(page, 'dashboard');
  let onIt = dashEntry && (await openExplore(page));
  const tile = onIt && (await tileOf(page, 'marketScenarioCard'));
  const tapped = !!tile && (await clickTile(page, 'marketScenarioCard'));
  const back = tapped && (await screenIs(page, 'card')) && (await until(page, () => document.getElementById('marketScenarioCard').checkVisibility()));
  ok('11.3 Explore lists it, and its tile opens it again: displayed on its card screen', !!tile && back, { dashEntry, onIt, tile, tapped, back });
  // Back to Explore, then Results: the dashboard, where the rest of the check runs.
  const home = back && (await tapShown(page, '#cardBackBtn')) && (await screenIs(page, 'explore')) && (await tapShown(page, '#exploreBackBtn')) && (await screenIs(page, 'dashboard'));
  ok('11.3 ‹ Explore, then ‹ Results: the dashboard', home);
  await page.evaluate(() => { document.getElementById('marketScenarioCard').open = false; });
  await until(page, () => document.getElementById('marketScenarioCard').getClientRects().length === 0);

  // 11.6 With #dashBar hidden by the on-screen keyboard (test_phone_inputs.js check 7's path), a card closed by its summary
  // gives the focus to the verdict's toggle.
  await page.evaluate(() => window.__test_revealCard('marketScenarioCard'));
  await settle(page);
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => window.innerHeight - 300 });
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  const barGone = await until(page, () => document.getElementById('dashBar').getClientRects().length === 0);
  const sum6 = await shown(page, '#marketScenarioCard > summary');
  ok("11.6 the keyboard up: #dashBar not displayed, the open card's summary displayed", barGone && sum6, { barGone, sum6 });
  if (sum6) await page.click('#marketScenarioCard > summary', { timeout: 3000 });
  const gone6 = await until(page, () => document.getElementById('marketScenarioCard').getClientRects().length === 0);
  const toToggle = await until(page, () => document.activeElement === document.querySelector('#planVerdict .banner-toggle'));
  ok("11.6 closed by its summary with the bar hidden: not displayed, the focus on the verdict's toggle", gone6 && toToggle, { gone6, active: await page.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.className)) });
  await page.evaluate(() => { delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event('resize')); });
  await until(page, () => document.getElementById('dashBar').getClientRects().length > 0);

  // 11.4 A pinned shelf card, closed, is on the dashboard (a pinned card is never on a shelf).
  await page.evaluate(() => { window.__test_cardLayoutSet('setCardPinned', 'sankeyCard', true); document.getElementById('sankeyCard').open = false; });
  await until(page, () => !document.getElementById('sankeyCard').closest('.tool-shelf'));
  c = await page.evaluate(() => { const el = document.getElementById('sankeyCard'); return { open: el.open, shown: el.checkVisibility(), onShelf: !!el.closest('.tool-shelf') }; });
  ok('11.4 a pinned shelf card (Cash flow diagram), closed: displayed on the dashboard, off the shelf', !c.open && c.shown && !c.onShelf, c);
  await page.evaluate(() => window.__test_cardLayoutSet('setCardPinned', 'sankeyCard', false));
  await until(page, () => !!document.getElementById('sankeyCard').closest('.tool-shelf'));

  // 11.5 1280: the shelf with its closed tiles, as today.
  await page.setViewportSize({ width: 1280, height: 900 });
  await until(page, () => window.innerWidth === 1280);
  await settle(page);
  s = await shelfView(page);
  const closedOnShelf = s.cards.filter((c2) => !c2.open && !c2.hidden);
  ok('11.5 1280: the shelf displayed', s.shelves.some(Boolean), s.shelves);
  ok('11.5 1280: every closed shelf card displayed on the shelf', closedOnShelf.length > 0 && closedOnShelf.every((c2) => c2.shown && c2.onShelf), closedOnShelf);
  await closePage(context, errors, `${file}, 11.x`);
}

// --- Check 12: the sweep (PR B, Task 5): the target with the new bar, no overflow on Explore, the desktop untouched ---
const WIDTHS_12 = [[320, 640], [360, 844], [375, 844], [390, 844], [600, 844], [768, 1024], [667, 375]];

async function check12(browser, file) {
  console.log(`\n${file}: check 12 (the sweep)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);

  // 12.1 The PR A target holds with the new bar; at the page's end the last displayed child of .content clears #dashBar.
  const t = await page.evaluate(() => ({ word: document.getElementById('planVerdictWord').getBoundingClientRect().top, card: document.getElementById('mainChartCard').getBoundingClientRect().top, win: window.innerHeight, y: window.scrollY }));
  ok('12.1 390×844 after endExample, scroll 0: the verdict word top is 110 or less', t.y === 0 && t.word <= 110, t);
  ok('12.1 390×844: #mainChartCard top is inside the window', t.card < t.win, t);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await settle(page);
  const end = await page.evaluate(() => {
    const kids = [...document.querySelector('.content').children].filter((c) => c.getClientRects().length > 0);
    const last = kids[kids.length - 1];
    return { last: last && (last.id || last.className), bottom: last && last.getBoundingClientRect().bottom, bar: document.getElementById('dashBar').getBoundingClientRect().top, y: window.scrollY };
  });
  ok("12.1 at the page's end the last displayed child of .content clears #dashBar's top", !!end.last && end.bottom <= end.bar + 0.5, end);
  await page.evaluate(() => window.scrollTo(0, 0));

  // 12.2 No overflow on the dashboard and on Explore at each width; on Explore every tile inside the window, the back button displayed.
  for (const [w, h] of WIDTHS_12) {
    await page.setViewportSize({ width: w, height: h });
    await until(page, (x) => window.innerWidth === x, w);
    await settle(page);
    const dashOver = await overflow(page);
    ok(`12.2 no overflow on the dashboard (${w}×${h})`, !dashOver);
    const onIt = await openExplore(page);
    await settle(page);
    const list = await tiles(page);
    const win = await page.evaluate(() => window.innerWidth);
    const rights = await page.evaluate(() => [...document.querySelectorAll('#exploreTiles .explore-tile')].map((x) => x.getBoundingClientRect().right));
    const backShown = await shown(page, '#exploreBackBtn');
    ok(`12.2 Explore: no overflow, every tile inside the window, #exploreBackBtn displayed (${w}×${h})`,
      onIt && !(await overflow(page)) && list.length > 0 && list.every((x, i) => x.left >= 0 && rights[i] <= win) && backShown,
      { onIt, tiles: list.length, win, backShown });
    ok(`12.2 the last tile is Methodology & assumptions (${w}×${h})`, list.length > 0 && list[list.length - 1].key === 'methodologyCard', list.map((x) => x.key));
    if (h === 375 && list.length > 0) {
      const lastKey = list[list.length - 1].key;
      const hit = await page.evaluate((k) => {
        const el = document.querySelector(`#exploreTiles [data-explore="${k}"]`);
        el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect();
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { inView: r.top >= 0 && r.bottom <= window.innerHeight, hit: !!at && (at === el || el.contains(at)) };
      }, lastKey);
      ok('12.2 667×375: the last tile scrolls into view and elementFromPoint at its centre is the tile', hit.inView && hit.hit, hit);
    }
    await page.evaluate(() => window.__test_phoneScreen && window.__test_phoneScreen('dashboard'));
    await screenIs(page, 'dashboard');
  }
  await closePage(context, errors, `${file}, 12.1-12.2`);

  // 12.3 1280×900, a fresh page: no bar, no Explore, the shelf, the rail's Layout item; #exploreTiles empty.
  ({ context, page, errors } = await openPhone(browser, file, { width: 1280, height: 900 }));
  await endExample(page);
  const d = await page.evaluate(() => {
    const vis = (q) => { const el = document.querySelector(q); return !!el && el.checkVisibility(); };
    return {
      bar: vis('#dashBar'), btn: vis('#exploreBtn'), screen: vis('#exploreScreen'), shelf: vis('.content > .tool-shelf'),
      layout: vis('.input-rail button[data-cat="layout"]'), tiles: document.getElementById('exploreTiles').children.length,
    };
  });
  ok('12.3 1280: #dashBar, #exploreBtn and #exploreScreen not displayed', !d.bar && !d.btn && !d.screen, d);
  ok("12.3 1280: the shelf and the rail's Layout item displayed, #exploreTiles empty", d.shelf && d.layout && d.tiles === 0, d);
  await closePage(context, errors, `${file}, 12.3`);
}

// --- Check 13: a card opens on its own screen from Explore (the addendum, E1-E4) ---

const PLAN_CARD = { 'Planner_US.html': 'planOptimizerCard', 'Planner_Canada.html': 'marketScenarioCard' };
// The card screen: the screen, its entry, the head and title, which of .content's children are displayed, the focus.
const cardView = (page, id) => page.evaluate((cid) => {
  const vis = (q) => { const el = document.querySelector(q); return !!el && el.checkVisibility(); };
  const card = document.getElementById(cid);
  return {
    phone: window.__test_inputSection().phone,
    state: history.state && { fp: history.state.fp, depth: history.state.depth },
    open: card ? card.open : null, card: !!card && card.checkVisibility(),
    head: vis('#cardScreenHead'), title: (document.getElementById('cardScreenTitle') || {}).textContent,
    others: [...document.querySelector('.content').children].filter((c) => c.id !== cid && c.id !== 'cardScreenHead' && c.getClientRects().length > 0).map((c) => c.id || c.className),
    verdict: vis('#planVerdict'), metrics: vis('.metrics-primary'), main: vis('#mainChartCard'), dashBar: vis('#dashBar'), statusBar: vis('#planStatusBar'),
    shownClass: document.querySelectorAll('.phone-card-shown').length,
    active: document.activeElement && (document.activeElement.id || (document.activeElement.dataset && document.activeElement.dataset.explore)),
    scrollY: window.scrollY,
  };
}, id);
// Explore, then a card's tile; true once the card screen shows.
async function openCardTile(page, key) {
  if (!(await openExplore(page))) return false;
  if (!(await clickTile(page, key))) return false;
  return screenIs(page, 'card');
}
// ‹ Explore on the card screen; true once Explore and its entry show.
async function cardBack(page) {
  const tapped = await tapShown(page, '#cardBackBtn');
  return tapped && (await screenIs(page, 'explore')) && (await entryIs(page, 'explore'));
}

async function check13(browser, file) {
  console.log(`\n${file}: check 13 (a card on its own screen)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);

  // 13.1 The Cash flow diagram tile: the card alone on its screen.
  let onIt = await openExplore(page);
  const sName = onIt ? ((await tileOf(page, 'sankeyCard')) || {}).name : null;
  onIt = onIt && (await clickTile(page, 'sankeyCard')) && (await screenIs(page, 'card')) && (await entryIs(page, 'card'));
  await settle(page);
  let v = await cardView(page, 'sankeyCard');
  ok('13.1 the Cash flow diagram tile: the card screen, its entry { fp: card, depth: 2 }', onIt && !!v.state && v.state.depth === 2, v);
  ok('13.1 #sankeyCard open and displayed, #sankeyPhoneBtn displayed', v.open && v.card && (await shown(page, '#sankeyPhoneBtn')), v);
  ok('13.1 #cardScreenHead displayed, #cardScreenTitle the tile\'s name', v.head && !!sName && v.title === sName, { v, sName });
  ok('13.1 not displayed: #planVerdict, .metrics-primary, #mainChartCard, #planStatusBar; no other child of .content; #dashBar displayed',
    !v.verdict && !v.metrics && !v.main && v.dashBar && !v.statusBar && v.others.length === 0, v);
  ok('13.1 scrolled to the top, the focus on #cardScreenTitle, no overflow', v.scrollY === 0 && v.active === 'cardScreenTitle' && !(await overflow(page)), v);

  // 13.2 ‹ Explore: Explore, the focus on the tile; the card closed and gone.
  onIt = await cardBack(page);
  v = await cardView(page, 'sankeyCard');
  ok('13.2 #cardBackBtn: Explore and its entry, the focus on the sankeyCard tile', onIt && v.active === 'sankeyCard', v);
  ok('13.2 #sankeyCard closed and not displayed, no .phone-card-shown', !v.open && !v.card && v.shownClass === 0, v);

  // 13.4 Market scenario's charts are drawn at their displayed width.
  onIt = (await clickTile(page, 'marketScenarioCard')) && (await screenIs(page, 'card'));
  await page.evaluate(() => window.__test_flushRender());
  await settle(page);
  const cv = await page.evaluate(() => ({
    preview: !document.getElementById('msPreview').hidden,
    canvases: ['msMarketChart', 'msPortfolioChart'].map((id) => {
      const c = document.getElementById(id), w = Math.max(200, c.getBoundingClientRect().width) * Math.min(2, window.devicePixelRatio);
      return { id, width: c.width, rect: c.getBoundingClientRect().width, want: [Math.round(w), Math.floor(w)] };
    }),
  }));
  ok('13.4 Market scenario\'s card screen: #msPreview shown, each canvas drawn at its displayed width (wider than 200 px)',
    onIt && cv.preview && cv.canvases.every((c) => c.rect > 200 && c.want.includes(c.width)), cv);
  onIt = await cardBack(page);

  // 13.5 The timeline table (a div card): alone on its screen; back on the dashboard it is still displayed.
  onIt = onIt && (await clickTile(page, 'timelineTableCard')) && (await screenIs(page, 'card'));
  v = await cardView(page, 'timelineTableCard');
  ok('13.5 the timeline table: alone on its screen', onIt && v.card && v.head && v.others.length === 0 && !v.main, v);
  onIt = (await cardBack(page)) && (await tapShown(page, '#exploreBackBtn')) && (await screenIs(page, 'dashboard'));
  ok('13.5 back to Explore, then ‹ Results: the dashboard displays #timelineTableCard', onIt && (await shown(page, '#timelineTableCard')));
  await page.evaluate(() => window.__test_cardLayoutSet('setCardPinned', 'methodologyCard', true));
  onIt = await openCardTile(page, 'methodologyCard');
  v = await cardView(page, 'methodologyCard');
  ok('13.5 a pinned shelf card (Methodology): alone on its screen', onIt && v.card && v.others.length === 0, v);
  onIt = (await cardBack(page)) && (await tapShown(page, '#exploreBackBtn')) && (await screenIs(page, 'dashboard'));
  ok('13.5 back: the pinned card still displayed on the dashboard', onIt && (await shown(page, '#methodologyCard')));
  await page.evaluate(() => { window.__test_cardLayoutSet('resetCardLayout'); document.getElementById('methodologyCard').open = false; });
  await until(page, () => !!document.getElementById('methodologyCard').closest('.tool-shelf'));

  // 13.6 Fill these in next on its screen: the list shown; the head's toggle does nothing there.
  await flushGuidance(page);
  onIt = await openCardTile(page, 'fill');
  v = await cardView(page, 'guidanceCard');
  ok('13.6 Fill these in next: the card screen, #guidanceCard and #guidanceList displayed', onIt && v.card && (await shown(page, '#guidanceList')), v);
  const headShown = await shown(page, '#guidanceHeadText');
  ok('13.6 #guidanceHeadText displayed', headShown);
  const headAttrs = () => page.evaluate(() => { const h = document.getElementById('guidanceHeadText'); return { role: h.getAttribute('role'), tabindex: h.getAttribute('tabindex'), exp: h.getAttribute('aria-expanded'), controls: h.getAttribute('aria-controls') }; });
  const ha = await headAttrs();
  ok('13.6 on the card screen #guidanceHeadText is not a button: no role, tabindex, aria-expanded or aria-controls', ha.role === null && ha.tabindex === null && ha.exp === null && ha.controls === null, ha);
  if (headShown) {
    await page.click('#guidanceHeadText', { timeout: 3000 });
    await page.evaluate(() => document.getElementById('guidanceHeadText').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  }
  const fl = await page.evaluate(() => ({ open: document.getElementById('guidanceCard').hasAttribute('data-open'), list: document.getElementById('guidanceList').checkVisibility() }));
  ok('13.6 a click and an Enter on #guidanceHeadText: data-open kept, the list displayed', fl.open && fl.list, fl);
  // Back on Explore, then the dashboard: the head is a toggle again, open (data-open kept).
  onIt = onIt && (await cardBack(page)) && (await tapShown(page, '#exploreBackBtn')) && (await screenIs(page, 'dashboard'));
  const hb = await headAttrs();
  ok('13.6 back on the dashboard: #guidanceHeadText role="button", tabindex="0", aria-expanded="true", aria-controls="guidanceList"', onIt && hb.role === 'button' && hb.tabindex === '0' && hb.exp === 'true' && hb.controls === 'guidanceList', { onIt, hb });
  onIt = await openCardTile(page, 'fill');

  // 13.9 A section from the card screen: "‹ Explore" goes back one step; Results two.
  if (onIt) await page.evaluate(() => window.__test_revealField('spending'));
  onIt = onIt && (await screenIs(page, 'section'));
  let sv = await sectionView(page);
  ok('13.9 a jump to a field from the Fill screen: the section screen (depth 2), "‹ Explore"', onIt && !!sv.state && sv.state.fp === 'section' && sv.state.depth === 2 && sv.back === '‹ Explore', sv);
  onIt = onIt && (await tapShown(page, '#panelBackBtn')) && (await screenIs(page, 'explore')) && (await entryIs(page, 'explore'));
  ok('13.9 its ‹ Explore: Explore and its entry', onIt);
  onIt = onIt && (await clickTile(page, 'fill')) && (await screenIs(page, 'card'));
  if (onIt) await page.evaluate(() => window.__test_revealField('spending'));
  onIt = onIt && (await screenIs(page, 'section')) && (await tapShown(page, '#sectionResultsBtn')) && (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard'));
  const d0 = await page.evaluate(() => history.state && history.state.depth);
  const f0 = await activeId(page);
  ok('13.9 again, then Results: the dashboard and its entry (depth 0), the focus on #exploreBtn', onIt && d0 === 0 && f0 === 'exploreBtn', { onIt, d0, f0 });

  // 13.7 A card closed by its own summary on its screen: Explore.
  onIt = await openCardTile(page, 'sankeyCard');
  if (onIt) await page.click('#sankeyCard > summary', { timeout: 3000 });
  ok('13.7 closed by its summary on the card screen: Explore and its entry', onIt && (await screenIs(page, 'explore')) && (await entryIs(page, 'explore')));

  // 13.10 The shown card goes away (the ladder switched off): Explore.
  const ladderOff = await page.evaluate(() => document.getElementById('rothOptimizerCard').hidden);
  if (ladderOff) await page.evaluate((id) => { document.getElementById(id).click(); window.__test_flushRender(); }, LADDER[file]);
  onIt = (await clickTile(page, 'rothOptimizerCard')) && (await screenIs(page, 'card'));
  await page.evaluate((id) => document.getElementById(id).click(), LADDER[file]);
  await page.evaluate(() => window.__test_flushRender());
  ok('13.10 the bracket search\'s card screen, the ladder switched off: Explore', onIt && (await screenIs(page, 'explore')), await cardView(page, 'rothOptimizerCard'));
  await page.evaluate((id) => { document.getElementById(id).click(); window.__test_flushRender(); }, LADDER[file]);
  if (ladderOff) await page.evaluate((id) => { document.getElementById(id).click(); window.__test_flushRender(); }, LADDER[file]);

  // 13.11 Widening to 1280 on the card screen: the desktop unchanged; back at 390, the dashboard.
  onIt = (await clickTile(page, 'sankeyCard')) && (await screenIs(page, 'card'));
  await page.setViewportSize({ width: 1280, height: 900 });
  const closed = await until(page, () => window.innerWidth === 1280 && !document.getElementById('sankeyCard').open);
  const y0 = await page.evaluate(() => window.scrollY);
  await settle(page);
  const y1 = await page.evaluate(() => window.scrollY);
  ok('13.11 the widening closes the card and leaves the scroll position alone (no keepInView scroll)', closed && y0 === y1, { closed, y0, y1 });
  const wide = await page.evaluate(() => ({ head: document.getElementById('cardScreenHead').checkVisibility(), shownClass: document.querySelectorAll('.phone-card-shown').length, shelf: [...document.querySelectorAll('.content > .tool-shelf')].some((s) => s.checkVisibility()) }));
  ok('13.11 the card screen, then 1280: #cardScreenHead not displayed, no .phone-card-shown, the shelf displayed', onIt && !wide.head && wide.shownClass === 0 && wide.shelf, wide);
  await page.setViewportSize(PHONE);
  ok('13.11 back at 390: the dashboard', await screenIs(page, 'dashboard'));
  await closePage(context, errors, `${file}, 13.1-13.2, 13.4-13.7, 13.9-13.11`);

  // 13.3 The back gesture, on a fresh page: card → Explore → dashboard, twice; history.length the same after both rounds.
  ({ context, page, errors } = await openPhone(browser, file));
  // 13.12 In the example, its banner stays up on the card screen too: whose figures these are is never off screen.
  await page.evaluate(() => document.getElementById('exampleBtn').click());
  const bannerDash = await shown(page, '#exampleBanner');
  onIt = await openCardTile(page, 'sankeyCard');
  const bannerCard = await shown(page, '#exampleBanner');
  ok('13.12 the example banner is displayed on the dashboard and on the card screen', bannerDash && onIt && bannerCard, { bannerDash, onIt, bannerCard });
  onIt = onIt && (await cardBack(page)) && (await tapShown(page, '#exploreBackBtn')) && (await screenIs(page, 'dashboard'));
  ok('13.12 back to the dashboard', onIt);
  await page.evaluate(() => document.getElementById('exampleBackBtn').click());
  await page.keyboard.press('Escape'); // from an untouched page the button goes on to the setup
  const round = async () => {
    const on = await openCardTile(page, 'marketScenarioCard');
    if (!on) return { on };
    await page.goBack();
    const ex = (await screenIs(page, 'explore')) && (await entryIs(page, 'explore'));
    const focus = await activeTile(page);
    if (!ex) return { on, ex };
    await page.goBack();
    const dash = (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard'));
    return { on, ex, focus, dash, len: await page.evaluate(() => history.length) };
  };
  const r1 = await round();
  ok('13.3 the back gesture from Market scenario\'s screen: Explore (focus on its tile), then the dashboard', r1.on && r1.ex && r1.focus === 'marketScenarioCard' && r1.dash, r1);
  const r2 = await round();
  ok('13.3 a second round: the same, history.length unchanged', r2.on && r2.ex && r2.focus === 'marketScenarioCard' && r2.dash && r2.len === r1.len, { r1, r2 });
  // 13.3b The forward gesture twice: Explore, then the stale card entry is skipped back to Explore's (no card to show).
  await page.goForward();
  const fwdEx = (await screenIs(page, 'explore')) && (await entryIs(page, 'explore'));
  await page.goForward();
  const skipped = await until(page, () => window.__test_inputSection().phone === 'explore' && history.state && history.state.fp === 'explore');
  await settle(page);
  const fs = await page.evaluate(() => ({ phone: window.__test_inputSection().phone, fp: history.state && history.state.fp }));
  ok('13.3b forward onto the stale card entry: Explore, and the history back on the Explore entry', fwdEx && skipped && fs.phone === 'explore' && fs.fp === 'explore', { fwdEx, skipped, fs });
  await page.goBack();
  ok('13.3b then back: the dashboard', (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard')));
  await closePage(context, errors, `${file}, 13.3, 13.12`);

  // 13.8 At 320×844: the head on one line, no overflow, sticky under a real wheel.
  ({ context, page, errors } = await openPhone(browser, file, { width: 320, height: 844 }));
  await endExample(page);
  onIt = await openCardTile(page, PLAN_CARD[file]);
  await settle(page);
  const h = await page.evaluate(() => {
    const b = document.getElementById('cardBackBtn').getBoundingClientRect(), t = document.getElementById('cardScreenTitle'), tr = t.getBoundingClientRect();
    return { bMid: (b.top + b.bottom) / 2, tMid: (tr.top + tr.bottom) / 2, sw: t.scrollWidth, cw: t.clientWidth, ellipsis: getComputedStyle(t).textOverflow === 'ellipsis' && getComputedStyle(t).whiteSpace === 'nowrap', headTop: document.getElementById('cardScreenHead').getBoundingClientRect().top, stickTop: parseFloat(getComputedStyle(document.getElementById('cardScreenHead')).top) };
  });
  ok('13.8 320: the card screen, no overflow', onIt && !(await overflow(page)));
  ok('13.8 320: #cardBackBtn and #cardScreenTitle on one line (centres within 2 px), the title not cut or ellipsised', Math.abs(h.bMid - h.tMid) <= 2 && (h.sw <= h.cw || h.ellipsis), h);
  // The sticky head under a real wheel, on a card taller than the window (Methodology: the US plan optimizer's card is
  // shorter than 844 px before a search, so its page does not scroll).
  onIt = onIt && (await cardBack(page)) && (await clickTile(page, 'methodologyCard')) && (await screenIs(page, 'card'));
  await settle(page);
  h.headTop = (await rect(page, '#cardScreenHead')).top;
  await page.mouse.move(160, 400);
  await page.mouse.wheel(0, 1500);
  await settle(page);
  const after = await page.evaluate(() => ({ top: document.getElementById('cardScreenHead').getBoundingClientRect().top, y: window.scrollY }));
  ok('13.8 320: on the Methodology card screen, after a wheel of 1500 the head sticks (its top at its sticky offset, the page scrolled past its place)', onIt && after.y > h.headTop && Math.abs(after.top - h.stickTop) <= 1, { h, after });
  await closePage(context, errors, `${file}, 13.8`);
}

async function check14(browser, file) {
  console.log(`\n${file}: check 14 (the bar on the card screen; a pin on the phone)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);
  const st = () => page.evaluate(() => ({ phone: window.__test_inputSection().phone, state: history.state && { fp: history.state.fp, depth: history.state.depth }, active: document.activeElement && (document.activeElement.id || (document.activeElement.dataset && document.activeElement.dataset.explore)) }));

  // 14.1 The card screen keeps the dashboard's bar: both buttons displayed, --phone-bar-h measured from it, and at the page's
  // end the card clears the bar's top.
  let onIt = await openCardTile(page, 'methodologyCard');
  await settle(page);
  const b = await page.evaluate(() => {
    const bar = document.getElementById('dashBar');
    return { bar: bar.checkVisibility(), edit: document.getElementById('editInputsBtn').checkVisibility(), explore: document.getElementById('exploreBtn').checkVisibility(), barH: document.documentElement.style.getPropertyValue('--phone-bar-h'), want: Math.ceil(window.innerHeight - bar.getBoundingClientRect().top) + 'px' };
  });
  ok('14.1 the card screen: #dashBar, #editInputsBtn and #exploreBtn displayed, --phone-bar-h measured from the bar', onIt && b.bar && b.edit && b.explore && b.barH === b.want, b);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await settle(page);
  const end = await page.evaluate(() => ({ card: document.getElementById('methodologyCard').getBoundingClientRect().bottom, bar: document.getElementById('dashBar').getBoundingClientRect().top }));
  ok("14.1 at the page's end the card's bottom clears #dashBar's top", end.card <= end.bar + 0.5, end);

  // 14.2 Explore on the card screen: back to Explore (the entry under the card's), the focus on the card's tile, the card closed.
  let tapped = await tapShown(page, '#exploreBtn');
  let v = await st();
  const closed = await page.evaluate(() => !document.getElementById('methodologyCard').open && document.querySelectorAll('.phone-card-shown').length === 0);
  ok('14.2 #exploreBtn on the card screen: Explore, its entry { fp: explore, depth: 1 }, the focus on the card\'s tile, the card closed', tapped && (await screenIs(page, 'explore')) && v.state && v.state.fp === 'explore' && v.state.depth === 1 && v.active === 'methodologyCard' && closed, { tapped, v, closed });
  ok('14.2 then the back gesture: the dashboard', (await page.goBack().then(() => true, () => true)) && (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard')));

  // 14.3 Edit inputs on the card screen: the grid takes the card's entry (depth 2, over Explore's); a section from it is
  // depth 3; Results goes back to the dashboard and its entry; the back gesture from the grid goes to Explore.
  onIt = await openCardTile(page, 'methodologyCard');
  tapped = await tapShown(page, '#editInputsBtn');
  v = await st();
  ok('14.3 #editInputsBtn on the card screen: the grid, its entry { fp: grid, depth: 2 }, the card closed', onIt && tapped && (await screenIs(page, 'grid')) && v.state && v.state.fp === 'grid' && v.state.depth === 2 && (await page.evaluate(() => !document.getElementById('methodologyCard').open)), { onIt, tapped, v });
  await page.click('#categoryRail button[data-cat="profile"]', { timeout: 3000 });
  v = await st();
  ok('14.3 a section from it: its entry { fp: section, depth: 3 }', (await screenIs(page, 'section')) && v.state && v.state.fp === 'section' && v.state.depth === 3, v);
  tapped = await tapShown(page, '#panelBackBtn');
  v = await st();
  ok('14.3 ‹ All sections: the grid and its entry (depth 2)', tapped && (await screenIs(page, 'grid')) && (await entryIs(page, 'grid')) && v.state.depth === 2, v);
  await page.click('#categoryRail button[data-cat="profile"]', { timeout: 3000 });
  tapped = (await screenIs(page, 'section')) && (await tapShown(page, '#sectionResultsBtn'));
  ok('14.3 Results: the dashboard and its entry', tapped && (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard')));
  onIt = (await openCardTile(page, 'methodologyCard')) && (await tapShown(page, '#editInputsBtn')) && (await screenIs(page, 'grid'));
  await page.goBack();
  ok('14.3 the back gesture from that grid: Explore and its entry', onIt && (await screenIs(page, 'explore')) && (await entryIs(page, 'explore')));
  tapped = await tapShown(page, '#exploreBackBtn');
  ok('14.3 then ‹ Results: the dashboard and its entry', tapped && (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard')));
  onIt = (await openCardTile(page, 'methodologyCard')) && (await tapShown(page, '#editInputsBtn')) && (await screenIs(page, 'grid'));
  tapped = await tapShown(page, '#gridBackBtn');
  v = await st();
  ok('14.3 ‹ Results on that grid: the dashboard and its entry (depth 0), the focus on #editInputsBtn', onIt && tapped && (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard')) && v.state.depth === 0 && v.active === 'editInputsBtn', { onIt, tapped, v });

  // 14.4 A card pinned on its card screen is on the dashboard; unpinned there it leaves the dashboard (closed, back on the
  // hidden shelf), the focus on #exploreBtn, and Explore still lists it.
  onIt = await openCardTile(page, 'methodologyCard');
  tapped = await tapShown(page, '#methodologyCard .card-pin');
  const pinned = await page.evaluate(() => document.querySelector('#methodologyCard .card-pin').getAttribute('aria-pressed') === 'true');
  const back = (await cardBack(page)) && (await tapShown(page, '#exploreBackBtn')) && (await screenIs(page, 'dashboard'));
  ok('14.4 pinned on its card screen: on the dashboard, open and displayed', onIt && tapped && pinned && back && (await shown(page, '#methodologyCard')), { onIt, tapped, pinned, back });
  tapped = await tapShown(page, '#methodologyCard .card-pin');
  const gone = await until(page, () => !document.getElementById('methodologyCard').open && document.getElementById('methodologyCard').getClientRects().length === 0);
  v = await st();
  ok('14.4 unpinned on the dashboard: closed and not displayed, the focus on #exploreBtn', tapped && gone && v.active === 'exploreBtn', { tapped, gone, v });
  ok('14.4 Explore still lists it', (await openExplore(page)) && (await shown(page, '#exploreTiles [data-explore="methodologyCard"]')));

  // 14.5 Unpinned on its card screen the card stays open there; leaving the screen closes it.
  onIt = (await clickTile(page, 'methodologyCard')) && (await screenIs(page, 'card'));
  const pin = (await tapShown(page, '#methodologyCard .card-pin')) && (await tapShown(page, '#methodologyCard .card-pin'));
  const stays = await page.evaluate(() => document.querySelector('#methodologyCard .card-pin').getAttribute('aria-pressed') === 'false' && document.getElementById('methodologyCard').open && document.getElementById('methodologyCard').checkVisibility() && window.__test_inputSection().phone === 'card');
  ok('14.5 pinned then unpinned on its card screen: still open and displayed there', onIt && pin && stays, { onIt, pin, stays });
  const left = (await cardBack(page)) && (await page.evaluate(() => !document.getElementById('methodologyCard').open));
  ok('14.5 ‹ Explore: the card closed', left);
  tapped = await tapShown(page, '#exploreBackBtn');
  ok('14.5 back to the dashboard', tapped && (await screenIs(page, 'dashboard')));

  // 14.6 A crossing of 820 px from the card screen leaves its entries behind; a section reached by a jump from the dashboard
  // after it goes back to the grid ("‹ All sections"), and Results to the dashboard.
  onIt = await openCardTile(page, 'methodologyCard');
  await page.setViewportSize({ width: 1280, height: 900 });
  await until(page, () => window.innerWidth === 1280);
  await settle(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await until(page, () => window.innerWidth === 390);
  // innerWidth changes before the resize event: a jump in between is undone by the event's own switch to the dashboard.
  await settle(page);
  onIt = onIt && (await screenIs(page, 'dashboard'));
  await page.evaluate(() => window.__test_revealField('spending'));
  onIt = onIt && (await screenIs(page, 'section'));
  tapped = await tapShown(page, '#panelBackBtn');
  v = await st();
  ok('14.6 after a crossing from the card screen, a jump to a field, then ‹ All sections: the grid and its entry', onIt && tapped && (await screenIs(page, 'grid')) && (await entryIs(page, 'grid')) && v.phone === 'grid', { onIt, tapped, v });
  tapped = await tapShown(page, '#gridBackBtn');
  ok('14.6 then ‹ Results: the dashboard and its entry', tapped && (await screenIs(page, 'dashboard')) && (await entryIs(page, 'dashboard')));
  await closePage(context, errors, `${file}, 14`);
}

// The ↑ ↓ beside a pinned card's pin on the phone's dashboard: each card's pair, displayed, and its aria-disabled.
const moveView = (page) => page.evaluate(() => {
  const out = {};
  for (const card of document.querySelectorAll('.content > [id]')) {
    const up = card.querySelector('.card-move-up'), down = card.querySelector('.card-move-down');
    if (!up || !down) continue;
    out[card.id] = { up: up.checkVisibility(), down: down.checkVisibility(), upOff: up.getAttribute('aria-disabled') === 'true', downOff: down.getAttribute('aria-disabled') === 'true', label: up.getAttribute('aria-label') };
  }
  return out;
});
const pinnedOrder = (page) => page.evaluate(() => [...document.querySelectorAll('.content > [id]')].filter((c) => c.querySelector('.card-pin[aria-pressed="true"]')).map((c) => c.id));
// Opens a card's screen from Explore, pins it there, and goes back to the dashboard.
async function pinFromCardScreen(page, id) {
  const onIt = await openCardTile(page, id);
  const tapped = onIt && (await tapShown(page, `#${id} .card-pin`));
  return tapped && (await cardBack(page)) && (await tapShown(page, '#exploreBackBtn')) && (await screenIs(page, 'dashboard'));
}

async function check15(browser, file) {
  console.log(`\n${file}: check 15 (↑ ↓ beside the pin on the phone)`);
  let { context, page, errors } = await openPhone(browser, file);
  await endExample(page);

  // 15.1 One card pinned: no ↑ ↓ displayed.
  let onIt = await pinFromCardScreen(page, 'methodologyCard');
  let mv = await moveView(page);
  ok('15.1 one card pinned: no ↑ ↓ displayed anywhere', onIt && Object.values(mv).every((x) => !x.up && !x.down) && !!mv.methodologyCard, { onIt, mv });

  // 15.2 Two pinned: each shows ↑ ↓; the first's ↑ and the last's ↓ are aria-disabled; the labels name the card.
  onIt = await pinFromCardScreen(page, 'sankeyCard');
  mv = await moveView(page);
  let order = await pinnedOrder(page);
  ok('15.2 two pinned: both show ↑ ↓, in pin order', onIt && JSON.stringify(order) === '["methodologyCard","sankeyCard"]' && mv.methodologyCard.up && mv.methodologyCard.down && mv.sankeyCard.up && mv.sankeyCard.down, { onIt, order, mv });
  ok('15.2 the first\'s ↑ and the last\'s ↓ aria-disabled, the others not', mv.methodologyCard.upOff && !mv.methodologyCard.downOff && !mv.sankeyCard.upOff && mv.sankeyCard.downOff, mv);
  ok('15.2 the ↑ is labelled "Move <title> up"', /^Move .+ up$/.test(mv.methodologyCard.label || ''), mv.methodologyCard.label);
  const lay = await page.evaluate(() => {
    const c = document.getElementById('methodologyCard'), r = (q) => c.querySelector(q).getBoundingClientRect(), s = c.querySelector(':scope > summary');
    const up = r('.card-move-up'), down = r('.card-move-down'), pin = r('.card-pin'), cr = c.getBoundingClientRect();
    const sRight = s.getBoundingClientRect().right - parseFloat(getComputedStyle(s).paddingRight);
    return { up, down, pin, card: { left: cr.left, right: cr.right }, sRight };
  });
  ok('15.2 ↑, ↓ and the pin in one row, left to right, not overlapping, 38 px, inside the card; the summary\'s text ends before ↑',
    Math.abs(lay.up.top - lay.pin.top) < 1 && Math.abs(lay.down.top - lay.pin.top) < 1 && lay.up.right <= lay.down.left && lay.down.right <= lay.pin.left &&
    lay.up.width === 38 && lay.up.height === 38 && lay.up.left >= lay.card.left && lay.pin.right <= lay.card.right && lay.sRight <= lay.up.left, lay);
  ok('15.2 no overflow', !(await overflow(page)));
  // A renderer's write of a pinned card's `hidden` (no render): the pair follows it.
  await page.evaluate(() => { document.getElementById('sankeyCard').hidden = true; });
  const gone2 = await until(page, () => !document.querySelector('#methodologyCard .card-move-up').checkVisibility());
  await page.evaluate(() => { document.getElementById('sankeyCard').hidden = false; });
  const back2 = await until(page, () => document.querySelector('#methodologyCard .card-move-up').checkVisibility() && document.querySelector('#methodologyCard .card-move-down').getAttribute('aria-disabled') === 'false');
  ok('15.2 the other pinned card hidden by its renderer (no render): the pair on Methodology goes, and comes back when it shows', gone2 && back2, { gone2, back2 });

  // 15.3 ↓ on the first moves it below the second; the focus stays on that ↓, now aria-disabled; a tap on a disabled one
  // changes nothing.
  await page.click('#methodologyCard .card-move-down', { timeout: 3000 });
  order = await pinnedOrder(page);
  mv = await moveView(page);
  const focus = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('card-move-down') && document.activeElement.closest('#methodologyCard') !== null);
  ok('15.3 ↓ on Methodology: the order sankey, methodology; the focus still on its ↓, now aria-disabled', JSON.stringify(order) === '["sankeyCard","methodologyCard"]' && focus && mv.methodologyCard.downOff && mv.sankeyCard.upOff, { order, focus, mv });
  await page.click('#methodologyCard .card-move-down', { timeout: 3000, force: true });
  ok('15.3 a disabled ↓ changes nothing', JSON.stringify(await pinnedOrder(page)) === '["sankeyCard","methodologyCard"]');
  await page.click('#methodologyCard .card-move-up', { timeout: 3000 });
  ok('15.3 ↑ moves it back', JSON.stringify(await pinnedOrder(page)) === '["methodologyCard","sankeyCard"]');

  // 15.4 The order is saved: after a reload it holds.
  await page.click('#methodologyCard .card-move-down', { timeout: 3000 });
  await page.reload();
  await page.waitForFunction(() => window.__test_inputSection, null, { timeout: 10000 });
  await settle(page);
  ok('15.4 after a reload: the pinned order sankey, methodology', JSON.stringify(await pinnedOrder(page)) === '["sankeyCard","methodologyCard"]');

  // 15.5 Not on the card screen, nor at 1280.
  onIt = await openCardTile(page, 'sankeyCard');
  mv = await moveView(page);
  ok('15.5 the card screen: no ↑ ↓ displayed', onIt && !mv.sankeyCard.up && !mv.sankeyCard.down, { onIt, mv });
  await cardBack(page);
  await tapShown(page, '#exploreBackBtn');
  await page.setViewportSize({ width: 1280, height: 900 });
  await until(page, () => window.innerWidth === 1280);
  mv = await moveView(page);
  ok('15.5 1280: no ↑ ↓ displayed', Object.values(mv).every((x) => !x.up && !x.down), mv);
  await page.setViewportSize({ width: 390, height: 844 });
  await until(page, () => window.innerWidth === 390);

  // 15.6 The main chart pinned too (its pin in the chart's toolbar), at 320: its ↑ ↓ displayed, every head control inside the
  // window, no overflow.
  await page.setViewportSize({ width: 320, height: 844 });
  await until(page, () => window.innerWidth === 320);
  await screenIs(page, 'dashboard');
  const pinned = await tapShown(page, '#mainChartCard .card-pin');
  mv = await moveView(page);
  const inWin = await page.evaluate(() => [...document.querySelectorAll('#mainChartCard .result-head button')].filter((b) => b.checkVisibility()).every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth; }));
  ok('15.6 320: the main chart pinned, its ↑ ↓ displayed, its head\'s buttons inside the window, no overflow', pinned && mv.mainChartCard && mv.mainChartCard.up && mv.mainChartCard.down && inWin && !(await overflow(page)), { pinned, mv, inWin });
  const exp = (await tapShown(page, '#chartExpandBtn')) && (await until(page, () => document.getElementById('mainChartCard').classList.contains('chart-expanded')));
  mv = await moveView(page);
  ok('15.6 the main chart expanded: its pair not displayed', exp && !mv.mainChartCard.up && !mv.mainChartCard.down, { exp, mv });
  await tapShown(page, '#chartCollapseBtn');
  await until(page, () => !document.getElementById('mainChartCard').classList.contains('chart-expanded'));

  // 15.7 Unpinned down to one: no ↑ ↓.
  await tapShown(page, '#mainChartCard .card-pin');
  await tapShown(page, '#sankeyCard .card-pin');
  mv = await moveView(page);
  ok('15.7 back to one pinned: no ↑ ↓ displayed', Object.values(mv).every((x) => !x.up && !x.down), mv);
  await closePage(context, errors, `${file}, 15`);
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of FILES) {
      await check1(browser, file);
      await check2(browser, file);
      await check3(browser, file);
      await check4(browser, file);
      await check5(browser, file);
      await check6(browser, file);
      await check7(browser, file);
      await check8(browser, file);
      await check9(browser, file);
      await check10(browser, file);
      await check11(browser, file);
      await check12(browser, file);
      await check13(browser, file);
      await check14(browser, file);
      await check15(browser, file);
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
