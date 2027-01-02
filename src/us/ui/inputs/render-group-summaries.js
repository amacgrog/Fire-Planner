// The one-line summaries on the collapsed sidebar groups (US fields)

import { homeMovesText } from '../../../shared/core/inputs/home-move-fields.js';
import { stateMovesText } from '../../core/inputs/state-moves.js';
import { savingShort } from '../../../shared/core/format/saving-text.js';
import { retireShort } from '../../../shared/core/format/retire-text.js';
import { compact, pct } from '../../../shared/core/format/numbers.js';
import { mortgagePayment, revolvingSchedule } from '../../../shared/core/income/spending-and-loans.js';
import { state } from '../../../shared/core/store.js';
import { seppElections } from '../../core/income/distributions.js';
import { fedRateChangeText } from '../../../shared/core/inputs/fed-rate-change.js';
import { hsaToday } from '../../core/inputs/hsa-inputs.js';
import { heirsText } from '../../core/inputs/heirs.js';
import { ssCoupleSurvivorStart } from '../../core/income/social-security.js';
import { storeContext } from '../../core/projection/store-context.js';
import { openingAccounts, retirementTotal, sumSlots } from '../../core/accounts/account-ledger.js';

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

    // Retirement contributions: 401(k) contribution % + account type, plus
    // mega backdoor clause when enabled.
    const typeName = (v) => (v === 'roth' ? 'Roth' : 'Traditional');
    const k401Types = state.singlePerson || state.k401TypeA === state.k401TypeB ? typeName(state.k401TypeA) : `${typeName(state.k401TypeA)}/${typeName(state.k401TypeB)} (A/B)`;
    let contribText = `${savingShort(state, 'k401PctA', '401(k)')} · ${k401Types}`;
    if (state.megaBackdoor) contribText += ', mega backdoor on';
    setGroupState('retireContribGroupState', contribText);

    // Healthcare before Medicare: the pre-65 premium, the ACA switch, then
    // the combined payroll premium (converted to a monthly figure regardless
    // of actual pay frequency, for a consistent unit).
    const premiumPerPeriod =
      (Number(state.healthPremiumA) || 0) +
      (state.singlePerson ? 0 : Number(state.healthPremiumB) || 0);
    const annualPremium = premiumPerPeriod * (freqPerYear[state.payFrequency] || 26);
    const healthParts = [];
    if (state.healthcareMode === 'state') healthParts.push('Premium by state and age');
    else if (state.healthcare > 0) healthParts.push(`${compact(state.healthcare)}/yr before 65`);
    if (state.acaEnabled) healthParts.push('ACA on');
    if (annualPremium > 0) healthParts.push(`${compact(annualPremium / 12)}/mo payroll premiums`);
    setGroupState('preRetireHealthGroupState', healthParts.length ? healthParts.join(' · ') : 'None');

    // Medical costs and HSA: the yearly figure, its changes and today's HSA balance; nothing while none is used.
    const careParts = [],
      careChanges = state.medicalChanges.length;
    if (state.medicalCare > 0) careParts.push(`${compact(state.medicalCare)}/yr`);
    if (careChanges) careParts.push(`${careChanges} change${careChanges === 1 ? '' : 's'}`);
    if (state.hsaEnabled) careParts.push(`HSA ${compact(hsaToday(state))}`);
    setGroupState('medicalGroupState', careParts.length ? `✓ ${careParts.join(' · ')}` : '', careParts.length > 0);

    // Household spending: core annual spending + any active spending tiers.
    const activeTierCount = (state.spendingTiers || []).length;
    let spendingText = `${compact(state.spending)}/yr`;
    if (activeTierCount > 0)
      spendingText += ` · ${activeTierCount} spending change${activeTierCount === 1 ? '' : 's'}`;
    setGroupState('spendingGroupState', spendingText);

    // Assets: taxable + traditional + Roth as "invested", cash separately.
    const invested = (state.taxable || 0) + retirementTotal(state);
    setGroupState('assetsGroupState', `${compact(invested)} invested · ${compact(state.cash || 0)} cash`);
    {
      const o = openingAccounts(state);
      setGroupState(
        'retirementAccountsGroupState',
        `${compact(sumSlots(o.trad))} traditional · ${compact(sumSlots(o.roth))} Roth`,
      );
    }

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

    // Benefits: SS start age(s) + LTC clause (the ACA
    // switch is summarized under Healthcare before Medicare).
    let riText =
      state.singlePerson || state.ssStartAgeA === state.ssStartAgeB
        ? `SS at ${state.ssStartAgeA}`
        : `SS at ${state.ssStartAgeA}/${state.ssStartAgeB}`;
    if (state.ssBenefitBasisA === 'pia' || (!state.singlePerson && state.ssBenefitBasisB === 'pia')) riText += ' (FRA amounts)';
    if (state.singlePerson && state.ssWidowed && state.ssSurvivorMonthlyFra > 0)
      riText += state.ssSurvivorStartAge === null ? ' · survivor at FRA' : ` · survivor at ${state.ssSurvivorStartAge}`;
    if (state.ssBenefitCutPct > 0) riText += ` · SS cut ${state.ssBenefitCutPct}% from ${state.ssBenefitCutStartYear}`;
    if (state.ltcEnabled) riText += ' · LTC on';
    setGroupState('retireIncomeHealthGroupState', riText);

    // State and federal income tax: the moves to another state and the federal rate what-if (feedback C2), only while in use.
    const rateText = fedRateChangeText(state),
      taxParts = [stateMovesText(state), rateText ? `Federal rates ${rateText}` : ''].filter((x) => x !== '');
    setGroupState('incomeTaxGroupState', taxParts.join(' · '), taxParts.length > 0);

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

    // Other assets (PR 8): the rows' prices, today's dollars for both kinds.
    if (state.otherAssets.length) {
      const n = state.otherAssets.length,
        total = state.otherAssets.reduce((sum, a) => sum + (Number(a.price) || 0), 0);
      setGroupState('otherAssetsGroupState', `✓ ${n} asset${n === 1 ? '' : 's'} · ${compact(total)} today`, true);
    } else {
      setGroupState('otherAssetsGroupState', '', false);
    }

    // Additional income.
    if (state.incomeSources.length || state.oneTimeIncome.length) {
      const sourcesTotal = state.incomeSources.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
      let text;
      const hasInh = state.oneTimeIncome.some((o) => o.kind === 'inheritedTrad' || o.kind === 'inheritedRoth');
      if (sourcesTotal > 0 && hasInh) text = `✓ ${compact(sourcesTotal)}/yr + inherited account`;
      else if (sourcesTotal > 0 && state.oneTimeIncome.length > 0) text = `✓ ${compact(sourcesTotal)}/yr + lump sum`;
      else if (sourcesTotal > 0) text = `✓ ${compact(sourcesTotal)}/yr`;
      else if (hasInh) text = '✓ inherited account planned';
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

    // Children.
    if (state.children.length) {
      setGroupState(
        'childrenGroupState',
        `✓ ${state.children.length} child${state.children.length === 1 ? '' : 'ren'}`,
        true,
      );
    } else {
      setGroupState('childrenGroupState', '', false);
    }

    // Survivor planning.
    if (state.survivorEnabled) {
      const coupleStart = ssCoupleSurvivorStart(storeContext({ withPlan: false }));
      setGroupState(
        'survivorGroupState',
        `✓ Partner ${state.survivorPartner}, age ${state.survivorDeathAge}${coupleStart !== null && coupleStart.reason === null ? ` · survivor benefit at ${state.ssSurvivorCoupleStartAge}` : ''}`,
        true,
      );
    } else {
      setGroupState('survivorGroupState', '', false);
    }

    // Withdrawal & tax strategy: no single master flag — off means every
    // one of these is false.
    if (
      state.heirsEnabled ||
      state.guardrailsEnabled ||
      state.rothConvEnabled ||
      (state.ruleOf55A || state.ruleOf55B) ||
      seppElections(storeContext({ withPlan: false })).length
    ) {
      const parts = [];
      if (state.heirsEnabled) parts.push(heirsText(state));
      if (state.guardrailsEnabled) parts.push('Guyton-Klinger');
      if (state.rothConvEnabled) parts.push('Roth ladder on');
      if (state.ruleOf55A || state.ruleOf55B) parts.push('Rule of 55');
      const sepp = seppElections(storeContext({ withPlan: false }));
      if (sepp.length) parts.push(`72(t) SEPP (${sepp.length} account${sepp.length > 1 ? 's' : ''})`);
      setGroupState('withdrawalStrategyGroupState', `✓ ${parts.join(' · ')}`, true);
    } else {
      setGroupState('withdrawalStrategyGroupState', '', false);
    }
  }
