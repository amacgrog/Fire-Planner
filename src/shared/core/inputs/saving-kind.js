// Which of its two boxes a yearly saving is set by: the share of the limit, or the percent of pay / dollars a year people know it as

import { SETUP_ITEMS } from '#country/core/seam-SETUP_ITEMS';

// A setup item with `by` = { mode, kind, key } has two state keys for one answer: its own (keys[0], a share of the yearly limit) and
// `by.key`, in use while s[by.mode] is `by.kind`. Everything that asks "is it answered" asks about its own key.
// Returns { main, mode, kind, key, partner } for either key of such a saving, or null for any other key.
export function savingOf(key) {
  for (const { keys: [main], by, partner } of SETUP_ITEMS) if (by && (main === key || by.key === key)) return { main, ...by, partner };
  return null;
}
export const savings = () => SETUP_ITEMS.filter((item) => item.by).map((item) => savingOf(item.keys[0]));
// Whether the second box (percent of pay, dollars) is the one in use.
export const setTheirWay = (s, saving) => s[saving.mode] === saving.kind;
// The key whose box shows a saving's value now; any other key is itself.
export function shownKey(s, key) {
  const saving = savingOf(key);
  return saving === null ? key : setTheirWay(s, saving) ? saving.key : saving.main;
}
// The key a question is asked under.
export const askedKey = (key) => savingOf(key)?.main ?? key;
