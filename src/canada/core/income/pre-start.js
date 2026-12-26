// Canada income before the plan start: the tax already withheld on the year-0 money earned before the start month

import { incomeTaxCA, payrollItems } from '../tax/tax.js';
import { buildTaxProfile } from './year-stages.js';

  // The zero investment income of the alone return (buildTaxProfile reads inv.ordinary and inv.eligGrossed; never written).
  const NO_INV = { ordinary: 0, eligGrossed: 0 };

  // Months PR 1 ("Decisions": known income before the start, payroll both sides). In a stub year 0 the return carries the
  // whole year's income; the part earned before the start month whose tax was withheld at source has paid that tax already,
  // so the year's cash gets it back (the flow adds it). Withheld: the before-start amount a partner entered unless its box is
  // unticked (preStartWithheldX false; CPP/EI too when its kind is employment), (1 - share) of a partner's CPP and OAS when
  // cppOasWithheldX is ticked (the caller passes 0 for a benefit not collected before the start: its start age is not below the
  // current age), and (1 - share) of a pension unless pensionWithheldX is unticked (0 too for one not paid before the start, by
  // the same rule). Employment
  // streams' pay earned before the start (heldWagesA/B) is withheld at source; the other streams are not. The amount is incomeTaxCA (not taxFor, which nets off the income-tested benefits) plus the CPP/EI on that money
  // alone, built through buildTaxProfile with every other input 0 (so the survivor remap, the single-person rule and the pension
  // split come from the same code). A dead partner's entered amount is dropped, Partner B's in a single-person plan too.
  // Approximation: the alone return gets the household's credits (as withholding at source would), floored at 0.
  // yearFacts: { year, share, age, ageB, singlePerson, isSurvivorPeriod, deceasedIsA, deceasedIsB, deadA, deadB, cppA, cppB,
  // oasA, oasB, pensionA, pensionB, heldWagesA, heldWagesB } (the benefit values: the whole year's).
  // Called once, in a stub year 0, before the year's tax. Allocates (one year a run).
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
    wageA += f.heldWagesA || 0;
    wageB += f.heldWagesB || 0;
    const heldA = inputs.cppOasWithheldA === true,
      heldB = inputs.cppOasWithheldB === true;
    const cppA = heldA && f.cppA > 0 ? f.cppA * rest : 0,
      cppB = heldB && f.cppB > 0 ? f.cppB * rest : 0,
      oasA = heldA && f.oasA > 0 ? f.oasA * rest : 0,
      oasB = heldB && f.oasB > 0 ? f.oasB * rest : 0,
      pensionA = inputs.pensionWithheldA !== false && f.pensionA > 0 ? f.pensionA * rest : 0,
      pensionB = inputs.pensionWithheldB !== false && f.pensionB > 0 ? f.pensionB * rest : 0;
    if (wageA + wageB + otherA + otherB + cppA + cppB + oasA + oasB + pensionA + pensionB === 0) return 0;
    const { profile } = buildTaxProfile(ctx, {
      wageA: 0, wageB: 0, rrspContribA: 0, rrspContribB: 0, fhsaContribA: 0, fhsaContribB: 0, healthPremiumA: 0, healthPremiumB: 0,
      pensionA, pensionB, rrifA: 0, rrifB: 0, extraIncome: 0, cppA, cppB, oasGrossA: oasA, oasGrossB: oasB,
      age: f.age, ageB: f.ageB, year: f.year, singlePerson: f.singlePerson, isSurvivorPeriod: f.isSurvivorPeriod,
      deceasedIsA: f.deceasedIsA, deceasedIsB: f.deceasedIsB, inv: NO_INV, rentPaid: 0, propertyTaxPaid: 0,
      preWageA: wageA, preWageB: wageB, preOtherA: otherA, preOtherB: otherB,
    });
    // CPP/EI on the withheld employment income alone (payrollItems leaves its result in the scratch PAY: read at once).
    const payroll = (wageA > 0 ? payrollItems(ctx, wageA, f.year, f.age).cash : 0) + (wageB > 0 ? payrollItems(ctx, wageB, f.year, f.ageB).cash : 0);
    return Math.max(0, incomeTaxCA(ctx, profile, 0, 0) + payroll);
  }

  // A partner's entered before-start amount (the normalizer stores only a positive number), else 0.
  export function preStartAmount(v) {
    return typeof v === 'number' && v > 0 ? v : 0;
  }
