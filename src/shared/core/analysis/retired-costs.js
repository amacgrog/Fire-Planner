// A year's costs once everyone is retired, in today's dollars and by kind: what the spending box leaves out

import { displayValueOf } from '../format/display-value.js';
import { firstRetiredYear } from '../projection/retirement-row.js';

  // The first row a year's usual costs can be read from: everyone is retired, the year is whole (`share`), and no home is bought in it (the
  // down payment and closing costs are in its `housing`). Null when there is none in the first three years, or when a partner has died by
  // then: a death year's loans are paid off at once, and later years are one person's.
  function usualYear(inputs, rows) {
    const couple = !inputs.singlePerson,
      from = Math.max(firstRetiredYear(inputs.ageA, inputs.retireAgeA), couple ? firstRetiredYear(inputs.ageB, inputs.retireAgeB) : 0),
      bought = inputs.tenure === 'rentThenBuy' ? Math.max(0, Math.round(inputs.buyAge - inputs.ageA)) : -1,
      death = couple && inputs.survivorEnabled ? inputs.survivorDeathAge - (inputs.survivorPartner === 'A' ? inputs.ageA : inputs.ageB) : Infinity;
    return rows.find((r) => r.year >= from && r.year < from + 3 && r.year < death && (r.share ?? 1) === 1 && r.year !== bought && !r.homeMove) ?? null;
  }
  // { row, total, everyday, home, health, loans, other, oneTime } or null, also when nothing comes on top of the everyday spending. Tax and
  // one-time costs are not in it (`oneTime`: that year has some). The parts on top are to the nearest $100 and `total` is their sum.
  export function retiredCosts(inputs, rows) {
    const row = usualYear(inputs, rows);
    if (row === null) return null;
    const today = (n, step) => Math.round(displayValueOf('real', inputs.inflation, n, row.year, row.cumFactor) / step) * step,
      everyday = today(row.baseSpend, 1),
      home = today(row.housing, 100),
      health = today(row.healthcare + row.ltc + (row.medicalCare ?? 0), 100),
      loans = today(row.loanPayment, 100),
      other = today(row.extraExpense, 100), // (what other assets cost to keep is in it)
      added = home + health + loans + other;
    return added > 0 ? { row, total: everyday + added, everyday, home, health, loans, other, oneTime: row.lumpExpense >= 1 } : null;
  }
