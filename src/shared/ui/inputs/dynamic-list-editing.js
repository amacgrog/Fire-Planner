// Add, remove and edit handlers for the add-as-you-go lists

import { isOpenKey, reopenKeys } from '../../core/inputs/setup-record.js';
import { moneyText, parseMoney } from '../../core/format/money-text.js';
import { held, settle } from './field-note.js';
import { LIST_MAX } from '../../core/inputs/lists.js';
import { LIST_NAME_MAX } from '../../core/inputs/list-titles.js';
import { listRowLabel } from '../../core/inputs/dyn-fields.js';
import { wholeAge } from '../../core/inputs/clamps.js';
import { state } from '../../core/store.js';
import { closeEdit } from '../../core/edits.js';
import { answerInput } from './answer-input.js';
import { revealField } from './reveal-field.js';
import { listEditLabel } from './field-edit.js';
import { saveInputs } from '../plans/autosave.js';
import { dynApplyVisibility, renderDynList } from './dynamic-lists.js';
import { flushRender, scheduleRender } from '../results/render-scheduler.js';
import { DYN } from '#country/core/seam-DYN';
import { render } from '#country/ui/seam-render';

  export function wireDynamicListEditing() {
    Object.keys(DYN).forEach((name) => {
      const spec = DYN[name],
        container = document.getElementById(spec.container);
      if (!container) return;
      // `spec.linked` (other list names, opt-in): a list whose rows read this one. After an add or a remove it is redrawn; after
      // any other edit it is only refreshed in place (a forced redraw on a `change` would rebuild it while a click lands in it).
      const refreshLinked = () => (spec.linked || []).forEach((other) => DYN[other] && dynApplyVisibility(other));
      const redrawLinked = () => (spec.linked || []).forEach((other) => DYN[other] && renderDynList(other, true));
      let asked = { el: null, open: false };
      // The undo history's merge key of a row box: a typed box's keystrokes (and a name box's `change`) join one entry.
      const mergeKey = (el) => 'list:' + spec.key + ':' + el.dataset.dynI + ':' + el.dataset.dynK;
      // What a box goes back to after a refused text: the value in use, or null (an empty box) for one not given.
      const settleBox = (el) => {
        const f = spec.fields.find((x) => x.key === el.dataset.dynK);
        if (!f || !(f.limit || f.kind === 'money')) return;
        settle(el, () => {
          const value = state[spec.key][Number(el.dataset.dynI)]?.[f.key];
          return f.kind !== 'money' ? String(value ?? '') : value === undefined || value === null ? null : moneyText(value);
        });
      };
      // `typed`: a text or number box's `input` event, which renders through scheduleRender (its `change` flushes).
      const apply = (el, typed) => {
        const i = Number(el.dataset.dynI),
          f = spec.fields.find((x) => x.key === el.dataset.dynK),
          item = state[spec.key][i];
        if (!item || !f) return;
        // The edit goes through the undo history: `fn` holds only the row's writes (and onSet); every DOM step comes after it.
        const label = listEditLabel(spec, i, f, el),
          opts = typed || f.kind === 'text' ? { merge: mergeKey(el) } : {};
        // A name box changes no number, seed or fingerprint: no render on `input` (the header text follows the box), and on
        // `change` a render only while the cash-flow card is open (it labels bands with the name).
        if (f.kind === 'text') {
          const row = el.closest('.dyn-row'),
            title = row && row.querySelector('[data-dyn-title]');
          answerInput(label, [spec.key], (s) => {
            const it = s[spec.key][i];
            if (typed) it[f.key] = el.value.slice(0, LIST_NAME_MAX);
            else it[f.key] = el.value.trim().slice(0, LIST_NAME_MAX);
          }, opts);
          if (!typed) el.value = item[f.key];
          if (title) title.textContent = listRowLabel(spec, item, i);
          refreshLinked();
          saveInputs();
          if (!typed && document.getElementById('sankeyCard')?.open) render();
          return;
        }
        const prev = item[f.key];
        // One digit can finish the list's question and the next key undo it: until the box is left, it stays as open as it was at first.
        if (typed && asked.el !== el) asked = { el, open: isOpenKey(state, spec.key) };
        // A box with `limit` (the loan term) refuses an empty or out-of-range text, and a dollar box words, as a sidebar field does.
        const refused = typed && (f.limit || f.kind === 'money') ? held(el, f.limit, prev) : null;
        if (refused && prev === refused.before) return;
        let redraw = false;
        answerInput(label, [spec.key], (s) => {
          const it = s[spec.key][i];
          if (refused && refused.before === undefined) delete it[f.key];
          else if (refused) it[f.key] = refused.before;
          else if (f.kind === 'check') it[f.key] = el.checked;
          // `blank: true` on a select: its '' option deletes the key (an optional value, read as absent), ahead of `numeric`.
          else if (f.kind === 'select' && f.blank && el.value === '') delete it[f.key];
          // `numeric: true` (opt-in): the option's value is stored as a number.
          else if (f.kind === 'select' && f.numeric) it[f.key] = Number(el.value);
          else if (f.kind === 'select') it[f.key] = el.value;
          // `dropZero: true`: 0 or an empty box deletes the key, as a load does.
          else if (f.kind === 'money' && f.dropZero && !(parseMoney(el.value) > 0)) delete it[f.key];
          // `blankTo: null` on a money box: an empty box is an amount not entered.
          else if (f.kind === 'money') it[f.key] = f.blankTo === null && el.value.trim() === '' ? null : parseMoney(el.value);
          // `blank: true`: an empty box (a number input also reports '' for partly typed invalid text) deletes the key.
          else if (f.blank && String(el.value).trim() === '') delete it[f.key];
          // `blankTo: n`: an empty box reads as n (the end age of an open-ended row); a function of the row gives n for that row.
          else if (f.blankTo !== undefined && String(el.value).trim() === '') it[f.key] = typeof f.blankTo === 'function' ? f.blankTo(it) : f.blankTo;
          else {
            const n = Number(el.value) || 0;
            // `int`: a whole number, to the nearest or, for a range row's age (`intHow`), up for a start and down for an end.
            it[f.key] = f.int ? Math.max(0, wholeAge(n, f.intHow)) : n;
            // `clampTyped: true` (a spec option) or `clamp: true` (a field's): a typed number is held to the field's min / max (the box is rewritten on `change`).
            if ((spec.clampTyped || f.clamp) && f.kind === 'num') {
              if (f.min !== undefined && it[f.key] < f.min) it[f.key] = f.min;
              if (f.max !== undefined && it[f.key] > f.max) it[f.key] = f.max;
            }
          }
          // `onSet(item, prev, s)` (a select or check field; never run for a typed box): a new value that changes others of the row's
          // values; true redraws the list, and the focus returns to the redrawn field.
          if (typed && asked.open) reopenKeys(s, [spec.key]);
          redraw = !typed && f.onSet && it[f.key] !== prev && f.onSet(it, prev, s);
        }, opts);
        if (redraw) {
          renderDynList(name, true);
          document.getElementById(el.id)?.focus();
        } else dynApplyVisibility(name);
        refreshLinked();
        if (typed) scheduleRender(el);
        else render();
        saveInputs();
      };
      container.addEventListener('focusout', () => { asked = { el: null, open: false }; });
      container.addEventListener('input', (e) => {
        if (e.target.matches('input[data-dyn-k]') && e.target.type !== 'checkbox') apply(e.target, true);
      });
      container.addEventListener('change', (e) => {
        if ((e.target.matches('input[data-dyn-k]') && e.target.type === 'checkbox') || e.target.matches('select[data-dyn-k]')) apply(e.target);
        else if (e.target.matches('input[data-dyn-k]')) {
          const f = spec.fields.find((x) => x.key === e.target.dataset.dynK);
          if (f && f.kind === 'text') {
            apply(e.target);
            closeEdit(mergeKey(e.target));
          } else {
            settleBox(e.target);
            // A box left empty under a `blankTo` function shows the value in use (a start age, unlike an open end age, is not obvious).
            if (f && typeof f.blankTo === 'function' && String(e.target.value).trim() === '') {
              const item = state[spec.key][Number(e.target.dataset.dynI)];
              if (item) e.target.value = item[f.key];
            }
            // `clampTyped` or `int`: a number box shows the value held (what was typed, clamped or made whole).
            else if (f && (spec.clampTyped || f.clamp || f.int) && f.kind === 'num') {
              const item = state[spec.key][Number(e.target.dataset.dynI)];
              if (item && typeof item[f.key] === 'number' && String(e.target.value).trim() !== '' && Number(e.target.value) !== item[f.key]) e.target.value = item[f.key];
            }
            closeEdit(mergeKey(e.target));
            flushRender();
          }
        }
      });
      // Leaving a typed box closes its entry (a no-op after its `change`, which the browser may not send for a box whose words were wiped).
      container.addEventListener('focusout', (e) => {
        if (e.target.matches('input[data-dyn-k]') && e.target.type !== 'checkbox') {
          settleBox(e.target);
          closeEdit(mergeKey(e.target));
        }
      });
      container.addEventListener('click', (e) => {
        const add = e.target.closest('[data-dyn-add]'),
          remove = e.target.closest('[data-dyn-remove]'),
          action = e.target.closest('[data-dyn-action]');
        if (add) {
          if (state[spec.key].length >= LIST_MAX) return;
          answerInput('Added ' + spec.rowTitle(state[spec.key].length, null).toLowerCase(), [spec.key], (s) => {
            s[spec.key].push(spec.fresh());
          });
          renderDynList(name, true);
          redrawLinked();
          render();
          saveInputs();
          const rows = container.querySelectorAll('.dyn-row'),
            first = rows.length && rows[rows.length - 1].querySelector('input:not([type=checkbox])');
          if (first) first.focus();
        } else if (action) {
          const i = Number(action.dataset.dynI),
            f = spec.fields.find((x) => x.key === action.dataset.dynK),
            edit = f.edit(state[spec.key][i]);
          if (edit !== null) {
            answerInput(`Added a loan for ${spec.rowTitle(i, state[spec.key][i]).toLowerCase()}`, f.keys, (s) => edit(s[spec.key][i], s));
            renderDynList(name, true);
            redrawLinked();
            render();
            saveInputs();
          }
          revealField(f.target(state[spec.key][i]));
        } else if (remove) {
          const i = Number(remove.dataset.dynRemove);
          if (!state[spec.key][i]) return;
          // `spec.onRemove(i, s)` (opt-in): fixes what points at the removed row (another list's links), after the splice.
          answerInput(`Removed ${spec.rowTitle(i, state[spec.key][i]).toLowerCase()}`, [spec.key], (s) => {
            s[spec.key].splice(i, 1);
            if (spec.onRemove) spec.onRemove(i, s);
          }, { toast: true });
          renderDynList(name, true);
          redrawLinked();
          render();
          saveInputs();
        }
      });
    });
  }
