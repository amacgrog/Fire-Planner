// The federal tax, benefit and health figures of each table year (US), and the pick by the plan's first year

  // load-time: a literal data table (uses the global Infinity); reads nothing else
  // One object per tax year, the same keys in the same order (one hidden class). A plan reads the set of its first year
  // (`ctx.taxYear`) for its whole life: plan year 0 uses the amounts as they are and later years index them (taxIndexFactor,
  // limitFactor). A year before the first set reads the first, a year after the last reads the last (the page says so:
  // `tableYearFor`). The next year's refresh adds a set and one line in `figuresFor`; the older sets stay, so the tests pinned to
  // an earlier year keep their hand-computed figures. State rules are not here (state-rules.js, by `schedule`); law that names its own years
  // (the senior deduction, the SALT cap) is in federal-rules.js.
  export const US_2026 = {
    year: 2026,
    // Rev. Proc. 2025-32.
    stdDeduction: { mfj: 32200, single: 16100, hoh: 24150 },
    stdExtra65: { mfj: 1650, single: 2050, hoh: 2050 },
    gainBands: { mfj: [98900, 613700], single: [49450, 545500], hoh: [66200, 579600] },
    brackets: {
      mfj: [[24800, 0.1], [100800, 0.12], [211400, 0.22], [403550, 0.24], [512450, 0.32], [768700, 0.35], [Infinity, 0.37]],
      single: [[12400, 0.1], [50400, 0.12], [105700, 0.22], [201775, 0.24], [256225, 0.32], [640600, 0.35], [Infinity, 0.37]],
      hoh: [[17700, 0.1], [67450, 0.12], [105700, 0.22], [201750, 0.24], [256200, 0.32], [640600, 0.35], [Infinity, 0.37]],
    },
    qbi: { joint: 403500, other: 201750, minimum: 400, minimumQbi: 1000 },
    ctcPerChild: 2200,
    ctcRefundableCap: 1700,
    wageBase: 184500, // SSA
    // The Social Security benefit formula's bend points for workers first eligible in the year, dollars a month: the Federal Register
    // notice of November 3, 2025 (2025-19763), read through a search on 2026-12-28 (ssa.gov and the notice were not opened).
    bendPoints: [1286, 7749],
    earningsTest: { lower: 24480, higher: 65160 }, // SSA
    // IRS Notice 2025-67 and News Release IR-2025-111.
    limits: {
      deferral: 24500, // IRC 402(g): elective deferrals
      catchUp50: 8000, // IRC 414(v): catch-up from age 50 (also 64 and over)
      catchUp60to63: 11250, // SECURE 2.0 section 109: the larger catch-up at ages 60 to 63
      annualAdditions: 72000, // IRC 415(c)(1)(A): all annual additions, also at most 100% of pay; catch-ups are outside it
      compensation: 360000, // IRC 401(a)(17): the most pay a percentage-of-pay contribution can count
      rothCatchUpWages: 150000, // SECURE 2.0 section 603: catch-ups must be Roth over this prior-year FICA wage
      ira: 7500, // IRC 219(b)(5)(A)
      iraCatchUp: 1100, // IRC 219(b)(5)(B), indexed since 2024
    },
    iraCovered: { mfj: [129000, 149000], single: [81000, 91000] },
    iraSpouseCovered: [242000, 252000],
    // Where the Roth IRA contribution's phase-out begins (IRC 408A(c)(3)); its width is in income/ira-deduction.js.
    rothIraStart: { mfj: 242000, single: 153000 },
    // The alternative minimum tax (Rev. Proc. 2025-32 section 4.10): the exemption, the income it starts to shrink at, and the
    // excess the 28% rate starts at.
    amt: { exemption: { mfj: 140200, single: 90100, hoh: 90100 }, phaseStart: { mfj: 1000000, single: 500000, hoh: 500000 }, start28: 244500 },
    // The poverty guidelines a coverage year uses are the previous year's (HHS, January 2025, 90 FR 5917): the 48 states and DC, and
    // the higher ones of Alaska and Hawaii (26 U.S.C. 36B(d)(3) through 42 U.S.C. 9902(2)). [one person, each person more].
    fpl: { states: [15650, 5500], ak: [19550, 6880], hi: [17990, 6330] },
    hsa: { self: 4400, family: 8750 }, // Rev. Proc. 2025-19; the extra from 55 is fixed in the law (accounts/hsa.js)
    partB: 202.9, // the standard Medicare Part B premium a month (CMS MLN Matters MM14279)
    // KFF, Marketplace Average Benchmark Premiums, read 2027-01-02 (the address is in docs/help/figure-sources.js): the average
    // second-lowest-cost silver premium a month for a 40-year-old, before any credit (healthcare/premium-by-age.js reads it).
    premium40: {
      us: 625, // the country's average, for a saved state this planner does not know
      ak: 1032, al: 645, ar: 774, az: 532, ca: 570, co: 557, ct: 870, dc: 610, de: 691, fl: 683, ga: 615, hi: 541, ia: 501,
      id: 490, il: 646, in: 474, ks: 670, ky: 590, la: 646, ma: 494, md: 414, me: 709, mi: 523, mn: 448, mo: 605, ms: 662,
      mt: 692, nc: 638, nd: 570, ne: 710, nh: 401, nj: 545, nm: 623, nv: 497, ny: 817, oh: 513, ok: 604, or: 543, pa: 572,
      ri: 506, sc: 564, sd: 655, tn: 711, tx: 661, ut: 640, va: 455, vt: 1299, wa: 612, wi: 611, wv: 1073, wy: 1090,
    },
    // IRC 36B(b)(3)(A)(i), Rev. Proc. 2025-25: [share of the poverty line, percent of income]; `under133` below the first point.
    acaUnder133: 2.1,
    acaPct: [[1.33, 3.14], [1.5, 4.19], [2.0, 6.6], [2.5, 8.44], [3.0, 9.96], [4.0, 9.96]],
    // Part B plus Part D a month (CMS, Nov 2025): [upper bound, amount, bound inclusive].
    irmaa: {
      mfj: [[218000, 0, true], [274000, 95.7, true], [342000, 240.4, true], [410000, 385.0, true], [750000, 529.6, false], [Infinity, 578.0, true]],
      single: [[109000, 0, true], [137000, 95.7, true], [171000, 240.4, true], [205000, 385.0, true], [500000, 529.6, false], [Infinity, 578.0, true]],
    },
  };
  // load-time: a literal data table (uses the global Infinity); reads nothing else
  export const US_2027 = {
    year: 2027,
    // Rev. Proc. 2026-35 (sections 3.01, 3.03, 3.05, 3.15, 3.28), https://www.irs.gov/pub/irs-drop/rp-26-35.pdf, read 2026-12-23.
    stdDeduction: { mfj: 33200, single: 16600, hoh: 24925 },
    stdExtra65: { mfj: 1700, single: 2100, hoh: 2100 },
    gainBands: { mfj: [102100, 633600], single: [51050, 563200], hoh: [68350, 598400] },
    brackets: {
      mfj: [[25600, 0.1], [104050, 0.12], [218250, 0.22], [416650, 0.24], [529100, 0.32], [793650, 0.35], [Infinity, 0.37]],
      single: [[12800, 0.1], [52025, 0.12], [109125, 0.22], [208325, 0.24], [264550, 0.32], [661375, 0.35], [Infinity, 0.37]],
      hoh: [[18250, 0.1], [69650, 0.12], [109100, 0.22], [208300, 0.24], [264550, 0.32], [661350, 0.35], [Infinity, 0.37]],
    },
    qbi: { joint: 416600, other: 208300, minimum: 415, minimumQbi: 1030 },
    ctcPerChild: 2300,
    ctcRefundableCap: 1800,
    wageBase: 192300, // IRS Publication 15 (2027), https://www.irs.gov/pub/irs-pdf/p15.pdf, read 2026-12-23
    // The Federal Register notice of October 26, 2026 (2026-21796), read through a search on 2026-12-28, and checked by hand: 180 and 1,085 x the
    // 2025 average wage 72,800.33 / the 1977 one 9,779.44 = 1,339.96 and 8,076.98.
    bendPoints: [1340, 8077],
    // SSA, https://www.ssa.gov/oact/cola/rtea.html, read 2026-12-26.
    earningsTest: { lower: 25560, higher: 67920 },
    // IRS Notice 2026-66, https://www.irs.gov/pub/irs-drop/n-26-66.pdf, read 2026-12-23 (each key's section: the 2026 set).
    limits: {
      deferral: 25500,
      catchUp50: 8500,
      catchUp60to63: 11750,
      annualAdditions: 75000,
      compensation: 375000,
      rothCatchUpWages: 155000,
      ira: 7500,
      iraCatchUp: 1100,
    },
    iraCovered: { mfj: [133000, 153000], single: [83000, 93000] },
    iraSpouseCovered: [250000, 260000],
    rothIraStart: { mfj: 250000, single: 158000 }, // Notice 2026-66, read 2026-12-26
    // Rev. Proc. 2026-35 section 3.11, read 2026-12-26.
    amt: { exemption: { mfj: 144700, single: 93000, hoh: 93000 }, phaseStart: { mfj: 1031900, single: 515950, hoh: 515950 }, start28: 252500 },
    // The 2026 HHS guidelines (https://aspe.hhs.gov/topics/poverty-economic-mobility/poverty-guidelines, read 2026-12-26; 91 FR, document 2026-00755).
    fpl: { states: [15960, 5680], ak: [19950, 7100], hi: [18360, 6530] },
    hsa: { self: 4500, family: 9000 }, // Rev. Proc. 2026-24 section 3.01, https://www.irs.gov/pub/irs-drop/rp-26-24.pdf, read 2026-12-26
    partB: 209.4, // CMS fact sheet of November 17, 2026 (the address below), read 2026-12-26
    // KFF, the same table for 2027 (as corrected November 6, 2026), read 2027-01-02.
    premium40: {
      us: 703, // the country's average, for a saved state this planner does not know
      ak: 1284, al: 712, ar: 757, az: 609, ca: 633, co: 615, ct: 1005, dc: 678, de: 876, fl: 738, ga: 733, hi: 592, ia: 528,
      id: 553, il: 707, in: 537, ks: 748, ky: 667, la: 730, ma: 551, md: 491, me: 804, mi: 595, mn: 525, mo: 675, ms: 814,
      mt: 889, nc: 660, nd: 610, ne: 780, nh: 486, nj: 665, nm: 725, nv: 565, ny: 1041, oh: 603, ok: 686, or: 656, pa: 648,
      ri: 629, sc: 702, sd: 704, tn: 796, tx: 737, ut: 716, va: 549, vt: 1313, wa: 768, wi: 720, wv: 1185, wy: 1190,
    },
    // Rev. Proc. 2026-26 section 3.01, https://www.irs.gov/pub/irs-drop/rp-26-26.pdf, read 2026-12-23.
    acaUnder133: 2.15,
    acaPct: [[1.33, 3.23], [1.5, 4.3], [2.0, 6.78], [2.5, 8.66], [3.0, 10.22], [4.0, 10.22]],
    // CMS fact sheet, https://www.cms.gov/newsroom/fact-sheets/2027-medicare-parts-b-premiums-deductibles, read 2026-12-23:
    // Part B 83.70, 209.40, 335.00, 460.60, 502.40 plus Part D 15.40, 39.70, 64.00, 88.30, 96.40.
    irmaa: {
      mfj: [[224000, 0, true], [282000, 99.1, true], [354000, 249.1, true], [424000, 399.0, true], [750000, 548.9, false], [Infinity, 598.8, true]],
      single: [[112000, 0, true], [141000, 99.1, true], [177000, 249.1, true], [212000, 399.0, true], [500000, 548.9, false], [Infinity, 598.8, true]],
    },
  };
  // The set a plan starting in `taxYear` reads.
  export function figuresFor(taxYear) {
    return taxYear >= 2027 ? US_2027 : US_2026;
  }
  export function figures(ctx) {
    return figuresFor(ctx.taxYear);
  }
  // The year of the figures a plan starting in `taxYear` reads (the page's wording).
  export function tableYearFor(taxYear) {
    return figuresFor(taxYear).year;
  }
