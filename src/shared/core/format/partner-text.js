// Takes "Partner A" out of a name in a one-person plan, which has nobody else to tell apart

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// "Partner A Social Security / month" is "Your Social Security / month", "Starts at Partner A age" is "Starts at your age"; a couple's name
// is returned as it is.
export function ownName(text, single) {
  if (!single) return text;
  return text
    .replace(/^Partner A: (.)/, (_, first) => first.toUpperCase())
    .replace(/, Partner A\b| \(Partner A\)/g, '')
    .replace(/^Partner A is /, 'You are ')
    .replace(/^Partner A(?:'s)? /, 'Your ')
    .replace(/Partner A(?:'s)? /g, 'your ');
}
// The same for a column or a table row, which need no "your": "Partner A age" is "Age".
export const bareName = (text, single) => (single ? capital(text.replace(/^Partner A(?:'s)? /, '')) : text);
