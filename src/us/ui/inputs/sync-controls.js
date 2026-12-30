// Pushes state into the sidebar controls (the non-contribution fields)

import { isDomWired } from '../../../shared/core/inputs/dyn-fields.js';
import { state } from '../../../shared/core/store.js';
import { syncFieldOut, syncFieldDom } from '../../../shared/ui/inputs/field-dom-sync.js';
import { dynApplyVisibility, renderDynList, renderLoanFields } from '../../../shared/ui/inputs/dynamic-lists.js';
import { parseMoney } from '../../../shared/core/format/money-text.js';
import { refreshMoneyPreviews } from '../../../shared/ui/inputs/money-format.js';
import { syncWizardMirrors } from '../../../shared/ui/wizard.js';
import { syncSetup } from '../../../shared/ui/inputs/setup-marks.js';
import { syncPlanStartInputs } from '../../../shared/ui/inputs/plan-start-inputs.js';
import { revealHidden } from '../../core/inputs/list-rules.js';
import { SS_TRUSTEES_CUT_PCT, SS_TRUSTEES_CUT_START_YEAR, SS_TRUSTEES_REPORT_YEAR } from '../../core/inputs/ss-benefit-cut.js';
import { FED_RATE_PRESET_PCT, FED_RATE_PRESET_YEAR } from '../../../shared/core/inputs/fed-rate-change.js';
import { heirsOptimizerNote, heirsValueNote } from '../../core/inputs/heirs.js';
import { ssStartAgeMax } from '../../core/inputs/ss-start-age.js';
import { FIELDS } from './fields.js';
import { syncSsSurvivorStart } from './ss-survivor-inputs.js';
import { syncRentBox } from '../../../shared/ui/inputs/rent-box.js';

  export function syncControls() {
    FIELDS.forEach((field) => {
      if (field.type !== 'number') return;
      const id = field.key,
        el = document.getElementById(id);
      // Skip writing .value to whatever field is currently focused, if the
      // numeric value hasn't actually changed. syncControls() runs on every
      // edit to a field with clamping side effects (retireAgeA, extraPrincipal,
      // etc. — see the input listener below), which on mobile can include a
      // slider drag while a *different* text field is still focused (e.g. the
      // on-screen keyboard was dismissed via the Android back button, which
      // hides the keyboard without blurring the field). Programmatically
      // setting .value on a focused input — even to the same string — can
      // make some mobile browsers re-show the keyboard for it, so a slider
      // drag elsewhere was reopening the number pad on a field the user had
      // already backed out of. Comparing against the current numeric value
      // (stripping the money field's "$"/commas) keeps this a no-op guard
      // only — a field whose value genuinely needs updating still gets it.
      const currentNumeric = el.classList.contains('money') ? parseMoney(el.value) : Number(el.value) || 0;
      if (!(el === document.activeElement && currentNumeric === state[id])) el.value = state[id];
      if (field.out && field.outSync === 'controls') syncFieldOut(field);
    });
    FIELDS.filter((field) => isDomWired(field) && field.sync === 'controls').forEach(syncFieldDom);
    renderLoanFields();
    renderDynList('otherAssets');
    renderDynList('incomeChanges');
    renderDynList('medicalChanges');
    renderDynList('stateMoves');
    renderDynList('homeMoves');
    syncSsSurvivorStart();
    // Partner B's elements hide in single-person mode, and otherwise only when their own registry reveal
    // hides them (the 72(t) first-payment fields while their box is unchecked).
    document
      .querySelectorAll('[data-partner-b]')
      .forEach((el) => (el.hidden = !!state.singlePerson || revealHidden(el.id)));
    // E1c: the main job's match, premium and employer HSA fields hide for a self-employed partner.
    for (const id of ['matchAField', 'healthPremiumAField', 'hsaEmployerAField']) document.getElementById(id).hidden = revealHidden(id);
    // Rule of 55 needs retirement at 55 or later and does nothing from 60 (no penalty left to avoid).
    for (const p of ['A', 'B']) {
      const r = state['retireAge' + p],
        box = document.getElementById('ruleOf55' + p),
        note = document.getElementById('ruleOf55' + p + 'Note');
      box.disabled = r < 55 || r >= 60;
      note.textContent =
        r < 55 ? `Needs retirement at 55 or later (now ${r})` : r >= 60 ? 'No penalty to avoid: retires at 60 or later' : `No 10% penalty on Partner ${p}'s 401(k) withdrawals from 55 to 59½`;
    }
    // Feedback B1: the start-age boxes' limit follows the "if the law changes" switch (the spinner stops there).
    for (const id of ['ssStartAgeA', 'ssStartAgeB']) document.getElementById(id).max = String(ssStartAgeMax(state));
    // Feedback B2: with any benefit cut on, the Trustees button removes it (ss-benefit-cut-button.js).
    const cutOn = state.ssBenefitCutPct > 0;
    document.getElementById('ssTrusteesCutBtn').textContent = cutOn ? 'Remove the benefit cut' : "Use the Trustees' projection";
    document.getElementById('ssTrusteesCutNote').textContent = cutOn
      ? 'Sets the cut back to 0: benefits paid as scheduled'
      : `Sets a ${SS_TRUSTEES_CUT_PCT}% cut from ${SS_TRUSTEES_CUT_START_YEAR}, the ${SS_TRUSTEES_REPORT_YEAR} Trustees Report's projection`;
    // Feedback C2: the rate preset's button removes any change (a negative one too).
    const rateOn = state.fedRateChangePct !== 0;
    document.getElementById('fedRateChangeBtn').textContent = rateOn ? 'Remove the rate change' : `Rates rise ${FED_RATE_PRESET_PCT}% from ${FED_RATE_PRESET_YEAR}`;
    document.getElementById('fedRateChangeNote').textContent = rateOn
      ? "Sets the change back to 0: today's federal rates"
      : `Every federal rate ${FED_RATE_PRESET_PCT}% higher from ${FED_RATE_PRESET_YEAR}: a stress test, not a forecast`;
    // Plan for heirs: the line on the three cards that show an after-tax end value.
    for (const [id, note] of [['rothOptimizerHeirsNote', heirsValueNote], ['claimingHeirsNote', heirsValueNote], ['planOptimizerHeirsNote', heirsOptimizerNote]]) {
      const el = document.getElementById(id),
        heirsNote = note(state);
      el.textContent = heirsNote;
      el.hidden = heirsNote === '';
    }
    document.getElementById('filingStatusFields').hidden = !!state.singlePerson;
    document.getElementById('ageAHead').textContent = state.singlePerson ? 'Age' : 'A age';
    document.getElementById('ageAHead').title = state.singlePerson ? '' : "Partner A's age";
    document.getElementById('ageBHead').hidden = !!state.singlePerson;
    document.getElementById('ltcLabelSuffix').textContent = state.singlePerson ? '' : ' (couple)';
    dynApplyVisibility('incomeSources');
    [
      ['wtMidBtn', 'mid'],
      ['wtStartBtn', 'start'],
      ['wtEndBtn', 'end'],
    ].forEach(([id, value]) => {
      const active = state.withdrawalTiming === value;
      document.getElementById(id).classList.toggle('active', active);
      document.getElementById(id).setAttribute('aria-checked', active);
    });
    [
      ['bondBuildBtn', 'build'],
      ['bondHeldBtn', 'held'],
    ].forEach(([id, value]) => {
      const active = state.bondStart === value;
      document.getElementById(id).classList.toggle('active', active);
      document.getElementById(id).setAttribute('aria-checked', active);
    });
    [
      ['bondSizeGrossBtn', 'gross'],
      ['bondSizeNetBtn', 'net'],
    ].forEach(([id, value]) => {
      const active = state.bondSizing === value;
      document.getElementById(id).classList.toggle('active', active);
      document.getElementById(id).setAttribute('aria-checked', active);
    });
    [
      ['bondBuyRetireBtn', 'retire'],
      ['bondBuyNowBtn', 'now'],
    ].forEach(([id, value]) => {
      const active = state.bondBuyStart === value;
      document.getElementById(id).classList.toggle('active', active);
      document.getElementById(id).setAttribute('aria-checked', active);
    });
    [
      ['ownBtn', 'own'],
      ['rentBtn', 'rent'],
      ['buyLaterBtn', 'rentThenBuy'],
    ].forEach(([id, value]) => {
      const active = state.tenure === value;
      document.getElementById(id).classList.toggle('active', active);
      document.getElementById(id).setAttribute('aria-checked', active);
    });
    document.getElementById('homeValueFields').hidden = state.tenure === 'rent';
    document.getElementById('ownerFields').hidden = state.tenure !== 'own';
    syncRentBox();
    document.getElementById('homeMoveGroup').hidden = state.tenure === 'rent';
    document.getElementById('buyLaterFields').hidden = state.tenure !== 'rentThenBuy';
    document.getElementById('homeValueLabel').textContent =
      state.tenure === 'rentThenBuy' ? 'Home value if bought today' : 'Home value';
    document.getElementById('maintenanceHint').textContent =
      state.tenure === 'rentThenBuy' ? 'Applies once you buy' : 'Applies once you own';
    document.getElementById('propertyTaxHint').textContent =
      state.tenure === 'rentThenBuy'
        ? 'Applies once you buy; keeps applying after the mortgage is paid off'
        : 'Applies once you own; keeps applying after the mortgage is paid off';
    document.getElementById('homeInsuranceHint').textContent =
      state.tenure === 'rentThenBuy'
        ? 'Applies once you buy; keeps applying after the mortgage is paid off'
        : 'Applies once you own; keeps applying after the mortgage is paid off';
    document.querySelectorAll('.swr-input').forEach((el) => {
      if (document.activeElement !== el) el.value = String(state.fiWithdrawalRate);
    });
    syncWizardMirrors();
    [
      ['buyMortgageBtn', false],
      ['buyCashBtn', true],
    ].forEach(([id, value]) => {
      const active = state.buyCash === value;
      document.getElementById(id).classList.toggle('active', active);
      document.getElementById(id).setAttribute('aria-checked', active);
    });
    [
      ['buyMarketBtn', 'market'],
      ['buyBudgetBtn', 'budget'],
    ].forEach(([id, value]) => {
      const active = state.buyPriceBasis === value;
      document.getElementById(id).classList.toggle('active', active);
      document.getElementById(id).setAttribute('aria-checked', active);
    });
    document.getElementById('buyMortgageFields').hidden = !!state.buyCash;
    [
      ['incomeKindAWagesBtn', 'wages', 'incomeKindA'],
      ['incomeKindASelfBtn', 'self', 'incomeKindA'],
      ['incomeKindBWagesBtn', 'wages', 'incomeKindB'],
      ['incomeKindBSelfBtn', 'self', 'incomeKindB'],
      ['k401TraditionalBtnA', 'traditional', 'k401TypeA'],
      ['k401RothBtnA', 'roth', 'k401TypeA'],
      ['iraTraditionalBtnA', 'traditional', 'iraTypeA'],
      ['iraRothBtnA', 'roth', 'iraTypeA'],
      ['k401TraditionalBtnB', 'traditional', 'k401TypeB'],
      ['k401RothBtnB', 'roth', 'k401TypeB'],
      ['iraTraditionalBtnB', 'traditional', 'iraTypeB'],
      ['iraRothBtnB', 'roth', 'iraTypeB'],
      ['pensionNoneBtn', 'none', 'pensionCoverage'],
      ['pensionABtn', 'a', 'pensionCoverage'],
      ['pensionBBtn', 'b', 'pensionCoverage'],
      ['pensionBothBtn', 'both', 'pensionCoverage'],
      ['mfjBtn', 'mfj', 'filingStatus'],
      ['singleBtn', 'single', 'filingStatus'],
    ].forEach(([id, value, key]) => {
      const el = document.getElementById(id),
        selected = state[key] === value;
      el.classList.toggle('active', selected);
      el.setAttribute('aria-checked', selected);
    });
    syncPlanStartInputs();
    refreshMoneyPreviews();
    syncSetup();
  }
