// The input rail: which section is open, the section filter and the rail's buttons

import { syncPanelHelp } from '../layout/help-links.js';
import { layoutPrefs, saveLayoutPrefs } from '../layout/layout-prefs.js';
import { syncPanelMaxHeight } from '../layout/layout-metrics.js';

  // The open section is saved (layout-prefs.js), unlike the old pill filter: the rail is always on screen above 820 px and
  // the phone's section screen has a way back to the grid, so a saved section cannot strand anyone with groups hidden.
  // Three values, assigned only here: `openSection` (a key, or null when the panel is closed; one value for both widths),
  // `lastSection` (the last panel key opened, Layout included: Ctrl+B and a reload with the panel closed reopen it) and
  // `showAll` (the section filter is suspended: a search query is typed, or the test-only global __testShowAllSections is
  // set; never saved).
  export const SECTION_KEYS = ['profile', 'timeline', 'income', 'spending', 'housing', 'assets', 'markets', 'benefits', 'strategy', 'survivor', 'scenarios'];
  // Whether the panel can show `key`: an input section, or the Layout list (layout-list.js), which is not a group of
  // #categoryFields (a search would display it) but #layoutList beside it. `lastSection` may be Layout too (owner, 2026-12-20,
  // D19): Ctrl+B and a reload with the panel closed reopen Layout when it was the last open. A jump to a field (field search,
  // revealField) still opens the field's own section, which it names. A function, not a second list, so it cannot drift
  // from SECTION_KEYS.
  export function isPanelKey(key) {
    return key === 'layout' || SECTION_KEYS.includes(key);
  }
  export let openSection = null;
  export let lastSection = 'profile';
  export let showAll = false;
  let testShowAll = false;
  export function isPanelDocked() {
    return window.innerWidth > 820;
  }
  // The section (data-cat) of the top-level group an element is in, or null; a nested group resolves to its top-level one.
  export function sectionOf(el) {
    return el?.closest('#categoryFields > details.group')?.dataset.cat ?? null;
  }
  // A section's name: its rail button's aria-label.
  export function sectionLabel(key) {
    return document.querySelector(`#categoryRail button[data-cat="${key}"]`)?.getAttribute('aria-label') ?? key;
  }
  // A section with nothing to show: every one of its top-level groups carries the `hidden` attribute (Survivor for a single
  // person: sync-contribution-controls.js hides its one group). Its rail button (the phone's tile) is hidden and it cannot
  // be the open section. The Layout item has no groups, so it is never empty.
  export function sectionEmpty(key) {
    const groups = [...document.querySelectorAll('#categoryFields > details.group')].filter((group) => group.dataset.cat === key);
    return groups.length > 0 && groups.every((group) => group.hidden);
  }
  // Displays the groups of the open section (all of them while showAll), marks the open rail button (aria-expanded only while
  // the panel is docked: the phone's grid shows nothing expanded), hides the button of an empty section, names the section
  // in the panel's header and closes the docked panel when no section is open. A hidden group is `style.display = 'none'`,
  // never the `hidden` attribute, which the renderers own. The panel's `data-open` names the open key: the stylesheet shows
  // #layoutList, and hides the fields, the search box and the header's dollars note, while it is "layout".
  export function applySections() {
    document.querySelectorAll('#categoryFields > details.group').forEach((group) => {
      group.style.display = showAll || group.dataset.cat === openSection ? '' : 'none';
    });
    const docked = isPanelDocked();
    document.querySelectorAll('#categoryRail button[data-cat]').forEach((btn) => {
      const on = btn.dataset.cat === openSection;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-expanded', String(on && docked));
      const empty = sectionEmpty(btn.dataset.cat);
      if (btn.hidden !== empty) btn.hidden = empty;
    });
    const panel = document.getElementById('inputPanel');
    if (panel) panel.dataset.open = openSection ?? '';
    const title = document.getElementById('panelSectionTitle');
    if (title && openSection) {
      title.textContent = sectionLabel(openSection);
      syncPanelHelp(openSection, sectionLabel(openSection));
    }
    document.getElementById('workspace')?.classList.toggle('panel-closed', openSection === null);
  }
  // Opens a section (null closes the panel; an empty section opens Profile instead). `openLone`: a rail click, a tile tap,
  // the start-up and the Ctrl+B reopen open a lone closed group; `save`: writes the layout preferences; `focus`: the panel's
  // heading when opening, the closed section's rail button when closing. Never touches `state`, the undo history or render().
  export function setOpenSection(key, { save = true, focus = false, openLone = false } = {}) {
    let to = isPanelKey(key) ? key : null;
    if (to && sectionEmpty(to) && !sectionEmpty('profile')) to = 'profile';
    const from = openSection;
    openSection = to;
    if (to) lastSection = to;
    applySections();
    if (to !== from && isPanelDocked()) {
      const panel = document.querySelector('.panel');
      if (panel) panel.scrollTop = 0;
    }
    if (openLone && to) openLoneGroup(to);
    if (save) saveLayoutPrefs({ section: to, last: lastSection });
    document.dispatchEvent(new CustomEvent('input-section-change', { detail: { from, to } }));
    syncPanelMaxHeight();
    if (focus) {
      const target = to ? document.getElementById('panelSectionTitle') : document.querySelector(`#categoryRail button[data-cat="${from}"]`);
      target?.focus({ preventScroll: true });
    }
  }
  // The search (field-search.js) suspends the filter while a query is typed. The test global keeps it suspended.
  export function setShowAll(next) {
    showAll = !!next || testShowAll;
    applySections();
  }
  // A section of one closed group (Strategy, Survivor, Markets, ...) would show a single collapsed heading in the panel, which
  // reads as broken: open it. A group's open state is page-only, never saved.
  function openLoneGroup(cat) {
    const shown = [...document.querySelectorAll('#categoryFields > details.group')].filter((group) => group.dataset.cat === cat);
    if (shown.length === 1) shown[0].open = true;
  }
  // A top-level group's `hidden` attribute changed (the household type: the renderers own it). The rail's buttons follow,
  // and when the open section is left with nothing to show Profile opens in its place; the phone's section screen then
  // goes back to the grid (mobile-view.js listens for `input-section-empty`). Otherwise a tile appeared or went:
  // `input-section-shown-change` tells the phone's bottom bar, whose neighbours may have changed.
  function onGroupHidden() {
    if (openSection && sectionEmpty(openSection) && !sectionEmpty('profile')) {
      const from = openSection;
      setOpenSection('profile', { openLone: true });
      document.dispatchEvent(new CustomEvent('input-section-empty', { detail: { from } }));
    } else {
      applySections();
      document.dispatchEvent(new CustomEvent('input-section-shown-change'));
    }
  }
  // A modal dialog is showing (the wizard): the same test as undo.js's.
  function modalShowing() {
    return [...document.querySelectorAll('[aria-modal="true"]')].some((el) => el.getClientRects().length > 0);
  }
  export function wireInputRail() {
    testShowAll = globalThis.__testShowAllSections === true;
    showAll = testShowAll;
    const prefs = layoutPrefs();
    if (!isPanelKey(prefs.last)) prefs.last = 'profile';
    lastSection = prefs.last;
    let start = prefs.section;
    if (start !== null && !isPanelKey(start)) start = 'profile';
    setOpenSection(start, { save: false, openLone: true });
    lastSection = start ?? prefs.last;
    // The groups' `hidden` attribute is set after this (syncControls, and every later household change): the observer's
    // callback runs once the task that changed it has ended.
    if (typeof MutationObserver === 'function') {
      const observer = new MutationObserver(onGroupHidden);
      document.querySelectorAll('#categoryFields > details.group').forEach((group) => observer.observe(group, { attributes: true, attributeFilter: ['hidden'] }));
    }
    // Above 820 px: a click on the open item closes the panel, any other opens its section. At 820 px and under the phone's
    // tile tap is mobile-view.js's own listener. A click fired by Enter or Space (detail 0) moves the focus too.
    document.getElementById('categoryRail')?.addEventListener('click', (e) => {
      if (!isPanelDocked()) return;
      const btn = e.target.closest('button[data-cat]');
      if (!btn) return;
      const keyboard = e.detail === 0;
      if (btn.dataset.cat === openSection) setOpenSection(null, { focus: keyboard });
      else setOpenSection(btn.dataset.cat, { openLone: true, focus: keyboard });
    });
    document.getElementById('panelCloseBtn')?.addEventListener('click', () => setOpenSection(null, { focus: true }));
    // Ctrl+B / Cmd+B toggles the panel (preventDefault: Firefox's bookmarks sidebar).
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || typeof e.key !== 'string' || e.key.toLowerCase() !== 'b') return;
      if (!isPanelDocked() || modalShowing()) return;
      e.preventDefault();
      if (openSection === null) {
        setOpenSection(lastSection, { focus: true, openLone: true });
        return;
      }
      const wasInside = !!document.activeElement?.closest('.panel');
      const closing = openSection;
      setOpenSection(null);
      if (wasInside) document.querySelector(`#categoryRail button[data-cat="${closing}"]`)?.focus({ preventScroll: true });
    });
  }
