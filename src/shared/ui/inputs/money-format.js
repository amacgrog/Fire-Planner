// In-place dollar formatting for money fields

import { keepAutofillBarOff } from './autofill-bar.js';
import { moneyText, parseMoney, splitMoney } from '../../core/format/money-text.js';

  // Dollar-amount fields (class="money") show live comma formatting right
  // in the field ("$1,850,000") — a plain <input type="number"> can't do
  // this itself (a number input strips anything that isn't a numeral), so
  // the first time a field is touched it's switched to type="text" with
  // inputmode="decimal" (keeps the numeric keypad on mobile) and given an
  // 'input' listener that reformats on every keystroke, restoring the
  // caret by counting digits rather than characters, so typing in the
  // middle of a number doesn't jump the cursor to the end. Every other
  // piece of code that reads one of these fields' value reads it with parseMoney
  // (src/shared/core/format/money-text.js), never by stripping characters itself.
  // Idempotent: safe to call repeatedly (syncControls() re-sets values on
  // reset/load/import) and safe on freshly-rebuilt dynamic rows (loans,
  // spending tiers, income sources) without double-binding listeners.
  export function attachMoneyPreview(el) {
    const reformat = (digitsBeforeCaret) => {
      const { int, frac, scale } = splitMoney(el.value);
      // A typed k / m / b is multiplied out at once; a second one ("120kk") right after is dropped, not multiplied again.
      const expand = scale > 1 && parseMoney(`${int}.${frac || 0}`) !== Number(el.dataset.moneyExpanded);
      let formatted = '';
      if (expand) {
        formatted = moneyText(parseMoney(el.value));
        digitsBeforeCaret = digitsBeforeCaret == null ? null : Infinity;
      } else if (document.activeElement !== el) {
        // Not being edited: the canonical text ("$120,000.00" reads "$120,000").
        if (int || frac) formatted = moneyText(parseMoney(`${int}.${frac || 0}`));
      } else if (int || frac !== null) {
        // Being typed: keep the decimals exactly as they stand ("$1." on the way to "$1.5m").
        formatted = '$' + (int ? Number(int).toLocaleString('en-US') : '') + (frac === null ? '' : '.' + frac);
      }
      if (expand) el.dataset.moneyExpanded = String(parseMoney(formatted));
      else if (digitsBeforeCaret != null && scale === 1) delete el.dataset.moneyExpanded;
      // Skip the write when the field is already showing the correctly
      // formatted string — a plain reassignment (even to an identical
      // string) collapses the caret to the end and, on some mobile
      // browsers, can re-show the on-screen keyboard for a field that's
      // still focused but whose keyboard was just dismissed (e.g. via the
      // Android back button). refreshMoneyPreviews() (called from
      // syncControls(), on every render of a dynamic loan/tier/income row,
      // etc.) re-runs this on every money field unconditionally, so this
      // guard is what keeps those routine resyncs from nudging a field the
      // user has already backed out of. Real typing always differs from
      // `formatted` pre-write (the browser just inserted a raw, unformatted
      // character), so this never skips an actual edit.
      if (formatted === el.value) return;
      el.value = formatted;
      if (digitsBeforeCaret == null) return;
      let count = 0,
        pos = el.value.length;
      if (digitsBeforeCaret === 0) {
        pos = 0;
      } else {
        for (let i = 0; i < el.value.length; i++) {
          if (/[0-9.]/.test(el.value[i])) count++;
          if (count === digitsBeforeCaret) {
            pos = i + 1;
            break;
          }
        }
      }
      el.setSelectionRange(pos, pos);
    };
    if (!el.dataset.moneyBound) {
      el.type = 'text';
      el.inputMode = 'decimal';
      el.autocomplete = 'off';
      el.addEventListener('input', () => {
        const caret = el.selectionStart;
        const digitsBeforeCaret =
          caret == null ? Infinity : el.value.slice(0, caret).replace(/[^0-9.]/g, '').length;
        // Words or signs with no digit (a lone $ or . is on its way to an amount) are wiped below, so the box's own listener learns of them here: they are not a $0 (lettersIn, field-note.js).
        el.toggleAttribute('data-letters', !/\d/.test(el.value) && /[^\s$.,]/.test(el.value));
        reformat(digitsBeforeCaret);
        // capture: before the field's own listener, so both read the same text
      }, true);
      // A click or tap that puts the cursor in the box selects the whole amount, so typing replaces it (a caret in the middle of
      // "$60,000" turned a typed 120000 into $60,120,000,000). Only the click that focuses it: a second click places the caret, and a
      // dragged selection stays. On `click`, not `focus`: the browser places the caret after the focus event.
      let justFocused = false;
      el.addEventListener('mousedown', () => { justFocused = false; });
      el.addEventListener('focus', () => { justFocused = true; });
      el.addEventListener('keydown', () => { justFocused = false; });
      el.addEventListener('click', () => {
        if (justFocused && el.selectionStart === el.selectionEnd) el.setSelectionRange(0, el.value.length);
        justFocused = false;
      });
      // Leaving the field: the canonical text (the amount itself does not change).
      el.addEventListener('blur', () => reformat(null));
      el.dataset.moneyBound = '1';
    }
    reformat(null);
  }
  export function refreshMoneyPreviews(root) {
    (root || document).querySelectorAll('input.money').forEach(attachMoneyPreview);
    // Here because every load, sync and list rebuild passes through; after the money boxes have become text boxes.
    keepAutofillBarOff(root || document);
  }
