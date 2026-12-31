// The built dist/Help.html in a browser, opened as a file: every page at phone and computer width, light and dark, the search, the
// links' anchors, the contents button, and that it asks the network for nothing.
//   node tests/help_page.js
require('./helpers/example-start');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const url = pathToFileURL(path.resolve(__dirname, '..', 'dist', 'Help.html')).href;
let failed = 0;
const ok = (name, pass, detail = '') => { if (!pass) { failed++; console.error(`FAIL ${name}${detail ? `: ${detail}` : ''}`); } };

(async () => {
  const browser = await chromium.launch();
  for (const [width, height, colorScheme] of [[390, 844, 'light'], [1280, 900, 'dark']]) {
    const at = `${width} px`;
    const page = await (await browser.newContext({ viewport: { width, height }, colorScheme })).newPage();
    page.setDefaultTimeout(5000);
    const outside = [], errors = [];
    page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) outside.push(r.url()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    ok(`${at}: opens on the contents`, await page.isVisible('article#index h1'));
    ok(`${at}: ${colorScheme} from the device`, await page.evaluate(() => document.documentElement.getAttribute('data-theme') === 'dark') === (colorScheme === 'dark'));
    if (width === 390) await page.click('#menuBtn'); // on the phone it is at the end of the contents list
    await page.click('#themeBtn');
    if (width === 390) await page.click('#menuBtn');
    ok(`${at}: the button switches light and dark`, await page.evaluate(() => document.documentElement.getAttribute('data-theme') === 'dark') === (colorScheme !== 'dark'));

    // Every page: it shows alone, under its name, and nothing is wider than the screen.
    const bad = await page.evaluate(async () => {
      const out = [];
      for (const a of document.querySelectorAll('article')) {
        location.hash = a.id;
        await new Promise((r) => addEventListener('hashchange', r, { once: true }));
        const on = [...document.querySelectorAll('article.on')];
        if (on.length !== 1 || on[0] !== a) out.push(`${a.id}: not the page shown`);
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push(`${a.id}: scrolls sideways`);
        for (const d of a.querySelectorAll('details')) d.open = true;
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push(`${a.id}: scrolls sideways when opened`);
      }
      return out;
    });
    ok(`${at}: every page`, bad.length === 0, bad.join('; '));

    // The popular questions stand on the front page, and each opens its page.
    await page.goto(`${url}#index`);
    const asked = page.locator('#index .ask a');
    ok(`${at}: popular questions`, await asked.count() >= 6);
    await asked.first().click();
    ok(`${at}: a popular question opens its page`, await page.waitForFunction(() => document.querySelector('article.on').id !== 'index').then(() => true, () => false));

    // A link into a page scrolls to its place.
    await page.goto(`${url}#glossary/ltc`);
    await page.waitForFunction(() => { const r = document.getElementById('glossary/ltc').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }, null, { timeout: 5000 }).catch(() => ok(`${at}: a link to a term shows it`, false));

    // The search: a term, a word inside a page, a phrase, nothing.
    const first = async (q) => { await page.fill('#q', q); return page.locator('#results li').first().textContent({ timeout: 2000 }).catch(() => ''); };
    ok(`${at}: search LTC`, /^LTC/.test(await first('LTC')), await first('LTC'));
    ok(`${at}: search 72(t)`, /72\(t\)/.test(await first('72(t)')), await first('72(t)'));
    ok(`${at}: search guardrails`, /guardrail/i.test(await first('guardrails')), await first('guardrails'));
    ok(`${at}: search roth conversion`, /Roth conversion/i.test(await first('roth conversion')), await first('roth conversion'));
    // Questions as people type them: filler words, other words for the same thing, other forms of a word, and a word no page has.
    for (const [q, want] of [
      ['how do I add my spouse', /spouse or partner/], ['add my income', /^Income/], ['401k', /^401\(k\)/], ['529', /^529 plan/], ['sabbatical', /in Income/], ['lost my job', /in Income/], ['lost my plan', /^My plan is gone/],
      ['move to another state', /^Moving to another state/], ['why did my tax go up', /^(Household and taxes|Income tax|Federal income tax|Tax-aware)/], ["what's a 401(k)", /^401\(k\)/], ['403(b)s', /^403\(b\)/], ['401 k', /^401\(k\)/],
      ['back up', /^(Save|How do I save or back up)/], ['how much do I need to retire', /^How much do I need to retire/], ['can I retire early', /^Can I retire early/], ['kids', /^Children/],
      ...['save my plan to another computer', 'move my plan to a new computer', 'transfer my plan to another device', 'send my plan to my laptop', 'use my plan on my phone'].map((q) => [q, /^(How do I move my plan|Move your plan) to another computer or phone/]),
      ['downsize', /in Housing|downsize/i], ['share of the limit', /limit/i], ['my plan is gone', /^My plan is gone/],
    ]) ok(`${at}: search "${q}"`, want.test(await first(q)), await first(q));
    await page.fill('#q', 'quit my job');
    ok(`${at}: search "quit my job" offers the retirement date`, (await page.locator('#results a[href="#retirement-date"]').count()) > 0);
    await page.fill('#q', 'zzqx roth');
    ok(`${at}: search names the word no page has`, /don't mention “zzqx”/.test(await page.textContent('#results')) && (await page.locator('#results li').count()) > 0);
    await page.fill('#q', 'zzqx');
    ok(`${at}: search without a match says so`, /Nothing found/.test(await page.textContent('#results')));
    await page.fill('#q', 'irmaa');
    await page.locator('#results a').first().click();
    ok(`${at}: a result opens its page and closes the search`, await page.waitForSelector('article.on').then(() => page.isHidden('#results'), () => false));

    if (width === 390) {
      await page.click('#menuBtn');
      ok('the Contents button opens the list', await page.isVisible('#nav summary'));
      const group = page.locator('#nav details[data-section="using"]');
      if (await group.getAttribute('open') === null) await group.locator('summary').click();
      await page.click('#nav a[href="#income"]');
      await page.waitForFunction(() => document.querySelector('article.on').id === 'income');
      ok('choosing a page closes the list', await page.isHidden('#nav summary'));
    }
    ok(`${at}: no page error`, errors.length === 0, errors.join('; '));
    ok(`${at}: nothing from the network`, outside.length === 0, outside.join(' '));
  }
  await browser.close();
  if (failed) process.exit(1);
  console.log('help page OK');
})().catch((e) => { console.error(e); process.exit(1); });
