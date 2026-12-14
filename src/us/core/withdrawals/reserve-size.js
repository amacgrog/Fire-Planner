// The bond reserve's net sizing (US, Step 5): the household's Social Security and pensions in a year, and the reserve's window of net draws

import { pct } from '../../../shared/core/format/numbers.js';
import { pensionTotal } from '../../../shared/core/income/pension-income.js';
import { paidBenefitYearly, survivorBenefitYearly, ssPaidShare } from '../income/social-security.js';

  // The household's guaranteed income in projection year `y` at price level `factor`: Social Security as socialSecurityIncome
  // pays it (each living partner's paidBenefitYearly, from the death year on the survivor's survivorBenefitYearly, at
  // ssPaidShare) plus the pensions as pensionIncome pays them (pensionTotal), summed `ss + pension`. `ageA` / `ageB` are the
  // partners' ages in year `y` (a single person's `ageB` is never read). Positional arguments, no allocation.
  export function guaranteedIncomeAt(ctx, y, ageA, ageB, factor, singlePerson, deathYear, deceasedIsA) {
    const paid = ssPaidShare(ctx, y),
      survivor = y >= deathYear;
    const ss = survivor
      ? survivorBenefitYearly(ctx, deceasedIsA, deathYear, ageA, ageB, factor, paid)
      : paidBenefitYearly(ctx, 'A', ageA, factor, paid) + (singlePerson ? 0 : paidBenefitYearly(ctx, 'B', ageB, factor, paid));
    return ss + pensionTotal(ctx, ageA, ageB, singlePerson, factor, survivor, deceasedIsA);
  }
  // Fills the reserve's window for year `year`: G[k], the guaranteed income of year `year + k` at this year's price level
  // (`factor`), and F[k], the survivor mask of that year (1 for a window year at or after a modeled death while this year is still
  // before it and the survivor spending is cut below 100%; else 0: in the survivor period this year's spending already carries
  // the cut), for k = 0 .. ceil(bondYears) - 1. G and F are the run's own Float64Array(16)s (bondYears <= 15). `age` / `ageB`
  // are this year's ages (the year loop's); a single person's `ageB` is null, and `ageB + k` is then a number the single branch
  // never reads. Returns true when any G[k] is above 0 or any F[k] is 1 (the net target then differs from the gross one), false
  // when the window holds no benefit and no cut (the caller then takes the gross expression itself, to the bit).
  export function fillReserveWindow(ctx, G, F, year, bondYears, age, ageB, factor, singlePerson, deathYear, deceasedIsA) {
    const n = Math.ceil(bondYears),
      cuts = year < deathYear && pct(ctx.inputs.survivorSpendingPct) < 1;
    let any = false;
    for (let k = 0; k < n; k++) {
      const g = guaranteedIncomeAt(ctx, year + k, age + k, ageB + k, factor, singlePerson, deathYear, deceasedIsA),
        f = cuts && year + k >= deathYear ? 1 : 0;
      G[k] = g;
      F[k] = f;
      if (g > 0 || f === 1) any = true;
    }
    return any;
  }
  // The net reserve target over the window fillReserveWindow filled (called only when it returned true): each whole year's
  // net draw max(0, spend - F[k] × cutD - G[k]) summed in k order, plus the fractional year's share of the next one's. `cutD` is
  // the survivor's spending cut in this year's dollars: the base spending's part the survivor no longer spends (the engine cuts
  // the base spending only).
  export function netReserveTarget(G, F, spend, cutD, bondYears) {
    const whole = Math.floor(bondYears),
      frac = bondYears - whole;
    let sum = 0;
    for (let k = 0; k < whole; k++) sum += Math.max(0, spend - F[k] * cutD - G[k]);
    if (frac > 0) sum += frac * Math.max(0, spend - F[whole] * cutD - G[whole]);
    return sum;
  }
