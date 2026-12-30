// Income stream and one-time income amounts for a year, by owner and kind

import { LIST_MAX } from '../inputs/lists.js';
import { itemGrowthFactor, lumpExpenseHits } from './spending-and-loans.js';
import { medicalGrowth } from '../projection/year-factors.js';
import { rowActiveAt, rowEndMonth, rowHasMonths, rowMonthShare, rowMonthsBefore, rowStartMonth, windowDepositFraction } from './year-share.js';
import { assetBuyCost, assetCarry as assetCarryOf, assetGain as assetGainOf, assetSellCost } from './other-assets.js';

  // load-time: a literal scratch object whose arrays are sized by LIST_MAX, imported from a module outside any cycle
  // This year's amounts from the add-as-you-go lists: recurring extra income
  // and extra expenses (active between their start and end age, growing with
  // inflation or their own rate), one-time income at an exact age, and lump
  // expenses (which may repeat). Ages are Partner A's.
  // E1b: this year's income streams split by owner and kind. Pure (reads no state): owner A in single-person mode, else
  // the stored owner (anything but 'B' is A); the window is tested on the owner's age. W-2 wages stop once the owner is
  // dead; income that is not earned moves to the survivor. `total` is one running sum in list order (the old
  // extraIncome expression, bit for bit). Contributing W-2 streams are listed for streamPlanContributions (E1b 5.4).
  // Months PR 1: in a stub year 0 (yearCtx.share below 1) every amount and premium is that share of the year's; a contributing
  // stream's `pay` stays the whole year's (the contributions are priced on the whole year, then prorated by the caller). The
  // pre* fields (zeroed each call, filled only in a stub year) are the whole year's amounts of the rows that ran before the start
  // (start age at or below the current age: every row active in year 0), routed as the fields without the prefix (prePremium*
  // the premiums), for the return's income before the plan start (Task 4); contrib* (below) are the contributions' basis.
  // Months PR 2: a row with months (rowHasMonths) is active at an age only in a month of that year (rowActiveAt) and pays its
  // months: in a whole year `full` times rowMonthShare(row, age, 1); in a stub year 0 (plan start month yearCtx.startMonth) the
  // cash is `full` times rowMonthShare(row, age, m), its pre* amount (the return's) all of the year's months, and a wage row's
  // months before the start (rowMonthsBefore) are withheld: heldWages* / heldPremium*. preWholeWages* / preWholePremium* are
  // the pre* sums of the wage rows without months (PR 1's withheld base: preStartTaxPaid takes `preWhole * rest + held`). A
  // contributing stream's `pay` is the year's own pay in a whole year and the stub's pay annualized (over `share`) in a stub.
  // contribWages* / contribSelf* / contribPremium* (filled only in a stub year) are the stub's contribution pricing basis, the
  // same as the items' `pay`: a row without months its whole year (PR 1's pre* sums for it), a row with months its stub
  // amount annualized (cash over `share`; premiums alike). A row without months keeps every PR 1 expression.
  // Months PR 2 (deposit timing): under the withdrawal timing (yearCtx.timingF > 0; a context without it fills none) the
  // month-dated rows' cash (monthCash) and that cash times its window's deposit fraction (monthTimed: the row's active months
  // from the period's first month on, windowDepositFraction), and the same over the month-dated contributing rows by owner slot
  // (monthContribCash* / monthContribTimed*); contribCash* is the cash of every contributing row by owner slot. A row with zero
  // cash adds nothing. Zeroed each call.
  export const STREAM_OUT = {
    total: 0, wagesA: 0, wagesB: 0, otherA: 0, otherB: 0, selfA: 0, selfB: 0, premiumA: 0, premiumB: 0, coverA: false, coverB: false,
    preWagesA: 0, preWagesB: 0, preOtherA: 0, preOtherB: 0, preSelfA: 0, preSelfB: 0, prePremiumA: 0, prePremiumB: 0,
    preWholeWagesA: 0, preWholeWagesB: 0, preWholePremiumA: 0, preWholePremiumB: 0,
    heldWagesA: 0, heldWagesB: 0, heldPremiumA: 0, heldPremiumB: 0,
    contribWagesA: 0, contribWagesB: 0, contribSelfA: 0, contribSelfB: 0, contribPremiumA: 0, contribPremiumB: 0,
    monthCash: 0, monthTimed: 0, monthContribCashA: 0, monthContribCashB: 0, monthContribTimedA: 0, monthContribTimedB: 0,
    contribCashA: 0, contribCashB: 0,
    contrib: { n: 0, items: Array.from({ length: LIST_MAX }, () => ({ owner: 0, pay: 0, stream: null })) },
  };
  export function streamAmountsForYear(streams, yearCtx, out) {
    out.total = 0; out.wagesA = 0; out.wagesB = 0; out.otherA = 0; out.otherB = 0; out.contrib.n = 0;
    out.selfA = 0; out.selfB = 0; out.premiumA = 0; out.premiumB = 0; out.coverA = false; out.coverB = false;
    out.preWagesA = 0; out.preWagesB = 0; out.preOtherA = 0; out.preOtherB = 0; out.preSelfA = 0; out.preSelfB = 0;
    out.prePremiumA = 0; out.prePremiumB = 0;
    out.preWholeWagesA = 0; out.preWholeWagesB = 0; out.preWholePremiumA = 0; out.preWholePremiumB = 0;
    out.heldWagesA = 0; out.heldWagesB = 0; out.heldPremiumA = 0; out.heldPremiumB = 0;
    out.contribWagesA = 0; out.contribWagesB = 0; out.contribSelfA = 0; out.contribSelfB = 0; out.contribPremiumA = 0; out.contribPremiumB = 0;
    out.monthCash = 0; out.monthTimed = 0; out.monthContribCashA = 0; out.monthContribCashB = 0; out.monthContribTimedA = 0; out.monthContribTimedB = 0;
    out.contribCashA = 0; out.contribCashB = 0;
    // (a context without `share`, as the test hook's, is a whole year; `startMonth` is read only in a stub)
    const share = yearCtx.share,
      stub = share !== undefined && share !== 1,
      m = stub ? yearCtx.startMonth || 1 : 0,
      tf = yearCtx.timingF,
      timed = tf > 0;
    for (let i = 0; i < streams.length; i++) {
      const s = streams[i],
        b = !yearCtx.single && s.owner === 'B',
        age = b ? yearCtx.ageB : yearCtx.ageA;
      if (!rowActiveAt(s, age)) continue;
      const months = rowHasMonths(s),
        // a row with months: the year's months on the return (yearPart), the months after the start in cash (cashPart), the
        // months before it withheld (heldPart, wage rows in a stub)
        yearPart = months ? rowMonthShare(s, age, 1) : 1,
        cashPart = months ? (stub ? rowMonthShare(s, age, m) : yearPart) : 1;
      const full = s.amount * itemGrowthFactor(s, yearCtx.year, 'income', yearCtx.factor, yearCtx.incomeFactor),
        amount = months ? full * cashPart : stub ? full * share : full,
        ret = months ? full * yearPart : full,
        // the stub's contribution basis: the stub amount annualized for a row with months, the whole year for one without
        ann = months && stub ? amount / share : full,
        dead = b ? yearCtx.deadB : yearCtx.deadA;
      // deposit timing: a month-dated row's cash comes in over its active months from the period's first month (`from`) on
      let frac = 0;
      const timedRow = timed && months && amount !== 0 && !((s.kind === 'wages' || s.kind === 'self') && dead);
      if (timedRow) {
        const from = stub ? m : 1,
          lo = Math.max(from, age === Math.ceil(s.startAge) ? rowStartMonth(s) : 1),
          hi = age === Math.floor(s.endAge) ? rowEndMonth(s) : 12;
        frac = windowDepositFraction(lo, hi, from, tf);
        out.monthCash += amount;
        out.monthTimed += amount * frac;
      }
      if (s.kind === 'wages' || s.kind === 'self') {
        if (dead) continue;
        if (s.kind === 'wages') {
          const heldPart = months && stub ? rowMonthsBefore(s, age, m) : 0;
          if (b) out.wagesB += amount; else out.wagesA += amount;
          if (stub) {
            if (b) out.preWagesB += ret; else out.preWagesA += ret;
            if (b) out.contribWagesB += ann; else out.contribWagesA += ann;
            if (!months) { if (b) out.preWholeWagesB += full; else out.preWholeWagesA += full; }
            else if (b) out.heldWagesB += full * heldPart; else out.heldWagesA += full * heldPart;
          }
          // E1c: a W-2 stream with a health premium is its owner's employer coverage; the premium is pre-tax pay. Its premiums
          // follow the row's shares; the coverage stays yearly (the row is active this year).
          if (s.healthPremium > 0) {
            const premiumFull = s.healthPremium * yearCtx.premiumFactor,
              premium = months ? premiumFull * cashPart : stub ? premiumFull * share : premiumFull,
              premiumRet = months ? premiumFull * yearPart : premiumFull,
              premiumAnn = months && stub ? premium / share : premiumFull;
            if (b) { out.premiumB += premium; out.coverB = true; } else { out.premiumA += premium; out.coverA = true; }
            if (stub) {
              if (b) out.prePremiumB += premiumRet; else out.prePremiumA += premiumRet;
              if (b) out.contribPremiumB += premiumAnn; else out.contribPremiumA += premiumAnn;
              if (!months) { if (b) out.preWholePremiumB += premiumFull; else out.preWholePremiumA += premiumFull; }
              else if (b) out.heldPremiumB += premiumFull * heldPart; else out.heldPremiumA += premiumFull * heldPart;
            }
          }
        } else if (b) { out.selfB += amount; if (stub) { out.preSelfB += ret; out.contribSelfB += ann; } }
        else { out.selfA += amount; if (stub) { out.preSelfA += ret; out.contribSelfA += ann; } }
        if (s.contribute === true) {
          const it = out.contrib.items[out.contrib.n++];
          it.owner = b ? 1 : 0; it.pay = stub ? ann : ret; it.stream = s;
          if (timed) {
            if (b) out.contribCashB += amount; else out.contribCashA += amount;
            if (timedRow) {
              if (b) { out.monthContribCashB += amount; out.monthContribTimedB += amount * frac; }
              else { out.monthContribCashA += amount; out.monthContribTimedA += amount * frac; }
            }
          }
        }
      } else if (b !== dead) { out.otherB += amount; if (stub) out.preOtherB += ret; } // owner B alive, or owner A dead: the money is B's
      else { out.otherA += amount; if (stub) out.preOtherA += ret; }
      out.total += amount;
    }
    return out;
  }
  // E1d: this year's one-time income split by kind and owner. Pure (reads no state). Any kind but wages, ordinary or gain is
  // tax-free and any owner but 'B' is A (rows may arrive unnormalized); owner A in single-person mode. A dead owner's
  // wages or ordinary income goes to the living partner as ordinary income (no payroll tax); a dead owner's gain is
  // tax-free (stepped-up basis; yearCtx.rollover, Canada: the cost passes to the survivor, whose gain it is); the owner is dead from the death year on. Only the gain share of a gain row is taxable;
  // its basis joins taxFree. flowTotal (the taxable part) is the one gate: a lump year is flowTotal > 0. taxFree runs from
  // 0 in list order: for all-free rows it is the old oneTimeAmount, bit for bit.
  // Rows of kind inheritedTrad / inheritedRoth (E1e) are skipped here: inheritedLedger reads them.
  export const LUMP_OUT = { taxFree: 0, wagesA: 0, wagesB: 0, otherA: 0, otherB: 0, gainA: 0, gainB: 0, gainNoNiitA: 0, gainNoNiitB: 0, flowTotal: 0 };
  export function lumpAmountsForYear(lumps, yearCtx, out) {
    out.taxFree = 0; out.wagesA = 0; out.wagesB = 0; out.otherA = 0; out.otherB = 0;
    out.gainA = 0; out.gainB = 0; out.gainNoNiitA = 0; out.gainNoNiitB = 0; out.flowTotal = 0;
    for (let i = 0; i < lumps.length; i++) {
      const o = lumps[i];
      if (Math.round(o.age) !== yearCtx.ageA) continue;
      const amt = o.amount * (o.flat ? 1 : yearCtx.factor),
        k = o.kind;
      // E1e: an inherited account is not a lump; the inherited ledger reads these rows (spec 5.2).
      if (k === 'inheritedTrad' || k === 'inheritedRoth') continue;
      if (k !== 'wages' && k !== 'ordinary' && k !== 'gain') {
        out.taxFree += amt;
        continue;
      }
      const b = !yearCtx.single && o.owner === 'B',
        dead = b ? yearCtx.deadB : yearCtx.deadA;
      if (k === 'gain') {
        if (dead && yearCtx.rollover !== true) {
          out.taxFree += amt;
          continue;
        }
        const p = o.gainPct !== '' && o.gainPct !== null && Number.isFinite(Number(o.gainPct)) ? Math.min(100, Math.max(0, Number(o.gainPct))) : 100,
          g = (amt * p) / 100;
        if (b !== dead) out.gainB += g; else out.gainA += g; // (dead only under a rollover: the living partner's gain)
        if (o.activeBusiness === true) { if (b) out.gainNoNiitB += g; else out.gainNoNiitA += g; }
        out.taxFree += amt - g;
        out.flowTotal += g;
      } else {
        if (k === 'wages' && !dead) { if (b) out.wagesB += amt; else out.wagesA += amt; }
        else if (b !== dead) out.otherB += amt; // owner B alive, or owner A dead: the money is B's
        else out.otherA += amt;
        out.flowTotal += amt;
      }
    }
    return out;
  }
  const STREAM_CTX = { ageA: 0, ageB: null, deadA: false, deadB: false, single: false, year: 0, factor: 1, incomeFactor: 1, premiumFactor: 1, share: 1, startMonth: 0, timingF: 0, rollover: false };
  // PR 7: a year of the run's other assets (`assets`: newAssetRun's state, its year values filled by assetYearTop). A row sold this
  // year joins LUMP_OUT (`lumps`) before oneTimeAmount is read: its gain is taxable (flowTotal, on the owner's slot: joint half
  // each, single person A, after a death the living partner's), the rest tax-free less the named loan's payoff it pays. The year's
  // totals go on the run object (not a scratch: kept until the next year top): the purchases, the carrying costs, the sales,
  // their gains, the payoffs, the underwater rest and `sales` (the year's sales, net of selling costs, for the Sankey; null in a year without one).
  function assetAmountsForYear(ctx, assets, year, factor, single, deadA, deadB, lumps, startMonth) {
    const ageA0 = ctx.inputs.ageA,
      // Months PR 3: in a stub year 0 the carry counts from the plan start month; carryFull (from month 1) only there
      from = year === 0 && startMonth > 0 ? startMonth : 1,
      both = from > 1;
    let buy = 0, carry = 0, carryFull = 0, sale = 0, costs = 0, gainSum = 0, payoffSum = 0, restSum = 0, sales = null;
    for (let i = 0; i < assets.n; i++) {
      const a = assets.rows[i];
      if (assets.sale[i] === year) {
        const gross = assets.value[i],
          cost = gross * assetSellCost(a),
          value = gross - cost, // what the sale brings in, before the loan
          gain = assetGainOf(a, value, assets.basis[i]),
          payoff = assets.payoff[i],
          paid = Math.min(payoff, value - gain),
          rest = payoff - paid;
        lumps.taxFree += value - gain - paid;
        if (gain > 0) {
          lumps.flowTotal += gain;
          if (single || deadB) lumps.gainA += gain;
          else if (deadA) lumps.gainB += gain;
          else if (a.owner === 'A') lumps.gainA += gain;
          else if (a.owner === 'B') lumps.gainB += gain;
          else { lumps.gainA += gain / 2; lumps.gainB += gain / 2; }
        }
        sale += gross;
        costs += cost;
        gainSum += gain;
        payoffSum += payoff;
        restSum += rest;
        if (sales === null) sales = [];
        sales.push({ i, value, gain, paid, rest });
      } else if (year === assets.buy[i] && !a.owned) {
        const cost = assets.value[i] * assetBuyCost(a);
        buy += assets.value[i] + cost;
        costs += cost;
      }
      carry += assetCarryOf(a, ageA0, year, factor, from);
      if (both) carryFull += assetCarryOf(a, ageA0, year, factor, 1);
    }
    assets.yearBuy = buy; assets.yearCarry = carry; assets.yearCarryFull = both ? carryFull : carry; assets.yearSale = sale; assets.yearCosts = costs; assets.yearGain = gainSum;
    assets.yearPayoff = payoffSum; assets.yearRest = restSum; assets.yearSales = sales;
  }
  // `assets` (PR 7): the run's asset state, or null (every plan without assets: the old statements only). With assets, the
  // purchases and an underwater payoff's rest are appended to lumpExpense, the carrying costs to extraExpense (after the old sums);
  // the year's asset totals are on `assets` (assetAmountsForYear).
  // Months PR 1: `share` (below 1 only in a stub year 0) prorates the recurring items: the streams and their premiums
  // (STREAM_CTX.share), the extra expenses and the assets' carrying costs; the one-time income, the lump expenses and the asset
  // purchases and sales stay whole. extraExpenseFull is the whole year's extraExpense (extraExpense itself with no stub).
  // Months PR 2: `startMonth` is the plan start month in a stub year 0 (0 otherwise): the streams' months after it are cash.
  // `timingF` is the withdrawal timing fraction (0: the deposit timing fields stay 0).
  export function listAmountsForYear(ctx, { age, ageB, year, factor, incomeFactor, deadA, deadB, single, assets = null, share = 1, startMonth = 0, timingF = 0, rollover = false }) {
    STREAM_CTX.ageA = age; STREAM_CTX.ageB = ageB; STREAM_CTX.deadA = deadA; STREAM_CTX.deadB = deadB;
    STREAM_CTX.single = single; STREAM_CTX.year = year; STREAM_CTX.factor = factor; STREAM_CTX.incomeFactor = incomeFactor;
    STREAM_CTX.share = share; STREAM_CTX.startMonth = startMonth; STREAM_CTX.timingF = timingF; STREAM_CTX.rollover = rollover;
    // (the premium's growth factor is a Math.pow: only worth computing when there is a stream to carry a premium)
    STREAM_CTX.premiumFactor = ctx.inputs.incomeSources.length ? factor * medicalGrowth(ctx, year) : 1;
    const streams = streamAmountsForYear(ctx.inputs.incomeSources, STREAM_CTX, STREAM_OUT),
      extraIncome = streams.total;
    const lumps = lumpAmountsForYear(ctx.inputs.oneTimeIncome, STREAM_CTX, LUMP_OUT);
    if (assets !== null) assetAmountsForYear(ctx, assets, year, factor, single, deadA, deadB, lumps, startMonth);
    const oneTimeAmount = lumps.taxFree;
    let extraExpense = ctx.inputs.extraExpenses
      .filter((e) => age >= e.startAge && age <= e.endAge)
      .reduce((sum, e) => sum + e.amount * itemGrowthFactor(e, year, 'expense', factor, incomeFactor), 0);
    let lumpExpense = ctx.inputs.lumpExpenses
      .filter((e) => lumpExpenseHits(e, age))
      .reduce((sum, e) => sum + e.amount * itemGrowthFactor(e, year, 'expense', factor, incomeFactor), 0);
    // Months PR 3: the whole year's extraExpense when the asset carry differs between the period and the year (a stub year 0 with a
    // buy month before the plan start): the sum before the carry was added, plus yearCarryFull
    let fullOverride = -1;
    if (assets !== null) {
      if (assets.yearCarryFull !== assets.yearCarry) fullOverride = extraExpense + assets.yearCarryFull;
      if (assets.yearCarry > 0) extraExpense += assets.yearCarry;
      if (assets.yearBuy > 0) lumpExpense += assets.yearBuy;
      if (assets.yearRest > 0) lumpExpense += assets.yearRest;
    }
    const extraExpenseFull = fullOverride >= 0 ? fullOverride : extraExpense;
    if (share !== 1) {
      extraExpense *= share;
      if (assets !== null) assets.yearCarry *= share;
    }
    return { extraIncome, streams, lumps, oneTimeAmount, extraExpense, lumpExpense, extraExpenseFull };
  }
  // E1c: which partners a W-2 stream with a health premium covers at the ages in yearCtx (bit 1: A, bit 2: B); the IRMAA
  // lookback asks it about the year two ahead. Same owner and window rules as streamAmountsForYear.
  export function streamCoverBits(streams, yearCtx) {
    let bits = 0;
    for (let i = 0; i < streams.length; i++) {
      const s = streams[i];
      if (s.kind !== 'wages' || !(s.healthPremium > 0)) continue;
      const b = !yearCtx.single && s.owner === 'B',
        age = b ? yearCtx.ageB : yearCtx.ageA;
      if (!rowActiveAt(s, age) || (b ? yearCtx.deadB : yearCtx.deadA)) continue;
      bits |= b ? 2 : 1;
    }
    return bits;
  }
  export const COVER_CTX = { ageA: 0, ageB: null, deadA: false, deadB: false, single: false };
