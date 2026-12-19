// Preloaded by tests/ui_scripts.js (`node -r`) into every root UI script not in its SHOW_ALL_OFF list, and required at the top
// of tests/snapshot_ui.js and of each tests/ Playwright script that acts on a sidebar field: each browser context the script
// opens sets globalThis.__testShowAllSections before the page's own script runs. The page then displays every input section
// while the panel is open (the section filter is suspended, as during a search), the undo toast names no section, and at 820 px
// and under a first visit starts on the inputs view and a resize across 820 px does not switch to the dashboard. Everything
// else (the rail, the close button, Ctrl+B, the saved layout key, "Edit inputs" and the grid) works as in production, which
// never sets it. A single-script run of another root script needs `node -r ./tests/helpers/show-all-sections.js test_foo.js`.
const playwright = require('playwright');

const INIT = 'globalThis.__testShowAllSections = true;';

for (const type of [playwright.chromium, playwright.firefox, playwright.webkit]) {
  if (type.__showAllSections) continue;
  type.__showAllSections = true;
  const launch = type.launch.bind(type);
  type.launch = async (...args) => {
    const browser = await launch(...args);
    const newContext = browser.newContext.bind(browser);
    const newPage = browser.newPage.bind(browser);
    browser.newContext = async (...opts) => {
      const context = await newContext(...opts);
      await context.addInitScript(INIT);
      return context;
    };
    // A context's init script applies to every later navigation of its pages, this one's first goto included.
    browser.newPage = async (...opts) => {
      const page = await newPage(...opts);
      await page.context().addInitScript(INIT);
      return page;
    };
    return browser;
  };
}
