// Spouses taxed separately on one state return (DC, DE, AR, MS, MO, KY) and Nebraska's cap at the federal tax.
//
// Real STATE_RULES rows for tax year 2026, inflation 0. Expected values are worked by hand in the comments; the tolerance is half a
// cent, written out.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const near = (a, b, label) => {
  expect.soft(Math.abs(a - b) <= 0.005, label + ': expected ' + b + ', got ' + a).toBe(true);
};
const kid = (age) => ({ age, student: false, qualifyingChild: true });

// The state part of taxFor for a couple on one return: the tax with the state less the tax in Texas.
async function couple() {
  const w = await world();
  const { taxFor } = await w.load('us/core/tax/federal-tax.js');
  const st = await w.setState({ inflation: 0 });
  w.setTaxYear(2026);
  const now = await w.ctxBuilder();
  return (code, o = {}, gains = 0, draw = 0) => {
    const p = Object.assign({ year: 0, filing: 'mfj', singlePerson: false, otherA: 0, otherB: 0, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, ssA: 0, ssB: 0, ageA: 40, ageB: 40, ownerShareA: 0.5, invOrd: 0, invQual: 0 }, o);
    p.otherA = p.wageA + p.pensionA + p.rmdA;
    p.otherB = p.wageB + p.pensionB + p.rmdB;
    st.stateTax = code;
    const a = taxFor(now(), p, gains, draw);
    st.stateTax = 'tx';
    return a - taxFor(now(), p, gains, draw);
  };
}

it('each spouse on the full table', async () => {
  const tax = await couple();
  // Kentucky, 60,000 each: two deductions of 3,360, 2 x 56,640 x 3.5%.
  near(tax('ky', { wageA: 60000, wageB: 60000 }), 3964.8, 'ky');
  // Kentucky, wages 60,000 and a pension of 50,000 (31,110 of it excluded): (56,640 + 18,890 - 3,360) x 3.5%.
  near(tax('ky', { wageA: 60000, pensionB: 50000 }), 2525.95, 'ky, pension');
  // Mississippi, 60,000 + 55,000: 98,400 after 16,600 of deduction and exemptions, less two zero brackets, at 4%.
  near(tax('ms', { wageA: 60000, wageB: 55000 }), 3136, 'ms');
  // 100,000 + 12,000: all of the 16,600 goes to the larger income: 83,400 and 12,000.
  near(tax('ms', { wageA: 100000, wageB: 12000 }), 2936 + 80, 'ms, uneven');
  // DC, 150,000 each: 270,000 after the 30,000 deduction, 135,000 each: 400 + 1,800 + 1,300 + 6,375.
  near(tax('dc', { wageA: 150000, wageB: 150000 }), 19750, 'dc');
  // Delaware, 60,000 each: 56,750 each: 66 + 195 + 480 + 260 + 31,750 x 5.55% = 2,763.125, less a 110 credit.
  near(tax('de', { wageA: 60000, wageB: 60000 }), 5306.25, 'de');
  // Arkansas, 60,000 each: 57,530 each: 112 + 144 + 353.60 + 31,130 x 3.7% = 1,761.41, less a 29 credit.
  near(tax('ar', { wageA: 60000, wageB: 60000 }), 3464.82, 'ar');
});

it('Delaware: a credit one column cannot use is lost', async () => {
  const tax = await couple();
  // 60,000 and 6,000: the second column owes 16.50 before its 110 credit, the first 2,763.125 - 110. (Joint: 2,695.75.)
  near(tax('de', { wageA: 60000, wageB: 6000 }), 2653.125, 'de');
});

it('one income, or a joint return that costs less: the joint tax', async () => {
  const tax = await couple();
  near(tax('ky', { wageA: 120000 }), (120000 - 3360) * 0.035, 'ky');
  near(tax('ms', { wageA: 120000 }), (120000 - 16600 - 10000) * 0.04, 'ms');
  // Delaware, 60,000: 53,500 after the joint 6,500: 1,001 + 28,500 x 5.55% - 220 = 2,362.75.
  near(tax('de', { wageA: 60000 }), 2362.75, 'de');
  // Who earns it does not matter.
  for (const code of ['dc', 'de', 'ar', 'ms', 'mo', 'ky']) near(tax(code, { wageA: 90000, wageB: 30000 }), tax(code, { wageB: 90000, wageA: 30000 }), code);
});

it('interest, dividends and gains are half each; a draw follows its owner', async () => {
  const tax = await couple();
  // Kentucky, 100,000 of interest: 50,000 each.
  near(tax('ky', { invOrd: 100000 }), (100000 - 6720) * 0.035, 'interest');
  near(tax('ky', {}, 100000), (100000 - 6720) * 0.035, 'gains');
  // DC, a 90,000 draw from one partner's accounts: one column holds it all, so nothing is saved (400 + 1,800 + 1,300 on 60,000).
  near(tax('dc', { ownerShareA: 1 }, 0, 90000), 3500, 'draw, one owner');
  // From both accounts, 30,000 of taxable income each: 400 + 1,200.
  near(tax('dc', { ownerShareA: 0.5 }, 0, 90000), 3200, 'draw, both');
});

it('Missouri: the taxable income is divided by each spouse\'s share', async () => {
  const w = await world();
  const { stateIncomeTax } = await w.load('us/core/tax/state-tax.js');
  await w.setState({ inflation: 0, stateTax: 'mo' });
  w.setTaxYear(2026);
  const ctx = await w.ctx();
  const of = (o) => stateIncomeTax(ctx, Object.assign({ wages: o.wagesA + o.wagesB, pension: 0, pensionA: 0, pensionB: 0, retirement: 0, retirementA: 0, retirementB: 0, gains: 0, taxableSS: 0, taxableSSA: 0, taxableSSB: 0, ages: [40, 40] }, o), 'mfj', 0);
  // 60,000 + 40,000 less 32,200: 67,800, 60% and 40% of it. Each: 1,348 x (2 + 2.5 + 3 + 3.5 + 4 + 4.5)% = 262.86, then 4.7% over 9,436.
  near(of({ wagesA: 60000, wagesB: 40000 }), 525.72 + (67800 - 18872) * 0.047, 'both');
  near(of({ wagesA: 100000, wagesB: 0 }), 262.86 + (67800 - 9436) * 0.047, 'one income');
});

it('Nebraska: never more than the federal tax before credits', async () => {
  const tax = await couple();
  // 100,000 of gains: no federal tax (32,200 of deduction, 98,900 at 0%), so none here.
  near(tax('ne', {}, 100000), 0, 'gains at 0%');
  // 140,000 of gains: federal (107,800 - 98,900) x 15% = 1,335; the state's own tax would be 4,610.91.
  near(tax('ne', {}, 140000), 1335, 'capped');
  // Before credits: a child's federal credit does not lower the cap (checked on the state part alone).
  near(tax('ne', { dependents: [kid(5)] }, 140000), 1335, 'capped, a child');
  // Wages of 100,000: 82,300: 202.95 + 1,448.928 + 32,770 x 4.55% - 352, well under the federal tax.
  near(tax('ne', { wageA: 100000 }), 2790.913, 'not capped');
  // One person: 30,000 of gains.
  near(tax('ne', { filing: 'single', singlePerson: true, ageB: null }, 30000), 0, 'single');
});

it('the rows that allow it are of a kind the calculation covers', async () => {
  const w = await world();
  const { STATE_RULES } = await w.load('us/core/tax/state-rules.js');
  const on = Object.entries(STATE_RULES).filter(([, r]) => r.base.spouses);
  expect(on.map(([code]) => code).sort()).toStrictEqual(['ar', 'dc', 'de', 'ky', 'mo', 'ms', 'va']);
  for (const [code, r] of on) {
    expect.soft(r.base.gainsRate, code).toBe(null);
    expect.soft(r.base.taxedContributions, code).toBe(undefined);
    expect.soft(r.retirementExclusion.kind === 'none' || (r.retirementExclusion.kind === 'perPerson' && r.retirementExclusion.sharedCap === undefined), code + ': exclusions by filer').toBe(true);
    expect.soft(r.additions.every((a) => a.kind === 'threshold' && typeof a.threshold === 'number'), code + ': additions').toBe(true);
    if (r.base.spouses.deductions === 'adjust') {
      expect.soft(r.seniorExemption.phaseOut.perReturn && r.seniorExemption.extra > 0 && r.base.spouses.maximum > 0, code + ': the age deduction of the return').toBe(true);
    }
    if (r.base.spouses.deductions === 'own') {
      expect.soft(r.dependentExemption, code + ': no dependent exemption').toBe(0);
      expect.soft(r.federalConformity.standardDeduction || r.federalConformity.ageAdditional || r.standardDeductionPhase.kind !== 'none', code + ': plain deduction').toBe(false);
      expect.soft(r.seniorExemption.kind === 'none' || (typeof r.seniorExemption.amount === 'number' && r.seniorExemption.phaseOut === null), code + ': plain senior amount').toBe(true);
    }
  }
});
