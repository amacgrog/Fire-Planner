// Keeps Chrome for Android's autofill bar off the typed fields

  // Chrome for Android puts a bar (passwords, cards, addresses) above the keyboard for every ordinary text or number box once the
  // person has any of those saved, whatever `autocomplete` says; in landscape it covers most of what is left of the page. It leaves
  // out type="search" (ManualFillingControllerImpl::ShouldShowAccessoryForLastFocusedFieldType, read in Chromium's main 2026-12-25),
  // so on Android the typed fields become search boxes. inputmode="decimal" gives the same keypad a number box has.
  // Every other browser keeps its number and text boxes (the arrows, the wheel, the desktop's own checks).
  function hasAutofillBar() {
    return /Android/.test(navigator.userAgent);
  }
  // A number box drops what is not a number by itself; a search box does not. A comma is read as the decimal point.
  function numberText(text, signed) {
    const sign = signed && text.trim().startsWith('-') ? '-' : '';
    const [whole, ...rest] = text.replace(/,/g, '.').replace(/[^0-9.]/g, '').split('.');
    return sign + (rest.length ? (whole || '0') + '.' + rest.join('') : whole);
  }
  // Idempotent: a converted box no longer matches. A money box is already type="text" here (attachMoneyPreview) and formats itself.
  export function keepAutofillBarOff(root) {
    if (!hasAutofillBar()) return;
    root.querySelectorAll('input[type=number],input[type=text]').forEach((el) => {
      if (el.type === 'number') {
        el.inputMode = 'decimal';
        const signed = Number(el.min) < 0;
        // Capture: ahead of the field's own listeners, which read the value.
        el.addEventListener('input', () => {
          const clean = numberText(el.value, signed);
          if (clean !== el.value) el.value = clean;
        }, true);
      }
      el.type = 'search';
      el.autocomplete = 'off';
      el.enterKeyHint = 'done';
      // Read out as a text box, not as a search.
      el.setAttribute('role', 'textbox');
    });
  }
