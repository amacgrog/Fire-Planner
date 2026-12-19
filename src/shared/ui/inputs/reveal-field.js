// Shows one input field: opens its section and groups, lands it in view and focuses it

import { activeCategory, sectionOf, setActiveCategory } from './category-rail.js';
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
    const fieldEl = el.closest('.field, .range-field') || el;
    if (fieldEl.classList.contains('field-hidden')) {
      // A search query filters this field out: end the search (field-search.js listens for the box's input).
      const box = document.getElementById('fieldSearch');
      if (box) {
        box.value = '';
        box.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    const section = sectionOf(el);
    if (section && activeCategory !== 'all' && activeCategory !== section) setActiveCategory(section);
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
    // offers only start / center / end / nearest) a frame after the groups opened.
    requestAnimationFrame(() => {
      const isMobile = window.matchMedia('(max-width:820px)').matches;
      const scrollEl = isMobile ? null : document.querySelector('.panel');
      const delta = fieldEl.getBoundingClientRect().top - fieldLandingTop(scrollEl);
      if (isMobile || !scrollEl) window.scrollBy({ top: delta, behavior: 'smooth' });
      else scrollEl.scrollBy({ top: delta, behavior: 'smooth' });
    });
    // A control (named by its id) takes the focus itself; a .field takes it on its first control.
    const focusable = el !== fieldEl ? el : fieldEl.querySelector('input,select,textarea');
    if (focusable) focusable.focus({ preventScroll: true });
  }
