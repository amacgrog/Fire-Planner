// Shared by the fresh-start browser scripts (test_fresh_*.js): both planners, a page opened as a first visitor opens it (no stored plan and
// no test start), and what "no result on the page" means.
const path = require('path');
const { pathToFileURL } = require('url');

const PLANNERS = [
  { name: 'US', file: 'Planner_US.html', key: 'fireCouplePlanner.massachusettsOffline.v1' },
  { name: 'Canada', file: 'Planner_Canada.html', key: 'fireCouplePlanner.canadaOffline.v1' },
];
const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 900 }];

function reporter(name) {
  let pass = 0, fail = 0;
  const ok = (what, cond, detail) => {
    if (cond) pass++;
    else {
      fail++;
      console.log(`FAIL: ${what}${detail === undefined ? '' : ' -- ' + JSON.stringify(detail).slice(0, 900)}`);
    }
  };
  const done = () => {
    console.log(`${name}: ${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  };
  return { ok, done };
}

async function openPlanner(browser, P, { viewport = SIZES[1], context = null, store = null, ok, label = P.name } = {}) {
  const ctx = context ?? (await browser.newContext({ viewport }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(30000); // ten pages load at once, on a slow runner
  page.on('pageerror', (e) => ok(`${label}: no page error`, false, e.stack));
  await page.addInitScript(() => {
    window.__tools = [];
    document.modelContext = { registerTool: (t) => window.__tools.push(t) };
  });
  const url = pathToFileURL(path.join(__dirname, '..', '..', 'dist', P.file)).href;
  await page.goto(url);
  if (store !== null) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [P.key, store]);
    await page.goto('about:blank');
    await page.goto(url);
  }
  return page;
}
const tool = (page, name, input = {}) => page.evaluate(([n, i]) => window.__tools.find((t) => t.name === n).execute(i), [name, input]);

// Every piece of text in the results area and the printed report outside the setup panel, as { where, text }. A blank first visit gives the
// page's own wording (the scenario card's settings and two notes about the inputs are not results); on an unfinished plan any other text with a digit in it is a result that stayed behind.
const resultTexts = (page) =>
  page.evaluate(() => {
    const out = [];
    for (const root of [document.querySelector('.content'), document.getElementById('printReport'), document.getElementById('planStatusBar')]) {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const el = walk.currentNode.parentElement,
          text = walk.currentNode.textContent.trim();
        if (text && !el.closest('#setupPanel, #planStatusText, script, style, #exploreScreen, #marketScenarioCard, #stateTaxNote, #bondGlideMethodNote')) out.push(`${el.closest('[id]')?.id}: ${text}`);
      }
    }
    return out;
  });
const leftBehind = (texts, blank) => [...new Set(texts)].filter((t) => /\d/.test(t.slice(t.indexOf(':'))) && !blank.has(t));

module.exports = { PLANNERS, SIZES, reporter, openPlanner, tool, resultTexts, leftBehind };
