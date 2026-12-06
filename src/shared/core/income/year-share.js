// year-share: the plan start month and year 0's share of a year (a stub year), the stub-year return, the unemployment weeks left

// The plan start month when valid (an integer 2..12), else 0 (January, a missing or any other value means the whole year).
export function planStartMonthOf(inputs) {
  const m = inputs.planStartMonth;
  return Number.isInteger(m) && m >= 2 && m <= 12 ? m : 0;
}

// The share of the year the plan covers: (13 - m) / 12 in year 0 when a start month is set, else 1.
export function planYearShare(inputs, year) {
  if (year !== 0) return 1;
  const m = planStartMonthOf(inputs);
  return m === 0 ? 1 : (13 - m) / 12;
}

// A yearly return over a part of a year: r itself for the whole year, else the compounded fraction.
export function stubReturn(r, share) {
  return share === 1 ? r : Math.pow(1 + r, share) - 1;
}

// Unemployment weeks left after the months before the start; the caller passes Math.min(52, weeks), in a stub year 0 only.
export function uiWeeksAfterStart(weeks, m) {
  return Math.max(0, weeks - 52 * (m - 1) / 12);
}
