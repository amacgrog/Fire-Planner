// The working years whose retirement contributions are paid for by withdrawals, read from a projection's rows

import { displayValueOf } from '../format/display-value.js';

  // Amounts of a dollar or less (rounding left over from the solvers) are nothing.
  const DUST = 1;

  // Whether somebody has retired by the year of `row`. A year in which a partner retires part-way (a retirement age of 60.5) counts as
  // retired: its contributions and its draws fall in different months. The engine lowers a dying partner's retirement age to the death;
  // `inputs` does not, so from the death on only the survivor is asked.
  function someoneRetired(row, inputs) {
    const dead = row.year >= deathYearOf(inputs) ? inputs.survivorPartner : null,
      retiredA = dead !== 'A' && row.age >= Math.floor(inputs.retireAgeA),
      retiredB = !inputs.singlePerson && dead !== 'B' && row.ageB >= Math.floor(inputs.retireAgeB);
    return retiredA || retiredB;
  }

  // The year index of a modeled death (Infinity without one), as runProjection has it.
  function deathYearOf(inputs) {
    if (inputs.singlePerson || !inputs.survivorEnabled) return Infinity;
    return inputs.survivorDeathAge - (inputs.survivorPartner === 'A' ? inputs.ageA : inputs.ageB);
  }

  // A one-off cost explains the year's draw: a one-time expense, another asset or a home bought (futureHomePurchase's buyYear), or a death
  // (the loans are paid off in that year). Canada's RESP contributions are in lumpExpense every year they are made, and are not one-off.
  export function oneOffYear(row, inputs) {
    return (
      row.homeMove !== undefined ||
      row.lumpExpense - (row.respContrib ?? 0) > DUST ||
      (row.assetBuy ?? 0) > DUST ||
      (inputs.tenure === 'rentThenBuy' && row.year === Math.max(0, Math.round(inputs.buyAge - inputs.ageA))) ||
      row.year === deathYearOf(inputs)
    );
  }

  // The years in which nobody has retired, money goes into retirement accounts and money is drawn from them in the same year: null
  // without any, else { from, to (Partner A's ages in the first and the last of them), penalty (the early-withdrawal penalties of those
  // years, in today's dollars; 0 in Canada), penaltyFrom, penaltyTo (the first and the last of them with a penalty; null without one) }. Only draws the household chose to live on count: `rmd` holds every forced payout (RMDs and
  // 72(t) payments; RRIF and LIF minimums) and `inheritedDraw` an inherited account's, and both are inside traditionalWithdrawn. A LIF's
  // payments beyond its minimum count, and so does an inherited account drawn as the last resort. Roth conversions and the RRSP meltdown
  // are on row keys of their own. An FHSA (inside `contributions`) saves for a home, not for retirement.
  export function contributionDraws(rows, inputs) {
    let from = null,
      to = null,
      penalty = 0,
      penaltyFrom = null,
      penaltyTo = null;
    for (const row of rows) {
      const paidIn = row.contributions - (row.contribFhsa ?? 0),
        traditional = row.traditionalWithdrawn - row.rmd - (row.inheritedDraw ?? 0) - (row.meltdownSpent ?? 0);
      if (!(paidIn > DUST) || !(traditional > DUST || row.rothWithdrawn > DUST)) continue;
      if (someoneRetired(row, inputs) || oneOffYear(row, inputs)) continue;
      if (from === null) from = row.age;
      to = row.age;
      if (row.earlyPenalty > DUST) {
        penaltyFrom ??= row.age;
        penaltyTo = row.age;
      }
      penalty += displayValueOf('real', inputs.inflation, row.earlyPenalty ?? 0, row.year, row.cumFactor);
    }
    return from === null ? null : { from, to, penalty, penaltyFrom, penaltyTo };
  }
