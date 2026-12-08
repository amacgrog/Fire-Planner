// Wiring for the pension coverage buttons

import { applyEdit } from '../../../shared/core/edits.js';
import { choiceEditLabel } from '../../../shared/ui/inputs/field-edit.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { render } from '../results/render.js';
import { syncControls } from './sync-controls.js';

  function setPensionCoverage(value) {
    applyEdit(choiceEditLabel('Pension coverage', 'pensionCoverage', { none: 'pensionNoneBtn', a: 'pensionABtn', b: 'pensionBBtn', both: 'pensionBothBtn' }), (s) => {
      s.pensionCoverage = value;
    });
    syncControls();
    render();
    saveInputs();
  }
  export function wirePensionButtons() {
    document
      .getElementById('pensionNoneBtn')
      .addEventListener('click', () => setPensionCoverage('none'));
    document.getElementById('pensionABtn').addEventListener('click', () => setPensionCoverage('a'));
    document.getElementById('pensionBBtn').addEventListener('click', () => setPensionCoverage('b'));
    document
      .getElementById('pensionBothBtn')
      .addEventListener('click', () => setPensionCoverage('both'));
  }
