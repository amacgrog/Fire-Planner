// The plan start month, the buy month and the income before it: the hand-wired set-only inputs (a key is written when set, deleted when off)

import { state } from '../../core/store.js';
import { PLAN_START_KEYS, planStartValue, prunePlanStartKeys } from '../../core/inputs/plan-start-keys.js';
import { saveInputs } from '../plans/autosave.js';
import { flushRender, scheduleRender } from '../results/render-scheduler.js';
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
  // is not a plan start key of this planner.
  export function setPlanStartKey(key, value) {
    const kind = kindOf(key);
    if (kind === undefined) return false;
    let v = value;
    if (kind === 'money' && typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) v = Number(v);
    const stored = planStartValue(kind, v);
    if (stored === undefined) delete state[key];
    else state[key] = stored;
    prunePlanStartKeys(state, PLAN_START_COUNTRY_KEYS);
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
        const cur = Number(String(el.value).replace(/[^0-9]/g, '')) || 0;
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
  export function wirePlanStartInputs() {
    document.getElementById('planStartMonth').addEventListener('change', (e) => {
      setPlanStartKey('planStartMonth', e.target.value === '' ? undefined : Number(e.target.value));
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
          setPlanStartKey(key, Number(el.value.replace(/[^0-9]/g, '')) || 0);
          // A key pruned by setPlanStartKey (no month) shows its default again (only then: no reformat on every keystroke).
          if (state[key] === undefined) syncPlanStartInputs();
          scheduleRender(el);
          saveInputs();
        });
        el.addEventListener('change', flushRender);
      } else
        el.addEventListener('change', () => {
          setPlanStartKey(key, el.type === 'checkbox' ? el.checked : el.value);
          syncPlanStartInputs();
          render();
          saveInputs();
        });
    }
  }
