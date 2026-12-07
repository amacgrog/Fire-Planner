// year-share: the plan start month and year 0's share of a year (a stub year), the stub-year return, the unemployment weeks left, and a row's months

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

// A row's first month in its start year: startMonth when an integer 2..12, else 1 (January).
export function rowStartMonth(row) {
  const m = row.startMonth;
  return Number.isInteger(m) && m >= 2 && m <= 12 ? m : 1;
}

// A row's last month in its end year: endMonth when an integer 1..11, else 12 (December).
export function rowEndMonth(row) {
  const m = row.endMonth;
  return Number.isInteger(m) && m >= 1 && m <= 11 ? m : 12;
}

// Whether the row has a start month after January or an end month before December (else it keeps the yearly rules).
export function rowHasMonths(row) {
  return rowStartMonth(row) !== 1 || rowEndMonth(row) !== 12;
}

// The months of a year the row is active, counted from month `from` through `to` (1..12), over 12. The start year is
// Math.ceil(startAge) and the end year Math.floor(endAge); the start month applies in the first, the end month in the last.
function monthsActive(row, age, from, to) {
  if (age < Math.ceil(row.startAge) || age > Math.floor(row.endAge)) return 0;
  const lo = Math.max(from, age === Math.ceil(row.startAge) ? rowStartMonth(row) : 1),
    hi = Math.min(to, age === Math.floor(row.endAge) ? rowEndMonth(row) : 12);
  return Math.max(0, hi - lo + 1) / 12;
}

// The share of the year at `age` the row is active from month `from` on (1 for the whole year).
export function rowMonthShare(row, age, from) {
  return monthsActive(row, age, from, 12);
}

// The share of the year at `age` the row is active in the months before month `m` (1..m-1).
export function rowMonthsBefore(row, age, m) {
  return monthsActive(row, age, 1, m - 1);
}

// Whether the row is active at `age`: today's window, and for a row with months some month of that year (a same-year row
// whose end month is before its start month is never active).
export function rowActiveAt(row, age) {
  return row.startAge <= age && age <= row.endAge && (!rowHasMonths(row) || monthsActive(row, age, 1, 12) > 0);
}

// { startMonth } / { endMonth } for the stored values only (a number, or an integer-valued numeric string, converted), to spread into a row.
export function rowMonthKeys(x) {
  const read = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN),
    sm = read(x.startMonth),
    em = read(x.endMonth);
  return {
    ...(Number.isInteger(sm) && sm >= 2 && sm <= 12 ? { startMonth: sm } : {}),
    ...(Number.isInteger(em) && em >= 1 && em <= 11 ? { endMonth: em } : {}),
  };
}

// The share of the period's return a dollar deposited over months lo..hi earns, under the withdrawal timing fraction f (end 0,
// mid 0.5, start 1). The period is the year (from 1) or the stub (from the plan start month), n = 13 - from months: f of the
// window's months plus the months after it, over n (a window over the whole period gives f). 0 at f = 0 ("end": every dollar
// arrives on December 31).
export function windowDepositFraction(lo, hi, from, f) {
  return f > 0 ? (f * (hi - lo + 1) + (12 - hi)) / (13 - from) : 0;
}
