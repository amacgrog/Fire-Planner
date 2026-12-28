// Preloaded by tests/ui_scripts.js (`node -r`) into every root UI script not in its EXAMPLE_START_OFF list, and required at the top of
// each tests/*.js that launches a browser (tests/example_start.js checks it): each browser context the script opens sets
// globalThis.__testExampleStart before the page's own script runs. With no stored plan the page then starts on `defaults`, the example
// couple with every input answered, and Reset goes back to it; production starts on a blank plan (startPlan,
// src/shared/ui/plans/start-plan.js) and never sets the global. A single-script run of a root script needs
// `node -r ./tests/helpers/example-start.js test_foo.js`.
const playwright = require('playwright');

const INIT = 'globalThis.__testExampleStart = true;';

for (const type of [playwright.chromium, playwright.firefox, playwright.webkit]) {
  if (type.__exampleStart) continue;
  type.__exampleStart = true;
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
