// The US CSV export's columns: the plan's rows, each partner's retirement accounts, and the file name

import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { simulateWithAccountLog } from '../../../shared/core/projection/runs.js';
import { bareName } from '../../../shared/core/format/partner-text.js';
import { state } from '../../../shared/core/store.js';
import { stateMovesText } from '../../core/inputs/state-moves.js';
import { stateCodeAt } from '../../core/tax/resident-state.js';
import { STATE_RULES } from '../../core/tax/state-rules.js';
import { storeContext } from '../../core/projection/store-context.js';

  // Each column: its header, its value for row i (a number, a boolean or '' for blank) and whether it is money (the
  // writer converts money to the dollar view on screen, a `balance` at its year end's prices). Optional row fields are 0 when the row does not carry them.
  export function csvColumns() {
    const { sim, accountLog } = simulateWithAccountLog(storeContext()),
      single = !!state.singlePerson,
      // Partner B's columns, and the one for either of them: only in a couple's plan.
      couple = (...cols) => (single ? [] : cols),
      // PR 8: the other-asset columns, only with assets (each a part of an existing column, named so nothing is counted twice).
      withAssets = state.otherAssets.length > 0,
      assetCols = (...cols) => (withAssets ? cols : []),
      // Medical care and the HSA (2026-12-26): only in a run with them. What the HSA paid is part of the spending above it.
      withCare = sim.rows.some((r) => r.medicalCare !== undefined),
      withHsa = state.hsaEnabled,
      f = (label, key) => ({ label, money: true, value: (r) => r[key] ?? 0 }),
      home = (label, key) => ({ label, money: true, value: (r) => r.homeMove?.[key] ?? 0 }),
      bal = (label, key) => ({ ...f(label, key), balance: true }),
      slot = (label, kind, i) => ({ label, money: true, balance: true, value: (r, n) => accountLog[n][kind][i] });
    const columns = [
      { label: 'Calendar year', value: (r) => CURRENT_YEAR + r.year },
      { label: 'Year index', value: (r) => r.year },
      // Months PR 1: the months a row covers, only when a row has `share` (a stub year 0: a plan start month is set).
      ...(sim.rows.some((r) => r.share !== undefined) ? [{ label: 'Months', value: (r) => Math.round((r.share ?? 1) * 12) }] : []),
      { label: 'Partner A age', value: (r) => r.age },
      ...couple({ label: 'Partner B age', value: (r) => r.ageB }, { label: 'Any partner working', value: (r) => r.working }),
      { label: 'Partner A working', value: (r) => r.workingA },
      ...couple({ label: 'Partner B working', value: (r) => r.workingB }),
      // The state the year is taxed in: only in a plan a move changes.
      ...(stateMovesText(state) !== '' ? [{ label: 'State', value: (r) => STATE_RULES[stateCodeAt(state, r.year)].name }] : []),
      // Income
      f('Wages', 'wages'),
      f('Social Security', 'ss'),
      f('Pension', 'pension'),
      f('One-time income', 'oneTimeCash'),
      f('Borrowed', 'loanCash'),
      f('162(l) carry (+ received / - paid)', 'seSettlementIn'),
      f('Income before deductions (est.)', 'income'),
      f('MAGI (est., household)', 'magiProxy'),
      // Withdrawals
      f('RMD (incl. 72(t))', 'rmd'),
      f('72(t) payments', 'sepp72'),
      f('From traditional (incl. RMD, 72(t), inherited IRA)', 'traditionalWithdrawn'),
      f('From inherited IRA', 'inheritedDraw'),
      f('From brokerage', 'taxableWithdrawn'),
      f('Brokerage sold to pay tax', 'taxableSaleForTax'),
      f('From Roth', 'rothWithdrawn'),
      f('Inherited Roth payout', 'inheritedRothPayout'),
      f('From cash', 'cashWithdrawn'),
      ...(withHsa ? [f('From HSA', 'hsaPaid')] : []),
      f('From home equity', 'homeWithdrawn'),
      f('Shortfall (not funded)', 'shortfall'),
      // Conversions
      { label: 'Roth conversion', money: true, value: (r) => r.conversionGross ?? r.conversionAmount },
      f('Roth conversion (taxable part)', 'conversionAmount'),
      f('Backdoor Roth', 'backdoor'),
      // Spending
      f('Total spending', 'expenses'),
      f('Base spending', 'baseSpend'),
      f('Housing', 'housing'),
      f('Healthcare', 'healthcare'),
      ...(withCare ? [f('Medical care', 'medicalCare')] : []),
      f('Long-term care', 'ltc'),
      f('Loan payments', 'loanPayment'),
      f('Other recurring expenses', 'extraExpense'),
      f('One-time expenses', 'lumpExpense'),
      ...assetCols(
        f('Asset purchases (with buying costs, in one-time expenses)', 'assetBuy'),
        f('Asset carrying costs (in other recurring expenses)', 'assetCarry'),
        f('Asset sales (gross; the untaxed part, less selling costs and a loan paid off, in one-time income, the gain in wages)', 'assetSale'),
        f('Asset buying and selling costs', 'assetCosts'),
        f('Asset sale gains (in wages)', 'assetGain'),
        f('Loan paid off from a sale', 'loanPayoff'),
      ),
      // The home moves' own columns, only in a plan with one: a sale and a purchase meet in one step at the start of the year, and what
      // is left joins the brokerage account, so only a shortfall is in another column.
      ...(sim.rows.some((r) => r.homeMove !== undefined)
        ? [
            home('Home sold for', 'sold'),
            home('Home selling costs', 'costs'),
            home('Mortgage paid off from the sale', 'owed'),
            home('Home sale gain taxed (in MAGI)', 'taxable'),
            home('New home price', 'price'),
            home('New home mortgage', 'loan'),
            home('New home closing costs', 'closing'),
            { label: 'Home move: into brokerage (+) or paid from savings (-, in one-time expenses)', money: true, value: (r) => r.homeMove?.net ?? 0 },
          ]
        : []),
      f('Payroll health premiums (not in spending)', 'payrollPremiums'),
      // Taxes
      f('Taxes (total)', 'tax'),
      f('Early-withdrawal penalty (included in taxes)', 'earlyPenalty'),
      // Saving
      f('Contributions: traditional', 'contribTraditional'),
      f('Contributions: Roth', 'contribRoth'),
      f('Roth IRA money over the income limit', 'rothIraOver'),
      f('Employer contributions', 'employerContrib'),
      ...(withHsa ? [f('HSA contributions (yours, not in wages)', 'hsaContrib'), f('HSA contributions (employer)', 'hsaEmployer')] : []),
      f('Into cash', 'cashTopUp'),
      f('Into brokerage (incl. bond reserve)', 'reinvested'),
      f('Into bond reserve', 'toBondReserve'),
      // Balances
      bal('Taxable brokerage', 'taxable'),
      bal('Bonds (all accounts)', 'bonds'),
      bal('Traditional (all, incl. inherited; excl. bonds)', 'traditional'),
      bal('Roth (all, incl. inherited; excl. bonds)', 'roth'),
      bal('Cash / HYSA', 'cash'),
      ...(withHsa ? [bal('HSA', 'hsaBalance')] : []),
      bal('Home equity', 'homeEquity'),
      ...assetCols(bal('Other assets', 'otherAssets')),
      bal('Loan balances', 'loanBalance'),
      bal('Investable assets', 'investable'),
      bal('Net assets', 'total'),
      // Per account, by original owner, each with its share of that account type's bonds (ACCOUNT_SLOTS order)
      slot('Partner A traditional IRA (incl. its bonds)', 'trad', 0),
      slot('Partner A 401(k) (incl. its bonds)', 'trad', 1),
      ...couple(slot('Partner B traditional IRA (incl. its bonds)', 'trad', 2), slot('Partner B 401(k) (incl. its bonds)', 'trad', 3)),
      slot('Partner A Roth IRA (incl. its bonds)', 'roth', 0),
      slot('Partner A Roth 401(k) (incl. its bonds)', 'roth', 1),
      ...couple(slot('Partner B Roth IRA (incl. its bonds)', 'roth', 2), slot('Partner B Roth 401(k) (incl. its bonds)', 'roth', 3)),
      bal('Inherited IRA', 'inheritedTrad'),
      bal('Inherited Roth', 'inheritedRoth'),
      bal('IRA basis (after-tax dollars)', 'iraBasis'),
    ];
    return { rows: sim.rows, columns: columns.map((c) => ({ ...c, label: bareName(c.label, single) })), fileStem: 'outlast-annual-projection' };
  }
