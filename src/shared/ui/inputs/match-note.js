// Writes the employer match in dollars under its boxes, in the sidebar and the setup

import { LEFT_OUT_ITEMS } from '../../core/inputs/setup-common-items.js';
import { isOpenKey } from '../../core/inputs/setup-record.js';
import { matchText } from '../../core/format/match-text.js';
import { state } from '../../core/store.js';
import { yearlyMatch } from '#country/core/seam-yearlySaving';

  // Part of render(): the setup's boxes write through the sidebar's, so both follow it.
  export function renderMatchNotes() {
    for (const p of ['A', 'B']) {
      const key = 'match' + p,
        pays = LEFT_OUT_ITEMS.find((item) => item.id === key).applies(state, (k) => isOpenKey(state, k)) && !isOpenKey(state, 'income' + p),
        { text, warn } = pays ? matchText(state[key], yearlyMatch(state, p)) : { text: '', warn: false };
      for (const box of [document.getElementById(key), document.querySelector(`[data-wizard-mirror="${key}"]`)]) writeNote(box, text, warn);
    }
  }
  function writeNote(box, text, warn) {
    let note = box.parentNode.querySelector(':scope > .match-amount');
    if (text === '') return note?.remove();
    if (!note) {
      note = document.createElement('small');
      note.className = 'match-amount';
      note.setAttribute('role', 'status');
      box.insertAdjacentElement('afterend', note);
    }
    if (note.textContent !== text) note.textContent = text;
    note.classList.toggle('warn', warn);
  }
