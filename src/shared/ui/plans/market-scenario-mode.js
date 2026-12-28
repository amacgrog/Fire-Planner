// Market scenario mode: Run and Revert

import { cloneState } from '../../core/analysis/scenario-helpers.js';
import { normalizeMarketScenario } from '../../core/inputs/market-scenario.js';
import { state } from '../../core/store.js';
import { restoreHistory, stashHistory, swapState } from '../../core/edits.js';
import { syncContributionControls } from '../inputs/sync-contribution-controls.js';
import { saveInputs } from './autosave.js';
import { assignScenarioHistory, assignScenarioSnapshot, scenarioHistory, scenarioSnapshot } from './market-scenario-snapshot.js';
import { exampleVisit } from './example-snapshot.js';
import { movePreview } from './move-preview-snapshot.js';
import { renderScenarioList } from './scenarios.js';
import { normalizeState } from '#country/ui/seam-normalizeState';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  // Turns a market scenario on: keeps the real settings in the snapshot and runs the scenario on a copy.
  // Returns false (and changes nothing) for an invalid scenario or when one is already on.
  export function runMarketScenario(raw) {
    const ms = normalizeMarketScenario(raw);
    if (!ms || scenarioSnapshot || movePreview || exampleVisit) return false;
    const real = cloneState(state);
    delete real.marketScenario;
    assignScenarioSnapshot(real);
    // The history is stashed while the scenario is on (the stash's 'clear' hides the toast) and comes back on Revert.
    assignScenarioHistory(stashHistory());
    swapState(normalizeState({ ...cloneState(state), marketScenario: ms }));
    render();
    renderScenarioList();
    saveInputs();
    return true;
  }
  // Turns it off: the real settings come back from the snapshot. Returns false when no scenario is on.
  export function revertMarketScenario() {
    if (!scenarioSnapshot) return false;
    swapState(scenarioSnapshot);
    restoreHistory(scenarioHistory);
    assignScenarioHistory(null);
    assignScenarioSnapshot(null);
    syncControls();
    syncContributionControls();
    render();
    renderScenarioList();
    saveInputs();
    return true;
  }
