// Spending tiers, growth factors, mortgage and loan schedules, lump expenses

import { pct } from '../format/numbers.js';
import { assetBuyMonth, assetBuyYear, assetSaleYear, assetSellMonth } from './other-assets.js';
import { planStartMonthOf, rowStartMonth } from './year-share.js';

  // Mortgage payoff and rent-then-buy fields that both engines return.
  // Months PR 3: payoffYearIdx / payoffCalMonth are the reading schedule's last payment (the purchase mortgage for rent then
  // buy, else the mortgage) under the still-owed rule (stillOwed): null with no payment (no balance, a cash purchase) or when
  // still owed at the end of the projection. buyCalMonth (rent then buy, else null) is the purchase mortgage's first payment
  // month: the cash month b, or without a buy month the plan start month for a year-0 purchase in a stub, else 1 (January).
  // buyYearIdx (rent then buy, else null) is the purchase's year index (futureHomePurchase's buyYear), so the hints never
  // re-derive it.
  export function mortgageResultAges(ctx, futureBuy, schedule) {
    const rtb = ctx.inputs.tenure === 'rentThenBuy',
      payoffYear = rtb ? futureBuy.payoffYear : schedule.payoffYear,
      s = rtb ? futureBuy.buySchedule : schedule,
      paid = s.lastPayYear !== null && !stillOwed(s, projectionLastYear(ctx.inputs)),
      m = planStartMonthOf(ctx.inputs);
    return {
      payoffAge: payoffYear === null ? null : ctx.inputs.ageA + payoffYear,
      buyAge: rtb ? ctx.inputs.buyAge : null,
      payoffYearIdx: paid ? s.lastPayYear : null,
      payoffCalMonth: paid ? s.lastPayMonth : null,
      buyCalMonth: !rtb ? null : futureBuy.buyMonth !== 0 ? futureBuy.buyMonth : futureBuy.buyYear === 0 && m !== 0 ? m : 1,
      buyYearIdx: rtb ? futureBuy.buyYear : null,
    };
  }
  // Months PR 3: the projection's last year index, the rule both runProjection year loops use for their length (the loop runs
  // `year <= projectionYears`: Partner A's years to life expectancy, in a couple the larger with Partner B's).
  export function projectionLastYear(inputs) {
    const years = inputs.singlePerson
      ? Math.max(0, inputs.lifeExpectancyA - inputs.ageA)
      : Math.max(0, inputs.lifeExpectancyA - inputs.ageA, inputs.lifeExpectancyB - inputs.ageB);
    return Math.floor(years);
  }
  // Months PR 3: a schedule with a last payment is still owed when its balance at the horizon is 1 or more, or its last
  // payment falls after the projection's last year.
  function stillOwed(s, lastYear) {
    return s.balances[s.balances.length - 1] >= 1 || s.lastPayYear > lastYear;
  }
  // Months PR 3: a loan's payoff from its schedule (loanSchedule) for a projection ending in year lastYear. A sale inside the
  // projection that pays a balance: { sale: true, year: endYear } (the note reads the asset's sell month itself). Otherwise the
  // last payment { sale: false, year, month }, or { sale: false, year: null, month: null } when still owed (stillOwed; a balance never paid
  // off, a sale after the projection, and a loan that borrows but starts after the horizon, so makes no payment, included);
  // null when no payment was made and nothing is paid at a sale.
  export function loanPayoffOf(schedule, lastYear) {
    const { endYear, payoff } = schedule,
      sold = Number.isFinite(endYear);
    if (sold && endYear <= lastYear && payoff > 0) return { sale: true, year: endYear };
    if (schedule.lastPayYear === null) {
      if (schedule.balances[schedule.balances.length - 1] >= 1 || (sold && payoff > 0) || (schedule.borrowed > 0 && !(sold && endYear <= lastYear)))
        return { sale: false, year: null, month: null };
      return null;
    }
    if (stillOwed(schedule, lastYear)) return { sale: false, year: null, month: null };
    return { sale: false, year: schedule.lastPayYear, month: schedule.lastPayMonth };
  }
  // Months PR 3: loan row i's payoff over the loan horizon, for the projection's last year.
  export function loanPayoffFor(ctx, i) {
    return loanPayoffOf(loanSchedule(ctx, i, loanHorizon(ctx)), projectionLastYear(ctx.inputs));
  }
  // Months PR 3: the rent-then-buy purchase's cash month b: 0 when buyMonth is not an integer 2..12 (today's path), else
  // buyMonth, raised to the plan start month for a purchase in year 0 of a stub. The raw month b0 is buyMonth itself.
  export function buyMonthOf(inputs, buyYear) {
    const b = buyMonthRaw(inputs);
    if (b === 0) return 0;
    const m = planStartMonthOf(inputs);
    return buyYear === 0 && m !== 0 ? Math.max(b, m) : b;
  }
  function buyMonthRaw(inputs) {
    const b = inputs.buyMonth;
    return Number.isInteger(b) && b >= 2 && b <= 12 ? b : 0;
  }
  // One "other loan"'s payment for the year (l: its loanSchedule). In the survivor period the remaining balance is paid off as a
  // lump sum in the year of death (approximating debts settled through probate) and nothing is owed after. A loan that has not
  // started by the death year owes nothing then (its schedule is 0 before its start year; PR 6), nor does one that borrows in
  // year 0 (PR 7: a named loan of an asset bought this year). A loan named by a sold asset owes nothing after the sale year
  // (PR 7: the sale pays its `payoff`; the sale year's own pre-sale months are owed, see below).
  // Asset months (PR 3): after the sale year 0; in the sale year (before the death year, or the death year itself) the pre-sale
  // months' payments (payments[endYear]; 0 with no sell month), checked after the survivor rule so a death before the sale year
  // still pays nothing then.
  // Months PR 1: `full` reads year 0's whole-year payment (fullYear0) for the reserve sizing of a stub year 0.
  export function loanYearPayment(ctx, l, i, year, deathYear, isSurvivorPeriod, full = false) {
    if (year > l.endYear) return 0;
    if (isSurvivorPeriod && year > deathYear) return 0;
    if (year === l.endYear) return l.payments[year] || 0;
    if (year === deathYear) return year > 0 ? l.balances[year - 1] : l.startYear > 0 || l.borrowed > 0 ? 0 : Number(ctx.inputs.loans[i]?.balance) || 0;
    return (full && year === 0 ? l.fullYear0 : l.payments[year]) || 0;
  }
  // The year's total "other loans" payment, and the cash borrowed by the loans that start this year (PR 6: none from the death
  // year on in the survivor period, so a loan due to start then never starts). Months PR 1: `loanPaymentFull` is the year's
  // payment of a whole year (fullYear0 in a stub year 0, `stub` true; the reserve sizing reads it), else loanPayment itself.
  export function loanPaymentForYear(ctx, { year, deathYear, isSurvivorPeriod, loans, stub = false }) {
    let loanPayment = 0,
      loanPaymentFull = 0,
      loanCash = 0;
    const borrowing = !(isSurvivorPeriod && year >= deathYear);
    for (let i = 0; i < loans.length; i++) {
      const l = loans[i];
      loanPayment += loanYearPayment(ctx, l, i, year, deathYear, isSurvivorPeriod);
      if (stub) loanPaymentFull += loanYearPayment(ctx, l, i, year, deathYear, isSurvivorPeriod, true);
      if (borrowing && l.startYear === year && l.borrowed > 0) loanCash += l.borrowed;
    }
    return { loanPayment, loanCash, loanPaymentFull: stub ? loanPaymentFull : loanPayment };
  }
  // PR 6: a fixed-term loan's start year (years from today) from its start age (Partner A's): 0 for a revolving row, a row
  // without a start age (every save before PR 6) or one at or below today's age, which runs from its remaining balance.
  export function loanStartYear(loan, ageA) {
    if (!loan || loan.type === 'revolving') return 0;
    const a = loan.startAge;
    if (typeof a !== 'number' || !Number.isFinite(a)) return 0;
    return Math.max(0, Math.round(a - ageA));
  }
  // PR 7: the other asset that names loan row i (its `loan` is i; the normalizer lets one asset at most name a row), or null. A
  // Canada plan has no otherAssets key, and a plan without assets an empty list: both read null.
  export function assetNamingLoan(inputs, i) {
    const assets = inputs.otherAssets;
    if (!Array.isArray(assets) || assets.length === 0) return null;
    for (let k = 0; k < assets.length; k++) if (assets[k] && assets[k].loan === i) return assets[k];
    return null;
  }
  // PR 7: loan row i's start year. A loan named by an asset starts with it (its own start age is ignored): 0 for an owned asset,
  // the buy year for a bought one; any other row, loanStartYear (PR 6).
  export function loanStartYearOf(inputs, i) {
    const a = assetNamingLoan(inputs, i);
    if (a === null) return loanStartYear(inputs.loans[i], inputs.ageA);
    return a.owned ? 0 : assetBuyYear(a, inputs.ageA);
  }
  // The amount loan row i still needs before the projection pays it ('principal', 'balance' or 'term'), or null. It reads the row as
  // loanSchedule() does: a loan that starts later borrows its principal, any other runs from its balance. A rate of 0 is a real one.
  export function loanMissing(inputs, i) {
    const loan = inputs.loans[i],
      lacks = (key) => !(Number(loan[key]) > 0);
    if (loan.type === 'revolving') return lacks('balance') ? 'balance' : null;
    const asset = assetNamingLoan(inputs, i),
      borrows = asset === null ? loanStartYearOf(inputs, i) > 0 : !asset.owned,
      amount = borrows ? 'principal' : 'balance';
    return lacks(amount) ? amount : lacks('term') ? 'term' : null;
  }
  export function mortgagePayment(principal, annualRate, years) {
    if (!principal || !years) return 0;
    const r = annualRate / 12,
      n = years * 12;
    return r ? (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : principal / n;
  }
  // Growth multiplier for an "add another" income/expense item at `year`
  // (years from today). `followGrowth` items track the engine's own running
  // inflation factor (expenses — so the historical backtest uses actual
  // historical inflation) or the Annual income growth factor (income); the
  // rest compound at their own `growth` rate. Amounts are entered in today's
  // dollars, so growth runs from today, not from the item's start age.
  // The household spending figure in force at a given Partner A age, in
  // nominal dollars: the active spending change that started latest (a change
  // is active from its start age through its end age, inclusive), grown by
  // its own rule; otherwise the base "Annual household spending" inflated.
  export function baseSpendingNominal(ctx, age, year, inflationFactor, incomeFactor) {
    let best = null;
    for (const t of ctx.inputs.spendingTiers)
      if (age >= t.startAge && age <= t.endAge && (!best || t.startAge > best.startAge)) best = t;
    return best
      ? best.amount * itemGrowthFactor(best, year, 'expense', inflationFactor, incomeFactor)
      : ctx.inputs.spending * inflationFactor;
  }
  export function itemGrowthFactor(item, year, kind, inflationFactor, incomeFactor) {
    if (item.flat) return 1; // fixed dollar amount at the occurrence — no growth
    if (item.followGrowth) return kind === 'income' ? incomeFactor : inflationFactor;
    return Math.pow(1 + pct(Number(item.growth) || 0), year);
  }
  // A one-time expense hits at its first age, and (if repeatEvery > 0) again
  // every repeatEvery years after that through untilAge.
  export function lumpExpenseHits(e, age) {
    const first = Math.round(e.age),
      every = Math.round(Number(e.repeatEvery) || 0);
    if (age === first) return true;
    return every > 0 && age > first && age <= e.untilAge && (age - first) % every === 0;
  }
  // A revolving row (a credit card or a line of credit; feedback B3), month by month for `months` months from today. Each month
  // the balance accrues a twelfth of the APR, then the payment is the larger of the fixed amount and the card's minimum (the
  // percent of that statement balance, at least the floor), never more than the balance. One APR for the whole run; no new
  // charges (they are spending). An absent key (or a non-number) reads as normalizeLists' default (tests and old snapshots pass raw rows);
  // null and '' read as 0, as the normalizer reads them.
  // payments[y] / balances[y]: each full year inside `months` (its payments; the balance at its end). payoffMonth: the 1-based
  // month the balance reaches 0 (null if not inside `months`); totalInterest to then; fixedFromMonth: the first month the fixed
  // amount sets the payment (null with none); floored: the 0/0/0 row read as a 1% minimum (feedback B5).
  // Months PR 1: `off` (0..11) is the plan start month less one: the months run from it, so the first year groups its 12 - off
  // months and every later year a calendar year (`months` counts from January of year 0, so the off months are not run).
  export function revolvingSchedule(loan, months, off = 0) {
    const fin = (v, d) => (v !== undefined && Number.isFinite(Number(v)) ? Number(v) : d),
      rate = pct(Math.max(0, fin(loan.rate, 0))) / 12,
      minFloor = Math.max(0, fin(loan.minFloor, 25)),
      fixed = Math.max(0, fin(loan.payment, 0)),
      // Feedback B5: a 0% minimum with a $0 floor and no payment reads as a 1% minimum, as normalizeLists stores it.
      floored = Math.max(0, fin(loan.minPct, 2)) === 0 && minFloor === 0 && fixed === 0,
      minPct = floored ? pct(1) : pct(Math.max(0, fin(loan.minPct, 2))),
      payments = [],
      balances = [];
    let balance = Math.max(0, Number(loan.balance) || 0),
      firstInterest = null,
      firstPayment = null,
      payoffMonth = null,
      fixedFromMonth = null,
      totalInterest = 0,
      paid = 0;
    for (let m = off; m < months; m++) {
      if (balance > 0) {
        const interest = balance * rate,
          owed = balance + interest,
          minimum = Math.min(owed, Math.max(owed * minPct, minFloor)),
          pay = Math.min(owed, Math.max(fixed, minimum));
        if (firstInterest === null) {
          firstInterest = interest;
          firstPayment = pay;
        }
        if (fixedFromMonth === null && fixed > 0 && fixed >= minimum) fixedFromMonth = m + 1 - off;
        balance = owed - pay;
        paid += pay;
        totalInterest += interest;
        if (balance <= 0) {
          balance = 0;
          payoffMonth = m + 1 - off;
        }
      }
      if (m % 12 === 11) {
        payments.push(paid);
        balances.push(balance);
        paid = 0;
      }
    }
    return { payments, balances, firstInterest, firstPayment, payoffMonth, totalInterest, fixedFromMonth, floored };
  }
  // The last year of the loan schedules: the longer partner's horizon (a single person's Partner B too, which only lengthens
  // it), never fewer than 71 years (0..70, the old fixed length), so a plan past year 70 still owes its balance.
  export function loanHorizon(ctx) {
    const { ageA, ageB, lifeExpectancyA, lifeExpectancyB } = ctx.inputs;
    return Math.max(70, Math.ceil(lifeExpectancyA - ageA) || 0, Math.ceil(lifeExpectancyB - ageB) || 0);
  }
  // Each loan's payments and balances for years 0..loanHorizon(ctx), at the plan's price level.
  export function loanSchedules(ctx) {
    const last = loanHorizon(ctx);
    return ctx.inputs.loans.map((_, i) => loanSchedule(ctx, i, last, 1));
  }
  // Loan row i's schedule for years 0..last: { payments, balances, startYear, borrowed, endYear, payoff }. PR 6: a fixed-term row with a future
  // start year s owes nothing before s and borrows `borrowed` at the start of s: its principal (today's dollars) grown by the
  // plan's inflation to s, times `ratio`, the run's price level at s over the plan's (1 in a standard run; a historical, Monte
  // Carlo or scenario path re-prices it in the year loops, as a future home purchase). Its schedule then runs from that balance
  // (its remaining balance is not read); principal 0 or term 0 borrows nothing. Every other row starts now (startYear 0,
  // borrowed 0), from its remaining balance.
  // PR 7: a row named by an other asset starts with it (loanStartYearOf). Named by a bought asset, it always borrows, in its buy
  // year (year 0 for a past buy age included; its balance is never read); named by an owned one, it runs from its balance now.
  // Named by an asset that is sold, it ends in the sale year: `endYear` is that year and `payoff` the balance owed at the sale,
  // and balances are 0 from endYear on, payments after it. Every other row: endYear Infinity, payoff 0.
  // Asset months (PR 3): a bought row pays from the asset's buy month b (assetBuyMonth) of its start year (in year 0 from the
  // later of b and the plan start month), and its fullYear0 counts from b (the raw month, as the home's). The sale stops the
  // month loop before the sell month s (assetSellMonth): payments[endYear] holds months 1..s-1 and payoff is the balance after
  // them (with no sell month, none: payoff is balances[endYear - 1] as before). Only a sale inside the horizon stops the loop;
  // a sale one year past it reads payoff from balances[last], and a later one has payoff 0.
  // Months PR 1: with a plan start month m (planStartMonthOf) a row that runs from year 0 makes its first payment in month m of
  // year 0 (its month loop starts at m - 1); the term counts Math.ceil(term) * 12 payments from that first month (with no month,
  // the same years as `year - s < term`). `fullYear0` is year 0's payment of a whole year (the schedule's payments[0] without the
  // month; projectedExpense and the reserve sizing read it).
  // Months PR 3: a row that borrows in a future start year s with no asset naming it starts at its start month
  // (rowStartMonth: its loop starts at month startMonth - 1 of year s, and the term's payments run from there, so its last year
  // is partial); a row running now, or one an asset names, ignores a stored month. The borrowed cash stays whole in year s.
  // lastPayYear / lastPayMonth (1..12) are the last payment the loop makes (null with none, or when an asset's sale inside the
  // horizon stops the loop with a payment still due: it is paid at the sale). The revolving branch returns the same keys in the
  // same order (its last payment from revolvingSchedule's payoffMonth, null when not paid off), so the loans array keeps one shape.
  export function loanSchedule(ctx, i, last, ratio = 1) {
    const loan = ctx.inputs.loans[i],
      m = planStartMonthOf(ctx.inputs);
    if (loan.type === 'revolving') {
      const roff = m === 0 ? 0 : m - 1,
        { payments, balances, payoffMonth } = revolvingSchedule(loan, (last + 1) * 12, roff),
        idx = payoffMonth === null ? -1 : payoffMonth - 1 + roff; // the payoff month counted from January of year 0
      return {
        payments, balances, startYear: 0, borrowed: 0, endYear: Infinity, payoff: 0,
        fullYear0: m === 0 ? payments[0] : revolvingSchedule(loan, 12).payments[0],
        lastPayYear: idx < 0 ? null : Math.floor(idx / 12),
        lastPayMonth: idx < 0 ? null : (idx % 12) + 1,
      };
    }
    const asset = assetNamingLoan(ctx.inputs, i),
      s = loanStartYearOf(ctx.inputs, i),
      borrows = asset === null ? s > 0 : !asset.owned;
    let term = Math.max(0, Number(loan.term) || 0),
      borrowed = 0,
      balance;
    if (borrows) {
      const p = Math.max(0, Number(loan.principal) || 0);
      borrowed = p > 0 && term > 0 ? p * Math.pow(1 + pct(ctx.inputs.inflation), s) * ratio : 0;
      balance = borrowed;
    } else balance = Math.max(0, Number(loan.balance) || 0);
    let rate = pct(Number(loan.rate) || 0) / 12,
      // Fixed at origination by the original principal and term, not
      // recalculated from today's balance — see mortgageSchedule() for
      // why. Falls back to the current balance if no original principal
      // is entered. A future loan's payment is set by what it borrows.
      originalPrincipal = borrows ? borrowed : Number(loan.principal) > 0 ? Number(loan.principal) : balance,
      scheduled = mortgagePayment(originalPrincipal, pct(Number(loan.rate) || 0), term),
      payments = [],
      balances = [];
    // the asset's buy month (1 for an owned row or no asset), and where year 0's whole year counts from
    const bm = asset === null ? 1 : assetBuyMonth(asset),
      off = s === 0 ? Math.max(bm, m || 1) - 1 : asset === null ? rowStartMonth(loan) - 1 : bm - 1,
      fullOff = s === 0 ? bm - 1 : 0,
      n = Math.ceil(term) * 12,
      balance0 = balance,
      endYear = asset === null ? Infinity : assetSaleYear(asset, ctx.inputs.ageA),
      saleStop = asset === null ? 12 : assetSellMonth(asset) - 1; // the months paid in the sale year
    let k = 0, // the payments made from the first month
      lastPayYear = null,
      lastPayMonth = null;
    for (let year = 0; year <= last; year++) {
      let paid = 0;
      const end = year < endYear ? 12 : year === endYear ? saleStop : 0;
      for (let month = year === s ? off : 0; month < end && balance > 0 && year >= s && k < n; month++, k++) {
        let interest = balance * rate,
          principal = Math.min(
            balance,
            Math.max(0, scheduled - interest) + (Number(loan.extra) || 0),
          );
        balance -= principal;
        paid += interest + principal;
        lastPayYear = year;
        lastPayMonth = month + 1;
      }
      payments.push(paid);
      balances.push(year < s || year >= endYear ? 0 : Math.max(0, balance));
    }
    // year 0's whole year: the payments of months fullOff..11 from the opening balance (the same steps as the loop above)
    let fullYear0 = payments[0];
    if (s === 0 && off !== fullOff) {
      let b = balance0;
      fullYear0 = 0;
      for (let month = fullOff; month < 12 && b > 0 && month - fullOff < n; month++) {
        let interest = b * rate,
          principal = Math.min(b, Math.max(0, scheduled - interest) + (Number(loan.extra) || 0));
        b -= principal;
        fullYear0 += interest + principal;
      }
    }
    let payoff = 0;
    if (endYear <= last) {
      // the loop stopped at the sale: the balance then (no payment after it), and a payment still due is paid at the sale
      payoff = Math.max(0, balance);
      if (endYear <= 0) fullYear0 = 0;
      if (balance > 0 && k < n) {
        lastPayYear = null;
        lastPayMonth = null;
      }
    } else if (endYear - 1 <= last) payoff = balances[endYear - 1];
    return { payments, balances, startYear: s, borrowed, endYear, payoff, fullYear0, lastPayYear, lastPayMonth };
  }
  // Builds a payment/balance schedule for a mortgage that doesn't start
  // until startYear (used for a future home purchase), indexed 0..maxYear
  // so it lines up directly with the main simulation loop; zero before
  // startYear and after payoff.
  // Months PR 1: `off` (the plan start month less 1; only for a purchase in year 0 of a stub) starts year 0's month loop there,
  // and the term counts Math.ceil(termYears) * 12 payments from the first (with off 0, the same years as before). fullYear0 and
  // fullInterest0 are year 0's payment and interest of a whole year (projectedExpense and the return read them).
  // Months PR 3: `off` is also the purchase month b less 1 in the buy year (any year), and fullYear0 / fullInterest0 are the
  // months from `fullOff` (the raw purchase month b0 less 1; 0 without a buy month, so PR 1's whole year): recomputed only when
  // off !== fullOff (a year-0 purchase month before the plan start), else payments[0] / interest[0]. lastPayYear and
  // lastPayMonth (1..12) are the last payment the loop makes (null with none).
  export function buildDeferredMortgage(
    principal,
    annualRate,
    termYears,
    extraMonthly,
    startYear,
    maxYear,
    off = 0,
    fullOff = 0,
  ) {
    const payments = Array(maxYear + 1).fill(0),
      balances = Array(maxYear + 1).fill(0),
      interest = Array(maxYear + 1).fill(0);
    if (principal <= 0 || termYears <= 0) return { payments, balances, interest, principal, fullYear0: 0, fullInterest0: 0, lastPayYear: null, lastPayMonth: null };
    let balance = principal;
    const scheduled = mortgagePayment(principal, annualRate, termYears),
      rate = annualRate / 12,
      n = Math.ceil(termYears) * 12;
    let k = 0, // the payments made from the first month
      lastPayYear = null,
      lastPayMonth = null;
    for (let year = startYear; year <= maxYear; year++) {
      let paid = 0,
        interestPaid = 0;
      for (let month = year === startYear ? off : 0; month < 12 && balance > 0 && k < n; month++, k++) {
        const monthInterest = balance * rate,
          scheduledPrincipal = Math.max(0, scheduled - monthInterest),
          princ = Math.min(balance, scheduledPrincipal + extraMonthly);
        balance -= princ;
        paid += monthInterest + princ;
        interestPaid += monthInterest;
        lastPayYear = year;
        lastPayMonth = month + 1;
      }
      payments[year] = paid;
      interest[year] = interestPaid;
      balances[year] = Math.max(0, balance);
    }
    let fullYear0 = payments[0],
      fullInterest0 = interest[0];
    if (off !== fullOff) {
      let b = principal;
      fullYear0 = 0;
      fullInterest0 = 0;
      for (let month = fullOff; month < 12 && b > 0 && month - fullOff < n; month++) {
        const monthInterest = b * rate,
          princ = Math.min(b, Math.max(0, scheduled - monthInterest) + extraMonthly);
        b -= princ;
        fullYear0 += monthInterest + princ;
        fullInterest0 += monthInterest;
      }
    }
    return { payments, balances, interest, principal, fullYear0, fullInterest0, lastPayYear, lastPayMonth };
  }
  // Precomputes the mechanics of a future rent-to-buy purchase: the home's
  // value at the purchase year (today's homeValue input, appreciated
  // forward), the one-time cash outlay (full price if paying cash, or down
  // payment + closing costs if financing), and the resulting mortgage
  // schedule. `priceRatio` is the run's price level at the purchase year over the plan's (1 at the plan's own inflation; a
  // historical, Monte Carlo or scenario path with other inflation re-prices the purchase, see the year loops).
  // Months PR 3: `buyMonth` is the cash month b (buyMonthOf; 0 without a buy month) and `buyMonthRaw` the raw month b0 (0
  // without one): the purchase mortgage pays from month b of the buy year, and its fullYear0 / fullInterest0 count from b0. The
  // purchase is priced at the start of the buy year whatever the month (kept yearly).
  export function futureHomePurchase(ctx, homeGrowth, priceRatio = 1) {
    const buyYear = Math.max(0, Math.round(ctx.inputs.buyAge - ctx.inputs.ageA));
    // 'Stays in my budget' (buyPriceBasis) grows the price with the plan's inflation alone; 'market' follows the home's growth.
    const priceGrowth = ctx.inputs.buyPriceBasis === 'budget' ? pct(ctx.inputs.inflation) : homeGrowth;
    const homeValueAtPurchase = ctx.inputs.homeValue * Math.pow(1 + priceGrowth, buyYear) * priceRatio;
    const downPayment = ctx.inputs.buyCash
      ? homeValueAtPurchase
      : homeValueAtPurchase * pct(ctx.inputs.buyDownPct);
    const closingCosts = ctx.inputs.buyCash ? 0 : homeValueAtPurchase * pct(ctx.inputs.buyClosingPct);
    const loanPrincipal = ctx.inputs.buyCash ? 0 : Math.max(0, homeValueAtPurchase - downPayment);
    const purchaseCash = downPayment + closingCosts;
    const buyTermYears = ctx.inputs.buyTerm;
    const buyMonth = buyMonthOf(ctx.inputs, buyYear),
      buyMonthRawValue = buyMonthRaw(ctx.inputs);
    const buySchedule = buildDeferredMortgage(
      loanPrincipal,
      pct(ctx.inputs.mortgageRate),
      buyTermYears,
      ctx.inputs.buyExtraPrincipal,
      buyYear,
      100,
      buyMonth !== 0 ? buyMonth - 1 : buyYear === 0 && planStartMonthOf(ctx.inputs) !== 0 ? planStartMonthOf(ctx.inputs) - 1 : 0,
      buyMonthRawValue !== 0 ? buyMonthRawValue - 1 : 0,
    );
    const payoffIdx = buySchedule.balances.findIndex((b, i) => i >= buyYear && b < 1);
    return {
      buyYear,
      homeValueAtPurchase,
      purchaseCash,
      buySchedule,
      payoffYear: payoffIdx < 0 ? null : payoffIdx,
      buyMonth,
      buyMonthRaw: buyMonthRawValue,
    };
  }
  export function mortgageSchedule(ctx) {
    const payments = [],
      balances = [],
      interest = [];
    let balance = ctx.inputs.tenure === 'own' ? ctx.inputs.mortgage : 0;
    // The level payment is fixed at origination by the *original* principal
    // and term, not by whatever balance happens to be left today — extra
    // principal already paid shortens the payoff, it doesn't change the
    // payment amount. Falls back to the current balance if no original
    // amount is entered (e.g. an older saved scenario), which reproduces
    // the old (slightly wrong, but harmless-if-no-extra-payments) behavior
    // rather than breaking silently.
    const originalPrincipal = ctx.inputs.mortgagePrincipal > 0 ? ctx.inputs.mortgagePrincipal : balance,
      scheduled = mortgagePayment(originalPrincipal, pct(ctx.inputs.mortgageRate), ctx.inputs.mortgageYears),
      rate = pct(ctx.inputs.mortgageRate) / 12,
      maxYears = Math.max(0, ctx.inputs.mortgageYears);
    // Months PR 1: with a plan start month m year 0 pays from month m (its month loop starts at m - 1) and the term counts
    // Math.ceil(mortgageYears) * 12 payments from there (with no month, the same years as `year < maxYears`). fullYear0 and
    // fullInterest0 are year 0's payment and interest of a whole year (projectedExpense and the return read them).
    // Months PR 3: lastPayYear / lastPayMonth (1..12) are the last payment the loop makes (null with none); payoffYear is kept.
    const m = planStartMonthOf(ctx.inputs),
      off = m === 0 ? 0 : m - 1,
      n = Math.ceil(maxYears) * 12,
      balance0 = balance;
    let k = 0, // the payments made from the first month
      lastPayYear = null,
      lastPayMonth = null;
    for (let year = 0; year <= Math.max(70, maxYears); year++) {
      let paid = 0,
        interestPaid = 0;
      for (let month = year === 0 ? off : 0; month < 12 && balance > 0 && k < n; month++, k++) {
        const monthInterest = balance * rate,
          scheduledPrincipal = Math.max(0, scheduled - monthInterest),
          principal = Math.min(balance, scheduledPrincipal + ctx.inputs.extraPrincipal);
        balance -= principal;
        paid += monthInterest + principal;
        interestPaid += monthInterest;
        lastPayYear = year;
        lastPayMonth = month + 1;
      }
      payments.push(paid);
      interest.push(interestPaid);
      balances.push(Math.max(0, balance));
    }
    let fullYear0 = payments[0],
      fullInterest0 = interest[0];
    if (off !== 0) {
      let b = balance0;
      fullYear0 = 0;
      fullInterest0 = 0;
      for (let month = 0; month < 12 && b > 0 && month < n; month++) {
        const monthInterest = b * rate,
          principal = Math.min(b, Math.max(0, scheduled - monthInterest) + ctx.inputs.extraPrincipal);
        b -= principal;
        fullYear0 += monthInterest + principal;
        fullInterest0 += monthInterest;
      }
    }
    const payoffYear = balances.findIndex((b) => b < 1);
    return {
      payments,
      balances,
      interest,
      originalPrincipal,
      payoffYear: payoffYear < 0 ? null : payoffYear,
      fullYear0,
      fullInterest0,
      lastPayYear,
      lastPayMonth,
    };
  }
