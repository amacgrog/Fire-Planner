// Wiring for the bond reserve start buttons (build before retirement / start with it held)

import { applyEdit } from '../../core/edits.js';
import { choiceEditLabel } from './field-edit.js';
import { saveInputs } from '../plans/autosave.js';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

function setBondStart(value) {
  applyEdit(choiceEditLabel('Bond reserve start', 'bondStart', { build: 'bondBuildBtn', held: 'bondHeldBtn' }), (s) => {
    s.bondStart = value;
  });
  syncControls();
  render();
  saveInputs();
}

export function wireBondStartButtons() {
  document.getElementById('bondBuildBtn').addEventListener('click', () => setBondStart('build'));
  document.getElementById('bondHeldBtn').addEventListener('click', () => setBondStart('held'));
}
