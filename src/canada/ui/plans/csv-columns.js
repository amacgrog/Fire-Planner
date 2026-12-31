// The Canada CSV export's columns: the plan's rows (household RRSP/TFSA totals) and the file name

import { homeMoveColumns } from '../../../shared/core/format/home-move-parts.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { simulate } from '../../../shared/core/projection/simulate.js';
import { bareName } from '../../../shared/core/format/partner-text.js';
import { state } from '../../../shared/core/store.js';

  // Each column: its header, its value for row i (a number, a boolean or '' for blank) and whether it is money (the
  // writer converts money to the dollar view on screen, a `balance` at its year end's prices).
  export function csvColumns() {
    const sim = simulate(),
      single = !!state.singlePerson,
      // Partner B's columns, and the one for either of them: only in a couple's plan.
      couple = (...cols) => (single ? [] : cols),
      f = (label, key) => ({ label, money: true, value: (r) => r[key] ?? 0 }),
      bal = (label, key) => ({ ...f(label, key), balance: true }),
      // the other-asset columns, only with assets (each a part of an existing column, named so nothing is counted twice)
      withAssets = state.otherAssets.length > 0,
      assetCols = (...cols) => (withAssets ? cols : []),
      respCols = (...cols) => (sim.rows.some((r) => r.resp !== undefined) ? cols : []);
    const columns = [
      { label: 'Calendar year', value: (r) => CURRENT_YEAR + r.year },
      { label: 'Year index', value: (r) => r.year },
      // Months PR 1: the months a row covers, only when a row has `share` (a stub year 0: a plan start month is set).
      ...(sim.rows.some((r) => r.share !== undefined) ? [{ label: 'Months', value: (r) => Math.round((r.share ?? 1) * 12) }] : []),
      { label: 'Partner A age', value: (r) => r.age },
      ...couple({ label: 'Partner B age', value: (r) => r.ageB }, { label: 'Any partner working', value: (r) => r.working }),
      { label: 'Partner A working', value: (r) => r.workingA },
      ...couple({ label: 'Partner B working', value: (r) => r.workingB }),
      // Income
      f('Wages', 'wages'),
      f('CPP / OAS (after recovery tax)', 'ss'),
      f('Pension', 'pension'),
      f('One-time income', 'oneTimeCash'),
      f('Borrowed', 'loanCash'),
      f('Income-tested benefits', 'benefits'),
      f('GIS', 'benefitGis'),
      f('Allowance', 'benefitAllowance'),
      f('Canada Child Benefit', 'benefitCcb'),
      f('Canada Groceries and Essentials Benefit', 'benefitCgeb'),
      f('Canada Workers Benefit', 'benefitCwb'),
      f('Provincial child benefit', 'benefitProvChild'),
      f('Provincial senior benefit', 'benefitProvSenior'),
      f('Provincial credits', 'benefitProvCredit'),
      f('Income before deductions (est.)', 'grossIncome'),
      // Withdrawals
      f('RRIF minimum', 'rmd'),
      f('From RRSP/RRIF (incl. RRIF minimum)', 'traditionalWithdrawn'),
      f('From non-registered', 'taxableWithdrawn'),
      f('Non-registered sold to pay tax', 'taxableSaleForTax'),
      f('From TFSA', 'rothWithdrawn'),
      f('From cash', 'cashWithdrawn'),
      f('From home equity', 'homeWithdrawn'),
      f('Shortfall (not funded)', 'shortfall'),
      // Conversions
      f('RRSP meltdown', 'meltdown'),
      ...(sim.rows.some((r) => r.lifPaid > 0) ? [f('Paid by the LIF (in the RRIF minimum and RRSP/RRIF withdrawals)', 'lifPaid')] : []),
      ...(sim.rows.some((r) => r.unlocked > 0) ? [f('Unlocked to the RRSP (untaxed)', 'unlocked')] : []),
      ...(sim.rows.some((r) => r.meltdownSpent > 0) ? [f('Meltdown spent (in RRSP/RRIF withdrawals)', 'meltdownSpent')] : []),
      ...(sim.rows.some((r) => r.meltdownToTaxable > 0) ? [f('Meltdown over the TFSA room (into non-registered)', 'meltdownToTaxable')] : []),
      // Spending
      f('Total spending', 'expenses'),
      f('Base spending', 'baseSpend'),
      f('Housing', 'housing'),
      f('Healthcare', 'healthcare'),
      f('Long-term care', 'ltc'),
      f('Loan payments', 'loanPayment'),
      f('Other recurring expenses', 'extraExpense'),
      f('One-time expenses', 'lumpExpense'),
      ...respCols(f('RESP contributions (in one-time expenses)', 'respContrib'), f('RESP grants received', 'respGrant'), f('RESP payments (in wages and other income)', 'respPaid')),
      ...assetCols(
        f('Asset purchases (with buying costs, in one-time expenses)', 'assetBuy'),
        f('Asset carrying costs (in other recurring expenses)', 'assetCarry'),
        f('Asset sales (gross; the untaxed part, less selling costs and a loan paid off, in one-time income, the gain in wages)', 'assetSale'),
        f('Asset buying and selling costs', 'assetCosts'),
        f('Asset sale gains (in wages)', 'assetGain'),
        f('Loan paid off from a sale', 'loanPayoff'),
      ),
      ...homeMoveColumns(sim.rows, { account: 'non-registered', taxed: false }),
      f('Payroll premiums (not in spending)', 'payrollPremiums'),
      // Taxes
      f('Taxes (before income-tested benefits)', 'tax'),
      ...(sim.rows.some((r) => r.amt > 0 || r.amtCredit > 0) ? [f('Alternative minimum tax (in taxes)', 'amt'), f('Minimum tax carryover used (taken off taxes)', 'amtCredit')] : []),
      f('OAS recovery tax (deducted from CPP/OAS, not in taxes)', 'oasClawback'),
      // Saving
      f('Contributions: RRSP', 'contribRrsp'),
      ...(sim.rows.some((r) => r.spousalContrib > 0) ? [f('Paid into the partner\'s RRSP (in RRSP contributions)', 'spousalContrib'), f('Spousal RRSP draws taxed to the contributor', 'spousalAttributed')] : []),
      f('Contributions: TFSA', 'contribTfsa'),
      f('Contributions: FHSA', 'contribFhsa'),
      f('Employer contributions', 'employerContrib'),
      f('Into cash', 'cashTopUp'),
      f('Into TFSA and non-registered (incl. bond reserve)', 'reinvested'),
      ...(sim.rows.some((r) => r.surplusToTfsa > 0) ? [f('Left-over money into the TFSA (in the line above)', 'surplusToTfsa')] : []),
      f('Into bond reserve', 'toBondReserve'),
      // Balances
      bal('Non-registered', 'taxable'),
      bal('Bonds (all accounts)', 'bonds'),
      bal('RRSP/RRIF (household)', 'traditional'),
      ...(sim.rows.some((r) => r.locked !== undefined) ? [bal('Locked-in, LIRA/LIF (in RRSP/RRIF)', 'locked')] : []),
      bal('TFSA (household)', 'roth'),
      ...respCols(bal('RESP (the children\'s, in no total)', 'resp')),
      bal('Cash / HYSA (incl. FHSA)', 'cash'),
      bal('Home equity', 'homeEquity'),
      ...assetCols(bal('Other assets', 'otherAssets')),
      bal('Loan balances', 'loanBalance'),
      bal('Investable assets', 'investable'),
      bal('Net assets', 'total'),
    ];
    return { rows: sim.rows, columns: columns.map((c) => ({ ...c, label: bareName(c.label, single) })), fileStem: 'outlast-canada-annual-projection' };
  }
