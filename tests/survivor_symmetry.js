// Survivor-period symmetry. With two identical partners, which one dies first
// must not change anything afterward: same tax, same income, same balances.
// A regression guard for survivor income being dropped from the tax profile when
// Partner A is the one who dies (Canada: B's CPP/OAS/pension/RRIF were never
// taxed and B's OAS clawback skipped; both planners: household extra-income
// streams, which ride on Partner A's slot, vanished from the profile).

// Every input section is displayed (the panel shows one section otherwise): this script acts on, or reads, fields of several.
require('./helpers/example-start');
require('./helpers/show-all-sections');
const { chromium } = require('playwright');
const { plannerPath } = require('./helpers/planner-path');
const assert = require('assert');
const path = require('path');
const { translateFieldList } = require('./legacy_balances');

// `low` (Canada only): a low-income retired couple, so the income-tested benefits (GIS) are in play.
// `high` (Canada only, 7N N1): pensions large enough that each return owes the OAS recovery tax.
// `kids` (Canada only, 7N N3): a child born in 2035, a minor when the survivor is alone, so the eligible-dependant claim is in play.
async function run(browser, planner, isUS, low = false, province = null, high = false, kids = false) {
  const file = plannerPath(planner);
  const rowsFor = async (deceased) => {
    const page = await browser.newPage();
    await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('file://' + file);
    await page.waitForTimeout(250);
    const set = (id, v) =>
      page.evaluate(
        ({ id, v }) => {
          const e = document.getElementById(id);
          if (e.type === 'checkbox') e.checked = v;
          else e.value = v;
          e.dispatchEvent(new Event('input', { bubbles: true }));
          e.dispatchEvent(new Event('change', { bubbles: true }));
        },
        { id, v },
      );
    const fields = [
      ['singlePerson', false],
      ['ageA', 62],
      ['ageB', 62],
      ['retireAgeA', 62],
      ['retireAgeB', 62],
      ['lifeExpectancyA', 90],
      ['lifeExpectancyB', 90],
      ['incomeA', 0],
      ['incomeB', 0],
      ['spending', 60000],
      ['taxable', 400000],
      ['traditional', 600000],
      ['roth', 100000],
      ['cash', 30000],
      ['inflation', 0],
      ['dividendYield', 0],
      ['pensionYearlyA', 30000],
      ['pensionYearlyB', 30000],
      ['pensionStartAgeA', 62],
      ['pensionStartAgeB', 62],
      ['survivorEnabled', true],
      ['survivorDeathAge', 75],
      ['survivorSpendingPct', 70],
      ['ltcEnabled', false],
      ['healthcare', 0],
    ];
    if (isUS)
      fields.push(['ssMonthlyA', 2500], ['ssMonthlyB', 2500], ['ssStartAgeA', 67], ['ssStartAgeB', 67], ['stateTax', 'tx'], ['acaEnabled', false]);
    else
      fields.push(
        ['cppMonthlyA', 1200],
        ['cppMonthlyB', 1200],
        ['cppStartAgeA', 65],
        ['cppStartAgeB', 65],
        ['oasMonthlyA', 800],
        ['oasMonthlyB', 800],
        ['oasStartAgeA', 65],
        ['oasStartAgeB', 65],
      );
    if (low)
      for (const [id, v] of [
        ['ageA', 66], ['ageB', 66], ['retireAgeA', 66], ['retireAgeB', 66], ['pensionYearlyA', 0], ['pensionYearlyB', 0],
        ['taxable', 0], ['traditional', 60000], ['roth', 100000], ['cash', 20000], ['spending', 24000], ['cppMonthlyA', 500], ['cppMonthlyB', 500],
      ]) {
        const i = fields.findIndex((f) => f[0] === id);
        if (i < 0) throw new Error('low-income override for unknown field ' + id);
        fields[i][1] = v;
      }
    if (high)
      for (const [id, v] of [['pensionYearlyA', 100000], ['pensionYearlyB', 100000], ['spending', 140000], ['traditional', 1200000]]) {
        const i = fields.findIndex((f) => f[0] === id);
        if (i < 0) throw new Error('high-income override for unknown field ' + id);
        fields[i][1] = v;
      }
    // 7M: a province with property-tax programs (the household owns and pays 3,000 a year).
    if (province) fields.push(['province', province], ['propertyTax', 3000]);
    // A typed field writes the state on `input` and its render waits for a pause, so the page plans once for a run of them, not
    // twice per field. A checkbox or a select writes the state on `change` only, and any render before that puts its old value
    // back: both events at once, in the list's order.
    await page.evaluate((list) => {
      for (const [id, v] of list) {
        const e = document.getElementById(id);
        if (e.type === 'checkbox') e.checked = v;
        else e.value = v;
        e.dispatchEvent(new Event('input', { bubbles: true }));
        if (e.type === 'checkbox' || e.tagName === 'SELECT') e.dispatchEvent(new Event('change', { bubbles: true }));
      }
      for (const [id] of list) document.getElementById(id).dispatchEvent(new Event('change', { bubbles: true }));
    }, translateFieldList(fields, isUS));
    await page.click('#pensionBothBtn');
    await set('survivorPartner', deceased);
    // Without the death the two runs are the same household, and the comparison below checks nothing.
    const died = await page.evaluate(() => { const { survivorEnabled, survivorPartner, survivorDeathAge } = window.__test_getState(); return { survivorEnabled, survivorPartner, survivorDeathAge }; });
    assert.deepStrictEqual(died, { survivorEnabled: true, survivorPartner: deceased, survivorDeathAge: 75 }, `${planner}: the household's survivor inputs did not take`);
    // A household income stream (it lives in Partner A's slot in the engines).
    if (!low) {
      await page.evaluate(() => document.querySelectorAll('details.group').forEach((d) => (d.open = true)));
      await page.click('[data-dyn-add="incomeSources"]');
      await page.fill('#incSrc0Amount', '15000');
      await page.fill('#incSrc0StartAge', '62');
      await page.fill('#incSrc0EndAge', '90');
    }
    if (kids) {
      await page.evaluate(() => document.querySelectorAll('details.group').forEach((d) => (d.open = true)));
      await page.click('[data-dyn-add="children"]');
      await page.fill('#child0BirthYear', '2035');
    }
    // page.fill fires `input` only, so the light render is still pending (400 ms): draw it before reading the rows.
    const rows = await page.evaluate(() => {
      window.__test_flushRender();
      return window.fireProjectionRows.map((r) => ({ ...r }));
    });
    assert.deepStrictEqual(errors, [], `page errors: ${errors}`);
    await page.close();
    return rows;
  };
  const a = await rowsFor('A'),
    b = await rowsFor('B');
  assert.strictEqual(a.length, b.length);
  const diffs = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i].age < 75) {
      // Before the death year nothing differs by construction.
      if (Math.abs(a[i].tax - b[i].tax) > 0.01) diffs.push(`age ${a[i].age} (pre-death): tax ${a[i].tax} vs ${b[i].tax}`);
      continue;
    }
    for (const key of ['tax', 'income', 'investable', 'benefits', 'benefitGis', 'benefitAllowance', 'benefitProvCredit', 'benefitProvSenior', 'benefitProvChild', 'oasClawback', 'ss']) {
      if (a[i][key] === undefined && b[i][key] === undefined) continue; // US rows carry no benefit fields
      if (Math.abs(a[i][key] - b[i][key]) > 0.01)
        diffs.push(`age ${a[i].age}: ${key} when A dies = ${a[i][key].toFixed(2)}, when B dies = ${b[i][key].toFixed(2)}`);
    }
  }
  assert.deepStrictEqual(diffs.slice(0, 6), [], `${planner}: survivor outcome depends on who dies:\n${diffs.slice(0, 6).join('\n')}`);
  if (low) assert(a.some((r) => r.benefits > 0) && a.some((r) => r.age >= 75 && r.benefitGis > 0), 'the low-income scenario must receive GIS, before and after the survivor transition');
  if (high) assert(a.some((r) => r.age >= 75 && r.oasClawback > 0) && a.some((r) => r.age < 75 && r.oasClawback > 0), 'the high-income scenario must owe the OAS recovery tax before and after the survivor transition');
  if (province && low && !kids) assert(a.some((r) => r.age >= 75 && r.benefitProvCredit + r.benefitProvSenior > 0), province + ': the housing programs must be paid after the survivor transition');
  console.log(`[${isUS ? 'US' : 'Canada'}${low ? ' low-income' : ''}${high ? ' high-income' : ''}${kids ? ' child' : ''}${province ? ' ' + province : ''}] survivor symmetry test passed (${a.length} years, A-dies == B-dies)`);
}

// B5 (the 162(l) settlement): identical self-employed partners on the marketplace (Texas), a held year (2) just before the death
// year (3, age 61), so its settlement is carried into the survivor's first year; more held years after it. A-dies must equal
// B-dies in every row from the death year, the settlement fields included. `picked` (the household was picked at the retire-now
// build, bond reserve Step 4): true sets the test switch and checks the settlement preconditions; false (Task 4a) runs the same
// pair on the production path (the switch off) and checks the symmetry alone.
async function runSelfEmployed(browser, picked = true) {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath('Planner_US.html'));
  await page.waitForTimeout(250);
  if (picked) await page.evaluate(() => window.__test_setRetireNowBuild(true)); // picked at the retire-now build (bond reserve Step 4)
  const stream = (owner) => ({ amount: 30000, startAge: 55, endAge: 70, followGrowth: false, growth: 0, owner, kind: 'self', contribute: false, deferralType: 'traditional', deferralPct: 0, matchPct: 0, afterTaxPct: 0, personalPct: 0, profitSharingPct: 0, healthPremium: 0 });
  const base = {
    taxable: 300000, cash: 0, tradIraA: 0, tradIraB: 0, trad401kA: 0, trad401kB: 0, rothIraA: 0, rothIraB: 0, roth401kA: 0, roth401kB: 0, hysaRate: 0,
    singlePerson: false, filingStatus: 'mfj', ageA: 58, ageB: 58, retireAgeA: 58, retireAgeB: 58, lifeExpectancyA: 75, lifeExpectancyB: 75, incomeA: 0,
    incomeB: 0, acaEnabled: true, healthcare: 18000, stateTax: 'tx', inflation: 0, medicalInflation: 0, survivorEnabled: true, survivorDeathAge: 61,
    survivorSpendingPct: 70, spending: 40000, tenure: 'rent', rent: 0, incomeSources: [stream('A'), stream('B')],
    // picked and recorded at the old default of 5 reserve years (bond reserve Step 0b)
    bondYears: 5,
  };
  const rowsFor = (who) => page.evaluate((p) => { window.__test_replaceState(p); return JSON.parse(JSON.stringify(window.__test_simulate().rows)); }, { ...base, survivorPartner: who });
  const a = await rowsFor('A'), b = await rowsFor('B');
  assert.deepStrictEqual(errors, [], `page errors: ${errors}`);
  await page.close();
  const D = 3,
    tag = picked ? 'US self-employed' : 'US self-employed, switch off';
  if (picked) {
    assert('seSettlement' in a[D - 1], 'US self-employed: the year before the death year settles');
    assert(a[D].seSettlementIn !== undefined && a[D].seSettlementIn === a[D - 1].seSettlement, 'US self-employed: the carry reaches the survivor');
    assert(a.slice(D).some((r) => 'seSettlement' in r), 'US self-employed: a survivor year settles');
  }
  const diffs = [];
  for (let i = D; i < a.length; i++)
    for (const key of new Set([...Object.keys(a[i]), ...Object.keys(b[i])])) {
      if (typeof a[i][key] !== 'number' && typeof b[i][key] !== 'number') continue;
      if (!(Math.abs(a[i][key] - b[i][key]) <= 0.01)) diffs.push(`age ${a[i].age}: ${key} when A dies = ${a[i][key]}, when B dies = ${b[i][key]}`);
    }
  assert.deepStrictEqual(diffs.slice(0, 6), [], `${tag}: survivor outcome depends on who dies:\n${diffs.slice(0, 6).join('\n')}`);
  console.log(`[${tag}] survivor symmetry test passed (${a.length} years, A-dies == B-dies${picked ? ', settlement included' : ''})`);
}

// IRA deduction PR 2 (Task 6): identical partners with a traditional IRA at 50% after-tax basis each and a 401(k), past their RMD
// age (Texas, no Social Security), one dying at 75. The survivor's RMDs are partly tax-free; A-dies must equal B-dies in every row
// from the death year.
async function runIraBasis(browser) {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath('Planner_US.html'));
  await page.waitForTimeout(250);
  const base = {
    taxable: 200000, cash: 0, tradIraA: 400000, tradIraB: 400000, trad401kA: 300000, trad401kB: 300000, rothIraA: 50000, rothIraB: 50000,
    roth401kA: 0, roth401kB: 0, tradIraBasisPctA: 50, tradIraBasisPctB: 50, singlePerson: false, filingStatus: 'mfj', ageA: 72, ageB: 72,
    retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 0, incomeB: 0, ssMonthlyA: 0, ssMonthlyB: 0,
    acaEnabled: false, healthcare: 0, stateTax: 'tx', inflation: 0, medicalInflation: 0, survivorEnabled: true, survivorDeathAge: 75,
    survivorSpendingPct: 70, spending: 70000, tenure: 'rent', rent: 0,
  };
  const rowsFor = (who) => page.evaluate((p) => { window.__test_replaceState(p); return JSON.parse(JSON.stringify(window.__test_simulate().rows)); }, { ...base, survivorPartner: who });
  const a = await rowsFor('A'), b = await rowsFor('B');
  assert.deepStrictEqual(errors, [], `page errors: ${errors}`);
  await page.close();
  const D = 3;
  assert.strictEqual(a.length, b.length);
  assert(a.slice(D).some((r) => r.rmd > 0 && r.rmdTaxable > 0 && r.rmdTaxable < r.rmd), 'US IRA basis: the survivor RMDs are partly tax-free');
  const diffs = [];
  for (let i = D; i < a.length; i++)
    for (const key of new Set([...Object.keys(a[i]), ...Object.keys(b[i])])) {
      if (typeof a[i][key] !== 'number' && typeof b[i][key] !== 'number') continue;
      if (!(Math.abs(a[i][key] - b[i][key]) <= 0.01)) diffs.push(`age ${a[i].age}: ${key} when A dies = ${a[i][key]}, when B dies = ${b[i][key]}`);
    }
  assert.deepStrictEqual(diffs.slice(0, 6), [], `US IRA basis: survivor outcome depends on who dies:\n${diffs.slice(0, 6).join('\n')}`);
  console.log(`[US IRA basis] survivor symmetry test passed (${a.length} years, A-dies == B-dies, 50% basis each)`);
}

// SS claiming optimizer PR 2: identical partners of 62 in 2026 (born 1964, full retirement age 67), both benefits entered at full
// retirement age and claimed at 62, married, one dying at 75. The survivor rules pay the survivor benefit under the widow's limit
// (82.5% of the late partner's benefit at full retirement age, above the survivor's own 70%); A-dies must equal B-dies in every
// row from the death year.
async function runSsPia(browser) {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath('Planner_US.html'));
  await page.waitForTimeout(250);
  const base = {
    taxable: 400000, cash: 30000, tradIraA: 0, tradIraB: 0, trad401kA: 300000, trad401kB: 300000, rothIraA: 50000, rothIraB: 50000,
    roth401kA: 0, roth401kB: 0, singlePerson: false, filingStatus: 'mfj', ageA: 62, ageB: 62, retireAgeA: 62, retireAgeB: 62,
    lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 0, incomeB: 0, ssMonthlyA: 2500, ssMonthlyB: 2500, ssStartAgeA: 62, ssStartAgeB: 62,
    ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia', acaEnabled: false, healthcare: 0, stateTax: 'tx', inflation: 0, medicalInflation: 0,
    survivorEnabled: true, survivorDeathAge: 75, survivorSpendingPct: 70, spending: 60000, tenure: 'rent', rent: 0,
  };
  const rowsFor = (who) => page.evaluate((p) => { window.__test_replaceState(p); return JSON.parse(JSON.stringify(window.__test_simulate().rows)); }, { ...base, survivorPartner: who });
  const a = await rowsFor('A'), b = await rowsFor('B');
  assert.deepStrictEqual(errors, [], `page errors: ${errors}`);
  await page.close();
  const D = 13;
  assert.strictEqual(a.length, b.length);
  assert(a.slice(D).every((r) => Math.abs(r.ss - 30000 * 0.825) <= 0.01), 'US SS pia: the survivor is paid the survivor benefit under the widow’s limit');
  const diffs = [];
  for (let i = D; i < a.length; i++)
    for (const key of new Set([...Object.keys(a[i]), ...Object.keys(b[i])])) {
      if (typeof a[i][key] !== 'number' && typeof b[i][key] !== 'number') continue;
      if (!(Math.abs(a[i][key] - b[i][key]) <= 0.01)) diffs.push(`age ${a[i].age}: ${key} when A dies = ${a[i][key]}, when B dies = ${b[i][key]}`);
    }
  assert.deepStrictEqual(diffs.slice(0, 6), [], `US SS pia: survivor outcome depends on who dies:\n${diffs.slice(0, 6).join('\n')}`);
  console.log(`[US SS pia] survivor symmetry test passed (${a.length} years, A-dies == B-dies, the widow's limit)`);
}

// Survivor start for a couple (PR B, task B1): partners of 62 (born 1964, full retirement age 67), the one who dies has 1,750 a
// month claiming at 67 and the survivor 2,000 claiming at 62; the death is at 63, so the survivor (62 in the death year) is under 66
// and the key 66 moves their start from 63 to 66. A-dies must equal B-dies in every row from the death year, and the survivor is
// paid their own 16,800 until the start.
async function runSsCoupleStart(browser) {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath('Planner_US.html'));
  await page.waitForTimeout(250);
  const base = {
    taxable: 400000, cash: 30000, tradIraA: 0, tradIraB: 0, trad401kA: 300000, trad401kB: 300000, rothIraA: 50000, rothIraB: 50000,
    roth401kA: 0, roth401kB: 0, singlePerson: false, filingStatus: 'mfj', ageA: 62, ageB: 62, retireAgeA: 62, retireAgeB: 62,
    lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 0, incomeB: 0,
    ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia', acaEnabled: false, healthcare: 0, stateTax: 'tx', inflation: 0, medicalInflation: 0,
    survivorEnabled: true, survivorDeathAge: 63, survivorSpendingPct: 70, spending: 60000, tenure: 'rent', rent: 0, ssSurvivorCoupleStartAge: 66,
  };
  const rowsFor = (p) => page.evaluate((s) => { window.__test_replaceState(s); return JSON.parse(JSON.stringify(window.__test_simulate().rows)); }, { ...base, ...p });
  const a = await rowsFor({ survivorPartner: 'A', ssMonthlyA: 1750, ssMonthlyB: 2000, ssStartAgeA: 67, ssStartAgeB: 62 }),
    b = await rowsFor({ survivorPartner: 'B', ssMonthlyA: 2000, ssMonthlyB: 1750, ssStartAgeA: 62, ssStartAgeB: 67 });
  assert.deepStrictEqual(errors, [], 'page errors: ' + errors);
  await page.close();
  const D = 1;
  assert.strictEqual(a.length, b.length);
  assert(Math.abs(a[D].ss - 24000 * 0.7) <= 0.01, 'US SS couple start: the survivor keeps their own benefit before the survivor start');
  const diffs = [];
  for (let i = D; i < a.length; i++)
    for (const key of new Set([...Object.keys(a[i]), ...Object.keys(b[i])])) {
      if (typeof a[i][key] !== 'number' && typeof b[i][key] !== 'number') continue;
      if (!(Math.abs(a[i][key] - b[i][key]) <= 0.01)) diffs.push('age ' + a[i].age + ': ' + key + ' when A dies = ' + a[i][key] + ', when B dies = ' + b[i][key]);
    }
  assert.deepStrictEqual(diffs.slice(0, 6), [], 'US SS couple start: survivor outcome depends on who dies:\n' + diffs.slice(0, 6).join('\n'));
  console.log('[US SS couple start] survivor symmetry test passed (' + a.length + ' years, A-dies == B-dies, the survivor starts at 66)');
}

// SS claiming optimizer PR 5: the spousal benefit. Mirrored partners of 62 (A 3,000 and B 1,000 a month at full retirement
// age, against A 1,000 and B 3,000), both claiming at 62, married; the higher earner dies at 75. Before the death the lower
// earner is paid the spousal excess on top of their own benefit; from it, the survivor benefit. The household where A dies must
// equal the mirrored one where B dies in every row from the death year.
async function runSsSpousal(browser) {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath('Planner_US.html'));
  await page.waitForTimeout(250);
  const base = {
    taxable: 400000, cash: 30000, tradIraA: 0, tradIraB: 0, trad401kA: 300000, trad401kB: 300000, rothIraA: 50000, rothIraB: 50000,
    roth401kA: 0, roth401kB: 0, singlePerson: false, filingStatus: 'mfj', ageA: 62, ageB: 62, retireAgeA: 62, retireAgeB: 62,
    lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 0, incomeB: 0, ssStartAgeA: 62, ssStartAgeB: 62,
    ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia', acaEnabled: false, healthcare: 0, stateTax: 'tx', inflation: 0, medicalInflation: 0,
    survivorEnabled: true, survivorDeathAge: 75, survivorSpendingPct: 70, spending: 60000, tenure: 'rent', rent: 0,
  };
  const rowsFor = (p) => page.evaluate((s) => { window.__test_replaceState(s); return JSON.parse(JSON.stringify(window.__test_simulate().rows)); }, { ...base, ...p });
  const a = await rowsFor({ survivorPartner: 'A', ssMonthlyA: 3000, ssMonthlyB: 1000 }),
    b = await rowsFor({ survivorPartner: 'B', ssMonthlyA: 1000, ssMonthlyB: 3000 });
  assert.deepStrictEqual(errors, [], `page errors: ${errors}`);
  await page.close();
  const D = 13;
  assert.strictEqual(a.length, b.length);
  assert(Math.abs(a[0].ss - (36000 * 0.7 + 12000 * 0.7 + 6000 * 0.65)) <= 0.01, 'US SS spousal: the lower earner is paid the spousal excess');
  assert(a.slice(D).every((r) => Math.abs(r.ss - 36000 * 0.825) <= 0.01), 'US SS spousal: the survivor is paid the survivor benefit, no excess');
  const diffs = [];
  for (let i = D; i < a.length; i++)
    for (const key of new Set([...Object.keys(a[i]), ...Object.keys(b[i])])) {
      if (typeof a[i][key] !== 'number' && typeof b[i][key] !== 'number') continue;
      if (!(Math.abs(a[i][key] - b[i][key]) <= 0.01)) diffs.push(`age ${a[i].age}: ${key} when A dies = ${a[i][key]}, when B dies = ${b[i][key]}`);
    }
  assert.deepStrictEqual(diffs.slice(0, 6), [], `US SS spousal: survivor outcome depends on who dies:\n${diffs.slice(0, 6).join('\n')}`);
  console.log(`[US SS spousal] survivor symmetry test passed (${a.length} years, A-dies == B-dies, the spousal excess)`);
}

// IRA deduction PR 3: identical partners, both covered by a Roth 401(k), both contributing to a traditional IRA that is fully
// phased out, each with some pre-tax IRA money and the backdoor box ticked; one dies at 53, before the survivor retires at 60, so
// the survivor keeps contributing and backing door (its taxable part on the profile's slot A, the money in the survivor's own
// ledger slot). A-dies must equal B-dies in every row from the death year.
async function runIraBackdoor(browser) {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath('Planner_US.html'));
  await page.waitForTimeout(250);
  const base = {
    taxable: 200000, cash: 0, tradIraA: 50000, tradIraB: 50000, trad401kA: 0, trad401kB: 0, rothIraA: 0, rothIraB: 0, roth401kA: 0,
    roth401kB: 0, tradIraBasisPctA: 0, tradIraBasisPctB: 0, singlePerson: false, filingStatus: 'mfj', ageA: 50, ageB: 50, retireAgeA: 60,
    retireAgeB: 60, lifeExpectancyA: 85, lifeExpectancyB: 85, incomeA: 150000, incomeB: 150000, k401TypeA: 'roth', k401TypeB: 'roth',
    k401PctA: 10, k401PctB: 10, iraTypeA: 'traditional', iraTypeB: 'traditional', iraPctA: 100, iraPctB: 100, iraBackdoorA: true,
    iraBackdoorB: true, ssMonthlyA: 0, ssMonthlyB: 0, acaEnabled: false, healthcare: 0, stateTax: 'tx', inflation: 0, medicalInflation: 0,
    survivorEnabled: true, survivorDeathAge: 53, survivorSpendingPct: 70, spending: 70000, tenure: 'rent', rent: 0,
  };
  const rowsFor = (who) => page.evaluate((p) => { window.__test_replaceState(p); return JSON.parse(JSON.stringify(window.__test_simulate().rows)); }, { ...base, survivorPartner: who });
  const a = await rowsFor('A'), b = await rowsFor('B');
  assert.deepStrictEqual(errors, [], `page errors: ${errors}`);
  await page.close();
  const D = 3;
  assert.strictEqual(a.length, b.length);
  assert(a.slice(D).some((r) => r.backdoor > 0 && r.backdoorTaxable > 0), 'US IRA backdoor: the survivor backs door, partly taxable');
  const diffs = [];
  for (let i = D; i < a.length; i++)
    for (const key of new Set([...Object.keys(a[i]), ...Object.keys(b[i])])) {
      if (typeof a[i][key] !== 'number' && typeof b[i][key] !== 'number') continue;
      if (!(Math.abs(a[i][key] - b[i][key]) <= 0.01)) diffs.push(`age ${a[i].age}: ${key} when A dies = ${a[i][key]}, when B dies = ${b[i][key]}`);
    }
  assert.deepStrictEqual(diffs.slice(0, 6), [], `US IRA backdoor: survivor outcome depends on who dies:\n${diffs.slice(0, 6).join('\n')}`);
  console.log(`[US IRA backdoor] survivor symmetry test passed (${a.length} years, A-dies == B-dies, both ticked)`);
}

// PR 7 (other assets): identical partners holding a joint property (owned, growth 2%, basis below its value), one dying at 75 and
// the survivor selling it at 80. Half the basis steps up in the death year and the sale's gain is the survivor's; A-dies must
// equal B-dies in every row from the death year.
async function runAssetJoint(browser) {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath('Planner_US.html'));
  await page.waitForTimeout(250);
  const house = { name: '', type: 'property', owned: true, buyAge: 60, price: 400000, paid: 150000, growth: 2, depreciation: 0, carry: 2000, sell: 80, loan: -1, owner: 'joint', priceBasis: 'market' };
  const base = {
    taxable: 300000, cash: 20000, tradIraA: 300000, tradIraB: 300000, trad401kA: 0, trad401kB: 0, rothIraA: 50000, rothIraB: 50000,
    roth401kA: 0, roth401kB: 0, singlePerson: false, filingStatus: 'mfj', ageA: 70, ageB: 70, retireAgeA: 60, retireAgeB: 60,
    lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 0, incomeB: 0, ssMonthlyA: 2000, ssMonthlyB: 2000, ssStartAgeA: 70, ssStartAgeB: 70,
    acaEnabled: false, healthcare: 0, stateTax: 'tx', inflation: 0, medicalInflation: 0, survivorEnabled: true, survivorDeathAge: 75,
    survivorSpendingPct: 70, spending: 60000, tenure: 'rent', rent: 0, otherAssets: [house],
  };
  const rowsFor = (who) => page.evaluate((p) => { window.__test_replaceState(p); return JSON.parse(JSON.stringify(window.__test_simulate().rows)); }, { ...base, survivorPartner: who });
  const a = await rowsFor('A'), b = await rowsFor('B');
  assert.deepStrictEqual(errors, [], `page errors: ${errors}`);
  await page.close();
  const D = 5;
  assert.strictEqual(a.length, b.length);
  assert(a[10].assetSale > 400000 && a[10].assetGain > 0 && a[10].assetGain < a[10].assetSale - 150000, 'US joint asset: the survivor sells at a gain, half the basis stepped up');
  const diffs = [];
  for (let i = D; i < a.length; i++)
    for (const key of new Set([...Object.keys(a[i]), ...Object.keys(b[i])])) {
      if (typeof a[i][key] !== 'number' && typeof b[i][key] !== 'number') continue;
      if (!(Math.abs(a[i][key] - b[i][key]) <= 0.01)) diffs.push(`age ${a[i].age}: ${key} when A dies = ${a[i][key]}, when B dies = ${b[i][key]}`);
    }
  assert.deepStrictEqual(diffs.slice(0, 6), [], `US joint asset: survivor outcome depends on who dies:\n${diffs.slice(0, 6).join('\n')}`);
  console.log(`[US joint asset] survivor symmetry test passed (${a.length} years, A-dies == B-dies, a sale after the death)`);
}

// V294 (a state that taxes pre-tax contributions: Pennsylvania both, Massachusetts the IRA, whose later withdrawals it taxes): identical working partners contributing to a 401(k) and a traditional IRA,
// one dying at 55; the survivor's withdrawals use both partners' state basis. A-dies must equal B-dies from the year after the death.
async function runStateBasis(browser, state) {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath('Planner_US.html'));
  await page.waitForTimeout(250);
  const base = {
    taxable: 200000, cash: 20000, tradIraA: 100000, tradIraB: 100000, trad401kA: 200000, trad401kB: 200000, rothIraA: 0, rothIraB: 0,
    roth401kA: 0, roth401kB: 0, singlePerson: false, filingStatus: 'mfj', ageA: 50, ageB: 50, retireAgeA: 60, retireAgeB: 60,
    lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 90000, incomeB: 90000, k401PctA: 10, k401PctB: 10, iraPctA: 5, iraPctB: 5, ssMonthlyA: 2000,
    ssMonthlyB: 2000, ssStartAgeA: 67, ssStartAgeB: 67, acaEnabled: false, healthcare: 0, stateTax: state, inflation: 0, medicalInflation: 0,
    survivorEnabled: true, survivorDeathAge: 55, survivorSpendingPct: 70, spending: 60000, tenure: 'rent', rent: 0,
  };
  const rowsFor = (patch) => page.evaluate((p) => { window.__test_replaceState(p); return JSON.parse(JSON.stringify(window.__test_simulate().rows)); }, { ...base, ...patch });
  const a = await rowsFor({ survivorPartner: 'A' }), b = await rowsFor({ survivorPartner: 'B' });
  assert.deepStrictEqual(errors, [], `page errors: ${errors}`);
  await page.close();
  const D = 6;
  assert.strictEqual(a.length, b.length);
  const diffs = [];
  for (let i = D; i < a.length; i++)
    for (const key of new Set([...Object.keys(a[i]), ...Object.keys(b[i])])) {
      if (typeof a[i][key] !== 'number' && typeof b[i][key] !== 'number') continue;
      if (!(Math.abs(a[i][key] - b[i][key]) <= 0.01)) diffs.push(`age ${a[i].age}: ${key} when A dies = ${a[i][key]}, when B dies = ${b[i][key]}`);
    }
  assert.deepStrictEqual(diffs.slice(0, 6), [], `US state basis ${state}: survivor outcome depends on who dies:\n${diffs.slice(0, 6).join('\n')}`);
  console.log(`[US state basis ${state}] survivor symmetry test passed (${a.length} years, A-dies == B-dies, contributions the state taxes)`);
}

async function runHsa(browser) {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath('Planner_US.html'));
  await page.waitForTimeout(250);
  const base = {
    taxable: 200000, cash: 20000, tradIraA: 100000, tradIraB: 100000, trad401kA: 200000, trad401kB: 200000, rothIraA: 0, rothIraB: 0,
    roth401kA: 0, roth401kB: 0, singlePerson: false, filingStatus: 'mfj', ageA: 50, ageB: 50, retireAgeA: 60, retireAgeB: 60,
    lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 90000, incomeB: 90000, k401PctA: 10, k401PctB: 10, iraPctA: 5, iraPctB: 5, ssMonthlyA: 2000,
    ssMonthlyB: 2000, ssStartAgeA: 67, ssStartAgeB: 67, acaEnabled: false, healthcare: 0, stateTax: 'ca', inflation: 0, medicalInflation: 0,
    survivorEnabled: true, survivorDeathAge: 55, survivorSpendingPct: 70, spending: 60000, tenure: 'rent', rent: 0,
    medicareYearly: 8000, medicalCare: 6000, hsaEnabled: true, hsaBalanceA: 20000, hsaBalanceB: 20000, hsaContribA: 2000, hsaContribB: 2000, hsaEmployerA: 500, hsaEmployerB: 500,
    hsaCoverage: 'family', hsaUse: 'retired',
  };
  const rowsFor = (patch) => page.evaluate((p) => { window.__test_replaceState(p); return JSON.parse(JSON.stringify(window.__test_simulate().rows)); }, { ...base, ...patch });
  const a = await rowsFor({ survivorPartner: 'A' }), b = await rowsFor({ survivorPartner: 'B' });
  assert.deepStrictEqual(errors, [], `page errors: ${errors}`);
  await page.close();
  const D = 5;
  assert(a[D].hsaBalance > 40000 && a.some((r) => r.hsaPaid > 0), 'US HSA: the survivor holds both accounts and they pay');
  assert.strictEqual(a.length, b.length);
  const diffs = [];
  for (let i = D; i < a.length; i++)
    for (const key of new Set([...Object.keys(a[i]), ...Object.keys(b[i])])) {
      if (typeof a[i][key] !== 'number' && typeof b[i][key] !== 'number') continue;
      if (!(Math.abs(a[i][key] - b[i][key]) <= 0.01)) diffs.push(`age ${a[i].age}: ${key} when A dies = ${a[i][key]}, when B dies = ${b[i][key]}`);
    }
  assert.deepStrictEqual(diffs.slice(0, 6), [], `US HSA: survivor outcome depends on who dies:\n${diffs.slice(0, 6).join('\n')}`);
  console.log(`[US HSA] survivor symmetry test passed (${a.length} years, A-dies == B-dies, HSA and medical care in California)`);
}

(async () => {
  const browser = await chromium.launch();
  await run(browser, 'Planner_US.html', true);
  await runSelfEmployed(browser);
  await runSelfEmployed(browser, false);
  await runIraBasis(browser);
  await runSsPia(browser);
  await runSsSpousal(browser);
  await runSsCoupleStart(browser);
  await runIraBackdoor(browser);
  await runStateBasis(browser, 'pa');
  await runStateBasis(browser, 'ma');
  await runHsa(browser);
  await runAssetJoint(browser);
  await run(browser, 'Planner_Canada.html', false);
  await run(browser, 'Planner_Canada.html', false, true);
  await run(browser, 'Planner_Canada.html', false, false, null, true);
  await run(browser, 'Planner_Canada.html', false, false, null, false, true);
  await run(browser, 'Planner_Canada.html', false, false, 'qc', true);
  await run(browser, 'Planner_Canada.html', false, false, 'sk', false, true);
  for (const prov of ['ns', 'mb', 'nb', 'sk', 'nl', 'pe']) await run(browser, 'Planner_Canada.html', false, true, prov);
  await browser.close();
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
