// "See an example": a finished invented household to look at and try things on, with the person's own plan set aside

import { cloneState } from '../../core/analysis/scenario-helpers.js';
import { restoreHistory, stashHistory, swapState } from '../../core/edits.js';
import { assignLogScale, logScale } from '../../core/chart-prefs.js';
import { mode, state } from '../../core/store.js';
import { setMode } from '../charts/chart-view-mode.js';
import { syncContributionControls } from '../inputs/sync-contribution-controls.js';
import { setMobileView } from '../layout/mobile-view.js';
import { syncPanelMaxHeight } from '../layout/layout-metrics.js';
import { flushRender } from '../results/render-scheduler.js';
import { saveInputs } from './autosave.js';
import { assignExampleVisit, EXAMPLE_LOCK, exampleVisit } from './example-snapshot.js';
import { scenarioSnapshot } from './market-scenario-snapshot.js';
import { movePreview } from './move-preview-snapshot.js';
import { hidePlanNote, showPlanNote } from './plan-note.js';
import { renderScenarioList } from './scenarios.js';
import { isUntouched } from './start-plan.js';
import { exampleHousehold } from '#country/ui/seam-exampleHousehold';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  const $ = (id) => document.getElementById(id);

  function showMode() {
    const on = exampleVisit !== null;
    $('workspace').classList.toggle('example-mode', on);
    $('exampleBanner').hidden = !on;
    $('exampleBtn').hidden = on;
    // Starting over here would clear the person's own plan, not the example.
    $('resetBtn').disabled = on;
    $('resetBtn').title = on ? EXAMPLE_LOCK : '';
    if (on) $('exampleBackBtn').textContent = isUntouched(exampleVisit.real) ? 'Enter your numbers' : 'Back to my plan';
    syncControls();
    syncContributionControls();
    render();
    renderScenarioList();
    syncPanelMaxHeight();
    saveInputs();
  }
  // Returns false, and changes nothing, while another temporary view of the plan is on.
  export function enterExample() {
    if (exampleVisit) return false;
    if (scenarioSnapshot || movePreview) {
      showPlanNote(movePreview ? 'Keep or revert the change you are previewing first, then see the example.' : 'Revert the market scenario first, then see the example.');
      return false;
    }
    flushRender();
    hidePlanNote();
    const real = cloneState(state);
    assignExampleVisit({ real, history: stashHistory(), mode, logScale });
    swapState(exampleHousehold());
    showMode();
    setMobileView('dashboard');
    window.scrollTo({ top: 0 });
    $('exampleBannerText').focus({ preventScroll: true });
    return true;
  }
  export function leaveExample() {
    if (!exampleVisit) return false;
    flushRender();
    const { real, history, mode: shownMode, logScale: shownLog } = exampleVisit;
    swapState(real);
    restoreHistory(history);
    assignExampleVisit(null);
    assignLogScale(shownLog);
    $('logScaleToggle').checked = shownLog;
    if (mode !== shownMode) setMode(shownMode);
    showMode();
    return true;
  }
  // The banner's button, and Get started while the example shows: back to the person's plan, and on to the setup when it is blank.
  // The setup never runs on the example, where what is typed is thrown away.
  export function leaveForSetup() {
    const blank = isUntouched(exampleVisit.real);
    leaveExample();
    setMobileView('dashboard');
    if (blank) $('wizardBtn').click();
    else $('wizardBtn').focus({ preventScroll: true });
  }
  export function wireExampleMode() {
    $('exampleBackBtn').addEventListener('click', leaveForSetup);
    $('exampleBtn').addEventListener('click', enterExample);
    $('setupExampleBtn').addEventListener('click', enterExample);
  }
