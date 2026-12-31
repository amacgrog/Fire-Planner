// Pushes state into the sidebar controls (the non-contribution fields)

import { FIELDS } from '../../core/inputs/fields.js';
import { isDomWired } from '../../../shared/core/inputs/dyn-fields.js';
import { state } from '../../../shared/core/store.js';
import { syncFieldOut, syncFieldDom } from '../../../shared/ui/inputs/field-dom-sync.js';
import { dynApplyVisibility, renderDynList, renderLoanFields } from '../../../shared/ui/inputs/dynamic-lists.js';
import { parseMoney } from '../../../shared/core/format/money-text.js';
import { refreshMoneyPreviews } from '../../../shared/ui/inputs/money-format.js';
import { syncWizardMirrors } from '../../../shared/ui/wizard.js';
import { FED_RATE_PRESET_PCT, FED_RATE_PRESET_YEAR } from '../../../shared/core/inputs/fed-rate-change.js';
import { syncSetup } from '../../../shared/ui/inputs/setup-marks.js';
import { syncPlanStartInputs } from '../../../shared/ui/inputs/plan-start-inputs.js';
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
    renderDynList('homeMoves');
    renderDynList('incomeChanges');
    document
      .querySelectorAll('[data-partner-b]')
      .forEach((el) => (el.hidden = !!state.singlePerson));
    document.getElementById('ageAHead').textContent = state.singlePerson ? 'Age' : 'A age';
    document.getElementById('ageAHead').title = state.singlePerson ? '' : "Partner A's age";
    // The shared table's US words.
    for (const [id, name] of [['taxableHead', 'Non-registered'], ['traditionalHead', 'RRSP'], ['rothHead', 'TFSA']]) document.getElementById(id).textContent = name;
    document.getElementById('ageBHead').hidden = !!state.singlePerson;
    // The rate preset's button removes any change (a negative one too).
    const rateOn = state.fedRateChangePct !== 0;
    document.getElementById('fedRateChangeBtn').textContent = rateOn ? 'Remove the rate change' : `Rates rise ${FED_RATE_PRESET_PCT}% from ${FED_RATE_PRESET_YEAR}`;
    document.getElementById('fedRateChangeNote').textContent = rateOn
      ? "Sets the change back to 0: today's federal rates"
      : `Every federal rate ${FED_RATE_PRESET_PCT}% higher from ${FED_RATE_PRESET_YEAR}: a stress test, not a forecast`;
    document.getElementById('ltcLabelSuffix').textContent = state.singlePerson ? '' : ' (couple)';
    dynApplyVisibility('incomeSources');
    dynApplyVisibility('oneTimeIncome');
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
      ['pensionNoneBtn', 'none', 'pensionCoverage'],
      ['pensionABtn', 'a', 'pensionCoverage'],
      ['pensionBBtn', 'b', 'pensionCoverage'],
      ['pensionBothBtn', 'both', 'pensionCoverage'],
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
