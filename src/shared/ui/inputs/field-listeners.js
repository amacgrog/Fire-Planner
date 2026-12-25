// Input listeners for the registered sidebar fields

import { parseMoney } from '../../core/format/money-text.js';
import { isDomWired } from '../../core/inputs/dyn-fields.js';
import { wholeAge } from '../../core/inputs/clamps.js';
import { state } from '../../core/store.js';
import { applyEdit, closeEdit } from '../../core/edits.js';
import { FIELD_LIMITS } from '../../core/inputs/field-limits.js';
import { moneyText } from '../../core/format/money-text.js';
import { fieldEditLabel } from './field-edit.js';
import { held, settle } from './field-note.js';
import { saveInputs } from '../plans/autosave.js';
import { syncFieldOut } from './field-dom-sync.js';
import { syncContributionControls } from './sync-contribution-controls.js';
import { flushRender, scheduleRender } from '../results/render-scheduler.js';
import { CHOICE_ESTIMATE_IDS } from '#country/core/seam-GUIDANCE_FIELDS';
import { FIELDS } from '#country/ui/seam-FIELDS';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  const syncFns = { controls: () => syncControls(), contrib: () => syncContributionControls() };
  export function wireFieldListeners() {
    FIELDS.filter((field) => field.type === 'number').forEach((field) => {
      const id = field.key;
      const limit = FIELD_LIMITS[id];
      document.getElementById(id).addEventListener('input', (e) => {
        // Text that cannot be used (empty, out of range) leaves the plan at the value before this edit; leaving the box says so.
        const refused = held(e.target, limit, state[id]);
        if (refused && state[id] === refused.before) return;
        const value = refused ? refused.before : Number(
          e.target.classList.contains('money') ? parseMoney(e.target.value) : e.target.value,
        ) || 0;
        applyEdit(fieldEditLabel(field), (s) => {
          // A whole age field (`int`) holds the nearest whole age; the box is rewritten on `change` (or by syncControls for `resync`).
          s[id] = field.int ? wholeAge(value) : value;
          // A real edit un-dismisses a previously-dismissed "estimated" badge,
          // regardless of what the new value is (even if it round-trips back to
          // the default) — see the "estimated field badges" note in CLAUDE.md.
          const dismissedIdx = s.dismissedEstimates.indexOf(id);
          if (dismissedIdx !== -1) s.dismissedEstimates.splice(dismissedIdx, 1);
          if (field.onInput) field.onInput(s);
        }, { merge: 'field:' + id });
        if (field.inlineOut) syncFieldOut(field);
        if (field.resync) syncControls();
        scheduleRender(e.target);
        saveInputs();
        if (field.syncAfter === 'contrib') syncContributionControls();
      });
      // A released slider or a committed text field draws the pending passes now.
      document.getElementById(id).addEventListener('change', (e) => {
        settle(e.target, () => (e.target.classList.contains('money') ? moneyText(state[id]) : String(state[id])));
        // An emptied box counts as 0, and shows it.
        if (e.target.type !== 'range' && String(e.target.value).trim() === '') e.target.value = e.target.classList.contains('money') ? moneyText(state[id]) : String(state[id]);
        // A whole age field's box shows the value held (54.5 typed reads 55).
        if (field.int && String(e.target.value).trim() !== '' && Number(e.target.value) !== state[id]) e.target.value = String(state[id]);
        closeEdit('field:' + id);
        flushRender();
      });
      // A box left with a typed value that was never committed (typed back to the old value) closes its entry here.
      document.getElementById(id).addEventListener('blur', (e) => {
        settle(e.target, () => (e.target.classList.contains('money') ? moneyText(state[id]) : String(state[id])));
        closeEdit('field:' + id);
      });
    });
    FIELDS.filter(isDomWired).forEach((field) => {
      document.getElementById(field.key).addEventListener('change', (e) => {
        const value =
          field.type === 'bool' ? e.target.checked : field.valueAs === 'number' ? Number(e.target.value) : e.target.value;
        applyEdit(fieldEditLabel(field), (s) => {
          s[field.key] = value;
          // A choice field that can be flagged as estimated (a state or province) is un-dismissed by an edit, as a number is.
          if (CHOICE_ESTIMATE_IDS.includes(field.key)) {
            const dismissedIdx = s.dismissedEstimates.indexOf(field.key);
            if (dismissedIdx !== -1) s.dismissedEstimates.splice(dismissedIdx, 1);
          }
          if (field.onChange) field.onChange(s);
        });
        field.resync.forEach((name) => syncFns[name]());
        render();
        saveInputs();
      });
    });
  }
