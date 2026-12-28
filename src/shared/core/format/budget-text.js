// The lines about the yearly budget: what is left over or missing, a yearly amount per month, and a yearly spending that looks like a month's

import { moneyText } from './money-text.js';

// A year's figure is only as good as the inputs: the nearest thousand, or hundred under 10,000.
const about = (n) => moneyText(n < 10000 ? Math.round(n / 100) * 100 : Math.round(n / 1000) * 1000);

// `b` is yearlyBudget's result; '' for null.
export function budgetText(b) {
  if (b === null) return '';
  if (b.amount > 0) return `About ${about(b.amount)} a year is left over after tax, costs and saving, and the plan invests it. If you would spend it, raise the spending figure.`;
  const much = `Your tax, costs and saving come to about ${about(-b.amount)} a year more than your ${b.otherIncome ? 'income' : 'pay'}`;
  return `${much}, ${b.unpaid ? 'and your savings do not cover all of it' : 'and the plan takes it from your savings'}. If that is not what you planned, check the spending figure.`;
}

// Yearly spending under both lines beside a yearly pay reads like a month's: a tenth of the pay, and 15,000 dollars, so that a high earner
// who spends little is left alone. The planner's own lines, not sourced figures.
const LOW_SHARE_OF_PAY = 0.1,
  LOW_SPENDING = 15000;
const perMonth = (yearly) => `About ${moneyText(Math.round(yearly / 12))} a month.`;

// Under a yearly cost: { text, warn } as matchText's.
export const monthlyText = (yearly) => ({ text: yearly >= 12 ? perMonth(yearly) : '', warn: false });
// Under the yearly spending. `pay`: the household's yearly pay while it works; 0 when nobody does or it is not known.
export function spendingText(yearly, pay) {
  const line = monthlyText(yearly);
  if (line.text === '' || !(yearly < pay * LOW_SHARE_OF_PAY && yearly < LOW_SPENDING)) return line;
  return { text: `${line.text} That is very little beside your pay. This box is for a whole year: if ${moneyText(yearly)} is what you spend in a month, enter ${moneyText(yearly * 12)}.`, warn: true };
}
