// Canada alternative minimum tax: the federal minimum amount on form T691, the provincial share and the 7-year carryover

  // Form T691 (2025, canada.ca, read 2026-12-26). Adjusted taxable income counts a capital gain in full and a dividend at the amount
  // received; the minimum is 20.5% of what is over the basic exemption, less half of the non-refundable credits. The exemption is the
  // start of the fourth federal bracket (177,882 in 2025; `amtExemption` in year-tables.js), indexed. Left out: half of the CPP deductions added back
  // (at most about $90 of tax).
  export const AMT_RATE = 0.205;
  export const AMT_CREDIT_SHARE = 0.5;
  export const AMT_CARRY_YEARS = 7;
  // The part of a grossed-up eligible dividend that was not received (T691 line 85).
  export const DIVIDEND_GROSS_UP_SHARE = 0.275362;
  // Each province's tax on the federal additional amount, and its credit for a carryover used: the "minimum tax" lines of each form 428
  // for 2025 (Ontario's is the rate on its carryover line). BC and NL set theirs as their lowest rate over the lowest federal one: 5.6% / 14%,
  // rounded to a thousandth (Income Tax Act, s. 4.8), and 8.7% / 14%, rounded to a tenth of a percent (Income Tax Act, 2000, s. 30), both read
  // 2027-01-02; tests/unit/canada/amt-share.test.js fails when a rate moves and these do not. Quebec has its own minimum tax (below).
  export const AMT_PROVINCE_RATE = { on: 0.2463, bc: 0.4, ab: 0.35, sk: 0.5, mb: 0.5, qc: 0, nb: 0.57, ns: 0.575, pe: 0.575, nl: 0.621 };
  // Quebec's minimum tax (Finance Quebec, Information Bulletin 2024-8, pages 6 to 8, read 2026-12-26): the federal formula with a rate of
  // 19%, an exemption of its own (`qcAmtExemption` in year-tables.js), and each credit allowed in the federal proportion (half). A gain counts in
  // full and a dividend at the amount received, as federally. It is worked out on Quebec's income and compared with Quebec's tax, and what it
  // adds is carried over seven years on its own (the Q fields).
  export const QC_AMT_RATE = 0.19;
  // What the last personTaxCA charged (`add`) or took off (`used`), federal dollars, and incomeTaxCA's per return (A / B). A scratch object: read it right after the call.
  export const AMT_OUT = { add: 0, used: 0, addA: 0, addB: 0, usedA: 0, usedB: 0, addQ: 0, usedQ: 0, addQA: 0, addQB: 0, usedQA: 0, usedQB: 0 };

  // The carryover: one [year, federal dollars] entry for each year that paid the minimum tax, usable in the next seven years.
  export function amtCarryAt(lots, year) {
    let sum = 0;
    for (let i = 0; i < lots.length; i++) if (year - lots[i][0] <= AMT_CARRY_YEARS) sum += lots[i][1];
    return sum;
  }
  // The year's change to one person's carryover: what was used comes off the oldest entries first.
  export function amtSettle(lots, year, add, used) {
    let rest = used;
    for (let i = 0; i < lots.length && rest > 0; i++) {
      if (year - lots[i][0] > AMT_CARRY_YEARS) continue;
      const take = Math.min(rest, lots[i][1]);
      lots[i][1] -= take;
      rest -= take;
    }
    if (add > 0) lots.push([year, add]);
  }
