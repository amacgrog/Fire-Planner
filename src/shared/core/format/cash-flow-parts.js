// Maps one projection row to the money-in and money-out parts of the yearly cash-flow chart

// The year's spending (row.expenses) in the cash-flow chart's five bands: the terms runProjection adds into it (medical care, US, only on a
// row that carries it). Payroll
// health premiums are not a band: the chart's money in is wages net of them, and row.expenses never holds them.
export function spendingBands(row) {
  return [
    { key: 'housing', value: row.housing },
    { key: 'healthcare', value: row.healthcare + row.ltc + (row.medicalCare ?? 0) },
    { key: 'loans', value: row.loanPayment },
    { key: 'everyday', value: row.baseSpend },
    { key: 'other', value: row.extraExpense + row.lumpExpense },
  ];
}

// The part names for a run's rows: a run with 72(t) payments names them with the RMD, one with HSA contributions (US) with the
// other contributions. `labels` is the country's CASH_FLOW_LABELS.
export function cashFlowLabelsFor(labels, rows) {
  const out = { ...labels };
  if (labels.rmdWithSepp && rows.some((r) => (r.sepp72 ?? 0) >= 1)) out.rmd = labels.rmdWithSepp;
  if (labels.contributionsWithHsa && rows.some((r) => (r.hsaContrib ?? 0) >= 1)) out.contributions = labels.contributionsWithHsa;
  return out;
}

export function cashFlowParts(row, prevInvestable) {
  const seIn = row.seSettlementIn ?? 0;
  const rmd = row.rmd;
  const traditional = row.traditionalWithdrawn - rmd;
  const roth = row.rothWithdrawn + (row.inheritedRothPayout ?? 0);
  const taxable = row.taxableWithdrawn + row.taxableSaleForTax;
  const cash = row.cashWithdrawn;
  const home = row.homeWithdrawn;
  const sepp72 = row.sepp72 ?? 0;
  // US, a run with an HSA: what it paid is money in; the own contributions left the wages untaxed, so they are income and saved.
  const hsaPaid = row.hsaPaid ?? 0;
  const hsaContrib = row.hsaContrib ?? 0;
  const inParts = [
    // PR 6: a loan's borrowed cash (in the year's flow) is money in with wages and one-time income.
    { key: 'income', value: row.wages + row.oneTimeCash + (row.loanCash ?? 0) + Math.max(0, seIn) + hsaContrib },
    { key: 'lifetime', value: row.ss + row.pension + (row.benefits ?? 0) },
    { key: 'rmd', value: rmd },
    { key: 'traditional', value: traditional },
    { key: 'roth', value: roth },
    { key: 'taxable', value: taxable },
    { key: 'cash', value: cash },
    ...(row.hsaPaid === undefined ? [] : [{ key: 'hsa', value: hsaPaid }]),
    { key: 'home', value: home },
    { key: 'shortfall', value: row.shortfall },
  ];
  const outParts = [
    // Months PR 1: the tax withheld before the plan start (only a stub year 0 carries it) was paid before the balances were read.
    { key: 'tax', value: row.tax + Math.max(0, -seIn) - (row.preStartTaxPaid ?? 0) },
    { key: 'spending', value: row.expenses },
    { key: 'contributions', value: row.contributions + hsaContrib },
    { key: 'cashTopUp', value: row.cashTopUp },
    { key: 'reinvested', value: row.reinvested },
  ];
  const other = traditional + roth + taxable + cash + home;
  const drawn = rmd + other + hsaPaid;
  let rate = null;
  if (drawn >= 1 && prevInvestable !== null && prevInvestable >= 1) {
    const r = drawn / prevInvestable;
    if (r <= 1) rate = r;
  }
  let excessRmd = 0;
  if (other < 1 && rmd - sepp72 >= 1) {
    excessRmd = Math.min(rmd - sepp72, Math.max(0, row.cashTopUp - row.oneTimeCash - (row.loanCash ?? 0) - (row.inheritedRothPayout ?? 0) + row.reinvested));
  }
  return {
    in: inParts,
    out: outParts,
    spendingBands: spendingBands(row),
    // the dollars moved to Roth: a US basis year's gross (conversionGross; conversionAmount is its taxable part, PR 2), plus a US
    // backdoor Roth's gross (PR 3); Canada: the meltdown less the part spent, which is in traditionalWithdrawn
    conversion: (row.conversionGross ?? row.conversionAmount ?? (row.meltdown ?? 0) - (row.meltdownSpent ?? 0)) + (row.backdoor ?? 0),
    rate,
    excessRmd,
    bondReserve: row.toBondReserve,
    saleForTax: row.taxableSaleForTax,
    sepp72,
  };
}
