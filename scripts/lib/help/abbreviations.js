// The abbreviations a reader meets on the planners' pages (labels, notes, bubbles, lists): the glossary test wants an entry for each.
const STOP = new Set('A B AND OR NOT I OK ON OFF NO YES US DC NY CA MA MN PA NJ IL IN MD TX WI ID AR DE KY MS MO NE AK HI GA'.split(' '));

function abbreviations(page, DYN) {
  const parts = [];
  const walk = (n) => {
    if (n.text !== undefined) parts.push(n.text);
    for (const k of ['data-tip', 'title', 'aria-label', 'placeholder', 'data-shelf-line']) if (n.attrs?.[k]) parts.push(n.attrs[k]);
    for (const c of n.children ?? []) walk(c);
  };
  walk(page);
  for (const d of Object.values(DYN)) for (const f of [d, ...d.fields]) for (const k of ['label', 'short', 'tip', 'note']) if (typeof f[k] === 'string') parts.push(f[k]);
  const count = new Map();
  for (const m of parts.join(' \n ').matchAll(/\b(?:[A-Z][A-Z0-9&]{1,7}(?:-\d+)?|\d{2,3}\([a-z]{1,2}\)|W-2|T4)\b(?!\.)|\b\d{2,3}\([a-z]{1,2}\)/g)) {
    const w = m[0].replace(/s$/, '');
    if (!STOP.has(w)) count.set(w, (count.get(w) ?? 0) + 1);
  }
  return count;
}
module.exports = { abbreviations };
