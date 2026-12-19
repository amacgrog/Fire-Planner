// UI check of the input rail (input rail PR 2), both planners, above 820 px: the rail's buttons, the docked one-section
// panel, close and reopen, Ctrl+B, focus, the redraw, the colours, the tooltip, the saved layout key and the legacy one, every
// jump to a field (revealField), search, example mode, the toast's section sentence, sticky by wheel, the rail's fit, the
// tiles' switch, the status bar, the scroll compensation and overflow. Not preloaded with the show-all-sections global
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
    return { active: document.activeElement?.id, shown: el ? (el.closest('.field, .range-field') || el).checkVisibility() : null };
  }, id);
  ok(`${label}: #${id} lands (displayed, in the panel, focused) with its section (${sec}) open`, settled && open, { settled, sec, open, ...detail });
}

// 12. Every jump to a field lands it, whichever section was open before.
async function check12(browser, file) {
  const { context, page } = await openPage(browser, file);
  // End example mode with one real edit (the guidance card is hidden while the example card shows).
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
  ok(`no page errors (check 12, ${file})`, page._errors.length === 0, page._errors);
  await context.close();
}

// 14. Example mode: the search box, opening and closing sections and Ctrl+B do not end it; a plan field does. Reset with
// another section open brings the example back and keeps that section.
async function check14(browser, file) {
  const key = STORAGE_KEY[file];
  const { context, page } = await openPage(browser, file);
  const banner = () => page.locator('#firstRunBanner').isVisible();
  const saved = () => page.evaluate((k) => localStorage.getItem(k), key);
  ok('a first visit shows the example card', await banner());
  await page.fill('#fieldSearch', 'mortgage');
  await page.fill('#fieldSearch', '');
  await openSection(page, 'housing');
  await openSection(page, 'strategy');
  await page.click('#categoryRail button[data-cat="strategy"]');
  await page.keyboard.press('Control+b');
  await page.keyboard.press('Control+b');
  await page.evaluate(() => window.__test_flushRender());
  ok('typing in the search box, opening and closing sections and Ctrl+B leave the example card up', await banner());
  ok('... and write nothing under the autosave key', (await saved()) === null);
  // Reset with the panel on another section.
  await openSection(page, 'housing');
  page.once('dialog', (d) => d.accept());
  await page.click('#resetBtn');
  await page.evaluate(() => window.__test_flushRender());
  ok('Reset in example mode keeps the example card', await banner());
  ok('Reset leaves the panel on the section that was open', await sectionIsOpen(page, 'housing'));
  ok('Reset leaves nothing under the autosave key', (await saved()) === null, await saved());
  await openSection(page, 'spending');
  const before = await page.evaluate(() => window.__test_getState().spending);
  await page.fill('#spending', String(before + 1000));
  await page.locator('#spending').blur();
  await page.evaluate(() => window.__test_flushRender());
  ok('editing a plan field ends example mode', !(await banner()));
  ok(`no page errors (check 14, ${file})`, page._errors.length === 0, page._errors);
  await context.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
      console.log(`\n== ${file} ==`);
      await check12(browser, file);
      await check14(browser, file);
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
