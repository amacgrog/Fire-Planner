// Number and text formatting helpers: money, pct, compact, clamp, escapeHtml

  export const pct = (n) => (n || 0) / 100;
  export const escapeHtml = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  export const clamp = (n, min = 0, max = Infinity) => Math.min(max, Math.max(min, n));
  export const paychecksPerYear = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };
  // Whole dollars in full at any size ($10,731,204, never $11M); `compact` is the short form, for tiles and chart axes.
  export const money = (n) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(n || 0);
  export const compact = (n) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      notation: 'compact',
      minimumFractionDigits: 0, // Node 22's ICU keeps the currency's decimals without it ($69.0K); browsers already drop them
      maximumFractionDigits: 1,
    }).format(n || 0);
