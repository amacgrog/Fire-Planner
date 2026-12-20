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
