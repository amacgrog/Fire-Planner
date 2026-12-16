// The projection's retirement row: the row of the year retirement falls in (rows carry whole years)

  // The row the results read "at retirement" from (the dashboard tiles, the printed report, the scenario comparison): the row of the
  // year retirement falls in, floor(retirementYear), the engine's retirement year (a fractional retirementYear, 5.5 at a retirement age
  // of 60.5, has no row 5.5: an exact lookup missed and read year 0), or row 0 when there is none. The bonds tile's row before
  // retirement is reserveReadoutYear (withdrawals/bond-ladder.js).
  export function retirementRow(rows, retirementYear) {
    const y = Math.floor(retirementYear);
    return rows.find((r) => r.year === y) || rows[0];
  }
