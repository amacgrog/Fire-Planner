// The dashboard banners' collapse buttons and their saved choices

  // Each dashboard banner (the verdict, the moves card, the goal answers, the
  // "Fill these in next" card and "Worth a second look") gets a small
  // chevron in its top-right corner. Collapsing one shrinks it to its
  // headline (CSS, `.banner-collapsed`); nothing is hidden from the
  // renderers, which keep painting the full banner. A layout preference like
  // the open input section (layout-prefs.js): its own localStorage key, outside the gated autosave
  // blob, and never part of `state`. The goal answers' renderer replaces the
  // box's children on every paint, so it keeps the toggle (`paintAnswers`).
  const STORAGE_KEY = 'fireCouplePlanner.collapsedBanners.v1';
  const BANNERS = [
    ['planVerdict', 'the verdict'],
    ['movesCard', 'the moves'],
    ['goalAnswers', 'the goal answers'],
    ['guidanceCard', 'Fill these in next'],
    ['unusualAssumptionsBanner', 'Worth a second look'],
  ];
  let collapsedBanners = null; // a Set of collapsed ids, filled by wireCollapsibleBanners()

  function setBannerCollapsed(id, name, next) {
    const banner = document.getElementById(id);
    if (!banner) return;
    banner.classList.toggle('banner-collapsed', next);
    const btn = banner.querySelector(':scope > .banner-toggle');
    if (btn) {
      btn.textContent = next ? '▸' : '▾';
      const label = (next ? 'Expand ' : 'Collapse ') + name;
      btn.setAttribute('aria-label', label);
      btn.title = label;
      btn.setAttribute('aria-expanded', String(!next));
    }
    if (next) collapsedBanners.add(id);
    else collapsedBanners.delete(id);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...collapsedBanners]));
    } catch {}
  }

  // Opens one banner (the wizard's close lands on the guidance card, whose goal chips a collapsed card hides).
  export function expandBanner(id) {
    const entry = BANNERS.find(([bid]) => bid === id);
    if (entry && collapsedBanners) setBannerCollapsed(id, entry[1], false);
  }
  export function wireCollapsibleBanners() {
    collapsedBanners = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (Array.isArray(saved)) collapsedBanners = new Set(saved.filter((id) => typeof id === 'string'));
    } catch {}
    for (const [id, name] of BANNERS) {
      const banner = document.getElementById(id);
      if (!banner) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'banner-toggle';
      btn.addEventListener('click', () => setBannerCollapsed(id, name, !banner.classList.contains('banner-collapsed')));
      banner.append(btn);
      setBannerCollapsed(id, name, collapsedBanners.has(id));
    }
  }
