// The one-year cash-flow diagram's money-in and money-out groups for one Canada projection row, list items recomputed from the inputs

import { pct } from '../../../shared/core/format/numbers.js';
import { cashFlowParts } from '../../../shared/core/format/cash-flow-parts.js';
import { homeMoveItems } from '../../../shared/core/format/home-move-parts.js';
import { foldItems } from '../../../shared/core/format/sankey-fold.js';
import { itemLabel, LIST_ROW_TITLES } from '../../../shared/core/inputs/list-titles.js';
import { itemGrowthFactor, lumpExpenseHits, loanSchedule, loanHorizon, loanYearPayment } from '../../../shared/core/income/spending-and-loans.js';
import { assetBuyCost, assetBuyYear, assetCarry, assetValue } from '../../../shared/core/income/other-assets.js';
import { basePayAt, basePayMonths, incomeChangeBoundary } from '../../../shared/core/income/income-changes.js';
import { planStartMonthOf, planYearShare, rowActiveAt, rowHasMonths, rowMonthShare } from '../../../shared/core/income/year-share.js';
import { pensionIncome } from '../../../shared/core/income/pension-income.js';
import { cppAndOasIncome } from './cpp-oas.js';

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
  // Raw nominal dollars, the same shape as the US sankeyColumns (src/us/core/income/sankey-columns.js). The year context is rebuilt
  // as runProjection builds it (run-projection.js: the death year and the retirement-age clamp at a death, the factors, the
  // premiums, cppAndOasIncome, pensionIncome, the income changes, listAmountsForYear's rules for owners, kinds, deaths and other
  // assets, and loanPaymentForYear); the from-savings, tax, benefit, essentials and savings figures come from the row.
  export function sankeyColumns(ctx, row) {
    const inputs = ctx.inputs,
      singlePerson = !!inputs.singlePerson,
      year = row.year,
      age = row.age,
      ageB = singlePerson ? null : row.ageB,
      factor = row.cumFactor ?? Math.pow(1 + pct(inputs.inflation), year),
      incomeFactor = Math.pow(1 + pct(inputs.incomeGrowth), year),
      // Months PR 1: a stub year 0 (the row carries `share`) gets that share of every recurring item rebuilt here and of the
      // row's whole-year benefit split (row.benefits is already the cash share), as the engine prorates them; one-time items
      // (lumps, lump expenses, borrowed cash) and the OAS recovery (charged on the year's return) stay whole.
      share = row.share ?? 1,
      // the first month the year's cash covers (the plan start month in a stub year 0, else January)
      from = share !== 1 ? planStartMonthOf(inputs) : 1;
    // The partner's pay as the engine pays it: month-weighted in a year a month-dated change starts or ends.
    const payOf = (p, a) => (incomeChangeBoundary(inputs, p, a) ? basePayMonths(inputs, p, a, from) * incomeFactor : basePayAt(inputs, p, a) * incomeFactor * share);
    const deceasedIsA = inputs.survivorEnabled && !singlePerson && inputs.survivorPartner === 'A',
      deceasedIsB = inputs.survivorEnabled && !singlePerson && inputs.survivorPartner === 'B',
      deathYear = deceasedIsA
        ? inputs.survivorDeathAge - inputs.ageA
        : deceasedIsB
          ? inputs.survivorDeathAge - inputs.ageB
          : Infinity,
      isSurvivorPeriod = year >= deathYear,
      deadA = deceasedIsA && isSurvivorPeriod,
      deadB = deceasedIsB && isSurvivorPeriod;
    const who = (p) => (singlePerson ? '' : ' · Partner ' + p);
    const issues = [];

    // ---- Money in ----
    // Wages gross of their payroll premiums (the row's workingA / workingB carry the retirement-age clamp at a death).
    const earned = [],
      other = [];
    const workingB = !singlePerson && row.workingB;
    if (row.workingA) earned.push({ key: 'wagesA', label: 'Wages' + who('A'), value: payOf('A', age) });
    if (workingB) earned.push({ key: 'wagesB', label: 'Wages' + who('B'), value: payOf('B', ageB) });
    earned.push({ key: 'employer', label: 'Employer contributions', value: row.employerContrib });
    const streams = inputs.incomeSources;
    for (let i = 0; i < streams.length; i++) {
      const s = streams[i],
        b = !singlePerson && s.owner === 'B',
        ownerAge = b ? ageB : age;
      if (!rowActiveAt(s, ownerAge)) continue;
      const amount = rowHasMonths(s)
        ? s.amount * itemGrowthFactor(s, year, 'income', factor, incomeFactor) * rowMonthShare(s, ownerAge, from)
        : s.amount * itemGrowthFactor(s, year, 'income', factor, incomeFactor) * share;
      // An employment stream stops at its owner's death; the others go on to the survivor.
      if (s.kind === 'wages' || s.kind === 'self') {
        if (b ? deadB : deadA) continue;
        earned.push(listItem('stream:' + i, 'incomeSources', s, i, amount));
      } else other.push(listItem('stream:' + i, 'incomeSources', s, i, amount));
    }
    const lumps = inputs.oneTimeIncome;
    for (let i = 0; i < lumps.length; i++) {
      const o = lumps[i];
      if (Math.round(o.age) !== age) continue;
      other.push(listItem('lump:' + i, 'oneTimeIncome', o, i, o.amount * (o.flat ? 1 : factor)));
    }
    // The EI benefits (the row carries them per partner, only in a year that pays them; in row.wages).
    if (row.unemploymentBenefitA > 0) other.push({ key: 'unemploymentA', label: 'EI benefits' + who('A'), value: row.unemploymentBenefitA });
    if (row.unemploymentBenefitB > 0) other.push({ key: 'unemploymentB', label: 'EI benefits' + who('B'), value: row.unemploymentBenefitB });
    // An RESP's payments in the study years (in row.wages).
    if (row.respPaid > 0) other.push({ key: 'resp', label: 'RESP payments (studies)', value: row.respPaid });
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
    // A sold asset's net proceeds (the sale's value less what went straight to its named loan), one Other inflows item per row
    // sold; the gain is inside the row's wages, so the pair's figure holds.
    const assets = Array.isArray(inputs.otherAssets) && inputs.otherAssets.length > 0 ? inputs.otherAssets : null;
    if (assets !== null && row.assetSales !== undefined)
      for (const s of row.assetSales) other.push(assetItem('assetSale:' + s.i, assets[s.i], s.i, 'sale', s.value - s.paid));
    // The pair has one row figure (spec 3.4): the rest goes to Other inflows; an excess drops both splits into one item.
    let earnedItems = earned,
      otherItems = other;
    {
      const figure = row.wages + row.oneTimeCash + (row.loanCash ?? 0) + row.payrollPremiums + row.employerContrib,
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
    // CPP per partner; OAS one band for the household, net of the recovery tax (the row carries only its total), with the gross
    // and the recovery on the item for the tooltip.
    const cpp = cppAndOasIncome(ctx, { age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA, year }),
      pension = pensionIncome(ctx, { age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA }),
      oasGross = (cpp.oasGrossA + cpp.oasGrossB) * share,
      // Months PR 1: the year's whole recovery tax can exceed a stub's OAS, so a stub year shows it with the taxes instead
      // (row.ss is net of it: the retirement figure adds it back, the tax figure adds it).
      recoveryInTax = share !== 1 ? row.oasClawback : 0,
      oasRecovery = row.oasClawback - recoveryInTax;
    const retirement = reconcile('retirement', 'Retirement income', [
      { key: 'cppA', label: 'CPP' + who('A'), value: cpp.cppA * share },
      { key: 'cppB', label: 'CPP' + who('B'), value: cpp.cppB * share },
      { key: 'oas', label: 'OAS', value: oasGross - oasRecovery, gross: oasGross, recovery: oasRecovery },
      { key: 'pensionA', label: 'Pension' + who('A'), value: pension.pensionA * share },
      { key: 'pensionB', label: 'Pension' + who('B'), value: pension.pensionB * share },
      { key: 'gis', label: 'GIS / Allowance', value: (row.benefitGis + row.benefitAllowance) * share },
      { key: 'childBenefits', label: 'Child benefits', value: (row.benefitCcb + row.benefitProvChild) * share },
      { key: 'credits', label: "Credits and provincial seniors' programs", value: (row.benefitCgeb + row.benefitCwb + row.benefitProvCredit + row.benefitProvSenior) * share },
    ], row.ss + row.pension + row.benefits + recoveryInTax, issues);
    const parts = cashFlowParts(row, null).in,
      part = (k) => parts.find((p) => p.key === k).value;
    const savings = [
      { key: 'rmd', label: 'RRIF minimum', value: part('rmd') },
      { key: 'traditional', label: 'RRSP / RRIF (beyond the minimum)', value: part('traditional') },
      { key: 'roth', label: 'TFSA', value: part('roth') },
      { key: 'taxable', label: 'Non-registered', value: part('taxable') },
      { key: 'cash', label: 'Cash', value: part('cash') },
      { key: 'home', label: 'Home equity', value: part('home') },
    ];

    // ---- Money out ----
    // A negative year's tax would be money in: a Tax refund in Other inflows, outside the Earned + Other pair check. Months PR 1:
    // the tax already withheld before the plan start (row.preStartTaxPaid) was paid from money the balances hold already.
    const taxFigure = row.tax - (row.preStartTaxPaid ?? 0) + recoveryInTax,
      taxes = [];
    if (taxFigure < 0) otherItems = [...otherItems, { key: 'taxRefund', label: 'Tax refund', value: -taxFigure }];
    else taxes.push({ key: 'tax', label: 'Taxes', value: taxFigure });
    const loanItems = [];
    for (let i = 0; i < loanRows.length; i++)
      loanItems.push(listItem('loan:' + i, 'loans', loanRows[i], i, loanYearPayment(ctx, schedules[i], i, year, deathYear, isSurvivorPeriod)));
    const essentials = reconcile('essentials', 'Essentials', [
      { key: 'housing', label: 'Housing', value: row.housing },
      { key: 'healthcare', label: 'Healthcare', value: row.healthcare },
      { key: 'premiums', label: 'Payroll health premiums', value: row.payrollPremiums },
      { key: 'ltc', label: 'Long-term care', value: row.ltc },
      ...loanItems,
    ], row.housing + row.healthcare + row.ltc + row.loanPayment + row.payrollPremiums, issues);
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
    if (row.respContrib > 0) extra.push({ key: 'respContrib', label: 'RESP contributions', value: row.respContrib });
    // Each asset row's carrying cost and purchase, and the underwater remainder of a sale's named loan.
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
    // A home move: one item in the spending band, the sale and all it paid for in the diagram.
    const move = row.homeMove ?? null,
      moved = move === null ? null : homeMoveItems(move);
    if (moved !== null && moved.gap.value > 0) extra.push(moved.gap);
    const extraItems = reconcile('extra', 'Extra & one-time', extra, row.extraExpense + row.lumpExpense, issues);
    if (moved !== null) otherItems = [...otherItems, ...moved.came];
    const employerShown = row.employerContrib >= 1;
    const saved = [
      { key: 'intoRrsp', label: employerShown ? 'Into RRSP (your contributions)' : 'Into RRSP', value: row.contribRrsp },
      { key: 'intoRrspEmployer', label: 'Into RRSP (employer)', value: row.employerContrib },
      { key: 'intoTfsa', label: 'Into TFSA', value: row.contribTfsa },
      { key: 'surplusToTfsa', label: 'Into TFSA (money left over)', value: row.surplusToTfsa ?? 0 },
      { key: 'intoFhsa', label: 'Into FHSA', value: row.contribFhsa },
      { key: 'intoCash', label: 'Into cash', value: row.cashTopUp },
      { key: 'intoNonRegistered', label: 'Into non-registered', value: row.reinvested - row.toBondReserve - (row.surplusToTfsa ?? 0) + (move === null ? 0 : Math.max(0, move.net)) },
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
      finish('extra', 'Extra & one-time', moved === null ? extraItems : [...extraItems.filter((it) => it !== moved.gap), ...moved.went], issues),
      finish('saved', 'Savings', saved, issues),
    ];
    let total = 0;
    for (const g of inGroups) total += g.value;
    const spendItems = { loans: loanItems.filter((it) => it.value > 0), other: extraItems.filter((it) => it.value > 0) };
    return { total, in: inGroups, out: outGroups, issues, spendItems };
  }
