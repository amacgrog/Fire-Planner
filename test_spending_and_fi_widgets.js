// Ad-hoc Playwright check for: spending changes as an add-as-you-go list,
// Additional expenses living under the Spending rail pill, and the new top
// dashboard tiles (nest-egg numbers with a safe-withdrawal-rate box).
// Run: node test_spending_and_fi_widgets.js
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');
const fs = require('fs');
const os = require('os');
const path = require('path');

const FILES = ['Planner_US.html', 'Planner_Canada.html'];
let failures = 0;
const check = (cond, msg) => {
  if (!cond) {
    failures++;
    console.log('  FAIL:', msg);
  }
};
const near = (a, b, tol = 0.5) => Math.abs(a - b) <= tol;
const parseCompact = (t) => {
  const m = String(t).replace(/,/g, '').match(/([\d.]+)\s*([KMB]?)/);
  return m ? parseFloat(m[1]) * { '': 1, K: 1e3, M: 1e6, B: 1e9 }[m[2]] : NaN;
};

async function open(browser, file, viewport = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + plannerPath(file));
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelectorAll('details.group').forEach((d) => (d.open = true)));
  return { ctx, page, errors };
}
const rows = (page) => page.evaluate(() => window.fireProjectionRows.map((r) => ({ ...r })));
const num = (page, id) => page.$eval(id, (e) => Number(String(e.value).replace(/[^0-9.\-]/g, '')));
// Retirement balances: Canada has RRSP/TFSA fields; the US planner has four accounts per partner
// (a partner B account is ignored in single-person mode, which this test does not use).
async function retirementTotal(page) {
  if (await page.$('#trad401kA')) {
    let t = 0;
    for (const id of ['tradIraA', 'trad401kA', 'rothIraA', 'roth401kA', 'tradIraB', 'trad401kB', 'rothIraB', 'roth401kB']) t += await num(page, '#' + id);
    return t;
  }
  return (await num(page, '#rrspA')) + (await num(page, '#rrspB')) + (await num(page, '#tfsaA')) + (await num(page, '#tfsaB'));
}
async function fill(page, sel, v) {
  await page.fill(sel, String(v));
  await page.evaluate(() => window.__test_flushRender());
}
const atAge = (rs, age) => rs.find((r) => r.age === age);

async function run(browser, file) {
  console.log(`[${file}]`);
  const { ctx, page, errors } = await open(browser, file);
  const ageA = await num(page, '#ageA'),
    infl = (await num(page, '#inflation')) / 100,
    spending = await num(page, '#spending');
  const yr = (a) => a - ageA;
  const base = await rows(page);
  // The line under the spending box: what a retired year costs in all, and that it follows an edit.
  const inAll = () => page.evaluate(() => { const m = document.getElementById('spendingTotalNote').textContent; return { text: m, total: Number(m.match(/about \$([\d,]+)/)[1].replace(/,/g, '')) }; });
  const said = await inAll(),
    first = base.find((r) => !r.working);
  check(/^In all, about \$[\d,]+ a year once retired \(A \d+ \/ B \d+\), before tax: \$[\d,]+ everyday, \$[\d,]+ home, \$[\d,]+ health\. In today's dollars\.$/.test(said.text), 'the costs in all: ' + said.text);
  check(near(said.total, (first.expenses - first.lumpExpense) / Math.pow(1 + infl, first.year), 150), `they are the year's: ${said.total}`);
  await fill(page, '#spending', spending + 10000);
  check((await inAll()).total === said.total + 10000, 'they follow the spending');
  await fill(page, '#spending', spending);

  // --- Spending changes: add-as-you-go list
  check((await page.$$('#spendingTierFields .dyn-row')).length === 0, 'no spending changes by default');
  check(!/up to 5/i.test(await page.$eval('#spendingTiersGroup', (e) => e.textContent)), '"up to 5" wording is gone');
  await page.click('[data-dyn-add="spendingTiers"]');
  await page.waitForTimeout(80);
  await fill(page, '#tier0Amount', 80000);
  await fill(page, '#tier0StartAge', 60);
  await fill(page, '#tier0EndAge', 70);
  let rs = await rows(page);
  check(near(atAge(rs, 60).baseSpend, 80000 * Math.pow(1 + infl, yr(60)), 1), 'change replaces spending from its start age, grown with inflation: ' + atAge(rs, 60).baseSpend);
  check(near(atAge(rs, 59).baseSpend, atAge(base, 59).baseSpend), 'unchanged before the start age');
  check(near(atAge(rs, 71).baseSpend, atAge(base, 71).baseSpend), 'spending reverts to the base figure after the end age');
  check(near(atAge(rs, 70).baseSpend, 80000 * Math.pow(1 + infl, yr(70)), 1), 'end age is inclusive');
  check(!(await page.$eval('#tier0Growth', (e) => e.closest('[data-dyn-wrap]').hidden)) === false, 'own growth hidden while following inflation');
  await page.uncheck('#tier0FollowGrowth');
  await fill(page, '#tier0Growth', 0);
  rs = await rows(page);
  check(near(atAge(rs, 65).baseSpend, 80000, 0.5), 'own 0% growth keeps the change flat: ' + atAge(rs, 65).baseSpend);
  await fill(page, '#tier0Growth', 4);
  rs = await rows(page);
  check(near(atAge(rs, 65).baseSpend, 80000 * Math.pow(1.04, yr(65)), 1), 'own growth rate applies');
  // overlap: later start wins
  await page.click('[data-dyn-add="spendingTiers"]');
  await page.waitForTimeout(80);
  await fill(page, '#tier1Amount', 50000);
  await fill(page, '#tier1StartAge', 65);
  await fill(page, '#tier1EndAge', 67);
  rs = await rows(page);
  check(near(atAge(rs, 66).baseSpend, 50000 * Math.pow(1 + infl, yr(66)), 1), 'overlapping changes: the one that started later wins');
  check(near(atAge(rs, 68).baseSpend, 80000 * Math.pow(1.04, yr(68)), 1), 'earlier change resumes after the later one ends');
  const st = await page.$eval('#spendingGroupState', (e) => e.textContent);
  check(/2 spending change/.test(st), 'spending summary counts changes: ' + st);
  // remove + undo
  await page.click('#spendingTierFields [data-dyn-remove="1"]');
  await page.waitForTimeout(150);
  check((await page.$$('#spendingTierFields .dyn-row')).length === 1, 'spending change removed');
  await page.click('#undoToastBtn');
  await page.waitForTimeout(300);
  check((await page.$$('#spendingTierFields .dyn-row')).length === 2, 'undo restores it');
  // 10 cap
  for (let i = 0; i < 12; i++) {
    const b = await page.$('[data-dyn-add="spendingTiers"]');
    if (await b.isDisabled()) break;
    await b.click();
    await page.waitForTimeout(30);
  }
  check((await page.$$('#spendingTierFields .dyn-row')).length === 10, 'spending changes cap at 10');

  // --- Section membership
  const cat = (sel) => page.getAttribute(sel, 'data-cat');
  check((await cat('#extraExpensesGroup')) === 'spending', 'Additional expenses is in the spending category');
  check((await cat('#lumpExpensesGroup')) === 'spending', 'One-time expenses is in the spending category');
  check((await cat('#otherLoansGroup')) === 'spending', 'Other loans is in the spending category');
  check((await cat('#otherIncomeGroup')) === 'income', 'Additional income is in the income category');
  check((await page.$eval('#preRetireHealthGroupState', (e) => e.closest('details').dataset.cat)) === 'benefits', 'Pre-retirement healthcare is in the benefits category');
  // Which groups a rail section shows (the real filter, without the show-all preload): test_input_rail.js check 3.

  // --- Dashboard tiles
  const tiles = await page.$$eval('.metrics-primary .metric .kicker', (n) => n.map((x) => x.textContent.trim()));
  check(tiles.length === 2, 'two primary tiles (got ' + tiles.length + ')');
  check(/Investable at retirement/.test(tiles[0]) && /last through|run out at/i.test(tiles[1]), 'primary tile order: ' + tiles.join(' | '));
  check(!!(await page.$('#moreResultsCard #fiNumber')) && !!(await page.$('#moreResultsCard #fireNumber')), 'both nest eggs are in More results');
  check(!!(await page.$('#moreResultsCard #dashHistSuccess')), 'Historical success moved into More results');
  check(!(await page.locator('#fireNumber').isVisible()), 'the rule-of-thumb nest egg waits in the closed More results');
  await page.click('#moreResultsCard > summary');
  check(await page.locator('#fireNumber').isVisible(), 'and shows once it is opened');
  // The retire ages: in the verdict's text, and on their own line once it is collapsed.
  const ra = await num(page, '#retireAgeA'),
    rb = await num(page, '#retireAgeB');
  const verdict = await page.$eval('#planVerdictText', (e) => e.textContent);
  check(verdict.includes(ra === rb ? `Retiring at ${ra}` : `Retiring at A ${ra} / B ${rb}`), `the verdict names the retirement ages: "${verdict}" vs A ${ra} / B ${rb}`);
  check((await page.$eval('#planVerdictRetire', (e) => e.textContent)) === `Retire at ${ra} · ${rb}` && !(await page.locator('#planVerdictRetire').isVisible()), 'the ages line is hidden while the verdict is open');
  await page.click('#planVerdict > .banner-toggle');
  check(await page.locator('#planVerdictRetire').isVisible(), 'and shown once it is collapsed');
  await page.click('#planVerdict > .banner-toggle');
  // The figures join the verdict into one sheet: no gap between them, one surface.
  const joined = await page.evaluate(() => {
    const v = document.getElementById('planVerdict'), m = document.querySelector('.metrics-primary');
    return { gap: m.getBoundingClientRect().top - v.getBoundingClientRect().bottom, same: getComputedStyle(v).backgroundColor === getComputedStyle(m).backgroundColor };
  });
  check(Math.abs(joined.gap) <= 1.5 && joined.same, `the figures sit on the verdict's sheet: ${JSON.stringify(joined)}`);
  // Rate boxes: no spinner arrows, explained by an info bubble rather than a hover tooltip
  check((await page.$eval('.swr-input', (e) => getComputedStyle(e).appearance)) === 'textfield', 'rate box has no spinner arrows');
  check(!(await page.$('.swr-row[title]')) && !(await page.$('.swr-input[title]')), 'no hover tooltip on the rate row');
  const tips = await page.$$('.swr-row .info-tip');
  check(tips.length === 2, 'info icon beside both withdrawal-rate labels');
  await tips[0].click();
  check((await page.locator('#infoBubble').isVisible()) && /first year of retirement/.test(await page.locator('#infoBubble').textContent()), 'info bubble explains the withdrawal rate');
  await page.keyboard.press('Escape');
  check((await tips[0].getAttribute('data-tip')).split(/[.!?]\s/).length === 1, 'withdrawal-rate explanation is a single sentence');
  // Headline tiles: the two always share a row
  const colsAt = async (w) => {
    await page.setViewportSize({ width: w, height: 900 });
    await page.waitForTimeout(250);
    return page.$eval('.metrics-primary', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  };
  for (const w of [1900, 1440, 1000]) check((await colsAt(w)) === 2, `two across at ${w} px`);
  await page.setViewportSize({ width: 1280, height: 900 });

  // Safe withdrawal rate
  const swr = await page.$$('.swr-input');
  check(swr.length === 2 && (await swr[0].inputValue()) === '4' && (await swr[1].inputValue()) === '4', 'both tiles default to a 4% rate');
  const fi4 = parseCompact(await page.$eval('#fiNumber', (e) => e.textContent)),
    fire4 = parseCompact(await page.$eval('#fireNumber', (e) => e.textContent));
  // The retirement nest egg follows the dollar view; its funded percent compares today's dollars in both.
  const dollarView = (id) => page.evaluate((b) => { document.getElementById(b).click(); window.__test_flushRender(); return [document.getElementById('fireNumber').textContent, document.getElementById('fireNumberFunded').textContent, document.getElementById('fiNumber').textContent]; }, id);
  const future = await dollarView('nominalBtn'),
    today = await dollarView('realBtn');
  check(parseCompact(future[0]) > parseCompact(today[0]) && future[1] === today[1] && future[2] === today[2], `the retirement nest egg follows the dollar view, the funded percent does not (${today} / ${future})`);
  await swr[0].fill('5');
  await page.evaluate(() => window.__test_flushRender());
  await page.waitForTimeout(150);
  const fi5 = parseCompact(await page.$eval('#fiNumber', (e) => e.textContent)),
    fire5 = parseCompact(await page.$eval('#fireNumber', (e) => e.textContent));
  check(near(fi5 / fi4, 0.8, 0.05) && near(fire5 / fire4, 0.8, 0.05), `5% rate scales both numbers by 20/25 (${fi5 / fi4}, ${fire5 / fire4})`);
  check((await swr[1].inputValue()) === '5', 'the two rate boxes stay in sync');
  const funded = parseInt((await page.$eval('#fiNumberSub', (e) => e.textContent)).replace(/^You have /, ''), 10);
  const liquid =
    (await num(page, '#taxable')) + (await retirementTotal(page)) + (await num(page, '#cash')) + ((await page.$('#fhsa')) ? await num(page, '#fhsa') : 0);
  check(/liquid/i.test(await page.$eval('#fiNumberSub', (e) => e.textContent)), 'funded % is labeled as liquid assets');
  check(Number.isFinite(funded), 'funded % is a number: ' + funded);
  // funded% = liquid / fiNumber(unrounded); verify within the rounding of the compact display
  check(Math.abs(funded - (liquid / fi5) * 100) < 3, `funded % uses liquid assets only (${funded} vs ${(liquid / fi5) * 100})`);
  await swr[0].fill('');
  await page.keyboard.press('Tab');
  check((await swr[0].inputValue()) === '5', 'empty/invalid entry reverts on blur');
  await page.reload();
  await page.waitForTimeout(400);
  check((await page.$eval('.swr-input', (e) => e.value)) === '5', 'rate persists across reload');

  // Bond years 0: the retirement nest egg is still a year of retirement spending × the multiple (it read the empty bond
  // ladder's first tranche, so $0), and a household rich enough reaches it.
  const setField = (id, v) =>
    page.evaluate(([id, v]) => {
      const el = document.getElementById(id);
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, [id, v]);
  await setField('bondYears', '0');
  await setField('taxable', '3000000');
  await page.evaluate(() => window.__test_flushRender());
  const fire0 = parseCompact(await page.$eval('#fireNumber', (e) => e.textContent));
  check(fire0 > 0, `bondYears 0: retirement nest egg is above $0 (${await page.$eval('#fireNumber', (e) => e.textContent)})`);
  check(!/^you have 0%/.test(await page.$eval('#fireNumberFunded', (e) => e.textContent)), 'bondYears 0: funded % is not 0%');
  check(!/Beyond/.test(await page.$eval('#fiRetireAge', (e) => e.textContent)), 'bondYears 0: a rich household reaches the nest egg');

  // The tile's age is a run that keeps working: hidden once nobody works, back when somebody does.
  const ageTile = () => page.$eval('#fiRetireAgeTile', (e) => [e.hidden, document.getElementById('fiRetireAge').textContent]);
  check((await ageTile())[0] === false, 'the age tile shows while somebody works');
  const ages = await page.evaluate(() => { const st = window.__test_getState(); return { ageA: st.ageA, ageB: st.ageB, retireAgeA: st.retireAgeA, retireAgeB: st.retireAgeB }; });
  const retireAt = async (now) => {
    for (const p of ['A', 'B']) await setField('retireAge' + p, String(now ? ages['age' + p] : ages['retireAge' + p]));
    await page.evaluate(() => window.__test_flushRender());
  };
  await retireAt(true);
  check(JSON.stringify(await ageTile()) === '[true,""]', 'the age tile is hidden once both are retired: ' + JSON.stringify(await ageTile()));
  await setField('retireAgeB', String(ages.retireAgeB));
  await page.evaluate(() => window.__test_flushRender());
  // The $3M above already covers the nest egg: nothing to keep working for, and no "sooner".
  const covered = await page.evaluate(() => document.getElementById('fiRetireAgeSub').textContent);
  check(covered === 'Your savings already cover it.', 'the age tile when savings already cover the nest egg: ' + covered);
  await setField('taxable', '100000');
  await page.evaluate(() => window.__test_flushRender());
  const half = await page.evaluate(() => [document.getElementById('fiRetireAgeTile').hidden, document.getElementById('fiRetireAgeSub').textContent]);
  check(half[0] === false && /if you both worked and saved\./i.test(half[1]), 'one partner retired: the run has both working, and the line says so: ' + JSON.stringify(half));
  await setField('taxable', '3000000');
  await retireAt(false);
  check((await ageTile())[0] === false && /^(Age \d+|Beyond)/.test((await ageTile())[1]), 'and back when they work again');

  // Mobile
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  check(!overflow, 'no horizontal overflow at 390px');
  check(errors.length === 0, 'no page errors: ' + errors.join('; '));
  await ctx.close();

  // --- Legacy fixed-slot spending tiers carry over unchanged
  const S = process.env.MAIN_DIR;
  if (S) {
    const legacy = {
      spendingTiers: [
        { enabled: true, age: 62, amount: 70000 },
        { enabled: false, age: 70, amount: 10000 },
        { enabled: true, age: 75, amount: 55000 },
        { enabled: false, age: 65, amount: 60000 },
        { enabled: false, age: 65, amount: 60000 },
      ],
    };
    const get = async (f) => {
      const c = await open(browser, f);
      const tmp = path.join(os.tmpdir(), 'lg' + Math.random() + '.json');
      fs.writeFileSync(tmp, JSON.stringify({ firePlannerScenario: true, schemaVersion: 1, name: 'x', state: legacy }));
      await c.page.setInputFiles('#importScenarioInput', tmp);
      await c.page.waitForTimeout(500);
      const l = await c.page.$$('[data-load]');
      if (l.length) await l[l.length - 1].click();
      await c.page.waitForTimeout(500);
      const r = await c.page.evaluate(() => JSON.stringify(window.fireProjectionRows.map((x) => x.baseSpend)));
      const n = (await c.page.$$('#spendingTierFields .dyn-row')).length;
      await c.ctx.close();
      return { r, n };
    };
    const a = await get(path.join(S, 'main_' + (file.includes('US') ? 'US' : 'Canada') + '.html')),
      b = await get(plannerPath(file));
    check(a.r === b.r, 'legacy spending tiers reproduce main\'s baseSpend exactly');
    check(b.n === 2, 'only enabled legacy tiers become rows (got ' + b.n + ')');
  }
}

// US: "Healthcare before Medicare" is a Benefits group after the Benefits group (pensions), before Medical costs and HSA and Survivor planning, open on load, and holds the pre-65 premium, the ACA and
// Medicaid switches and the payroll premiums (feedback 2026-11-29, piece 3). Its own page: open() opens every group.
async function healthGroupUS(browser) {
  console.log('Planner_US.html: Healthcare before Medicare group');
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('file://' + plannerPath('Planner_US.html'));
    await page.waitForFunction(() => Array.isArray(window.fireProjectionRows));
    const info = await page.evaluate(() => {
      const g = document.getElementById('preRetireHealthGroup');
      const ri = document.getElementById('retireIncomeHealthGroupState').closest('details.group');
      const ids = ['healthcare', 'acaEnabled', 'acaEnhanced', 'medicaidWhenEligible', 'healthPremiumA', 'healthPremiumB',
        'employerCoversSpouseA', 'employerCoversSpouseB', 'payFrequency'];
      return {
        placed: !!g && g.dataset.cat === 'benefits' && g.previousElementSibling === ri
          && g.nextElementSibling === document.getElementById('medicalGroup')
          && g.nextElementSibling.nextElementSibling === document.getElementById('survivorGroup'),
        open: !!(g && g.open),
        title: g ? g.querySelector('.group-title').textContent : null,
        inside: ids.filter((id) => !g || document.getElementById(id).closest('details.group') !== g),
        riHasHealthcare: !!document.getElementById('retireIncomeHealthGroupState').closest('details.group').querySelector('#healthcare'),
      };
    });
    const tag = `${viewport.width}px: `;
    check(info.placed, tag + 'Healthcare before Medicare is a Benefits group after the Benefits group, then Medical costs and HSA, then Survivor planning');
    check(info.open, tag + 'it is open on load');
    check(info.title === 'Healthcare before Medicare', tag + 'its title (got ' + info.title + ')');
    check(info.inside.length === 0, tag + 'it holds every pre-65 and payroll premium field (outside: ' + info.inside.join(', ') + ')');
    check(!info.riHasHealthcare, tag + 'the pre-65 premium left the Benefits group');
    if (viewport.width === 390) {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      check(!overflow, tag + 'no horizontal overflow with the group open');
    } else {
      const summaries = () => page.evaluate(() => {
        window.__test_flushRender();
        return {
          h: document.getElementById('preRetireHealthGroupState').textContent,
          ri: document.getElementById('retireIncomeHealthGroupState').textContent,
        };
      });
      const setAca = async (on) => {
        await page.evaluate((v) => {
          const el = document.getElementById('acaEnabled');
          if (el.checked !== v) el.click();
        }, on);
      };
      await setAca(true);
      let s = await summaries();
      check(/\/yr before 65/.test(s.h), 'summary names the pre-65 premium: ' + s.h);
      check(/ACA on/.test(s.h), 'summary says ACA on with the switch on: ' + s.h);
      check(!/ACA/.test(s.ri), 'Benefits summary no longer names the ACA: ' + s.ri);
      await setAca(false);
      s = await summaries();
      check(!/ACA on/.test(s.h), 'summary drops ACA on with the switch off: ' + s.h);
    }
    check(errors.length === 0, tag + 'no page errors: ' + errors.join(' | '));
    await ctx.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  for (const f of FILES) await run(browser, f);
  await healthGroupUS(browser);
  await browser.close();
  console.log(failures ? `\n${failures} FAILURE(S)` : '\nAll spending/FI-widget checks passed.');
  process.exit(failures ? 1 : 0);
})();
