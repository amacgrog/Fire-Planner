// Wiring for the contribution type buttons (401(k) and IRA)

import { applyEdit } from '../../../shared/core/edits.js';
import { choiceEditLabel } from '../../../shared/ui/inputs/field-edit.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { render } from '../results/render.js';
import { syncControls } from './sync-controls.js';

  const NAMES = { incomeKind: 'income type', k401Type: '401(k)', iraType: 'IRA' };
  // The two button ids of a key, by value.
  function idsFor(key) {
    const p = key.slice(-1), base = key.slice(0, -1);
    if (base === 'incomeKind') return { wages: 'incomeKind' + p + 'WagesBtn', self: 'incomeKind' + p + 'SelfBtn' };
    const b = base === 'k401Type' ? 'k401' : 'ira';
    return { traditional: b + 'TraditionalBtn' + p, roth: b + 'RothBtn' + p };
  }
  function setContributionType(key, value) {
    const name = 'Partner ' + key.slice(-1) + ' ' + NAMES[key.slice(0, -1)];
    applyEdit(choiceEditLabel(name, key, idsFor(key)), (s) => {
      s[key] = value;
    });
    syncControls();
    render();
    saveInputs();
  }
  export function wireContributionButtons() {
    for (const [id, key, value] of [['incomeKindAWagesBtn', 'incomeKindA', 'wages'], ['incomeKindASelfBtn', 'incomeKindA', 'self'], ['incomeKindBWagesBtn', 'incomeKindB', 'wages'], ['incomeKindBSelfBtn', 'incomeKindB', 'self']])
      document.getElementById(id).addEventListener('click', () => setContributionType(key, value));
    for (const p of ['A', 'B'])
      for (const [base, key] of [['k401', 'k401Type'], ['ira', 'iraType']]) {
        document.getElementById(base + 'TraditionalBtn' + p).addEventListener('click', () => setContributionType(key + p, 'traditional'));
        document.getElementById(base + 'RothBtn' + p).addEventListener('click', () => setContributionType(key + p, 'roth'));
      }
  }
