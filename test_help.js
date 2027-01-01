// The planners' links into the help: the top bar's Help, each input section's Help, the note where the file may be missing.
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const dist = (f) => pathToFileURL(path.resolve(__dirname, 'dist', f)).href;
let failed = 0;
const ok = (name, pass, detail = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : ` ${detail}`}`); if (!pass) failed++; };
const opened = async (page, act) => {
  const [popup] = await Promise.all([page.waitForEvent('popup'), act()]);
  await popup.waitForLoadState();
  const at = await popup.evaluate(() => [location.pathname.split('/').pop(), document.querySelector('article.on')?.id]);
  await popup.close();
  return at.join('#');
};

// Every trust link of a planner from a cold open at both widths: Canada's land on the Canadian part, which says itself who did the checks.
async function trustLinks(browser, page, file) {
  const canada = file === 'Planner_Canada.html';
  const hrefs = await page.$$eval('a[href^="Help.html#trust"]', (as) => as.map((a) => a.getAttribute('href')));
  ok(`${file}: its trust links go to ${canada ? 'the Canadian part' : 'the page'}`, hrefs.length >= 3 && hrefs.every((h) => h === (canada ? 'Help.html#trust/canada' : 'Help.html#trust')), hrefs.join(' '));
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const help = await browser.newPage({ viewport });
    await help.goto(dist(hrefs[0].split('#')[0]) + '#' + hrefs[0].split('#')[1]);
    const seen = await help.evaluate(() => {
      const inView = (el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; };
      const on = document.querySelector('article.on');
      const h = [...on.querySelectorAll('h2, h3')].find((e) => /^The Canadian planner/.test(e.textContent));
      const said = [...on.querySelectorAll('p')].filter((p) => /no tax professional has reviewed it/i.test(p.textContent) && inView(p));
      return { heading: !!h && inView(h), top: scrollY < 5, below: said.some((p) => h && p.getBoundingClientRect().top > h.getBoundingClientRect().top) };
    });
    if (canada) ok(`${file}: at ${viewport.width} the Canadian part is on screen, and says no tax professional has reviewed it`, seen.heading && seen.below, JSON.stringify(seen));
    else ok(`${file}: at ${viewport.width} the page opens at its top`, seen.top && !seen.heading, JSON.stringify(seen));
    await help.close();
  }
}

// The places inside a page that the landing page and the trust page link to: each opens with its heading on screen.
async function partLinks(browser) {
  for (const [hash, heading] of [['trust/fixed', /^What checking found/], ['trust/canada', /^The Canadian planner/], ['checks/todo', /^Still to do/]]) {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      await page.goto(`${dist('Help.html')}#${hash}`);
      const seen = await page.evaluate(() => [...document.querySelectorAll('article.on h2')].filter((h) => { const r = h.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }).map((h) => h.textContent));
      ok(`Help.html#${hash} at ${width}: its heading is on screen`, seen.some((t) => heading.test(t)), seen.join(' | '));
      await page.close();
    }
  }
}

(async () => {
  const browser = await chromium.launch();
  await partLinks(browser);
  for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(dist(file));
    ok(`${file}: no note before a click`, await page.isHidden('#helpToast'));
    ok(`${file}: Help opens the contents`, (await opened(page, () => page.click('#helpBtn'))) === 'Help.html#index');
    ok(`${file}: opened as a file, the note says what to do if nothing opened`, await page.isVisible('#helpToast'));
    await page.click('#helpToastClose');
    ok(`${file}: the note closes`, await page.isHidden('#helpToast'));
    // The line in the verdict: what was checked, with a way to the trust page. A collapsed verdict hides it.
    const checked = await page.innerText('#planVerdictChecked');
    ok(`${file}: the verdict says what was checked`, (file === 'Planner_US.html' ? /1,224 test households\. State tax is an estimate/ : /849 of 960 test returns\. Quebec has been checked less/).test(checked), checked);
    ok(`${file}: its link opens the trust page`, (await opened(page, () => page.click('#planVerdictChecked a'))) === 'Help.html#trust');
    await trustLinks(browser, page, file);
    await page.click('#planVerdict > .banner-toggle');
    ok(`${file}: a collapsed verdict hides the line`, await page.isHidden('#planVerdictChecked'));
    await page.click('#planVerdict > .banner-toggle');
    const cats = await page.$$eval('#categoryRail button[data-cat]', (bs) => bs.filter((b) => !b.hidden).map((b) => b.dataset.cat));
    const seen = {};
    for (const cat of cats) {
      await page.evaluate((c) => window.__test_openSection(c), cat);
      seen[cat] = (await page.getAttribute('#panelHelpLink', 'href')).split('#')[1];
    }
    ok(`${file}: each section has its own help page`, new Set(Object.values(seen)).size === cats.length && !Object.values(seen).includes(undefined), JSON.stringify(seen));
    await page.evaluate(() => window.__test_openSection('income'));
    ok(`${file}: a section's Help opens its page`, (await opened(page, () => page.click('#panelHelpLink'))) === 'Help.html#income');

    const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await phone.goto(dist(file));
    await phone.evaluate(() => window.__test_openSection(null));
    const short = await phone.evaluate(() => { const a = document.querySelector('#planVerdictChecked .checked-short'); return { shown: a.checkVisibility(), full: document.querySelector('#planVerdictChecked .checked-full').checkVisibility(), lines: a.getClientRects().length, text: a.textContent }; });
    ok(`${file}: on the phone the verdict says what was checked in one line`, short.shown && !short.full && short.lines === 1 && /state estimated|Quebec less so/.test(short.text), JSON.stringify(short));
    await phone.click('#topbarMoreBtn');
    ok(`${file}: on the phone Help is in the menu`, await phone.isVisible('#helpBtn') && (await phone.getAttribute('#helpBtn', 'role')) === 'menuitem');
    ok(`${file}: on the phone it opens too`, (await opened(phone, () => phone.click('#helpBtn'))) === 'Help.html#index');
    ok(`${file}: the menu closes`, await phone.isHidden('#helpBtn'));
    ok(`${file}: no sideways scrolling`, await phone.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    ok(`${file}: no page error`, errors.length === 0, errors.join('; '));
  }
  const landing = await browser.newPage();
  await landing.goto(dist('index.html'));
  await landing.click('a[href="Help.html"]');
  ok('the landing page links to the help', /Help\.html$/.test(landing.url()));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
