// What this country adds to the line about income left out, the question about a pension before a found plan is applied, and what the rule-of-thumb nest egg leaves out

import { LEFT_OUT_ITEMS } from '../../../shared/core/inputs/setup-common-items.js';
import { leftOutItems, pensionLeftOutFor } from '../../../shared/core/inputs/setup-record.js';
import { state } from '../../../shared/core/store.js';
import { revealField } from '../../../shared/ui/inputs/reveal-field.js';
import { controlFor, giveNone } from '../../../shared/ui/plans/setup-panel.js';

  export const LEFT_OUT_NOTE = ' GIS and the other benefits that depend on income may show too high.';

  // GIS decides much of what the searches find, and a pension takes most of it away: with pensions left out, `note` asks first, and "None"
  // goes on with `apply`. True when it asked.
  export function askPensionFirst(note, apply) {
    if (!leftOutItems(state).some((item) => item.id === 'pension')) return false;
    const make = (text, run) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-card';
      btn.textContent = text;
      btn.addEventListener('click', run);
      return btn;
    };
    const other = pensionLeftOutFor(state);
    const none = make(other === null ? 'No pension: apply' : `No pension for Partner ${other}: apply`, () => {
      giveNone(LEFT_OUT_ITEMS.find((item) => item.id === 'pension'));
      apply();
      note.setAttribute('tabindex', '-1');
      note.focus({ preventScroll: true });
    });
    note.replaceChildren(other === null ? 'You left out pensions, and GIS depends on them. ' : `You left out Partner ${other}'s pension, and GIS depends on it. `, none, ' ', make('Add a pension', () => revealField(controlFor('pensionCoverage'))));
    none.focus();
    return true;
  }
  // What the rule-of-thumb nest egg does not count, for its tile: the part a closed tile on the phone shows, and the rest.
  export const NEST_EGG_LEAVES_OUT = ['Leaves out CPP and OAS', ', plus pensions; the verdict counts them'];
