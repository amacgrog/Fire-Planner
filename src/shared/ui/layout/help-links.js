// The links into the help file (Help.html, beside the planner): the open section's page, and a note where the file may be missing

  // The help page of each input section (tests/help_content.js checks that every page exists).
  const HELP_PAGES = {
    profile: 'household', timeline: 'timeline', income: 'income', spending: 'spending', housing: 'housing', assets: 'savings',
    markets: 'markets', benefits: 'benefits', strategy: 'strategy-settings', survivor: 'survivor', scenarios: 'scenarios', layout: 'finding-your-way',
  };
  export function syncPanelHelp(section, name) {
    const link = document.getElementById('panelHelpLink');
    link.setAttribute('href', `Help.html${HELP_PAGES[section] ? `#${HELP_PAGES[section]}` : ''}`);
    link.setAttribute('aria-label', `Help: ${name}`);
  }
  // A planner opened as a file cannot see whether Help.html lies beside it, so the note says what to do if nothing opened.
  export function wireHelpLinks() {
    const toast = document.getElementById('helpToast');
    document.getElementById('helpToastClose').addEventListener('click', () => { toast.hidden = true; });
    if (/^https?:$/.test(location.protocol)) return;
    document.addEventListener('click', (e) => {
      if (e.target.closest?.('a[href^="Help.html"]')) toast.hidden = false;
    });
  }
