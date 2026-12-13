// pensionIncome: a partner's pension and annuity income for one year

  // One partner's pension for the year (`p` 'A' or 'B', at age `age`): covered by ctx.inputs.pensionCoverage (a single person
  // always uses Partner A's) from the start age, times `factor`; 0 for the deceased partner in the survivor period. Positional
  // arguments, no allocation: pensionIncome and pensionTotal both read it.
  export function pensionOf(ctx, p, age, singlePerson, factor, isSurvivorPeriod, deceasedIsA) {
    const inputs = ctx.inputs;
    if (p === 'A') {
      if (isSurvivorPeriod && deceasedIsA) return 0;
      return ((singlePerson || inputs.pensionCoverage === 'a' || inputs.pensionCoverage === 'both') && age >= inputs.pensionStartAgeA ? inputs.pensionYearlyA : 0) * factor;
    }
    if (isSurvivorPeriod && !deceasedIsA) return 0;
    return (!singlePerson && (inputs.pensionCoverage === 'b' || inputs.pensionCoverage === 'both') && age >= inputs.pensionStartAgeB ? inputs.pensionYearlyB : 0) * factor;
  }
  // Pension income for the year (which partner(s) are covered is set by
  // ctx.inputs.pensionCoverage; the single-person case always uses Partner A's
  // pension). The deceased partner's pension drops out in the survivor period.
  export function pensionIncome(ctx, { age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA }) {
    const pensionA = pensionOf(ctx, 'A', age, singlePerson, factor, isSurvivorPeriod, deceasedIsA),
      pensionB = pensionOf(ctx, 'B', ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA);
    const pension = pensionA + pensionB;
    return { pensionA, pensionB, pension };
  }
  // The same household pension as pensionIncome, returned as the sum with positional arguments (no result object): the bond
  // reserve's net sizing reads it for each year of its window (US, Step 5, src/us/core/withdrawals/reserve-size.js).
  export function pensionTotal(ctx, age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA) {
    return pensionOf(ctx, 'A', age, singlePerson, factor, isSurvivorPeriod, deceasedIsA) + pensionOf(ctx, 'B', ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA);
  }
