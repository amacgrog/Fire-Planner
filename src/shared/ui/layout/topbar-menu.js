// The phone's one-row top bar: the ⋯ menu that holds the top bar's buttons, and Undo kept in the bar

import { isPhone, onPhoneChange } from './phone-only.js';

  // At 820 px and under .topbar-actions is the ⋯ menu (CSS hides it until .topbar has more-open) and #undoDd moves out of it,
  // into the bar before ⋯; above 820 px it goes back before #resetBtn. The markup is the desktop placement, so a desktop load
  // touches no node and no attribute: place() acts only when the placement changes. The menu roles are set on the phone only.
  let placedPhone = false;
  const MENU_ITEMS = ['wizardBtn', 'helpBtn', 'themeToggleBtn', 'printReportBtn', 'exportCsvBtn', 'exampleBtn', 'resetBtn'];
  const RADIOS = ['realBtn', 'nominalBtn'];
  function bar() {
    return document.querySelector('.topbar');
  }
  function isOpen() {
    return bar().classList.contains('more-open');
  }
  // The displayed buttons of the menu in their visual order (CSS `order` makes it differ from the DOM's).
  function menuItems() {
    return [...document.getElementById('topbarActions').querySelectorAll('button, #helpBtn')]
      .filter((b) => b.id !== 'dollarModeBtn' && b.getClientRects().length > 0)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  }
  function setMenuOpen(open, { focus = false } = {}) {
    const more = document.getElementById('topbarMoreBtn');
    bar().classList.toggle('more-open', open);
    more.setAttribute('aria-expanded', String(open));
    if (!focus) return;
    if (open) menuItems()[0]?.focus();
    else more.focus();
  }
  function place(phone) {
    if (phone === placedPhone) return;
    placedPhone = phone;
    const undoDd = document.getElementById('undoDd'),
      actions = document.getElementById('topbarActions'),
      panel = document.getElementById('dollarModePanel');
    if (phone) {
      document.getElementById('topbarMoreBtn').before(undoDd);
      actions.setAttribute('role', 'menu');
      actions.setAttribute('aria-label', 'More');
      MENU_ITEMS.forEach((id) => document.getElementById(id).setAttribute('role', 'menuitem'));
      RADIOS.forEach((id) => document.getElementById(id).setAttribute('role', 'menuitemradio'));
      panel.setAttribute('role', 'group');
    } else {
      document.getElementById('resetBtn').before(undoDd);
      actions.removeAttribute('role');
      actions.removeAttribute('aria-label');
      MENU_ITEMS.forEach((id) => document.getElementById(id).removeAttribute('role'));
      RADIOS.forEach((id) => document.getElementById(id).setAttribute('role', 'radio'));
      panel.setAttribute('role', 'radiogroup');
    }
    setMenuOpen(false);
  }
  function modalShowing() {
    return [...document.querySelectorAll('[aria-modal="true"]')].some((el) => el.getClientRects().length > 0);
  }
  export function wireTopbarMenu() {
    const more = document.getElementById('topbarMoreBtn'),
      actions = document.getElementById('topbarActions');
    place(isPhone());
    onPhoneChange(place);
    more.addEventListener('click', () => setMenuOpen(!isOpen(), { focus: true }));
    actions.addEventListener('keydown', (e) => {
      if (!isOpen()) return;
      const items = menuItems(),
        i = items.indexOf(document.activeElement);
      let next = null;
      if (e.key === 'ArrowDown') next = items[(i + 1) % items.length];
      else if (e.key === 'ArrowUp') next = items[(i - 1 + items.length) % items.length];
      else if (e.key === 'Home') next = items[0];
      else if (e.key === 'End') next = items[items.length - 1];
      else if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false, { focus: true });
        return;
      } else if (e.key === 'Tab') {
        // No preventDefault: the focus goes where Tab takes it (the DOM's order, not the menu's).
        setMenuOpen(false);
        return;
      }
      if (!next) return;
      e.preventDefault();
      next.focus();
    });
    // An item's click (its own listener has run: the dollar rows change the mode first) closes the menu. Only while it is
    // open on the phone, so a scripted .click() with the menu closed moves no focus.
    actions.addEventListener('click', (e) => {
      const btn = e.target.closest('button, #helpBtn');
      if (!btn || btn.id === 'dollarModeBtn' || !isOpen() || !isPhone()) return;
      setMenuOpen(false);
      if (!modalShowing()) more.focus({ preventScroll: true });
    });
    // A tap outside the menu and ⋯ (pointerdown: iOS sends no click for a tap on a plain area). No focusout close: Safari
    // focuses no button on a tap, so the menu would close before the item's click lands.
    document.addEventListener('pointerdown', (e) => {
      if (isOpen() && !actions.contains(e.target) && !more.contains(e.target)) setMenuOpen(false);
    });
    document.addEventListener('phone-screen-change', () => {
      if (isOpen()) setMenuOpen(false);
    });
  }
