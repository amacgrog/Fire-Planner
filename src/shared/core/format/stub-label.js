// A projection row's calendar-year label (the year, and for a stub year 0 the months it covers) and a month-and-year label

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // '2026' for a whole year; a row with `share` (only a stub year 0 carries it) gets its months: '2026 (Nov–Dec)', '2026 (Dec)'.
  // The month is the plan start month when valid (2..12), else read back from the share.
  export function yearLabel(calendarYear, row, planStartMonth) {
    if (row.share === undefined) return String(calendarYear);
    const m = Number.isInteger(planStartMonth) && planStartMonth >= 2 && planStartMonth <= 12 ? planStartMonth : 13 - Math.round(row.share * 12);
    return `${calendarYear} (${m === 12 ? 'Dec' : MONTHS[m - 1] + '–Dec'})`;
  }

  // Months PR 3: a month of a calendar year for the payoff lines and the purchase hint: monthYear(2049, 10) is 'Oct 2049'.
  export function monthYear(calendarYear, month) {
    return `${MONTHS[month - 1]} ${calendarYear}`;
  }
