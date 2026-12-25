// Bond reserve UI check (CI: `npm run test:ui`), both planners: "Start with it held" on a plan retiring in 5 years changes year 0's
// bonds (held: the whole reserve from year 0; build: the first step of the ramp). A plan retiring now keeps Build (held is opt-in);
// Canada shows the hint that the reserve is built over its first years, which hides once Held is picked; the US (bond reserve
// Step 4) buys the reserve on day one inside the retirement accounts, so year 0's bonds equal Held's when it fits, the note says so,
// and a small-accounts household's note gives the shortfall. No horizontal overflow at 390x844. US only: "Bonds you own now" (the
// sliders: hidden with Held, shown with Build; the traditional slider raises year 0's bonds on a plan retiring in 10 years, its readout
// gives dollars and years, Undo restores 0, the over-the-reserve line with the glide on; the split note when the owned bonds set the
// split); when a Build plan buys (H14: hidden for Held, a plan retiring now and with no reserve or bridge, shown for a later Build plan;
// "Now" changes year 0's bonds and Undo restores them; the "Build it up" button); the glide field (bondGlideYears) empties the reserve
// from retirement + N on; the bridge field (bridgeBondYears) on a 52-year-old retiring now changes year 0's bonds, a small brokerage
// shows the shortfall line, and a large one does not. Run: node test_bond_reserve.js (after npm run build)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const PLANNERS = [
  {
    name: 'US', file: 'Planner_US.html', key: 'fireCouplePlanner.massachusettsOffline.v1',
    accounts: { tradIraA: 0, trad401kA: 800000, rothIraA: 200000, roth401kA: 0, stateTax: 'tx' },
  },
  {
    name: 'Canada', file: 'Planner_Canada.html', key: 'fireCouplePlanner.canadaOffline.v1',
    accounts: { traditional: 800000, roth: 200000, province: 'on' },
  },
];
const base = (p, over) => ({
  singlePerson: true, ageA: 55, retireAgeA: 60, lifeExpectancyA: 90, incomeA: 120000, taxable: 400000, cash: 40000,
  spending: 60000, bondYears: 5, bondStart: 'build', ...p.accounts, ...over,
});

async function open(browser, p, saved, viewport) {
  const page = await (await browser.newContext({ viewport })).newPage();
  if (saved) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [p.key, JSON.stringify({ state: saved, mode: 'real' })]);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', p.file));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function');
  return { page, errors };
}
// The note's own `hidden` attribute (its group may be closed at phone width, so visibility is not the test).
const noteHidden = (page) => page.$eval('#bondStartNote', (e) => e.hidden);
const year0Bonds = (page) => page.evaluate(() => (window.__test_flushRender(), window.fireProjectionRows[0].bonds));

(async () => {
  const browser = await chromium.launch();
  try {
    for (const p of PLANNERS) {
      // Retiring in 5 years: Build ramps the reserve (year 0 holds a fifth of it), Held holds all of it from year 0.
      {
        const { page, errors } = await open(browser, p, base(p), { width: 1280, height: 900 });
        const built = await year0Bonds(page);
        assert.strictEqual(await noteHidden(page), true, `${p.name}: no year-0 note for a later retirement`);
        assert.strictEqual(await page.locator('#bondBuildBtn').isDisabled(), false, `${p.name}: Build enabled for a later retirement`);
        await page.click('#bondHeldBtn');
        const held = await year0Bonds(page);
        console.log(`${p.name}: year-0 bonds build ${Math.round(built)}, held ${Math.round(held)}`);
        assert(built > 0, `${p.name}: the build puts something in bonds in year 0`);
        assert(held > built * 2, `${p.name}: held holds more than the ramp's first step (${held} vs ${built})`);
        assert.strictEqual(await page.getAttribute('#bondHeldBtn', 'aria-checked'), 'true', `${p.name}: Held checked`);
        await page.click('#bondBuildBtn');
        assert.strictEqual(await year0Bonds(page), built, `${p.name}: Build again gives the build's year 0`);
        assert.deepStrictEqual(errors, [], `${p.name}: page errors`);
        await page.close();
      }
      // Retiring now, at phone width (Canada): Build stays chosen and enabled, the hint shows; Held hides it; nothing overflows.
      if (p.name === 'Canada') {
        const { page, errors } = await open(browser, p, base(p, { retireAgeA: 55, incomeA: 0 }), { width: 390, height: 844 });
        const built = await year0Bonds(page);
        assert.strictEqual(await noteHidden(page), false, `${p.name}: the year-0 hint shows for a plan retiring now with Build`);
        const hint = await page.$eval('#bondStartNote', (e) => e.textContent);
        assert.strictEqual(hint, 'You retire this year: the reserve is built over your first 5 years. Choose held if you already own these bonds.', `${p.name}: hint text`);
        assert.strictEqual(await page.locator('#bondBuildBtn').isDisabled(), false, `${p.name}: Build enabled for a plan retiring now`);
        assert.strictEqual(await page.getAttribute('#bondBuildBtn', 'aria-checked'), 'true', `${p.name}: Build checked for a plan retiring now`);
        assert(built > 0, `${p.name}: the build puts something in bonds in year 0`);
        await page.evaluate(() => document.getElementById('bondHeldBtn').click());
        const held = await year0Bonds(page);
        assert.strictEqual(await noteHidden(page), true, `${p.name}: the hint hides once Held is picked`);
        assert(held > built * 2, `${p.name}: held from year 0 holds more than the ramp's first step (${held} vs ${built})`);
        assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, `${p.name}: no horizontal overflow at 390px`);
        // The start buttons sit inside their sidebar group and the screen (the field is full width: label above, buttons below).
        const fit = await page.evaluate(() => {
          document.getElementById('workspace').setAttribute('data-mobile-view', 'inputs');
          const g = document.getElementById('bondBuildBtn').closest('details');
          g.open = true;
          const gr = g.getBoundingClientRect(), vw = document.documentElement.clientWidth;
          return ['bondBuildBtn', 'bondHeldBtn'].map((id) => {
            const r = document.getElementById(id).getBoundingClientRect();
            return { id, ok: r.width > 0 && r.left >= gr.left - 0.5 && r.right <= gr.right + 0.5 && r.right <= vw + 0.5, right: r.right, gRight: gr.right };
          });
        });
        for (const b of fit) assert(b.ok, `${p.name}: ${b.id} ends at ${b.right}, group at ${b.gRight} (390px)`);
        // A reserve of one year or less: the hint says "year", not "1 years".
        await page.evaluate(() => document.getElementById('bondBuildBtn').click());
        await page.evaluate(() => {
          const el = document.getElementById('bondYears');
          el.value = '1';
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          window.__test_flushRender();
        });
        assert.strictEqual(await page.$eval('#bondStartNote', (e) => e.textContent), 'You retire this year: the reserve is built over your first year. Choose held if you already own these bonds.', `${p.name}: singular hint at bondYears 1`);
        assert.deepStrictEqual(errors, [], `${p.name}: page errors (390px)`);
        await page.close();
      }
      // Retiring now, at phone width (US, bond reserve Step 4): Build stays chosen and enabled and buys the reserve on day one inside the
      // retirement accounts (800,000 traditional holds it), so year 0's bonds equal Held's; the note says so and hides once Held is
      // picked; "Bonds you own now" shows with Build and hides with Held; nothing overflows.
      if (p.name === 'US') {
        const { page, errors } = await open(browser, p, base(p, { retireAgeA: 55, incomeA: 0 }), { width: 390, height: 844 });
        const built = await year0Bonds(page);
        assert.strictEqual(await noteHidden(page), false, 'US: the year-0 note shows for a plan retiring now with Build');
        assert.strictEqual(await page.$eval('#bondStartNote', (e) => e.textContent), 'You retire this year, so the reserve is bought today inside your retirement accounts (a swap, no tax).', 'US: note text');
        assert.strictEqual(await page.locator('#bondBuildBtn').isDisabled(), false, 'US: Build enabled for a plan retiring now');
        assert.strictEqual(await page.getAttribute('#bondBuildBtn', 'aria-checked'), 'true', 'US: Build checked for a plan retiring now');
        assert.strictEqual(await page.$eval('#bondNowGroup', (e) => e.hidden), false, 'US: the sliders show with Build');
        await page.evaluate(() => document.getElementById('bondHeldBtn').click());
        const held = await year0Bonds(page);
        assert(built > 0, 'US: the day-one purchase puts the reserve in bonds in year 0');
        assert.strictEqual(built, held, `US: a reserve that fits is bought on day one, so year 0 matches Held (${built} vs ${held})`);
        assert.strictEqual(await noteHidden(page), true, 'US: the note hides once Held is picked');
        assert.strictEqual(await page.$eval('#bondNowGroup', (e) => e.hidden), true, 'US: the sliders hide with Held');
        assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'US: no horizontal overflow at 390px');
        const fit = await page.evaluate(() => {
          document.getElementById('workspace').setAttribute('data-mobile-view', 'inputs');
          const g = document.getElementById('bondBuildBtn').closest('details');
          g.open = true;
          const gr = g.getBoundingClientRect(), vw = document.documentElement.clientWidth;
          return ['bondBuildBtn', 'bondHeldBtn'].map((id) => {
            const r = document.getElementById(id).getBoundingClientRect();
            return { id, ok: r.width > 0 && r.left >= gr.left - 0.5 && r.right <= gr.right + 0.5 && r.right <= vw + 0.5, right: r.right, gRight: gr.right };
          });
        });
        for (const b of fit) assert(b.ok, `US: ${b.id} ends at ${b.right}, group at ${b.gRight} (390px)`);
        assert.deepStrictEqual(errors, [], 'US: page errors (390px)');
        await page.close();
        // Small retirement accounts (150,000): the accounts hold what they can, and the note says how much of the reserve is not bought.
        const small = await open(browser, p, base(p, { retireAgeA: 55, incomeA: 0, trad401kA: 100000, rothIraA: 50000 }), { width: 1280, height: 900 });
        await year0Bonds(small.page);
        const note = await small.page.$eval('#bondStartNote', (e) => e.textContent);
        assert(/^You retire this year, so the reserve is bought today inside your retirement accounts \(a swap, no tax\)\. The reserve holds \$150,000 of \$[\d,]+; the planner does not sell brokerage stocks to buy the rest, now or later\.$/.test(note), `US: the shortfall sentence (${note})`);
        assert.deepStrictEqual(small.errors, [], 'US: page errors (small accounts)');
        await small.page.close();
      }
      // A fractional retirement age (60.5, a retirement year of 5.5): the bonds tile reads the build's last whole year, row 4 (rows carry
      // whole years, so the old lookup at 4.5 missed and the tile read year 0's $0). US: with the cap off the figure is row 4; with the
      // cap at 20 the figure is the first retired year's (row 5) capped reserve and the line's build figure is row 4.
      {
        // a bare "$0" (the old miss) parses as 0, so the near check fails with its own message
        const kilo = (t) => { const m = /^\$([\d.]+)([KM]?)$/.exec(t); return Number(m[1]) * (m[2] === 'M' ? 1e6 : m[2] === 'K' ? 1e3 : 1); };
        const near = (txt, x, what) => assert(Math.abs(kilo(txt) - x) <= x * 0.002 + 50, `${p.name}: ${what}: ${txt} vs ${Math.round(x)}`);
        const read = (pg) => pg.evaluate(() => {
          window.__test_flushRender();
          const infl = Number(document.getElementById('inflation').value) / 100,
            rows = window.fireProjectionRows.map((r) => r.bonds / (r.endFactor ?? Math.pow(1 + infl, r.year + 1)));
          return { fig: document.getElementById('bondLadder').textContent, sub: document.getElementById('bondLadderSub').textContent, rows };
        });
        const capOff = p.name === 'US' ? { bondCapPct: 0 } : {};
        const { page, errors } = await open(browser, p, base(p, { retireAgeA: 60.5, ...capOff }), { width: 1280, height: 900 });
        const t = await read(page);
        assert(t.rows[4] > 0, `${p.name}: the half-year retiree's build holds bonds in row 4`);
        near(t.fig, t.rows[4], 'fractional retirement age: the figure is the build\'s last year');
        // the window's last whole year fills the rest of the target (the ramp alone reached 0.9 of it in row 4: "4.5 years")
        assert.strictEqual(t.sub, '5.0 years of projected costs funded', `${p.name}: fractional retirement age: the line`);
        assert.deepStrictEqual(errors, [], `${p.name}: page errors (fractional retirement age)`);
        await page.close();
        if (p.name === 'US') {
          const c = await open(browser, p, base(p, { retireAgeA: 60.5, bondCapPct: 20 }), { width: 1280, height: 900 });
          const tc = await read(c.page);
          // the cap's first year is the first retired year: row 6 (year 5, at 60, still works; fractional-age PR 2)
          near(tc.fig, tc.rows[6], 'fractional retirement age, capped: the figure is the first retired year');
          const m = /^Capped at 20% of savings: \d\.\d of 5 years funded; (\$[\d.]+[KM]) is built before retirement and the rest moves to stocks at retirement$/.exec(tc.sub);
          assert(m, 'US: fractional retirement age, capped: the line: ' + tc.sub);
          near(m[1], tc.rows[4], 'fractional retirement age, capped: the line build figure is row 4');
          assert.deepStrictEqual(c.errors, [], 'US: page errors (fractional retirement age, capped)');
          await c.page.close();
        }
      }
    }
    // US only: the traditional/Roth split slider. At 80 with Roth money the rows change vs 100 and the note is empty; with no Roth
    // money the reserve holds 100/0 and the note says Roth fell short; no horizontal overflow at 390x844 with the slider in view.
    {
      const p = PLANNERS[0];
      const setSlider = (page, v) => page.evaluate((x) => {
        const el = document.getElementById('bondTradPct');
        el.value = String(x);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        window.__test_flushRender();
      }, v);
      const rowsKey = (page) => page.evaluate(() => JSON.stringify(window.fireProjectionRows.map((r) => r.bonds)));
      const note = (page) => page.$eval('#bondSplitNote', (e) => e.textContent);
      {
        const { page, errors } = await open(browser, p, base(p), { width: 390, height: 844 });
        const at100 = await rowsKey(page);
        assert.strictEqual(await note(page), '', 'US: no split note at the default');
        await setSlider(page, 80);
        assert.notStrictEqual(await rowsKey(page), at100, 'US: moving the slider from 100 to 80 changes the projection rows');
        assert.strictEqual(await note(page), '', 'US: no note when the reserve held the split it was asked for');
        await page.evaluate(() => document.getElementById('bondTradPct').scrollIntoView());
        assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'US: no horizontal overflow at 390px with the slider shown');
        assert.deepStrictEqual(errors, [], 'US: page errors (split slider)');
        await page.close();
        const noRoth = { ...base(p), rothIraA: 0, roth401kA: 0 };
        const b = await open(browser, p, noRoth, { width: 1280, height: 900 });
        await setSlider(b.page, 80);
        assert.strictEqual(await note(b.page), 'Held 100/0 at retirement: not enough in Roth.', 'US: the note names Roth when it fell short');
        await setSlider(b.page, 100);
        assert.strictEqual(await note(b.page), '', 'US: the note clears at 100');
        await b.page.close();
      }
    }
    // US only (bond reserve Step 4): "Bonds you own now". On a plan retiring in 10 years (no ramp purchase yet in year 0), the
    // traditional slider at 10 counts 80,000 of the 800,000 as bonds from year 0 (the rows' bonds rise), and its readout gives the
    // dollars and the reserve years; Undo restores 0 and the rows. With the glide on and the slider past the reserve's size, the
    // readout names what is above it and says the rest glides. The sliders sit inside their group at 390x844 with nothing overflowing.
    // On a plan retiring now, Roth bonds owned with the split at 100 set the split, and the split note says so.
    {
      const p = PLANNERS[0];
      const setRange = (page, id, v) => page.evaluate(([id, x]) => {
        const el = document.getElementById(id);
        el.value = String(x);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        window.__test_flushRender();
      }, [id, v]);
      const bondsOf = (page) => page.evaluate(() => (window.__test_flushRender(), window.fireProjectionRows.map((r) => r.bonds)));
      const readout = (page, id) => page.$eval(`#${id}Readout`, (e) => e.textContent);
      {
        const { page, errors } = await open(browser, p, base(p, { ageA: 50 }), { width: 390, height: 844 });
        const off = await bondsOf(page);
        assert.strictEqual(off[0], 0, 'US: no bonds in year 0 for a plan retiring in 10 years with the sliders at 0');
        assert.strictEqual(await page.$eval('#bondNowTradPct', (e) => e.value), '0', 'US: the traditional slider reads 0');
        assert.strictEqual(await readout(page, 'bondNowTradPct'), '', 'US: no readout at 0');
        await setRange(page, 'bondNowTradPct', 10);
        const on = await bondsOf(page);
        assert(on[0] > off[0], `US: the traditional slider at 10 raises year 0's bonds (${on[0]} vs ${off[0]})`);
        const text = await readout(page, 'bondNowTradPct');
        assert(/^\$80,000 in bonds \(about \d+\.\d years of your reserve\)$/.test(text), `US: the readout gives dollars and years (${text})`);
        // The sliders inside their group and the screen, and no horizontal overflow, at 390px.
        const fit = await page.evaluate(() => {
          document.getElementById('workspace').setAttribute('data-mobile-view', 'inputs');
          const g = document.getElementById('bondNowGroup'), d = g.closest('details');
          d.open = true;
          g.scrollIntoView();
          const gr = d.getBoundingClientRect(), vw = document.documentElement.clientWidth;
          return ['bondNowTradPct', 'bondNowRothPct', 'bondNowTaxablePct'].map((id) => {
            const r = document.getElementById(id).getBoundingClientRect();
            return { id, ok: r.width > 0 && r.left >= gr.left - 0.5 && r.right <= gr.right + 0.5 && r.right <= vw + 0.5, right: r.right, gRight: gr.right };
          });
        });
        for (const b of fit) assert(b.ok, `US: ${b.id} ends at ${b.right}, group at ${b.gRight} (390px)`);
        assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'US: no horizontal overflow at 390px with the sliders shown');
        await page.evaluate(() => document.getElementById('undoBtn').click());
        assert.strictEqual(await page.$eval('#bondNowTradPct', (e) => e.value), '0', 'US: Undo restores the slider to 0');
        assert.deepStrictEqual(await bondsOf(page), off, 'US: Undo restores the projection rows');
        // Past the reserve's size (640,000), with the glide on: the readout names the part above the reserve, and the rest glides.
        await setRange(page, 'bondGlideYears', 5);
        await setRange(page, 'bondNowTradPct', 80);
        const over = await readout(page, 'bondNowTradPct');
        assert(/^\$640,000 in bonds \(about \d+\.\d years of your reserve\)\. \$[\d,]+ of it above your reserve, counted as stocks\. Lower the stock return or raise the reserve years to reflect it\. The rest moves to stocks over 5 years\.$/.test(over), `US: the readout above the reserve, glide on (${over})`);
        assert.deepStrictEqual(errors, [], 'US: page errors (bonds you own now)');
        await page.close();
      }
      {
        const { page, errors } = await open(browser, p, base(p, { retireAgeA: 55, incomeA: 0, bondNowRothPct: 50 }), { width: 1280, height: 900 });
        await bondsOf(page);
        const split = await page.$eval('#bondSplitNote', (e) => e.textContent);
        assert(/^Held \d+\/\d+ at retirement: the split reflects where you hold your bonds now\.$/.test(split), `US: the split note names the owned bonds (${split})`);
        assert.deepStrictEqual(errors, [], 'US: page errors (split note)');
        await page.close();
      }
    }
    // US only (H14): when a Build plan buys. Shown for a Build plan retiring in 5 years (a 2-year reserve: with X >= R "Now" is
    // "Before retirement" over the same years), hidden for Held, a plan retiring now and a plan with no reserve and no bridge; "Now"
    // changes year 0's bonds (the ramp starts this year) and Undo restores them; "Buy over" at 4 moves the start to year 1 (year 0 buys
    // nothing); its readout reads what is used ("1 year", and 7 reads "5 years (until you retire)"); no horizontal overflow at 390x844.
    {
      const p = PLANNERS[0];
      const buyHidden = (page) => page.evaluate(() => (window.__test_flushRender(), document.getElementById('bondBuyGroup').hidden));
      const bondsOf = (page) => page.evaluate(() => (window.__test_flushRender(), window.fireProjectionRows.map((r) => r.bonds)));
      {
        const { page, errors } = await open(browser, p, base(p, { bondYears: 2 }), { width: 390, height: 844 });
        assert.strictEqual(await page.$eval('#bondBuildBtn', (e) => e.textContent), 'Build it up', 'US: the renamed Build button');
        // The US method clause (insertBondBuyMethodClause): one span, right after its anchor in the shared methodAssumptions line (the hidden glide and cap clauses, Step 6, are left out of the line's text).
        const clause = await page.evaluate(() => {
          const spans = document.querySelectorAll('#bondBuyMethodClause');
          const li = spans.length === 1 ? spans[0].closest('li') : null;
          return { n: spans.length, text: spans.length === 1 ? spans[0].textContent : null, li: li ? (() => { const c = li.cloneNode(true); c.querySelectorAll('[hidden]').forEach((e) => e.remove()); return c.textContent; })() : null };
        });
        assert.strictEqual(clause.n, 1, 'US: one method clause');
        assert.strictEqual(clause.text, ' (or from now, if you choose)', 'US: the method clause text');
        assert.strictEqual(clause.li, 'The bond reserve is sized in years of expenses. It is built in the years before retirement (or from now, if you choose) by moving invested money into bonds, then kept at that size (see “Saving and withdrawals”).', 'US: the method clause sits right after its anchor');
        assert.strictEqual(await buyHidden(page), false, 'US: the buy controls show for a later Build plan');
        assert.strictEqual(await page.getAttribute('#bondBuyRetireBtn', 'aria-checked'), 'true', 'US: Before retirement is the default');
        const before = await bondsOf(page);
        await page.evaluate(() => document.getElementById('bondBuyNowBtn').click());
        const now = await bondsOf(page);
        assert.strictEqual(await page.getAttribute('#bondBuyNowBtn', 'aria-checked'), 'true', 'US: Now checked');
        assert.notStrictEqual(now[0], before[0], `US: Now changes year 0's bonds (${now[0]} vs ${before[0]})`);
        await page.evaluate(() => {
          document.getElementById('workspace').setAttribute('data-mobile-view', 'inputs');
          const d = document.getElementById('bondBuyGroup').closest('details');
          d.open = true;
          document.getElementById('bondBuyGroup').scrollIntoView();
        });
        assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'US: no horizontal overflow at 390px with the buy controls shown');
        await page.evaluate(() => document.getElementById('undoBtn').click());
        assert.strictEqual(await page.getAttribute('#bondBuyRetireBtn', 'aria-checked'), 'true', 'US: Undo restores Before retirement');
        assert.deepStrictEqual(await bondsOf(page), before, 'US: Undo restores the projection rows');
        const setBuyOver = (v) => page.evaluate((x) => {
          const el = document.getElementById('bondBuyYears');
          el.value = String(x);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }, v);
        const buyOverText = () => page.evaluate(() => (window.__test_flushRender(), document.getElementById('bondBuyYearsOut').textContent));
        await setBuyOver(4);
        const four = await bondsOf(page);
        assert.strictEqual(four[0], 0, `US: Buy over 4 buys nothing in year 0 of a plan retiring in 5 years (${four[0]})`);
        assert(four[1] > 0 && before[1] === 0, `US: Buy over 4 starts in year 1 (${four[1]}; default ${before[1]})`);
        assert.strictEqual(await buyOverText(), '4 years', 'US: the Buy over readout');
        await setBuyOver(1);
        assert.strictEqual(await buyOverText(), '1 year', 'US: the Buy over readout, singular');
        await setBuyOver(7);
        assert.strictEqual(await buyOverText(), '5 years (until you retire)', 'US: Buy over 7 reads the 5 years used');
        await page.evaluate(() => document.getElementById('bondHeldBtn').click());
        assert.strictEqual(await buyHidden(page), true, 'US: the buy controls hide with Held');
        assert.deepStrictEqual(errors, [], 'US: page errors (buy controls)');
        await page.close();
      }
      for (const [what, over] of [['a plan retiring now', { retireAgeA: 55, incomeA: 0 }], ['no reserve and no bridge', { bondYears: 0 }]]) {
        const { page, errors } = await open(browser, p, base(p, over), { width: 1280, height: 900 });
        assert.strictEqual(await buyHidden(page), true, `US: the buy controls hide for ${what}`);
        assert.deepStrictEqual(errors, [], `US: page errors (${what})`);
        await page.close();
      }
    }
    // US only: the bridge reserve. A 52-year-old retiring now, held: 3 bridge years put the brokerage bonds in year 0 (the rows change);
    // a small brokerage cannot fill it, so the shortfall line appears (and clears when the field returns to 0); no horizontal overflow
    // at 390x844 with the field in view.
    {
      const p = PLANNERS[0];
      const setBridge = (page, v) => page.evaluate((x) => {
        const el = document.getElementById('bridgeBondYears');
        el.value = String(x);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        window.__test_flushRender();
      }, v);
      const bondsOf = (page) => page.evaluate(() => (window.__test_flushRender(), window.fireProjectionRows.map((r) => r.bonds)));
      const shortNote = (page) => page.$eval('#bridgeShortNote', (e) => ({ hidden: e.hidden, text: e.textContent }));
      const retired = (over) => base(p, { ageA: 52, retireAgeA: 52, incomeA: 0, bondStart: 'held', ...over });
      {
        const { page, errors } = await open(browser, p, retired({ taxable: 900000 }), { width: 390, height: 844 });
        const off = await bondsOf(page);
        assert.deepStrictEqual(await shortNote(page), { hidden: true, text: '' }, 'US: no bridge line with the bridge off');
        await setBridge(page, 3);
        const on = await bondsOf(page);
        assert(on[0] > off[0], `US: 3 bridge years add the brokerage bonds at row 0 (${on[0]} vs ${off[0]})`);
        assert.deepStrictEqual(await shortNote(page), { hidden: true, text: '' }, 'US: no shortfall line when the brokerage covers the bridge');
        await page.evaluate(() => document.getElementById('bridgeBondYears').scrollIntoView());
        assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'US: no horizontal overflow at 390px with the bridge field shown');
        assert.deepStrictEqual(errors, [], 'US: page errors (bridge)');
        await page.close();
        const small = await open(browser, p, retired({ taxable: 30000 }), { width: 1280, height: 900 });
        await setBridge(small.page, 3);
        const note = await shortNote(small.page);
        assert.strictEqual(note.hidden, false, 'US: a small brokerage shows the shortfall line');
        assert(/^Bridge short by \$[\d,]+: the brokerage account is too small\.$/.test(note.text), `US: shortfall line text (${note.text})`);
        await setBridge(small.page, 0);
        assert.deepStrictEqual(await shortNote(small.page), { hidden: true, text: '' }, 'US: the shortfall line clears with the bridge off');
        assert.deepStrictEqual(small.errors, [], 'US: page errors (bridge shortfall)');
        await small.page.close();
      }
    }
    // US only: the glide (bondGlideYears). A 55-year-old retiring at 60, bridge 0: the field reads 0; 5 empties the reserve from the
    // retirement year + 5 on (0 keeps it); the printed report and the method note show it only while it is on; Undo restores 0;
    // no horizontal overflow at 390x844 with the field in view.
    {
      const p = PLANNERS[0];
      const { page, errors } = await open(browser, p, base(p, { bondStart: 'held' }), { width: 390, height: 844 });
      const rowsOf = (pg) => pg.evaluate(() => (window.__test_flushRender(), window.fireProjectionRows.map((r) => ({ y: r.year, b: r.bonds }))));
      const setGlide = (pg, v) => pg.evaluate((x) => {
        const el = document.getElementById('bondGlideYears');
        el.value = String(x);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        window.__test_flushRender();
      }, v);
      const reportText = async () => {
        await page.evaluate(() => { window.print = () => {}; });
        await page.click('#topbarMoreBtn'); // a 390 px page: Print report is in the ⋯ menu
        await page.click('#printReportBtn');
        return page.$eval('#printReport', (e) => e.textContent);
      };
      assert.strictEqual(await page.$eval('#bondGlideYears', (e) => e.value), '0', 'US: the glide field reads 0');
      const g0 = 5; // years from now to retirement (ageA 55, retireAgeA 60)
      const off = await rowsOf(page);
      assert(off[g0 + 5].b > 1, `US: with the glide off the reserve is still held 5 years after retirement (${off[g0 + 5].b})`);
      assert.strictEqual((await reportText()).includes('Bonds moved to stocks over'), false, 'US: no glide row in the report at 0');
      assert.strictEqual(await page.$eval('#bondGlideMethodNote', (e) => e.hidden), true, 'US: the method note is hidden at 0');
      await setGlide(page, 5);
      const on = await rowsOf(page);
      for (let i = g0 + 5; i < on.length; i++) assert(on[i].b <= 1e-9, `US: the glide empties the reserve from row ${g0 + 5} (row ${i}: ${on[i].b})`);
      assert(on[g0].b > 1, `US: the reserve is held in the retirement year (${on[g0].b})`);
      const rep = await reportText();
      assert(/Bonds moved to stocks over\s*5 years/.test(rep), 'US: the report shows the glide row at 5');
      assert.strictEqual(await page.$eval('#bondGlideMethodNote', (e) => e.hidden), false, 'US: the method note shows at 5');
      assert(/over 5 years/.test(await page.$eval('#bondGlideMethodNote', (e) => e.textContent)), 'US: the method note names 5 years');
      // A glide of 5 with no reserve (bondYears 0): the engine ignores it, so the report shows no row.
      await page.evaluate(() => { const el = document.getElementById('bondYears'); el.value = '0'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); window.__test_flushRender(); });
      assert.strictEqual((await reportText()).includes('Bonds moved to stocks over'), false, 'US: no glide row in the report with no reserve');
      await page.evaluate(() => document.getElementById('undoBtn').click());
      await page.evaluate(() => document.getElementById('bondGlideYears').scrollIntoView());
      assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'US: no horizontal overflow at 390px with the glide field shown');
      await page.evaluate(() => document.getElementById('undoBtn').click());
      assert.strictEqual(await page.$eval('#bondGlideYears', (e) => e.value), '0', 'US: Undo restores the glide field to 0');
      assert.strictEqual(JSON.stringify(await rowsOf(page)), JSON.stringify(off), 'US: Undo restores the projection rows');
      assert.deepStrictEqual(errors, [], 'US: page errors (glide)');
      await page.close();
    }
    // US only: the bonds tile when the cap binds in the first retired year (Step 6 PR 2, O1 a). The default household (4 years, glide 5,
    // trigger 10, cap 20; a later retiree): the figure is that year's capped reserve in the display's dollars, and the line names the
    // cap, the years and the build before retirement. With the cap off the tile is today's: the build figure and no clause.
    {
      const p = PLANNERS[0];
      const { page, errors } = await open(browser, p, null, { width: 390, height: 844 });
      const tile = (pg) => pg.evaluate(() => {
        window.__test_flushRender();
        const rows = window.fireProjectionRows, infl = Number(document.getElementById('inflation').value) / 100,
          // the build ends at the peak of the bonds (the last row before retirement); the next row is the first retired year
          r = rows.findIndex((x, i) => x.bonds > 0 && !(rows[i + 1].bonds > x.bonds)),
          real = (i) => rows[i].bonds / Math.pow(1 + infl, rows[i].year + 1);
        return {
          fig: document.getElementById('bondLadder').textContent, sub: document.getElementById('bondLadderSub').textContent,
          first: real(r + 1), build: real(r), r,
        };
      });
      const kilo = (t) => { const m = /^\$([\d.]+)([KM])$/.exec(t); return Number(m[1]) * (m[2] === 'M' ? 1e6 : 1e3); };
      const near = (txt, x, what) => assert(Math.abs(kilo(txt) - x) <= x * 0.002 + 50, `US: ${what}: ${txt} vs ${Math.round(x)}`);
      const capped = await tile(page);
      assert(capped.r >= 1, 'US: the default household is a later retiree');
      near(capped.fig, capped.first, 'the figure is the first retired year capped reserve');
      assert(capped.first < capped.build, 'US: the capped reserve is below the build');
      const m = /^Capped at 20% of savings: (\d\.\d) of 4 years funded; (\$[\d.]+[KM]) is built before retirement and the rest moves to stocks at retirement$/.exec(capped.sub);
      assert(m, 'US: the line names the cap, the years and the build: ' + capped.sub);
      near(m[2], capped.build, 'the line build figure is the row before retirement');
      assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'US: no horizontal overflow at 390px with the tile line');
      await page.locator('#bondCapPct').fill('0');
      await page.locator('#bondCapPct').dispatchEvent('change');
      const open0 = await tile(page);
      near(open0.fig, open0.build, 'with no cap the figure is the build');
      assert(/^4\.0 years of projected costs funded$/.test(open0.sub), 'US: with no cap the line is today: ' + open0.sub);
      assert.deepStrictEqual(errors, [], 'US: page errors (capped tile)');
      await page.close();
    }
    // US only: the tile's capped figure on a held plan retiring later, a plan retiring now and the future-dollars view. The expected
    // figures come from the rows (each at its year-end price: the row's own endFactor, or inflation to the end of that year).
    {
      const p = PLANNERS[0];
      const kilo = (t) => { const m = /^\$([\d.]+)([KM])$/.exec(t); return Number(m[1]) * (m[2] === 'M' ? 1e6 : 1e3); };
      const near = (txt, x, what) => assert(Math.abs(kilo(txt) - x) <= x * 0.002 + 50, `US: ${what}: ${txt} vs ${Math.round(x)}`);
      const read = (pg, nominal) => pg.evaluate((nom) => {
        window.__test_flushRender();
        const infl = Number(document.getElementById('inflation').value) / 100,
          rows = window.fireProjectionRows.map((r) => (nom ? r.bonds : r.bonds / (r.endFactor ?? Math.pow(1 + infl, r.year + 1))));
        return { fig: document.getElementById('bondLadder').textContent, sub: document.getElementById('bondLadderSub').textContent, rows };
      }, nominal);
      const cap = { bondCapPct: 20 };
      // held, retiring in 5 years: the cap trims in the retirement year (row 5); the build figure is the row before
      {
        const { page, errors } = await open(browser, p, base(p, { ...cap, bondStart: 'held' }), { width: 390, height: 844 });
        const t = await read(page, false);
        near(t.fig, t.rows[5], 'held plan: the figure is the retirement year capped reserve');
        const m = /^Capped at 20% of savings: \d\.\d of 5 years funded; (\$[\d.]+[KM]) is held until retirement and the rest moves to stocks at retirement$/.exec(t.sub);
        assert(m, 'US: the held line: ' + t.sub);
        near(m[1], t.rows[4], 'held plan: the line figure is the row before retirement');
        assert.deepStrictEqual(errors, [], 'US: page errors (held capped tile)');
        await page.close();
      }
      // retiring now on Build: the day-one reserve is already capped, so the line says so, with no build clause
      {
        const { page, errors } = await open(browser, p, base(p, { ...cap, retireAgeA: 55, bondStart: 'build' }), { width: 390, height: 844 });
        const t = await read(page, false);
        assert(/^Capped at 20% of savings: \d\.\d of 5 years funded$/.test(t.sub), 'US: the retire-now line: ' + t.sub);
        assert(t.rows.slice(0, 8).some((x) => Math.abs(kilo(t.fig) - x) <= x * 0.002 + 50), `US: the retire-now figure ${t.fig} is a row's reserve`);
        assert.deepStrictEqual(errors, [], 'US: page errors (retire-now capped tile)');
        await page.close();
      }
      // the default household in future dollars: the figure is the row's nominal bonds
      {
        const { page, errors } = await open(browser, p, null, { width: 1280, height: 900 });
        await page.click('#dollarModeBtn');
        await page.click('#nominalBtn');
        const t = await read(page, true), peak = t.rows.findIndex((x, i) => x > 0 && !(t.rows[i + 1] > x));
        near(t.fig, t.rows[peak + 1], 'future dollars: the figure is the first retired year nominal reserve');
        const m = /is built before retirement/.test(t.sub) && /(\$[\d.]+[KM]) is built/.exec(t.sub);
        assert(m, 'US: the future-dollars line: ' + t.sub);
        near(m[1], t.rows[peak], 'future dollars: the line build figure is nominal');
        assert.deepStrictEqual(errors, [], 'US: page errors (future dollars tile)');
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log('test_bond_reserve: ok');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
