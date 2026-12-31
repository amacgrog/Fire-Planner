// Tax-correctness tests, US half: federal, state and Social Security schedules.
//
// Every expected number is derived independently of the engine, in one of three ways:
//   1. a hand-worked literal (the arithmetic is shown in the comment next to it);
//   2. a reference calculation in this file that sums per-bracket slices from
//      explicit lower bounds (a different formulation from the engine's
//      cap-based loop, which is where an earlier slicing bug hid);
//   3. an invariant that must hold for any correct schedule: indexing scales
//      tax linearly, tax never falls as income rises, and no step in the
//      schedule jumps.
// The state checks read the planner's own bracket tables, so a new or edited state is covered
// automatically, without a second copy of the table to keep in sync.
//
// Converted from the US half (usChecks) of tests/tax_brackets.js (Playwright, one page per planner). The old
// script executed 184,799 US checks: 280 near calls plus 184,519 inline `if (...) fails.push(...)` guards
// (the per-state monotone / jump / MFJ-vs-single sweeps and the bracket-table sanity checks; each guard
// evaluation is one check, ported as guard()), page errors and the final failures assert excluded. This file
// asserts the same 184,799, plus three state literals added since (MN and CA, from the 2026-10-23 spot-check) and the six
// indexing-scaling checks Minnesota joined when its credit amount became indexed (it now indexes every family), less the
// six New York left when it gained a scheduled change (V1, 2027; a scheduled row skips the indexing sweep).
// Each it block sets up its own world, state and tax year.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

// 184,842 until 2026-12-23: three fully (or not at all) indexed states got a 2027 schedule, so their 6 plain indexing checks each are skipped.
const NEW_COUNT = 184824;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// The old near(actual, expected, tol, label): Math.abs(actual - expected) <= tol, written out, tolerance as given.
const near = (actual, expected, tol, label) => {
  c.tick();
  expect.soft(Math.abs(actual - expected) <= tol, `${label}: expected ${expected} (+/-${tol}), got ${actual}`).toBe(true);
};
// An old `if (bad) fails.push(msg)` guard, as guard(!(bad), msg): one check per evaluation. The expect runs only
// on a failure (same pass/fail result; 184 thousand passing expect calls would only cost time).
const guard = (ok, msg) => {
  c.tick();
  if (!ok) expect.soft(ok, msg).toBe(true);
};

// A fresh world with the functions the old window.__test_tax supplied, built from their core/ modules, the 2026
// tax year, and the default state at 0% inflation with no state tax (the old page's starting point).
async function setup() {
  const w = await world();
  const fed = await w.load('us/core/tax/federal-tax.js');
  const rules = await w.load('us/core/tax/federal-rules.js');
  const sstax = await w.load('us/core/tax/social-security-tax.js');
  const stax = await w.load('us/core/tax/state-tax.js');
  const { STATE_RULES } = await w.load('us/core/tax/state-rules.js');
  const { taxIndexFactor } = await w.load('shared/core/projection/year-factors.js');
  const st = await w.setState();
  w.setTaxYear(2026);
  st.inflation = 0;
  st.stateTax = 'tx';
  const ctx = await w.ctx({ withPlan: false });
  // The functions that take the run context get one built from the store at each call (the hooks' old signatures).
  const now = await w.ctxBuilder(), live = (fn) => (...a) => fn(now(), ...a);
  const t = {
    ordinaryTax: live(fed.ordinaryTax), longTermGainTax: live(fed.longTermGainTax), niitTax: fed.niitTax, taxFor: live(fed.taxFor),
    taxableSocialSecurity: sstax.taxableSocialSecurity, stateIncomeTax: live(stax.stateIncomeTax),
    standardDeduction: live(rules.standardDeduction), STATE_RULES, taxIndexFactor: (y) => taxIndexFactor(ctx, y),
  };
  return { w, st, t };
}

// Reference: tax from explicit [lowerBound, rate] pairs, summed per slice.
const refTax = (taxable, lowers) => {
  let tax = 0;
  for (let i = 0; i < lowers.length; i++) {
    const lo = lowers[i][0],
      hi = i + 1 < lowers.length ? lowers[i + 1][0] : Infinity;
    tax += Math.max(0, Math.min(taxable, hi) - lo) * lowers[i][1];
  }
  return tax;
};
const SINGLE = [[0, 0.1], [12400, 0.12], [50400, 0.22], [105700, 0.24], [201775, 0.32], [256225, 0.35], [640600, 0.37]];
const MFJ = [[0, 0.1], [24800, 0.12], [100800, 0.22], [211400, 0.24], [403550, 0.32], [512450, 0.35], [768700, 0.37]];

it('federal ordinary brackets and deductions', async () => {
  const { t } = await setup();
  // Hand-worked: single $100k gross -> $83,900 taxable
  //   1,240 (10% of 12,400) + 4,560 (12% of 38,000) + 7,370 (22% of 33,500) = 13,170
  near(t.ordinaryTax(100000, 0, 'single'), 13170, 0.005, 'single $100k');
  // MFJ $100k gross -> $67,800 taxable: 2,480 + 12% of 43,000 (5,160) = 7,640
  near(t.ordinaryTax(100000, 0, 'mfj'), 7640, 0.005, 'MFJ $100k');
  // Inside the standard deduction: nothing.
  near(t.ordinaryTax(16100, 0, 'single'), 0, 1e-9, 'single at deduction');
  near(t.ordinaryTax(32200, 0, 'mfj'), 0, 1e-9, 'MFJ at deduction');
  // An explicit deduction replaces the default standard one (Batch 2: age-based, itemized, senior).
  near(t.ordinaryTax(100000, 0, 'single', 20000), refTax(80000, SINGLE), 0.005, 'explicit single deduction'); // taxable 80,000
  near(t.ordinaryTax(100000, 0, 'mfj', 50000), refTax(50000, MFJ), 0.005, 'explicit MFJ deduction'); // taxable 50,000
  near(t.ordinaryTax(100000, 0, 'single'), t.ordinaryTax(100000, 0, 'single', 16100), 1e-9, 'default deduction is the standard one');
  near(t.ordinaryTax(30000, 0, 'single', 35000), 0, 1e-9, 'deduction above income');
  // Gains: a larger deduction pushes more of the gain into the 0% band. Single, 60,000 ordinary + 60,000 gain,
  // deduction 21,450: ordinary taxable 38,550, 0% room 10,900, 49,100 at 15% = 7,365.
  near(t.longTermGainTax(60000, 60000, 0, 'single', 21450), 7365, 0.005, 'LTCG with an explicit deduction');
  near(t.longTermGainTax(60000, 60000, 0, 'single'), t.longTermGainTax(60000, 60000, 0, 'single', 16100), 1e-9, 'LTCG default deduction');
  // standardDeduction: base, then +1,650 (married) / +2,050 (unmarried) per filer aged 65+, indexed.
  near(t.standardDeduction('mfj', 0), 32200, 1e-9, 'standardDeduction MFJ');
  near(t.standardDeduction('single', 0), 16100, 1e-9, 'standardDeduction single');
  near(t.standardDeduction('mfj', 0, [65, 64]), 33850, 1e-9, 'standardDeduction MFJ, one 65');
  near(t.standardDeduction('single', 0, [65]), 18150, 1e-9, 'standardDeduction single, 65');
  {
    const f = t.taxIndexFactor(7);
    near(t.standardDeduction('single', 7, [80]), 18150 * f, 1e-6, 'standardDeduction indexes');
  }
  // Every bracket edge (and a point inside each bracket) against the reference.
  for (const [filing, table, ded] of [['single', SINGLE, 16100], ['mfj', MFJ, 32200]]) {
    const points = new Set([0, 1]);
    for (const [lo] of table) [lo - 1, lo, lo + 1, lo + 5000].forEach((v) => points.add(Math.max(0, v)));
    points.add(table[table.length - 1][0] * 3);
    for (const taxable of points)
      near(t.ordinaryTax(taxable + ded, 0, filing), refTax(taxable, table), 0.005, `${filing} taxable ${taxable}`);
  }
});

it('long-term gains, NIIT, taxable Social Security, taxFor and indexing', async () => {
  const { st, t } = await setup();
  // --- Long-term gains / qualified dividends --------------------------------
  // Single, no other income, $100k gain: the unused $16,100 deduction shelters
  // gain first -> 83,900; 0% to 49,450, 15% on 34,450 = 5,167.50.
  near(t.longTermGainTax(100000, 0, 0, 'single'), 5167.5, 0.005, 'LTCG single, unused deduction');
  // Single, $60k ordinary (taxable 43,900), $100k gain: 0% room 5,550,
  // 15% on 94,450 = 14,167.50.
  near(t.longTermGainTax(100000, 60000, 0, 'single'), 14167.5, 0.005, 'LTCG single stacked on ordinary');
  // Single, $700k gain, no ordinary: 683,900 after deduction; 0% to 49,450;
  // 15% on 496,050 = 74,407.50; 20% on 138,400 = 27,680 -> 102,087.50.
  near(t.longTermGainTax(700000, 0, 0, 'single'), 102087.5, 0.005, 'LTCG single reaching 20%');
  // MFJ, $200k ordinary (taxable 167,800), $50k gain: all in the 15% band.
  near(t.longTermGainTax(50000, 200000, 0, 'mfj'), 7500, 0.005, 'LTCG MFJ all 15%');

  // --- Net investment income tax -------------------------------------------
  near(t.niitTax(250000, 100000, 'single'), 1900, 0.005, 'NIIT single partly over threshold'); // 3.8% of 50k
  near(t.niitTax(300000, 30000, 'mfj'), 1140, 0.005, 'NIIT MFJ limited by investment income'); // 3.8% of 30k
  near(t.niitTax(199999, 500000, 'single'), 0, 1e-9, 'NIIT below threshold');

  // --- Taxable Social Security ---------------------------------------------
  near(t.taxableSocialSecurity(20000, 20000, 'single'), 2500, 0.005, 'SS single 50% tier'); // (30,000-25,000)*50%
  near(t.taxableSocialSecurity(30000, 40000, 'single'), 22350, 0.005, 'SS single 85% tier'); // 17,850 + 4,500
  near(t.taxableSocialSecurity(30000, 100000, 'single'), 25500, 0.005, 'SS single capped at 85%');
  near(t.taxableSocialSecurity(40000, 10000, 'mfj'), 0, 1e-9, 'SS MFJ below base');
  near(t.taxableSocialSecurity(40000, 30000, 'mfj'), 11100, 0.005, 'SS MFJ 85% tier'); // 5,100 + 6,000

  // --- Whole-household taxFor, three filing branches ------------------------
  const prof = (o) => Object.assign({ wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, otherA: 0, otherB: 0, ssA: 0, ssB: 0, invOrd: 0, invQual: 0, year: 0, ageA: 40, ageB: 40 }, o);
  near(t.taxFor(prof({ singlePerson: true, filing: 'single', otherA: 50000, wageA: 50000 }), 0, 0), 3820, 0.005, 'taxFor single');
  near(t.taxFor(prof({ filing: 'mfj', otherA: 60000, otherB: 40000, wageA: 60000, wageB: 40000 }), 0, 0), 7640, 0.005, 'taxFor MFJ');
  // Two separate filers (pre-marriage): each $50k taxed alone.
  near(t.taxFor(prof({ filing: 'single', otherA: 50000, otherB: 50000, wageA: 50000, wageB: 50000 }), 0, 0), 7640, 0.005, 'taxFor two separate filers');
  // Single, $200k ordinary + $100k gain:
  //   ordinary on 183,900 taxable = 1,240 + 4,560 + 12,166 + 18,768 = 36,734
  //   gain all at 15% = 15,000; NIIT 3.8% of min(100k, 300k-200k) = 3,800
  near(t.taxFor(prof({ singlePerson: true, filing: 'single', otherA: 200000, wageA: 200000 }), 100000, 0), 55534, 0.005, 'taxFor single with gains + NIIT');

  // --- Indexing: every schedule scales linearly with the inflation factor ---
  st.inflation = 3;
  const yi = 7,
    f = Math.pow(1.03, yi);
  for (const filing of ['single', 'mfj']) {
    for (const inc of [20000, 60000, 150000, 400000]) {
      near(t.ordinaryTax(inc * f, yi, filing), f * t.ordinaryTax(inc, 0, filing), 1e-6 * f * inc, `ordinary indexing ${filing} ${inc}`);
      near(t.longTermGainTax(inc * f, 40000 * f, yi, filing), f * t.longTermGainTax(inc, 40000, 0, filing), 1e-6 * f * inc, `LTCG indexing ${filing} ${inc}`);
    }
  }
  st.inflation = 0;
});

// A state-tax sources object, as the old src() built it, and the call that selects the state through the state field.
const src = (o) => Object.assign({ wages: 0, pension: 0, retirement: 0, gains: 0, taxableSS: 0, ages: [40] }, o);
const makeStateTax = (st, t) => (code, s, filing, yearIdx = 0) => {
  st.stateTax = code;
  return t.stateIncomeTax(s, filing, yearIdx);
};
const incomes = [0, 3000, 12000, 25000, 40000, 60000, 90000, 140000, 220000, 400000, 700000, 1300000];

it('state tax: hand-worked literals', async () => {
  const { st, t } = await setup();
  const stateTax = makeStateTax(st, t);
  near(stateTax('tx', src({ wages: 500000 }), 'single'), 0, 1e-9, 'TX no tax');
  // MA single, wages 100,000: the $4,400 personal exemption comes off first, 5% of 95,600.
  near(stateTax('ma', src({ wages: 100000 }), 'single'), 4780, 0.005, 'MA 5%');
  // MA surtax: taxable 1,195,600 -> 5% = 59,780, plus 4% of the part above 1,107,750 (87,850) = 3,514
  near(stateTax('ma', src({ wages: 1200000 }), 'single'), 63294, 0.005, 'MA surtax');
  // CA single $100k (FTB 2026 schedule X): 94,100 after the 5,900 deduction
  //   114.56 + 314.02 + 628.16 + 998.22 + 1,255.92 + 1,757.979 = 5,068.859; less the $158 personal exemption credit = 4,910.859
  near(stateTax('ca', src({ wages: 100000 }), 'single'), 4910.859, 0.005, 'CA single $100k');
  // CA joint, wages 40,000, both under 65: 28,200 after the 11,800 deduction: 229.12 + 5,288 x 2% (105.76) = 334.88;
  //   less the joint personal exemption credit 2 x 158 = 316 (FTB Tax News, October 2026) = 18.88
  near(stateTax('ca', src({ wages: 40000, ages: [40, 40] }), 'mfj'), 18.88, 0.005, 'CA joint $40k: the 316 joint exemption credit');
  // MN, the spot-check household H4 (2026 amounts, Department of Revenue; Minn. Stat. 290.0132 subd. 26): joint, 75 and 73,
  //   RMDs 48,780.49 + 18,867.92 = 67,648.41, taxable Social Security 48,960: federal AGI 116,608.41 is 5,828.41 over 110,780,
  //   two steps of 4,000 or fraction: 80% of 48,960 = 39,168 subtracted -> 77,440.41; standard deduction 30,600 + 2 x 1,600 (both 65+)
  //   = 33,800 -> taxable 43,640.41, all in the 5.35% bracket: 2,334.761935 -> 2,334.76
  near(stateTax('mn', src({ retirement: 67648.41, retirementA: 48780.49, retirementB: 18867.92, taxableSS: 48960, ages: [75, 73] }), 'mfj'), 2334.76, 0.005, 'MN joint retirees (H4): Social Security subtraction 80%, 65+ deduction 1,600 each');
  // MN single, 70, IRA draw 50,000: 50,000 - 15,300 - 2,000 (single 65+) = 32,700 x 5.35% = 1,749.45
  near(stateTax('mn', src({ retirement: 50000, retirementA: 50000, ages: [70] }), 'single'), 1749.45, 0.005, 'MN single 65+: the 2,000 additional deduction');
  // NJ single $100k: the $1,000 exemption first (99,000): 280 + 262.50 + 175 + 1,933.75 + 24,000 x 6.37% (1,528.80) = 4,180.05
  near(stateTax('nj', src({ wages: 100000 }), 'single'), 4180.05, 0.005, 'NJ single $100k');
  // WI single $100k (2026 amounts): standard deduction 13,960 x (1 - 79,880 / 116,333) = 4,374.37, exemption 700 -> 94,925.63:
  //   15,110 x 3.5% (528.85) + 36,840 x 4.4% (1,620.96) + 42,975.63 x 5.3% (2,277.71) = 4,427.52
  near(stateTax('wi', src({ wages: 100000 }), 'single'), 4427.52, 0.005, 'WI single $100k');
  // WA capital-gains tax: nothing on wages; 7% above 290,000 (2026), 9.9% above 1M of taxable gain (ESSB 5813, 2025).
  near(stateTax('wa', src({ wages: 500000 }), 'single'), 0, 1e-9, 'WA wages untaxed');
  near(stateTax('wa', src({ gains: 390000 }), 'single'), 7000, 0.005, 'WA gains 7%');
  near(stateTax('wa', src({ gains: 1390000 }), 'single'), 79900, 0.005, 'WA gains 9.9% tier'); // 70,000 + 100,000 x 9.9%
  // CO 4.4% flat on federal taxable income: (100,000 - 16,100) x 4.4% = 3,691.60
  near(stateTax('co', src({ wages: 100000 }), 'single'), 3691.6, 0.005, 'CO flat 4.4%');
  // IL / PA do not tax pension or traditional withdrawals.
  for (const code of ['il', 'pa']) {
    // (per-person fields too: PA reads each filer's own pension and traditional income)
    near(stateTax(code, src({ pension: 50000, retirement: 30000, ages: [70], pensionA: 50000, retirementA: 30000 }), 'single'), 0, 1e-9, `${code.toUpperCase()} retirement income excluded`);
    near(
      stateTax(code, src({ wages: 40000, pension: 50000, ages: [70], pensionA: 50000 }), 'single'),
      stateTax(code, src({ wages: 40000, ages: [70] }), 'single'),
      1e-9,
      `${code.toUpperCase()} retirement income adds no tax on top of wages`,
    );
  }
  // GA excludes up to 65,000 of retirement income per person at 65+.
  near(stateTax('ga', src({ pension: 50000, pensionA: 50000, ages: [66] }), 'single'), 0, 1e-9, 'GA 65+ pension excluded');
  st.stateTax = 'tx';
});

it('state tax: every table-driven state against a reference built from its own table', async () => {
  const { st, t } = await setup();
  const stateTax = makeStateTax(st, t);
  // Every state with a bracket table or flat rate vs. a reference built from
  // its own table (deduction, then per-slice sum from explicit lower bounds).
  // Rows whose tax is just the table (no additions, credits, step-downs or dependent rules): those are checked against the
  // reference calculation below; the rest are covered by hand-computed cases in tests/unit/us/state-mechanisms.test.js and state_reference.js.
  const plainRow = (r) => r.credits.length === 0 && r.additions.length === 0 && r.exemptionPhaseOut.kind === 'none' && r.dependentExemption === 0 && r.base.ordinary && !r.federalConformity.standardDeduction && r.seniorExemption.kind === 'none' && r.localTax === 'notModeled';
  const tableStates = Object.entries(t.STATE_RULES).filter(([, r]) => r.tax.kind !== 'none' && plainRow(r));
  // As rows gain credits, exemptions and conformity they leave this plain check for hand-computed cases (state_7d_households.js).
  guard(!(tableStates.length < 1), `expected a table-driven state, found ${tableStates.length}`);
  for (const [code, rule] of tableStates) {
    if (['sc', 'co', 'nc', 'ma', 'wi', 'nj', 'wa'].includes(code)) continue; // hand-written above
    for (const filing of ['single', 'mfj']) {
      const starts = rule.tax.kind === 'graduated' ? rule.tax.columns[filing] : null;
      const ded = rule.standardDeduction[filing] + rule.exemption[filing];
      if (starts) {
        guard(!(starts[0][0] !== 0), `${code} ${filing}: first bracket must start at 0`);
        for (let i = 1; i < starts.length; i++)
          guard(!(!(starts[i][0] > starts[i - 1][0])), `${code} ${filing}: bracket starts not increasing at index ${i}`);
        for (const [, r] of starts) guard(!(!(r >= 0 && r < 0.15)), `${code} ${filing}: implausible rate ${r}`);
      }
      for (const inc of incomes) {
        const taxable = Math.max(0, inc - ded);
        const expected = rule.tax.kind === 'flat' ? taxable * rule.tax.rate : refTax(taxable, starts);
        near(stateTax(code, src({ wages: inc }), filing), expected, 0.01, `${code} ${filing} wages ${inc}`);
      }
    }
  }
  st.stateTax = 'tx';
});

it('state tax: invariants for every state (monotone, no jumps, MFJ vs single, indexing)', async () => {
  const { st, t } = await setup();
  const stateTax = makeStateTax(st, t);
  const yi = 7,
    f = Math.pow(1.03, yi);
  // Invariants for every state (including the hand-written ones): never
  // negative, never falls as income rises, no jumps, marginal rate under 15%,
  // married never owes more than single on the same single-earner income,
  // and the whole schedule scales with inflation indexing.
  for (const code of Object.keys(t.STATE_RULES)) {
    // Rows with deliberate cliffs: NY's recapture steps, an exemption that steps down with income (Maryland), an exemption credit that ends at an income (Oregon),
    // a fixed amount once over a threshold (Ohio's $332, R.C. 5747.02), a deduction cut to $1,000 or $2,000 over $300,000 (Colorado).
    const recaptures =
      t.STATE_RULES[code].additions.some((a) => a.kind === 'benefitRecapture' || a.kind === 'thresholdAmount') ||
      t.STATE_RULES[code].exemptionPhaseOut.kind !== 'none' ||
      t.STATE_RULES[code].standardDeductionPhase.kind === 'limit' ||
      t.STATE_RULES[code].credits.some((cr) => cr.kind === 'exemptionCredits' && cr.phaseOut.reduction >= 100000);
    for (const filing of ['single', 'mfj']) {
      // A refundable per-person credit with no income test (Idaho's food tax credit) pays out at zero income: the tax starts negative.
      const atZero = stateTax(code, src({ wages: 0 }), filing),
        refundsAtZero = atZero < -1e-9;
      let prev = refundsAtZero ? atZero : 0;
      for (let inc = 0; inc <= 1500000; inc += 2500) {
        const tax = stateTax(code, src({ wages: inc }), filing);
        guard(!(tax < -1e-9 && !refundsAtZero), `${code} ${filing} ${inc}: negative tax ${tax}`);
        guard(!(tax < prev - 1e-6), `${code} ${filing} ${inc}: tax fell from ${prev} to ${tax}`);
        // New York's recapture phases the benefit of the lower brackets back in over $50,000 of AGI with the band chosen by taxable
        // income, so its tax has real steps (and marginal rates well above the top rate inside a phase-in); the rest must not jump.
        guard(!(!recaptures && tax - prev > 2500 * 0.15 + 1e-6), `${code} ${filing} ${inc}: jump of ${tax - prev} in one $2,500 step`);
        prev = tax;
      }
    }
    for (const inc of incomes) {
      const single = stateTax(code, src({ wages: inc }), 'single'),
        mfj = stateTax(code, src({ wages: inc }), 'mfj');
      guard(!(mfj > single + 0.01), `${code} wages ${inc}: MFJ tax ${mfj} exceeds single tax ${single}`);
    }
    st.inflation = 3;
    // Indexing is per family; only a row that indexes everything (or nothing) is held to the plain scaling check below. Mixed rows
    // (Washington: deduction indexed, its $1 million tier not) are covered in tests/unit/us/state-mechanisms.test.js.
    const flags = Object.values(t.STATE_RULES[code].indexing);
    if (!flags.every(Boolean) && flags.some(Boolean)) continue;
    // A row with scheduled changes changes its own figures from the scheduled year; its cases are in state_7d_households.js.
    if (t.STATE_RULES[code].schedule.length) continue;
    const indexed = flags.every(Boolean);
    for (const filing of ['single', 'mfj']) {
      for (const inc of [30000, 90000, 250000]) {
        const base = stateTax(code, src({ wages: inc, gains: inc / 5 }), filing, 0);
        // An indexed state's schedule scales with the plan's inflation factor; one that does not index holds still, so the same
        // nominal income owes the same tax whatever the year.
        const later = stateTax(code, src({ wages: indexed ? inc * f : inc, gains: indexed ? (inc / 5) * f : inc / 5 }), filing, yi);
        near(later, indexed ? base * f : base, 1e-6 * f * inc, `${code} ${filing} indexing at wages ${inc}`);
      }
    }
    st.inflation = 0;
  }
  st.stateTax = 'tx';
});
