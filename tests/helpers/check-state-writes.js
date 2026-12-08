// Preloaded by tests/ui_scripts.js (`node -r`) into every root UI script: each browser context sets globalThis.__testCheckStateWrites
// before the page runs, the page's edit module then warns "state written outside applyEdit: <keys>" once per key set, and this
// preload counts the keys and, at process exit, writes <STATE_WRITES_DIR>/<script>.json ({ key: count }). Report mode only.
const fs = require('fs');
const path = require('path');
const playwright = require('playwright');

const INIT = 'globalThis.__testCheckStateWrites = true;';
const PREFIX = 'state written outside applyEdit: ';
const counts = {};

const watched = new WeakSet(); // Browser.newPage calls newContext internally: watch each context once

async function watch(context) {
  if (watched.has(context)) return;
  watched.add(context);
  try { await context.addInitScript(INIT); } catch (e) { /* report mode never fails a run */ }
  const listen = (page) => page.on('console', (msg) => {
    const text = msg.text();
    if (!text.startsWith(PREFIX)) return;
    for (const key of text.slice(PREFIX.length).split(', ')) counts[key] = (counts[key] || 0) + 1;
  });
  context.pages().forEach(listen);
  context.on('page', listen);
}

for (const type of [playwright.chromium, playwright.firefox, playwright.webkit]) {
  const launch = type.launch.bind(type);
  type.launch = async (...args) => {
    const browser = await launch(...args);
    const newContext = browser.newContext.bind(browser);
    const newPage = browser.newPage.bind(browser);
    browser.newContext = async (...opts) => {
      const context = await newContext(...opts);
      await watch(context);
      return context;
    };
    browser.newPage = async (...opts) => {
      const page = await newPage(...opts);
      await watch(page.context());
      return page;
    };
    return browser;
  };
}

process.on('exit', () => {
  const dir = process.env.STATE_WRITES_DIR;
  if (!dir) return;
  const script = path.basename(process.argv[1] || 'script', '.js');
  fs.writeFileSync(path.join(dir, script + '.json'), JSON.stringify(counts));
});
