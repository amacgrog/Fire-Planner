// The line under a yearly saving set as a percent of pay or in dollars: what it comes to, and the most allowed

import { moneyText } from './money-text.js';
import { savingOf, setTheirWay } from '../inputs/saving-kind.js';

const about = (n) => moneyText(n < 1000 ? Math.round(n) : Math.round(n / 100) * 100);

// { asked, amount, most }: dollars a year at today's pay and limits, before and after the limit, and the limit itself.
export function savingText({ asked, amount, most }) {
  if (!(asked >= 1 && most >= 1)) return '';
  if (asked > amount + 1) return `That is about ${about(asked)} a year. The most allowed is ${moneyText(Math.round(most))}, so the plan uses that.`;
  return `About ${about(amount)} a year. The most allowed is ${moneyText(Math.round(most))}.`;
}
// The clause of a collapsed group's line: "100% 401(k)" (a share of the limit) or "10% of pay to 401(k)".
export const savingShort = (s, key, name) => (setTheirWay(s, savingOf(key)) ? `${s[savingOf(key).key]}% of pay to ${name}` : `${s[key]}% ${name}`);
