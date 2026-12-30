// The one-year cash-flow diagram's money-in and money-out groups for one US projection row, list items recomputed from the inputs

import { pct } from '../../../shared/core/format/numbers.js';
import { priceRatioFor } from '../../../shared/core/projection/year-factors.js';
import { cashFlowParts } from '../../../shared/core/format/cash-flow-parts.js';
import { foldItems } from '../../../shared/core/format/sankey-fold.js';
import { itemLabel, LIST_ROW_TITLES } from '../../../shared/core/inputs/list-titles.js';
import { itemGrowthFactor, lumpExpenseHits, loanSchedule, loanHorizon, loanYearPayment } from '../../../shared/core/income/spending-and-loans.js';
import { assetValue, assetCarry, assetBuyCost, assetBuyYear } from '../../../shared/core/income/other-assets.js';
import { planYearShare, planStartMonthOf, rowActiveAt, rowHasMonths, rowMonthShare } from '../../../shared/core/income/year-share.js';
import { pensionIncome } from '../../../shared/core/income/pension-income.js';
import { socialSecurityIncome } from './social-security.js';
import { basePayAt, basePayMonths, incomeChangeBoundary } from '../../../shared/core/income/income-changes.js';

  // A list row's item: its name (or row title) as the label, the row title as `sub` when it is named, the list it came from.
  function listItem(key, listKey, row, i, value) {
    const label = itemLabel(listKey, row, i),
      title = LIST_ROW_TITLES[listKey](i, row),
      it = { key, label, value, list: listKey };
    if (label !== title) it.sub = title;
    return it;
  }
  // PR 8: an asset row's item, labeled by the asset and the kind ('Cabin: sale'), so the cash-flow tooltip (labels only) tells the
  // items apart; the row title as `sub` only when the row is named (not listItem's rule: an unnamed row's label already holds it).
  function assetItem(key, row, i, kind, value) {
    const label = itemLabel('otherAssets', row, i),
      title = LIST_ROW_TITLES.otherAssets(i, row),
      it = { key, label: `${label}: ${kind}`, value, list: 'otherAssets' };
    if (label !== title) it.sub = title;
    return it;
  }
  const sumOf = (items) => {
    let s = 0;
    for (const it of items) s += it.value;
    return s;
  };
  // Spec 3.4: items short of the row figure by $1 or more get an "Other <group>" item; items over it by $1 or more are replaced by
  // one item of the group's label. Either pushes an issue.
  function reconcile(key, label, items, figure, issues) {
    const diff = figure - sumOf(items);
    if (diff >= 1) {
      items.push({ key: 'rest', label: 'Other ' + label.toLowerCase(), value: diff });
      issues.push(`${key}: the items fall short of the row by ${diff}`);
    } else if (diff <= -1) {
      issues.push(`${key}: the items exceed the row by ${-diff}`);
      return [{ key, label, value: figure }];
    }
    return items;
  }
  // Items at or under 0 are left out; one below -$1 is never dropped silently (an issue).
  function finish(key, label, items, issues) {
    for (const it of items) if (it.value <= -1) issues.push(`${key}: ${it.key} is negative (${it.value})`);
    const kept = foldItems(items.filter((it) => it.value > 0));
    return { key, label, value: sumOf(kept), items: kept };
  }

  // Also returns spendItems ({ loans, other }: the unfolded loan items and the extra / one-time items, after their reconcile): the
  // tooltip of the cash-flow chart's Loans and Other expenses bands reads them.
  // Raw nominal dollars. The year context is rebuilt as runProjection builds it (run-projection.js: the death year, the factors,
  // the list windows, growth, owners and death rules of listAmountsForYear / streamAmountsForYear / lumpAmountsForYear and
  // loanPaymentForYear); the from-savings, tax, essentials and savings figures come from the row.
  export function sankeyColumns(ctx, row) {
    const inputs = ctx.inputs,
      singlePerson = !!inputs.singlePerson,
      year = row.year,
      age = row.age,
      ageB = singlePerson ? null : row.ageB,
      factor = row.cumFactor ?? Math.pow(1 + pct(inputs.inflation), year),
      incomeFactor = Math.pow(1 + pct(inputs.incomeGrowth), year) * priceRatioFor(factor, pct(inputs.inflation), year),
      // Months PR 1: a stub year 0 (the row carries `share`) gets that share of every recurring item rebuilt here, as the engine
      // prorates them; one-time items (lumps, lump expenses, borrowed cash, asset purchases and sales) stay whole.
      share = row.share ?? 1,
      // Months PR 2: the first month the year's cash covers (the plan start month in a stub year 0, else January)
      from = share !== 1 ? planStartMonthOf(inputs) : 1;
    // The partner's pay as the engine pays it: month-weighted in a year a month-dated change starts or ends, else the whole-year pay times the share.
    const payOf = (p, a) => (incomeChangeBoundary(inputs, p, a) ? basePayMonths(inputs, p, a, from) * incomeFactor : basePayAt(inputs, p, a) * incomeFactor * share);
    const deceasedIsA = inputs.survivorEnabled && !singlePerson && inputs.survivorPartner === 'A',
      deceasedIsB = inputs.survivorEnabled && !singlePerson && inputs.survivorPartner === 'B',
      deathYear = deceasedIsA
        ? inputs.survivorDeathAge - inputs.ageA
        : deceasedIsB
          ? inputs.survivorDeathAge - inputs.ageB
          : Infinity,
      isSurvivorPeriod = year >= deathYear,
      deadA = deceasedIsA && year >= deathYear,
      deadB = deceasedIsB && year >= deathYear;
    const who = (p) => (singlePerson ? '' : ' · Partner ' + p);
    const issues = [];

    // ---- Money in ----
    const earned = [],
      other = [];
    const selfA = inputs.incomeKindA === 'self',
      selfB = inputs.incomeKindB === 'self',
      workingB = !singlePerson && row.workingB;
    if (row.workingA && !selfA) earned.push({ key: 'wagesA', label: 'Wages' + who('A'), value: payOf('A', age) });
    if (workingB && !selfB) earned.push({ key: 'wagesB', label: 'Wages' + who('B'), value: payOf('B', ageB) });
    // A run with an HSA: the own contributions left row.wages and the employers' never were in it; both are earned and saved.
    const hsaContrib = row.hsaContrib ?? 0,
      hsaEmployer = row.hsaEmployer ?? 0;
    const streams = inputs.incomeSources;
    for (let i = 0; i < streams.length; i++) {
      const s = streams[i],
        b = !singlePerson && s.owner === 'B',
        ownerAge = b ? ageB : age;
      if (!rowActiveAt(s, ownerAge)) continue;
      const amount = rowHasMonths(s)
        ? s.amount * itemGrowthFactor(s, year, 'income', factor, incomeFactor) * rowMonthShare(s, ownerAge, from)
        : s.amount * itemGrowthFactor(s, year, 'income', factor, incomeFactor) * share;
      if (s.kind === 'wages' || s.kind === 'self') {
        if (b ? deadB : deadA) continue;
        earned.push(listItem('stream:' + i, 'incomeSources', s, i, amount));
      } else other.push(listItem('stream:' + i, 'incomeSources', s, i, amount));
    }
    if (row.workingA && selfA) earned.push({ key: 'seA', label: 'Self-employment' + who('A'), value: payOf('A', age) });
    if (workingB && selfB) earned.push({ key: 'seB', label: 'Self-employment' + who('B'), value: payOf('B', ageB) });
    earned.push({ key: 'employer', label: 'Employer contributions', value: row.employerContrib + hsaEmployer });
    const lumps = inputs.oneTimeIncome;
    for (let i = 0; i < lumps.length; i++) {
      const o = lumps[i];
      if (Math.round(o.age) !== age || o.kind === 'inheritedTrad' || o.kind === 'inheritedRoth') continue;
      other.push(listItem('lump:' + i, 'oneTimeIncome', o, i, o.amount * (o.flat ? 1 : factor)));
    }
    // PR 5: the unemployment benefit (the row carries it per partner, only in a year that pays it; in row.wages).
    if (row.unemploymentBenefitA > 0) other.push({ key: 'unemploymentA', label: 'Unemployment benefits' + who('A'), value: row.unemploymentBenefitA });
    if (row.unemploymentBenefitB > 0) other.push({ key: 'unemploymentB', label: 'Unemployment benefits' + who('B'), value: row.unemploymentBenefitB });
    const seIn = row.seSettlementIn ?? 0;
    if (seIn > 0) other.push({ key: 'settlement', label: 'Health deduction settlement', value: seIn });
    // PR 6: the loans' schedules as the run built them (a loan re-priced at its start carries the run's ratio on the row), and
    // the cash a loan starting this year brought in, one Other inflows item per loan.
    const loanRows = inputs.loans,
      loanLast = loanHorizon(ctx),
      loanRatios = row.loanRatios ?? null,
      schedules = loanRows.map((_, i) => loanSchedule(ctx, i, loanLast, loanRatios === null ? 1 : loanRatios[i]));
    if (row.loanCash > 0)
      for (let i = 0; i < loanRows.length; i++) {
        const l = schedules[i];
        if (l.startYear === year && l.borrowed > 0) other.push({ key: 'borrowed:' + i, label: 'Borrowed', sub: itemLabel('loans', loanRows[i], i), value: l.borrowed, list: 'loans' });
      }
    // PR 7: a sold asset's net proceeds (the sale's value less what went straight to its named loan), one Other inflows item per
    // row sold; the gain is inside the row's wages, so the pair's figure holds.
    const assets = Array.isArray(inputs.otherAssets) && inputs.otherAssets.length > 0 ? inputs.otherAssets : null;
    if (assets !== null && row.assetSales !== undefined)
      for (const s of row.assetSales)
        other.push(assetItem('assetSale:' + s.i, assets[s.i], s.i, 'sale', s.value - s.paid));
    // The pair has one row figure (spec 3.4): the rest goes to Other inflows; an excess drops both splits into one item.
    let earnedItems = earned,
      otherItems = other;
    {
      const figure = row.wages + row.oneTimeCash + (row.loanCash ?? 0) + Math.max(0, seIn) + row.payrollPremiums + row.employerContrib + hsaContrib + hsaEmployer,
        diff = figure - (sumOf(earned) + sumOf(other));
      if (diff >= 1) {
        otherItems = [...other, { key: 'rest', label: 'Other other inflows', value: diff }];
        issues.push(`earned + other: the items fall short of the row by ${diff}`);
      } else if (diff <= -1) {
        issues.push(`earned + other: the items exceed the row by ${-diff}`);
        earnedItems = [{ key: 'earned', label: 'Earned income', value: figure }];
        otherItems = [];
      }
    }
    const ss = socialSecurityIncome(ctx, { year, age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA, deathYear }),
      pension = pensionIncome(ctx, { age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA });
    const retirement = reconcile('retirement', 'Retirement income', [
      { key: 'ssA', label: 'Social Security' + who('A'), value: ss.ssA * share },
      { key: 'ssB', label: 'Social Security' + who('B'), value: ss.ssB * share },
      { key: 'pensionA', label: 'Pension' + who('A'), value: pension.pensionA * share },
      { key: 'pensionB', label: 'Pension' + who('B'), value: pension.pensionB * share },
    ], row.ss + row.pension, issues);
    const parts = cashFlowParts(row, null).in,
      part = (k) => parts.find((p) => p.key === k).value;
    const savings = [
      { key: 'rmd', label: row.sepp72 > 0 ? 'RMD & 72(t)' : 'RMD', value: part('rmd') },
      { key: 'traditional', label: 'Traditional (beyond the RMD)', value: part('traditional') },
      { key: 'roth', label: 'Roth', value: part('roth') },
      { key: 'taxable', label: 'Brokerage', value: part('taxable') },
      { key: 'cash', label: 'Cash', value: part('cash') },
      ...(row.hsaPaid === undefined ? [] : [{ key: 'hsa', label: 'HSA', value: part('hsa') }]),
      { key: 'home', label: 'Home equity', value: part('home') },
    ];

    // ---- Money out ----
    // A negative year's tax (a refundable credit above the tax: the ACTC, a state credit) is money in: a Tax refund in Other
    // inflows, outside the Earned + Other pair check. The penalty stays its own Taxes item. Months PR 1: the tax already withheld
    // before the plan start (row.preStartTaxPaid) was paid from money the balances hold already, not from the year's cash.
    const taxFigure = row.tax - row.earlyPenalty + Math.max(0, -seIn) - (row.preStartTaxPaid ?? 0);
    const taxes = [{ key: 'penalty', label: 'Early-withdrawal penalty', value: row.earlyPenalty }];
    if (taxFigure < 0) otherItems = [...otherItems, { key: 'taxRefund', label: 'Tax refund', value: -taxFigure }];
    else taxes.unshift({ key: 'tax', label: 'Taxes', value: taxFigure });
    const loanItems = [];
    for (let i = 0; i < loanRows.length; i++)
      loanItems.push(listItem('loan:' + i, 'loans', loanRows[i], i, loanYearPayment(ctx, schedules[i], i, year, deathYear, isSurvivorPeriod)));
    const essentials = reconcile('essentials', 'Essentials', [
      { key: 'housing', label: 'Housing', value: row.housing },
      { key: 'healthcare', label: 'Healthcare', value: row.healthcare },
      ...(row.medicalCare === undefined ? [] : [{ key: 'medicalCare', label: 'Medical care', value: row.medicalCare }]),
      { key: 'premiums', label: 'Payroll health premiums', value: row.payrollPremiums },
      { key: 'ltc', label: 'Long-term care', value: row.ltc },
      ...loanItems,
    ], row.housing + row.healthcare + (row.medicalCare ?? 0) + row.ltc + row.loanPayment + row.payrollPremiums, issues);
    // The active spending tier (baseSpendingNominal's rule: the active change that started latest).
    let tier = null;
    for (const t of inputs.spendingTiers) if (age >= t.startAge && age <= t.endAge && (!tier || t.startAge > tier.startAge)) tier = t;
    const everydayItem = { key: 'everyday', label: 'Everyday spending', value: row.baseSpend };
    if (tier !== null) {
      everydayItem.list = 'spendingTiers';
      const name = typeof tier.name === 'string' ? tier.name.trim() : '';
      if (name !== '') everydayItem.sub = name;
    }
    const extra = [];
    inputs.extraExpenses.forEach((e, i) => {
      if (age >= e.startAge && age <= e.endAge) extra.push(listItem('extraExp:' + i, 'extraExpenses', e, i, e.amount * itemGrowthFactor(e, year, 'expense', factor, incomeFactor) * share));
    });
    inputs.lumpExpenses.forEach((e, i) => {
      if (lumpExpenseHits(e, age)) extra.push(listItem('lumpExp:' + i, 'lumpExpenses', e, i, e.amount * itemGrowthFactor(e, year, 'expense', factor, incomeFactor)));
    });
    // PR 7: each asset row's carrying cost and purchase, and the underwater remainder of a sale's named loan.
    if (assets !== null) {
      for (let i = 0; i < assets.length; i++) {
        const a = assets[i],
          carry = assetCarry(a, inputs.ageA, year, factor, year === 0 && share !== 1 ? planStartMonthOf(inputs) : 1) * share;
        if (carry > 0) extra.push(assetItem('assetCarry:' + i, a, i, 'carrying cost', carry));
        if (!a.owned && year === assetBuyYear(a, inputs.ageA)) {
          const price = assetValue(a, inputs.ageA, year, factor, planYearShare(inputs, 0)) * (1 + assetBuyCost(a));
          if (price > 0) extra.push(assetItem('assetBuy:' + i, a, i, 'purchase', price));
        }
      }
      if (row.assetSales !== undefined)
        for (const s of row.assetSales)
          if (s.rest > 0) extra.push(assetItem('loanPayoff:' + s.i, assets[s.i], s.i, 'loan payoff', s.rest));
    }
    // A home move: the row holds only what the sale doesn't cover (a one-time expense) or nothing (money left over goes straight to the
    // brokerage account). The spending band keeps that one item; the diagram shows the sale and all it paid for.
    const move = row.homeMove ?? null,
      gap = { key: 'homeMove', label: 'Home move: from savings', value: move === null ? 0 : Math.max(0, -move.net) };
    if (gap.value > 0) extra.push(gap);
    const extraItems = reconcile('extra', 'Extra & one-time', extra, row.extraExpense + row.lumpExpense, issues);
    const moveOut = move === null ? [] : [
      { key: 'homeLoan', label: 'Mortgage paid off', value: move.owed },
      { key: 'homeCosts', label: 'Home selling costs', value: move.costs },
      { key: 'homeBuy', label: 'New home (down payment, closing costs)', value: move.down + move.closing },
    ];
    if (move !== null && move.owned) {
      // Its value less what the plan had already spent of it.
      const got = move.sold - move.drawn;
      if (got >= 0) otherItems = [...otherItems, { key: 'homeSale', label: 'Home sale', value: got }];
      else moveOut.push({ key: 'homeDrawn', label: 'Home value already spent', value: -got });
    }
    const employerShown = row.employerContrib >= 1;
    const saved = [
      { key: 'intoTrad', label: employerShown ? 'Into traditional (your contributions)' : 'Into traditional', value: row.contribTraditional },
      { key: 'intoTradEmployer', label: 'Into traditional (employer)', value: row.employerContrib },
      { key: 'intoRoth', label: 'Into Roth', value: row.contribRoth },
      { key: 'intoHsa', label: hsaEmployer >= 1 ? 'Into HSA (your contributions)' : 'Into HSA', value: hsaContrib },
      { key: 'intoHsaEmployer', label: 'Into HSA (employer)', value: hsaEmployer },
      { key: 'intoCash', label: 'Into cash', value: row.cashTopUp },
      { key: 'intoBrokerage', label: 'Into brokerage', value: row.reinvested - row.toBondReserve + (move === null ? 0 : Math.max(0, move.net)) },
      { key: 'intoBonds', label: 'Into the bond reserve', value: row.toBondReserve },
    ];

    const inGroups = [
      finish('earned', 'Earned income', earnedItems, issues),
      finish('other', 'Other inflows', otherItems, issues),
      finish('retirement', 'Retirement income', retirement, issues),
      finish('savings', 'From savings', savings, issues),
      finish('shortfall', 'Shortfall (not funded)', [{ key: 'shortfall', label: 'Shortfall (not funded)', value: row.shortfall }], issues),
    ];
    const outGroups = [
      finish('taxes', 'Taxes', taxes, issues),
      finish('essentials', 'Essentials', essentials, issues),
      finish('everyday', 'Everyday spending', [everydayItem], issues),
      finish('extra', 'Extra & one-time', move === null ? extraItems : [...extraItems.filter((it) => it !== gap), ...moveOut], issues),
      finish('saved', 'Savings', saved, issues),
    ];
    let total = 0;
    for (const g of inGroups) total += g.value;
    const spendItems = { loans: loanItems.filter((it) => it.value > 0), other: extraItems.filter((it) => it.value > 0) };
    return { total, in: inGroups, out: outGroups, issues, spendItems };
  }
