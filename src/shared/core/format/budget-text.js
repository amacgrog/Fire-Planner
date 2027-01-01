// The lines about the yearly budget: what is left over or missing, a yearly amount per month, figures that look like a month's or a year's, and contributions paid for by withdrawals

import { scaledAgeText } from './answer-text.js';
import { moneyText } from './money-text.js';
import { compact } from './numbers.js';

// A year's figure is only as good as the inputs: the nearest thousand, or hundred under 10,000.
const about = (n) => moneyText(n < 10000 ? Math.round(n / 100) * 100 : Math.round(n / 1000) * 1000);

// `b` is yearlyBudget's result; '' for null. Saving of at least half the gap is its larger cause, and is named first.
export function budgetText(b) {
  if (b === null) return '';
  if (b.amount > 0) return `While you work, about ${about(b.amount)} a year is left over, and the plan invests it.`;
  const much = `Your tax, costs and saving come to about ${about(-b.amount)} a year more than your ${b.otherIncome ? 'income' : 'pay'}`;
  return `${much}, ${b.unpaid ? 'and your savings do not cover all of it' : 'and the plan takes it from your savings'}. If that is not what you planned, check ${b.saving >= -b.amount / 2 ? 'your yearly saving and ' : ''}the spending figure.`;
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

// Under a year's pay somebody still earns. Below a full year at the US federal minimum wage (15,080 dollars; Canada's are higher) it may be a
// month's, or part-time work: the line only offers, and never warns.
const FULL_YEAR_PAY = 15000;
export function payText(yearly) {
  const line = monthlyText(yearly);
  if (line.text === '' || yearly >= FULL_YEAR_PAY) return line;
  return { text: `${line.text} This box is for a whole year: if ${moneyText(yearly)} is what you earn in a month, enter ${moneyText(yearly * 12)}.`, warn: false };
}
// Under a monthly benefit. `limit`: one of benefitLimits' rows.
export function benefitText(monthly, { most, lead }) {
  if (!(monthly > most)) return { text: '', warn: false };
  const yearly = monthly / 12 <= most ? ` This box is for one month: if ${moneyText(monthly)} is for a year, enter ${moneyText(Math.round(monthly / 12))}.` : '';
  return { text: lead(moneyText(most)) + yearly, warn: true };
}

// The line for contributions paid for by withdrawals (first-time user fixes, W6): `d` is contributionDraws' result, `scale` ageScale's.
// Only a penalty (the US) makes lower contributions worth advising. For a couple the ages are on the verdict's scale, whose partner is named once: "From B's age 36 to 59".
// `told`: the budget line above it says already that the pay does not cover it all, so only the penalty is left to say ('' without one).
export function contributionsText(scale, d, told) {
  const ages = (from, to) => `${scaledAgeText(scale, from)}${from === to ? '' : ` to ${to + scale.shift}`}`,
    word = (from, to) => (from === to ? 'at' : 'from'),
    one = d.from === d.to,
    penalties =
      d.penalty > 500
        ? `Early-withdrawal penalties ${!told && d.penaltyFrom === d.from && d.penaltyTo === d.to ? (one ? 'in that year' : 'in those years') : `${word(d.penaltyFrom, d.penaltyTo)} ${ages(d.penaltyFrom, d.penaltyTo)}`} come to about ${compact(d.penalty)}. Try lower contributions.`
        : '';
  if (told) return penalties;
  return [`${one ? 'At' : 'From'} ${ages(d.from, d.to)} you pay into retirement accounts and draw on them in the same year, because pay doesn't cover both.`, penalties].filter(Boolean).join(' ');
}
