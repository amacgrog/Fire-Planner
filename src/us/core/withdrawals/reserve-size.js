// The bond reserve's net sizing (US, Step 5): the household's Social Security and pensions in a year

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
