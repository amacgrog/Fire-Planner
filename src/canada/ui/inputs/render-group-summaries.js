// The one-line summaries on the collapsed sidebar groups

import { homeMovesText } from '../../../shared/core/inputs/home-move-fields.js';
import { savingShort } from '../../../shared/core/format/saving-text.js';
import { retireShort } from '../../../shared/core/format/retire-text.js';
import { benefitCutText } from '../../core/inputs/benefit-cut.js';
import { fedRateChangeText } from '../../../shared/core/inputs/fed-rate-change.js';
import { lockedTotal } from '../../core/accounts/locked-in.js';
import { rrspDrawnFirst } from '../../core/withdrawals/draw-plan.js';
import { rrspTotal, tfsaTotal } from '../../core/accounts/partner-accounts.js';
import { compact, pct } from '../../../shared/core/format/numbers.js';
import { mortgagePayment, revolvingSchedule } from '../../../shared/core/income/spending-and-loans.js';
import { state } from '../../../shared/core/store.js';

  // Cheap, string-only sidebar group summaries — no simulate() calls, just
  // formatting already-live `state`. Called from the top of render(),
  // alongside markDefaultFields(). "Always-on" groups always get plain
  // text (never blank); "hide-when-off" groups get a '✓ ...' string (and
  // the .is-on accent class) when their feature flag is on, or an empty
  // string when it's off.
  export function renderGroupSummaries() {
    const setGroupState = (id, text, isOn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = text || '';
      el.classList.toggle('is-on', !!isOn);
    };
    const freqPerYear = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };

    // Timeline: retirement ages + life expectancy.
    const retireText = retireShort(state, (a) => `Retire ${a}`, (a, b) => (a === b ? `Retire ${a}` : `Retire ${a}/${b}`));
    const planToText = state.singlePerson || state.lifeExpectancyA === state.lifeExpectancyB
      ? `plan to ${state.lifeExpectancyA}`
      : `plan to ${state.lifeExpectancyA}/${state.lifeExpectancyB}`;
    setGroupState('timelineGroupState', `${retireText} · ${planToText}`);

    // Income: partner income(s) + income growth rate.
    const incomeText = state.singlePerson
      ? `${compact(state.incomeA)}/yr`
      : state.incomeA === state.incomeB
        ? `${compact(state.incomeA)} each`
        : `${compact(state.incomeA)} + ${compact(state.incomeB)}`;
    const changeCount = (state.incomeChanges || []).length;
    setGroupState('incomeGroupState', `${incomeText} · ${state.incomeGrowth}%/yr growth${changeCount ? ` · ${changeCount} change${changeCount === 1 ? '' : 's'}` : ''}`);

    // Retirement contributions: RRSP + TFSA contribution %. No account-type
    // choice and no mega backdoor equivalent in Canada.
    setGroupState(
      'retireContribGroupState',
      `${savingShort(state, 'rrspPctA', 'RRSP')} · ${state.tfsaPctA}% TFSA`,
    );

    // Pre-retirement healthcare: combined premium (converted to a monthly
    // figure regardless of actual pay frequency, for a consistent unit).
    const premiumPerPeriod =
      (Number(state.healthPremiumA) || 0) +
      (state.singlePerson ? 0 : Number(state.healthPremiumB) || 0);
    const annualPremium = premiumPerPeriod * (freqPerYear[state.payFrequency] || 26);
    setGroupState(
      'preRetireHealthGroupState',
      annualPremium > 0 ? `${compact(annualPremium / 12)}/mo premiums` : 'None',
    );

    // Household spending: core annual spending + any active spending tiers.
    const activeTierCount = (state.spendingTiers || []).length;
    let spendingText = `${compact(state.spending)}/yr`;
    if (activeTierCount > 0)
      spendingText += ` · ${activeTierCount} spending change${activeTierCount === 1 ? '' : 's'}`;
    setGroupState('spendingGroupState', spendingText);

    // Assets: taxable + RRSP + TFSA as "invested", cash separately.
    const invested = (state.taxable || 0) + rrspTotal(state) + tfsaTotal(state);
    setGroupState('assetsGroupState', `${compact(invested)} invested · ${compact(state.cash || 0)} cash`);

    // Locked-in accounts: the balance, or none.
    setGroupState('lockedGroupState', lockedTotal(state) > 0 ? `${compact(lockedTotal(state))} locked in` : 'None');

    // Market assumptions: return, bond return, inflation.
    setGroupState(
      'marketGroupState',
      `${state.returnRate}% / ${state.bondReturn}% bonds · ${state.inflation}% inflation`,
    );

    // Housing: depends on tenure.
    let housingText;
    if (state.tenure === 'rent') {
      housingText = `Rent · ${compact(state.rent)}/mo`;
    } else if (state.tenure === 'rentThenBuy') {
      housingText = `Rent → buy at ${state.buyAge}`;
    } else {
      housingText = `Own · ${compact(state.homeValue)} · ${compact(state.mortgage)} mortgage`;
    }
    if (homeMovesText(state) !== '') housingText += ` · ${homeMovesText(state)}`;
    setGroupState('housingGroupState', housingText);

    // Benefits: CPP/OAS start ages + LTC clause.
    let riText = `CPP ${state.cppStartAgeA} · OAS ${state.oasStartAgeA}`;
    if (state.singlePerson && state.cppWidowed) riText += ' · widowed';
    if (state.ltcEnabled) riText += ' · LTC on';
    const cut = benefitCutText(state),
      rates = fedRateChangeText(state);
    if (cut) riText += ` · Pensions cut ${cut}`;
    setGroupState('retireIncomeHealthGroupState', riText);
    setGroupState('provinceGroupState', rates ? `Federal rates ${rates}` : '');

    // --- Hide-when-off groups: empty string when off, '✓ ...' when on. ---

    // Other loans.
    if (state.loans.length) {
      const annualPayment = state.loans.reduce((sum, l) => {
        // A card or credit line (feedback B3): its first year's payments.
        if (l.type === 'revolving') return sum + revolvingSchedule(l, 12).payments[0];
        const originalPrincipal = Number(l.principal) > 0 ? Number(l.principal) : Number(l.balance) || 0;
        return sum + mortgagePayment(originalPrincipal, pct(Number(l.rate) || 0), Number(l.term) || 0) * 12;
      }, 0);
      setGroupState(
        'otherLoansGroupState',
        `✓ ${state.loans.length} loan${state.loans.length === 1 ? '' : 's'} · ${compact(annualPayment)}/yr`,
        true,
      );
    } else {
      setGroupState('otherLoansGroupState', '', false);
    }

    // Other assets.
    if (state.otherAssets.length) {
      const n = state.otherAssets.length,
        total = state.otherAssets.reduce((sum, a) => sum + (Number(a.price) || 0), 0);
      setGroupState('otherAssetsGroupState', `✓ ${n} asset${n === 1 ? '' : 's'} · ${compact(total)} today`, true);
    } else {
      setGroupState('otherAssetsGroupState', '', false);
    }

    // Children.
    if (state.children.length) {
      setGroupState(
        'childrenGroupState',
        `✓ ${state.children.length} child${state.children.length === 1 ? '' : 'ren'}${state.children.some((c) => c.respBalance > 0 || c.respYearly > 0) ? ' · RESP' : ''}`,
        true,
      );
    } else {
      setGroupState('childrenGroupState', '', false);
    }

    // Additional income.
    if (state.incomeSources.length || state.oneTimeIncome.length) {
      const sourcesTotal = state.incomeSources.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
      let text;
      if (sourcesTotal > 0 && state.oneTimeIncome.length > 0) text = `✓ ${compact(sourcesTotal)}/yr + lump sum`;
      else if (sourcesTotal > 0) text = `✓ ${compact(sourcesTotal)}/yr`;
      else if (state.oneTimeIncome.length > 0) text = '✓ lump sum planned';
      else text = '✓ stream added';
      setGroupState('otherIncomeGroupState', text, true);
    } else {
      setGroupState('otherIncomeGroupState', '', false);
    }

    // Additional expenses.
    if (state.extraExpenses.length) {
      const total = state.extraExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      setGroupState(
        'extraExpensesGroupState',
        `✓ ${state.extraExpenses.length} added · ${compact(total)}/yr`,
        true,
      );
    } else {
      setGroupState('extraExpensesGroupState', '', false);
    }

    // One-time expenses.
    if (state.lumpExpenses.length) {
      const repeating = state.lumpExpenses.filter((e) => Number(e.repeatEvery) > 0).length;
      setGroupState(
        'lumpExpensesGroupState',
        `✓ ${state.lumpExpenses.length} planned${repeating ? ` · ${repeating} repeating` : ''}`,
        true,
      );
    } else {
      setGroupState('lumpExpensesGroupState', '', false);
    }

    // Survivor planning.
    if (state.survivorEnabled) {
      setGroupState(
        'survivorGroupState',
        `✓ Partner ${state.survivorPartner}, age ${state.survivorDeathAge}`,
        true,
      );
    } else {
      setGroupState('survivorGroupState', '', false);
    }

    // Withdrawal & tax strategy: no single master flag — off means every
    // one of these is false.
    if (state.guardrailsEnabled || state.meltdownEnabled || state.pensionSplitEnabled || state.drawPlan || rrspDrawnFirst(state) || state.drawLine !== 'none') {
      const parts = [];
      if (state.drawPlan) parts.push('Applied plan');
      else if (rrspDrawnFirst(state) || state.drawLine !== 'none') parts.push(rrspDrawnFirst(state) ? 'RRSP first' : 'RRSP draws limited');
      if (state.guardrailsEnabled) parts.push('Guyton-Klinger');
      if (state.meltdownEnabled) parts.push('RRSP meltdown on');
      if (state.pensionSplitEnabled) parts.push('Pension splitting on');
      setGroupState('withdrawalStrategyGroupState', `✓ ${parts.join(' · ')}`, true);
    } else {
      setGroupState('withdrawalStrategyGroupState', '', false);
    }
  }
