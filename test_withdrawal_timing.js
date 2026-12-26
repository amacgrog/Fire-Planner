// Withdrawal timing UI check (both planners; Canada's block is `canada`, whose saved plan without the key reads End of year; CI: `npm run test:ui`): each of the three buttons sets withdrawalTiming and changes the rows
// (a retiree drawing from stocks in a positive-return plan ends lower through the year, lower still at the start of the year;
// End of year has no timing field), Through the year (the default) gives back the default rows exactly, the saved choice opens
// again in a fresh page, and every button of the choice groups this check lists sits inside its sidebar group and the viewport
// at 1280x900 and 390x844 with no horizontal overflow.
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

const CA_KEY = 'fireCouplePlanner.canadaOffline.v1';
const CA_PLAN = { singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 85, incomeA: 0, rrspA: 0, tfsaA: 0, fhsa: 0, taxable: 1500000, basisRatio: 100, cash: 0, cashReserve: 0, spending: 60000, bondYears: 0 };

async function open(browser, viewport, saved, key = KEY, file = 'Planner_US.html') {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  // Seeds the saved plan before the page loads: `saved` is a state object, or the exact JSON string a page saved. Each open()
  // makes a new context, so its storage starts empty and the seed is the only plan there.
  if (saved) {
    const json = typeof saved === 'string' ? saved : JSON.stringify({ state: saved, mode: 'real' });
    await page.addInitScript(([k, v]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, [key, json]);
  }
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', file));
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

async function canada(browser) {
  const wide = { width: 1280, height: 900 }, checked = (page) => page.evaluate(() => ['wtMidBtn', 'wtStartBtn', 'wtEndBtn'].map((id) => document.getElementById(id).getAttribute('aria-checked')));
  const { page, errors, context } = await open(browser, wide, CA_PLAN, CA_KEY, 'Planner_Canada.html');
  assert.deepStrictEqual(await checked(page), ['false', 'false', 'true'], 'Canada: a saved plan without the key keeps End of year');
  const fresh = await browser.newContext({ viewport: wide }), first = await fresh.newPage();
  await first.goto('file://' + path.join(__dirname, 'dist', 'Planner_Canada.html'));
  await first.waitForFunction(() => window.fireProjectionRows && window.fireProjectionRows.length > 0);
  assert.deepStrictEqual(await checked(first), ['true', 'false', 'false'], 'Canada: a new plan starts on Through the year');
  await fresh.close();
  const end = await rows(page);
  assert.strictEqual('timingGrowth' in end[0], false, 'Canada: an End of year row has no timingGrowth');
  await page.click('#wtStartBtn');
  const start = await rows(page);
  await page.click('#wtMidBtn');
  const mid = await rows(page);
  assert(mid[0].timingGrowth < 0 && last(start) < last(mid) && last(mid) < last(end), `Canada: ${last(start)} < ${last(mid)} < ${last(end)}`);
  await page.waitForFunction((k) => { try { return JSON.parse(localStorage.getItem(k)).state.withdrawalTiming === 'mid'; } catch { return false; } }, CA_KEY);
  const reopened = await open(browser, wide, await page.evaluate((k) => localStorage.getItem(k), CA_KEY), CA_KEY, 'Planner_Canada.html');
  assert.deepStrictEqual(await checked(reopened.page), ['true', 'false', 'false'], 'Canada: the saved choice opens again');
  await reopened.context.close();
  await page.click('#wtEndBtn');
  assert.deepStrictEqual(await rows(page), end, 'Canada: End of year gives back the default rows');
  for (const [id, label] of CHOICES) await checkFits(page, id, 'Canada ' + label, 1280);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [id, label] of CHOICES) await checkFits(page, id, 'Canada ' + label, 390);
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'Canada: no horizontal overflow at 390x844');
  assert.deepStrictEqual(errors, [], 'Canada: page errors');
  await context.close();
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
      // The choice is saved: wait for the debounced autosave (250 ms) to write it, then load exactly what it wrote into a fresh
      // context. This is not a page.reload(): on CI the page's localStorage writes were sometimes lost across a reload of the
      // file:// page (Chromium commits localStorage in batches), so the reloaded page found no plan, the init script seeded the
      // 16-key PLAN again and the page came back on the default (runs 47523922060, 47543048186, 47568295466, 47699468366,
      // 47740188502; waiting for the write, e54524a8, and seeding only an empty store, 2e575427, did not stop it). Reading the
      // saved JSON out of the page proves the save; opening a page on it proves the load.
      await page.waitForFunction((k) => { try { return JSON.parse(localStorage.getItem(k)).state.withdrawalTiming === 'start'; } catch { return false; } }, KEY);
      const savedJson = await page.evaluate((k) => localStorage.getItem(k), KEY);
      {
        const reopened = await open(browser, { width: 1280, height: 900 }, savedJson);
        const checked = await reopened.page.evaluate(() => ['wtMidBtn', 'wtStartBtn', 'wtEndBtn'].map((id) => document.getElementById(id).getAttribute('aria-checked')));
        assert.deepStrictEqual(checked, ['false', 'true', 'false'], 'start of year survives a reload (the saved plan opens on Start of year)');
        assert.deepStrictEqual(await rows(reopened.page), start, 'the reloaded rows are the start-of-year rows');
        assert.deepStrictEqual(reopened.errors, [], 'page errors (reopened)');
        await reopened.context.close();
      }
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
    await canada(browser);
    console.log('withdrawal timing UI: OK');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
