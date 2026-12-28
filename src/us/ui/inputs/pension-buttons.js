// Wiring for the pension coverage buttons

import { answerInput } from '../../../shared/ui/inputs/answer-input.js';
import { choiceEditLabel } from '../../../shared/ui/inputs/field-edit.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { render } from '../results/render.js';
import { syncControls } from './sync-controls.js';

  function setPensionCoverage(value) {
    answerInput(choiceEditLabel('Pension coverage', 'pensionCoverage', { none: 'pensionNoneBtn', a: 'pensionABtn', b: 'pensionBBtn', both: 'pensionBothBtn' }), ['pensionCoverage'], (s) => {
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
