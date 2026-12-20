// UI check of the phone's first screen (the phone first-screen declutter, PR A), both planners at phone widths: the top bar in
// one row with its ⋯ menu (checks 1.x). Not preloaded with the show-all-sections global (tests/ui_scripts.js SHOW_ALL_OFF):
// it tests the real first visit, which starts on the dashboard. Not in HOLD_OFF: a check that reads the guidance card, the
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
  ok(`1.x no page errors (${file}, 390 px)`, errors.length === 0, errors);
  await context.close();

  // 1.1 at 320 px.
  ({ context, page, errors } = await openPhone(browser, file, { width: 320, height: 844 }));
  await endExample(page);
  await topBarRow(page, 320);
  await context.close();

  // 1.5 Example mode: no Get started in the menu; the example card's button still opens the wizard.
  ({ context, page, errors } = await openPhone(browser, file));
  opened = await openMenu(page);
  ok('1.5 example mode: Get started is not in the menu, the first item focused is Light/Dark',
    opened && !(await shown(page, '#wizardBtn')) && (await activeId(page)) === 'themeToggleBtn', await activeId(page));
  if (opened) await page.keyboard.press('Escape');
  await page.click('#firstRunGetStartedBtn');
  ok('1.5 "Enter your numbers" still opens the wizard', await until(page, () => document.getElementById('wizardModal').checkVisibility()));
  await page.keyboard.press('Escape');
  await context.close();

  // 1.6 Undo in the bar.
  ({ context, page, errors } = await openPhone(browser, file));
  const s0 = await page.evaluate(() => window.__test_getState().spending);
  await endExample(page);
  ok('1.6 after an edit Undo is enabled', await page.evaluate(() => !document.getElementById('undoBtn').disabled));
  await page.click('#undoBtn');
  ok('1.6 a click on Undo puts spending back', await until(page, (v) => window.__test_getState().spending === v, s0));
  await context.close();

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
  await desk.context.close();
  ({ context, page, errors } = await openPhone(browser, file));
  await openMenu(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await until(page, () => window.innerWidth === 1280);
  await settle(page);
  const c = await topbarState(page);
  ok('1.7 crossed to 1280: ⋯ not displayed, the menu closed', !c.moreShown && !c.moreOpen, c);
  ok('1.7 crossed to 1280: the children in the desktop order', JSON.stringify(c.children) === JSON.stringify(DESKTOP_CHILDREN), c.children);
  ok('1.7 crossed to 1280: no role on .topbar-actions, #realBtn role="radio", the panel role="radiogroup"', c.role === null && c.realRole === 'radio' && c.panelRole === 'radiogroup', c);
  ok('1.7 crossed to 1280: each of the eight displayed as on a page loaded at 1280', JSON.stringify(c.shown) === JSON.stringify(d.shown), { crossed: c.shown, loaded: d.shown });
  ok(`1.x no page errors (${file}, crossing)`, errors.length === 0, errors);
  await context.close();

  // 1.8 No overflow, the open menu inside the window.
  for (const width of [320, 360, 375, 390, 600, 768]) {
    ({ context, page, errors } = await openPhone(browser, file, { width, height: width === 768 ? 1024 : 844 }));
    opened = await openMenu(page);
    ok(`1.8 the open menu at ${width} px: no overflow, inside the window`, opened && !(await overflow(page)) && (await inside(page, '.topbar-actions')));
    await context.close();
  }

  // 1.9 The Undo panel inside the window.
  for (const width of [320, 360, 375, 600, 768]) {
    ({ context, page, errors } = await openPhone(browser, file, { width, height: width === 768 ? 1024 : 844 }));
    await endExample(page);
    await page.click('#undoMenuBtn');
    const open = await until(page, () => !document.getElementById('undoPanel').hidden);
    const r = await rect(page, '#undoPanel');
    ok(`1.9 the Undo panel is inside the window at ${width} px`, open && r.left >= 0 && r.right <= width && r.top >= 0, r);
    await context.close();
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
  await context.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of FILES) {
      await check1(browser, file);
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
