// UI check of the input rail (input rail PR 2), both planners, above 820 px: the rail's buttons, the docked one-section
// panel, close and reopen, Ctrl+B, focus, the redraw, the colours, the tooltip, the saved layout key and the legacy one, every
// jump to a field (revealField), search, example mode, the toast's section sentence, sticky by wheel, the rail's fit, the
// tiles' switch, the status bar, the scroll compensation and overflow, a saved one-group section, a section with nothing to
// show (Survivor for a single person), the reload's scroll position and the idle "Edit inputs" sync. Not preloaded with the show-all-sections global
// (tests/ui_scripts.js SHOW_ALL_OFF): it tests the real section filter.
// In CI through `npm run test:ui`; run alone with `node test_input_rail.js` after `npm run build`.
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');

let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) { pass++; console.log(`  ok   ${desc}`); }
  else { fail++; console.log(`  FAIL ${desc}${detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); }
}

const DESKTOP = { width: 1400, height: 900 };
const STORAGE_KEY = { 'Planner_US.html': 'fireCouplePlanner.massachusettsOffline.v1', 'Planner_Canada.html': 'fireCouplePlanner.canadaOffline.v1' };

async function openPage(browser, file, { viewport = DESKTOP, seed = null, storage = null, init = null } = {}) {
  const context = await browser.newContext({ viewport });
  if (storage) await context.addInitScript((kv) => { if (!sessionStorage.getItem('__seeded')) { for (const [k, v] of kv) localStorage.setItem(k, v); sessionStorage.setItem('__seeded', '1'); } }, storage);
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page._errors = [];
  page.on('pageerror', (e) => page._errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  if (seed) {
    await page.evaluate((s) => { window.__test_editState((st) => Object.assign(st, s)); window.__test_syncControls?.(); document.getElementById('realBtn').click(); }, seed);
  }
  await page.evaluate(() => window.__test_flushRender());
  return { context, page };
}

// The rail button of a section is the open one (`.active` and aria-expanded="true"). While the pill row's "All" (which has no
// aria-expanded) is on, every section is displayed, which counts.
const sectionIsOpen = (page, key) => page.evaluate((k) => {
  const shown = (b) => !!b && b.classList.contains('active') && b.getAttribute('aria-expanded') !== 'false';
  return shown(document.querySelector(`#categoryRail button[data-cat="${k}"]`)) || shown(document.querySelector('#categoryRail button[data-cat="all"]'));
}, key);
const openSection = (page, key) => page.evaluate((k) => {
  const b = document.querySelector(`#categoryRail button[data-cat="${k}"]`);
  if (!b.classList.contains('active')) b.click();
}, key);

// Waits until the field with this id is focused, displayed and inside the panel's visible box (the smooth scroll settled),
// then reports whether that happened and whether its section is the open one.
async function landed(page, id, label) {
  let settled = true;
  try {
    await page.waitForFunction((fid) => {
      const el = document.getElementById(fid);
      if (!el || document.activeElement !== el) return false;
      const f = el.closest('.field, .range-field') || el;
      if (!f.checkVisibility()) return false;
      const panel = document.querySelector('.panel');
      const p = panel.getBoundingClientRect(), r = f.getBoundingClientRect();
      if (window.innerWidth <= 820) return r.top >= 0 && r.top < window.innerHeight;
      return r.top >= p.top && r.top < p.bottom;
    }, id, { timeout: 4000 });
  } catch { settled = false; }
  const sec = await page.evaluate((fid) => document.getElementById(fid)?.closest('#categoryFields > details.group')?.dataset.cat ?? null, id);
  const open = sec !== null && (await sectionIsOpen(page, sec));
  const detail = await page.evaluate((fid) => {
    const el = document.getElementById(fid);
    const f = el ? el.closest('.field, .range-field') || el : null, panel = document.querySelector('.panel');
    const r = f ? f.getBoundingClientRect() : null, p = panel.getBoundingClientRect();
    return { active: document.activeElement?.id, shown: f ? f.checkVisibility() : null, fieldTop: r && Math.round(r.top), panelTop: Math.round(p.top), panelBottom: Math.round(p.bottom), panelScroll: Math.round(panel.scrollTop) };
  }, id);
  ok(`${label}: #${id} lands (displayed, in the panel, focused) with its section (${sec}) open`, settled && open, { settled, sec, open, ...detail });
}

const KEYS = ['profile', 'timeline', 'income', 'spending', 'housing', 'assets', 'markets', 'benefits', 'strategy', 'survivor', 'scenarios'];
const LABELS = ['Profile', 'Timeline', 'Income', 'Spending', 'Housing', 'Assets', 'Markets', 'Benefits', 'Strategy', 'Survivor', 'Scenarios'];
// The rail: the eleven input sections (KEYS, which checks 3 and 24 use), then the Layout item (input rail PR 3b).
const RAIL_KEYS = [...KEYS, 'layout'];
const RAIL_LABELS = [...LABELS, 'Layout'];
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
    profile: ['Children', 'Tax filing status', 'State and federal income tax'],
    assets: ['Assets', 'Retirement accounts', 'Other assets'],
    benefits: ['Benefits', 'Healthcare before Medicare', 'Medical costs and HSA'] },
  'Planner_Canada.html': { ...SHARED,
    profile: ['Children', 'Province of residence'],
    assets: ['Assets', 'Locked-in accounts (LIRA, LIF)', 'Other assets'],
    benefits: ['Benefits', 'Pre-retirement healthcare'] },
};
const shownTitles = (page) => page.evaluate(() =>
  [...document.querySelectorAll('#categoryFields > details.group')].filter((g) => getComputedStyle(g).display !== 'none')
    .map((g) => g.querySelector(':scope > summary .group-title').textContent.trim()));
const box = (page, sel) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; }, sel);
const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;
const panelState = (page) => page.evaluate(() => {
  const ws = document.getElementById('workspace'), panel = document.querySelector('.panel'), main = document.querySelector('main');
  const cs = getComputedStyle(main);
  return {
    closed: ws.classList.contains('panel-closed'),
    panelShown: getComputedStyle(panel).display !== 'none',
    contentLeft: document.querySelector('.content').getBoundingClientRect().left,
    contentWidth: document.querySelector('.content').getBoundingClientRect().width,
    mainLeft: main.getBoundingClientRect().left + parseFloat(cs.paddingLeft),
    expanded: [...document.querySelectorAll('#categoryRail button[data-cat]')].filter((b) => b.getAttribute('aria-expanded') === 'true').map((b) => b.dataset.cat),
  };
});
// Waits for the docked panel's column to finish (it animates over 0.22 s): open is a width over 300 px, closed 0 px.
const columnSettled = (page, open) => page.waitForFunction((o) => {
  const w = parseFloat(getComputedStyle(document.getElementById('workspace')).gridTemplateColumns);
  return o ? w >= 339.5 : w === 0;
}, open);
function contrast(a, b) {
  const lum = ([r, g, bl]) => { const c = [r, g, bl].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
  const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

// 1-4. The first visit, the rail's buttons, each section's groups, the lone-group rule.
async function checks1to4(browser, file) {
  const { context, page } = await openPage(browser, file);
  const first = await page.evaluate(() => ({
    sec: window.__test_inputSection(),
    expanded: document.querySelector('#categoryRail button[data-cat="profile"]').getAttribute('aria-expanded'),
    title: document.getElementById('panelSectionTitle').textContent,
    gone: ['#categoryRail button[data-cat="all"]', '#sidebarCollapseBtn', '#searchCollapseBtn', '.mobile-tabs', '#mobileHeaderToggle'].filter((q) => document.querySelector(q)),
  }));
  ok('1. a first visit opens the panel on Profile', first.sec.open === 'profile' && first.expanded === 'true' && first.title === 'Profile', first);
  ok('1. only Profile\'s groups are displayed', JSON.stringify(await shownTitles(page)) === JSON.stringify(SECTIONS[file].profile), await shownTitles(page));
  ok('1. no All button, no collapse buttons, no tabs, no header toggle', first.gone.length === 0, first.gone);
  const rail = await page.evaluate(() => [...document.querySelectorAll('#categoryRail button[data-cat]')].map((b) => {
    const use = b.querySelector('use'), href = use && use.getAttribute('href');
    return { key: b.dataset.cat, label: b.getAttribute('aria-label'), sym: !!(href && document.querySelector(`symbol${href}`)), title: b.hasAttribute('title') };
  }));
  ok('2. the rail is the eleven sections in order, then Layout last', JSON.stringify(rail.map((b) => b.key)) === JSON.stringify(RAIL_KEYS) && JSON.stringify(rail.map((b) => b.label)) === JSON.stringify(RAIL_LABELS), rail);
  ok('2. every button\'s <use> resolves to a <symbol>', rail.every((b) => b.sym), rail);
  for (const key of KEYS) {
    await openSection(page, key);
    const titles = await shownTitles(page);
    const ps = await panelState(page), panel = await box(page, '.panel');
    ok(`3. "${key}" shows exactly ${JSON.stringify(SECTIONS[file][key])}, docked beside the results`,
      JSON.stringify(titles) === JSON.stringify(SECTIONS[file][key]) && ps.contentLeft >= panel.right - 0.5 && JSON.stringify(ps.expanded) === JSON.stringify([key]), { titles, ps, panelRight: panel.right });
  }
  // 4. The lone-group rule, and no group state in storage.
  const page2 = await context.newPage();
  page2._errors = [];
  page2.on('pageerror', (e) => page2._errors.push(e.message));
  await page2.goto('file://' + plannerPath(file));
  await page2.waitForFunction(() => typeof window.__test_flushRender === 'function');
  const store = () => page2.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => !k.endsWith('.layout')).sort().map((k) => [k, localStorage.getItem(k)])));
  const before = await store();
  const openOf = (cat) => page2.evaluate((c) => [...document.querySelectorAll(`#categoryFields > details.group[data-cat="${c}"]`)].map((g) => g.open), cat);
  for (const cat of ['strategy', 'survivor', 'markets']) {
    const was = await openOf(cat);
    await page2.click(`#categoryRail button[data-cat="${cat}"]`);
    const now = await openOf(cat);
    ok(`4. a click on "${cat}" opens its one closed group`, was.length === 1 && !was[0] && now[0] === true, { was, now });
  }
  const incomeBefore = await openOf('income');
  await page2.click('#categoryRail button[data-cat="income"]');
  ok('4. a click on Income leaves each of its groups as it was', JSON.stringify(incomeBefore) === JSON.stringify(await openOf('income')));
  ok('4. no group\'s open state is written to storage', (await store()) === before);
  ok(`no page errors (checks 1-4, ${file})`, page._errors.length === 0 && page2._errors.length === 0, [...page._errors, ...page2._errors]);
  await context.close();
}

// 5-7. Close and reopen, focus, the redraw (and under reduced motion).
async function checks5to7(browser, file) {
  const { context, page } = await openPage(browser, file);
  await page.click('#categoryRail button[data-cat="housing"]');
  await columnSettled(page, true);
  await page.click('#categoryRail button[data-cat="housing"]');
  await columnSettled(page, false);
  let ps = await panelState(page);
  ok('5. a second click on the open item closes the panel', ps.closed && !ps.panelShown && ps.expanded.length === 0 && near(ps.contentLeft, ps.mainLeft), ps);
  await page.click('#categoryRail button[data-cat="housing"]');
  await columnSettled(page, true);
  await page.click('#panelCloseBtn');
  await columnSettled(page, false);
  ps = await panelState(page);
  ok('5. the x closes it', ps.closed && !ps.panelShown, ps);
  await page.click('#categoryRail button[data-cat="housing"]');
  await columnSettled(page, true);
  await page.mouse.click(900, 600);
  await page.keyboard.press('Escape');
  ps = await panelState(page);
  ok('5. a click in the results and Esc do not close it', !ps.closed && ps.panelShown, ps);
  await page.keyboard.press('Control+b');
  ps = await panelState(page);
  ok('5. Ctrl+B closes', ps.closed, ps);
  await page.keyboard.press('Control+b');
  ps = await panelState(page);
  ok('5. Ctrl+B reopens the same section', !ps.closed && JSON.stringify(ps.expanded) === '["housing"]', ps);
  // Layout opened and closed: Ctrl+B reopens Layout, the last thing open (owner, 2026-12-20, D19); a section opened after it
  // is the one Ctrl+B reopens again.
  await page.click('#categoryRail button[data-cat="layout"]');
  await page.click('#categoryRail button[data-cat="layout"]');
  await columnSettled(page, false);
  await page.keyboard.press('Control+b');
  ps = await panelState(page);
  ok('5. after Layout was opened and closed, Ctrl+B reopens Layout', !ps.closed && JSON.stringify(ps.expanded) === '["layout"]', ps);
  await page.click('#categoryRail button[data-cat="housing"]');
  await page.evaluate(() => document.getElementById('wizardBtn').click());
  await page.waitForFunction(() => document.getElementById('wizardModal').getClientRects().length > 0);
  await page.keyboard.press('Control+b');
  ps = await panelState(page);
  ok('5. Ctrl+B does nothing while the wizard is open', !ps.closed, ps);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('wizardModal').getClientRects().length === 0);
  // 6. Focus.
  await page.focus('#categoryRail button[data-cat="income"]');
  await page.keyboard.press('Enter');
  ok('6. Enter on a rail button focuses the section heading', await page.evaluate(() => document.activeElement.id === 'panelSectionTitle'));
  await page.click('#panelCloseBtn');
  ok('6. the x returns focus to that section\'s rail button', await page.evaluate(() => document.activeElement.dataset.cat === 'income'));
  // 7. The redraw after a close and an open, then the same under reduced motion.
  const chartFits = () => page.evaluate(() => {
    const c = document.getElementById('chart'), w = c.getBoundingClientRect().width;
    return { canvas: c.width, wrap: w, ok: Math.abs(c.width - Math.max(600, w)) <= 1 };
  });
  const redrawn = () => page.waitForFunction(() => { const c = document.getElementById('chart'); return Math.abs(c.width - Math.max(600, c.getBoundingClientRect().width)) <= 1; }, null, { timeout: 3000 }).catch(() => {});
  for (const motion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion: motion });
    await page.click('#categoryRail button[data-cat="income"]');
    await columnSettled(page, true);
    await redrawn();
    let f = await chartFits();
    ok(`7. (${motion}) open: the main chart was redrawn at the new width`, f.ok, f);
    await page.click('#categoryRail button[data-cat="income"]');
    await columnSettled(page, false);
    await redrawn();
    f = await chartFits();
    ok(`7. (${motion}) closed: the main chart was redrawn at the new width`, f.ok, f);
  }
  ok(`no page errors (checks 5-7, ${file})`, page._errors.length === 0, page._errors);
  await context.close();
}

// 8-9. The colours in both themes; the tooltip.
async function checks8to9(browser, file) {
  const { context, page } = await openPage(browser, file);
  const colours = () => page.evaluate(() => {
    const rail = document.getElementById('categoryRail');
    const idle = rail.querySelector('button[data-cat="timeline"]'), open = rail.querySelector('button[aria-expanded="true"]');
    return { bg: getComputedStyle(rail).backgroundColor, idle: getComputedStyle(idle).color, idleName: getComputedStyle(idle.querySelector('.rail-name')).color,
      open: getComputedStyle(open).color, openBg: getComputedStyle(open).backgroundColor };
  });
  const light = await colours();
  ok('8. light theme: the rail\'s colours', light.bg === 'rgb(215, 221, 216)' && light.idle === 'rgb(71, 85, 81)' && light.open === 'rgb(237, 241, 238)' && light.openBg === 'rgb(38, 70, 63)', light);
  ok(`8. light theme: the idle name's contrast is at least 4.5:1 (${contrast(light.idleName, light.bg).toFixed(2)})`, contrast(light.idleName, light.bg) >= 4.5);
  await page.evaluate(() => document.getElementById('themeToggleBtn').click());
  const dark = await colours();
  ok('8. dark theme: the rail\'s colours', dark.bg === 'rgb(20, 26, 23)' && dark.idle === 'rgb(152, 164, 158)' && dark.open === 'rgb(14, 22, 20)' && dark.openBg === 'rgb(127, 169, 156)', dark);
  ok(`8. dark theme: the idle name's contrast is at least 4.5:1 (${contrast(dark.idleName, dark.bg).toFixed(2)})`, contrast(dark.idleName, dark.bg) >= 4.5);
  await page.evaluate(() => document.getElementById('themeToggleBtn').click());
  // 9. The tooltip.
  await page.hover('#categoryRail button[data-cat="housing"]');
  const tip = await page.evaluate(() => ({
    shown: !document.getElementById('railTooltip').hidden,
    text: document.getElementById('railTooltip').innerText,
    state: document.querySelector('#categoryFields > details.group[data-cat="housing"] .group-state')?.textContent.trim() || '',
    desc: document.querySelector('#categoryRail button[data-cat="housing"]').getAttribute('aria-describedby'),
  }));
  ok('9. hovering Housing shows its name and its group\'s state line', tip.shown && tip.text.startsWith('Housing') && tip.state !== '' && tip.text.includes(tip.state) && tip.desc === 'railTooltip', tip);
  await page.mouse.move(900, 600);
  ok('9. moving away hides it', await page.evaluate(() => document.getElementById('railTooltip').hidden));
  await page.focus('#categoryRail button[data-cat="spending"]');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  ok('9. keyboard focus shows it', await page.evaluate(() => !document.getElementById('railTooltip').hidden && document.getElementById('railTooltip').innerText.startsWith('Spending')));
  await page.keyboard.press('Escape');
  ok('9. Esc hides it and the panel stays open', await page.evaluate(() => document.getElementById('railTooltip').hidden && !document.getElementById('workspace').classList.contains('panel-closed')));
  ok('9. no rail button has a title', await page.evaluate(() => ![...document.querySelectorAll('#categoryRail button')].some((b) => b.hasAttribute('title'))));
  ok(`no page errors (checks 8-9, ${file})`, page._errors.length === 0, page._errors);
  await context.close();
}

// 10-11. The saved layout key; the legacy key.
async function checks10to11(browser, file) {
  const key = STORAGE_KEY[file], layout = key + '.layout';
  {
    const { context, page } = await openPage(browser, file);
    const undo0 = await page.evaluate(() => JSON.stringify(window.__test_undoHistory()));
    await page.click('#categoryRail button[data-cat="benefits"]');
    await page.reload();
    await page.waitForFunction(() => typeof window.__test_inputSection === 'function');
    ok('10. an open section survives a reload', (await page.evaluate(() => window.__test_inputSection().open)) === 'benefits');
    await page.click('#categoryRail button[data-cat="benefits"]');
    await page.reload();
    await page.waitForFunction(() => typeof window.__test_inputSection === 'function');
    ok('10. a closed panel survives a reload', await page.evaluate(() => window.__test_inputSection().open === null && document.getElementById('workspace').classList.contains('panel-closed')));
    await page.keyboard.press('Control+b');
    ok('10. ... and Ctrl+B opens the last section', (await page.evaluate(() => window.__test_inputSection().open)) === 'benefits');
    const saved = await page.evaluate((k) => localStorage.getItem(k), layout);
    let parsed = null;
    try { parsed = JSON.parse(saved); } catch {}
    ok('10. the layout key holds { v: 1, section, last }', parsed && parsed.v === 1 && parsed.section === 'benefits' && parsed.last === 'benefits', saved);
    const auto = await page.evaluate((k) => localStorage.getItem(k), key);
    ok('10. the autosave key holds no section', auto === null || !/"section"|"openSection"/.test(auto));
    await page.click('#categoryRail button[data-cat="housing"]');
    await page.click('#categoryRail button[data-cat="housing"]');
    ok('10. opening and closing sections leaves the undo history as it was', (await page.evaluate(() => JSON.stringify(window.__test_undoHistory()))) === undo0);
    await context.close();
  }
  {
    const { context, page } = await openPage(browser, file, { storage: [[layout, 'not json']] });
    ok('10. a corrupt layout value loads on Profile with no error', (await page.evaluate(() => window.__test_inputSection().open)) === 'profile' && page._errors.length === 0, page._errors);
    await context.close();
  }
  {
    const legacy = 'fireCouplePlanner.sidebarCollapsed.v1';
    const { context, page } = await openPage(browser, file, { storage: [[legacy, '1']] });
    ok('11. the legacy "sidebar collapsed" key starts the panel closed', (await page.evaluate(() => window.__test_inputSection().open)) === null);
    await page.click('#categoryRail button[data-cat="income"]');
    ok('11. the legacy key is still there after a rail click', (await page.evaluate((k) => localStorage.getItem(k), legacy)) === '1');
    ok(`no page errors (checks 10-11, ${file})`, page._errors.length === 0, page._errors);
    await context.close();
  }
}

// 12. Every jump to a field lands it, whichever section was open before.
async function check12(browser, file) {
  const { context, page } = await openPage(browser, file);
  // One real edit first.
  await page.evaluate(() => {
    const el = document.getElementById('spending');
    el.value = String(window.__test_getState().spending + 1000);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.evaluate(() => { window.__test_flushRender(); window.__test_flushGuidance(); });

  // The guidance list's first row.
  await openSection(page, 'scenarios');
  const rowId = await page.evaluate(() => document.querySelector('#guidanceList [data-field]')?.dataset.field ?? null);
  ok('the guidance list has a row', rowId !== null);
  if (rowId) {
    await page.click(`#guidanceList [data-field="${rowId}"]`);
    await landed(page, rowId, 'a guidance-list row');
    // The walk's Next: the next ranked field.
    await openSection(page, 'scenarios');
    if (await page.locator('#reviewNavNext').isVisible()) {
      await page.click('#reviewNavNext');
      await page.waitForFunction((prev) => document.activeElement && document.activeElement.id && document.activeElement.id !== prev, rowId, { timeout: 4000 }).catch(() => {});
      const next = await page.evaluate(() => document.activeElement.id);
      await landed(page, next, 'the review walk\'s Next');
      await page.click('#reviewNavClose');
    } else ok('the review pill shows during the walk', false);
  }

  // A goal answer's field link (spend: the spending field).
  await openSection(page, 'scenarios');
  await page.evaluate(() => {
    const chip = document.querySelector('[data-goal="spend"]');
    if (chip && !chip.classList.contains('on') && chip.getAttribute('aria-pressed') !== 'true') chip.click();
    window.__test_flushRender();
    window.__test_flushGuidance();
  });
  const goalLink = '[data-goal-answer="spend"] .goal-answer-link';
  if (await page.locator(goalLink).count()) {
    await page.click(goalLink);
    await landed(page, 'spending', 'a goal answer\'s field link');
  } else ok('the spend goal answer has a link', false);

  // An unusual-assumption link, and the unusual toast's button.
  await page.evaluate(() => { window.__test_editState((s) => { s.returnRate = 15; }); window.__test_syncControls?.(); document.getElementById('realBtn').click(); window.__test_flushRender(); });
  await openSection(page, 'scenarios');
  const jump = '#unusualAssumptionsList .unusual-jump[data-field="returnRate"]';
  if (await page.locator(jump).count()) {
    await page.evaluate((s) => document.querySelector(s).click(), jump);
    await landed(page, 'returnRate', 'an unusual-assumption link');
  } else ok('the unusual list has the return-rate link', false);
  await openSection(page, 'scenarios');
  await page.evaluate(() => document.getElementById('unusualToastBtn').click());
  await landed(page, 'returnRate', 'the unusual toast\'s button');
  await page.evaluate(() => { window.__test_editState((s) => { s.returnRate = 6; }); window.__test_syncControls?.(); document.getElementById('realBtn').click(); window.__test_flushRender(); });

  // A search result picked from the dropdown.
  await openSection(page, 'scenarios');
  await page.fill('#fieldSearch', 'mortgage');
  await page.locator('.field-search-result').first().click();
  const searchId = await page.evaluate(() => document.activeElement?.id || null);
  ok('a search result focuses a field', !!searchId, searchId);
  if (searchId) await landed(page, searchId, 'a search result');
  await page.evaluate(() => { const b = document.getElementById('fieldSearch'); b.value = ''; b.dispatchEvent(new Event('input', { bubbles: true })); });

  if (file === 'Planner_US.html') {
    // The claiming card's basis link.
    await openSection(page, 'scenarios');
    await page.evaluate(() => document.getElementById('claimingGoToFieldBtn').click());
    await landed(page, 'ssBenefitBasisA', 'the claiming card\'s basis link');
    // A Roth card's field link: the card's own delegated listener on #rothOptimizerSummary (a button like the one the card draws
    // when no conversions win, which needs a long scenario to reach).
    await openSection(page, 'scenarios');
    await page.evaluate(() => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.revealField = 'rothConvEnabled'; b.textContent = 'link';
      document.getElementById('rothOptimizerSummary').appendChild(b);
      b.click();
      b.remove();
    });
    await landed(page, 'rothConvEnabled', 'a Roth card link');
  }

  // A field under Spending changes (two closed ancestor groups).
  await page.evaluate(() => document.querySelector('[data-dyn-add="spendingTiers"]').click());
  await page.evaluate(() => window.__test_flushRender());
  await openSection(page, 'scenarios');
  const tierId = await page.evaluate(() => {
    document.getElementById('spendingTiersGroup').open = false;
    document.getElementById('spendingTiersGroup').parentElement.closest('details.group').open = false;
    return document.querySelector('#spendingTierFields input:not([type=hidden])')?.id ?? null;
  });
  ok('a spending change row has a field with an id', !!tierId, tierId);
  if (tierId) {
    await page.evaluate((id) => window.__test_revealField(id), tierId);
    await landed(page, tierId, 'a field under Spending changes');
    ok('both ancestor groups of the Spending-changes field are open', await page.evaluate(() =>
      document.getElementById('spendingTiersGroup').open && document.getElementById('spendingTiersGroup').parentElement.closest('details.group').open));
  }
  // Once more with the panel closed before the jump (a guidance-list row and the hook).
  await openSection(page, 'scenarios');
  await page.click('#categoryRail button[data-cat="scenarios"]');
  ok('the panel is closed before the jump', await page.evaluate(() => window.__test_inputSection().open === null));
  const row2 = await page.evaluate(() => document.querySelector('#guidanceList [data-field]')?.dataset.field ?? null);
  if (row2) {
    await page.click(`#guidanceList [data-field="${row2}"]`);
    await landed(page, row2, 'panel closed: a guidance-list row');
    await page.evaluate(() => document.getElementById('reviewNavClose').click());
  }
  await page.evaluate(() => window.__test_openSection(null));
  await page.evaluate(() => window.__test_revealField('mortgageRate'));
  await landed(page, 'mortgageRate', 'panel closed: __test_revealField');
  ok(`no page errors (check 12, ${file})`, page._errors.length === 0, page._errors);
  await context.close();
}

// 14. A blank first visit: the search box, opening and closing sections and Ctrl+B leave the welcome up; a plan field brings the list
// of what is missing. Start over with another section open keeps that section.
async function check14(browser, file) {
  const key = STORAGE_KEY[file];
  const { context, page } = await openPage(browser, file);
  await page.addInitScript(() => { globalThis.__testExampleStart = false; });
  await page.reload();
  const welcome = () => page.evaluate(() => !document.getElementById('setupPanel').hidden && /^Will your money/.test(document.getElementById('setupPanelTitle').textContent));
  const saved = () => page.evaluate((k) => localStorage.getItem(k), key);
  ok('a first visit shows the welcome', await welcome());
  await page.fill('#fieldSearch', 'mortgage');
  await page.fill('#fieldSearch', '');
  await openSection(page, 'housing');
  await openSection(page, 'strategy');
  await page.click('#categoryRail button[data-cat="strategy"]');
  await page.keyboard.press('Control+b');
  await page.keyboard.press('Control+b');
  await page.evaluate(() => window.__test_flushRender());
  ok('typing in the search box, opening and closing sections and Ctrl+B leave the welcome up', await welcome());
  ok('... and write nothing under the autosave key', (await saved()) === null);
  // Reset with the panel on another section.
  await openSection(page, 'housing');
  page.once('dialog', (d) => d.accept());
  await page.click('#resetBtn');
  await page.evaluate(() => window.__test_flushRender());
  ok('Start over on a blank page keeps the welcome', await welcome());
  ok('Reset leaves the panel on the section that was open', await sectionIsOpen(page, 'housing'));
  ok('Reset leaves nothing under the autosave key', (await saved()) === null, await saved());
  await openSection(page, 'spending');
  await page.fill('#spending', '61000');
  await page.locator('#spending').blur();
  await page.evaluate(() => window.__test_flushRender());
  ok('an answer ends the welcome', !(await welcome()));
  ok(`no page errors (check 14, ${file})`, page._errors.length === 0, page._errors);
  await context.close();
}

// 13. Search.
async function check13(browser, file) {
  const { context, page } = await openPage(browser, file);
  await page.click('#categoryRail button[data-cat="housing"]');
  const y0 = await page.evaluate(() => window.scrollY);
  await page.fill('#fieldSearch', 'income');
  const m = await page.evaluate(() => {
    const matches = [...document.querySelectorAll('.panel .field-match')].filter((f) => f.checkVisibility());
    const secs = [...new Set(matches.map((f) => f.closest('#categoryFields > details.group')?.dataset.cat))];
    return { n: matches.length, secs, dropdown: document.querySelectorAll('.field-search-result').length };
  });
  ok('13. a query shows matches from other sections in the panel and the dropdown', m.n > 0 && m.secs.some((c) => c !== 'housing') && m.dropdown > 0, m);
  await page.waitForFunction(() => {
    const f = document.querySelector('.panel .field-match'), p = document.querySelector('.panel').getBoundingClientRect(), r = f.getBoundingClientRect();
    return r.top >= p.top && r.bottom <= p.bottom;
  }, null, { timeout: 3000 }).catch(() => {});
  const inBox = await page.evaluate(() => {
    const f = document.querySelector('.panel .field-match'), p = document.querySelector('.panel').getBoundingClientRect(), r = f.getBoundingClientRect();
    return r.top >= p.top && r.bottom <= p.bottom;
  });
  ok('13. the first match is scrolled into the panel and the page did not scroll', inBox && (await page.evaluate(() => window.scrollY)) === y0);
  await page.fill('#fieldSearch', '');
  ok('13. clearing the query shows Housing again', JSON.stringify(await shownTitles(page)) === '["Housing"]', await shownTitles(page));
  await page.fill('#fieldSearch', 'rate');
  await page.click('#categoryRail button[data-cat="markets"]');
  const mk = await page.evaluate(() => ({ q: document.getElementById('fieldSearch').value, open: window.__test_inputSection().open,
    lone: document.querySelector('#categoryFields > details.group[data-cat="markets"]').open }));
  ok('13. a rail click during a query clears it, shows Markets and leaves its one group open', mk.q === '' && mk.open === 'markets' && mk.lone && JSON.stringify(await shownTitles(page)) === '["Market assumptions"]', mk);
  await page.fill('#fieldSearch', 'rate');
  await page.click('#categoryRail button[data-cat="markets"]');
  const mk2 = await page.evaluate(() => ({ q: document.getElementById('fieldSearch').value, open: window.__test_inputSection().open }));
  ok('13. a click on the open item during a query clears it and the panel stays open', mk2.q === '' && mk2.open === 'markets', mk2);
  await page.fill('#fieldSearch', 'mortgage');
  await page.locator('.field-search-result').first().click();
  const pick = await page.evaluate(() => ({ q: document.getElementById('fieldSearch').value, open: window.__test_inputSection().open, showAll: window.__test_inputSection().showAll }));
  ok('13. picking a result keeps the query and opens the field\'s section', pick.q === 'mortgage' && pick.open === 'housing' && pick.showAll, pick);
  await page.evaluate(() => window.__test_revealField('returnRate'));
  await landed(page, 'returnRate', '13. a field the query hides');
  ok('13. ... and the query was cleared', (await page.evaluate(() => document.getElementById('fieldSearch').value)) === '');
  ok(`no page errors (check 13, ${file})`, page._errors.length === 0, page._errors);
  await context.close();
}

// 15. The undo toast names the section of a change that is not on screen (one or two sections; none for three or more, and
// none while the changed field's section is the one showing). US: the claiming card's Apply. Both: a kept move, a Reset,
// and the phone's rule (the section counts as on screen only on the section screen).
// A widowed person of 60 with no tax: the claiming card's best cell is not the current one, so the card offers an Apply.
const CLAIM_SEED = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, incomeA: 0, tenure: 'rent', rent: 0, homeValue: 0,
  mortgage: 0, mortgagePrincipal: 0, maintenance: 0, cash: 400000, cashReserve: 1000000, taxable: 0, tradIraA: 0, trad401kA: 0,
  rothIraA: 0, roth401kA: 0, returnRate: 0, hysaRate: 0, bondReturn: 0, bondYears: 0, dividendYield: 0, inflation: 0,
  spending: 10000, healthcare: 0, medicareYearly: 0, acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false,
  guardrailsEnabled: false, stateTax: 'tx', ssMonthlyA: 2000, ssStartAgeA: 70, ssBenefitBasisA: 'pia', ssWidowed: true,
  ssSurvivorMonthlyFra: 3000, ssSurvivorStartAge: 60,
};
const toastText = (page) => page.evaluate(() => (document.getElementById('undoToast').hidden ? null : document.getElementById('undoToastText').textContent));
const flushAll = (page) => page.evaluate(() => { window.__test_flushRender(); window.__test_flushClaimSearch?.(); });
// Tries and keeps a move that changes `spending`; returns the toast's text.
async function keepSpendingMove(page, label) {
  await page.evaluate((l) => window.__test_tryMove({ label: l, patch: { spending: window.__test_getState().spending - 1000 } }), label);
  await flushAll(page);
  const kept = await page.evaluate(() => window.__test_keepMove());
  await flushAll(page);
  return { kept, text: await toastText(page) };
}
async function check15(browser, file) {
  const us = file === 'Planner_US.html';
  if (us) {
    const { context, page } = await openPage(browser, file, { seed: CLAIM_SEED });
    const apply = async () => {
      await page.evaluate(() => { document.getElementById('claimingCard').open = true; });
      await flushAll(page);
      const shown = await page.evaluate(() => window.__test_claimingCard().applyShown);
      const done = await page.evaluate(() => window.__test_applyClaim());
      return { shown, done, text: await toastText(page) };
    };
    await openSection(page, 'profile');
    const out = await apply();
    ok('15. the claiming card\'s Apply with Profile open: the toast ends "Changed in Benefits."', out.shown && out.done && out.text === 'Applied claiming ages. Changed in Benefits. ', out);
    ok('15. ... and the fields it wrote are in Benefits', (await page.evaluate(() => ['ssStartAgeA', 'ssSurvivorStartAge'].map((id) => document.getElementById(id).closest('#categoryFields > details.group').dataset.cat).join())) === 'benefits,benefits');
    await page.click('#undoToastBtn');
    await flushAll(page);
    await openSection(page, 'benefits');
    const seen = await apply();
    ok('15. the same Apply with Benefits open: the label alone', seen.shown && seen.done && seen.text === 'Applied claiming ages. ', seen);
    await page.click('#undoToastBtn');
    await flushAll(page);
    await page.click('#panelCloseBtn');
    const closed = await apply();
    ok('15. the same Apply with the panel closed: the sentence again', closed.shown && closed.done && closed.text === 'Applied claiming ages. Changed in Benefits. ', closed);
    ok(`no page errors (check 15, the claiming card, ${file})`, page._errors.length === 0, page._errors);
    await context.close();
  }
  {
    // A kept move, and a Reset. The seed changes fields of three sections, so the Reset's entry spans three.
    const { context, page } = await openPage(browser, file, { seed: { spending: 61000, returnRate: 5.5, lifeExpectancyA: 93 } });
    const where = await page.evaluate(() => {
      const cat = (id) => document.getElementById(id).closest('#categoryFields > details.group').dataset.cat;
      const sec = cat('spending');
      return { sec, name: document.querySelector(`#categoryRail button[data-cat="${sec}"]`).getAttribute('aria-label'), seeded: [...new Set(['spending', 'returnRate', 'lifeExpectancyA'].map(cat))] };
    });
    const other = where.sec === 'profile' ? 'markets' : 'profile';
    await openSection(page, other);
    const away = await keepSpendingMove(page, 'spend less');
    ok(`15. a kept move with ${other} open: the toast names the changed field's section (${where.name})`, away.kept === true && away.text === `Kept: spend less. Changed in ${where.name}. `, away);
    await openSection(page, where.sec);
    const here = await keepSpendingMove(page, 'spend less again');
    ok('15. a kept move with that section open: the label alone', here.kept === true && here.text === 'Kept: spend less again. ', here);
    // Two sections out of sight are both named; the query's show-all state adds nothing.
    await openSection(page, other);
    await page.evaluate(() => {
      window.__test_tryMove({ label: 'two things', patch: { spending: window.__test_getState().spending - 1000, returnRate: 6 } });
    });
    await flushAll(page);
    await page.evaluate(() => window.__test_keepMove());
    const two = await toastText(page);
    const names = await page.evaluate(() => ['spending', 'returnRate'].map((id) => {
      const sec = document.getElementById(id).closest('#categoryFields > details.group').dataset.cat;
      return document.querySelector(`#categoryRail button[data-cat="${sec}"]`).getAttribute('aria-label');
    }));
    ok('15. a change in two sections out of sight names both, joined by "and"', names[0] !== names[1] && (two === `Kept: two things. Changed in ${names[0]} and ${names[1]}. ` || two === `Kept: two things. Changed in ${names[1]} and ${names[0]}. `), { two, names });
    await flushAll(page);
    await page.fill('#fieldSearch', 'zzzz');
    const typed = await keepSpendingMove(page, 'while searching');
    ok('15. while a search query shows every section: the label alone', typed.kept === true && typed.text === 'Kept: while searching. ', typed);
    await page.fill('#fieldSearch', '');
    await openSection(page, other);
    page.once('dialog', (d) => d.accept());
    await page.click('#resetBtn');
    await page.evaluate(() => window.__test_flushRender());
    const reset = await toastText(page);
    ok('15. a Reset that changes three sections: the label alone', where.seeded.length === 3 && reset === 'Started over with a blank plan. ', { reset, seeded: where.seeded });
    ok(`no page errors (check 15, ${file})`, page._errors.length === 0, page._errors);
    await context.close();
  }
  {
    // 820 px and under: the open section is on screen only on the section screen.
    const { context, page } = await openPage(browser, file, { viewport: { width: 390, height: 844 }, seed: { spending: 61000 } });
    const sec = await page.evaluate(() => document.getElementById('spending').closest('#categoryFields > details.group').dataset.cat);
    const name = await page.evaluate((k) => document.querySelector(`#categoryRail button[data-cat="${k}"]`).getAttribute('aria-label'), sec);
    await page.evaluate((k) => { window.__test_openSection(k); window.__test_phoneScreen('dashboard'); }, sec);
    const dash = await keepSpendingMove(page, 'spend less');
    const at = await page.evaluate(() => window.__test_inputSection());
    ok('15. phone, on the dashboard with that section the open one: the toast names it', at.phone === 'dashboard' && at.open === sec && dash.text === `Kept: spend less. Changed in ${name}. `, { at, dash });
    await page.evaluate(() => window.__test_phoneScreen('section'));
    const onSec = await keepSpendingMove(page, 'spend less again');
    const at2 = await page.evaluate(() => window.__test_inputSection());
    ok('15. phone, on that section\'s screen: the label alone', at2.phone === 'section' && at2.open === sec && onSec.text === 'Kept: spend less again. ', { at2, onSec });
    ok(`no page errors (check 15, phone, ${file})`, page._errors.length === 0, page._errors);
    await context.close();
  }
}

// Waits until the page's scroll position has not moved for five frames in a row (a wheel's smooth scroll has finished),
// at most 3 s: a fixed wait is too short on a slow CI machine.
async function scrollSettled(page) {
  await page.evaluate(() => new Promise((resolve) => {
    let last = window.scrollY, still = 0;
    const t0 = performance.now();
    const tick = () => {
      if (window.scrollY === last) still++;
      else { still = 0; last = window.scrollY; }
      if (still >= 5 || performance.now() - t0 > 3000) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}

// The figures a sticky check depends on, for its failure detail: the scroll, the top bar, the offsets the CSS reads, and the
// chain of elements under the wheel's pointer (a scroller there takes the wheel before the page).
const layoutAt = (page) => page.evaluate(() => {
  const cs = getComputedStyle(document.documentElement), chain = [];
  for (let e = document.elementFromPoint(900, 500); e && chain.length < 5; e = e.parentElement) {
    const st = getComputedStyle(e);
    chain.push(String(e.id || e.className || e.tagName).slice(0, 24) + (/(auto|scroll)/.test(st.overflowY) && e.scrollHeight > e.clientHeight ? '[scroller]' : ''));
  }
  return { y: scrollY, docH: document.documentElement.scrollHeight, topbar: document.querySelector('.topbar').offsetHeight, topbarH: cs.getPropertyValue('--topbar-h'), statusH: cs.getPropertyValue('--plan-status-h'), panelTopCss: getComputedStyle(document.querySelector('.panel')).top, under: chain.join(' < ') };
});

// 16-22. Sticky by wheel, the rail's fit, the tiles' switch, the status bar, the scroll compensation, the filing choice,
// overflow.
async function checks16to22(browser, file) {
  const { context, page } = await openPage(browser, file);
  for (const closed of [false, true]) {
    const label = closed ? 'panel closed' : 'panel open';
    await page.evaluate((c) => window.__test_openSection(c ? null : 'spending'), closed);
    await columnSettled(page, !closed);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
    const r0 = await box(page, '#categoryRail');
    ok(`16. (${label}) at scroll 0 the rail's bottom is the window's bottom`, near(r0.bottom, 900), r0);
    await page.mouse.move(900, 500);
    for (let i = 0; i < 15; i++) await page.mouse.wheel(0, 100);
    await scrollSettled(page);
    // These steps can reach the end of the page (how far depends on the fonts), where a sticky element is pushed up by the
    // end of its container, as it should be: step back up 500 px first, so both readings are taken mid-page, stuck.
    await page.mouse.wheel(0, -500);
    await scrollSettled(page);
    const tb = await box(page, '.topbar');
    const r1 = await box(page, '#categoryRail'), p1 = closed ? null : await box(page, '.panel');
    const at1 = await layoutAt(page);
    await page.mouse.wheel(0, -150);
    await scrollSettled(page);
    await page.mouse.wheel(0, -150);
    await scrollSettled(page);
    const r2 = await box(page, '#categoryRail'), p2 = closed ? null : await box(page, '.panel');
    ok(`16. (${label}) wheeled: the rail is stuck under the top bar, its bottom at the window's bottom`, near(r1.top, tb.bottom) && near(r2.top, tb.bottom) && near(r1.bottom, 900) && near(r2.bottom, 900), { r1, r2, tb: tb.bottom });
    if (!closed) ok(`16. (${label}) the panel's top is stable over two more wheel steps, mid-page`, near(p1.top, p2.top), { p1: p1.top, p2: p2.top, at1, at2: await layoutAt(page) });
    // 19. The status bar over the results only.
    const bar = await box(page, '#planStatusBar'), content = await box(page, '.content');
    const shown = await page.evaluate(() => getComputedStyle(document.getElementById('planStatusBar')).visibility === 'visible');
    ok(`19. (${label}) the status bar shows and spans the results only`, shown && near(bar.left, content.left) && near(bar.right, content.right), { bar, content });
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await page.evaluate(() => window.__test_openSection('profile'));
  // 20. The first autosave changes the status text. It could wrap the top bar and move the page: the bar shows it only for a failed save.
  const moved = await page.evaluate(() => {
    const el = document.getElementById('saveStatus'), text = el.textContent;
    const at = () => [document.querySelector('.topbar').offsetHeight, document.getElementById('topbarActions').offsetWidth, document.querySelector('.workspace').getBoundingClientRect().top];
    const w = ['Changes save in this browser', 'Plan autosaved in this browser'].map((t) => { el.textContent = t; return at(); });
    el.textContent = text;
    return w;
  });
  ok('20. the first autosave moves nothing', moved[0].every((v) => v > 0) && moved[0].join() === moved[1].join(), moved);
  // The scroll compensation in the docked panel.
  // The first change can redraw notes above the panel: tick twice first.
  await page.click('#singlePerson');
  await page.click('#singlePerson');
  await page.waitForTimeout(200);
  await page.evaluate(() => { const p = document.querySelector('.panel'); p.scrollTop = 0; });
  const y0 = await page.evaluate(() => window.scrollY);
  const t0 = (await box(page, '#singlePerson')).top;
  await page.click('#singlePerson');
  await page.waitForTimeout(200);
  const t1 = (await box(page, '#singlePerson')).top;
  ok('20. ticking a checkbox that adds fields keeps it in place, and the page does not scroll', near(t0, t1, 1) && (await page.evaluate(() => window.scrollY)) === y0, { t0, t1 });
  await page.click('#singlePerson');
  // 21. US: the filing choice on one line.
  if (file === 'Planner_US.html') {
    const m = await page.evaluate(() => { const b = document.getElementById('singleBtn'); return { h: b.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(b).lineHeight) || 20 }; });
    ok('21. "Two single filers" is on one line with Profile open', m.h < 2 * m.lh + 16, m);
  }
  // 22. No horizontal overflow.
  for (const width of [1280, 821]) {
    await page.setViewportSize({ width, height: 900 });
    for (const closed of [false, true]) {
      await page.evaluate((c) => window.__test_openSection(c ? null : 'income'), closed);
      await columnSettled(page, !closed);
      ok(`22. no horizontal overflow at ${width}x900, panel ${closed ? 'closed' : 'open'}`, !(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)));
    }
  }
  // 17. The rail's fit (every item on screen at scroll 0, with its name at every height).
  const fit = [];
  for (const height of [640, 600, 560]) {
    await page.setViewportSize({ width: 1351, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    const r = await page.evaluate(() => [...document.querySelectorAll('#categoryRail button[data-cat]')].map((b) => {
      const x = b.getBoundingClientRect();
      return { key: b.dataset.cat, top: Math.round(x.top), bottom: Math.round(x.bottom), name: getComputedStyle(b.querySelector('.rail-name')).display !== 'none' };
    }));
    fit.push({ height, items: r.map((x) => `${x.key}:${x.top}-${x.bottom}`).join(' ') });
    if (height !== 600) {
      ok(`17. at 1351x${height} every rail item is inside the window at scroll 0, names shown`,
        r.every((x) => x.top >= 0 && x.bottom <= height) && r.every((x) => x.name), r);
    }
  }
  console.log('  measure rail fit:', JSON.stringify(fit));
  // 18. The tiles' switch (layout widths: no scrollbar in a headless viewport).
  const tiles = [];
  for (const width of [1080, 1265, 1425]) {
    await page.setViewportSize({ width, height: 900 });
    for (const closed of [false, true]) {
      await page.evaluate((c) => window.__test_openSection(c ? null : 'profile'), closed);
      await columnSettled(page, !closed);
      await page.waitForTimeout(100);
      const t = await page.evaluate(() => { const row = document.querySelector('.metrics-primary'); return { w: Math.round(row.getBoundingClientRect().width * 10) / 10, twoCol: row.classList.contains('two-col') }; });
      tiles.push({ width, closed, ...t });
    }
  }
  console.log('  measure tiles:', JSON.stringify(tiles));
  const at = (w, c) => tiles.find((t) => t.width === w && t.closed === c);
  ok('18. panel open: two to a row at 1080, one row at 1265 and 1425', at(1080, false).twoCol && !at(1265, false).twoCol && !at(1425, false).twoCol, tiles);
  ok('18. panel closed at 1080: one row', !at(1080, true).twoCol, tiles);
  ok(`no page errors (checks 16-22, ${file})`, page._errors.length === 0, page._errors);
  await context.close();
}

// 23-26. A one-group section opened by a reload or Ctrl+B; a section with nothing to show; a reload keeps the scroll
// position; a render above 820 px does not touch the phone button's height.
async function checks23to26(browser, file) {
  const key = STORAGE_KEY[file], layout = key + '.layout';
  const groupsOpen = (page, cat) => page.evaluate((c) => [...document.querySelectorAll(`#categoryFields > details.group[data-cat="${c}"]`)].map((g) => g.open), cat);
  const railShows = (page, cat) => page.evaluate((c) => document.querySelector(`#categoryRail button[data-cat="${c}"]`).checkVisibility(), cat);
  const shownCats = (page) => page.evaluate(() => [...new Set([...document.querySelectorAll('#categoryFields > details.group')].filter((g) => g.checkVisibility()).map((g) => g.dataset.cat))]);
  const setSingle = async (page, single) => {
    await page.evaluate((want) => { const box = document.getElementById('singlePerson'); if (box.checked !== want) box.click(); window.__test_flushRender(); }, single);
    await page.waitForFunction((want) => document.getElementById('survivorGroup').hidden === want, single);
  };
  {
    // 23. Strategy is one group, closed in the markup.
    const { context, page } = await openPage(browser, file, { storage: [[layout, JSON.stringify({ v: 1, section: 'strategy', last: 'strategy' })]] });
    const at = await page.evaluate(() => window.__test_inputSection().open), groups = await groupsOpen(page, 'strategy');
    ok('23. a saved one-group section (Strategy) loads with its group open', at === 'strategy' && groups.length === 1 && groups[0] === true, { at, groups });
    ok(`no page errors (check 23, reload, ${file})`, page._errors.length === 0, page._errors);
    await context.close();
  }
  {
    const { context, page } = await openPage(browser, file, { storage: [[layout, JSON.stringify({ v: 1, section: null, last: 'markets' })]] });
    const before = await groupsOpen(page, 'markets');
    await page.keyboard.press('Control+b');
    const at = await page.evaluate(() => window.__test_inputSection().open), groups = await groupsOpen(page, 'markets');
    ok('23. Ctrl+B reopening a one-group section (Markets) opens its group', at === 'markets' && before.length === 1 && before[0] === false && groups[0] === true, { at, before, groups });
    ok(`no page errors (check 23, Ctrl+B, ${file})`, page._errors.length === 0, page._errors);
    await context.close();
  }
  {
    // 24. Survivor's one group is hidden for a single person.
    const { context, page } = await openPage(browser, file);
    ok('24. a couple: the Survivor rail button shows', await railShows(page, 'survivor'));
    await page.click('#categoryRail button[data-cat="survivor"]');
    await setSingle(page, true);
    let at = await page.evaluate(() => window.__test_inputSection().open), cats = await shownCats(page);
    ok('24. made single with Survivor open: Profile opens in its place', at === 'profile' && JSON.stringify(cats) === '["profile"]', { at, cats });
    ok('24. a single person: no Survivor rail button, the other ten show', !(await railShows(page, 'survivor')) && (await Promise.all(KEYS.filter((k) => k !== 'survivor').map((k) => railShows(page, k)))).every(Boolean));
    await page.evaluate(() => window.__test_openSection('survivor'));
    at = await page.evaluate(() => window.__test_inputSection().open);
    ok('24. ... and opening Survivor by code opens Profile', at === 'profile', at);
    // A saved Survivor section on a single household (written by hand: the page itself no longer saves one).
    await page.waitForFunction((k) => { try { return JSON.parse(localStorage.getItem(k)).singlePerson === true; } catch { return false; } }, key).catch(() => {});
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ v: 1, section: 'survivor', last: 'survivor' })), layout);
    await page.reload();
    await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
    await page.evaluate(() => window.__test_flushRender());
    const loaded = await page.evaluate(() => ({ single: window.__test_getState().singlePerson, at: window.__test_inputSection().open, closed: document.getElementById('workspace').classList.contains('panel-closed') }));
    cats = await shownCats(page);
    ok('24. a saved Survivor section on a single household loads on Profile', loaded.single === true && loaded.at === 'profile' && !loaded.closed && JSON.stringify(cats) === '["profile"]' && !(await railShows(page, 'survivor')), { loaded, cats });
    // The panel closed with Survivor the last section: Ctrl+B opens Profile.
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ v: 1, section: null, last: 'survivor' })), layout);
    await page.reload();
    await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
    await page.evaluate(() => window.__test_flushRender());
    await page.keyboard.press('Control+b');
    at = await page.evaluate(() => window.__test_inputSection().open);
    ok('24. the panel closed with Survivor the last section, single: Ctrl+B opens Profile', at === 'profile', at);
    await setSingle(page, false);
    at = await page.evaluate(() => window.__test_inputSection().open);
    ok('24. a couple again: the Survivor button is back, the open section stays', (await railShows(page, 'survivor')) && at === 'profile', at);
    await page.click('#categoryRail button[data-cat="survivor"]');
    cats = await shownCats(page);
    ok('24. ... and it opens the Survivor section', JSON.stringify(cats) === '["survivor"]', cats);
    ok(`no page errors (check 24, ${file})`, page._errors.length === 0, page._errors);
    await context.close();
  }
  {
    // 25. Above 820 px the browser's own scroll restoration stays on.
    const { context, page } = await openPage(browser, file);
    ok('25. above 820 px history.scrollRestoration is "auto"', (await page.evaluate(() => history.scrollRestoration)) === 'auto');
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForFunction(() => window.scrollY === 600);
    await page.reload();
    await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
    const kept = await page.waitForFunction(() => window.scrollY > 0, null, { timeout: 3000 }).then(() => true, () => false);
    ok('25. a reload keeps the page\'s scroll position', kept, await page.evaluate(() => window.scrollY));
    await page.evaluate(() => window.scrollTo(0, 0));
    // 26. A render above 820 px: the phone button's height property is 0 and is not written again.
    await page.evaluate(() => {
      window.__editInputsWrites = 0;
      const set = CSSStyleDeclaration.prototype.setProperty;
      CSSStyleDeclaration.prototype.setProperty = function (name, ...rest) {
        if (name === '--phone-bar-h') window.__editInputsWrites++;
        return set.call(this, name, ...rest);
      };
      const el = document.getElementById('spending');
      el.value = String(window.__test_getState().spending + 1000);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      window.__test_flushRender();
      window.dispatchEvent(new Event('resize'));
      window.visualViewport?.dispatchEvent(new Event('scroll'));
    });
    const idle = await page.evaluate(() => ({ writes: window.__editInputsWrites, h: document.documentElement.style.getPropertyValue('--phone-bar-h'), hidden: document.getElementById('dashBar').hidden }));
    ok('26. above 820 px a render, a resize and a viewport scroll do not write --phone-bar-h (0px, the bar hidden)', idle.writes === 0 && idle.h === '0px' && idle.hidden === true, idle);
    ok(`no page errors (checks 25-26, ${file})`, page._errors.length === 0, page._errors);
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
      console.log(`\n== ${file} ==`);
      await checks1to4(browser, file);
      await checks5to7(browser, file);
      await checks8to9(browser, file);
      await checks10to11(browser, file);
      await check12(browser, file);
      await check13(browser, file);
      await check14(browser, file);
      await check15(browser, file);
      await checks16to22(browser, file);
      await checks23to26(browser, file);
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
