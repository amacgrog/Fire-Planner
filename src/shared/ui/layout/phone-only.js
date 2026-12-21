// The phone's 820 px query and the phone-only toggles (a role, a tab stop and aria-expanded at 820 px and under only)

  // Phone means 820 px and under: the CSS's phone blocks use the same query.
  export const PHONE_QUERY = '(max-width:820px)';
  export function isPhone() {
    return window.matchMedia(PHONE_QUERY).matches;
  }
  // Calls fn(phone) each time the page crosses 820 px (one listener on a query list made here, so nothing runs at load).
  export function onPhoneChange(fn) {
    const list = window.matchMedia(PHONE_QUERY);
    list.addEventListener('change', (e) => fn(e.matches));
  }

  // The phone-only toggles: each element given to phoneToggle, with its aria-controls (filled on the first call, so nothing
  // runs at load). One listener on the query re-applies them all; an element no longer in the page is dropped.
  let toggles = null;
  function applyToggle(el, controls, phone) {
    if (phone) {
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-expanded', 'false');
      if (controls) el.setAttribute('aria-controls', controls);
    } else {
      el.removeAttribute('role');
      el.removeAttribute('tabindex');
      el.removeAttribute('aria-expanded');
      el.removeAttribute('aria-controls');
    }
  }
  // Makes el a toggle on the phone only: role="button", a tab stop, aria-expanded="false" (and aria-controls when given) at 820 px
  // and under, none of the four above; re-applied each time the page crosses 820 px. Enter or Space on it clicks it (phone only).
  // The owner's click listener does the toggling and calls setToggleExpanded.
  export function phoneToggle(el, { controls } = {}) {
    if (toggles === null) {
      toggles = new Map();
      onPhoneChange((phone) => {
        for (const [t, c] of toggles) {
          if (t.isConnected) applyToggle(t, c, phone);
          else toggles.delete(t);
        }
      });
    }
    for (const t of toggles.keys()) if (!t.isConnected) toggles.delete(t);
    if (!toggles.has(el)) {
      el.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && isPhone()) {
          e.preventDefault();
          el.click();
        }
      });
    }
    toggles.set(el, controls);
    applyToggle(el, controls, isPhone());
  }
  // Writes a phone toggle's aria-expanded (phone only: above 820 px the element has none).
  export function setToggleExpanded(el, open) {
    if (isPhone()) el.setAttribute('aria-expanded', String(open));
  }
