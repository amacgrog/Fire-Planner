// Saved scenarios: wires the save, load, compare and import controls

import { escapeHtml } from '../../core/format/numbers.js';
import { readPlanFile } from '../../core/inputs/plan-file.js';
import { cloneState } from '../../core/analysis/scenario-helpers.js';
import { assignScenarios, compareIds, scenarios, state } from '../../core/store.js';
import { replaceState } from '../../core/edits.js';
import { saveInputs } from './autosave.js';
import { scenarioSnapshot } from './market-scenario-snapshot.js';
import { movePreview } from './move-preview-snapshot.js';
import { isReady } from '../../core/inputs/setup-record.js';
import { notReadyText, planReady } from './plan-ready.js';
import { EXAMPLE_LOCK, exampleVisit } from './example-snapshot.js';
import { isUntouched } from './start-plan.js';
import { showPlanNote } from './plan-note.js';
import { renderScenarioComparison } from './scenario-comparison.js';
import { exportAllScenarios, exportScenario } from './scenario-export.js';
import { SCENARIO_SCHEMA_VERSION } from './storage.js';
import { syncContributionControls } from '../inputs/sync-contribution-controls.js';
import { defaults } from '#country/core/seam-defaults';
import { normalizeState } from '#country/ui/seam-normalizeState';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  function saveScenario() {
    if (scenarioSnapshot || movePreview || exampleVisit || !planReady()) return;
    const nameInput = document.getElementById('scenarioName'),
      name = (nameInput.value || '').trim() || `Scenario ${scenarios.length + 1}`;
    scenarios.push({
      id: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name,
      savedAt: new Date().toISOString(),
      schemaVersion: SCENARIO_SCHEMA_VERSION,
      state: withoutMarketScenario(cloneState(state)),
    });
    nameInput.value = '';
    renderScenarioList();
    renderScenarioComparison();
  }
  // Saved scenarios never carry a market scenario (it is a temporary mode, not part of a plan).
  function withoutMarketScenario(s) {
    delete s.marketScenario;
    return s;
  }
  function loadScenario(id) {
    if (scenarioSnapshot || movePreview || exampleVisit) return;
    const sc = scenarios.find((s) => s.id === id);
    if (!sc) return;
    replaceState(`Loaded "${sc.name || 'scenario'}"`, withoutMarketScenario(normalizeState(sc.state, { save: true, plan: 'load' })), { toast: true });
    // For what a module keeps about the person without it being in the plan (benefit-best-years.js).
    document.dispatchEvent(new CustomEvent('plan-loaded'));
    syncControls();
    syncContributionControls();
    render();
    saveInputs();
  }
  function deleteScenario(id) {
    assignScenarios(scenarios.filter((s) => s.id !== id));
    compareIds.delete(id);
    renderScenarioList();
    renderScenarioComparison();
  }
  // Reads a plan file into the list. On a plan with nothing entered its first plan is opened too, with
  // Undo; otherwise the note offers to open it. A file that is not a plan changes nothing.
  function importScenarioFile(file) {
    if (scenarioSnapshot || movePreview || exampleVisit) return;
    const reader = new FileReader();
    reader.onerror = () => showPlanNote('That file could not be read. Nothing changed.', { tone: 'bad' });
    reader.onload = () => {
      const read = readPlanFile(String(reader.result), defaults);
      if (read.error) return showPlanNote(`${read.error} Nothing changed.`, { tone: 'bad' });
      const added = read.plans.map((plan) => {
        const problems = [];
        const sc = {
          id: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: plan.name,
          savedAt: plan.savedAt || new Date().toISOString(),
          schemaVersion: SCENARIO_SCHEMA_VERSION,
          state: withoutMarketScenario(normalizeState(plan.state, { save: true, problems })),
        };
        scenarios.push(sc);
        return { sc, problems };
      });
      renderScenarioList();
      renderScenarioComparison();
      const [{ sc, problems }] = added,
        rest = added.length - 1,
        others = rest > 0 ? ` ${rest} more ${rest === 1 ? 'is' : 'are'} in the Scenarios list.` : '';
      if (isUntouched(state)) {
        loadScenario(sc.id);
        showPlanNote(`Opened "${sc.name}" from your file.${others}`, { problems });
      } else {
        showPlanNote(rest > 0 ? `Added ${added.length} plans to the Scenarios list.` : `Added "${sc.name}" to the Scenarios list. The plan on screen is unchanged.`, {
          problems: added.flatMap((x) => x.problems),
          action: rest > 0 ? null : { label: 'Open it', run: () => loadScenario(sc.id) },
        });
      }
    };
    reader.readAsText(file);
  }
  export function renderScenarioList() {
    const list = document.getElementById('scenarioList');
    const locked = !!(scenarioSnapshot || movePreview || exampleVisit);
    document.getElementById('exportAllScenariosBtn').hidden = scenarios.length === 0;
    for (const id of ['saveScenarioBtn', 'importScenarioBtn', 'exportAllScenariosBtn'])
      document.getElementById(id).disabled = locked;
    const unfinished = !planReady();
    if (unfinished) document.getElementById('saveScenarioBtn').disabled = true;
    const note = document.getElementById('scenarioLockNote');
    if (note) {
      note.hidden = !locked && !unfinished;
      note.textContent = !locked
        ? unfinished ? notReadyText('it can be saved as a scenario or compared') : ''
        : exampleVisit
        ? EXAMPLE_LOCK
        : movePreview
        ? 'Keep or revert the change you are previewing to save or load scenarios.'
        : 'Revert the market scenario first';
    }
    if (!scenarios.length) {
      list.innerHTML = '<p class="range-note">No saved scenarios yet.</p>';
      return;
    }
    list.innerHTML = scenarios
      .map(
        (sc) =>
          `<div style="display:flex;align-items:center;gap:6px;border-top:1px solid var(--group-line);padding:7px 0;font-size:.8rem"><label style="display:flex;align-items:center;gap:6px;flex:1;min-width:0;cursor:pointer"><input type="checkbox" data-compare="${sc.id}" ${compareIds.has(sc.id) ? 'checked' : ''}${isReady(sc.state) ? '' : ' disabled title="This plan still needs answers"'}><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escapeHtml(sc.name)}">${escapeHtml(sc.name)}</span></label><button type="button" class="btn-card" data-load="${sc.id}" style="padding:4px 8px">Load</button><button type="button" class="btn-card" data-export="${sc.id}" style="padding:4px 8px">Export</button><button type="button" class="btn-card" data-delete="${sc.id}" style="padding:4px 8px">Delete</button></div>`,
      )
      .join('');
    if (locked)
      list
        .querySelectorAll('[data-load], [data-export]')
        .forEach((el) => {
          el.disabled = true;
        });
    list.querySelectorAll('[data-compare]').forEach((el) =>
      el.addEventListener('change', (e) => {
        const id = e.target.getAttribute('data-compare');
        if (e.target.checked) compareIds.add(id);
        else compareIds.delete(id);
        renderScenarioComparison();
      }),
    );
    list
      .querySelectorAll('[data-load]')
      .forEach((el) =>
        el.addEventListener('click', (e) => loadScenario(e.target.getAttribute('data-load'))),
      );
    list
      .querySelectorAll('[data-export]')
      .forEach((el) =>
        el.addEventListener('click', (e) => exportScenario(e.target.getAttribute('data-export'))),
      );
    list.querySelectorAll('[data-delete]').forEach((el) =>
      el.addEventListener('click', (e) => {
        const id = e.target.getAttribute('data-delete'),
          target = scenarios.find((s) => s.id === id);
        if (
          confirm(
            `Delete scenario "${target ? target.name : 'this scenario'}"? This can't be undone (export it first if you want to keep it).`,
          )
        )
          deleteScenario(id);
      }),
    );
  }
  export function wireScenarios() {
    document.getElementById('saveScenarioBtn').addEventListener('click', saveScenario);
    document.getElementById('scenarioName').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveScenario();
      }
    });
    document
      .getElementById('importScenarioBtn')
      .addEventListener('click', () => document.getElementById('importScenarioInput').click());
    document.getElementById('importScenarioInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) importScenarioFile(f);
      e.target.value = '';
    });
    document.getElementById('exportAllScenariosBtn').addEventListener('click', exportAllScenarios);
    renderScenarioList();
  }
