// The bond reserve's net sizing (Canada): the household's CPP / QPP, OAS and pensions in a year

import { pensionTotal } from '../../../shared/core/income/pension-income.js';
import { cppAndOasIncome } from '../income/cpp-oas.js';

  // The household's guaranteed income in projection year `y` at price level `factor`: CPP and OAS as cppAndOasIncome pays them (gross:
  // before the OAS recovery tax; the survivor's from the death year on) plus the pensions (pensionTotal). The income-tested benefits
  // (GIS and the provincial ones) are not in it: they depend on the draws the reserve is sized for. `ageA` / `ageB` are the partners'
  // ages in year `y` (a single person's `ageB` is never read). Called only under net sizing.
  export function guaranteedIncomeAt(ctx, y, ageA, ageB, factor, singlePerson, deathYear, deceasedIsA) {
    const survivor = y >= deathYear,
      { cppA, cppB, oasGrossA, oasGrossB } = cppAndOasIncome(ctx, { age: ageA, ageB, singlePerson, factor, isSurvivorPeriod: survivor, deceasedIsA, year: y });
    return cppA + cppB + oasGrossA + oasGrossB + pensionTotal(ctx, ageA, ageB, singlePerson, factor, survivor, deceasedIsA);
  }
