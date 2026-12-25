// Builds the printable report

import { escapeHtml, money } from '../../../shared/core/format/numbers.js';
import { currentMarketScenarioText } from '../../../shared/ui/results/market-scenario-banner.js';
import { movePreview } from '../../../shared/ui/plans/move-preview-snapshot.js';
import { simulate } from '../../../shared/core/projection/simulate.js';
import { investmentsEnd } from '../../../shared/core/format/answer-text.js';
import { retirementDay } from '../../../shared/core/projection/retirement-row.js';
import { displayValue } from '../../../shared/core/format/charts.js';
import { mode, state } from '../../../shared/core/store.js';
import { getBondCapPct, getBondDrawdownPct, getBondGlideYears, getBondYears, getBridgeYears } from '../../../shared/core/projection/year-factors.js';
import { retirementTotal } from '../../core/accounts/account-ledger.js';
import { fedRateChangeText } from '../../core/inputs/fed-rate-change.js';
import { heirsText } from '../../core/inputs/heirs.js';
import { assetRowStatus } from '../../core/inputs/dyn.js';
import { itemLabel } from '../../../shared/core/inputs/list-titles.js';
import { assetBuyMonth, assetBuyYear } from '../../../shared/core/income/other-assets.js';
import { monthName } from '../../../shared/core/inputs/dyn-fields.js';
import { fundedPercent, nestEggs } from '../../../shared/core/analysis/nest-egg.js';
import { nestEggBasis, nestEggShown } from '../../../shared/ui/results/nest-egg-tiles.js';
import { storeContext } from '../../core/projection/store-context.js';
import { cashFlowTableHtml, lifetimeTaxes } from '../../../shared/ui/plans/cash-flow-table.js';

  // Today's balances, as entered, one key-value row each: the brokerage account, cash and each retirement account that holds
  // money (Partner B's only for a couple).
  function currentBalances() {
    const b = (v) => (state.singlePerson ? 0 : v || 0),
      items = [
        ['Taxable brokerage', state.taxable],
        ['Cash / HYSA', state.cash],
        ['Partner A traditional IRA', state.tradIraA],
        ['Partner A 401(k)', state.trad401kA],
        ['Partner A Roth IRA', state.rothIraA],
        ['Partner A Roth 401(k)', state.roth401kA],
        ['Partner B traditional IRA', b(state.tradIraB)],
        ['Partner B 401(k)', b(state.trad401kB)],
        ['Partner B Roth IRA', b(state.rothIraB)],
        ['Partner B Roth 401(k)', b(state.roth401kB)],
      ];
    const held = items.filter(([, v]) => v > 0).map(([k, v]) => [`Balance today: ${k}`, money(v)]);
    return held.length ? held : [['Balances today', 'None entered']];
  }
  // The report's Social Security amount row (SS claiming optimizer PR 1): none while every amount is entered as paid at the start
  // age; otherwise which partners' amounts are the benefit at full retirement age, and for a couple that a spouse's benefit
  // includes any spousal excess (PR 5).
  function ssBasisRow() {
    const who = ['A', 'B'].filter((p) => state['ssBenefitBasis' + p] === 'pia' && !(p === 'B' && state.singlePerson));
    if (!who.length) return [];
    const whose = state.singlePerson || who.length === 2 ? '' : ` (Partner ${who[0]})`;
    return [['Social Security amount' + whose, 'At full retirement age, adjusted for the start age' + (state.singlePerson ? '' : '; a spouse is also paid any spousal benefit')]];
  }
  // The survivor benefit row (SS claiming optimizer PR 2): a widowed single person's survivor amount and start.
  function ssSurvivorRow() {
    if (!state.singlePerson || !state.ssWidowed || !(state.ssSurvivorMonthlyFra > 0)) return [];
    const from = state.ssSurvivorStartAge === null ? 'from full retirement age' : `from ${state.ssSurvivorStartAge}`;
    return [['Survivor benefit', `${money(state.ssSurvivorMonthlyFra)} a month at full retirement age, ${from}`]];
  }
  // When a bought asset is bought, for the report: 'bought this year', 'bought at 61', or with a buy month 'bought this April' / 'bought in April at 61'.
  function assetBoughtText(a) {
    const m = assetBuyMonth(a);
    if (assetBuyYear(a, state.ageA) === 0) return m > 1 ? 'bought this ' + monthName(m) : 'bought this year';
    return m > 1 ? `bought in ${monthName(m)} at ${a.buyAge}` : 'bought at ' + a.buyAge;
  }
  // PR 8: one key-assumption row per other asset: its kind, when it is held from, its price, its status (the row header's) and
  // the loan that pays for it.
  function otherAssetRows() {
    return state.otherAssets.map((a, i) => {
      const loan = a.loan >= 0 ? state.loans[a.loan] : undefined;
      return [
        `Other asset: ${itemLabel('otherAssets', a, i)}`,
        `${a.type === 'vehicle' ? 'Vehicle' : 'Property'}, ${a.owned ? 'owned, worth ' + money(a.price) + ' today' : assetBoughtText(a) + ' for ' + money(a.price) + " (today's dollars)"}, ${assetRowStatus(a)}${loan === undefined ? '' : ', with ' + itemLabel('loans', loan, a.loan)}`,
      ];
    });
  }
  export function buildPrintReport() {
    const sim = simulate(),
      retirement = retirementDay(sim.rows, sim.retirementYear),
      investments = investmentsEnd(sim, state),
      end = sim.rows.at(-1),
      currentInvestable = state.taxable + retirementTotal(state) + state.cash,
      eggs = nestEggs(storeContext({ withPlan: false }), sim),
      tenureLabels = { own: 'Own', rent: 'Rent', rentThenBuy: 'Rent, then buy' },
      stateSelect = document.getElementById('stateTax'),
      stateLabel = stateSelect?.selectedOptions[0]?.textContent || state.stateTax,
      genDate = new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
      kv = (pairs) =>
        `<table class="pr-kv"><tbody>${pairs
          .map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`)
          .join('')}</tbody></table>`;
    const resultsTable = kv([
      [
        'Retirement age(s)',
        state.singlePerson
          ? `Age ${state.retireAgeA}`
          : `Partner A: ${state.retireAgeA} · Partner B: ${state.retireAgeB}`,
      ],
      [
        retirement.firstYearEnd ? 'Investable assets at the end of the first retired year' : 'Investable assets at retirement',
        money(displayValue(retirement.investable, retirement.year, retirement.cumFactor)),
      ],
      [retirement.firstYearEnd ? 'Net worth at the end of the first retired year' : 'Net worth at retirement', money(displayValue(retirement.total, retirement.year, retirement.cumFactor))],
      [
        investments.label,
        `${investments.text} (${investments.note.charAt(0).toLowerCase() + investments.note.slice(1)})`,
      ],
      ['End assets', money(displayValue(end.total, end.year, end.cumFactor))],
      ['Lifetime taxes (est.)', money(lifetimeTaxes(sim.rows))],
      [`FI number, today's lifestyle (${nestEggBasis(eggs.now, money)}, ${state.fiWithdrawalRate}% withdrawal rate)`, money(nestEggShown(eggs.now.total, eggs.now))],
      [`FIRE number, your retirement (${nestEggBasis(eggs.retirement, money)})`, money(nestEggShown(eggs.retirement.total, eggs.retirement))],
      [
        'Currently funded',
        `${fundedPercent(currentInvestable, eggs.retirement)}% of FIRE number`,
      ],
    ]);
    const assumptionsTable = kv([
      ['Household', state.singlePerson ? 'Single person' : 'Couple'],
      [
        'Current age(s)',
        state.singlePerson ? `${state.ageA}` : `Partner A: ${state.ageA} · Partner B: ${state.ageB}`,
      ],
      [
        'Plan finances through age',
        state.singlePerson
          ? `${state.lifeExpectancyA}`
          : `Partner A: ${state.lifeExpectancyA} · Partner B: ${state.lifeExpectancyB}`,
      ],
      [
        'Current household income',
        state.singlePerson ? money(state.incomeA) : `${money(state.incomeA)} + ${money(state.incomeB)}`,
      ],
      ['Annual household spending', money(state.spending)],
      ...currentBalances(),
      ['Housing', tenureLabels[state.tenure] || state.tenure],
      ...otherAssetRows(),
      ['Filing status', state.filingStatus === 'mfj' ? 'Married filing jointly' : 'Single'],
      ['Resident state', stateLabel],
      ['Stock return assumption', `${state.returnRate}%`],
      ['Bond return assumption', `${state.bondReturn}%`],
      ['HYSA / cash rate assumption', `${state.hysaRate}%`],
      ['Inflation assumption', `${state.inflation}%`],
      ['Retirement bonds', `${getBondYears(state)} years of expenses`],
      ...(getBondYears(state) > 0 && state.bondSizing === 'net' ? [['Bonds sized on', 'Expenses less Social Security and pensions']] : []),
      ...(getBondYears(state) > 0 && getBondCapPct(state) > 0 ? [['Bond cap', `${getBondCapPct(state)}% of savings`]] : []),
      ...(getBondYears(state) > 0 && getBondGlideYears(state) > 0 ? [['Bonds moved to stocks over', `${getBondGlideYears(state)} years`]] : []),
      ...(getBondDrawdownPct(state) > 0 ? [['Down market', `Stocks more than ${getBondDrawdownPct(state)}% below their peak (after inflation)`]] : []),
      ...(getBridgeYears(state) > 0 ? [['Bridge bonds (brokerage)', `${getBridgeYears(state)} years of expenses`]] : []),
      // The page's shortfall line, when the brokerage account leaves the bridge short of its target.
      ...(sim.bridgeShortfall > 0 ? [['Bridge shortfall', `Bridge short by ${money(sim.bridgeShortfall)}: the brokerage account is too small.`]] : []),
      // SS claiming optimizer PR 1: an amount entered at full retirement age, only while one is.
      ...ssBasisRow(),
      ...ssSurvivorRow(),
      // Feedback B2: the benefit-cut what-if, only while it is on.
      ...(state.ssBenefitCutPct > 0 ? [['Social Security benefit cut', `${state.ssBenefitCutPct}% from ${state.ssBenefitCutStartYear}`]] : []),
      // Feedback C2: the federal rate what-if, only while it is on.
      ...[fedRateChangeText(state)].filter((t) => t !== null).map((t) => ['Federal rate change', t]),
      // Plan for heirs, only while it is on.
      ...[heirsText(state)].filter((t) => t !== null).map(() => ["Heirs' tax rate", `${state.heirsTaxPct}% on inherited traditional money`]),
    ]);
    const chartCanvas = document.getElementById('chart');
    let chartImg = '';
    try {
      chartImg = `<img src="${chartCanvas.toDataURL('image/png')}" alt="Projected total assets chart">`;
    } catch (e) {
      chartImg = '';
    }
    const withAssets = state.otherAssets.length > 0;
    const projRows = sim.rows
      .map(
        (r) =>
          `<tr><td>${r.age}${state.singlePerson ? '' : ` / ${r.ageB}`}</td><td>${money(displayValue(r.income, r.year, r.cumFactor))}</td><td>${money(displayValue(r.expenses, r.year, r.cumFactor))}</td><td>${money(displayValue(r.tax, r.year, r.cumFactor))}</td><td>${money(displayValue(r.taxable, r.year, r.cumFactor))}</td><td>${money(displayValue(r.bonds, r.year, r.cumFactor))}</td><td>${money(displayValue(r.traditional, r.year, r.cumFactor))}</td><td>${money(displayValue(r.roth, r.year, r.cumFactor))}</td><td>${money(displayValue(r.cash, r.year, r.cumFactor))}</td><td>${money(displayValue(r.homeEquity, r.year, r.cumFactor))}</td>${withAssets ? `<td>${money(displayValue(r.otherAssets ?? 0, r.year, r.cumFactor))}</td>` : ''}<td>${money(displayValue(r.total, r.year, r.cumFactor))}</td></tr>`,
      )
      .join('');
    const msText = currentMarketScenarioText();
    document.getElementById('printReport').innerHTML = `
      <h1>FIRE Planner — Report</h1>
      <p class="pr-meta">Generated ${genDate} · Values shown in ${mode === 'real' ? "inflation-adjusted 2026 dollars" : "future nominal dollars"} · Planning estimate only — not tax, investment, or legal advice.</p>
      ${msText === null ? '' : `<p class="pr-meta">Market scenario on: ${escapeHtml(msText)}. Every number below assumes it, in today's dollars on the scenario's own inflation.</p>`}
      ${movePreview === null ? '' : `<p class="pr-meta">Previewing a change: ${escapeHtml(movePreview.label)}. Not saved.</p>`}
      <h2>Key results</h2>
      ${resultsTable}
      <h2>Key assumptions</h2>
      ${assumptionsTable}
      <h2>Projected total assets</h2>
      ${chartImg}
      <h2>Year-by-year projection</h2>
      <table class="pr-proj"><thead><tr><th>Age${state.singlePerson ? '' : ' (A / B)'}</th><th>Income</th><th>Expenses</th><th>Taxes</th><th>Taxable</th><th>Bonds</th><th>Traditional</th><th>Roth</th><th>Cash</th><th>Home equity</th>${withAssets ? '<th>Other assets</th>' : ''}<th>Net assets</th></tr></thead><tbody>${projRows}</tbody></table>
      <h2>Year-by-year cash flow</h2>
      ${cashFlowTableHtml(sim.rows)}
      <p class="pr-disclaimer">"Income" is income before deductions: wages after retirement contributions, full Social Security, pension, interest and dividends, traditional withdrawals (RMDs included), any Roth conversion, and realized brokerage gains; no deduction is taken. "Expenses" is household spending plus healthcare, long-term care, housing, and any other loan payments; "Taxes" is estimated federal/state income tax plus payroll tax. This tool was built with AI assistance (Claude) and may contain mistakes; verify all figures independently before making financial decisions. Federal tax brackets, state brackets, retirement contribution limits, capital-gains thresholds, RMD tables, Medicare IRMAA tiers, and ACA premium tax credit rules are 2026 planning estimates and held constant in real terms; federal rates follow the rate what-if when one is set. "Cash flow" shows where each year's money came from and where it went (money in equals money out, apart from rounding); its Taxes column can differ from the year's taxes in a year that receives a self-employed health insurance (162(l)) carry, which it counts as income or tax, and the conversion moves money between accounts, so it is on neither side. Lifetime taxes is the sum of the projection's taxes.</p>
    `;
  }
