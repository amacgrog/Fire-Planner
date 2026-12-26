// Wiring for the federal tax-rate what-if: the preset / remove button and the start year's clamp (feedback C2; both planners)

import { state } from '../../core/store.js';
import { applyEdit } from '../../core/edits.js';
import { fieldEditLabel } from './field-edit.js';
import { saveInputs } from '../plans/autosave.js';
import { dismissFirstRunBanner } from '../plans/saved-plan.js';
import { FED_RATE_PRESET_PCT, FED_RATE_PRESET_YEAR, fedRateYear } from '../../core/inputs/fed-rate-change.js';
import { defaults } from '#country/core/seam-defaults';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  // B2's toggle: with no change it sets the preset's percent and year (the gains box is left as it is); with any change on (from
  // it, typed, loaded or MCP; negative too) it sets the percent back to 0 and leaves the year. syncControls draws its label and
  // note. Each click takes an undo entry first and dismisses the first-run banner itself (a click is neither `input` nor `change`).
  function toggleRatePreset() {
    const removing = state.fedRateChangePct !== 0;
    applyEdit(removing ? 'Removed the federal rate change' : 'Applied the federal rate rise', (s) => {
      if (removing) {
        s.fedRateChangePct = 0;
      } else {
        s.fedRateChangePct = FED_RATE_PRESET_PCT;
        s.fedRateChangeYear = FED_RATE_PRESET_YEAR;
      }
    }, { toast: true });
    dismissFirstRunBanner();
    syncControls();
    render();
    saveInputs();
  }
  // The start year is rounded up and kept in range once the box is left (normalizeState's rule); a blank box is the default.
  // A capture listener, so it runs before the field listener's `change`, whose flushRender then draws the settled year once.
  // (Canada's CPP and OAS cut year has the same rule.)
  export function wireStartYear(key) {
    document.getElementById(key).addEventListener('change', (e) => {
      const v = e.target.value.trim() === '' ? defaults[key] : fedRateYear(state[key], defaults[key]);
      if (v === state[key] && e.target.value === String(v)) return;
      applyEdit(fieldEditLabel({ key }), (s) => {
        s[key] = v;
      }, { merge: 'field:' + key });
      syncControls();
      saveInputs();
    }, true);
  }
  export function wireFedRateChangeButton() {
    document.getElementById('fedRateChangeBtn').addEventListener('click', toggleRatePreset);
    wireStartYear('fedRateChangeYear');
  }
