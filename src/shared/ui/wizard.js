// The setup (Get started): its steps, its boxes and buttons, and closing it

import { beginGroup, endGroup } from '../core/edits.js';
import { moneyText, parseMoney } from '../core/format/money-text.js';
import { everPaid, LEFT_OUT_ITEMS } from '../core/inputs/setup-common-items.js';
import { isOpenKey, isTracked, neededItems } from '../core/inputs/setup-record.js';
import { simulate } from '../core/projection/simulate.js';
import { state } from '../core/store.js';
import { expandBanner } from './layout/collapsible-banners.js';
import { keyboardUp } from './layout/layout-metrics.js';
import { dropSetupEntries, offerSetupReturn, onSetupStepBack, phoneScreen, pushSetupEntry, setMobileView, showPhoneScreen } from './layout/mobile-view.js';
import { revealField } from './inputs/reveal-field.js';
import { planReady } from './plans/plan-ready.js';
import { answerHousehold, answerNoneAll, controlFor, openSetupPanel, quickAnswers, usualAgeAnswer } from './plans/setup-panel.js';
import { setupWarning } from './results/plan-verdict.js';
import { isPhone } from './layout/phone-only.js';
import { hideUndoToast } from './plans/undo.js';
import { leaveForSetup } from './plans/example-mode.js';
import { exampleVisit } from './plans/example-snapshot.js';
import { movePreview } from './plans/move-preview-snapshot.js';
import { resetSetupFeatures, setGoal } from './results/guidance.js';
import { currentMarketScenarioText } from './results/market-scenario-banner.js';
import { EXAMPLE_GROUPS, isExampleValue } from '../core/inputs/example-values.js';
import { dismissEstimateField } from './inputs/estimate-badges.js';
import { NOT_A_NUMBER, copyNote, lettersIn, noteFor, noteText } from './inputs/field-note.js';
import { refreshMoneyPreviews } from './inputs/money-format.js';
import { SETUP_ITEMS } from '#country/core/seam-SETUP_ITEMS';
import { pressThenLeave } from './inputs/press-then-leave.js';
import { savingLine } from './inputs/match-note.js';
import { typedProblem } from '../core/inputs/field-limits.js';
import { savingOf, setTheirWay } from '../core/inputs/saving-kind.js';
import { yearlySaving } from '#country/core/seam-yearlySaving';
import { defaults } from '#country/core/seam-defaults';
import { render } from '#country/ui/seam-render';
import { goalApplies } from '../core/inputs/guidance-scope.js';
import { GOALS } from '#country/core/seam-GUIDANCE_FIELDS';

  // load-time: looks up a static element; reads nothing a statement writes.
  const wizardOverlay = document.getElementById('wizardOverlay');
  // load-time: looks up a static element; reads nothing a statement writes.
  // Steps are the [data-wizard-step] panels in document order; each carries its own
  // data-title, data-note (the "Step i of N" prefix is added here) and data-label (its name in the step bar).
  const wizardSteps = Array.from(document.querySelectorAll('#wizardModal [data-wizard-step]'));
  let wizardStep = 1;
  // The furthest step seen in this visit of the page: a step not reached yet has no gaps to mark.
  let reached = 1;
  // The step an Add button left from, which Continue setup comes back to; and whether the results were there when the setup opened.
  let leftFrom = null;
  let readyAtOpen = true;
  // How many history entries the setup has (pushSetupEntry), and the step it was opened at: one entry for that step and one for each after it.
  let entry = 0;
  let openedAt = 1;
  // The step the loans' Add left, while its section is a screen over the setup's entries.
  let awayFrom = null;
  // load-time: creates an empty Set; reads nothing
  // Each saving question whose "Part of it" was pressed, by its state key: its percent box shows while the stored share is still 0 or 100.
  const partOpen = new Set();
  // The element focused when #wizardBtn opened the wizard (on the phone, an item of the ⋯ menu).
  let wizardOpener = null;
  // One wizard run is one undo entry: the group opens with the overlay and ends here. A typed box still holding a
  // pending `change` is blurred first, so that change drives the real field inside the group.
  function closeWizard() {
    if (!wizardOverlay.classList.contains('open')) return;
    const active = document.activeElement;
    if (active && active.closest && active.closest('#wizardModal')) active.blur();
    wizardOverlay.classList.remove('open');
    syncWizardToKeyboard();
    endGroup();
    // Opened from the phone's ⋯ menu (now closed, so the opener is hidden): the focus goes back to ⋯.
    if (isPhone() && wizardOpener && wizardOpener.closest && wizardOpener.closest('.topbar-actions')) {
      document.getElementById('topbarMoreBtn').focus({ preventScroll: true });
    }
    wizardOpener = null;
  }
  // The on-screen keyboard covers the layout viewport's bottom, so a centered overlay would leave the pinned Back / Next behind it.
  // While it is up the open overlay takes the visual viewport's box (it moves: the page pans under the keyboard), and the box
  // being typed in is scrolled clear of the pinned header and footer when the keyboard opens (reveal), not while the person scrolls.
  function syncWizardToKeyboard({ reveal = false } = {}) {
    const on = wizardOverlay.classList.contains('open') && keyboardUp(),
      vv = window.visualViewport;
    wizardOverlay.classList.toggle('wizard-keyboard', on);
    wizardOverlay.style.top = on ? vv.offsetTop + 'px' : '';
    wizardOverlay.style.height = on ? vv.height + 'px' : '';
    if (!on || !reveal) return;
    const modal = document.getElementById('wizardModal'),
      active = document.activeElement;
    if (!modal.contains(active) || active.closest('.wizard-actions')) return;
    const box = active.getBoundingClientRect(),
      over = box.bottom + 12 - modal.querySelector('.wizard-actions').getBoundingClientRect().top,
      under = modal.querySelector('.wizard-head').getBoundingClientRect().bottom + 12 - box.top;
    if (over > 0) modal.scrollTop += over;
    else if (under > 0) modal.scrollTop -= under;
  }
  // The step that asks for a state key: the one with its box, or with the buttons that name it.
  function stepOf(key) {
    const el = document.querySelector(`#wizardModal [data-wizard-mirror="${key}"], #wizardModal [data-setup-keys~="${key}"], #wizardModal [data-setup-quick="${key}"]`);
    return el ? wizardSteps.indexOf(el.closest('[data-wizard-step]')) + 1 : 0;
  }
  // The step bar: where one is, and which steps before it still miss something, said in words too.
  function paintStepBar() {
    const missing = new Map();
    for (const item of neededItems(state)) {
      const step = stepOf(item.keys[0]);
      missing.set(step, (missing.get(step) ?? 0) + 1);
    }
    [...document.getElementById('wizardSteps').children].forEach((li, i) => {
      const n = missing.get(i + 1) ?? 0,
        past = i + 1 < reached || i + 1 < wizardStep;
      li.classList.toggle('gaps', past && n > 0);
      li.classList.toggle('done', past && n === 0);
      li.querySelector('.sr-only').textContent = past && n > 0 ? `, ${n} left` : past ? ', done' : '';
      if (i + 1 === wizardStep) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
  }
  // The one thing the setup works out: what a year leaves over or lacks, and pay that does not cover both the spending and the saving. It needs the ages, the pay, the
  // spending and the home, so it shows on the saving step when one comes back to it, and on the last one.
  function paintWarning() {
    const el = wizardSteps[wizardStep - 1].querySelector('[data-setup-warning]');
    if (!el || !wizardOverlay.classList.contains('open')) return;
    const known = !neededItems(state).some((item) => ['Household', 'Work', 'Spending', 'Place', 'Home'].includes(item.group));
    const text = known ? setupWarning(simulate()) : '';
    if (el.textContent !== text) el.textContent = text;
    el.hidden = text === '';
  }
  function renderWizardStep() {
    reached = Math.max(reached, wizardStep);
    wizardSteps.forEach((el, i) => (el.hidden = wizardStep !== i + 1));
    const current = wizardSteps[wizardStep - 1],
      last = wizardStep === wizardSteps.length;
    paintStepBar();
    paintWarning();
    document.getElementById('wizardTitle').textContent = current.dataset.title;
    document.getElementById('wizardStepNote').textContent =
      `Step ${wizardStep} of ${wizardSteps.length}: ${current.dataset.note}`;
    document.getElementById('wizardBackBtn').hidden = wizardStep === 1;
    document.getElementById('wizardNextBtn').hidden = last;
    const close = document.getElementById('wizardCloseBtn');
    close.textContent = last ? 'Done' : 'Save and close';
    close.className = last ? 'cta-btn' : 'btn-card';
    // #wizardModal itself is the scrolling container (overflow:auto) — it's
    // one persistent element across every step, never recreated, so its
    // scrollTop carries over from whatever step was showing before. Without
    // this, clicking "Next" from partway (or all the way) down a long step
    // left the next step rendered already scrolled to that same position —
    // often right at the bottom. Reset on every step change (including the initial
    // open) so each step always starts at its own top.
    document.getElementById('wizardModal').scrollTop = 0;
  }
  // The setup's buttons and lists, and which boxes this plan needs. Touches no typed box, so it is safe while one is being filled.
  function syncWizardChoices() {
    const tracked = isTracked(state);
    document.querySelectorAll('select[data-wizard-mirror]').forEach((el) => {
      const id = el.dataset.wizardMirror;
      // A list that says how an amount is given (data-wizard-how) always has an answer, so it is never blank.
      const example = !tracked && el.dataset.wizardHow === undefined && isExampleValue(state, id);
      el.value = isOpenKey(state, id) || example ? '' : state[id];
      const at = [...el.options].find((o) => o.value === defaults[id]);
      el.options[0].textContent = example ? `Choose (the example: ${at ? at.textContent : ''})` : 'Choose';
    });
    const tenureOpen = isOpenKey(state, 'tenure');
    document.getElementById('wizardTenure').value = tenureOpen ? '' : state.tenure;
    document.querySelectorAll('[data-wizard-when]').forEach((el) => {
      const on = el.dataset.wizardWhen.split(' ');
      el.hidden = tenureOpen || !(on.includes(state.tenure) || (on.includes('loan') && state.tenure === 'own' && state.mortgage > 0));
    });
    // The basis of an account that holds nothing is not asked.
    document.querySelectorAll('[data-wizard-if]').forEach((el) => {
      const key = el.dataset.wizardIf;
      el.hidden = !(state[key] > 0) || (/^pensionYearly/.test(key) && !pensionPays(key.slice(-1)));
    });
    document.querySelectorAll('[data-wizard-applies]').forEach((el) => {
      const item = itemOf(el.dataset.wizardApplies);
      el.hidden = !item.applies(state, (key) => isOpenKey(state, key));
    });
    document.querySelectorAll('[data-wizard-under65]').forEach((el) => {
      el.hidden = !(state.singlePerson ? ['A'] : ['A', 'B']).some((p) => isOpenKey(state, 'age' + p) || state['age' + p] < 65);
    });
    // Yearly saving is not asked of somebody without pay.
    document.querySelectorAll('[data-setup-saving]').forEach((el) => {
      el.hidden = !savingApplies(el.dataset.setupSaving);
    });
    // Only when the pay is the reason: Partner B is also not asked while "one person or a couple" is unanswered.
    document.querySelectorAll('[data-retire-note]').forEach((el) => {
      const p = el.dataset.retireNote;
      el.hidden = !isOpenKey(state, 'retireAge' + p) || everPaid(p, state, (key) => isOpenKey(state, key));
    });
    // A match nobody is asked about says why, or a partner looks forgotten.
    document.querySelectorAll('[data-match-note]').forEach((el) => {
      const text = matchNote(el.dataset.matchNote);
      if (el.textContent !== text) el.textContent = text;
      el.hidden = text === '';
    });
    // The sidebar's check line: what the amount pays from the start age.
    document.querySelectorAll('[data-wizard-basis-note]').forEach((el) => {
      const p = el.dataset.wizardBasisNote;
      const known = (q) => !isOpenKey(state, 'age' + q) && !isOpenKey(state, 'ssStartAge' + q),
        other = p === 'A' ? 'B' : 'A',
        spouse = !state.singlePerson && state['ssMonthly' + other] > 0;
      el.textContent = known(p) && (!spouse || known(other)) ? document.getElementById('ssBasisNote' + p).textContent : '';
    });
    // A couple's goal hides with Partner B's other fields (data-partner-b, the sync functions).
    document.querySelectorAll('[data-wizard-goal]').forEach((box) => {
      const field = box.closest('.field');
      if (!field.hasAttribute('data-partner-b')) field.hidden = !goalApplies(state, box.dataset.wizardGoal);
    });
    const household = isOpenKey(state, 'singlePerson') ? null : state.singlePerson;
    press(document.getElementById('wizardOneBtn'), household === true);
    press(document.getElementById('wizardCoupleBtn'), household === false);
    document.querySelectorAll('[data-setup-saving]').forEach(syncSaving);
    document.querySelectorAll('[data-setup-quick]').forEach(syncQuick);
    document.querySelectorAll('[data-setup-age]').forEach(syncUsualAge);
    for (const btn of document.querySelectorAll('[data-setup-rest]')) btn.hidden = blankIn(btn.dataset.setupRest).length === 0;
    document.querySelectorAll('[data-wizard-basis]').forEach((el) => {
      el.textContent = state[el.dataset.wizardBasis] === 'at65' ? 'The amount at 65: it is adjusted to your start age.' : 'The amount at your start age.';
    });
    paintStepBar();
  }
  const savingApplies = (key) => SETUP_ITEMS.find((item) => item.keys.includes(key)).applies(state, (k) => isOpenKey(state, k));
  function matchNote(p) {
    const single = isOpenKey(state, 'singlePerson') || state.singlePerson;
    if ((p === 'B' && single) || itemOf('match' + p).applies(state, (key) => isOpenKey(state, key))) return '';
    // Without pay the saving above it is not asked either: one line says so for both.
    const saving = SETUP_ITEMS.filter((item) => item.group === 'Yearly saving' && item.partner === p).every((item) => !savingApplies(item.keys[0]));
    const what = saving ? 'Yearly saving and employer match' : 'Employer match',
      who = single ? what : `${what}, Partner ${p}`;
    if (isOpenKey(state, 'income' + p)) return `${who}: enter the yearly pay in step 1 and this asks for it.`;
    const work = state['income' + p] > 0 && state['incomeKind' + p] !== 'self';
    if (work && (isOpenKey(state, 'age' + p) || isOpenKey(state, 'retireAge' + p))) return `${who}: enter the age now and the retirement age in step 1 and this asks for it.`;
    if (!(state['income' + p] > 0)) return `${who}: not asked, because the yearly pay in step 1 is $0.`;
    if (state['incomeKind' + p] === 'self') return `${who}: not asked, because the pay is from self-employment.`;
    return `${who}: not asked, because the retirement age in step 1 is not after the age now.`;
  }
  // Whether the plan pays this partner's pension (one person: always Partner A's).
  const pensionPays = (p) => (state.singlePerson ? p === 'A' : state.pensionCoverage === 'both' || state.pensionCoverage === p.toLowerCase());
  // A pension typed in the setup is one the plan pays: the sidebar's coverage follows the amounts. A 0 beside no pension at all answers
  // nothing for the other partner: that is what None is for.
  function coverPension(key) {
    if (state.singlePerson) return;
    const p = key.slice(-1),
      covers = { A: pensionPays('A'), B: pensionPays('B') };
    const paid = state[key] > 0,
      asked = isTracked(state) && state.setupRecord.skipped.includes('pension');
    // The same cover again still answers for this partner, when the other one has a pension.
    if (covers[p] === paid && !(asked && (covers.A || covers.B))) return;
    covers[p] = paid;
    document.getElementById(covers.A && covers.B ? 'pensionBothBtn' : covers.A ? 'pensionABtn' : covers.B ? 'pensionBBtn' : 'pensionNoneBtn').click();
  }
  const itemOf = (id) => [...SETUP_ITEMS, ...LEFT_OUT_ITEMS].find((item) => item.id === id);
  // Whether a setup box of this item just refused what was typed: it is empty, but its owner has an answer for it.
  const refusedIn = (item) =>
    item.keys.some((key) =>
      [key, savingOf(key)?.key].some((k) => k && document.querySelector(`#wizardModal [data-wizard-mirror="${k}"] ~ .field-note[data-refused]`)?.closest('.wizard-part[hidden]') === null),
    );
  // The questions of a group "None in the ones left blank" answers: a refused entry is not one left blank.
  const blankIn = (group) => neededItems(state).filter((item) => item.group === group && !refusedIn(item));
  function press(btn, on) {
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  // One account's yearly saving: The maximum, Part of it (with its percent) or None, and what that is in dollars a year.
  function syncSaving(box) {
    const key = box.dataset.setupSaving,
      open = isOpenKey(state, key),
      value = state[key],
      by = savingOf(key),
      theirs = by !== null && setTheirWay(state, by),
      share = !open && !theirs && value > 0 && value < 100,
      // A plan from before the percent of pay keeps its share of the maximum, in the box it was given in, until Part of it is pressed again.
      oldShare = by !== null && share && !partOpen.has(key),
      part = partOpen.has(key) || share || (!open && theirs);
    for (const btn of box.querySelectorAll('[data-saving]')) press(btn, btn.dataset.saving === 'part' ? part : !open && !part && value === Number(btn.dataset.saving));
    for (const el of box.querySelectorAll('.wizard-part')) el.hidden = !part || (by !== null && ('byShare' in el.dataset) !== oldShare);
    const note = box.querySelector('.wizard-saving-note'),
      known = !isOpenKey(state, 'income' + key.slice(-1)) && !isOpenKey(state, 'age' + key.slice(-1)),
      yearly = open || theirs || value === 0 || !known ? null : yearlySaving(state, key, value),
      dollars = yearly === null ? '' : `About ${moneyText(Math.round(yearly / 100) * 100)} a year at today's pay`,
      other = by !== null && by.kind === 'pay' ? 'a percent of pay' : 'dollars a year';
    let text = theirs ? savingLine(by) : dollars;
    if (oldShare) text += `${text ? '. ' : ''}Press Part of it to enter ${other}.`;
    else if (by !== null && !theirs && part) text = open ? '' : value === 0 ? 'Still none until you fill in this box.' : `Still ${value === 100 ? 'the maximum' : `${value}% of the maximum`} until you fill in this box.`;
    if (note.textContent !== text) note.textContent = text;
  }
  // None, Use typical and Full amount beside a box, or None and Add for the loans, which the sidebar holds.
  function syncQuick(box) {
    const id = box.dataset.setupQuick,
      item = itemOf(id),
      tracked = isTracked(state),
      list = tracked ? quickAnswers(item, { always: true }) : [];
    if ('setupAdd' in box.dataset) list.push({ label: 'Add', name: `Add: ${item.label}`, run: () => addInSidebar(item) });
    const labels = list.map((a) => a.name).join('|');
    if (box.dataset.shown !== labels) {
      box.dataset.shown = labels;
      box.replaceChildren(
        ...list.map((answer) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-card';
          btn.textContent = answer.label;
          btn.setAttribute('aria-label', answer.name);
          btn.addEventListener('click', answer.run);
          return btn;
        }),
      );
    }
    if (!tracked) return;
    const settled = item.keys.every((key) => !isOpenKey(state, key)) && !state.setupRecord.skipped.includes(id),
      none = !isOpenKey(state, item.keys[0]) && !state.setupRecord.skipped.includes(id) && Object.entries(item.none).every(([key, v]) => JSON.stringify(state[key]) === JSON.stringify(v));
    for (const btn of box.children) {
      if (btn.textContent === 'None') press(btn, none);
      if (btn.textContent === 'Add') btn.textContent = (settled || state.loans.length > 0) && !none ? 'Change' : 'Add';
    }
  }
  // The usual start age of a benefit, beside its box while that is still blank; the box takes the focus the pressed button leaves.
  function syncUsualAge(box) {
    const answer = usualAgeAnswer(itemOf(box.dataset.setupAge));
    box.hidden = answer === null;
    if (answer === null) return box.replaceChildren();
    if (box.firstElementChild?.getAttribute('aria-label') === answer.name) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-card';
    btn.textContent = `${answer.label} (${answer.why})`;
    btn.setAttribute('aria-label', answer.name);
    btn.addEventListener('click', () => {
      answer.run();
      box.parentNode.querySelector('input').focus({ preventScroll: true });
    });
    box.replaceChildren(btn);
  }
  // Loans are entered in the sidebar: the setup closes there, and Continue setup, the phone's Back to setup and its back gesture come
  // back to this step.
  function addInSidebar(item) {
    leftFrom = wizardStep;
    closeWizard();
    // The section is a screen over the setup's entry, whichever screen the setup was opened from.
    if (!isPhone()) {
      dropSetupEntries();
      revealField(controlFor(item.keys[0]));
      return;
    }
    if (phoneScreen !== 'dashboard') showPhoneScreen('dashboard', { push: false, focus: false });
    awayFrom = wizardStep;
    revealField(controlFor(item.keys[0]));
    offerSetupReturn(() => history.back());
  }
  // A new plan has no step to come back to.
  export function forgetSetupStep() {
    leftFrom = null;
    awayFrom = null;
    offerSetupReturn(null);
  }
  // The panel's Continue setup: the step an Add left from, else the one asking for `key`.
  export function continueWizard(key) {
    const step = leftFrom;
    if (step === null) return openWizardAt(key);
    document.getElementById('wizardBtn').click();
    showStep(step);
    openedAt = step;
  }
  function showStep(step) {
    wizardStep = step;
    renderWizardStep();
    document.getElementById('wizardTitle').focus({ preventScroll: true });
  }
  // What the setup's box for a key shows: the answer in use, or '' while there is none.
  function mirrorValue(key) {
    const pension = /^pensionYearly/.test(key),
      by = savingOf(key),
      unused = by !== null && by.key === key && !setTheirWay(state, by),
      out = isTracked(state) && state.setupRecord.skipped.includes(pension ? 'pension' : key),
      paid = !pension || pensionPays(key.slice(-1)) ? state[key] : 0;
    return isOpenKey(state, key) || unused || (out && !(pension && paid > 0)) ? '' : paid;
  }
  // Every wizard box from the state (the sync functions, which format the dollar boxes after it).
  export function syncWizardMirrors() {
    document.querySelectorAll('input[data-wizard-mirror]').forEach((el) => {
      el.value = mirrorValue(el.dataset.wizardMirror);
    });
    syncWizardChoices();
  }
  // A text the setup's box does not pass on: the box goes back to the answer in use, if any, and says why.
  function refuse(el, problem) {
    el.removeAttribute('data-letters');
    el.value = mirrorValue(el.dataset.wizardMirror);
    refreshMoneyPreviews();
    noteFor(el, problem, el.value === '' ? null : el.value);
    syncWizardChoices();
  }
  // Why the slider behind a box cannot hold `text`, or ''. A retirement age goes past the slider's 70 for somebody older, up to their age now.
  function sliderProblem(slider, key, text) {
    const age = /^retireAge/.test(key),
      now = 'age' + key.slice(-1),
      max = Number(slider.max);
    return typedProblem({ min: Number(slider.min), max: age && !isOpenKey(state, now) ? Math.max(max, state[now]) : max, unit: age ? undefined : '%' }, text);
  }
  // Fills a wizard list from its sidebar one, after a "Choose" line.
  function fillWizardSelect(el) {
    const first = document.createElement('option');
    first.value = '';
    first.disabled = true;
    el.append(first, ...[...document.getElementById(el.dataset.wizardMirror).options].filter((o) => o.value !== '').map((o) => o.cloneNode(true)));
    // Social Security's two amounts, without the sidebar's "(paid as entered)": a phone would cut the name short.
    if (/BenefitBasis/.test(el.id)) for (const o of el.options) o.textContent = o.textContent.replace(/ \(.*\)$/, '');
  }
  // Opens the setup on the step that asks for `id`, with the focus in its box.
  export function openWizardAt(id) {
    document.getElementById('wizardBtn').click();
    const step = stepOf(id);
    if (step === 0) return;
    showStep(step);
    openedAt = step;
    const box = wizardSteps[step - 1].querySelector(`[data-wizard-mirror="${id}"], [data-setup-keys~="${id}"], [data-setup-saving="${id}"], [data-setup-quick="${id}"]`),
      saving = box.closest('[data-setup-saving]'),
      target = saving ?? box;
    (target.matches('input, select') ? target : target.querySelector('button')).focus();
  }
  // Writes a value into a sidebar control the way a person would, so its own listeners do the rest.
  function drive(id, value) {
    const real = document.getElementById(id);
    real.value = value;
    real.dispatchEvent(new Event('input', { bubbles: true }));
    real.dispatchEvent(new Event('change', { bubbles: true }));
    return real;
  }
  function wireSaving(box) {
    const key = box.dataset.setupSaving;
    for (const btn of box.querySelectorAll('[data-saving]'))
      btn.addEventListener('click', () => {
        if (btn.dataset.saving === 'part') {
          partOpen.add(key);
          syncSaving(box);
          box.querySelector('.wizard-part:not([hidden]) input').focus();
          return;
        }
        partOpen.delete(key);
        // A refused text's note belongs to the box left behind, here and in the inputs.
        for (const el of box.querySelectorAll('.wizard-part input'))
          for (const each of [el, document.getElementById(el.dataset.wizardMirror)]) noteText(each, '');
        drive(key, btn.dataset.saving);
        syncWizardMirrors(); // the other box is no longer in use, so it is blank
        syncWizardChoices();
        paintWarning();
      });
  }
  export function wireWizard() {
    pressThenLeave(document.getElementById('wizardModal'));
    document.querySelectorAll('select[data-wizard-mirror]').forEach(fillWizardSelect);
    document.getElementById('wizardOneBtn').addEventListener('click', () => answerHousehold(true));
    document.getElementById('wizardCoupleBtn').addEventListener('click', () => answerHousehold(false));
    document.querySelectorAll('[data-setup-saving]').forEach(wireSaving);
    for (const btn of document.querySelectorAll('[data-setup-rest]'))
      btn.addEventListener('click', () => {
        answerNoneAll(blankIn(btn.dataset.setupRest));
        document.getElementById('wizardNextBtn').focus({ preventScroll: true });
      });
    document.getElementById('wizardTenure').addEventListener('change', (e) => {
      const id = { own: 'ownBtn', rent: 'rentBtn', rentThenBuy: 'buyLaterBtn' }[e.target.value];
      if (id) document.getElementById(id).click();
      else syncWizardChoices(); // "Choose" is not an answer: the list goes back to the one in use
    });
    document.getElementById('wizardSteps').append(
      ...wizardSteps.map((step) => {
        const li = document.createElement('li');
        const words = document.createElement('span');
        words.className = 'sr-only';
        li.append(step.dataset.label, words);
        return li;
      }),
    );
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => syncWizardToKeyboard({ reveal: true }));
      window.visualViewport.addEventListener('scroll', () => syncWizardToKeyboard());
    }
    // Every wizard input that proxies a sidebar control names it in data-wizard-mirror: a
    // change drives the real control with real input/change events, so all the existing
    // state, visibility and render logic runs once, from one source of truth.
    document.querySelectorAll('[data-wizard-mirror]').forEach((wizardEl) => {
      // A refusal goes as the next text is typed, as in the inputs: typing the answer in use again sends no `change`.
      wizardEl.addEventListener('input', () => wizardEl.parentNode.querySelector(`:scope > .field-note[data-refused][data-for="${wizardEl.id}"]`)?.remove());
      // Words leave the box empty, and then the browser may send no `change`.
      if (wizardEl.matches('input')) wizardEl.addEventListener('blur', () => {
        if (lettersIn(wizardEl)) refuse(wizardEl, NOT_A_NUMBER);
      });
      wizardEl.addEventListener('change', (e) => {
        if (wizardEl.matches('input') && lettersIn(wizardEl)) return refuse(wizardEl, NOT_A_NUMBER);
        const key = wizardEl.dataset.wizardMirror,
          slider = document.getElementById(key).type === 'range';
        // A slider has no empty state (the browser would put it in the middle), so an emptied box goes back to the answer given.
        if (slider && e.target.value.trim() === '') {
          if (!isOpenKey(state, key)) {
            wizardEl.value = state[key];
            noteText(wizardEl, `This box can't be empty. Still using ${state[key]}.`);
          }
          return;
        }
        const over = slider ? sliderProblem(document.getElementById(key), key, e.target.value) : '';
        if (over) return refuse(wizardEl, `${over} (you typed ${e.target.value.trim()})`);
        // A stored pension the plan does not pay shows as $0 here: only an amount replaces it.
        if (/^pensionYearly/.test(key) && !pensionPays(key.slice(-1)) && state[key] > 0 && !(parseMoney(e.target.value) > 0)) {
          syncWizardMirrors();
          refreshMoneyPreviews();
          return;
        }
        const real = drive(key, e.target.value);
        if (/^pensionYearly/.test(key)) coverPension(key);
        // What the plan now holds: a slider's nearest step, or the $0 an emptied box counts as.
        if (!isOpenKey(state, key) && (slider || wizardEl.value.trim() === '')) wizardEl.value = slider ? state[key] : real.value;
        // A value the sidebar box refused: this box shows the one still in use, with the same note.
        const note = real.parentNode.querySelector(`:scope > .field-note[data-for="${real.id}"]`);
        if (note) wizardEl.value = slider ? state[key] : real.value; // (a slider ends at 70, and somebody older retires later)
        copyNote(wizardEl, note);
        if (savingOf(key) !== null) syncWizardMirrors();
        refreshMoneyPreviews();
        // The example's own value, chosen on purpose (not left by a refused entry), is the person's answer.
        if (!note && !isTracked(state) && EXAMPLE_GROUPS.some((g) => g.ids.includes(real.id)) && isExampleValue(state, real.id) && dismissEstimateField(real.id)) render();
        syncWizardChoices();
        paintWarning();
      });
    });
    // The goal step: one checkbox per goal in the country's table, filled once. A tick is setGoal from the
    // setup, which also turns the goal's feature on (and back off on an untick in the same opening).
    const goalList = document.getElementById('wizardGoalList');
    for (const g of GOALS) {
      const field = document.createElement('div');
      field.className = 'field';
      if (g.couples) field.setAttribute('data-partner-b', '');
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.dataset.wizardGoal = g.key;
      box.addEventListener('change', () => setGoal(g.key, box.checked, { fromSetup: true }));
      label.append(box, ' ' + g.label);
      field.append(label);
      goalList.append(field);
    }
    document.getElementById('wizardBtn').addEventListener('click', () => {
      if (exampleVisit) {
        leaveForSetup();
        return;
      }
      wizardOpener = document.activeElement;
      leftFrom = null;
      resetSetupFeatures();
      const locked = currentMarketScenarioText() !== null || movePreview !== null;
      goalList.querySelectorAll('[data-wizard-goal]').forEach((box) => {
        box.checked = state.guidanceGoals.includes(box.dataset.wizardGoal);
        box.disabled = locked;
        box.title = !locked
          ? ''
          : movePreview !== null
            ? 'Keep or revert the change you are previewing to change your goals.'
            : 'Revert the market scenario to change your goals.';
      });
      if (!wizardOverlay.classList.contains('open')) {
        beginGroup('Setup');
        readyAtOpen = planReady();
        partOpen.clear();
        // An old refusal, maybe of another plan, must not keep its box out of "None in the ones left blank".
        if (!reopening) for (const note of document.querySelectorAll('#wizardModal .field-note[data-refused]')) note.remove();
      }
      if (!wizardOverlay.classList.contains('open') && !reopening) {
        pushSetupEntry();
        entry = 1;
        openedAt = 1;
      }
      wizardOverlay.classList.add('open');
      syncWizardMirrors();
      refreshMoneyPreviews();
      showStep(1);
      hideUndoToast(); // the toast floats above the wizard, and its Undo is ignored while a modal is open
    });
    onSetupStepBack(stepThroughHistory);
    document.getElementById('wizardNextBtn').addEventListener('click', () => {
      // After a Back button the entry of this step is still there.
      if (entry < wizardStep + 2 - openedAt) {
        pushSetupEntry();
        entry++;
      }
      showStep(Math.min(wizardSteps.length, wizardStep + 1));
    });
    document.getElementById('wizardBackBtn').addEventListener('click', () => {
      showStep(Math.max(1, wizardStep - 1));
      openedAt = Math.min(openedAt, wizardStep);
    });
  }
  // A step through the history (the back gesture). With the setup open: a step back, or closed from the first step or from the one it was
  // opened at. With it closed, only the way back from the section an Add opened reaches one of its entries; a step forward onto one is refused.
  let reopening = false;
  function stepThroughHistory({ entry: now, forward, blocked, showUnder }) {
    if (!wizardOverlay.classList.contains('open')) {
      if (now === 0) return null;
      if (forward || blocked || awayFrom === null || exampleVisit) return 'refused';
      const step = awayFrom;
      showUnder();
      reopening = true;
      document.getElementById('wizardBtn').click();
      reopening = false;
      entry = now;
      showStep(step);
      openedAt = Math.max(1, step - now + 1);
      return 'taken';
    }
    if (forward && now === 0) return 'refused';
    entry = now;
    if (forward) showStep(Math.min(wizardSteps.length, wizardStep + 1));
    else if (now === 0 || wizardStep === 1) dismissWizard();
    else showStep(wizardStep - 1);
    return 'taken';
  }
  // Left without Done: a new plan lands where Save and close does, any other plan goes back to what opened the setup.
  function dismissWizard() {
    if (!wizardOverlay.classList.contains('open')) return;
    const opener = wizardOpener;
    closeWizard();
    if (!planReady() || !readyAtOpen) return landAfterSetup();
    dropSetupEntries();
    if (document.activeElement === document.body) opener?.focus?.({ preventScroll: true });
  }
  export function wireWizardDismiss() {
    wizardOverlay.addEventListener('click', (e) => {
      if (e.target === wizardOverlay) dismissWizard();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) dismissWizard();
    });
    // Visible on every wizard step (unlike wizardBackBtn/wizardNextBtn/
    // wizardCloseBtn, which the wizardStep hidden-toggling logic above
    // governs) — does exactly what Escape/outside-click already do.
    document.getElementById('wizardXBtn').addEventListener('click', dismissWizard);
  }
  // Where a finished or unfinished setup leaves the person.
  function landAfterSetup() {
    // "What's visible after the wizard is done" should be the plan itself,
    // not the input form they just finished with — on mobile, that means
    // landing on the Dashboard tab (harmless to call on desktop too, where
    // setMobileView has no visible effect; see the CSS note above).
    if (phoneScreen === 'dashboard') dropSetupEntries();
    setMobileView('dashboard');
    // Something is still missing: the list of it.
    if (!planReady()) return openSetupPanel();
    // The first results: the verdict.
    if (!readyAtOpen) {
      const verdict = document.getElementById('planVerdict');
      expandBanner('planVerdict');
      verdict.scrollIntoView({ behavior: 'smooth', block: 'start' });
      verdict.setAttribute('tabindex', '-1');
      verdict.focus({ preventScroll: true });
      flashDone(verdict);
      return;
    }
    // The guidance card is where the goals just chosen take effect.
    // On the phone the card is one folded line without the chips (they are in the goals pop-up): the goal answers show
    // the goals' effect, or, with none chosen, the "Goals ✎" row that opens them.
    if (isPhone()) {
      const answers = document.getElementById('goalAnswers');
      const target = !answers.hidden && answers.getClientRects().length > 0 ? answers : document.getElementById('goalsEditRow');
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      flashDone(target);
      return;
    }
    expandBanner('guidanceCard');
    const card = document.getElementById('guidanceCard');
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    flashDone(card);
  }
  export function wireWizardClose() {
    document.getElementById('wizardCloseBtn').addEventListener('click', () => {
      closeWizard();
      landAfterSetup();
    });
  }
  // Done's flash (2.6 s). A second Done within it ends the first one's flash and timer first, so the old timer never takes the
  // class off the new flash.
  let doneFlash = null;
  function flashDone(el) {
    if (doneFlash) {
      clearTimeout(doneFlash.timer);
      doneFlash.el.classList.remove('flash-highlight');
    }
    el.classList.add('flash-highlight');
    const timer = setTimeout(() => {
      el.classList.remove('flash-highlight');
      doneFlash = null;
    }, 2600);
    doneFlash = { el, timer };
  }
