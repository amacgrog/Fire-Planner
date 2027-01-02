// The projection's retirement row, a person's first retired year and the key-years table's years (rows carry whole years)

  // The row the results read "at retirement" from (the dashboard tiles, the printed report, the scenario comparison): the row of the
  // year retirement falls in, floor(retirementYear), the engine's retirement year (a fractional retirementYear, 5.5 at a retirement age
  // of 60.5, has no row 5.5: an exact lookup missed and read year 0), or row 0 when there is none. The bonds tile's row before
  // retirement is reserveReadoutYear (withdrawals/bond-ladder.js).
  export function retirementRow(rows, retirementYear) {
    const y = Math.floor(retirementYear);
    return rows.find((r) => r.year === y) || rows[0];
  }
  // The balances on the day retirement starts, as a row: the last working year's end balances at the prices (and with the ages) of the
  // year retirement falls in. A row's own balances are its year END's: read from the retirement row they are a year of withdrawals late.
  // `balanceYear` / `endFactor` tell balanceValueOf that these two figures stand at the START of the row's year.
  // A plan that retires in year 0 has no row before it: its first row, marked `firstYearEnd` for the label.
  export function retirementDay(rows, retirementYear) {
    const row = retirementRow(rows, retirementYear),
      before = rows.find((r) => r.year === row.year - 1);
    return before
      ? { ...row, investable: before.investable, total: before.total, balanceYear: row.year, ...(row.cumFactor === undefined ? null : { endFactor: row.cumFactor }), firstYearEnd: false }
      : { ...row, firstYearEnd: true };
  }
  // The first retired year of one person: the first year index y >= 0 with age + y >= retireAge, counted up as the year loop counts
  // (rows carry whole years, and a year is working while age < retireAge: 60.5 from 55 works years 0-5 and is first retired in year
  // 6; a whole age gives retireAge - age, a retirement age at or below the current age 0). The household's is the engines' own
  // retiredFrom. Capped at 200 years (a NaN ends the loop at 0).
  export function firstRetiredYear(age, retireAge) {
    let y = 0;
    while (y < 200 && age + y < retireAge) y++;
    return y;
  }
  // The age `who` ('A' or 'B') stops working in the plan: the retirement age, or the age of a modeled death before it (as the engines clamp it).
  export function stopsWorkingAge(inputs, who) {
    const retire = inputs['retireAge' + who];
    return inputs.survivorEnabled && !inputs.singlePerson && inputs.survivorPartner === who ? Math.min(retire, inputs.survivorDeathAge) : retire;
  }
  // The key-years table's year indices (renderTable): today, each partner's first retired year (a fractional retirement age has no
  // row of its own: the first row that counts the partner retired), the ages 55, 62, 67, 75, 82 and 90, and the life expectancy;
  // those inside the run (0..lastYear), once each, in order.
  export function keyTableYears(s, lastYear) {
    return [
      0,
      firstRetiredYear(s.ageA, s.retireAgeA),
      !s.singlePerson ? firstRetiredYear(s.ageB, s.retireAgeB) : null,
      55 - s.ageA,
      62 - s.ageA,
      67 - s.ageA,
      75 - s.ageA,
      82 - s.ageA,
      90 - s.ageA,
      s.lifeExpectancyA - s.ageA,
    ]
      .filter((v, i, a) => Number.isFinite(v) && v >= 0 && v <= lastYear && a.indexOf(v) === i)
      .sort((a, b) => a - b);
  }
