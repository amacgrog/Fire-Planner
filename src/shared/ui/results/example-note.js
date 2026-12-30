// The line under the verdict naming the example's values still in the plan, with its two buttons

import { applyEdit } from '../../core/edits.js';
import { exampleLeft } from '../../core/inputs/example-values.js';
import { isTracked } from '../../core/inputs/setup-record.js';
import { state } from '../../core/store.js';
import { rentOnlyCompared } from '../inputs/rent-box.js';
import { saveInputs } from '../plans/autosave.js';
import { openWizardAt } from '../wizard.js';
import { render } from '#country/ui/seam-render';

  // A field the plan does not read now (partner B of a single plan, the rent of an owner) sits under a [hidden] element, or is there only to
  // compare with.
  const applies = (id) => {
    const el = document.getElementById(id);
    return !!el && !el.closest('[hidden]') && !(id === 'rent' && rentOnlyCompared(state));
  };
  // Hidden with nothing left; CSS hides it in example mode, where the banner says it of the whole plan.
  export function paintExampleNote() {
    const el = document.getElementById('planVerdictExamples');
    if (!el) return;
    const left = isTracked(state) ? [] : exampleLeft(state, applies);
    el.hidden = left.length === 0;
    document.getElementById('exampleLeft').textContent = left.map((g) => g.label).join(', ');
  }
  export function wireExampleNote() {
    document.getElementById('exampleEnterBtn').addEventListener('click', () => {
      const left = exampleLeft(state, applies);
      if (left.length) openWizardAt(left[0].ids[0]);
    });
    document.getElementById('exampleRightBtn').addEventListener('click', () => {
      const ids = exampleLeft(state, applies).flatMap((g) => g.ids);
      if (!ids.length) return;
      applyEdit('Confirmed the example values', (s) => {
        s.dismissedEstimates.push(...ids);
      });
      saveInputs();
      render();
    });
  }
