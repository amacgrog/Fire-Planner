// The choice between a share of the limit and the way people know it (a percent of pay, dollars a year), for each contribution

import { applyEdit } from '../../core/edits.js';
import { savings, setTheirWay } from '../../core/inputs/saving-kind.js';
import { isOpenKey, isTracked, reopenKeys } from '../../core/inputs/setup-record.js';
import { state } from '../../core/store.js';
import { choiceEditLabel, fieldName } from './field-edit.js';
import { saveInputs } from '../plans/autosave.js';
import { savingNow } from '#country/core/seam-yearlySaving';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  const $ = (id) => document.getElementById(id);
  const catchUpKey = (saving) => (saving.main.startsWith('k401') ? 'catchupPct' + saving.partner : null);

  // Which button is pressed and which box shows; part of every sync of the controls.
  export function syncSavingKinds() {
    for (const saving of savings()) {
      const theirs = setTheirWay(state, saving),
        out = saving.partner === 'B' && !!state.singlePerson,
        catchUp = catchUpKey(saving);
      for (const [id, on] of [[saving.mode + 'LimitBtn', !theirs], [saving.mode + 'OwnBtn', theirs]]) {
        $(id).classList.toggle('active', on);
        $(id).setAttribute('aria-checked', String(on));
      }
      $(saving.main + 'Field').hidden = out || theirs;
      $(saving.key + 'Field').hidden = out || !theirs;
      if (catchUp !== null) $(catchUp + 'Field').hidden = out || theirs; // a percent of pay runs on into the catch-up by itself
    }
  }

  // The other way of saying the same amount: the value is worked out so that this year's dollars stay about as they are. An unanswered
  // question stays one.
  function convert(s, saving, toTheirs) {
    // Read before the way is changed: `s` is the state itself. A pay of 0 (all of it from later raises or other jobs) is worked out at 100,000.
    const income = 'income' + saving.partner,
      pay = s[income] > 0 ? s[income] : 100000,
      { amount, most } = savingNow({ ...s, [income]: pay }, saving.main);
    s[saving.mode] = toTheirs ? saving.kind : 'limit';
    if (isOpenKey(s, saving.main)) return;
    // Without the pay there are no dollars to keep, so the question is asked again.
    if (isTracked(s) && isOpenKey(s, income)) return reopenKeys(s, [saving.main]);
    if (!(most > 0)) return;
    if (toTheirs) s[saving.key] = saving.kind === 'pay' ? Math.min(100, Math.round((amount / pay) * 1000) / 10) : Math.round(amount);
    else {
      s[saving.main] = Math.min(100, Math.round((amount / most) * 100));
      if (catchUpKey(saving) !== null) s[catchUpKey(saving)] = s[saving.main];
    }
  }
  export function wireSavingKinds() {
    for (const saving of savings())
      for (const [id, toTheirs] of [[saving.mode + 'LimitBtn', false], [saving.mode + 'OwnBtn', true]])
        $(id).addEventListener('click', () => {
          if (setTheirWay(state, saving) === toTheirs) return;
          applyEdit(choiceEditLabel(fieldName(saving.main), saving.mode, { limit: saving.mode + 'LimitBtn', [saving.kind]: saving.mode + 'OwnBtn' }), (s) => convert(s, saving, toTheirs));
          syncControls();
          render();
          saveInputs();
        });
  }
