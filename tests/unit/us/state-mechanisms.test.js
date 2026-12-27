// State income tax mechanisms (US, Batch 7C), each exercised on a synthetic jurisdiction that the test adds to
// STATE_RULES (through withRuleRow), so the arithmetic is isolated from any real state's figures. Every
// expected value is worked by hand in the comment beside it (hand-computed literals, never engine output).
// The real reference states are covered in tests/state_reference.js.
//
// The synthetic row is a flat 10% tax with no deduction; each case switches on one mechanism.
// Converted from tests/state_mechanisms.js (Playwright, one page.evaluate); the old script executed 264 near
// checks, this file asserts the same 264. Each it block sets up its own world, state, inflation and tax year.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { withRuleRow } from '../helpers/rules.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 264;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// Fixed tolerance, as in the old script.
const near = (a, b, label) => {
  c.tick();
  expect.soft(Math.abs(a - b) <= 0.005, label + ': expected ' + b + ', got ' + a).toBe(true);
};

// A fresh world with the closure the old page.evaluate built once: state (inflation 0, stateTax 'zz'), the 2026
// tax year, the synthetic-row builder and runner.
async function setup() {
  const w = await world();
  const { STATE_RULES: R } = await w.load('us/core/tax/state-rules.js');
  const { stateIncomeTax } = await w.load('us/core/tax/state-tax.js');
  const { taxFor, ordinaryTax } = await w.load('us/core/tax/federal-tax.js');
  const { standardDeduction } = await w.load('us/core/tax/federal-rules.js');
  // Each call gets a context built from the store as it is then (the cases change the state code and the tax year).
  const now = await w.ctxBuilder(), live = (fn) => (...a) => fn(now(), ...a);
  const t = { stateIncomeTax: live(stateIncomeTax), taxFor: live(taxFor), ordinaryTax: live(ordinaryTax), standardDeduction: live(standardDeduction) };
  const st = await w.setState();
  w.setTaxYear(2026);
  st.inflation = 0;
  st.stateTax = 'zz';
  const setYear = (y) => w.setTaxYear(y);
  const zero3 = { single: 0, mfj: 0, hoh: 0 };
  const idx = (on, o) => Object.assign({ bracketsIndexed: on, standardDeductionIndexed: on, personalExemptionIndexed: on, creditAmountsIndexed: on, creditThresholdsIndexed: on, retirementExclusionIndexed: on }, o);
  const flat = (rate) => ({ kind: 'flat', rate });
  const mk = (o) => Object.assign({
    name: 'Synthetic', status: 'migrated', sourceKind: 'none', source: null, asOf: null, indexing: idx(false),
    statusAs: { mfj: 'mfj', single: 'single', hoh: 'hoh', qss: 'mfj' }, tax: flat(0.1), additions: [],
    base: { ordinary: true, gainsIncluded: 1, gainsRate: null, gainsDeduction: 0, socialSecurity: 'exempt' },
    standardDeduction: { ...zero3 }, standardDeductionPhase: { kind: 'none' }, exemption: { ...zero3 }, exemptionPhaseOut: { kind: 'none' }, dependentExemption: 0,
    seniorExemption: { kind: 'none' }, federalConformity: { standardDeduction: false, seniorDeduction: false, ageAdditional: false }, schedule: [],
    retirementExclusion: { kind: 'none' }, credits: [], federalTaxSubtraction: 'none', localTax: 'notModeled', notes: '',
  }, o);
  // The compiled row is cached per code, so each case registers a fresh code (withRuleRow allows a code once per world).
  let n = 0;
  const run = (row, sources, filing = 'single', yearIndex = 0) => {
    const code = 'zz' + n++;
    return withRuleRow(R, code, mk(row), () => {
      st.stateTax = code;
      const s = Object.assign({ wages: 0, pension: 0, retirement: 0, gains: 0, taxableSS: 0, ages: [40] }, sources);
      return t.stateIncomeTax(s, filing, yearIndex);
    });
  };
  const kid = (age, o) => Object.assign({ age, student: false, qualifyingChild: true }, o);
  const cols = (v) => ({ single: v, mfj: v, hoh: v });
  const perP = (o) => Object.assign({ kind: 'perPerson', pensionMinAge: 0, traditionalMinAge: 0, applies: { pension: true, traditional: true }, tiers: [[0, null]], reducedBy: 'none', share: null }, o);
  const pen = (a, b) => ({ pension: a + b, pensionA: a, pensionB: b, retirement: 0, retirementA: 0, retirementB: 0 });
  return { w, R, t, st, setYear, zero3, idx, flat, mk, run, kid, cols, perP, pen };
}

it('column, credit, exemption and indexing mechanisms', async () => {
  const { st, zero3, idx, flat, run, kid, cols } = await setup();

  // --- Benefit recapture (NY-style) ------------------------------------------------------------------
  // Brackets: 4% to 10,000, 5% to 20,000, 6% above. Recapture from AGI 12,000 over 4,000 of AGI; bands: below
  // 20,000 taxable the flat 5%, above it 6%; everything at 7% once AGI is over 1,000,000.
  const recap = {
    tax: { kind: 'graduated', columns: { single: [[0, 0.04], [10000, 0.05], [20000, 0.06]], mfj: [[0, 0.04], [10000, 0.05], [20000, 0.06]], hoh: [[0, 0.04], [10000, 0.05], [20000, 0.06]] } },
    additions: [{ kind: 'benefitRecapture', indexed: false, agiStart: 12000, phaseWidth: 4000, flatAbove: 1000000, flatRate: 0.07, tiers: { single: [[0, 0.05], [20000, 0.06]], mfj: [[0, 0.05], [20000, 0.06]], hoh: [[0, 0.05], [20000, 0.06]] } }],
  };
  near(run(recap, { wages: 11000 }), 400 + 5 * 10, 'recapture: AGI under the start owes the plain tax (11,000: 400 + 50)'); // 400 + 1,000 x 5% = 450
  // AGI 15,000: tax 400 + 250 = 650; flat 5% = 750; ratio (15,000 - 12,000) / 4,000 = 0.75 -> 650 + 100 x 0.75 = 725
  near(run(recap, { wages: 15000 }), 725, 'recapture: first band, three quarters phased in');
  // AGI 18,000: tax 400 + 400 = 800; flat 5% = 900; ratio 1 -> 900
  near(run(recap, { wages: 18000 }), 900, 'recapture: first band, fully phased in is the flat rate on everything');
  // AGI 30,000 (taxable 30,000): tax 400 + 500 + 600 = 1,500; band 6% from 20,000 (previous rate 5%): base 0.05 x 20,000 - 900 = 100,
  // incremental (0.06 - 0.05) x 20,000 = 200; ratio (30,000 - 20,000) / 4,000 -> 1; 1,500 + 100 + 200 = 1,800 = 6% x 30,000
  near(run(recap, { wages: 30000 }), 1800, 'recapture: second band, fully phased in is 6% of everything');
  // AGI 21,000 (taxable 21,000): tax 400 + 500 + 60 = 960; ratio (21,000 - 20,000) / 4,000 = 0.25 -> 960 + 100 + 200 x 0.25 = 1,110
  near(run(recap, { wages: 21000 }), 1110, 'recapture: second band, a quarter of the incremental benefit');
  // A deduction lowers taxable income but the AGI that drives the phase-in is before it: AGI 30,000, deduction 10,000
  // -> taxable 20,000 (first band): 900 + (0.05 x 20,000 - 900) = 1,000
  near(run({ ...recap, standardDeduction: cols(10000) }, { wages: 30000 }), 1000, 'recapture: phase-in follows AGI, band follows taxable income');
  near(run(recap, { wages: 2000000 }), 140000, 'recapture: AGI over the flat threshold is 7% of everything');

  // --- AGI step addition (CT-style add-back) -----------------------------------------------------------
  const step = { tax: flat(0.1), additions: [{ kind: 'agiStep', indexed: false, label: 'add-back', tables: cols([[0, 0], [50000, 25], [60000, 50]]) }] };
  near(run(step, { wages: 50000 }), 5000, 'agi step: at the bound is not over it');
  near(run(step, { wages: 55000 }), 5525, 'agi step: 5,500 + 25');
  near(run(step, { wages: 70000 }), 7050, 'agi step: 7,000 + 50');

  // --- Exemption credits with a phase-out (CA-style) ----------------------------------------------------
  const exc = (extra) => Object.assign({
    credits: [{ kind: 'exemptionCredits', label: 'exemption credits', refundable: false, personal: { single: 100, mfj: 200, hoh: 100 }, personalCount: { single: 1, mfj: 2, hoh: 1 }, senior: { age: 65, amount: 100 }, dependent: 300, phaseOut: { start: cols(50000), width: 2500, reduction: 6 } }],
  }, extra);
  near(run(exc(), { wages: 40000, ages: [40] }), 4000 - 100, 'exemption credits: personal only');
  near(run(exc(), { wages: 40000, ages: [66] }), 4000 - 200, 'exemption credits: personal + senior');
  near(run(exc(), { wages: 40000, ages: [40], dependents: [kid(5), kid(20, { qualifyingChild: false })] }), 4000 - 400, 'exemption credits: one qualifying dependent');
  // Federal AGI 60,000: over by 10,000 = 4 steps; two credits (personal + senior) lose 6 x 4 each = 48 -> 200 - 48 = 152
  near(run(exc(), { wages: 60000, ages: [66] }), 6000 - 152, 'exemption credits: phase-out of 6 per 2,500 on each credit');
  near(run(exc(), { wages: 60001, ages: [40] }), 6000.1 - (100 - 6 * 5), 'exemption credits: a partial step counts as a full one (60,001 -> 5 steps)');
  near(run(exc(), { wages: 100000, ages: [40] }), 10000, 'exemption credits: phased out entirely never goes negative (20 steps x 6 = 120 > 100)');
  near(run(exc(), { wages: 40000, ages: [40, 40] }, 'mfj'), 4000 - 200, 'exemption credits: joint personal amount');

  // --- Renter credit ---------------------------------------------------------------------------------------
  const rent = { credits: [{ kind: 'renterCredit', label: 'renter', refundable: false, amount: { single: 60, mfj: 120, hoh: 120 }, agiLimit: cols(50000) }] };
  near(run(rent, { wages: 40000, rent: 12000 }), 4000 - 60, 'renter credit: renter under the limit');
  near(run(rent, { wages: 40000, rent: 0 }), 4000, 'renter credit: an owner gets none');
  near(run(rent, { wages: 50000, rent: 12000 }), 5000 - 60, 'renter credit: at the limit still counts');
  near(run(rent, { wages: 50001, rent: 12000 }), 5000.1, 'renter credit: over the limit loses all of it');
  near(run(rent, { wages: 40000, rent: 12000 }, 'mfj'), 4000 - 120, 'renter credit: joint amount');

  // --- Child credit by age, refundable, with a phase-out (NY-style) --------------------------------------
  const child = { credits: [{ kind: 'childCredit', label: 'child', refundable: true, tiers: [[3, 1000], [16, 500]], phaseOut: { start: cols(75000), width: 1000, per: 16.5 } }] };
  const kids = [kid(2), kid(10), kid(17), kid(4, { qualifyingChild: false })];
  // Under the threshold: 1,000 (age 2) + 500 (age 10); the 17-year-old is over the top tier and the unqualified child is skipped.
  near(run(child, { wages: 40000, dependents: kids }), 4000 - 1500, 'child credit: by age, qualifying children only');
  // Federal AGI 90,000: over by 15,000 = 15 steps x 16.50 = 247.50 off the household total of 1,500 -> 1,252.50
  near(run(child, { wages: 90000, dependents: kids }), 9000 - 1252.5, 'child credit: the phase-out comes off the total');
  // One 500 credit and AGI 100,000 (over by 25,000 = 25 steps = 412.50): 87.50 left; two of them (1,000): 587.50
  near(run(child, { wages: 100000, dependents: [kid(8)] }), 10000 - 87.5, 'child credit: one child');
  near(run(child, { wages: 100000, dependents: [kid(8), kid(9)] }), 10000 - 587.5, 'child credit: two children share one phase-out');
  // Tax 500 on 5,000 of wages, credit 1,500 (refundable): the state tax goes negative.
  near(run(child, { wages: 5000, dependents: kids }), 500 - 1500, 'child credit: refundable credit can take the tax below zero');

  // --- Property tax credit (CT-style) ----------------------------------------------------------------------
  const prop = { credits: [{ kind: 'propertyTaxCredit', label: 'property tax', refundable: false, max: 300, limit: cols(50000), stepWidth: 10000, stepPct: 0.15 }] };
  near(run(prop, { wages: 40000, propertyTax: 5000 }), 4000 - 300, 'property tax credit: capped at the maximum');
  near(run(prop, { wages: 40000, propertyTax: 120 }), 4000 - 120, 'property tax credit: limited to the tax paid');
  // AGI 65,000: over 50,000 by 15,000 = 2 steps -> 70% -> 210
  near(run(prop, { wages: 65000, propertyTax: 5000 }), 6500 - 210, 'property tax credit: 15% off per 10,000 over');
  near(run(prop, { wages: 120000, propertyTax: 5000 }), 12000, 'property tax credit: gone far above the limit');
  near(run({ ...prop, tax: flat(0.001) }, { wages: 40000, propertyTax: 5000 }), 0, 'property tax credit: nonrefundable, the tax stops it at zero'); // tax 40, credit 300 -> 0

  // --- Tax forgiveness (PA-style) -----------------------------------------------------------------------------
  const forgive = { credits: [{ kind: 'taxForgiveness', label: 'forgiveness', refundable: false, limit: { single: 6500, mfj: 13000, hoh: 6500 }, perDependent: 9500, stepWidth: 250, stepPct: 0.1 }] };
  near(run(forgive, { wages: 6500 }), 0, 'forgiveness: at the limit, all of the 650 forgiven');
  // base 7,000: over by 500 = 2 steps -> 80% forgiven: tax 700 x 0.2 = 140
  near(run(forgive, { wages: 7000 }), 140, 'forgiveness: 10% per 250 over');
  near(run(forgive, { wages: 9000 }), 900, 'forgiveness: nothing past ten steps');
  near(run(forgive, { wages: 15000, dependents: [kid(5)] }), 0, 'forgiveness: a dependent adds 9,500 to the limit (16,000)');
  near(run(forgive, { wages: 13000 }, 'mfj'), 0, 'forgiveness: the joint limit');

  // --- AGI step fraction credit (CT personal credit) ----------------------------------------------------------
  const frac = { credits: [{ kind: 'agiStepFraction', label: 'personal credit', refundable: false, tables: cols([[0, 0], [15000, 0.75], [18800, 0.7]]) }] };
  near(run(frac, { wages: 17000 }), 1700 * 0.25, 'step fraction: 75% off at an AGI of 17,000');
  near(run(frac, { wages: 18900 }), 1890 * 0.3, 'step fraction: 70% off over 18,800');
  near(run(frac, { wages: 14000 }), 1400, 'step fraction: nothing at or below the first bound');

  // --- Exemption with an AGI step-down (CT-style) -----------------------------------------------------------------
  const exm = { exemption: cols(15000), exemptionPhaseOut: { kind: 'stepDown', start: cols(30000), step: 1000, width: 1000 } };
  near(run(exm, { wages: 20000 }), 500, 'exemption step-down: full exemption below the start (taxable 5,000)');
  // AGI 33,500: over by 3,500 -> 4 steps -> exemption 11,000 -> taxable 22,500 -> 2,250
  near(run(exm, { wages: 33500 }), 2250, 'exemption step-down: 1,000 per 1,000 over');
  near(run(exm, { wages: 50000 }), 5000, 'exemption step-down: gone entirely');

  // --- Dependent exemption -----------------------------------------------------------------------------------------
  near(run({ dependentExemption: 1000 }, { wages: 30000, dependents: [kid(5), kid(10), kid(17, { qualifyingChild: false })] }), 2800, 'dependent exemption: 1,000 per qualifying child (taxable 28,000)');

  // --- Social Security tested on AGI (CT-style) ----------------------------------------------------------------------
  const ssTest = { base: { ordinary: true, gainsIncluded: 1, gainsRate: null, gainsDeduction: 0, socialSecurity: { kind: 'agiTested', exemptBelow: cols(75000), taxedShareOfBenefits: 0.25 } } };
  // AGI 40,000 + 20,000 taxable SS = 60,000 < 75,000: all 20,000 subtracted -> taxable 40,000 -> 4,000
  near(run(ssTest, { wages: 40000, taxableSS: 20000, ssBenefits: 30000 }), 4000, 'Social Security test: exempt under the AGI');
  // AGI 90,000 >= 75,000: taxed amount = min(20,000, 25% x 30,000) = 7,500; subtraction 12,500 -> 77,500 -> 7,750
  near(run(ssTest, { wages: 70000, taxableSS: 20000, ssBenefits: 30000 }), 7750, 'Social Security test: over the AGI, 25% of benefits taxed');
  // AGI 78,000 (75,000 + 3,000 taxable): min(3,000, 25% x 30,000) = 3,000 is taxed, so nothing is subtracted -> 7,800
  near(run(ssTest, { wages: 75000, taxableSS: 3000, ssBenefits: 30000 }), 7800, 'Social Security test: never more than the federally taxable part is taxed');

  // --- Per-person retirement exclusion (NY / PA style) ----------------------------------------------------------------
  const per = { retirementExclusion: { kind: 'perPerson', pensionMinAge: 0, traditionalMinAge: 59.5, applies: { pension: true, traditional: true }, tiers: [[0, 20000]], reducedBy: 'none', share: null } };
  // A (62): pension 10,000 + traditional 15,000 = 25,000 -> 20,000 cap; B (50): pension 5,000 (pensions from age 0), traditional 12,000 excluded
  // only from 59.5 -> 0. Exclusion 25,000; base 15,000 + 27,000 = 42,000 -> 17,000 -> 1,700
  const two = { pension: 15000, retirement: 27000, ages: [62, 50], pensionA: 10000, pensionB: 5000, retirementA: 15000, retirementB: 12000 };
  near(run(per, two, 'mfj'), 1700, 'per person: each filer capped and age-tested on their own');
  // No cap: A excludes 25,000, B 5,000 -> taxable 42,000 - 30,000 = 12,000 -> 1,200
  near(run({ retirementExclusion: { kind: 'perPerson', pensionMinAge: 0, traditionalMinAge: 59.5, applies: { pension: true, traditional: true }, tiers: [[0, null]], reducedBy: 'none', share: null } }, two, 'mfj'), 1200, 'per person: no cap');
  // B absent (age null): only A's 20,000 is excluded -> 42,000 - 20,000 = 22,000 -> 2,200
  near(run(per, { ...two, ages: [62, null] }, 'mfj'), 2200, 'per person: a missing partner is skipped');

  // --- Retirement share by AGI (CT-style) ------------------------------------------------------------------------------
  const phased = { retirementExclusion: { kind: 'agiPhasedShare', inclusive: true, tables: cols([[0, 1], [75000, 0.85], [100000, 0]]) } };
  near(run(phased, { retirement: 50000, wages: 20000 }), 2000, 'AGI-phased share: all excluded under the first bound (taxable 20,000)');
  // AGI 75,000 exactly (inclusive): 85% of 50,000 = 42,500 excluded -> 32,500 -> 3,250
  near(run(phased, { retirement: 50000, wages: 25000 }), 3250, 'AGI-phased share: at the bound the lower share applies');
  near(run(phased, { retirement: 50000, wages: 60000 }), 11000, 'AGI-phased share: none at 110,000 (taxable 110,000)');

  // --- Status columns and indexing ----------------------------------------------------------------------------------------
  const own = { standardDeduction: { single: 1000, mfj: 3000, hoh: 2000 }, exemption: cols(0), statusAs: { mfj: 'mfj', single: 'single', hoh: 'hoh', qss: 'mfj' } };
  near(run(own, { wages: 10000 }, 'single'), 900, 'columns: single');
  near(run(own, { wages: 10000 }, 'hoh'), 800, 'columns: its own head-of-household column');
  near(run(own, { wages: 10000 }, 'qss'), 700, 'columns: qualifying surviving spouse reads the joint column');
  near(run({ ...own, statusAs: { mfj: 'mfj', single: 'single', hoh: 'single', qss: 'single' } }, { wages: 10000 }, 'hoh'), 900, 'columns: a state that reads head of household as single');
  st.inflation = 3;
  const f10 = Math.pow(1.03, 10);
  near(run({ ...own, indexing: idx(false) }, { wages: 10000 }, 'single', 10), 900, 'indexing off: the deduction stays nominal');
  near(run({ ...own, indexing: idx(true) }, { wages: 10000 * f10 }, 'single', 10), (10000 * f10 - 1000 * f10) * 0.1, 'indexing on: the deduction follows inflation');
  // Families are independent: brackets fixed, standard deduction indexed (Washington's shape). Brackets 10% to 10,000 then 20%;
  // wages 20,000, deduction 1,000 x 1.3439 = 1,343.92 -> taxable 18,656.08 -> 1,000 + 8,656.08 x 20% = 2,731.22
  const mixed = { tax: { kind: 'graduated', columns: { single: [[0, 0.1], [10000, 0.2]], mfj: [[0, 0.1], [10000, 0.2]], hoh: [[0, 0.1], [10000, 0.2]] } }, standardDeduction: { single: 1000, mfj: 1000, hoh: 1000 } };
  near(run({ ...mixed, indexing: idx(true, { bracketsIndexed: false }) }, { wages: 20000 }, 'single', 10), 1000 + (20000 - 1000 * f10 - 10000) * 0.2, 'indexing: brackets fixed, deduction indexed');
  near(run({ ...mixed, indexing: idx(false, { standardDeductionIndexed: true }) }, { wages: 20000 }, 'single', 10), 1000 + (20000 - 1000 * f10 - 10000) * 0.2, 'indexing: only the deduction flag set');
  near(run({ ...mixed, indexing: idx(true, { standardDeductionIndexed: false }) }, { wages: 20000 * f10 }, 'single', 10), 0.1 * 10000 * f10 + 0.2 * (20000 * f10 - 1000 - 10000 * f10), 'indexing: brackets indexed, deduction fixed');
  // A threshold addition has its own flag: 5% over 10,000 on 20,000 of income at year 10 -> fixed: 500; indexed: (20,000 - 13,439.16) x 5%
  const sur = (indexed) => ({ additions: [{ kind: 'threshold', threshold: 10000, rate: 0.05, indexed }] });
  near(run({ ...sur(false), indexing: idx(true) }, { wages: 20000 }, 'single', 10), 2000 + 500, 'addition fixed: the threshold does not index');
  near(run({ ...sur(true), indexing: idx(false) }, { wages: 20000 }, 'single', 10), 2000 + (20000 - 10000 * f10) * 0.05, 'addition indexed: the threshold follows inflation');
  // A status with its own credit threshold: the child credit reads `qss` (75,000) not the joint 110,000 column
  const kid1 = [kid(8)];
  const qssCredit = { standardDeduction: { single: 0, mfj: 0, hoh: 0 }, statusAs: { mfj: 'mfj', single: 'single', hoh: 'hoh', qss: 'mfj' }, credits: [{ kind: 'childCredit', label: 'child', refundable: true, tiers: [[16, 500]], phaseOut: { start: { single: 75000, mfj: 110000, hoh: 75000, qss: 75000 }, width: 1000, per: 16.5 } }] };
  near(run(qssCredit, { wages: 90000, dependents: kid1 }, 'qss'), 9000 - (500 - 15 * 16.5), 'child credit: a status with its own threshold (qss 75,000)');
  near(run(qssCredit, { wages: 90000, dependents: kid1 }, 'mfj'), 9000 - 500, 'child credit: joint 110,000 still applies to joint filers');
  st.inflation = 0;
});

it('7D mechanisms (commit A): schedules, deduction phases, per-person exclusions, conformity, senior and threshold rows, taxFor benefits', async () => {
  const { R, st, t, setYear, idx, flat, mk, run, kid, cols, perP } = await setup();


  // --- Mechanism 1: scheduled changes ------------------------------------------------------------------
  // Base: 10% and a 1,000 deduction. From 2028 (year index 2): 8% and a 2,000 deduction. Wages 20,000.
  const sched1 = { standardDeduction: cols(1000), schedule: [{ fromYear: 2028, tax: flat(0.08), standardDeduction: cols(2000) }] };
  near(run(sched1, { wages: 20000 }, 'single', 0), 1900, 'schedule: before the change (20,000 - 1,000) x 10%');
  near(run(sched1, { wages: 20000 }, 'single', 1), 1900, 'schedule: the year before the change');
  near(run(sched1, { wages: 20000 }, 'single', 2), 1440, 'schedule: the change year (20,000 - 2,000) x 8%');
  near(run(sched1, { wages: 20000 }, 'single', 5), 1440, 'schedule: later years keep the latest variant');
  // A later variant on top of an earlier one: 2030 goes to 5% and keeps the 2028 deduction (a variant replaces only what it lists).
  const sched2 = { standardDeduction: cols(1000), schedule: [{ fromYear: 2028, standardDeduction: cols(2000) }, { fromYear: 2030, tax: flat(0.05) }] };
  near(run(sched2, { wages: 20000 }, 'single', 3), 1800, 'schedule: before the 2030 variant only the 2028 one applies');
  near(run(sched2, { wages: 20000 }, 'single', 4), 900, 'schedule: a later variant builds on the earlier one (2030: 5% and the 2028 deduction)');
  // Indexing: 3% a year. The deduction is indexed. The 2028 variant states 2,000 as 2028 dollars, so in 2028 it is exactly 2,000
  // (not 2,000 x 1.03^2), and it grows from there: 2030 is 2,000 x 1.03^2 = 2,121.80.
  st.inflation = 3;
  const sched3 = { indexing: idx(false, { standardDeductionIndexed: true }), standardDeduction: cols(1000), schedule: [{ fromYear: 2028, standardDeduction: cols(2000) }] };
  near(run(sched3, { wages: 20000 }, 'single', 1), 1897, 'schedule indexing: before the variant, 1,000 x 1.03 = 1,030');
  near(run(sched3, { wages: 20000 }, 'single', 2), 1800, 'schedule indexing: statutory 2,000 in its own year');
  near(run(sched3, { wages: 20000 }, 'single', 4), 1787.82, 'schedule indexing: 2,000 x 1.0609 two years on');
  // A variant that overrides only the rate leaves the deduction on the plan-start index: 1,000 x 1.03^4 = 1,125.50881 in 2030.
  const sched4 = { indexing: idx(false, { standardDeductionIndexed: true }), standardDeduction: cols(1000), schedule: [{ fromYear: 2028, tax: flat(0.08) }] };
  near(run(sched4, { wages: 20000 }, 'single', 4), 1509.9592952, 'schedule indexing: a rate-only variant does not rebase the deduction');
  st.inflation = 0;
  // A variant dated in the past (before the plan year) applies from year 0: pin the clock to 2029.
  setYear(2029);
  near(run(sched1, { wages: 20000 }, 'single', 0), 1440, 'schedule: a variant already in force at plan start');
  setYear(2026);

  // --- Mechanism 2: a standard deduction that steps down or phases out with AGI ----------------------------------
  const stepDown = { standardDeduction: cols(3000), standardDeductionPhase: { kind: 'stepDown', columns: { single: { start: 25999, width: 500, step: 25, floor: 2500 }, mfj: { start: 25999, width: 500, step: 25, floor: 2500 }, hoh: { start: 25999, width: 500, step: 25, floor: 2500 } } } };
  near(run(stepDown, { wages: 25999 }), 2299.9, 'step-down: at the start nothing is lost (25,999 - 3,000)');
  near(run(stepDown, { wages: 26000 }), 2302.5, 'step-down: one dollar over is one step of 25 (26,000 - 2,975)');
  near(run(stepDown, { wages: 26499 }), 2352.4, 'step-down: still one step at 500 over');
  near(run(stepDown, { wages: 26500 }), 2355, 'step-down: two steps at 501 over (26,500 - 2,950)');
  near(run(stepDown, { wages: 40000 }), 3750, 'step-down: held at the floor (40,000 - 2,500)');
  const linear = { standardDeduction: cols(15000), standardDeductionPhase: { kind: 'linear', columns: { single: { start: 40000, end: 95000, floor: 0 }, mfj: { start: 40000, end: 95000, floor: 0 }, hoh: { start: 40000, end: 95000, floor: 0 } } } };
  near(run(linear, { wages: 40000 }), 2500, 'linear: at the start the full deduction');
  near(run(linear, { wages: 67500 }), 6000, 'linear: half way, half the deduction (67,500 - 7,500)');
  near(run(linear, { wages: 95000 }), 9500, 'linear: at the end, the floor (0)');
  near(run(linear, { wages: 120000 }), 12000, 'linear: beyond the end stays at the floor');
  const linearFloor = { standardDeduction: cols(15000), standardDeductionPhase: { kind: 'linear', columns: { single: { start: 40000, end: 95000, floor: 3000 }, mfj: { start: 40000, end: 95000, floor: 3000 }, hoh: { start: 40000, end: 95000, floor: 3000 } } } };
  near(run(linearFloor, { wages: 95000 }), 9200, 'linear: a floor above zero holds (95,000 - 3,000)');

  // --- Mechanism 3: age-tiered per-person caps ---------------------------------------------------------------------
  const tiered = { retirementExclusion: perP({ tiers: [[55, 20000], [65, 24000]] }) };
  const pen = (a, b) => ({ pension: a + b, pensionA: a, pensionB: b, retirement: 0, retirementA: 0, retirementB: 0 });
  near(run(tiered, { ...pen(30000, 15000), ages: [66, 58] }, 'mfj'), 600, 'tiers: A at the 65 tier (24,000 of 30,000), B at the 55 tier (all 15,000): 45,000 - 39,000');
  near(run(tiered, { ...pen(30000, 15000), ages: [66, 50] }, 'mfj'), 2100, 'tiers: B under the first tier gets nothing: 45,000 - 24,000');
  near(run(tiered, { ...pen(30000, 15000), ages: [54, 54] }, 'mfj'), 4500, 'tiers: both under the first tier');
  near(run(tiered, { ...pen(30000, 0), ages: [65] }), 600, 'tiers: exactly 65 reaches the top tier');
  near(run(tiered, { ...pen(30000, 0), ages: [64.9] }), 1000, 'tiers: just under 65 is the 20,000 tier');

  // --- Mechanism 4: which buckets qualify ------------------------------------------------------------------------------
  const mix = { pension: 10000, pensionA: 10000, pensionB: 0, retirement: 6000, retirementA: 6000, retirementB: 0, ages: [70] };
  near(run({ retirementExclusion: perP({ applies: { pension: true, traditional: false } }) }, mix), 600, 'applies: pension only excludes 10,000 of 16,000');
  near(run({ retirementExclusion: perP({ applies: { pension: false, traditional: true } }) }, mix), 1000, 'applies: traditional only excludes 6,000 of 16,000');
  near(run({ retirementExclusion: perP({ pensionMinAge: 60, traditionalMinAge: 65 }) }, { ...mix, ages: [62] }), 600, 'applies: bucket minimum ages still gate each bucket (62: pension yes, traditional no)');
  // --- Mechanism 4b (7O O3): employer-plan money drawn after retirement is excluded at any age ---------------------------
  // Flat 10%, traditional from 59.5. retirement401kA is the part of A's traditional draw that came from a 401(k) of a filer who has stopped working.
  const emp = { retirementExclusion: perP({ traditionalMinAge: 59.5, applies: { pension: true, traditional: true, employerPlanAfterRetirement: true } }) };
  const trad = (a, a401, b = 0, b401 = 0) => ({ retirement: a + b, retirementA: a, retirementB: b, retirement401kA: a401, retirement401kB: b401, pension: 0, pensionA: 0, pensionB: 0 });
  near(run(emp, { ...trad(40000, 30000), ages: [52] }), 1000, 'employer plan: 30,000 of 40,000 is 401(k) at 52, the other 10,000 is taxed');
  near(run(emp, { ...trad(40000, 0), ages: [52] }), 4000, 'employer plan: no 401(k) money, an IRA draw at 52 is all taxed');
  near(run(emp, { ...trad(20000, 30000), ages: [52] }), 0, 'employer plan: the 401(k) part is capped at the draw');
  near(run(emp, { ...trad(40000, 0), ages: [60] }), 0, 'employer plan: from 59.5 everything is excluded as before');
  near(run(emp, { ...trad(20000, 10000, 20000, 0), ages: [52, 61] }, 'mfj'), 1000, 'employer plan, joint: A (52) taxed on 10,000 of IRA money, B (61) all excluded');
  near(run(emp, { ...trad(20000, 10000, 20000, 20000), ages: [52, 50] }, 'mfj'), 1000, 'employer plan, joint: both under 59.5, B all 401(k): only 10,000 of A is taxed');
  near(run({ retirementExclusion: perP({ traditionalMinAge: 59.5 }) }, { ...trad(40000, 30000), ages: [52] }), 4000, 'without the option the 401(k) part is taxed like any traditional draw at 52');
  near(run(emp, { ...trad(40000, 40000), pension: 5000, pensionA: 5000, ages: [52] }), 0, 'employer plan: a pension is excluded and so is the 401(k) draw');
  // --- Mechanism 4b2: only employer-plan money qualifies, never an IRA (Rhode Island, PUB 2026-01) ----------------------
  // Flat 10%, pension and traditional from 67, cap 50,000 per filer. retirement401kA is the 401(k) part of A's traditional draw.
  const planOnly = { retirementExclusion: perP({ pensionMinAge: 67, traditionalMinAge: 67, applies: { pension: true, traditional: true, employerPlanOnly: true }, tiers: [[0, 50000]] }) };
  near(run(planOnly, { ...trad(40000, 0), ages: [70] }), 4000, 'plan only: an IRA draw at 70 is all taxed (10% x 40,000)');
  near(run(planOnly, { ...trad(40000, 30000), ages: [70] }), 1000, 'plan only: 30,000 of 40,000 is 401(k): 10% x 10,000');
  near(run(planOnly, { ...trad(40000, 50000), ages: [70] }), 0, 'plan only: the 401(k) part is capped at the draw (40,000 excluded)');
  near(run(planOnly, { ...trad(40000, 40000), ages: [66] }), 4000, 'plan only: under 67 even 401(k) money is taxed');
  near(run(planOnly, { ...trad(40000, 10000), pension: 30000, pensionA: 30000, ages: [70] }), 3000, 'plan only: pension 30,000 + 401(k) 10,000 excluded of 70,000: 10% x 30,000');
  near(run(planOnly, { ...trad(40000, 40000), pension: 30000, pensionA: 30000, ages: [70] }), 2000, 'plan only: pension + 401(k) 70,000 capped at 50,000: 10% x 20,000');
  near(run(planOnly, { ...trad(20000, 20000, 20000, 0), ages: [70, 68] }, 'mfj'), 2000, 'plan only, joint: A 401(k) 20,000 excluded, B IRA 20,000 taxed: 10% x 20,000');
  near(run({ retirementExclusion: perP({ pensionMinAge: 67, traditionalMinAge: 67, tiers: [[0, 50000]] }) }, { ...trad(40000, 0), ages: [70] }), 0, 'without the option an IRA draw at 70 is excluded as before');

  // --- Mechanism 4c (7O follow-up F1): a phase-out as a share of the whole credit ------------------------------
  // Flat 10% tax. Credit 1,000 per child of five or younger, refundable; start 20,000; the share is (income - 20,000) / 4,000.
  const shareRow = (round) => ({ credits: [{ kind: 'childCredit', label: 'c', refundable: true, tiers: [[5, 1000]], phaseOut: { start: cols(20000), share: { width: 4000, round } } }] });
  near(run(shareRow(2), { wages: 20000, dependents: [kid(3), kid(3)] }), 2000 - 2000, 'share: at the start the credit is whole (tax 2,000 less 2,000)');
  near(run(shareRow(2), { wages: 21000, dependents: [kid(3), kid(3)] }), 2100 - 1500, 'share: 1,000 / 4,000 = 0.25; 2,000 x 0.75 = 1,500');
  near(run(shareRow(2), { wages: 21500, dependents: [kid(3), kid(3)] }), 2150 - 1240, 'share rounded: 1,500 / 4,000 = 0.375 rounds to 0.38; 2,000 x 0.62 = 1,240');
  near(run(shareRow(undefined), { wages: 21500, dependents: [kid(3), kid(3)] }), 2150 - 1250, 'share not rounded: 2,000 x 0.625 = 1,250');
  near(run(shareRow(2), { wages: 24000, dependents: [kid(3), kid(3)] }), 2400, 'share: 4,000 / 4,000 = 1; nothing left');
  near(run(shareRow(2), { wages: 21000, dependents: [kid(3), kid(3), kid(3)] }), 2100 - 2250, 'share: three children, 3,000 x 0.75 = 2,250');
  near(run({ credits: [{ kind: 'childCredit', label: 'c', refundable: true, tiers: [[5, 1000]], maxChildren: 2, phaseOut: { start: cols(20000), share: { width: 4000, round: 2 } } }] }, { wages: 21000, dependents: [kid(3), kid(3), kid(3)] }), 2100 - 1500, 'share with maxChildren 2: the cap comes first, 2,000 x 0.75');

  // --- Mechanism 4d (7O follow-up F2): the cut comes off each child, floored at zero --------------------------------
  // Tiers 1,000 (age 5 or younger) and 500 (age 6 to 10); a cut of 600 (60 steps of 10 over the start of 20,000, width 1,000).
  const perKid = (extra) => ({ credits: [{ kind: 'childCredit', label: 'c', refundable: true, tiers: [[5, 1000], [10, 500]], phaseOut: Object.assign({ start: cols(20000), width: 1000, per: 10, perChild: true }, extra) }] });
  near(run(perKid(), { wages: 80000, dependents: [kid(3), kid(8)] }), 8000 - 400, 'perChild: the cut of 600 takes 600 off the 1,000 child (400) and all of the 500 child (0)');
  near(run({ credits: [{ kind: 'childCredit', label: 'c', refundable: true, tiers: [[5, 1000], [10, 500]], phaseOut: { start: cols(20000), width: 1000, per: 10 } }] }, { wages: 80000, dependents: [kid(3), kid(8)] }), 8000 - 900, 'without perChild the same cut is taken once from the total (1,500 - 600 = 900)');
  near(run(perKid({ width: undefined, per: undefined, rate: 0.1 }), { wages: 28000, dependents: [kid(3), kid(8)] }), 2800 - 200, 'perChild with a straight line: 0.1 x 8,000 = 800 cut: 200 + 0');


  // --- Mechanism 5: a cap shared with Social Security (a per-person bucket) ----------------------------------------------
  const co = { base: { ordinary: true, gainsIncluded: 1, gainsRate: null, gainsDeduction: 0, socialSecurity: { kind: 'subtraction', seniorAge: 65, belowSeniorCap: 20000 } }, retirementExclusion: perP({ tiers: [[55, 20000], [65, 24000]], reducedBy: 'socialSecuritySubtracted' }) };
  const coSrc = (ss) => ({ ...pen(20000, 0), taxableSS: ss, taxableSSA: ss, taxableSSB: 0, ssBenefits: ss, ssBenefitsA: ss, ages: [70] });
  // Taxable Social Security 10,000 (subtracted in full at 70): room 24,000 - 10,000 = 14,000 of the 20,000 pension.
  // Base 20,000 + 10,000 = 30,000; minus 10,000 and 14,000 = 6,000.
  near(run(co, coSrc(10000)), 600, 'shared cap: benefits 10,000 leave room for 14,000 of pension');
  near(run(co, coSrc(20000)), 1600, 'shared cap: benefits 20,000 leave room for 4,000 (40,000 - 20,000 - 4,000)');
  near(run(co, coSrc(24000)), 2000, 'shared cap: benefits at the cap leave no room (44,000 - 24,000)');
  near(run(co, coSrc(30000)), 2000, 'shared cap: benefits above the cap leave no room (50,000 - 30,000)');
  near(run(co, coSrc(0)), 0, 'shared cap: no benefits, the 20,000 pension is under the 24,000 cap');
  // A couple: A has all the Social Security (20,000), so A has 4,000 of room; B has the full 24,000 for 20,000 of pension.
  near(run(co, { ...pen(20000, 20000), taxableSS: 20000, taxableSSA: 20000, taxableSSB: 0, ssBenefits: 20000, ssBenefitsA: 20000, ssBenefitsB: 0, ages: [70, 70] }, 'mfj'), 1600, 'shared cap: the cap is each person\'s own (60,000 - 20,000 - 4,000 - 20,000 = 16,000)');
  // Maine-style: reduced by all benefits received, taxable or not (Social Security itself exempt here).
  const me = { retirementExclusion: perP({ tiers: [[0, 30000]], reducedBy: 'benefitsReceived' }) };
  near(run(me, { ...pen(25000, 0), ssBenefits: 10000, ssBenefitsA: 10000, ages: [70] }), 500, 'benefits received: 30,000 - 10,000 = 20,000 excluded of 25,000');
  near(run(me, { ...pen(25000, 0), ssBenefits: 40000, ssBenefitsA: 40000, ages: [70] }), 2500, 'benefits received: benefits over the cap leave no exclusion');
  near(run(me, { ...pen(25000, 0), ssBenefits: 40000, ssBenefitsA: 0, ssBenefitsB: 40000, ages: [70] }), 0, 'benefits received: the other partner\'s benefits do not reduce this cap (25,000 excluded)');

  // --- Mechanism 6: the cap and an AGI share together ---------------------------------------------------------------------
  const shareTable = cols([[0, 1], [50000, 0.5], [100000, 0]]);
  const capShare = (inclusive) => ({ retirementExclusion: perP({ tiers: [[0, 20000]], share: { inclusive, tables: shareTable } }) });
  near(run(capShare(false), { ...pen(30000, 0), wages: 20000, ages: [70] }), 3000, 'cap x share: AGI 50,000 is not over the step, share 1: 20,000 excluded');
  near(run(capShare(false), { ...pen(30000, 0), wages: 20001, ages: [70] }), 4000.1, 'cap x share: AGI 50,001 is in the 50% step: 10,000 excluded');
  near(run(capShare(true), { ...pen(30000, 0), wages: 20000, ages: [70] }), 4000, 'cap x share: an inclusive table steps at 50,000');
  near(run(capShare(false), { ...pen(30000, 0), wages: 80000, ages: [70] }), 11000, 'cap x share: AGI 110,000 is past the last step, nothing excluded');

  // --- Mechanism 8: the federal standard deduction as the state deduction ---------------------------------------------------------
  const conform = (o) => ({ federalConformity: { standardDeduction: true, seniorDeduction: false, ageAdditional: false, ...o } });
  near(t.standardDeduction('single', 0, []), 16100, 'the federal helper: single 2026 standard deduction');
  near(run(conform(), { wages: 50000, ages: [40] }), 3390, 'conformity: (50,000 - 16,100) x 10%');
  near(run(conform(), { wages: 50000, ages: [66] }), 3390, 'conformity: without the 65+ add-on, an older filer gets the base only');
  near(run(conform({ ageAdditional: true }), { wages: 50000, ages: [66] }), 3185, 'conformity: with the add-on 16,100 + 2,050');
  near(run(conform({ ageAdditional: true, seniorDeduction: true }), { wages: 50000, ages: [66] }), 2585, 'conformity: and the senior deduction 6,000 (2026)');
  near(run(conform({ ageAdditional: true, seniorDeduction: true }), { wages: 80000, ages: [66, 66] }, 'mfj'), 3250, 'conformity: a senior couple, 32,200 + 2 x 1,650 + 2 x 6,000');
  near(run(conform(), { wages: 50000, ages: [40] }, 'hoh'), 2585, 'conformity: head of household reads 24,150');
  setYear(2029);
  near(run(conform({ ageAdditional: true, seniorDeduction: true }), { wages: 50000, ages: [66] }), 3130, 'conformity: the senior deduction ends after 2028 (a plan from 2029 reads the 2027 figures: 50,000 - 16,600 - 2,100)');
  setYear(2026);

  // --- Mechanism 10: senior exemption and an AGI-tiered dependent exemption ---------------------------------------------------------
  const senior = (phaseOut) => ({ seniorExemption: { kind: 'perSenior', age: 65, amount: 1000, phaseOut } });
  near(run(senior(null), { wages: 50000, ages: [66, 67] }, 'mfj'), 4800, 'senior exemption: two seniors, 50,000 - 2,000');
  near(run(senior(null), { wages: 50000, ages: [66, 60] }, 'mfj'), 4900, 'senior exemption: one senior');
  near(run(senior({ start: cols(40000), rate: 0.5 }), { wages: 50000, ages: [66] }), 5000, 'senior exemption: phased out entirely (1,000 - 0.5 x 10,000 < 0)');
  near(run(senior({ start: cols(40000), rate: 0.5 }), { wages: 41000, ages: [66] }), 4050, 'senior exemption: 1,000 - 500 = 500 left');
  near(run(senior({ start: cols(40000), rate: 0.5 }), { wages: 41000, ages: [66, 66] }, 'mfj'), 4000, 'senior exemption: each senior loses the same 500');
  const tiers3 = { dependentExemption: { kind: 'agiTiered', tables: cols([[0, 1000], [50000, 500], [100000, 300]]) } };
  const kids2 = [kid(5), kid(8), kid(20, { qualifyingChild: false })];
  near(run(tiers3, { wages: 40000, dependents: kids2 }), 3800, 'tiered dependents: two qualifying children at 1,000 (40,000 - 2,000)');
  near(run(tiers3, { wages: 50000, dependents: kids2 }), 4800, 'tiered dependents: AGI at the step is still the first tier');
  near(run(tiers3, { wages: 50001, dependents: kids2 }), 4900.1, 'tiered dependents: one dollar over drops to 500 each');
  near(run(tiers3, { wages: 120000, dependents: kids2 }), 11940, 'tiered dependents: 300 each (120,000 - 600)');
  near(run(tiers3, { wages: 120000 }), 12000, 'tiered dependents: no children, no exemption');

  // --- Mechanism 14: an addition with a threshold per filing column --------------------------------------------------------------------
  const surtax = { additions: [{ kind: 'threshold', indexed: false, threshold: { single: 50000, mfj: 100000, hoh: 75000 }, rate: 0.05 }] };
  near(run(surtax, { wages: 120000 }, 'single'), 15500, 'threshold per column: single 12,000 + 70,000 x 5%');
  near(run(surtax, { wages: 120000, ages: [40, 40] }, 'mfj'), 13000, 'threshold per column: joint 12,000 + 20,000 x 5%');
  near(run(surtax, { wages: 120000 }, 'hoh'), 14250, 'threshold per column: head of household 12,000 + 45,000 x 5%');

  // --- Mechanism 15 through taxFor: each partner's own benefits reach the state ------------------------------------------------
  // A cap of 30,000 reduced by the filer's own benefits. A (70) has the pension 25,000; B (68) has none. The state tax is the
  // difference from Texas (the federal part is identical).
  withRuleRow(R, 'zzb', mk({ retirementExclusion: perP({ tiers: [[0, 30000]], reducedBy: 'benefitsReceived' }) }), () => {
    const bp = (o) => Object.assign({ year: 0, filing: 'mfj', singlePerson: false, otherA: 25000, otherB: 0, wageA: 0, wageB: 0, pensionA: 25000, pensionB: 0, rmdA: 0, rmdB: 0, ssA: 0, ssB: 0, ageA: 70, ageB: 68, invOrd: 0, invQual: 0, propertyTax: 0, mortgageInterest: 0, dependents: [] }, o);
    const stateOnly = (p) => { st.stateTax = 'zzb'; const a = t.taxFor(p, 0, 0); st.stateTax = 'tx'; return a - t.taxFor(p, 0, 0); };
    near(stateOnly(bp({ ssA: 12000 })), 700, 'taxFor, joint: A\'s own benefits 12,000 leave 18,000 excluded of 25,000');
    near(stateOnly(bp({ ssB: 12000 })), 0, 'taxFor, joint: B\'s benefits do not reduce A\'s cap (25,000 excluded)');
    near(stateOnly(bp({ filing: 'single', ssA: 12000 })), 700, 'taxFor, two returns: A\'s return reads A\'s benefits');
    near(stateOnly(bp({ filing: 'single', ssB: 12000 })), 0, 'taxFor, two returns: B\'s benefits stay on B\'s return');
    near(stateOnly(bp({ filing: 'single', singlePerson: true, ageB: null, ssA: 12000 })), 700, 'taxFor, one person: reads A\'s benefits');
  });
});

it('7D mechanisms (commit B): Social Security rules, income-tested credits, gains shapes, local and lagged federal tax', async () => {
  const { R, st, t, zero3, idx, flat, mk, run, kid, cols, perP, pen } = await setup();
  let n = 0;

  const pf = (o) => Object.assign({ year: 0, filing: 'mfj', singlePerson: false, otherA: 0, otherB: 0, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, ssA: 0, ssB: 0, ageA: 50, ageB: 48, invOrd: 0, invQual: 0, propertyTax: 0, mortgageInterest: 0, dependents: [] }, o);
  const baseWith = (ss, o) => ({ ordinary: true, gainsIncluded: 1, gainsRate: null, gainsDeduction: 0, socialSecurity: ss, ...o });
  const ssSrc = (o) => ({ pension: 20000, pensionA: 20000, taxableSS: 30000, taxableSSA: 30000, ssBenefits: 30000, ssBenefitsA: 30000, ages: [70], ...o });

  // --- Mechanism 9: age and AGI tiers (Colorado-style) ---------------------------------------------------------------------
  const ssT = { base: baseWith({ kind: 'ageAgiTiered', tiers: [{ minAge: 55, agiLimit: cols(75000), capOverLimit: 20000 }, { minAge: 65, agiLimit: null, capOverLimit: 0 }] }) };
  near(run(ssT, ssSrc({})), 2000, 'ss tiers: 65+ subtract all (50,000 - 30,000)');
  near(run(ssT, ssSrc({ ages: [60] })), 2000, 'ss tiers: 55-64 under the AGI limit subtract all');
  near(run(ssT, ssSrc({ ages: [60], wages: 25000 })), 4500, 'ss tiers: AGI exactly at the limit (75,000) still subtracts all');
  near(run(ssT, ssSrc({ ages: [60], wages: 25001 })), 5500.1, 'ss tiers: one dollar over the limit caps the subtraction at 20,000 (75,001 - 20,000)');
  near(run(ssT, ssSrc({ ages: [60], wages: 40000 })), 7000, 'ss tiers: well over the limit, capped at 20,000 (90,000 - 20,000)');
  near(run(ssT, ssSrc({ ages: [50] })), 5000, 'ss tiers: under the first tier subtract nothing');
  // A couple: A (66) has 5,000 of taxable benefits, B (58) 25,000. Federal AGI 100,000 is over B's limit (mfj 95,000), so B is capped at 20,000;
  // A has no limit: 25,000 subtracted, 100,000 - 25,000 = 75,000.
  const ssTj = { base: baseWith({ kind: 'ageAgiTiered', tiers: [{ minAge: 55, agiLimit: cols(95000), capOverLimit: 20000 }, { minAge: 65, agiLimit: null, capOverLimit: 0 }] }) };
  near(run(ssTj, { wages: 50000, pension: 20000, taxableSS: 30000, taxableSSA: 5000, taxableSSB: 25000, ages: [66, 58] }, 'mfj'), 7500, 'ss tiers: each filer reads their own age and benefits');
  near(run(ssTj, { wages: 40000, pension: 20000, taxableSS: 30000, taxableSSA: 5000, taxableSSB: 25000, ages: [66, 58] }, 'mfj'), 6000, 'ss tiers: AGI 90,000 under B\'s limit, all 30,000 subtracted (90,000 - 30,000 = 60,000... 5,000 + 25,000)');
  const shareT = { base: baseWith({ kind: 'agiShare', inclusive: false, tables: cols([[0, 1], [50000, 0.5], [75000, 0]]) }) };
  const shSrc = (w) => ({ wages: w, pension: 20000, pensionA: 20000, taxableSS: 10000, taxableSSA: 10000, ages: [70] });
  near(run(shareT, shSrc(0)), 2000, 'ss share: AGI 30,000 subtracts all 10,000');
  near(run(shareT, shSrc(30000)), 5500, 'ss share: AGI 60,000 subtracts half');
  near(run(shareT, shSrc(50000)), 8000, 'ss share: AGI 80,000 subtracts none');
  const phaseT = { base: baseWith({ kind: 'agiPhaseOut', start: cols(50000), end: cols(60000) }) };
  near(run(phaseT, shSrc(20000)), 4000, 'ss phase-out: at the start, all of it');
  near(run(phaseT, shSrc(25000)), 5000, 'ss phase-out: half way, half of it (55,000 - 5,000)');
  near(run(phaseT, shSrc(30000)), 6000, 'ss phase-out: at the end, none');
  near(run(phaseT, shSrc(40000)), 7000, 'ss phase-out: past the end, none');
  const ssCr = (w) => ({ base: baseWith('taxed'), credits: [{ kind: 'ssCredit', label: 'ss credit', refundable: false, rate: 0.04, phase: { start: cols(30000), rate: 0.02 } }] });
  near(run(ssCr(), { pension: 20000, taxableSS: 10000 }), 2600, 'ss credit: 4% of 10,000 off a 3,000 tax');
  near(run(ssCr(), { wages: 10000, pension: 20000, taxableSS: 10000 }), 3800, 'ss credit: AGI 40,000 cuts it by 2 cents per dollar over 30,000 (400 - 200)');
  near(run(ssCr(), { wages: 40000, pension: 20000, taxableSS: 10000 }), 7000, 'ss credit: gone at AGI 70,000');

  // --- Mechanism 12: an income-tested flat credit -------------------------------------------------------------------------
  const itc = (o) => ({ credits: [{ kind: 'incomeTestedCredit', label: 'flat credit', refundable: false, amount: cols(100), perSenior: { age: 60, amount: 50 }, perDependent: 25, limit: cols(50000), taper: null, ...o }] });
  near(run(itc(), { wages: 30000, ages: [40] }), 2900, 'income-tested credit: 3,000 - 100');
  near(run(itc(), { wages: 30000, ages: [61] }), 2850, 'income-tested credit: plus 50 for a filer 60+');
  near(run(itc(), { wages: 30000, ages: [61, 62] }, 'mfj'), 2800, 'income-tested credit: two seniors, 100 + 2 x 50 = 200');
  near(run(itc(), { wages: 30000, ages: [61, 62], dependents: [kid(5), kid(9), kid(20, { qualifyingChild: false })] }, 'mfj'), 2750, 'income-tested credit: plus 25 per qualifying child');
  near(run(itc(), { wages: 50000 }), 4900, 'income-tested credit: AGI at the limit still qualifies');
  near(run(itc(), { wages: 50001 }), 5000.1, 'income-tested credit: one dollar over loses it (no taper)');
  const taper = { taper: { width: 1000, pct: 0.25 } };
  near(run(itc(taper), { wages: 50500 }), 4975, 'income-tested credit: one taper step (100 x 0.75)');
  near(run(itc(taper), { wages: 51001 }), 5050.1, 'income-tested credit: two steps (100 x 0.5)');
  near(run(itc(taper), { wages: 54000 }), 5400, 'income-tested credit: four steps, gone');
  // A share of the tax up to a cap (Ohio's joint filing credit): 20% of the tax, at most 650.
  const share = { credits: [{ kind: 'taxShareCredit', label: 'share credit', refundable: false, share: cols(0.2), max: cols(650) }] };
  near(run(share, { wages: 50000 }), 4350, 'tax share credit: 20% of 5,000 is 1,000, capped at 650');
  near(run(share, { wages: 2000 }), 160, 'tax share credit: below the cap it is 20% of the tax (200 - 40)');
  // A property tax share (Illinois: 5%, gone above an AGI limit): property tax 6,000.
  const pts = { credits: [{ kind: 'propertyTaxShareCredit', label: 'property tax credit', refundable: false, rate: 0.05, agiLimit: cols(250000) }] };
  near(run(pts, { wages: 100000, propertyTax: 6000 }), 10000 - 300, 'property tax share credit: 5% of 6,000');
  near(run(pts, { wages: 250000, propertyTax: 6000 }), 25000 - 300, 'property tax share credit: at the AGI limit');
  near(run(pts, { wages: 250001, propertyTax: 6000 }), 25000.1, 'property tax share credit: gone one dollar over');
  // A tier cap by filing column (New Jersey: 75,000 single, 100,000 joint): pension 90,000 of one 65-year-old filer.
  const colCap = { retirementExclusion: perP({ tiers: [[62, { single: 75000, mfj: 100000, hoh: 75000 }]] }) };
  near(run(colCap, { ...pen(90000, 0), ages: [65] }, 'single'), 1500, 'tier cap by column: single 75,000 of 90,000 excluded');
  near(run(colCap, { ...pen(90000, 0), ages: [65, 40] }, 'mfj'), 0, 'tier cap by column: joint 100,000 covers all 90,000');
  const lineTaper = { taper: { rate: 0.1 } };
  near(run(itc(lineTaper), { wages: 50500 }), 5000, 'income-tested credit: a straight-line taper loses 10 cents per dollar (100 - 50)');
  near(run(itc(lineTaper), { wages: 51000 }), 5100, 'income-tested credit: and is gone after 1,000');
  near(run(itc(lineTaper), { wages: 50000 }), 4900, 'income-tested credit: nothing is lost at the limit');
  near(run(itc({ refundable: true, amount: cols(500), limit: null, perSenior: null, perDependent: 0 }), { wages: 1000 }), -400, 'income-tested credit: a refundable credit takes the tax below zero (100 - 500)');

  // --- Mechanism 13: gains shapes ----------------------------------------------------------------------------------------------
  const gs = (o, rest) => ({ base: baseWith('exempt', o), ...rest });
  near(run(gs({ gainsRate: 0.05, gainsDeduction: 1000 }), { wages: 20000, gains: 11000 }), 2500, 'gains rate: ordinary 2,000 + (11,000 - 1,000) x 5%');
  near(run(gs({ gainsRate: 0.05, gainsDeduction: 1000 }, { standardDeduction: cols(5000) }), { wages: 20000, gains: 11000 }), 2000, 'gains rate: the deduction offsets only the ordinary income (1,500 + 500)');
  near(run(gs({ gainsRate: 0.05, gainsDeduction: 1000 }, { standardDeduction: cols(5000) }), { wages: 3000, gains: 11000 }), 500, 'gains rate: a deduction larger than the ordinary income does not offset gains');
  near(run(gs({ gainsRate: null, gainsDeduction: 1000 }), { wages: 20000, gains: 11000 }), 3000, 'gains deduction alone: (20,000 + 10,000) x 10%');
  near(run(gs({ gainsRate: 0.05, gainsDeduction: 1000, gainsIncluded: 0.5 }), { wages: 0, gains: 11000 }), 225, 'gains rate: half included, less the deduction, at 5% ((5,500 - 1,000) x 5%)');

  // --- Gains taxed at a rate per ordinary bracket, stacked on top of the ordinary income (Montana) ---
  const stacked = { tax: { kind: 'graduated', columns: { single: [[0, 0.1], [10000, 0.2]], mfj: [[0, 0.1], [10000, 0.2]], hoh: [[0, 0.1], [10000, 0.2]] } }, base: baseWith('exempt', { gainsRate: [0.05, 0.1] }) };
  // wages 8,000, gains 4,000: ordinary 800; gains 8,000 to 12,000: 2,000 in the first bracket (5%: 100) and 2,000 in the second (10%: 200).
  near(run(stacked, { wages: 8000, gains: 4000 }), 1100, 'gains rates by bracket: stacked across the bracket edge');
  near(run(stacked, { wages: 20000, gains: 4000 }), 3400, 'gains rates by bracket: all in the upper bracket (ordinary 1,000 + 2,000, gains 4,000 x 10%)');
  near(run(stacked, { wages: 0, gains: 4000 }), 200, 'gains rates by bracket: gains alone start in the first bracket (4,000 x 5%)');
  // An exemption step-down whose step differs by column: 2,000 single / 4,000 joint, 1,000 / 2,000 lost per 10,000 of AGI over 50,000.
  const exStep = { exemption: { single: 2000, mfj: 4000, hoh: 2000 }, exemptionPhaseOut: { kind: 'stepDown', start: cols(50000), step: { single: 1000, mfj: 2000, hoh: 1000 }, width: 10000 } };
  near(run(exStep, { wages: 50000 }), 4800, 'exemption step by column: at the start nothing is lost (50,000 - 2,000)');
  near(run(exStep, { wages: 55000 }), 5400, 'exemption step by column: single loses 1,000 (55,000 - 1,000)');
  near(run(exStep, { wages: 55000, ages: [40, 40] }, 'mfj'), 5300, 'exemption step by column: joint loses 2,000 (55,000 - 2,000)');
  // --- A straight-line exemption, dependents beyond the first, a federal-AGI senior phase-out, a per-child step credit (New Mexico) ---
  // Every exemption (2,500 single; 5,000 joint; 2,500 per child) loses 15% (single) or 10% (joint) of the federal AGI over 20,000 / 30,000, none left at 2,500.
  const lin = { exemption: { single: 2500, mfj: 5000, hoh: 2500 }, exemptionPhaseOut: { kind: 'linear', start: { single: 20000, mfj: 30000, hoh: 30000 }, rate: { single: 0.15, mfj: 0.10, hoh: 0.10 }, full: 2500, dependent: 2500 } };
  near(run(lin, { wages: 20000 }), 1750, 'linear exemption: at the start nothing is lost (20,000 - 2,500)');
  near(run(lin, { wages: 30000 }), 2900, 'linear exemption: single loses 15% x 10,000 = 1,500 (30,000 - 1,000)');
  near(run(lin, { wages: 36667 }), 3666.7, 'linear exemption: gone at 36,667');
  const kidsLin = [kid(5), kid(8), kid(20, { qualifyingChild: false })];
  near(run(lin, { wages: 40000, ages: [40, 40], dependents: kidsLin }, 'mfj'), 3400, 'linear exemption: the pool is 5,000 + 2 x 2,500, kept 60% (40,000 - 6,000)');
  near(run(lin, { wages: 40000, ages: [40, 40] }, 'mfj'), 3700, 'linear exemption: no children, 5,000 kept 60% (40,000 - 3,000)');
  // Dependents beyond the first: 4,000 each.
  const after1 = { dependentExemption: { kind: 'afterFirst', amount: 4000 } };
  near(run(after1, { wages: 50000, dependents: [kid(5)] }), 5000, 'after the first: one child, nothing');
  near(run(after1, { wages: 50000, dependents: [kid(5), kid(8), kid(10)] }), 4200, 'after the first: three children, 2 x 4,000 (50,000 - 8,000)');
  near(run(after1, { wages: 50000, dependents: kidsLin }), 4600, 'after the first: a non-qualifying child does not count (50,000 - 4,000)');
  // Senior exemption cut by the FEDERAL AGI (taxable Social Security included) at 50% (single) / 25% (joint) of the dollars over 25,000.
  const fedSenior = { base: { ordinary: true, gainsIncluded: 1, gainsRate: null, gainsDeduction: 0, socialSecurity: { kind: 'agiTested', exemptBelow: cols(1000000), taxedShareOfBenefits: 1 } },
    seniorExemption: { kind: 'perSenior', age: 65, amount: 1000, phaseOut: { start: cols(25000), rate: { single: 0.5, mfj: 0.25, hoh: 0.25 }, basis: 'federal' } } };
  near(run(fedSenior, { wages: 10000, taxableSS: 16000, ages: [66] }), 950, 'senior, federal basis: AGI 26,000 cuts 500 (single): (10,000 - 500) x 10%');
  near(run(fedSenior, { wages: 10000, taxableSS: 16000, ages: [66, 60] }, 'mfj'), 925, 'senior, federal basis: joint cuts 25% of 1,000 = 250 (10,000 - 750)');
  near(run(fedSenior, { wages: 10000, taxableSS: 20000, ages: [66] }), 1000, 'senior, federal basis: federal AGI 30,000 removes it (state AGI is only 10,000)');
  // An amount per qualifying child from a step table of the federal AGI (600 to 25,000, 400 to 50,000, 200 above), refundable.
  const childStep = { credits: [{ kind: 'childStepCredit', label: 'child step credit', refundable: true, tables: cols([[0, 600], [25000, 400], [50000, 200]]) }] };
  near(run(childStep, { wages: 30000, dependents: kidsLin }), 2200, 'child step credit: 2 qualifying children at 400 (3,000 - 800)');
  near(run(childStep, { wages: 25000, dependents: kidsLin }), 1300, 'child step credit: AGI at the bound is still the first row (2,500 - 1,200)');
  near(run(childStep, { wages: 60000, dependents: kidsLin }), 5600, 'child step credit: 200 each above 50,000');
  near(run(childStep, { wages: 1000, dependents: kidsLin }), -1100, 'child step credit: refundable (100 - 1,200)');
  near(run(childStep, { wages: 30000 }), 3000, 'child step credit: no children');
  // Social Security taxed in full at and over the AGI test (taxedShareOfBenefits 1), exempt below.
  const ssAll = { base: { ordinary: true, gainsIncluded: 1, gainsRate: null, gainsDeduction: 0, socialSecurity: { kind: 'agiTested', exemptBelow: cols(100000), taxedShareOfBenefits: 1 } } };
  near(run(ssAll, { wages: 70000, taxableSS: 20000, ssBenefits: 30000 }), 7000, 'ss test, all taxed: below 100,000 exempt (70,000 x 10%)');
  near(run(ssAll, { wages: 80000, taxableSS: 20000, ssBenefits: 30000 }), 10000, 'ss test, all taxed: at 100,000 the taxable benefits join (100,000 x 10%)');
  // --- The flat local tax (MD, IN) ----------------------------------------------------------------------------------------------------
  const loc = (o) => ({ localTax: { kind: 'flat', rate: 0.03 }, standardDeduction: cols(5000), ...o });
  near(run(loc(), { wages: 50000 }), 5850, 'local tax: 4,500 state + 3% of the 45,000 taxable');
  near(run(loc(itc({ perSenior: null, perDependent: 0, amount: cols(500), limit: null })), { wages: 50000 }), 5350, 'local tax: a state credit does not reduce it (4,500 - 500 + 1,350)');
  // It feeds the federal itemized deduction: single, wages 200,000, property tax 10,000, state tax 20,000 + local 6,000. SALT 36,000 (under the cap)
  // instead of 30,000: 6,000 more deducted at 24% (taxable 164,000 and 170,000 are both in the 24% bracket), so the combined tax rises by 6,000 - 1,440.
  withRuleRow(R, 'zzloc' + n, mk(loc({ standardDeduction: zero3 })), () => withRuleRow(R, 'zzlocz' + n, mk({}), () => {
    const withLocal = (code) => { st.stateTax = code; return t.taxFor(pf({ filing: 'single', singlePerson: true, ageB: null, ageA: 40, otherA: 200000, wageA: 200000, propertyTax: 10000 }), 0, 0); };
    near(withLocal('zzloc' + n) - withLocal('zzlocz' + n), 4560, 'local tax: feeds the federal SALT deduction');
  }));

  // --- Mechanism 7: federal income tax paid, from one lagged pass ---------------------------------------------------------------------
  const lag = (o) => ({ federalTaxSubtraction: { kind: 'lagged', placement: 'subtraction', cap: null, phase: null, ...o } });
  const lagTax = (row, p) => { const code = 'zzl' + n++; return withRuleRow(R, code, mk(row), () => { st.stateTax = code; const a = t.taxFor(p, 0, 0); st.stateTax = 'tx'; const b = t.taxFor(p, 0, 0); return a - b; }); };
  const lp = (o) => pf(Object.assign({ filing: 'single', singlePerson: true, ageB: null, ageA: 40, wageA: 100000, otherA: 100000 }, o));
  // Single, wages 100,000, 2026: taxable 83,900 = 1,240 + 4,560 + 33,500 x 22% = 13,170 of federal tax; state (100,000 - 13,170) x 10%.
  near(lagTax(lag(), lp({})), 8683, 'federal tax paid: single, 13,170 subtracted');
  // Joint wages 100,000 (60,000 + 40,000): taxable 67,800 = 2,480 + 43,000 x 12% = 7,640; state (100,000 - 7,640) x 10%.
  const jp = (o) => pf(Object.assign({ filing: 'mfj', wageA: 60000, wageB: 40000, otherA: 60000, otherB: 40000 }, o));
  near(lagTax(lag(), jp({})), 9236, 'federal tax paid: joint, 7,640 subtracted');
  // With a child under 17 the 2,200 child tax credit comes off the liability first: 5,440.
  near(lagTax(lag(), jp({ dependents: [kid(5)] })), 9456, 'federal tax paid: the nonrefundable child credit reduces the tax deducted');
  // Two separate returns: A 60,000 (federal 5,020) and B 40,000 (2,620): (60,000 - 5,020) x 10% + (40,000 - 2,620) x 10%.
  near(lagTax(lag(), pf({ filing: 'single', wageA: 60000, wageB: 40000, otherA: 60000, otherB: 40000 })), 9236, 'federal tax paid: each separate return deducts its own');
  const cap5 = { single: 5000, mfj: 10000, hoh: 5000 };
  near(lagTax(lag({ cap: cap5 }), lp({})), 9500, 'federal tax paid: capped at 5,000');
  near(lagTax(lag({ cap: cap5, phase: { basis: 'cap', tables: cols([[0, 1], [90000, 0.5], [120000, 0]]) } }), lp({})), 9750, 'federal tax paid: the cap halved by an AGI step (2,500)');
  // Missouri-style: the share applies to the federal tax itself (35% / 25% / 15% / 5% by income), then the cap: single, federal tax 13,170, income 100,000 -> the 15% step is for
  // 50,001-100,000 (income exactly 100,000), so 15% x 13,170 = 1,975.50 -> (100,000 - 1,975.50) x 10% = 9,802.45
  const moTax = { basis: 'tax', tables: cols([[0, 0.35], [25000, 0.25], [50000, 0.15], [100000, 0.05], [125000, 0]]) };
  near(lagTax(lag({ cap: cap5, phase: moTax }), lp({})), 9802.45, 'federal tax paid: a share of the tax (15% at income 100,000)');
  near(lagTax(lag({ cap: cap5, phase: moTax }), lp({ wageA: 30000, otherA: 30000 })), 2964.5, 'federal tax paid: income 30,000, the 25% step of the federal tax 1,420 (355)');
  // ('deduction': beside the standard deduction, as Alabama's Form 40 does; it replaced the old 'itemized', the larger of the two.)
  const besideRow = (o) => ({ standardDeduction: cols(3000), federalTaxSubtraction: { kind: 'lagged', placement: 'deduction', cap: null, phase: null, ...o } });
  near(lagTax(besideRow({}), lp({})), 8383, 'federal tax paid, deduction: 13,170 and the 3,000 standard deduction');
  near(lagTax(besideRow({ cap: cap5 }), lp({})), 9200, 'federal tax paid, deduction: capped at 5,000');
  near(lagTax(besideRow({}), lp({ wageA: 20000, otherA: 20000 })), 1661, 'federal tax paid, deduction: 390 of federal tax');
});

it('taxFor plumbing: traditional draw shares and the E1e inherited kinds', async () => {
  const { R, st, t, zero3, mk, run, kid, cols } = await setup();

  // --- Plumbing through taxFor: each partner's discretionary traditional draw follows the account-ledger share ---
  // A retiree couple (A 62, B 50) draws 100,000 from traditional accounts; the synthetic state excludes a filer's own
  // traditional income from 59.5, so only A's part is excluded. The state tax is the difference between the same
  // profile under the synthetic state and under Texas (the federal part is identical: the standard deduction wins).
  const profile = (o) => Object.assign({ year: 0, filing: 'mfj', singlePerson: false, otherA: 0, otherB: 0, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, ssA: 0, ssB: 0, ageA: 62, ageB: 50, invOrd: 0, invQual: 0, propertyTax: 0, mortgageInterest: 0, dependents: [] }, o);
  withRuleRow(R, 'zzp', mk({ retirementExclusion: { kind: 'perPerson', pensionMinAge: 0, traditionalMinAge: 59.5, applies: { pension: true, traditional: true }, tiers: [[0, null]], reducedBy: 'none', share: null } }), () => {
    const stateOf = (p, trad) => { st.stateTax = 'zzp'; const a = t.taxFor(p, 0, trad); st.stateTax = 'tx'; return a - t.taxFor(p, 0, trad); };
    near(stateOf(profile({ ownerShareA: 0.8 }), 100000), 2000, 'taxFor: A holds 80% of the pool, 80,000 excluded, 20,000 taxed');
    near(stateOf(profile({}), 100000), 5000, 'taxFor: no ledger share means an even split (50,000 excluded)');
    near(stateOf(profile({ ownerShareA: 1, ageB: null, singlePerson: true, filing: 'single' }), 100000), 0, 'taxFor: a one-person return holds all of it (100,000 excluded)');
    // Two separate returns (a couple filing as single): the same split decides whose return carries the draw. The
    // synthetic state excludes A's 80,000 on A's return and taxes B's 20,000 on B's: 2,000, not the 5,000 an even split gives.
    const sep = (o) => profile(Object.assign({ filing: 'single' }, o));
    near(stateOf(sep({ ownerShareA: 0.8 }), 100000), 2000, 'taxFor, two returns: A\'s share of the draw is on A\'s return');
    near(stateOf(sep({}), 100000), 5000, 'taxFor, two returns: no share means half on each return');
    // The federal tax follows too (Texas, no state tax): A's 80,000 and B's 20,000 against 50,000 each, standard deduction each.
    st.stateTax = 'tx';
    const sd = t.standardDeduction('single', 0, [62]), sdB = t.standardDeduction('single', 0, [50]);
    const fed = (a, b) => t.ordinaryTax(a, 0, 'single', sd) + t.ordinaryTax(b, 0, 'single', sdB);
    near(t.taxFor(sep({ ownerShareA: 0.8 }), 0, 100000) - t.taxFor(sep({}), 0, 100000), fed(80000, 20000) - fed(50000, 50000), 'taxFor, two returns: the federal tax follows the split');
  });

  // --- E1e: the five inherited kinds (spec 6.4) -------------------------------------------------------------------------
  // zz: flat 10%, no deduction or exemption, base.ordinary true, Social Security exempt, single column. The filer has a
  // $10,000 IRA draw of their own and a $30,000 inherited draw; ages as stated. Every sources object carries all five
  // inherited fields.
  const inhS = (o) => Object.assign({ retirement: 10000, retirementA: 10000, retirementB: 0, inherited: 30000, inheritedA: 30000, inheritedB: 0, inheritedExclA: 0, inheritedExclB: 0, ages: [50] }, o);
  const withKind = (kind, row) => Object.assign({ inherited: kind === 'decedent' ? { kind, cap: 20000 } : { kind } }, row);
  const perI = (o) => ({ retirementExclusion: { kind: 'perPerson', pensionMinAge: 0, traditionalMinAge: 59.5, applies: { pension: true, traditional: true }, tiers: [[0, 6000]], reducedBy: 'none', share: null, ...o } });
  // ordinary: 10% x (10,000 + 30,000) = 4,000
  near(run(withKind('ordinary', {}), inhS({})), 4000, 'inherited ordinary: taxed with the own draw');
  // exempt: 10% x 10,000 = 1,000
  near(run(withKind('exempt', {}), inhS({})), 1000, 'inherited exempt: only the own draw is taxed');
  // heir at 50: nothing excluded (under 59.5): 4,000; at 60: min(10,000 + 30,000, 6,000) = 6,000 excluded: 10% x 34,000 = 3,400
  near(run(withKind('heir', perI({})), inhS({})), 4000, 'inherited heir, age 50: no exclusion');
  near(run(withKind('heir', perI({})), inhS({ ages: [60] })), 3400, 'inherited heir, age 60: shares the 6,000 cap with the own draw');
  // heirAnyAge at 50: the inherited amount bypasses the age test, the own draw does not: min(30,000, 6,000) = 6,000: 3,400; at 60: 3,400
  near(run(withKind('heirAnyAge', perI({})), inhS({})), 3400, 'inherited heirAnyAge, age 50: the inherited amount bypasses the age test');
  near(run(withKind('heirAnyAge', perI({})), inhS({ ages: [60] })), 3400, 'inherited heirAnyAge, age 60: still the 6,000 cap');
  // heirAnyAge, Colorado's shape (tiers 55: 20,000, 65: 24,000), age 50: no cap of their own; the inherited amount up to the first
  // tier's cap, min(30,000, 20,000) = 20,000, the own draw nothing: 10% x 20,000 = 2,000; age 60: min(10,000 + 30,000, 20,000): 2,000
  const coShape = perI({ pensionMinAge: 55, traditionalMinAge: 55, tiers: [[55, 20000], [65, 24000]] });
  near(run(withKind('heirAnyAge', coShape), inhS({})), 2000, 'inherited heirAnyAge, Colorado shape, age 50: the first tier cap, own draw nothing');
  near(run(withKind('heirAnyAge', coShape), inhS({ ages: [60] })), 2000, 'inherited heirAnyAge, Colorado shape, age 60: shares the cap');
  // heir, Connecticut's shape (agiPhasedShare, a share of 1): (10,000 + 30,000) all excluded: 0
  near(run(withKind('heir', { retirementExclusion: { kind: 'agiPhasedShare', inclusive: true, tables: cols([[0, 1]]) } }), inhS({})), 0, 'inherited heir, agiPhasedShare: the whole draw joins the retirement amount');
  // decedent, cap 20,000: inheritedExclA 20,000 -> 10% x (40,000 - 20,000) = 2,000; 5,000 -> 10% x 35,000 = 3,500
  near(run(withKind('decedent', {}), inhS({ inheritedExclA: 20000 })), 2000, 'inherited decedent: the 20,000 room');
  near(run(withKind('decedent', {}), inhS({ inheritedExclA: 5000 })), 3500, 'inherited decedent: a smaller room');
  // a draw of 12,000 against a 20,000 room: min(12,000, 20,000) is excluded, not the room: 10% x (10,000 + 12,000 - 12,000)
  near(run(withKind('decedent', {}), inhS({ inherited: 12000, inheritedA: 12000, inheritedExclA: 20000 })), 1000, 'inherited decedent: never more than the draw');
  // WA-like (base.ordinary false): the draw is never taxed, whatever the kind (no gains): 0
  for (const k of ['ordinary', 'exempt', 'heir']) {
    const wa = withKind(k, Object.assign(perI({}), { base: { ordinary: false, gainsIncluded: 1, gainsRate: null, gainsDeduction: 0, socialSecurity: 'exempt' } }));
    near(run(wa, inhS({ ages: [60] })), 0, 'inherited ' + k + ' on a no-ordinary-tax row: not taxed');
  }
  // sources without the fields at all (a legacy test object) read as no inherited draw: 10% x 10,000
  near(run(withKind('exempt', {}), { retirement: 10000, ages: [50] }), 1000, 'sources without inherited fields: the old tax');

  // Through taxFor's two-filer branch (New York's decedent exclusion, per return). B (50) has a $30,000 inherited draw inside
  // otherB (80,000 = 50,000 + 30,000, the federal side) and 50,000 of state wages; the state sees the draw through
  // inheritedB with a 20,000 room: B's state base is 50,000 + 30,000 - 20,000 = 60,000, the same as a twin with no inherited
  // fields and 60,000 of wages (extraB raised by 10,000, the taxed part). Every inhOn profile carries all six fields.
  const nyOf = (p) => { st.stateTax = 'ny'; const a = t.taxFor(p, 0, 0); st.stateTax = 'tx'; return a - t.taxFor(p, 0, 0); };
  const sepNy = (o) => profile(Object.assign({ filing: 'single', ageA: 62, ageB: 50, otherB: 80000, extraB: 50000 }, o));
  const inhP = sepNy({ inhOn: true, inheritedA: 0, inheritedB: 30000, inhExtraA: 0, inhExtraB: 0, inhExclA: 0, inhExclB: 20000 });
  const twinP = sepNy({ inhOn: false, inheritedB: 0, inhExclB: 0, extraB: 60000 });
  near(nyOf(inhP), nyOf(twinP), 'taxFor two returns, NY: the decedent room on the owning return');
});
