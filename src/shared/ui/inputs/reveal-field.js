// Shows one input field: opens its section and groups, lands it in view and focuses it

import { isPanelDocked, openSection, sectionOf, setOpenSection } from './category-rail.js';
import { fieldLandingTop } from '../layout/layout-metrics.js';
import { setMobileView } from '../layout/mobile-view.js';

  // The one way to show a sidebar field (the review walk, the goal answers' and the unusual-assumption links, a search
  // result, the US claiming and Roth links, the test hook). `target` is an element id or an element (a control, or its
  // .field / .range-field). A search query hiding the field is cleared; the field's section is shown; every ancestor group is
  // opened (a field under Spending changes needs two); on the phone the inputs view shows; the field flashes, lands in the
  // upper third of the panel (the page on the phone) and takes the focus.
  export function revealField(target) {
    const el = typeof target === 'string' ? document.getElementById(target) : target;
    if (!el) return;
    // A group of buttons that answers a question (own or rent) stands for its field.
    const fieldEl = el.closest('.field, .range-field') || el.closest('.choice') || el;
    if (fieldEl.classList.contains('field-hidden')) {
      // A search query filters this field out: end the search (field-search.js listens for the box's input).
      const box = document.getElementById('fieldSearch');
      if (box) {
        box.value = '';
        box.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    const section = sectionOf(el);
    const wasClosed = openSection === null;
    if (section && section !== openSection) setOpenSection(section);
    let g = el.closest('details.group');
    while (g) {
      if (!g.open) g.open = true;
      g = g.parentElement ? g.parentElement.closest('details.group') : null;
    }
    setMobileView('inputs');
    fieldEl.classList.add('flash-highlight');
    // Long enough to still show once the smooth scroll has settled.
    setTimeout(() => fieldEl.classList.remove('flash-highlight'), 2600);
    // The upper third, not the centre, so a field's own <small> descriptor stays on screen; computed by hand (scrollIntoView
    // offers only start / center / end / nearest) a frame after the groups opened, or, when this opened a closed docked panel,
    // once its column has finished growing (300 ms at most).
    const land = () => {
      // The field is no longer displayed: something left its screen in the frame since (a goal answer's card link, the
      // status bar). Its rectangle is then all zeros, and scrolling by it would cancel the scroll to what is shown instead.
      if (fieldEl.getClientRects().length === 0) return;
      const isMobile = window.matchMedia('(max-width:820px)').matches;
      const scrollEl = isMobile ? null : document.querySelector('.panel');
      const delta = fieldEl.getBoundingClientRect().top - fieldLandingTop(scrollEl);
      // An absolute target: a relative scrollBy during another smooth scroll (the search's first match) adds to that scroll's
      // destination, not to where the view is now.
      if (isMobile || !scrollEl) window.scrollTo({ top: window.scrollY + delta, behavior: 'smooth' });
      else scrollEl.scrollTo({ top: scrollEl.scrollTop + delta, behavior: 'smooth' });
    };
    const workspace = document.getElementById('workspace');
    const animated = workspace && getComputedStyle(workspace).transitionDuration.split(',').some((d) => parseFloat(d) > 0);
    if (wasClosed && isPanelDocked() && section && animated) {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        workspace.removeEventListener('transitionend', onEnd);
        land();
      };
      const onEnd = (e) => {
        if (e.target === workspace && e.propertyName === 'grid-template-columns') finish();
      };
      workspace.addEventListener('transitionend', onEnd);
      setTimeout(finish, 300);
    } else requestAnimationFrame(land);
    // A control (named by its id, a button too) takes the focus itself; a .field takes it on its first control.
    const focusable = el !== fieldEl || el.matches('button') ? el : fieldEl.querySelector('input,select,textarea') ?? fieldEl.querySelector('.choice button');
    if (focusable) focusable.focus({ preventScroll: true });
  }
