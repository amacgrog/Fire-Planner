// The "Estimated" badges on default fields

import { isEstimateCountable } from '../../core/inputs/estimates.js';
import { goalBroughtIds } from '../../core/inputs/guidance-scope.js';
import { applyEdit } from '../../core/edits.js';
import { freshEstimateIds } from '../../core/inputs/assumption-keys.js';
import { isTracked } from '../../core/inputs/setup-record.js';
import { state } from '../../core/store.js';
import { saveInputs } from '../plans/autosave.js';
import { fieldName } from './field-edit.js';
import { ids } from './field-ids.js';
import { defaults } from '#country/core/seam-defaults';
import { CHOICE_ESTIMATE_IDS } from '#country/core/seam-GUIDANCE_FIELDS';
import { render } from '#country/ui/seam-render';

  // On a plan from before the setup record, this puts a small
  // amber marker (dot + "still the example value" tooltip) in front of the
  // label of every `ids`-driven field (every plain number/range input the
  // sidebar auto-wires — see the `ids` array) that still equals its
  // `defaults` value, so a partially-filled-in wizard or sidebar still shows
  // what's actually been personalized. Cheap enough to run on every
  // render() (a straight equality check per field, no simulation involved).
  export function markDefaultFields() {
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const fieldEl = el.closest('.field, .range-field');
      if (!fieldEl) return;
      // A plan with a setup record says which boxes are open or typical instead (setup-marks.js, freshEstimateIds).
      const isDefault = !isTracked(state) && state[id] === defaults[id];
      fieldEl.classList.toggle('is-default', isDefault);
      fieldEl.title = isDefault ? 'Still the generic example value' : '';
    });
  }
  // Returns the currently-counted field ids, sorted into the same order
  // they actually appear in the sidebar (top to bottom) — this is also the
  // order "Review →"/"Next →" walks them in. Deliberately NOT `ids` array
  // order: per "Sidebar group order" elsewhere in this file, a field's
  // position in that array has never been tied to its visual position —
  // fields get freely reordered/regrouped in the markup across rounds
  // without anyone needing to (or being expected to) also reorder `ids` to
  // match, since nothing else depends on that array's order. Real-world
  // bug report: the guided review "jumping around" instead of progressing
  // top-to-bottom was exactly this — it had been walking `ids`' own
  // (unrelated) declaration order the whole time. Sorted here with
  // `compareDocumentPosition` against each field's live DOM position
  // instead, so a future sidebar reorder keeps the review in sync
  // automatically, with nothing to remember to update in two places.
  // The choice fields (a state or province select) count too, only ever when a goal brings them in.
  export function computeCountedEstimateIds() {
    const brought = goalBroughtIds(state);
    const counted = isTracked(state)
      ? freshEstimateIds(state)
      : [...ids, ...CHOICE_ESTIMATE_IDS].filter(
        (id) =>
          isEstimateCountable(id, brought) &&
          state[id] === defaults[id] &&
          !state.dismissedEstimates.includes(id),
      );
    return counted.sort((a, b) => {
        const elA = document.getElementById(a),
          elB = document.getElementById(b);
        if (!elA || !elB) return 0;
        const pos = elA.compareDocumentPosition(elB);
        if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
        if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
        return 0;
      });
  }
  // Single source of truth for dismissing a field, used by both the
  // per-field badge's ✓ button and the guided-review "Next" flow below —
  // never duplicate the push/persist logic at a second call site.
  export function dismissEstimateField(id) {
    if (id && !state.dismissedEstimates.includes(id)) {
      applyEdit('Confirmed estimate: ' + fieldName(id), (s) => {
        s.dismissedEstimates.push(id);
      });
      saveInputs();
      return true;
    }
    return false;
  }
  export function renderEstimateBadges(countedIds) {
    const countedSet = new Set(countedIds);
    [...ids, ...CHOICE_ESTIMATE_IDS].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const label = document.querySelector(`label[for="${id}"]`);
      if (!label) return;
      let badge = label.querySelector('.estimate-badge');
      if (countedSet.has(id)) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'estimate-badge';
          // The "Estimated" text itself is inert (cursor:default, see CSS) —
          // only the ✓ circle is a real button — but the two used to read as
          // one uniform tappable pill, which made people unsure whether
          // tapping the word "Estimated" itself would dismiss the field.
          // Splitting them into a plain label span plus a visually distinct,
          // larger circular button (its own tinted background/border) makes
          // the actual tap target unambiguous.
          badge.innerHTML =
            '<span class="estimate-badge-label">Estimated</span><button type="button" class="estimate-dismiss" aria-label="This looks right, stop flagging it" title="This looks right — stop flagging it">✓</button>';
          badge.querySelector('.estimate-dismiss').dataset.field = id;
          const small = label.querySelector('small');
          if (small) label.insertBefore(badge, small);
          else label.appendChild(badge);
        }
      } else if (badge) {
        badge.remove();
      }
    });
  }
  export function wireEstimateBadges() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.estimate-dismiss');
      if (!btn) return;
      // An unusual-assumption warning's ✓ also carries this class: wireUnusualWarnings confirms the estimate with it, as one entry.
      if (btn.classList.contains('unusual-dismiss')) return;
      // The button lives inside the field's <label for="...">, so a native
      // click here would also trigger the browser's "activate the label's
      // associated control" default action — refocusing/reselecting the very
      // field being dismissed, right after we've moved focus elsewhere (e.g.
      // during Review-mode auto-advance). Suppress that.
      e.preventDefault();
      if (dismissEstimateField(btn.dataset.field)) render();
    });
  }
