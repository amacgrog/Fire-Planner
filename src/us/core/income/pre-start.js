// US income before the plan start: the tax already withheld on the year-0 money earned before the start month

import { taxFor, payrollTax } from '../tax/federal-tax.js';
import { buildTaxProfile } from './year-stages.js';

  // Approximation: the alone return gets the household's credits and the full standard deduction (as a W-4's withholding
  // would), and the amount is floored at 0.
  // The zero investment income of the alone return (buildTaxProfile reads inv.ordinary and inv.qualified; never written).
  const NO_INV = { ordinary: 0, qualified: 0 };

  // Months PR 1 ("Decisions": known income before the start, payroll both sides). In a stub year 0 the return carries the
  // whole year's income; the part earned before the start month whose tax was withheld at source has paid that tax already,
  // so the year's cash gets it back (the flow adds it). Withheld: the before-start amount a partner entered unless its box is
  // unticked (preStartWithheldX false; payroll tax too when its kind is wages), (1 - share) of a partner's Social Security
  // when ssWithheldX is ticked (the caller passes 0 for a partner who did not collect before the start: social-security.js ssCollectedBefore),
  // (1 - share) of a pension unless pensionWithheldX is unticked (the caller passes 0 for one not paid before the start: its
  // start age is not below the current age), and the wage streams' months before the start (their premiums net as on the
  // return): (1 - share) of a row without months' whole year plus a month-dated row's own months before the start (Months
  // PR 2: STREAM_OUT.preWhole* and held*, so a plan without row months keeps PR 1's amounts). Self-employment and 'other' streams are not
  // withheld. The amount is the household's taxFor plus payrollTax on that money alone, built through buildTaxProfile with
  // every other input 0 (so seOn false, the year's filing status, the survivor remap and the two-filer branch all come from
  // the same code). A dead partner's entered amount is dropped, Partner B's in a single-person plan too.
  // yearFacts: { year, share, age, ageB, filing, singlePerson, isSurvivorPeriod, deceasedIsA, deadA, deadB, ssA, ssB,
  // pensionA, pensionB, streamWholeWagesA, streamWholeWagesB, streamWholePremiumA, streamWholePremiumB (the rows without months:
  // the whole year's), streamHeldWagesA, streamHeldWagesB, streamHeldPremiumA, streamHeldPremiumB (the rows with months: their
  // months before the start) }.
  // Called once, in a stub year 0, before the MAGI passes. Allocates (one year a run).
  export function preStartTaxPaid(ctx, f) {
    const inputs = ctx.inputs,
      rest = 1 - f.share;
    let wageA = 0, wageB = 0, otherA = 0, otherB = 0;
    const amtA = f.deadA ? 0 : preStartAmount(inputs.preStartIncomeA),
      amtB = f.singlePerson || f.deadB ? 0 : preStartAmount(inputs.preStartIncomeB);
    if (amtA > 0 && inputs.preStartWithheldA !== false) {
      if (inputs.preStartKindA === 'other') otherA = amtA;
      else wageA = amtA;
    }
    if (amtB > 0 && inputs.preStartWithheldB !== false) {
      if (inputs.preStartKindB === 'other') otherB = amtB;
      else wageB = amtB;
    }
    const ssA = inputs.ssWithheldA === true && f.ssA > 0 ? f.ssA * rest : 0,
      ssB = inputs.ssWithheldB === true && f.ssB > 0 ? f.ssB * rest : 0,
      pensionA = inputs.pensionWithheldA !== false && f.pensionA > 0 ? f.pensionA * rest : 0,
      pensionB = inputs.pensionWithheldB !== false && f.pensionB > 0 ? f.pensionB * rest : 0,
      sWagesA = (f.streamWholeWagesA > 0 ? f.streamWholeWagesA * rest : 0) + f.streamHeldWagesA,
      sWagesB = (f.streamWholeWagesB > 0 ? f.streamWholeWagesB * rest : 0) + f.streamHeldWagesB,
      sPremA = sWagesA > 0 ? (f.streamWholePremiumA > 0 ? f.streamWholePremiumA * rest : 0) + f.streamHeldPremiumA : 0,
      sPremB = sWagesB > 0 ? (f.streamWholePremiumB > 0 ? f.streamWholePremiumB * rest : 0) + f.streamHeldPremiumB : 0;
    const streamWagesA = wageA + sWagesA,
      streamWagesB = wageB + sWagesB;
    if (streamWagesA + streamWagesB + otherA + otherB + ssA + ssB + pensionA + pensionB === 0) return 0;
    const { profile } = buildTaxProfile(ctx, {
      wageA: 0, wageB: 0, traditionalContribA: 0, traditionalContribB: 0, healthPremiumA: 0, healthPremiumB: 0,
      pensionA, pensionB, rmdA: 0, rmdB: 0,
      streamWagesA, streamWagesB, streamOtherA: otherA, streamOtherB: otherB, streamPremiumA: sPremA, streamPremiumB: sPremB,
      ssA, ssB, age: f.age, ageB: f.ageB, year: f.year, singlePerson: f.singlePerson, isSurvivorPeriod: f.isSurvivorPeriod,
      deceasedIsA: f.deceasedIsA, filing: f.filing, inv: NO_INV,
    });
    const fica = streamWagesA + streamWagesB > 0
      ? payrollTax(ctx, { wageA: 0, wageB: 0, healthPremiumA: 0, healthPremiumB: 0, filing: f.filing, year: f.year, streamWagesA, streamWagesB, streamPremiumA: sPremA, streamPremiumB: sPremB })
      : 0;
    return Math.max(0, taxFor(ctx, profile, 0, 0) + fica);
  }

  // A partner's entered before-start amount (the normalizer stores only a positive number), else 0.
  export function preStartAmount(v) {
    return typeof v === 'number' && v > 0 ? v : 0;
  }

