// The collapsible sidebar, its search bar and category pills, and their saved preferences

import { activeCategory, setActiveCategory } from '../inputs/category-rail.js';
import { syncPanelMaxHeight } from './layout-metrics.js';

  // Collapsible inputs panel (desktop). A pure layout preference, so it
  // gets its own localStorage key rather than riding along with the
  // gated autosave blob (see writeStorageNow() — it no-ops until
  // hasPersonalizedData is true, and a layout choice should persist even
  // before that). Starts collapsed=false unless a prior choice is found.
  let sidebarCollapsed = false;
  function setSidebarCollapsed(next) {
    sidebarCollapsed = next;
    document.getElementById('workspace').classList.toggle('sidebar-collapsed', next);
    const btn = document.getElementById('sidebarCollapseBtn');
    if (btn) {
      btn.textContent = next ? '»' : '«';
      btn.setAttribute('aria-label', next ? 'Expand inputs panel' : 'Collapse inputs panel');
      btn.title = next ? 'Expand inputs panel' : 'Collapse inputs panel';
      btn.setAttribute('aria-expanded', String(!next));
    }
    try {
      localStorage.setItem('fireCouplePlanner.sidebarCollapsed.v1', next ? '1' : '0');
    } catch {}
  }
  // The search bar and the category pills fold away together (desktop only:
  // on mobile the panel title, and so this button, is hidden, and the
  // mobile header toggle does the same job). Saved like sidebarCollapsed.
  // Collapsing resets the filter to "All", so the hidden pills never leave
  // a category filter applied out of sight (the reason the filter itself is
  // not saved, see category-rail.js).
  let searchCollapsed = false;
  function setSearchCollapsed(next) {
    searchCollapsed = next;
    document.getElementById('workspace').classList.toggle('search-collapsed', next);
    const btn = document.getElementById('searchCollapseBtn');
    if (btn) {
      btn.textContent = next ? '⌄' : '⌃';
      const label = next ? 'Show search and categories' : 'Hide search and categories';
      btn.setAttribute('aria-label', label);
      btn.title = label;
      btn.setAttribute('aria-expanded', String(!next));
    }
    if (next && activeCategory !== 'all') setActiveCategory('all'); // only when a filter is on: it scrolls the panel to the top
    syncPanelMaxHeight();
    try {
      localStorage.setItem('fireCouplePlanner.searchCollapsed.v1', next ? '1' : '0');
    } catch {}
  }
  export function loadSidebarPreference() {
    try {
      sidebarCollapsed = localStorage.getItem('fireCouplePlanner.sidebarCollapsed.v1') === '1';
      searchCollapsed = localStorage.getItem('fireCouplePlanner.searchCollapsed.v1') === '1';
    } catch {}
  }
  export function wireSidebarCollapse() {
    setSidebarCollapsed(sidebarCollapsed);
    document.getElementById('sidebarCollapseBtn').addEventListener('click', () => setSidebarCollapsed(!sidebarCollapsed));
    setSearchCollapsed(searchCollapsed);
    document.getElementById('searchCollapseBtn')?.addEventListener('click', () => setSearchCollapsed(!searchCollapsed));
  }
