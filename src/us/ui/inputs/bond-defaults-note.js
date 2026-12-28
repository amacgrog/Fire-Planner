// The note offering an old save the new bond reserve defaults (bond reserve Step 6): its text, Use the new defaults and Keep mine

import { defaults } from '../../core/inputs/defaults.js';
import { PRE_STEP6_BOND } from '../../core/inputs/bond-defaults-migration.js';
import { applyEdit } from '../../../shared/core/edits.js';
import { state } from '../../../shared/core/store.js';
import { getBondCapPct, getBondDrawdownPct, getBondGlideYears, getBondYears } from '../../../shared/core/projection/year-factors.js';
import { scenarioSnapshot } from '../../../shared/ui/plans/market-scenario-snapshot.js';
import { exampleVisit } from '../../../shared/ui/plans/example-snapshot.js';
import { movePreview } from '../../../shared/ui/plans/move-preview-snapshot.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { render } from '../results/render.js';
import { syncControls } from './sync-controls.js';
import { assignBondOfferPending, bondOfferPending } from './bond-defaults-flag.js';
import { storedPlanFingerprint } from '../results/plan-optimizer.js';
import { historyPlanFingerprint } from '../../core/cliff-plan/plan-fingerprint.js';
import { HISTORY_OBJECTIVE_IDS } from '../../core/cliff-plan/plan-shape.js';

  // The four keys in PRE_STEP6_BOND's order, each with its getter (what the engine reads) and its words in the change list.
  const OFFER = {
    bondYears: { get: (s) => getBondYears(s), words: (v) => `the years in bonds to ${v}` },
    bondGlideYears: { get: (s) => getBondGlideYears(s), words: (v) => `the move to stocks to ${years(v)}` },
    bondDrawdownPct: { get: (s) => getBondDrawdownPct(s), words: (v) => `the down-market rule to ${v}%` },
    bondCapPct: { get: (s) => getBondCapPct(s), words: (v) => `the cap to ${v}%` },
  };
  const years = (n) => `${n} ${n === 1 ? 'year' : 'years'}`;
  // The keys the note offers to change: each one still at its pre-Step 6 value (read through its getter) that the new default changes.
  // An explicit value the user picked (3 years) is not offered and not changed. A plan with no reserve (0 years) is offered nothing:
  // the engine reads the glide and the cap only with a reserve, so the offer would change settings that do almost nothing.
  export function bondOfferKeys(s) {
    if (getBondYears(s) === 0) return [];
    return Object.keys(PRE_STEP6_BOND).filter((k) => OFFER[k].get(s) === PRE_STEP6_BOND[k] && OFFER[k].get(s) !== OFFER[k].get(defaults));
  }
  // A reserve's shape in the Retirement bonds tip's words: "2 years, kept for life, no down-market rule, no cap".
  function shape(s) {
    const glide = getBondGlideYears(s),
      trigger = getBondDrawdownPct(s),
      cap = getBondCapPct(s);
    return [
      years(getBondYears(s)),
      glide > 0 ? `moved to stocks over ${years(glide)} after retirement` : 'kept for life',
      trigger > 0 ? `spent first when stocks are ${trigger}% below their peak` : 'no down-market rule',
      cap > 0 ? `capped at ${cap}% of savings` : 'no cap',
    ].join(', ');
  }
  const list = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);
  function noteText(s, keys) {
    const text = `New plans now start with a different bond reserve: ${shape(defaults)}. Yours: ${shape(s)}. Use the new defaults to change ${list(keys.map((k) => OFFER[k].words(OFFER[k].get(defaults))))}.`;
    return marksPlanStale(s, keys) ? `${text} Using it marks your applied plan as made for other inputs.` : text;
  }
  // Whether Use would change the applied plan's fingerprint, by the check that marks it stale: historyPlanFingerprint of the inputs
  // for a history plan (run-projection.js, plan-search.js), plan-optimizer.js's own storedPlanFingerprint for an end-value plan
  // (the status line's stale test). The glide and the cap count only with a reserve, the
  // down-market rule in the end-value fingerprint only under a non-standard scenario order, so a trigger-only offer can leave it fresh.
  function marksPlanStale(s, keys) {
    const sp = s.storedPlan;
    if (!sp) return false;
    const patched = { ...s };
    for (const k of keys) patched[k] = defaults[k];
    return HISTORY_OBJECTIVE_IDS.includes(sp.objective)
      ? historyPlanFingerprint(s) !== historyPlanFingerprint(patched)
      : storedPlanFingerprint(s) !== storedPlanFingerprint(patched);
  }
  // Shown while the offer is pending and a key is still offered, hidden during a market scenario or a move preview (its buttons would
  // write the preview; the flag is kept) and at 0 years (the flag kept: the years box passes through 0 while it is retyped). A pending
  // flag with a reserve and nothing left to offer (Reset, or each value changed) is cleared.
  export function syncBondDefaultsNote(s) {
    const note = document.getElementById('bondDefaultsNote');
    if (!bondOfferPending || scenarioSnapshot || movePreview || exampleVisit || getBondYears(s) === 0) {
      note.hidden = true;
      return;
    }
    const keys = bondOfferKeys(s);
    if (keys.length === 0) {
      assignBondOfferPending(false);
      note.hidden = true;
      return;
    }
    document.getElementById('bondDefaultsNoteText').textContent = noteText(s, keys);
    note.hidden = false;
  }
  // Use: one undoable edit (with the toast) setting each offered key to its new default; the offer is made once, so Undo restores
  // the values but not the note.
  function useNewDefaults() {
    if (scenarioSnapshot || movePreview || exampleVisit) return;
    const keys = bondOfferKeys(state);
    assignBondOfferPending(false);
    if (keys.length > 0)
      applyEdit('Use the new bond reserve defaults', (s) => {
        for (const k of keys) s[k] = defaults[k];
      }, { toast: true });
    syncControls();
    render();
    saveInputs();
  }
  // Keep mine: the values are already explicit in the autosave, so only the offer goes.
  function keepMine() {
    assignBondOfferPending(false);
    syncBondDefaultsNote(state);
  }
  export function wireBondDefaultsNote() {
    document.getElementById('bondDefaultsUse').addEventListener('click', useNewDefaults);
    document.getElementById('bondDefaultsKeep').addEventListener('click', keepMine);
  }
