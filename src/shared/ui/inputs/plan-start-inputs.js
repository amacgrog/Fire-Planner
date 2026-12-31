// The plan start month, the buy month and the income before it: the hand-wired set-only inputs (a key is written when set, deleted when off)

import { moneyText, parseMoney } from '../../core/format/money-text.js';
import { state } from '../../core/store.js';
import { applyEdit, closeEdit } from '../../core/edits.js';
import { PLAN_START_KEYS, planStartValue, prunePlanStartKeys } from '../../core/inputs/plan-start-keys.js';
import { saveInputs } from '../plans/autosave.js';
import { flushRender, scheduleRender } from '../results/render-scheduler.js';
import { held, settle } from './field-note.js';
import { fieldName, mainLabelText } from './field-edit.js';
import { refreshMoneyPreviews } from './money-format.js';
import { PLAN_START_COUNTRY_KEYS } from '#country/core/seam-PLAN_START_COUNTRY_KEYS';
import { render } from '#country/ui/seam-render';

  // The keys are not in FIELDS (a set-only key cannot be a field: tests/field_registry.js wants every field in the state, and the
  // shared listeners and normalizeState would write a default), so this module wires their controls itself. Each control's id is
  // its key. The month select's '' is "Not set / January (full year)" (no separate January option): it stores nothing.

  // A key's kind in this planner's tables ('month', 'money', 'other', 'false', 'true'), or undefined for any other key.
  function kindOf(key) {
    if (Object.hasOwn(PLAN_START_KEYS, key)) return PLAN_START_KEYS[key];
    return Object.hasOwn(PLAN_START_COUNTRY_KEYS, key) ? PLAN_START_COUNTRY_KEYS[key] : undefined;
  }
  // This planner's keys, the month first (a dependent key written while no month is set is pruned at once; buyMonth is not one).
  export function planStartKeys() {
    return [...Object.keys(PLAN_START_KEYS), ...Object.keys(PLAN_START_COUNTRY_KEYS)];
  }
  // Writes a key's stored value, or deletes the key at its off value (or an invalid one), then prunes: without a plan start month
  // every dependent key goes (buyMonth, a month of its own, stays). A numeric-string amount ('50000', as an MCP client may send) is read as its number. False for a key that
  // is not a plan start key of this planner. It writes the state `s` it is given (inside an edit's `fn`; the MCP tool passes `state`).
  export function setPlanStartKey(s, key, value) {
    const kind = kindOf(key);
    if (kind === undefined) return false;
    let v = value;
    if (kind === 'money' && typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) v = Number(v);
    const stored = planStartValue(kind, v);
    if (stored === undefined) delete s[key];
    else s[key] = stored;
    prunePlanStartKeys(s, PLAN_START_COUNTRY_KEYS);
    return true;
  }
  // The MCP tool's schema of a key and the values it takes (each value sets or clears the key: January, 0, 'wages' and the
  // default box clear it); anything else is ignored, as for a field.
  export function planStartSchemaFor(key) {
    const kind = kindOf(key);
    if (kind === 'month') return { type: 'integer', minimum: 1, maximum: 12 };
    if (kind === 'money') return { type: 'number', minimum: 0 };
    if (kind === 'other') return { type: 'string', enum: ['wages', 'other'] };
    return { type: 'boolean' };
  }
  export function planStartAccepts(key, v) {
    const kind = kindOf(key);
    if (kind === 'month') return Number.isInteger(v) && v >= 1 && v <= 12;
    if (kind === 'money') return (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) && Number(v) >= 0;
    if (kind === 'other') return v === 'wages' || v === 'other';
    return kind !== undefined && typeof v === 'boolean';
  }
  // Pushes the state into the controls; an absent key shows its default: an empty amount, the wages kind, a 'false' box (the
  // before-start and pension withheld boxes) ticked, a 'true' box (Social Security / CPP-OAS withheld) unticked. Every element
  // marked data-plan-start (the before-start group and the withheld boxes) shows only while a month is set. Called at the end of
  // each planner's syncControls (after its Partner B pass).
  export function syncPlanStartInputs() {
    const month = state.planStartMonth;
    document.getElementById('planStartMonth').value = month === undefined ? '' : String(month);
    for (const key of planStartKeys()) {
      const el = key === 'planStartMonth' ? null : document.getElementById(key);
      if (!el) continue;
      const kind = kindOf(key),
        v = state[key];
      if (kind === 'month') el.value = v === undefined ? '' : String(v);
      else if (kind === 'money') {
        const cur = parseMoney(el.value);
        if (!(el === document.activeElement && cur === (v ?? 0))) el.value = v === undefined ? '' : String(v);
      } else if (kind === 'other') el.value = v === 'other' ? 'other' : 'wages';
      else if (kind === 'false') el.checked = v !== false;
      else el.checked = v === true;
    }
    const on = month !== undefined,
      single = !!state.singlePerson;
    document.querySelectorAll('[data-plan-start]').forEach((e) => (e.hidden = !on || (single && e.hasAttribute('data-partner-b'))));
    refreshMoneyPreviews(document.getElementById('preStartFields'));
  }
  // The undo label of a key's edit: its name, then the shown value before and after. The eight 'Tax withheld' boxes share one label
  // text, so a 'false' / 'true' box is named by its label and its <small> ("Tax withheld, On Partner A's pension paid before the plan
  // start"; a small that names no partner gets ", Partner A" / ", Partner B" from the key's last letter, so all eight differ).
  export function planStartEditName(key) {
    const kind = kindOf(key);
    if (kind !== 'false' && kind !== 'true') return fieldName(key);
    const label = document.querySelector(`label[for="${key}"]`);
    if (!label) return key;
    const small = label.querySelector('small'),
      text = small ? small.textContent.trim() : '',
      side = /[AB]$/.exec(key);
    // The suffix keeps the names unique (test_undo_history.js: 'a withheld box has its own name', US and Canada).
    return `${mainLabelText(label)}, ${text}${side && !/Partner [AB]/.test(text) ? `, Partner ${side[0]}` : ''}`;
  }
  export function planStartEditLabel(key) {
    const kind = kindOf(key);
    const name = () => planStartEditName(key);
    const show = (v) => {
      if (kind === 'month') {
        const want = v === undefined ? '' : String(v),
          opt = Array.from(document.getElementById(key).options).find((o) => o.value === want);
        return opt ? opt.textContent.trim() : want;
      }
      if (kind === 'money') return moneyText(v ?? 0);
      if (kind === 'other') {
        const want = v === 'other' ? 'other' : 'wages',
          opt = Array.from(document.getElementById(key).options).find((o) => o.value === want);
        return opt ? opt.textContent.trim() : want;
      }
      if (kind === 'false') return v !== false ? 'on' : 'off';
      return v === true ? 'on' : 'off';
    };
    return (before, after) => {
      const from = show(before[key]),
        to = show(after[key]);
      return from === to ? name() : `${name()}: ${from} → ${to}`;
    };
  }
  export function wirePlanStartInputs() {
    document.getElementById('planStartMonth').addEventListener('change', (e) => {
      const value = e.target.value === '' ? undefined : Number(e.target.value);
      applyEdit(planStartEditLabel('planStartMonth'), (s) => setPlanStartKey(s, 'planStartMonth', value));
      syncPlanStartInputs();
      render();
      saveInputs();
    });
    for (const key of planStartKeys()) {
      const el = key === 'planStartMonth' ? null : document.getElementById(key);
      if (!el) continue;
      if (kindOf(key) === 'money') {
        // A typed box: the light render after a pause, the pending passes on commit (CLAUDE.md "Inputs").
        el.addEventListener('input', () => {
          const refused = held(el, undefined, state[key]);
          if (refused && state[key] === refused.before) return;
          const value = refused ? refused.before : parseMoney(el.value);
          applyEdit(planStartEditLabel(key), (s) => setPlanStartKey(s, key, value), { merge: 'field:' + key });
          // A key pruned by setPlanStartKey (no month) shows its default again (only then: no reformat on every keystroke).
          if (state[key] === undefined) syncPlanStartInputs();
          scheduleRender(el);
          saveInputs();
        });
        const shown = () => (state[key] === undefined ? null : moneyText(state[key]));
        el.addEventListener('change', () => {
          settle(el, shown);
          closeEdit('field:' + key);
          flushRender();
        });
        el.addEventListener('blur', () => {
          settle(el, shown);
          closeEdit('field:' + key);
        });
      } else
        el.addEventListener('change', () => {
          const value = el.type === 'checkbox' ? el.checked : el.value;
          applyEdit(planStartEditLabel(key), (s) => setPlanStartKey(s, key, value));
          syncPlanStartInputs();
          render();
          saveInputs();
        });
    }
  }
