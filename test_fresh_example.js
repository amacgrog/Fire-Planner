// UI check (CI: `npm run test:ui`): "See an example" shows the landing page's household (US) and sets the person's own plan aside: from a
// blank plan, a half-answered one and a finished one, editing, undoing and reloading in the example leaves the plan, its undo history and
// the stored text exactly as they were. One temporary view at a time; print, CSV and both assistant tools say it is an example.
//   node test_fresh_example.js
const fs = require('fs');
const { chromium } = require('playwright');
const { PLANNERS, SIZES, reporter, openPlanner, tool } = require('./tests/helpers/fresh-page.js');
const { ok, done } = reporter('test_fresh_example');
const settle = (page) => page.waitForTimeout(350);
const mine = (page, P) =>
  page.evaluate((k) => ({ state: JSON.stringify(window.__test_getState()), undo: document.getElementById('undoPanel')?.textContent ?? '', stored: localStorage.getItem(k) }), P.key);

async function visit(page, P, label) {
  await settle(page);
  const before = await mine(page, P);
  await page.evaluate(() => document.getElementById('exampleBtn').click());
  ok(`${label}: the banner shows`, await page.isVisible('#exampleBanner'));
  ok(`${label}: results show`, await page.evaluate(() => window.fireProjection !== null && document.getElementById('setupPanel').hidden));
  await page.evaluate(() => {
    const spending = document.getElementById('spending');
    window.__test_openSection('spending');
    spending.value = '90000';
    for (const type of ['input', 'change']) spending.dispatchEvent(new Event(type, { bubbles: true }));
  });
  await settle(page);
  ok(`${label}: an edit there stays there, and the banner with it`, (await page.evaluate(() => window.__test_getState().spending)) === 90000 && (await page.isVisible('#exampleBanner')));
  ok(`${label}: and is not stored`, (await mine(page, P)).stored === before.stored);
  await page.evaluate(() => document.getElementById('undoBtn').click());
  const locks = await page.evaluate(() => ['resetBtn', 'saveScenarioBtn', 'importScenarioBtn', 'msRunBtn'].filter((id) => !document.getElementById(id).disabled));
  ok(`${label}: starting over, saving, importing and scenarios are off`, locks.length === 0, locks);
  const spent = await page.evaluate(() => window.__test_getState().spending);
  const reply = await tool(page, 'update_fire_assumptions', { spending: 12345 });
  ok(`${label}: the assistant changes nothing and says why`, reply.status === 'example' && (await page.evaluate(() => window.__test_getState().spending)) === spent, reply);
  ok(`${label}: its read names the example`, /example household/.test((await tool(page, 'read_fire_projection')).note));
  await page.evaluate(() => document.getElementById('exampleBackBtn').click());
  const setupOpen = await page.evaluate(() => document.getElementById('wizardOverlay').classList.contains('open'));
  ok(`${label}: from a blank plan the button opens the setup, else it goes back`, setupOpen === label.endsWith('blank'));
  if (setupOpen) await page.evaluate(() => document.getElementById('wizardXBtn').click());
  await settle(page);
  const after = await mine(page, P);
  for (const part of ['state', 'undo', 'stored']) ok(`${label}: the ${part} is as it was`, after[part] === before[part], [before[part], after[part]]);
  // Closing the page inside the example loses nothing.
  await page.evaluate(() => document.getElementById('exampleBtn').click());
  await page.reload();
  ok(`${label}: a reload inside the example comes back to the plan`, (await mine(page, P)).state === before.state && !(await page.isVisible('#exampleBanner')));
  ok(`${label}: with the same text stored`, (await mine(page, P)).stored === before.stored);
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(PLANNERS.flatMap((P) => SIZES.map(async (viewport) => {
    const at = `${P.name} ${viewport.width}`;
    const page = await openPlanner(browser, P, { viewport, ok });
    await visit(page, P, `${at}, blank`);
    await page.evaluate(() => window.__test_openSection('timeline'));
    await page.fill('#ageA', '44');
    await page.locator('#ageA').blur();
    await visit(page, P, `${at}, half answered`);
    // Finished: the example's own values as the person's plan, with an edit to undo.
    await page.evaluate(() => {
      document.getElementById('exampleBtn').click();
      const s = window.__test_getState();
      document.getElementById('exampleBackBtn').click();
      window.__test_replaceState({ ...s, setupRecord: { open: [], skipped: [], typical: [] } });
      window.__test_showState();
    });
    await page.evaluate(() => window.__test_openSection('spending'));
    await page.fill('#spending', '61000');
    await page.locator('#spending').blur();
    await visit(page, P, `${at}, finished`);
    // One temporary view at a time.
    await page.evaluate(() => { window.__test_runMarketScenario({ kind: 'crash', crashes: [{ age: 60, drop: 40, fallYears: 2, recoverPct: 50, recoverYears: 3, inflation: 9, bondReturn: 2 }] }); });
    const inScenario = await page.evaluate(() => window.__test_marketScenarioSnapshot() !== null);
    ok(`${at}: a market scenario is on`, inScenario);
    await page.evaluate(() => document.getElementById('exampleBtn').click());
    ok(`${at}: the example waits for it, and says so`, !(await page.isVisible('#exampleBanner')) && /Revert the market scenario first/.test(await page.textContent('#planNote')));
    await page.evaluate(() => { window.__test_revertMarketScenario(); document.getElementById('exampleBtn').click(); });
    ok(`${at}: no scenario starts inside the example`, await page.evaluate(() => window.__test_runMarketScenario({ kind: 'crash', crashes: [{ age: 60, drop: 40, fallYears: 2, recoverPct: 50, recoverYears: 3, inflation: 9, bondReturn: 2 }] }) === false));
    // Print and CSV.
    await page.evaluate(() => { window.print = () => {}; });
    await page.evaluate(() => document.getElementById('printReportBtn').click());
    ok(`${at}: the printed report says it is an example`, /Example household, not your plan/.test(await page.evaluate(() => document.getElementById('printReport').textContent)));
    const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('exportCsvBtn').click())]);
    ok(`${at}: so does the CSV`, fs.readFileSync(await file.path(), 'utf8').startsWith('"Example household, not your plan"'));
    if (P.name === 'US') {
      // The landing page's figures (index.html says 49 of 59 and $1,150,225).
      const f = await page.evaluate(() => {
        window.__test_flushVerdictHist();
        const cycles = window.__test_runHistoricalCycles().cycles;
        return { held: cycles.filter((c) => !c.depletedAge).length, of: cycles.length, hist: document.getElementById('planVerdictHist').textContent };
      });
      ok(`${at}: 49 of 59 past starting years, as on the landing page`, f.held === 49 && f.of === 59 && /83% of 59/.test(f.hist), f);
    }
    await page.context().close();
  }))).catch((e) => ok('the script ran to its end', false, e.stack));
  await browser.close();
  done();
})();
