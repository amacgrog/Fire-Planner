// Withdrawal timing UI check (US, CI: `npm run test:ui`): each of the three buttons sets withdrawalTiming and changes the rows
// (a retiree drawing from stocks in a positive-return plan ends lower through the year, lower still at the start of the year;
// End of year has no timing field), Through the year (the default) gives back the default rows exactly, the choice survives a
// reload, and every button of the choice groups this check lists sits inside its sidebar group and the viewport at 1280x900 and
// 390x844 with no horizontal overflow.
// Run: node test_withdrawal_timing.js (after npm run build)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const KEY = 'fireCouplePlanner.massachusettsOffline.v1';
const PLAN = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 85, incomeA: 0, stateTax: 'tx', tradIraA: 0, trad401kA: 0,
  rothIraA: 0, roth401kA: 0, taxable: 1500000, basisRatio: 100, cash: 0, cashReserve: 0, spending: 60000, bondYears: 0,
};
// The choice groups whose buttons must fit: [first button id, label]. The bond-reserve start overflowed before it took the same
// full-width layout.
const CHOICES = [['wtMidBtn', 'withdrawal timing'], ['bondBuildBtn', 'bond reserve start']];

async function open(browser, viewport, saved) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  // The init script runs again on every reload: it seeds only a context with no saved plan yet, so a reload keeps what the page
  // saved. (It used to skip on a sessionStorage flag; on CI that flag was sometimes not seen after the reload, the seed, which has
  // no withdrawalTiming, overwrote the saved 'start' and the page came back on the default: runs 47523922060, 47543048186,
  // 47568295466.) Each open() makes a new context, so its storage starts empty.
  if (saved) await page.addInitScript(([k, v]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, [KEY, JSON.stringify({ state: saved, mode: 'real' })]);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', 'Planner_US.html'));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function');
  // The timing choice sits in the Market assumptions group, closed by default.
  await page.evaluate(() => { document.getElementById('wtMidBtn').closest('details').open = true; });
  return { page, errors, context };
}
const rows = (page) => page.evaluate(() => (window.__test_flushRender(), window.fireProjectionRows.map((r) => ({ ...r }))));
const last = (r) => r[r.length - 1].investable;

// Every button of the choice that holds `id`: inside its group (the enclosing <details>) and the viewport, right edges included.
async function checkFits(page, id, label, width) {
  const res = await page.evaluate((bid) => {
    // A phone opens on the results view: the inputs panel is shown the way its tab shows it.
    document.getElementById('workspace').setAttribute('data-mobile-view', 'inputs');
    const btn = document.getElementById(bid);
    const group = btn.closest('details');
    group.open = true;
    btn.scrollIntoView({ block: 'center' });
    const g = group.getBoundingClientRect();
    return [...btn.parentElement.querySelectorAll('button')].map((b) => {
      const r = b.getBoundingClientRect();
      return { id: b.id, left: r.left, right: r.right, gLeft: g.left, gRight: g.right, vw: document.documentElement.clientWidth };
    });
  }, id);
  for (const b of res) {
    assert(b.right - b.left > 0, `${label} at ${width}: ${b.id} is not shown`);
    assert(b.right <= b.gRight + 0.5 && b.left >= b.gLeft - 0.5, `${label} at ${width}: ${b.id} spans ${b.left}-${b.right}, group ${b.gLeft}-${b.gRight}`);
    assert(b.right <= b.vw + 0.5, `${label} at ${width}: ${b.id} ends at ${b.right}, past the ${b.vw} px viewport`);
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    {
      const { page, errors, context } = await open(browser, { width: 1280, height: 900 }, PLAN);
      // Through the year is the default (since 2026-11-28).
      assert.strictEqual(await page.getAttribute('#wtMidBtn', 'aria-checked'), 'true', 'Through the year is the default');
      assert.strictEqual(await page.getAttribute('#wtEndBtn', 'aria-checked'), 'false', 'End of year is not checked by default');
      const mid = await rows(page);
      assert(mid[0].timingGrowth < 0, `through the year: year 0 loses growth on the draw (${mid[0].timingGrowth})`);
      await page.click('#wtEndBtn');
      const end = await rows(page);
      assert.strictEqual(await page.getAttribute('#wtEndBtn', 'aria-checked'), 'true', 'End of year checked');
      assert.strictEqual('timingGrowth' in end[0], false, 'an End of year row has no timingGrowth');
      assert(last(mid) < last(end), `through the year ends lower (${last(mid)} vs ${last(end)})`);
      await page.click('#wtStartBtn');
      const start = await rows(page);
      assert(last(start) < last(mid), `start of year ends lower still (${last(start)} vs ${last(mid)})`);
      console.log(`last investable: end ${Math.round(last(end))}, mid ${Math.round(last(mid))}, start ${Math.round(last(start))}`);
      // The choice is saved: a reload keeps it. The autosave is debounced (250 ms); wait for the write so a slow runner's reload
      // cannot beat it (CI failed here on 2026-11-29 and 2026-11-30).
      await page.waitForFunction((k) => { try { return JSON.parse(localStorage.getItem(k)).state.withdrawalTiming === 'start'; } catch { return false; } }, KEY);
      await page.reload();
      await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function');
      await page.evaluate(() => { document.getElementById('wtMidBtn').closest('details').open = true; });
      const afterReload = await page.evaluate((k) => ({
        stored: (() => { try { return JSON.parse(localStorage.getItem(k)).state.withdrawalTiming; } catch (e) { return 'unreadable: ' + e.message; } })(),
        keys: (() => { try { return Object.keys(JSON.parse(localStorage.getItem(k)).state).length; } catch { return null; } })(),
        checked: ['wtMidBtn', 'wtStartBtn', 'wtEndBtn'].map((id) => document.getElementById(id).getAttribute('aria-checked')),
        saveStatus: document.getElementById('saveStatus')?.textContent,
      }), KEY);
      assert.strictEqual(await page.getAttribute('#wtStartBtn', 'aria-checked'), 'true', `start of year survives a reload (after the reload: ${JSON.stringify(afterReload)})`);
      assert.deepStrictEqual(await rows(page), start, 'the reloaded rows are the start-of-year rows');
      await page.click('#wtMidBtn');
      assert.deepStrictEqual(await rows(page), mid, 'Through the year gives back the default rows');
      for (const [id, label] of CHOICES) await checkFits(page, id, label, 1280);
      assert.deepStrictEqual(errors, [], 'page errors');
      await context.close();
    }
    {
      const { page, errors, context } = await open(browser, { width: 390, height: 844 }, PLAN);
      for (const [id, label] of CHOICES) await checkFits(page, id, label, 390);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      assert.strictEqual(overflow, false, 'no horizontal overflow at 390x844');
      assert.deepStrictEqual(errors, [], 'page errors (390)');
      await context.close();
    }
    console.log('withdrawal timing UI: OK');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
