// pensionIncome: a partner's pension and annuity income for one year

  // One partner's own pension at age `age`: covered by ctx.inputs.pensionCoverage (a single person always uses Partner A's) from the
  // start age, times `factor`.
  function ownPension(inputs, p, age, singlePerson, factor) {
    if (p === 'A') return ((singlePerson || inputs.pensionCoverage === 'a' || inputs.pensionCoverage === 'both') && age >= inputs.pensionStartAgeA ? inputs.pensionYearlyA : 0) * factor;
    return (!singlePerson && (inputs.pensionCoverage === 'b' || inputs.pensionCoverage === 'both') && age >= inputs.pensionStartAgeB ? inputs.pensionYearlyB : 0) * factor;
  }
  // The part of the late partner's pension (`late` 'A' or 'B') that goes on to the survivor of a couple: pensionSurvivorPctA/B of it, 0 by
  // default. `lateAge` is the age the late partner would be: a pension that had not started goes on from its own start age.
  export function continuedPension(ctx, late, lateAge, factor) {
    const share = late === 'A' ? ctx.inputs.pensionSurvivorPctA : ctx.inputs.pensionSurvivorPctB;
    return share > 0 ? (ownPension(ctx.inputs, late, lateAge, false, factor) * share) / 100 : 0;
  }
  // One partner's pension for the year (`p` 'A' or 'B'); 0 for the deceased partner in the survivor period, whose continued part is the
  // survivor's. Positional arguments, no allocation: pensionIncome and pensionTotal both read it.
  function pensionOf(ctx, p, age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA) {
    const a = p === 'A';
    if (isSurvivorPeriod && !!deceasedIsA === a) return 0;
    const own = ownPension(ctx.inputs, p, a ? age : ageB, singlePerson, factor);
    return isSurvivorPeriod ? own + continuedPension(ctx, a ? 'B' : 'A', a ? ageB : age, factor) : own;
  }
  // Pension income for the year (which partner(s) are covered is set by
  // ctx.inputs.pensionCoverage; the single-person case always uses Partner A's
  // pension). The deceased partner's pension drops out in the survivor period, but for the part that goes on to the survivor.
  export function pensionIncome(ctx, { age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA }) {
    const pensionA = pensionOf(ctx, 'A', age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA),
      pensionB = pensionOf(ctx, 'B', age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA);
    const pension = pensionA + pensionB;
    return { pensionA, pensionB, pension };
  }
  // The same household pension as pensionIncome, returned as the sum with positional arguments (no result object): the bond
  // reserve's net sizing reads it for each year of its window (src/<country>/core/withdrawals/reserve-size.js).
  export function pensionTotal(ctx, age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA) {
    return pensionOf(ctx, 'A', age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA) + pensionOf(ctx, 'B', age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA);
  }
  // The printed report's row for a pension that goes on after the modeled death: the late partner's only, [] at 0.
  export function continuedPensionRows(s) {
    const late = s.survivorPartner,
      share = s['pensionSurvivorPct' + late];
    return !s.singlePerson && s.survivorEnabled && share > 0 ? [[`Partner ${late}'s pension after their death`, `${share}% goes on to Partner ${late === 'A' ? 'B' : 'A'}`]] : [];
  }
