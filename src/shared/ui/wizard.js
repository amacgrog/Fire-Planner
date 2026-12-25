// The first-run wizard: steps, dismiss and close

import { beginGroup, endGroup } from '../core/edits.js';
import { state } from '../core/store.js';
import { expandBanner } from './layout/collapsible-banners.js';
import { keyboardUp } from './layout/layout-metrics.js';
import { setMobileView } from './layout/mobile-view.js';
import { isPhone } from './layout/phone-only.js';
import { hideUndoToast } from './plans/undo.js';
import { movePreview } from './plans/move-preview-snapshot.js';
import { dismissFirstRunBanner } from './plans/saved-plan.js';
import { resetSetupFeatures, setGoal } from './results/guidance.js';
import { currentMarketScenarioText } from './results/market-scenario-banner.js';
import { EXAMPLE_GROUPS, isExampleValue } from '../core/inputs/example-values.js';
import { dismissEstimateField } from './inputs/estimate-badges.js';
import { copyNote } from './inputs/field-note.js';
import { defaults } from '#country/core/seam-defaults';
import { render } from '#country/ui/seam-render';
import { GOALS } from '#country/core/seam-GUIDANCE_FIELDS';

  // load-time: looks up a static element; reads nothing a statement writes.
  const wizardOverlay = document.getElementById('wizardOverlay');
  // load-time: looks up a static element; reads nothing a statement writes.
  // Steps are the [data-wizard-step] panels in document order; each carries its own
  // data-title, data-note (the "Step i of N" prefix is added here) and data-label (its name in the step bar).
  const wizardSteps = Array.from(document.querySelectorAll('#wizardModal [data-wizard-step]'));
  let wizardStep = 1;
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
  function renderWizardStep() {
    wizardSteps.forEach((el, i) => (el.hidden = wizardStep !== i + 1));
    const current = wizardSteps[wizardStep - 1];
    [...document.getElementById('wizardSteps').children].forEach((li, i) => {
      li.classList.toggle('done', i + 1 < wizardStep);
      if (i + 1 === wizardStep) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
    document.getElementById('wizardTitle').textContent = current.dataset.title;
    document.getElementById('wizardStepNote').textContent =
      `Step ${wizardStep} of ${wizardSteps.length} — ${current.dataset.note}`;
    document.getElementById('wizardBackBtn').hidden = wizardStep === 1;
    document.getElementById('wizardNextBtn').hidden = wizardStep === wizardSteps.length;
    document.getElementById('wizardCloseBtn').hidden = wizardStep === 1;
    // #wizardModal itself is the scrolling container (overflow:auto) — it's
    // one persistent element across every step, never recreated, so its
    // scrollTop carries over from whatever step was showing before. Without
    // this, clicking "Next" from partway (or all the way) down a long step
    // left the next step rendered already scrolled to that same position —
    // often right at the bottom. Reset on every step change (including the initial
    // open) so each step always starts at its own top.
    document.getElementById('wizardModal').scrollTop = 0;
  }
  // The wizard's lists, and the boxes this home needs. The state (province) list stays on its "Choose" line while it holds the
  // example's. Touches no typed box, so it is safe while one is being filled.
  function syncWizardChoices() {
    document.querySelectorAll('select[data-wizard-mirror]').forEach((el) => {
      const id = el.dataset.wizardMirror;
      el.value = isExampleValue(state, id) ? '' : state[id];
    });
    document.getElementById('wizardTenure').value = state.tenure;
    document.querySelectorAll('[data-wizard-when]').forEach((el) => {
      const on = el.dataset.wizardWhen.split(' ');
      el.hidden = !(on.includes(state.tenure) || (on.includes('loan') && state.tenure === 'own' && state.mortgage > 0));
    });
  }
  // Every wizard box from the state (the sync functions, which format the dollar boxes after it).
  export function syncWizardMirrors() {
    document.querySelectorAll('input[data-wizard-mirror]').forEach((el) => {
      el.value = state[el.dataset.wizardMirror];
    });
    syncWizardChoices();
  }
  // Fills a wizard list from its sidebar one, after a "Choose" line naming what the example uses.
  function fillWizardSelect(el) {
    const real = document.getElementById(el.dataset.wizardMirror);
    const first = document.createElement('option');
    first.value = '';
    first.disabled = true;
    const at = [...real.options].find((o) => o.value === defaults[real.id]);
    first.textContent = `Choose (the example: ${at ? at.textContent : ''})`;
    el.append(first, ...[...real.options].map((o) => o.cloneNode(true)));
  }
  // Opens the setup on the step that asks for `id`, with the focus in its box.
  export function openWizardAt(id) {
    document.getElementById('wizardBtn').click();
    const box = document.querySelector(`[data-wizard-mirror="${id}"]`);
    if (!box) return;
    wizardStep = wizardSteps.indexOf(box.closest('[data-wizard-step]')) + 1;
    renderWizardStep();
    box.focus();
  }
  export function wireWizard() {
    document.querySelectorAll('select[data-wizard-mirror]').forEach(fillWizardSelect);
    document.getElementById('wizardTenure').addEventListener('change', (e) => {
      document.getElementById({ own: 'ownBtn', rent: 'rentBtn', rentThenBuy: 'buyLaterBtn' }[e.target.value]).click();
    });
    document.getElementById('wizardSteps').append(
      ...wizardSteps.map((step) => {
        const li = document.createElement('li');
        li.textContent = step.dataset.label;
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
      wizardEl.addEventListener('change', (e) => {
        const real = document.getElementById(wizardEl.dataset.wizardMirror);
        real.value = e.target.value;
        real.dispatchEvent(new Event('input', { bubbles: true }));
        real.dispatchEvent(new Event('change', { bubbles: true }));
        // A value the sidebar box refused: this box shows the one still in use, with the same note.
        const note = real.parentNode.querySelector(`:scope > .field-note[data-for="${real.id}"]`);
        if (note) wizardEl.value = real.value;
        copyNote(wizardEl, note);
        // The example's own value, chosen on purpose (not left by a refused entry), is the person's answer.
        if (!note && EXAMPLE_GROUPS.some((g) => g.ids.includes(real.id)) && isExampleValue(state, real.id) && dismissEstimateField(real.id)) render();
        syncWizardChoices();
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
      wizardOpener = document.activeElement;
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
      wizardStep = 1;
      renderWizardStep();
      if (!wizardOverlay.classList.contains('open')) beginGroup('Setup wizard');
      wizardOverlay.classList.add('open');
      hideUndoToast(); // the toast floats above the wizard, and its Undo is ignored while a modal is open
    });
    document.getElementById('wizardNextBtn').addEventListener('click', () => {
      wizardStep = Math.min(wizardSteps.length, wizardStep + 1);
      renderWizardStep();
    });
    document.getElementById('wizardBackBtn').addEventListener('click', () => {
      wizardStep = Math.max(1, wizardStep - 1);
      renderWizardStep();
    });
  }
  export function wireWizardDismiss() {
    wizardOverlay.addEventListener('click', (e) => {
      if (e.target === wizardOverlay) closeWizard();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) closeWizard();
    });
    // Visible on every wizard step (unlike wizardBackBtn/wizardNextBtn/
    // wizardCloseBtn, which the wizardStep hidden-toggling logic above
    // governs) — does exactly what Escape/outside-click already do.
    document.getElementById('wizardXBtn').addEventListener('click', () => {
      closeWizard();
    });
  }
  export function wireWizardClose() {
    document.getElementById('wizardCloseBtn').addEventListener('click', () => {
      closeWizard();
      // "What's visible after the wizard is done" should be the plan itself,
      // not the input form they just finished with — on mobile, that means
      // landing on the Dashboard tab (harmless to call on desktop too, where
      // setMobileView has no visible effect; see the CSS note above).
      setMobileView('dashboard');
      // The guidance card is where the goals just chosen take effect (shown now even if the wizard changed nothing: it
      // is hidden while the example card shows).
      dismissFirstRunBanner();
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
