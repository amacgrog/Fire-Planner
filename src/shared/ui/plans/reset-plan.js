// Wires the reset button

import { assignLogScale } from '../../core/chart-prefs.js';
import { assignMode } from '../../core/store.js';
import { applyEdit, replaceState } from '../../core/edits.js';
import { setMcPathCount } from '../charts/chart-toolbar.js';
import { setChartView, setMode } from '../charts/chart-view-mode.js';
import { syncContributionControls } from '../inputs/sync-contribution-controls.js';
import { revertMarketScenario } from './market-scenario-mode.js';
import { revertMove } from './move-preview.js';
import { defaults } from '#country/core/seam-defaults';
import { syncControls } from '#country/ui/seam-syncControls';

  // The Reset entry's label: the first-run banner's history listener (saved-plan.js) tells a Reset from a real edit by it.
  export const RESET_LABEL = 'Reset to example data';
  export function wireResetButton() {
    document.getElementById('resetBtn').addEventListener('click', () => {
      if (
        !confirm(
          "Reset all inputs to the generic example data? This replaces what's saved in this browser. You can undo it from the Undo menu until you reload the page.",
        )
      )
        return;
      revertMove();
      revertMarketScenario();
      applyEdit(RESET_LABEL, () => {
        replaceState(null, {
          ...defaults,
          loans: defaults.loans.map((l) => ({ ...l })),
          spendingTiers: defaults.spendingTiers.map((t) => ({ ...t })),
          incomeSources: defaults.incomeSources.map((t) => ({ ...t })),
          oneTimeIncome: defaults.oneTimeIncome.map((t) => ({ ...t })),
          extraExpenses: defaults.extraExpenses.map((t) => ({ ...t })),
          lumpExpenses: defaults.lumpExpenses.map((t) => ({ ...t })),
          children: defaults.children.map((t) => ({ ...t })),
          ...(defaults.incomeChanges ? { incomeChanges: defaults.incomeChanges.map((t) => ({ ...t })) } : {}),
          ...(defaults.otherAssets ? { otherAssets: defaults.otherAssets.map((t) => ({ ...t })) } : {}),
          ...(defaults.medicalChanges ? { medicalChanges: defaults.medicalChanges.map((t) => ({ ...t })) } : {}),
        });
        assignMode('real');
        assignLogScale(false);
      }, { toast: true });
      document.getElementById('logScaleToggle').checked = false;
      setMcPathCount(1000);
      syncControls();
      syncContributionControls();
      setMode('real');
      setChartView('3yr');
    });
  }
