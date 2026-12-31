// Builds the printable report

import { homeMovesText } from '../../../shared/core/inputs/home-move-fields.js';
import { retireShort } from '../../../shared/core/format/retire-text.js';
import { isWidowed } from '../../core/income/cpp-oas.js';
import { continuedPensionRows } from '../../../shared/core/income/pension-income.js';
import { benefitCutText } from '../../core/inputs/benefit-cut.js';
import { fedRateChangeText } from '../../../shared/core/inputs/fed-rate-change.js';
import { lockedTotal } from '../../core/accounts/locked-in.js';
import { drawOrderText, drawPlanPhases, rrspDrawnFirst } from '../../core/withdrawals/draw-plan.js';
import { rrspTotal, tfsaTotal } from '../../core/accounts/partner-accounts.js';
import { afterTaxEstate } from '../../core/analysis/estate.js';
import { storeContext } from '../../core/projection/store-context.js';
import { otherAssetReportRows } from '../../../shared/core/inputs/asset-rows.js';
import { escapeHtml, money } from '../../../shared/core/format/numbers.js';
import { currentMarketScenarioText } from '../../../shared/ui/results/market-scenario-banner.js';
import { leftOutNote, leftOutText } from '../../../shared/ui/results/plan-basis-lines.js';
import { exampleVisit } from '../../../shared/ui/plans/example-snapshot.js';
import { movePreview } from '../../../shared/ui/plans/move-preview-snapshot.js';
import { simulate } from '../../../shared/core/projection/simulate.js';
import { investmentsEnd } from '../../../shared/core/format/answer-text.js';
import { retirementDay } from '../../../shared/core/projection/retirement-row.js';
import { pricingContextFor } from '../../../shared/core/projection/run-source.js';
import { balanceValue, displayValue } from '../../../shared/core/format/charts.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { tableYearNote } from '../../../shared/core/format/year-text.js';
import { tableYearFor } from '../../core/tax/year-tables.js';
import { mode, state } from '../../../shared/core/store.js';
import { getBondCapPct, getBondDrawdownPct, getBondGlideYears, getBondYears } from '../../../shared/core/projection/year-factors.js';
import { fundedPercent, nestEggs } from '../../../shared/core/analysis/nest-egg.js';
import { nestEggBasis, nestEggShown } from '../../../shared/ui/results/nest-egg-tiles.js';
import { cashFlowTableHtml, lifetimeTaxes } from '../../../shared/ui/plans/cash-flow-table.js';

  // Today's balances, as entered, one key-value row each: each account that holds money.
  function currentBalances() {
    const items = [
      ['Non-registered', state.taxable],
      ...(state.singlePerson
        ? [['RRSP', state.rrspA], ['Locked-in (LIRA, LIF)', state.lockedA], ['TFSA', state.tfsaA]]
        : [['RRSP, Partner A', state.rrspA], ['RRSP, Partner B', state.rrspB], ['Locked-in (LIRA, LIF), Partner A', state.lockedA], ['Locked-in (LIRA, LIF), Partner B', state.lockedB], ['TFSA, Partner A', state.tfsaA], ['TFSA, Partner B', state.tfsaB]]),
      ['FHSA', state.fhsa],
      ['Cash / HYSA', state.cash],
    ];
    const held = items.filter(([, v]) => v > 0).map(([k, v]) => [`Balance today: ${k}`, money(v)]);
    for (const p of state.singlePerson ? ['A'] : ['A', 'B'])
      if (state['locked' + p] > 0) held.push([`LIF start${state.singlePerson ? '' : `, Partner ${p}`}`, `Age ${state['lockedStartAge' + p]}, ${state['lockedUnlockPct' + p]}% unlocked once`]);
    return held.length ? held : [['Balances today', 'None entered']];
  }
  // Which CPP and OAS amounts are the amounts at 65, moved to the start age (none while every amount is paid as entered).
  function benefitBasisRows() {
    const rows = [];
    for (const [key, name] of [['cppBenefitBasis', 'CPP'], ['oasBenefitBasis', 'OAS']]) {
      const who = ['A', 'B'].filter((p) => state[key + p] === 'at65' && !(p === 'B' && state.singlePerson));
      if (who.length) rows.push([`${name} amount${state.singlePerson || who.length === 2 ? '' : ` (Partner ${who[0]})`}`, 'At 65, adjusted for the start age']);
    }
    return rows;
  }
  // A widowed person's late spouse, or a couple's pensions that go on after the modeled death.
  function survivorRows() {
    if (!state.singlePerson) return continuedPensionRows(state);
    return isWidowed(state) ? [["Late spouse's CPP at 65", `${money(state.cppLateSpouseMonthly)} a month`]] : [];
  }
  export function buildPrintReport() {
    const sim = simulate(),
      retirement = retirementDay(sim.rows, sim.retirementYear),
      investments = investmentsEnd(sim, state),
      end = sim.rows.at(-1),
      currentInvestable = state.taxable + rrspTotal(state) + lockedTotal(state) + tfsaTotal(state) + state.cash + state.fhsa,
      eggs = nestEggs(storeContext(), sim),
      tenureLabels = { own: 'Own', rent: 'Rent', rentThenBuy: 'Rent, then buy' },
      provinceSelect = document.getElementById('province'),
      provinceLabel = provinceSelect?.selectedOptions[0]?.textContent || state.province,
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
        retireShort(state, (a) => `Age ${a}`, (a, b) => `Partner A: ${a} · Partner B: ${b}`),
      ],
      [
        retirement.firstYearEnd ? 'Investable assets at the end of the first retired year' : 'Investable assets at retirement',
        money(balanceValue(retirement.investable, retirement)),
      ],
      [retirement.firstYearEnd ? 'Net worth at the end of the first retired year' : 'Net worth at retirement', money(balanceValue(retirement.total, retirement))],
      [
        investments.label,
        `${investments.text} (${investments.note.charAt(0).toLowerCase() + investments.note.slice(1)})`,
      ],
      ['End assets', money(balanceValue(end.total, end))],
      ['Lifetime taxes (est.)', money(lifetimeTaxes(sim.rows))],
      ['After-tax estate (est.)', money(balanceValue(afterTaxEstate(pricingContextFor(storeContext()), sim), end))],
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
      ...(homeMovesText(state) !== '' ? [['Home moves', homeMovesText(state)]] : []),
      ...otherAssetReportRows(),
      ['Province', provinceLabel],
      ...(benefitCutText(state) ? [['CPP and OAS cut', benefitCutText(state)]] : []),
      ...(fedRateChangeText(state) ? [['Federal rate change', fedRateChangeText(state)]] : []),
      ['Stock return assumption', `${state.returnRate}%`],
      ['Bond return assumption', `${state.bondReturn}%`],
      ['HYSA / cash rate assumption', `${state.hysaRate}%`],
      ['Inflation assumption', `${state.inflation}%`],
      ['Bond reserve', `${getBondYears(state)} years of expenses`],
      ...(rrspDrawnFirst(state) || state.drawLine !== 'none' ? [['Withdrawal order', drawOrderText(state)]] : []),
      ...(state.drawPlan ? [['Applied plan', drawPlanPhases(state.drawPlan.years, state).map((p) => `${p.from === p.to ? p.from : `${p.from}-${p.to}`}: ${p.text}`).join('. ')]] : []),
      ...(getBondYears(state) > 0 && state.bondSizing === 'net' ? [['Bonds sized on', 'Expenses less CPP, OAS and pensions']] : []),
      ...(getBondYears(state) > 0 && getBondCapPct(state) > 0 ? [['Bond cap', `${getBondCapPct(state)}% of savings`]] : []),
      ...(getBondYears(state) > 0 && getBondGlideYears(state) > 0 ? [['Bonds moved to stocks over', `${getBondGlideYears(state)} years`]] : []),
      ...(getBondDrawdownPct(state) > 0 ? [['Down market', `Stocks more than ${getBondDrawdownPct(state)}% below their peak (after inflation)`]] : []),
      ...(!state.singlePerson ? ['A', 'B'].filter((p) => state['spousalPct' + p] > 0).map((p) => [`Partner ${p}'s spousal RRSP share`, `${state['spousalPct' + p]}% of the contributions`]) : []),
      ...(!state.singlePerson ? ['A', 'B'].filter((p) => state['spousalPast' + p] > 0).map((p) => [`Partner ${p} spousal RRSP, last 2 years`, money(state['spousalPast' + p])]) : []),
      ...(state.children.some((c) => c.respBalance > 0 || c.respYearly > 0) ? [['RESPs', state.children.map((c, i) => [c, i]).filter(([c]) => c.respBalance > 0 || c.respYearly > 0).map(([c, i]) => `child ${i + 1}: ${money(c.respBalance || 0)} today, ${money(c.respYearly || 0)} a year`).join('; ')]] : []),
      ['Withdrawal timing', state.withdrawalTiming === 'mid' ? 'Through the year' : state.withdrawalTiming === 'end' ? 'End of year' : 'Start of year'],
      ...benefitBasisRows(),
      ...survivorRows(),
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
          `<tr><td>${r.age}${state.singlePerson ? '' : ` / ${r.ageB}`}</td><td>${money(displayValue(r.grossIncome, r.year, r.cumFactor))}</td><td>${money(displayValue(r.expenses, r.year, r.cumFactor))}</td><td>${money(displayValue(r.tax, r.year, r.cumFactor))}</td><td>${money(displayValue(r.benefits || 0, r.year, r.cumFactor))}</td><td>${money(balanceValue(r.taxable, r))}</td><td>${money(balanceValue(r.bonds, r))}</td><td>${money(balanceValue(r.traditional, r))}</td><td>${money(balanceValue(r.roth, r))}</td><td>${money(balanceValue(r.cash, r))}</td><td>${money(balanceValue(r.homeEquity, r))}</td>${withAssets ? `<td>${money(balanceValue(r.otherAssets ?? 0, r))}</td>` : ''}<td>${money(balanceValue(r.total, r))}</td></tr>`,
      )
      .join('');
    const msText = currentMarketScenarioText();
    document.getElementById('printReport').innerHTML = `
      <h1>Outlast: plan report</h1>
      <p class="pr-meta">Generated ${genDate} · Values shown in ${mode === 'real' ? `inflation-adjusted ${CURRENT_YEAR} dollars` : "future nominal dollars"} ·${tableYearNote(tableYearFor(CURRENT_YEAR)) && tableYearNote(tableYearFor(CURRENT_YEAR)) + ' ·'} Planning estimate only — not tax, investment, or legal advice.</p>
      ${msText === null ? '' : `<p class="pr-meta">Market scenario on: ${escapeHtml(msText)}. Every number below assumes it, in today's dollars on the scenario's own inflation.</p>`}
      ${leftOutText() === '' ? '' : `<p class="pr-meta">Left out: ${escapeHtml(leftOutText())}. Leaving out income makes these results look worse than they are.${leftOutNote()}</p>`}
      ${exampleVisit === null ? '' : '<p class="pr-meta"><b>Example household, not your plan</b></p>'}
      ${movePreview === null ? '' : `<p class="pr-meta">Previewing a change: ${escapeHtml(movePreview.label)}. Not saved.</p>`}
      <h2>Key results</h2>
      ${resultsTable}
      <h2>Key assumptions</h2>
      ${assumptionsTable}
      <h2>Projected total assets</h2>
      ${chartImg}
      <h2>Year-by-year projection</h2>
      <table class="pr-proj"><thead><tr><th>Age${state.singlePerson ? '' : ' (A / B)'}</th><th>Income</th><th>Expenses</th><th>Taxes</th><th>Benefits</th><th>Non-registered</th><th>Bonds</th><th>RRSP</th><th>TFSA</th><th>Cash</th><th>Home equity</th>${withAssets ? '<th>Other assets</th>' : ''}<th>Net assets</th></tr></thead><tbody>${projRows}</tbody></table>
      <h2>Year-by-year cash flow</h2>
      ${cashFlowTableHtml(sim.rows)}
      <p class="pr-disclaimer">"Income" is income before deductions: wages after retirement contributions, CPP, OAS, pension, RRSP/RRIF withdrawals, any RRSP meltdown, and realized non-registered gains; no deduction is taken. "Expenses" is household spending plus healthcare, long-term care, housing, and any other loan payments; "Taxes" is estimated federal/provincial income tax plus CPP contributions. This tool was written by an AI (Claude) at one person's direction and may contain mistakes; verify all figures independently before making financial decisions. Federal/provincial tax parameters, RRSP/TFSA/FHSA limits, CPP/OAS amounts, and RRIF minimum withdrawal factors are ${tableYearFor(CURRENT_YEAR)} planning estimates and held constant in real terms. "Benefits" are the income-tested payments (GIS, Allowance, child benefits, groceries benefit and provincial benefits) estimated on the same year's income. "Cash flow" shows where each year's money came from and where it went (money in equals money out, apart from rounding); the RRSP meltdown moves money between accounts, so it is on neither side. Lifetime taxes is the sum of the projection's taxes, before the income-tested benefits and without the OAS recovery tax.</p>
    `;
  }
