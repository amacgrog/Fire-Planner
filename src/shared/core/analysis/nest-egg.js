// The nest egg a year's spending needs: its ongoing cost over the withdrawal rate plus the debt still owed

import { balanceValueOf, displayValueOf } from '../format/display-value.js';
import { pct } from '../format/numbers.js';
import { firstRetiredYear, stopsWorkingAge } from '../projection/retirement-row.js';
import { futureHomePurchase, loanSchedules, mortgageSchedule } from '../income/spending-and-loans.js';
import { homeInYear, planHomes } from '../income/home-moves.js';
import { fiMultiple } from './decisions.js';
import { earlyPremium } from '#country/core/seam-earlyPremium';

  // The debt payments in `year`'s whole-year expense (projectedExpense) and the balances owed as that year opens, in nominal
  // dollars at the plan's assumed inflation. A home bought or a loan taken in that very year counts what it borrows; one that
  // starts later is not counted (its payments are not in the year's expense either), nor is a loan an asset's sale has paid by
  // the end of the year.
  function debtAt(ctx, year) {
    const inputs = ctx.inputs;
    let mortgagePaid = 0,
      mortgageOwed = 0,
      loansPaid = 0,
      loansOwed = 0;
    const homes = planHomes(ctx),
      moved = homes === null ? null : homeInYear(homes, year);
    if (moved !== null) {
      if (moved.buys) {
        const s = moved.schedule;
        mortgagePaid = (year === 0 ? s.fullYear0 : s.payments[year]) || 0;
        mortgageOwed = (year === moved.year ? moved.loan : s.balances[year - 1]) || 0;
      }
    } else if (inputs.tenure === 'own') {
      const s = mortgageSchedule(ctx);
      mortgagePaid = (year === 0 ? s.fullYear0 : s.payments[year]) || 0;
      mortgageOwed = (year === 0 ? Number(inputs.mortgage) : s.balances[year - 1]) || 0;
    } else if (inputs.tenure === 'rentThenBuy') {
      const buy = futureHomePurchase(ctx, pct(inputs.homeGrowth)),
        s = buy.buySchedule;
      if (year >= buy.buyYear) {
        mortgagePaid = (year === 0 ? s.fullYear0 : s.payments[year]) || 0;
        mortgageOwed = (year === buy.buyYear ? s.principal : s.balances[year - 1]) || 0;
      }
    }
    loanSchedules(ctx).forEach((l, i) => {
      loansPaid += (year === 0 ? l.fullYear0 : l.payments[year]) || 0;
      if (year < l.startYear || year >= l.endYear) return;
      if (year === l.startYear) loansOwed += l.borrowed > 0 ? l.borrowed : year === 0 ? Math.max(0, Number(inputs.loans[i].balance) || 0) : 0;
      else loansOwed += l.balances[year - 1] || 0;
    });
    return { mortgagePaid, mortgageOwed, loansPaid, loansOwed };
  }
  // One nest egg: `expense` is the year's projected expense (nominal, debt payments included). Everything returned is in today's
  // dollars. The payments end when the debt is paid, so the multiple covers the ongoing cost only and the debt counts once.
  // So does a premium estimated by age (US): what it costs above Medicare until 65 is `insurance`, 0 for a typed one.
  function nestEggAt(ctx, expense, year) {
    const inputs = ctx.inputs,
      d = debtAt(ctx, year),
      early = earlyPremium(ctx, year),
      today = (n) => displayValueOf('real', inputs.inflation, n, year),
      ongoing = today(Math.max(0, expense - d.mortgagePaid - d.loansPaid - (early === null ? 0 : early.inYear))),
      insurance = early === null ? 0 : today(early.total),
      debt = today(d.mortgageOwed + d.loansOwed);
    return {
      year,
      ongoing,
      debt,
      debtKind: d.loansOwed <= 0 ? 'mortgage' : d.mortgageOwed <= 0 ? 'loans' : 'debt',
      insurance,
      total: early === null ? ongoing * fiMultiple(inputs) + debt : ongoing * fiMultiple(inputs) + debt + insurance,
    };
  }
  // Both nest eggs of a run `sim` of ctx's inputs: today's (year 0) and the first year everyone is retired.
  export function nestEggs(ctx, sim) {
    const inputs = ctx.inputs,
      yearA = firstRetiredYear(inputs.ageA, stopsWorkingAge(inputs, 'A'));
    return {
      now: nestEggAt(ctx, sim.currentExpense, 0),
      retirement: nestEggAt(ctx, sim.retirementExpense, inputs.singlePerson ? yearA : Math.max(yearA, firstRetiredYear(inputs.ageB, stopsWorkingAge(inputs, 'B')))),
    };
  }
  // Today's savings against a nest egg, both in today's dollars, as a whole percent (at most 999).
  export function fundedPercent(savings, egg) {
    return egg.total > 0 ? Math.min(999, (savings / egg.total) * 100).toFixed(0) : '0';
  }
  // Partner A's first age with savings of at least `target` (today's dollars), or null: today's `savings`, else the first year end
  // that reaches it. A year-end balance is reached a birthday later and is priced at that day's prices, so it is compared, and
  // the age counted, at the start of the next year. `rows` is a run that keeps working; `inputs` give the age and the plan's inflation.
  export function nestEggAge(rows, target, savings, inputs) {
    if (savings >= target) return inputs.ageA;
    for (let i = 0; i < rows.length; i++) {
      if (balanceValueOf('real', inputs.inflation, rows[i].investable, rows[i]) >= target) return rows[i].age + 1;
    }
    return null;
  }
