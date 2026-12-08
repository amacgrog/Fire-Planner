// Add, remove and edit handlers for the add-as-you-go lists

import { LIST_MAX } from '../../core/inputs/lists.js';
import { LIST_NAME_MAX } from '../../core/inputs/list-titles.js';
import { listRowLabel } from '../../core/inputs/dyn-fields.js';
import { state } from '../../core/store.js';
import { applyEdit } from '../../core/edits.js';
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
      // `typed`: a text or number box's `input` event, which renders through scheduleRender (its `change` flushes).
      const apply = (el, typed) => {
        const i = Number(el.dataset.dynI),
          f = spec.fields.find((x) => x.key === el.dataset.dynK),
          item = state[spec.key][i];
        if (!item || !f) return;
        // A name box changes no number, seed or fingerprint: no render on `input` (the header text follows the box), and on
        // `change` a render only while the cash-flow card is open (it labels bands with the name).
        if (f.kind === 'text') {
          const row = el.closest('.dyn-row'),
            title = row && row.querySelector('[data-dyn-title]');
          if (typed) item[f.key] = el.value.slice(0, LIST_NAME_MAX);
          else {
            item[f.key] = el.value.trim().slice(0, LIST_NAME_MAX);
            el.value = item[f.key];
          }
          if (title) title.textContent = listRowLabel(spec, item, i);
          refreshLinked();
          saveInputs();
          if (!typed && document.getElementById('sankeyCard')?.open) render();
          return;
        }
        const prev = item[f.key];
        if (f.kind === 'check') item[f.key] = el.checked;
        // `blank: true` on a select: its '' option deletes the key (an optional value, read as absent), ahead of `numeric`.
        else if (f.kind === 'select' && f.blank && el.value === '') delete item[f.key];
        // `numeric: true` (opt-in): the option's value is stored as a number.
        else if (f.kind === 'select' && f.numeric) item[f.key] = Number(el.value);
        else if (f.kind === 'select') item[f.key] = el.value;
        else if (f.kind === 'money') item[f.key] = Number(String(el.value).replace(/[^0-9]/g, '')) || 0;
        // `blank: true`: an empty box (a number input also reports '' for partly typed invalid text) deletes the key.
        else if (f.blank && String(el.value).trim() === '') delete item[f.key];
        // `blankTo: n`: an empty box reads as n (the end age of an open-ended row); a function of the row gives n for that row.
        else if (f.blankTo !== undefined && String(el.value).trim() === '') item[f.key] = typeof f.blankTo === 'function' ? f.blankTo(item) : f.blankTo;
        else {
          const n = Number(el.value) || 0;
          item[f.key] = f.int ? Math.max(0, Math.round(n)) : n;
          // `clampTyped: true` (a spec option): a typed number is held to the field's min / max (the box is rewritten on `change`).
          if (spec.clampTyped && f.kind === 'num') {
            if (f.min !== undefined && item[f.key] < f.min) item[f.key] = f.min;
            if (f.max !== undefined && item[f.key] > f.max) item[f.key] = f.max;
          }
        }
        // `onSet(item, prev)` (a select or check field; never run for a typed box): a new value that changes others of the row's
        // values; true redraws the list, and the focus returns to the redrawn field.
        if (!typed && f.onSet && item[f.key] !== prev && f.onSet(item, prev)) {
          renderDynList(name, true);
          document.getElementById(el.id)?.focus();
        } else dynApplyVisibility(name);
        refreshLinked();
        if (typed) scheduleRender(el);
        else render();
        saveInputs();
      };
      container.addEventListener('input', (e) => {
        if (e.target.matches('input[data-dyn-k]') && e.target.type !== 'checkbox') apply(e.target, true);
      });
      container.addEventListener('change', (e) => {
        if ((e.target.matches('input[data-dyn-k]') && e.target.type === 'checkbox') || e.target.matches('select[data-dyn-k]')) apply(e.target);
        else if (e.target.matches('input[data-dyn-k]')) {
          const f = spec.fields.find((x) => x.key === e.target.dataset.dynK);
          if (f && f.kind === 'text') apply(e.target);
          else {
            // A box left empty under a `blankTo` function shows the value in use (a start age, unlike an open end age, is not obvious).
            if (f && typeof f.blankTo === 'function' && String(e.target.value).trim() === '') {
              const item = state[spec.key][Number(e.target.dataset.dynI)];
              if (item) e.target.value = item[f.key];
            }
            // `clampTyped`: a number box shows the value held (what was typed, clamped).
            else if (f && spec.clampTyped && f.kind === 'num') {
              const item = state[spec.key][Number(e.target.dataset.dynI)];
              if (item && typeof item[f.key] === 'number' && String(e.target.value).trim() !== '' && Number(e.target.value) !== item[f.key]) e.target.value = item[f.key];
            }
            flushRender();
          }
        }
      });
      container.addEventListener('click', (e) => {
        const add = e.target.closest('[data-dyn-add]'),
          remove = e.target.closest('[data-dyn-remove]');
        if (add) {
          if (state[spec.key].length >= LIST_MAX) return;
          state[spec.key].push(spec.fresh());
          renderDynList(name, true);
          redrawLinked();
          render();
          saveInputs();
          const rows = container.querySelectorAll('.dyn-row'),
            first = rows.length && rows[rows.length - 1].querySelector('input:not([type=checkbox])');
          if (first) first.focus();
        } else if (remove) {
          const i = Number(remove.dataset.dynRemove);
          if (!state[spec.key][i]) return;
          // `spec.onRemove(i)` (opt-in): fixes what points at the removed row (another list's links), after the splice.
          applyEdit(`Removed ${spec.rowTitle(i, state[spec.key][i]).toLowerCase()}`, (s) => {
            s[spec.key].splice(i, 1);
            if (spec.onRemove) spec.onRemove(i);
          }, { toast: true });
          renderDynList(name, true);
          redrawLinked();
          render();
          saveInputs();
        }
      });
    });
  }
