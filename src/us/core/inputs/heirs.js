// Plan for heirs: the heirs' tax rate's range and input rule, and its words for the summary and the print report

  export const HEIRS_TAX_PCT_MIN = 0;
  export const HEIRS_TAX_PCT_MAX = 50;
  // The rate, a whole percent 0 to 50, on the object passed (normalizeState's, or the store's from the field hook). A blank or a
  // non-number is `fallback` (normalizeState passes the default; while typing it is 0, as every number box reads a blank).
  export function clampHeirsTaxPct(s, fallback = 0) {
    const v = s.heirsTaxPct;
    const ok = v !== null && v !== undefined && typeof v !== 'boolean' && !(typeof v === 'string' && v.trim() === '') && Number.isFinite(Number(v));
    s.heirsTaxPct = ok ? Math.min(HEIRS_TAX_PCT_MAX, Math.max(HEIRS_TAX_PCT_MIN, Math.round(Number(v)))) : fallback;
  }
  // "Heirs at 24%" while the box is on, else null.
  export function heirsText(s) {
    return s.heirsEnabled ? `Heirs at ${s.heirsTaxPct}%` : null;
  }
  // The optimizer card's line: the same, and that the history searches run longer (each plans twice, the never-worse check).
  export function heirsOptimizerNote(s) {
    return s.heirsEnabled ? heirsValueNote(s) + ' History searches take about twice as long.' : '';
  }
  // The line the bracket, claiming and optimizer cards add while the box is on, else ''.
  export function heirsValueNote(s) {
    return s.heirsEnabled ? `After tax at your heirs' rate, ${s.heirsTaxPct}%.` : '';
  }
