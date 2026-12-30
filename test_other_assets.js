// UI check (CI: `npm run test:ui`) of the US Other assets list (PR 8): the row header (Kept / Sold at N) and its empty sell box, the
// projection rows and the table column (shown with an asset, hidden again after the last is removed), the type switch moving growth
// and depreciation, a typed growth clamped to 20, "I own it now", the link to a loan row (the loan's start box, started note and
// balance box follow the asset, the asset's note, the principal-0 warning, the buy year's loan cash), a loan renamed (the option
// follows, the link survives a reload), retyped to a card (the link goes), a removed loan (the link follows; Undo restores both
// lists), the CSV (74 columns with an asset, 67 without), the print report, the chart subtitle and the net-worth caption, the
// Sankey of the sale year, the buy and sell month selects (carry by month, the report line, Undo, the row header, hidden for an owned row),
// a 390x844 layout with two rows open and both month selects shown; Canada has the same list: an owned cottage reaches the rows, the table column and the caption.
//   npm run build && node test_other_assets.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

let failures = 0;
const check = (ok, msg) => {
  if (ok) console.log('  ok   ' + msg);
  else {
    failures++;
    console.log('  FAIL ' + msg);
  }
};
const dist = (f) => 'file://' + path.resolve(__dirname, 'dist', f);

// Types into a box as a person does (input, then change), then renders.
const set = (page, id, v) =>
  page.evaluate(
    ({ id, v }) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
      window.__test_flushRender();
    },
    { id, v: String(v) },
  );
// A row's box is visible: its wrapper is not hidden (an action on a hidden box would wait 30 s).
const shown = (page, id) => page.evaluate((id) => !document.getElementById(id).closest('[data-dyn-wrap]').hidden, id);
const noteOf = (page, sel) =>
  page.evaluate((sel) => {
    const n = document.querySelector(sel);
    return n && !n.hidden ? { text: n.textContent, warn: n.classList.contains('warn') } : null;
  }, sel);
const title = (page, i) => page.textContent(`#otherAssetsFields [data-dyn-title="${i}"]`).then((t) => t.trim());
const st = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__test_getState())));
const rows = (page) => page.evaluate(() => (window.__test_flushRender(), window.fireProjectionRows));
const colShown = (page) => page.evaluate(() => !document.querySelector('th[data-col="otherAssets"]').hidden);
const addAsset = async (page) => {
  await page.click('[data-dyn-add="otherAssets"]');
  await page.evaluate(() => window.__test_flushRender());
};
const addLoan = async (page) => {
  await page.click('[data-dyn-add="loans"]');
  await page.evaluate(() => window.__test_flushRender());
};
const optionTexts = (page, id) => page.$$eval(`#${id} option`, (os) => os.map((o) => o.value + '=' + o.textContent));

function parseCsv(text) {
  const lines = text.split('\n');
  const header = [...lines[0].matchAll(/"((?:[^"]|"")*)"/g)].map((m) => m[1].replaceAll('""', '"'));
  return { header, rows: lines.slice(1).map((l) => l.split(',')), col: (label) => header.indexOf(label) };
}
async function exportCsv(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportCsvBtn')]);
  return parseCsv(fs.readFileSync(await download.path(), 'utf8'));
}
async function report(page) {
  await page.evaluate(() => (window.print = () => {}));
  await page.click('#printReportBtn');
  return page.evaluate(() => {
    const root = document.getElementById('printReport');
    return {
      kv: [...root.querySelectorAll('.pr-kv tr')].map((tr) => tr.textContent),
      heads: [...root.querySelectorAll('table.pr-proj thead th')].map((th) => th.textContent),
    };
  });
}

async function us(browser) {
  console.log('Planner_US.html');
  const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(dist('Planner_US.html'));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function' && window.fireProjectionRows?.length > 0);
  const base = await st(page);
  const ageA = base.ageA;
  const reset = async (patch = {}) => {
    await page.evaluate((s) => {
      window.__test_replaceState(s);
      document.getElementById('realBtn').click();
      window.__test_flushRender();
    }, { ...base, ...patch });
    await page.evaluate(() => document.querySelectorAll('#otherAssetsGroup, #otherLoansGroup').forEach((d) => (d.open = true)));
  };

  // ---- Group, no assets: nothing shows.
  check((await page.locator('#otherAssetsGroup').count()) === 1, 'the Other assets group exists');
  check(!(await colShown(page)), 'no asset: the table column is hidden');
  check((await page.textContent('#retireNWSub')).trim() === 'Includes home equity', 'no asset: the net-worth caption is the old one');
  check(!/other assets/i.test(await page.textContent('#chartSub')), 'no asset: the chart subtitle does not mention other assets');
  let csv = await exportCsv(page);
  check(csv.header.length === 67, 'no asset: the CSV keeps 67 columns: ' + csv.header.length);
  check(!csv.header.includes('Other assets'), 'no asset: no Other assets CSV column');
  let rep = await report(page);
  check(!rep.heads.includes('Other assets') && !rep.kv.some((t) => t.startsWith('Other asset')), 'no asset: the report has no asset column or line');
  await page.evaluate(() => document.getElementById('otherAssetsGroup').setAttribute('open', ''));

  // ---- 1. One asset: header, sale, table column, rows.
  await addAsset(page);
  check((await title(page, 0)) === 'Asset 1 · Kept', 'a fresh row reads Kept: ' + (await title(page, 0)));
  check((await page.inputValue('#asset0Sell')) === '', 'the sell box is empty (Keep placeholder)');
  check((await page.getAttribute('#asset0Sell', 'placeholder')) === 'Keep', 'the sell box says Keep');
  await set(page, 'asset0Name', 'Lake house');
  await set(page, 'asset0Price', '300000');
  await set(page, 'asset0Carry', '4000');
  const buyAge = ageA + 2,
    sellAge = ageA + 10;
  await set(page, 'asset0BuyAge', buyAge);
  check((await title(page, 0)) === 'Asset 1 · Lake house · Kept', 'named, still kept: ' + (await title(page, 0)));
  await set(page, 'asset0Sell', sellAge);
  check((await title(page, 0)) === `Asset 1 · Lake house · Sold at ${sellAge}`, 'a sale age reads Sold at N: ' + (await title(page, 0)));
  let r = await rows(page);
  check(r.every((x) => x.otherAssets !== undefined), 'every row has otherAssets');
  check(r[0].otherAssets === 0 && r[2].otherAssets > 0, 'held from the buy year');
  check(r[10].assetSale > 0 && r.filter((x) => x.assetSale > 0).length === 1, 'the sale year (year 10) has assetSale > 0, only that year');
  check(r[2].assetBuy > 0 && r[3].assetCarry > 0, 'the buy year has assetBuy; the carrying cost follows');
  check(await colShown(page), 'the table column shows with an asset');
  check((await page.textContent('#chartSub')).includes('other assets'), 'the chart subtitle names other assets');
  check((await page.textContent('#retireNWSub')).trim() === 'Includes home equity and other assets', 'the net-worth caption names other assets');
  check((await shown(page, 'asset0Owner')) === true, 'a couple sees the Owner box');

  // Clearing the sell box: empty and Kept again.
  await set(page, 'asset0Sell', '');
  check((await page.inputValue('#asset0Sell')) === '' && (await title(page, 0)).endsWith('Kept'), 'a cleared sell box shows empty and Kept: ' + (await title(page, 0)));
  check((await st(page)).otherAssets[0].sell === 'keep', 'a cleared sell box stores keep');
  await set(page, 'asset0Sell', sellAge);

  // ---- CSV and report with the asset.
  csv = await exportCsv(page);
  check(csv.header.length === 74, 'with an asset: the CSV has 74 columns: ' + csv.header.length);
  const seven = ['Other assets', 'Asset buying and selling costs', 'Asset purchases (with buying costs, in one-time expenses)', 'Asset carrying costs (in other recurring expenses)', 'Asset sales (gross; the untaxed part, less selling costs and a loan paid off, in one-time income, the gain in wages)', 'Asset sale gains (in wages)', 'Loan paid off from a sale'];
  check(seven.every((h) => csv.col(h) >= 0), 'the seven asset columns are named: ' + csv.header.filter((h) => /asset|Loan paid/i.test(h)).join(' | '));
  check(csv.rows.every((x) => x.length === 74), 'every CSV row has 74 cells');
  check(Number(csv.rows[10][csv.col('Asset sales (gross; the untaxed part, less selling costs and a loan paid off, in one-time income, the gain in wages)')]) > 0, 'the sale year has a CSV asset sale');
  rep = await report(page);
  check(rep.heads.includes('Other assets'), 'the report table has the Other assets column');
  const line = rep.kv.find((t) => t.startsWith('Other asset: Lake house'));
  check(!!line && line.includes(`bought at ${buyAge}`) && line.includes(`Sold at ${sellAge}`) && line.includes("(today's dollars)"), 'the report names the asset: ' + line);

  // The report says "bought this year" for a buy age at or below today's age.
  await set(page, 'asset0BuyAge', ageA);
  rep = await report(page);
  check((rep.kv.find((t) => t.startsWith('Other asset: Lake house')) || '').includes('bought this year'), 'a past or present buy age reads bought this year in the report');
  await set(page, 'asset0BuyAge', buyAge);

  // ---- Sankey of the sale year draws with its asset labels.
  await page.evaluate(() => {
    const d = document.getElementById('sankeyCard');
    d.open = true;
    d.dispatchEvent(new Event('toggle'));
  });
  await page.locator('#sankeySvg rect[data-col]').first().waitFor({ state: 'attached', timeout: 5000 });
  await page.evaluate((i) => {
    const el = document.getElementById('sankeyAge');
    el.value = String(i);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, 10);
  await page.waitForFunction(() => [...document.querySelectorAll('#sankeySvg text')].some((t) => t.textContent.includes('Lake house')), null, { timeout: 5000 }).catch(() => {});
  const sk = await page.evaluate(() => {
    const svg = document.getElementById('sankeySvg');
    return { texts: [...svg.querySelectorAll('text')].map((t) => t.textContent), bars: svg.querySelectorAll('rect[data-col]').length, total: svg.getAttribute('data-total') };
  });
  check(sk.bars > 0 && Number(sk.total) > 0, 'the sale year Sankey draws bars');
  check(sk.texts.some((t) => t.includes('Lake house: sale')), 'the sale band is labeled with the asset: ' + sk.texts.join(' | '));

  // ---- Remove: the column hides again.
  await page.click('#otherAssetsFields [data-dyn-remove="0"]');
  await page.evaluate(() => window.__test_flushRender());
  check((await page.$$('#otherAssetsFields .dyn-row')).length === 0, 'the row is removed');
  check(!(await colShown(page)), 'removing the last asset hides the table column again');
  check((await page.textContent('#retireNWSub')).trim() === 'Includes home equity', 'the caption is the old one again');
  check(!(await page.textContent('#chartSub')).includes('other assets'), 'the subtitle is the old one again');
  check((await exportCsv(page)).header.length === 67, 'the CSV is back to 67 columns');
  check((await rows(page)).every((x) => x.otherAssets === undefined), 'the rows have no otherAssets key again');

  // ---- 2. Type switch and clamp.
  await reset();
  await addAsset(page);
  let a = (await st(page)).otherAssets[0];
  check(a.growth === 0.5 && a.depreciation === 0, 'a property starts at growth 0.5, depreciation 0');
  await page.selectOption('#asset0Type', 'vehicle');
  await page.evaluate(() => window.__test_flushRender());
  a = (await st(page)).otherAssets[0];
  check(a.type === 'vehicle' && a.growth === 0 && a.depreciation === 15, 'a vehicle moves them to 0 / 15: ' + a.growth + ' / ' + a.depreciation);
  check((await page.inputValue('#asset0Growth')) === '0' && (await page.inputValue('#asset0Depreciation')) === '15', 'the boxes follow');
  check(!(await shown(page, 'asset0Owner')), 'the Owner box hides for a vehicle');
  await page.selectOption('#asset0Type', 'property');
  a = (await st(page)).otherAssets[0];
  check(a.growth === 0.5 && a.depreciation === 0, 'back to a property: 0.5 / 0');
  await set(page, 'asset0Growth', '3');
  await page.selectOption('#asset0Type', 'vehicle');
  a = (await st(page)).otherAssets[0];
  check(a.growth === 3 && a.depreciation === 15, 'a typed growth stays through a type switch: ' + a.growth);
  await page.selectOption('#asset0Type', 'property');
  await set(page, 'asset0Growth', '30');
  check((await st(page)).otherAssets[0].growth === 20, 'a typed growth of 30 is stored as 20: ' + (await st(page)).otherAssets[0].growth);

  // ---- 3. I own it now.
  check(await shown(page, 'asset0BuyAge'), 'the buy age shows for a bought asset');
  check(!(await shown(page, 'asset0Paid')), 'What you paid is hidden for a bought asset');
  const priceLabel = () => page.textContent('label[for="asset0Price"]');
  check((await priceLabel()).includes('Price'), 'the price label reads Price: ' + (await priceLabel()).trim());
  await page.check('#asset0Owned');
  await page.evaluate(() => window.__test_flushRender());
  check(!(await shown(page, 'asset0BuyAge')), 'I own it now hides the buy age');
  check(await shown(page, 'asset0Paid'), 'I own it now shows What you paid (property)');
  check((await page.textContent('label[for="asset0Paid"]')).includes('What you paid'), 'the What you paid label');
  check((await priceLabel()).includes('Value today'), 'the price label reads Value today: ' + (await priceLabel()).trim());
  await page.selectOption('#asset0Type', 'vehicle');
  check(!(await shown(page, 'asset0Paid')), 'a vehicle has no What you paid');
  await page.uncheck('#asset0Owned');

  // ---- 4. Loan link.
  await reset();
  await addAsset(page);
  await set(page, 'asset0Name', 'Boat');
  await set(page, 'asset0Price', '50000');
  await set(page, 'asset0BuyAge', ageA + 3);
  // The button adds a linked loan and shows it; undone, the rest starts from no loan.
  const loanBtn = '#otherAssetsFields [data-dyn-action]';
  await page.click(loanBtn);
  await page.evaluate(() => window.__test_flushRender());
  check((await st(page)).otherAssets[0].loan === 0 && (await st(page)).loans[0]?.principal === 40000, 'the button adds a linked loan of 80% of the price', (await st(page)).loans);
  check((await page.evaluate(() => document.activeElement.id)) === 'loan0Principal', 'and shows it');
  check((await page.textContent(loanBtn)) === 'Go to its loan', 'the button then goes to it');
  await page.click('#undoBtn');
  await page.evaluate(() => window.__test_flushRender());
  check((await st(page)).loans.length === 0 && (await st(page)).otherAssets[0].loan === -1, 'one Undo takes both back');
  await addLoan(page);
  check((await optionTexts(page, 'asset0Loan')).join() === '-1=Cash from savings,0=Loan: Loan 1', 'the loan row is an option: ' + (await optionTexts(page, 'asset0Loan')).join());
  await set(page, 'loan0Principal', '30000');
  await set(page, 'loan0Rate', '6');
  await set(page, 'loan0Term', '5');
  check(await shown(page, 'loan0StartAge'), 'an unlinked loan shows its start box');
  // A started loan with no balance shows its note; linking it to the asset hides the note (the asset starts the loan).
  await set(page, 'loan0StartAge', ageA - 1);
  const startNoteHidden = () => page.evaluate(() => document.querySelector('#loanFields [data-dyn-k="startNote"]').closest('[data-dyn-wrap]').hidden);
  check(!(await startNoteHidden()), 'an unlinked started loan with no balance shows its started note');
  const before = await rows(page);
  await page.selectOption('#asset0Loan', '0');
  await page.evaluate(() => window.__test_flushRender());
  check((await st(page)).otherAssets[0].loan === 0, 'the link is stored as the number 0');
  check(!(await shown(page, 'loan0StartAge')), "a linked loan's start box hides");
  check(await startNoteHidden(), "the loan's started note hides once the asset names it");
  const an = await noteOf(page, '#otherAssetsFields [data-dyn-k="assetNote"]');
  check(!!an && an.text.startsWith('The loan starts when it is bought (at age ' + (ageA + 3) + ')') && !an.warn, "the asset's note describes the loan: " + (an && an.text));
  const ln = await noteOf(page, '#loanFields [data-dyn-k="assetLoanNote"]');
  check(!!ln && ln.text.startsWith('Pays for Boat: it starts when the asset is bought') && !ln.warn, "the loan's note names the asset: " + (ln && ln.text));
  check(!(await shown(page, 'loan0Balance')), "a bought asset's loan hides its balance box");
  const after = await rows(page);
  check(after[3].loanCash > 0 && before[3].loanCash === 0, 'the buy year gets loan cash: ' + after[3].loanCash);

  // The principal at 0 with a future buy: the loan borrows nothing but never reads its balance, so the box stays hidden and the
  // warning shows. Bought this year (buy age at or below today's age) it reads the balance: the box shows beside the warning.
  await set(page, 'loan0Principal', '0');
  check(!(await shown(page, 'loan0Balance')), 'principal 0, future buy: the balance box stays hidden');
  const w = await noteOf(page, '#loanFields [data-dyn-k="assetLoanNote"]');
  check(!!w && w.warn && w.text.startsWith('Enter the amount to borrow and the term'), 'principal 0 warns on the loan: ' + (w && w.text));
  check((await rows(page))[3].loanCash === 0, 'principal 0 borrows nothing');
  await set(page, 'asset0BuyAge', ageA);
  check(await shown(page, 'loan0Balance'), 'principal 0, bought this year: the balance box shows');
  const w2 = await noteOf(page, '#loanFields [data-dyn-k="assetLoanNote"]');
  check(!!w2 && w2.warn, 'bought this year with principal 0: the warning shows');
  await set(page, 'loan0Principal', '30000');
  check(!(await shown(page, 'loan0Balance')), 'principal and term restored: the balance box hides again');
  await set(page, 'asset0BuyAge', ageA + 3);

  // Rename the loan: the option label follows with the link selected; a reload keeps the select on the loan.
  await set(page, 'loan0Name', 'Boat loan');
  check((await optionTexts(page, 'asset0Loan')).includes('0=Loan: Boat loan'), 'the option label follows the rename: ' + (await optionTexts(page, 'asset0Loan')).join());
  check((await page.inputValue('#asset0Loan')) === '0', 'the link is still selected after a rename');
  const saved = await st(page);
  // A real redraw: blur (renderDynList skips a list with focus inside), load the state, resync the controls.
  await page.evaluate(() => (document.getElementById('asset0Loan').dataset.stale = '1'));
  await page.evaluate((s) => {
    document.activeElement?.blur();
    window.__test_replaceState(s);
    window.__test_syncControls();
    window.__test_flushRender();
  }, saved);
  check(await page.evaluate(() => document.getElementById('asset0Loan').dataset.stale === undefined), 'the reload redrew the asset list: the select is a new element');
  check(await page.evaluate(() => document.querySelector('#asset0Loan option[value="0"]')?.defaultSelected === true), 'the redrawn select has the loan option selected in its markup (R1)');
  check((await page.inputValue('#asset0Loan')) === '0', 'after a reload of the saved state the select still shows the loan (R1)');
  await page.evaluate(() => document.querySelectorAll('#otherAssetsGroup, #otherLoansGroup').forEach((d) => (d.open = true)));

  // Retype the loan to a card: the asset's link reads cash.
  await page.selectOption('#loan0Type', 'revolving');
  await page.evaluate(() => window.__test_flushRender());
  check((await st(page)).otherAssets[0].loan === -1, 'a card unlinks the asset in the state');
  check((await page.inputValue('#asset0Loan')) === '-1', 'the asset reads Cash from savings');
  check((await optionTexts(page, 'asset0Loan')).join() === '-1=Cash from savings', 'a card is not an option');
  await page.selectOption('#loan0Type', 'amortized');

  // Two loans, link the second, remove the first: the link follows; Undo restores both lists and the link.
  await addLoan(page);
  await set(page, 'loan1Name', 'Second');
  await set(page, 'loan1Principal', '20000');
  await set(page, 'loan1Term', '4');
  await page.selectOption('#asset0Loan', '1');
  await page.evaluate(() => window.__test_flushRender());
  check((await st(page)).otherAssets[0].loan === 1, 'the second loan is linked');
  await page.click('#loanFields [data-dyn-remove="0"]');
  await page.evaluate(() => window.__test_flushRender());
  let s2 = await st(page);
  check(s2.loans.length === 1 && s2.otherAssets[0].loan === 0, 'removing the first loan moves the link to row 0: loan=' + s2.otherAssets[0].loan);
  check((await page.inputValue('#asset0Loan')) === '0' && (await optionTexts(page, 'asset0Loan')).includes('0=Loan: Second'), 'the asset select follows: ' + (await optionTexts(page, 'asset0Loan')).join());
  await page.locator('#undoToastBtn').click();
  await page.evaluate(() => {
    window.__test_flushRender();
    document.querySelectorAll('#otherAssetsGroup, #otherLoansGroup').forEach((d) => (d.open = true));
  });
  s2 = await st(page);
  check(s2.loans.length === 2 && s2.otherAssets.length === 1 && s2.otherAssets[0].loan === 1, 'Undo restores both lists and the link: loans ' + s2.loans.length + ', link ' + s2.otherAssets[0].loan);
  check((await page.$$('#loanFields .dyn-row')).length === 2 && (await page.inputValue('#asset0Loan')) === '1', 'Undo redraws both lists');

  // ---- 5. Buy and sell months (V252).
  await reset();
  await addAsset(page);
  await set(page, 'asset0Price', '100000');
  await set(page, 'asset0Carry', '12000');
  await set(page, 'asset0BuyAge', ageA + 1);
  check(await shown(page, 'asset0BuyMonth'), 'a bought row shows the Buy month select');
  check(!(await shown(page, 'asset0SellMonth')), 'the Sell month select is hidden while the asset is kept');
  // The carry rises with inflation: compare the buy year with the whole-year carry of the next year, in price-level units.
  const carry0 = (await rows(page))[1].assetCarry;
  check(carry0 > 12000 && carry0 < 12500, 'no buy month: the buy year carries a whole year (12000 at its price level): ' + carry0);
  await page.selectOption('#asset0BuyMonth', '4');
  await page.evaluate(() => window.__test_flushRender());
  check(Math.abs((await rows(page))[1].assetCarry - carry0 * 0.75) < 1e-6, 'a buy month of April carries 9/12 of the buy year: ' + (await rows(page))[1].assetCarry + ' of ' + carry0);
  rep = await report(page);
  check(rep.kv.some((t) => t.includes(`bought in April at ${ageA + 1}`)), 'the report names the buy month: ' + rep.kv.filter((t) => t.startsWith('Other asset')).join(' | '));
  await page.click('#undoBtn');
  await page.evaluate(() => window.__test_flushRender());
  check((await page.inputValue('#asset0BuyMonth')) === '' && (await rows(page))[1].assetCarry === carry0, 'Undo puts the select back on January and the carry back to the whole year');
  await page.selectOption('#asset0BuyMonth', '4');
  await page.evaluate(() => window.__test_flushRender());
  await set(page, 'asset0Sell', ageA + 5);
  check(await shown(page, 'asset0SellMonth'), 'a sale age shows the Sell month select');
  await page.selectOption('#asset0SellMonth', '7');
  await page.evaluate(() => window.__test_flushRender());
  check((await title(page, 0)) === `Asset 1 · Sold at ${ageA + 5} (July)`, 'the row header names the sell month: ' + (await title(page, 0)));
  const r5 = await rows(page);
  check(r5[5].assetCarry / r5[4].assetCarry > 0.45 && r5[5].assetCarry / r5[4].assetCarry < 0.56, 'a sell month of July carries about half a year in the sale year: ' + r5[5].assetCarry + ' vs ' + r5[4].assetCarry);
  // Both selects shown at 390 px: no sideways scroll.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.__test_flushRender());
  check((await shown(page, 'asset0BuyMonth')) && (await shown(page, 'asset0SellMonth')), 'both month selects are shown at 390 px');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scroll at 390 px with both month selects');
  await page.setViewportSize({ width: 1280, height: 900 });
  // "I own it now" hides the buy month and the run equals the same row typed with no buy month.
  await page.check('#asset0Owned');
  await page.evaluate(() => window.__test_flushRender());
  check(!(await shown(page, 'asset0BuyMonth')), 'I own it now hides the Buy month select');
  const ownedRows = JSON.stringify(await rows(page));
  // A real re-run: load the same plan without the stored buy month (replaceState re-normalizes), then render.
  check((await st(page)).otherAssets[0].buyMonth === 4, 'the owned row still stores its buy month before the reload');
  await page.evaluate((cur) => {
    delete cur.otherAssets[0].buyMonth;
    window.__test_replaceState(cur);
    document.getElementById('realBtn').click();
    window.__test_flushRender();
  }, await st(page));
  check((await st(page)).otherAssets[0].buyMonth === undefined, 'the reloaded row has no buy month');
  check(JSON.stringify(await rows(page)) === ownedRows, 'an owned row runs the same with or without a stored buy month');
  await page.uncheck('#asset0Owned');

  // ---- Mobile: two rows open, no sideways scroll.
  await addAsset(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.__test_flushRender());
  check((await page.$$('#otherAssetsFields .dyn-row')).length === 2, 'two asset rows are open');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scroll at 390 px');
  check(errors.length === 0, 'no page errors: ' + errors.join(' | '));
  await page.close();
}

async function canada(browser) {
  console.log('Planner_Canada.html');
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(dist('Planner_Canada.html'));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function' && window.fireProjectionRows?.length > 0);
  check(await page.evaluate(() => document.querySelector('th[data-col="otherAssets"]').hidden), 'the table column is hidden without an asset');
  check((await page.textContent('#retireNWSub')).trim() === 'Includes home equity', 'the caption without an asset');
  await page.evaluate(() => { document.getElementById('otherAssetsGroup').open = true; });
  await page.click('[data-dyn-add="otherAssets"]');
  await page.check('#asset0Owned');
  for (const [id, v] of [['asset0Price', '400000'], ['asset0Paid', '250000']]) {
    await page.fill('#' + id, v);
    await page.dispatchEvent('#' + id, 'change');
  }
  await page.evaluate(() => window.__test_flushRender());
  check(await page.evaluate(() => window.fireProjectionRows[0].otherAssets === 400000), 'the cottage is in the rows at its price');
  check(!(await page.evaluate(() => document.querySelector('th[data-col="otherAssets"]').hidden)), 'the table column shows');
  check((await page.textContent('#retireNWSub')).trim() === 'Includes home equity and other assets', 'the caption names other assets');
  await page.setViewportSize({ width: 390, height: 844 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scroll at 390 px');
  check(errors.length === 0, 'no page errors: ' + errors.join(' | '));
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await us(browser);
    await canada(browser);
  } catch (e) {
    failures++;
    console.log('  FAIL ' + (e.stack || e));
  } finally {
    await browser.close();
  }
  console.log(failures ? `\n${failures} FAILED` : '\nall passed');
  process.exit(failures ? 1 : 0);
})();
