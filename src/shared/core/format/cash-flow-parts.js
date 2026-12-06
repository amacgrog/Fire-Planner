// Maps one projection row to the money-in and money-out parts of the yearly cash-flow chart

// The year's spending (row.expenses) in the cash-flow chart's five bands: the seven terms runProjection adds into it. Payroll
// health premiums are not a band: the chart's money in is wages net of them, and row.expenses never holds them.
export function spendingBands(row) {
  return [
    { key: 'housing', value: row.housing },
    { key: 'healthcare', value: row.healthcare + row.ltc },
    { key: 'loans', value: row.loanPayment },
    { key: 'everyday', value: row.baseSpend },
    { key: 'other', value: row.extraExpense + row.lumpExpense },
  ];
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
  const inParts = [
    // PR 6: a loan's borrowed cash (in the year's flow) is money in with wages and one-time income.
    { key: 'income', value: row.wages + row.oneTimeCash + (row.loanCash ?? 0) + Math.max(0, seIn) },
    { key: 'lifetime', value: row.ss + row.pension + (row.benefits ?? 0) },
    { key: 'rmd', value: rmd },
    { key: 'traditional', value: traditional },
    { key: 'roth', value: roth },
    { key: 'taxable', value: taxable },
    { key: 'cash', value: cash },
    { key: 'home', value: home },
    { key: 'shortfall', value: row.shortfall },
  ];
  const outParts = [
    // Months PR 1: the tax withheld before the plan start (only a stub year 0 carries it) was paid before the balances were read.
    { key: 'tax', value: row.tax + Math.max(0, -seIn) - (row.preStartTaxPaid ?? 0) },
    { key: 'spending', value: row.expenses },
    { key: 'contributions', value: row.contributions },
    { key: 'cashTopUp', value: row.cashTopUp },
    { key: 'reinvested', value: row.reinvested },
  ];
  const other = traditional + roth + taxable + cash + home;
  const drawn = rmd + other;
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
    // backdoor Roth's gross (PR 3)
    conversion: (row.conversionGross ?? row.conversionAmount ?? row.meltdown ?? 0) + (row.backdoor ?? 0),
    rate,
    excessRmd,
    bondReserve: row.toBondReserve,
    saleForTax: row.taxableSaleForTax,
    sepp72,
  };
}
