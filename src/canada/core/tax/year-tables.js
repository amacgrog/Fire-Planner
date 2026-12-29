// The federal and payroll figures of each table year (Canada), and the pick by the plan's first year

  // load-time: a literal data table (uses the global Infinity); reads nothing else
  // One object per tax year, the same keys in the same order (one hidden class). A plan reads the set of its first year
  // (`ctx.taxYear`) for its whole life and indexes it from there. A year before the first set reads the first, a year after the
  // last reads the last (the page says so: `tableYearFor`). The provinces and the benefit programs follow the same pick with a
  // block of changed fields (PROVINCE_CHANGES_2027 in province-rules.js, BENEFIT_CHANGES_2027 in benefits/benefit-rules.js).
  export const CA_2026 = {
    year: 2026,
    // CRA indexation notice for 2026: bracket tops, basic personal amount, age amount, medical expense floor, employment amount.
    fedCaps: [58523, 117045, 181440, 258482, Infinity],
    bpaMin: 14829,
    bpaEnhanced: 1623, // 16,452 - 14,829
    bpaPhaseStart: 181440,
    bpaPhaseEnd: 258482,
    ageAmount: 9208,
    ageThreshold: 46432,
    medicalThreshold: 2890,
    employmentAmount: 1501,
    oasRecoveryThreshold: 95323, // CRA OAS recovery tax page, retrieved 2026-10-06
    // CPP/QPP earnings ceilings and the basic exemption, the EI maximum insurable earnings, Quebec's workers deduction maximum.
    ympe: 74600,
    yampe: 85000,
    pensionExemption: 3500,
    eiMaximum: 68900,
    qcWorkersDeduction: 1450,
    // Yearly contribution limits.
    rrsp: 33810,
    tfsa: 7000,
    fhsa: 8000,
    // The minimum tax's basic exemption: the start of the fourth federal bracket.
    amtExemption: 181440,
    // Weekly EI maximum: 55% of the maximum insurable earnings over 52 weeks (canada.ca).
    eiWeekly: 729,
    // Quebec's own minimum tax: its basic exemption (Finance Quebec, AUTEN_IncomeTax2026.pdf).
    qcAmtExemption: 183680,
    // The federal LIF maximum's bond yield (OSFI, "Life Income Funds ...", the 2026 table).
    lifRate: 0.0349,
    // A Quebec LIF's yearly maximum under 55, a share of the balance (Retraite Quebec, 2026 key data, read 2026-12-29).
    qcLifRate: 0.0625,
    // The Quebec Pension Plan's monthly maxima (Retraite Quebec, "Key data", read 2026-12-26): the retirement pension at 65, its base part, and
    // the surviving spouse's pension under 45 without and with children, from 45 to 64, and from 65. `fixedYoung`, `fixedParent`, `fixed45`: its
    // fixed part under 65, 2022's 134.37, 487.12 and 524.61 (Retraite Quebec, actuarial valuation of 2021, appendix I) raised each January by the
    // plan's 6.5, 4.4, 2.6 and 2.0% (2027: 2.7%), to the cent each time; the same steps give the orphan's pension printed for 2027 from 2022's.
    qpp: { retirement: 1507.65, baseMax: 1441.25, survivorYoung: 719.5, survivorParent: 1129.95, survivor45: 1173.58, survivor65: 881.48, fixedYoung: 156.35, fixedParent: 566.8, fixed45: 610.43 },
    // The CPP survivor's pension, a month (s. 58; income/cpp-oas.js). `flat`: the flat rate under 65 (ESDC "Maximum Benefit Amounts", January
    // to March 2026). `baseMax`: the largest base pension, 25% of a twelfth of the average earnings ceiling of 2022 to 2026.
    cpp: { flat: 238.17, baseMax: 1441.25 },
  };
  // load-time: a literal data table (uses the global Infinity); reads nothing else
  export const CA_2027 = {
    year: 2027,
    // CRA, "Indexation adjustment for personal income tax and benefit amounts" (2027, index 2.6%), read 2026-12-23:
    // https://www.canada.ca/en/revenue-agency/services/tax/individuals/frequently-asked-questions-individuals/adjustment-personal-income-tax-benefit-amounts.html
    fedCaps: [60044, 120088, 186157, 265203, Infinity],
    bpaMin: 15214,
    bpaEnhanced: 1665, // 16,879 - 15,214
    bpaPhaseStart: 186157,
    bpaPhaseEnd: 265203,
    ageAmount: 9448,
    ageThreshold: 47639,
    medicalThreshold: 2966,
    employmentAmount: 1540,
    oasRecoveryThreshold: 97801,
    // CRA T4127, 124th edition (January 2027), read 2026-12-23; the workers deduction: Finance Quebec, AUTEN_IncomeTax2027.pdf.
    ympe: 76700,
    yampe: 87400,
    pensionExemption: 3500,
    eiMaximum: 70800,
    qcWorkersDeduction: 1495,
    // CRA, "MP, DB, RRSP, DPSP, ALDA, TFSA limits", read 2026-12-23. The FHSA limit is statutory (not indexed by law).
    rrsp: 35390,
    tfsa: 7500,
    fhsa: 8000,
    amtExemption: 186157, // worked out: no page states it for 2027
    eiWeekly: 749, // 55% of 70,800 / 52
    qcAmtExemption: 189465, // Finance Quebec, AUTEN_IncomeTax2027.pdf
    lifRate: 0.0392, // OSFI, the 2027 table
    qcLifRate: 0.0675, // Retraite Quebec, 2027 key data
    qpp: { retirement: 1578.42, baseMax: 1490.42, survivorYoung: 759.33, survivorParent: 1180.86, survivor45: 1225.67, survivor65: 931.8, fixedYoung: 160.57, fixedParent: 582.1, fixed45: 626.91 }, // Retraite Quebec
    // ESTIMATED, not published on 2026-12-26 (ESDC, in January): 238.17 x 1.027, the CPP's increase of January 2027, and 25% x 71,540 / 12, the
    // average earnings ceiling of 2023 to 2027 (the same number Retraite Quebec prints for the QPP).
    cpp: { flat: 244.6, baseMax: 1490.42 },
  };
  // The set a plan starting in `taxYear` reads.
  export function figuresFor(taxYear) {
    return taxYear >= 2027 ? CA_2027 : CA_2026;
  }
  export function figures(ctx) {
    return figuresFor(ctx.taxYear);
  }
  // The year of the figures a plan starting in `taxYear` reads (the page's wording).
  export function tableYearFor(taxYear) {
    return figuresFor(taxYear).year;
  }
