// Wires the reset button

import { assignLogScale } from '../../core/chart-prefs.js';
import { assignMode } from '../../core/store.js';
import { applyEdit, replaceState } from '../../core/edits.js';
import { setMcPathCount } from '../charts/chart-toolbar.js';
import { setChartView, setMode } from '../charts/chart-view-mode.js';
import { syncContributionControls } from '../inputs/sync-contribution-controls.js';
import { forgetSetupStep } from '../wizard.js';
import { claimStoredPlan, saveInputs } from './autosave.js';
import { exampleVisit } from './example-snapshot.js';
import { revertMarketScenario } from './market-scenario-mode.js';
import { revertMove } from './move-preview.js';
import { startPlan } from './start-plan.js';
import { syncControls } from '#country/ui/seam-syncControls';

  export function wireResetButton() {
    document.getElementById('resetBtn').addEventListener('click', () => {
      if (exampleVisit) return;
      if (
        !confirm(
          "Start over with a blank plan? This clears everything you entered, and what's saved in this browser. You can undo it from the Undo menu until you reload the page.",
        )
      )
        return;
      forgetSetupStep();
      revertMove();
      revertMarketScenario();
      applyEdit('Started over with a blank plan', () => {
        replaceState(null, startPlan());
        assignMode('real');
        assignLogScale(false);
      }, { toast: true });
      document.getElementById('logScaleToggle').checked = false;
      setMcPathCount(1000);
      syncControls();
      syncContributionControls();
      setMode('real');
      setChartView('3yr');
      claimStoredPlan(); // another tab may have saved since
      saveInputs();
    });
  }
