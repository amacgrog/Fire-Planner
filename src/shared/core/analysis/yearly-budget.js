// What the first full working year leaves over, or lacks, once tax, costs and saving are paid, read from a projection's rows

import { displayValueOf } from '../format/display-value.js';
import { cashFlowParts } from '../format/cash-flow-parts.js';
import { basePayAt } from '../income/income-changes.js';
import { rowActiveAt } from '../income/year-share.js';
import { oneOffYear } from './contribution-draws.js';

  // Less than this a year is nothing to say: the planner's own line, not a sourced figure.
  const LEAST = 500;
  // The year must be one of the plan's first: a stub year 0 and a year with a one-off are passed over, a later stage of the plan is not
  // what "a year" means to somebody reading about today.
  const FIRST_YEARS = 3;

  // Whether partner `p` is paid for all of `row`'s year: a main pay, and no retirement during it.
  function paidAllYear(row, inputs, p) {
    const age = p === 'A' ? row.age : row.ageB;
    return (p === 'A' ? row.workingA : row.workingB) && basePayAt(inputs, p, age) > 0 && inputs['retireAge' + p] >= age + 1;
  }
  // A partner whose pay stops during the year makes it no full working year.
  function stopsIn(row, inputs, p) {
    const age = p === 'A' ? row.age : row.ageB,
      stop = inputs['retireAge' + p];
    return basePayAt(inputs, p, age) > 0 && stop > age && stop < age + 1;
  }

  // A year whose tax is not only the pay's: a payout the rules force, money moved to Roth or an RRSP meltdown, or stock sold only to pay
  // a tax while nothing had to be drawn for the costs (the bonds built up before retirement). Its figure would blame the spending for that tax.
  function taxedBesidesPay(row) {
    const drawn = row.taxableWithdrawn + row.cashWithdrawn + row.traditionalWithdrawn + row.rothWithdrawn;
    return row.rmd > 1 || (row.inheritedDraw ?? 0) > 1 || (row.conversionGross ?? row.conversionAmount ?? row.meltdown ?? 0) > 1 || (row.taxableSaleForTax > 1 && drawn <= 1);
  }

  // null when there is nothing to say (nobody is paid, or it comes out about even), else { amount (today's dollars; above 0 left over, which
  // the plan puts into cash and then the taxable account; below 0 taken from savings), saving (what is paid into accounts, in
  // today's dollars), otherIncome (something besides pay comes in),
  // unpaid (no savings covered part of it), age (Partner A's) }. The amount is the row's own money in less money out, before any draw; the
  // tax in it includes what the draws of a short year cost.
  export function yearlyBudget(rows, inputs) {
    const partners = inputs.singlePerson ? ['A'] : ['A', 'B'];
    const row = rows.slice(0, FIRST_YEARS).find((r) =>
      r.share === undefined && !oneOffYear(r, inputs) && !((r.oneTimeCash ?? 0) > 1 || (r.lumpTaxable ?? 0) > 1 || (r.loanCash ?? 0) > 1 || (r.assetSale ?? 0) > 1 || (r.inheritedRothPayout ?? 0) > 1) &&
      !taxedBesidesPay(r) && !partners.some((p) => stopsIn(r, inputs, p)) && partners.some((p) => paidAllYear(r, inputs, p)));
    if (row === undefined) return null;
    const parts = cashFlowParts(row, null),
      sum = (list, keys) => list.reduce((total, part) => (keys.includes(part.key) ? total + part.value : total), 0),
      net = sum(parts.in, ['income', 'lifetime', 'hsa']) - sum(parts.out, ['tax', 'spending', 'contributions']),
      real = (n) => displayValueOf('real', inputs.inflation, n, row.year, row.cumFactor),
      amount = real(net);
    if (Math.abs(amount) < LEAST) return null;
    return {
      amount,
      saving: real(sum(parts.out, ['contributions'])),
      otherIncome: sum(parts.in, ['lifetime']) > 1 || inputs.incomeSources.some((source) => rowActiveAt(source, row.age)),
      unpaid: row.shortfall > 1 || row.homeWithdrawn > 1,
      age: row.age,
    };
  }
