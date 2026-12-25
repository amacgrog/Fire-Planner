// Loading a saved plan and the first-run banner

import { assignMode, state } from '../../core/store.js';
import { checkStateWrites, onHistoryChange, swapState } from '../../core/edits.js';
import { compact } from '../../core/format/numbers.js';
import { RESET_LABEL } from './reset-plan.js';
import { scenarioSnapshot } from './market-scenario-snapshot.js';
import { showPlanNote } from './plan-note.js';
import { movePreview } from './move-preview-snapshot.js';
import { legacyStorageKey, storage, storageKey } from './storage.js';
import { syncPanelMaxHeight } from '../layout/layout-metrics.js';
import { normalizeState } from '#country/ui/seam-normalizeState';

  // Whether a real, previously-saved plan was found in this browser at
  // boot — used below to skip showing the first-run banner (there's
  // nothing "first-run" about a returning visitor whose numbers just
  // loaded back in).
  export let hadSavedState = false;
  // What the saved plan held that could not be read (normalizeState's `problems`), said once the page is wired (wireFirstRunBanner).
  const bootProblems = [];
  // Whether it's OK to actually persist `state` yet. Starts equal to
  // `hadSavedState` (a returning visitor's data is already "personalized")
  // and flips to true the moment `dismissFirstRunBanner()` runs for real —
  // i.e. the same signals that mean this isn't the generic example data
  // anymore (a real sidebar edit, opening the wizard, or importing a
  // scenario). Without this guard, `setMode(mode)` at boot would call
  // `saveInputs()` unconditionally, silently writing the untouched generic
  // example data to storage within a couple hundred milliseconds of every
  // first visit — which would then make the *next* reload look like a
  // returning visitor with "real" data, hiding the first-run banner for
  // someone who never actually entered anything.
  export let hasPersonalizedData;
  // Unsubscribes the example-mode history listener (wireFirstRunBanner); null when none is subscribed.
  let stopExampleListener = null;
  // First-run banner: the dashboard renders with fully-formed generic
  // default numbers from the moment the page loads, which reads to a
  // brand-new visitor as someone else's finished plan rather than an
  // invitation to enter their own. This banner names that explicitly and
  // points at the two real entry points (the wizard, or importing an
  // exported scenario) rather than leaving the person to notice the
  // sidebar on their own. It dismisses itself the moment its purpose is
  // served — a real edit anywhere in the sidebar, the wizard being opened
  // (intent is clear the moment they click), or a scenario actually
  // imported — rather than needing to be closed by hand. For a *returning*
  // visitor whose real plan was loaded back from this browser's storage at
  // boot, it's skipped entirely (see `hadSavedState` above) rather than
  // needing to be dismissed again on every visit.
  export function dismissFirstRunBanner() {
    document.getElementById('firstRunBanner').hidden = true;
    // Example mode (the guidance card hidden while the example card shows) ends with the banner.
    document.getElementById('workspace')?.classList.remove('example-mode');
    stopExampleListener?.();
    stopExampleListener = null;
    hasPersonalizedData = true;
    syncPanelMaxHeight();
  }
  export function loadSavedState() {
    try {
      storage?.removeItem(legacyStorageKey);
      const saved = JSON.parse(storage?.getItem(storageKey) || 'null');
      if (saved?.state) {
        const loaded = normalizeState(saved.state, { save: true, plan: 'boot', problems: bootProblems });
        // A hand-edited or old save never opens in a market scenario.
        delete loaded.marketScenario;
        swapState(loaded);
        hadSavedState = true;
      }
      if (['real', 'nominal'].includes(saved?.mode)) assignMode(saved.mode);
    } catch {}
    // Sets the baseline at load on the no-saved-plan path too (after a swapState it finds nothing).
    checkStateWrites();
    hasPersonalizedData = hadSavedState;
  }
  // The example household in one line, from the inputs as typed (not dollar-mode values): ", a couple aged 48 and 43
  // earning $100K each, spending $60K a year, both retiring at 55". The same fields exist in both countries.
  export function exampleWho(s) {
    const spend = `spending ${compact(s.spending)} a year`;
    if (s.singlePerson) return `: one person aged ${s.ageA} earning ${compact(s.incomeA)}, ${spend}, retiring at ${s.retireAgeA}`;
    const earn = s.incomeA === s.incomeB ? `${compact(s.incomeA)} each` : `${compact(s.incomeA)} and ${compact(s.incomeB)}`,
      retire = s.retireAgeA === s.retireAgeB ? `both retiring at ${s.retireAgeA}` : `retiring at ${s.retireAgeA} and ${s.retireAgeB}`;
    return `: a couple aged ${s.ageA} and ${s.ageB} earning ${earn}, ${spend}, ${retire}`;
  }
  // The panel's first input or change of a plan field ends example mode; the panel's header (the search box) and the Layout
  // list (a layout choice, not the plan) and the import's file input (which may hold no plan) are not plan fields, so typing or choosing there does not (it would lift the autosave
  // gate and save the untouched example). Not `once`: a search keystroke must not spend the listener. It removes itself on the
  // first event that counts.
  function endExampleOnPanelEdit(e) {
    if (e.target?.closest?.('.panel-title, .field-search-wrap, #layoutList, #importScenarioInput')) return;
    const panel = document.querySelector('.panel');
    panel.removeEventListener('input', endExampleOnPanelEdit, { capture: true });
    panel.removeEventListener('change', endExampleOnPanelEdit, { capture: true });
    dismissFirstRunBanner();
  }
  export function wireFirstRunBanner() {
    if (bootProblems.length) showPlanNote('Part of the plan saved in this browser could not be read.', { problems: bootProblems });
    if (!hasPersonalizedData) {
      document.getElementById('workspace').classList.add('example-mode');
      const who = document.getElementById('firstRunWho');
      if (who) who.textContent = exampleWho(state);
      // Any recorded edit ends example mode (click-only buttons, the tiles' withdrawal-rate box, the MCP tool, a plan's
      // Apply send no input/change to the panel), except Reset: ending it there would lift the autosave gate and save the
      // untouched example. Undo, redo and the history's clear/restore are not edits.
      stopExampleListener = onHistoryChange((ev) => {
        if (ev.kind === 'record' && ev.label !== RESET_LABEL) dismissFirstRunBanner();
      });
    }
    const panel = document.querySelector('.panel');
    panel.addEventListener('input', endExampleOnPanelEdit, { capture: true });
    panel.addEventListener('change', endExampleOnPanelEdit, { capture: true });
    document.getElementById('firstRunGetStartedBtn').addEventListener('click', () => {
      dismissFirstRunBanner();
      document.getElementById('wizardBtn').click();
    });
    document.getElementById('firstRunImportBtn').addEventListener('click', () => {
      if (scenarioSnapshot || movePreview) return;
      document.getElementById('importScenarioInput').click();
    });
  }
