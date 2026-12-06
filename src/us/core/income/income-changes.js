// Income changes (US): the change active for a partner at an age, and the base pay in force

import { rowActiveAt, rowEndMonth, rowHasMonths, rowStartMonth, uiWeeksAfterStart, windowDepositFraction } from '../../../shared/core/income/year-share.js';

  // The income change of partner `p` ('A' | 'B') active at the partner's own age `age`: the one that started latest among those
  // active (rowActiveAt: start age through end age, inclusive; the spending tiers' rule); on a tie of start ages the later start
  // month (a missing month is January), then the first row. null when none is active or the list is missing (a hand-built test
  // profile).
  export function activeIncomeChange(inputs, p, age) {
    const rows = inputs.incomeChanges;
    let best = null;
    const single = inputs.singlePerson;
    if (rows !== undefined)
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if ((single ? 'A' : r.owner) === p && rowActiveAt(r, age) && (best === null || r.startAge > best.startAge || (r.startAge === best.startAge && rowStartMonth(r) > rowStartMonth(best)))) best = r;
      }
    return best;
  }
  // The income change of partner `p` active in month `k` (1..12) of the year at age `age`: the latest start, compared as
  // (startAge, startMonth), among the rows active in that month; on a tie the first row. null when none.
  export function activeIncomeChangeInMonth(inputs, p, age, k) {
    const rows = inputs.incomeChanges;
    let best = null;
    const single = inputs.singlePerson;
    if (rows !== undefined)
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if ((single ? 'A' : r.owner) !== p || !(r.startAge <= age && age <= r.endAge)) continue;
        if (!((age > Math.ceil(r.startAge) || k >= rowStartMonth(r)) && (age < Math.floor(r.endAge) || k <= rowEndMonth(r)))) continue;
        if (best === null || r.startAge > best.startAge || (r.startAge === best.startAge && rowStartMonth(r) > rowStartMonth(best))) best = r;
      }
    return best;
  }
  // Whether a row of partner `p` (every row in a single-person plan) starts after January or ends before December in the
  // year at age `age`: that year's base pay is weighted by month; any other year takes the whole-year path.
  export function incomeChangeBoundary(inputs, p, age) {
    const rows = inputs.incomeChanges;
    const single = inputs.singlePerson;
    if (rows !== undefined)
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if ((single ? 'A' : r.owner) !== p) continue;
        if ((age === Math.ceil(r.startAge) && rowStartMonth(r) > 1) || (age === Math.floor(r.endAge) && rowEndMonth(r) < 12)) return true;
      }
    return false;
  }
  // The yearly base pay of partner `p` at age `age` from the year's change alone, in today's dollars before income growth: 0
  // when the active change is "Unemployed", its amount otherwise, else incomeA / incomeB. The IRMAA work-stoppage test reads it.
  export function basePayWhole(inputs, p, age) {
    const r = activeIncomeChange(inputs, p, age);
    return r === null ? (p === 'A' ? inputs.incomeA : inputs.incomeB) : r.unemployed ? 0 : r.amount;
  }
  // The base pay of partner `p` over months `from`..12 of the year at age `age`, as a share of a yearly amount: each month's
  // pay (the change active that month; "Unemployed" pays 0; none: incomeA / incomeB) summed, over 12. Today's dollars.
  export function basePayMonths(inputs, p, age, from) {
    const base = p === 'A' ? inputs.incomeA : inputs.incomeB;
    let sum = 0;
    for (let k = from; k <= 12; k++) {
      const r = activeIncomeChangeInMonth(inputs, p, age, k);
      sum += r === null ? base : r.unemployed ? 0 : r.amount;
    }
    return sum / 12;
  }
  // Withdrawal timing (fraction f > 0): partner `p`'s base pay over months `from`..12 of the year at age `age`, each run of
  // consecutive months with the same active change weighted by its window's deposit fraction (windowDepositFraction over the
  // period from `from`): the sum of pay x months / 12 x fraction. Today's dollars before income growth. Allocates nothing.
  export function basePayTimed(inputs, p, age, from, f) {
    const base = p === 'A' ? inputs.incomeA : inputs.incomeB;
    let sum = 0,
      lo = from,
      cur = activeIncomeChangeInMonth(inputs, p, age, from);
    for (let k = from + 1; k <= 13; k++) {
      const r = k <= 12 ? activeIncomeChangeInMonth(inputs, p, age, k) : undefined;
      if (r === cur) continue;
      const pay = cur === null ? base : cur.unemployed ? 0 : cur.amount;
      if (pay !== 0) sum += ((pay * (k - lo)) / 12) * windowDepositFraction(lo, k - 1, from, f);
      lo = k;
      cur = r;
    }
    return sum;
  }
  // The yearly base pay of partner `p` at age `age`, in today's dollars before income growth: weighted by month in a year a
  // month-dated change starts or ends (incomeChangeBoundary), else the whole-year pay (basePayWhole).
  export function basePayAt(inputs, p, age) {
    return incomeChangeBoundary(inputs, p, age) ? basePayMonths(inputs, p, age, 1) : basePayWhole(inputs, p, age);
  }
  // Partner `p`'s unemployment benefit at age `age`, in today's dollars. An "Unemployed" change's weeks W = min(52, weeks) (a row with months: also at most 52/12 a month of its own
  // start month through end month) run
  // from its start month at 52/12 weeks a month: a row that is the change active in its own start month pays, in its start
  // year, the weeks to December (less those before the plan start month `m` in a stub year 0), and the next year the rest
  // (the spill, less the weeks before `m` when that year is a stub year 0). `m` is the plan start month in a stub year 0, else
  // 0. Without months a row pays W in its start year, as before. The caller multiplies by the year's price level and pays it
  // only while the partner is under the (death-clamped) retirement age.
  export function unemploymentBenefitAt(inputs, p, age, m = 0) {
    const rows = inputs.incomeChanges;
    const single = inputs.singlePerson;
    let total = 0;
    if (rows !== undefined)
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!r.unemployed || (single ? 'A' : r.owner) !== p) continue;
        const start = age === r.startAge;
        if (!start && age !== r.startAge + 1) continue;
        const ms = rowStartMonth(r);
        if (activeIncomeChangeInMonth(inputs, p, r.startAge, ms) !== r) continue;
        let W = Math.min(52, r.weeks);
        // a row with months pays only while it runs: at most 52/12 weeks for each month from its start month through its end month
        if (rowHasMonths(r)) W = Math.min(W, 52 * ((Math.floor(r.endAge) - Math.ceil(r.startAge)) * 12 + rowEndMonth(r) - ms + 1) / 12);
        const first = 52 * (13 - ms) / 12;
        if (start) {
          const w = Math.min(W, first);
          total += r.benefitWeekly * (m > ms ? Math.max(0, w - 52 * (m - ms) / 12) : w);
        } else if (W > first) total += r.benefitWeekly * (m > 0 ? uiWeeksAfterStart(W - first, m) : W - first);
      }
    return total;
  }
