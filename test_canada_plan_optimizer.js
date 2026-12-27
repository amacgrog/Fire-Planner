// The Canada draw order, income line and plan optimizer card: the controls change the projection, the three searches run, Apply stores the
// plan (Undo takes it back), an edit makes it stale, Clear removes it, and a market scenario locks the search.
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch();
  const fails = [];
  const check = (name, ok, got) => {
    if (!ok) fails.push(`${name}${got === undefined ? '' : `: ${JSON.stringify(got)}`}`);
  };
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', (e) => fails.push('page error: ' + e.message));
  await page.goto('file://' + path.join(__dirname, 'dist', 'Planner_Canada.html'));
  const drawn = () => page.evaluate(() => JSON.stringify(window.fireProjectionRows.map((r) => [Math.round(r.total), Math.round(r.traditionalWithdrawn)])));
  const set = async (id, value) => {
    await page.evaluate(([i, v]) => {
      const el = document.getElementById(i);
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      window.__test_flushRender();
    }, [id, value]);
  };
  const base = await drawn();
  await set('drawOrder', 'rrsp');
  const rrsp = await drawn();
  check('RRSP first changes the projection', rrsp !== base);
  await set('drawLine', 'b14');
  check('the line changes the projection', (await drawn()) !== rrsp);
  await set('drawOrder', 'taxable');
  await set('drawLine', 'none');
  check('the defaults come back', (await drawn()) === base);

  await page.evaluate(() => window.__test_revealCard('planOptimizerCard'));
  const search = (goal, deep) =>
    page.evaluate(([g, d]) => {
      window.__test_planSearch.start(g, d);
      window.__test_flushPlanSearch();
      return {
        summary: document.getElementById('planOptimizerSummary').textContent,
        phases: document.querySelectorAll('#planOptimizerPhases li').length,
        rows: document.querySelectorAll('#planOptimizerRows tr').length,
        apply: !document.getElementById('planOptimizerApplyBtn').hidden,
      };
    }, [goal, deep]);
  const found = await search('endValue', false);
  check('the estate search finds a plan', /^Found a plan that leaves about \$[\d,]+ more after-tax estate/.test(found.summary), found);
  check('with its phases, rates and Apply', found.phases > 0 && found.rows === 2 && found.apply, found);

  // An edit after the search: Apply hides, and comes back with the inputs.
  const spending = await page.inputValue('#spending');
  await set('spending', '61,234');
  check('a stale result cannot be applied', await page.isHidden('#planOptimizerApplyBtn'));
  await set('spending', spending);
  await page.click('#planOptimizerApplyBtn');
  await page.evaluate(() => window.__test_flushRender());
  const status = () => page.textContent('#planOptimizerStatusText');
  check('the plan is applied', (await drawn()) !== base && /^Applied plan in use\. Goal: the most after-tax estate\.$/.test(await status()), await status());
  check('the status lists its phases', (await page.locator('#planOptimizerStatusPhases li').count()) === found.phases);
  check('the Strategy section says so', !(await page.evaluate(() => document.getElementById('drawPlanNote').hidden)));
  // A plan that sets the meltdown makes the bracket do nothing: the meltdown card says so instead of suggesting one.
  await page.evaluate(() => {
    window.__test_editState((s) => {
      window.__keptPlan = [s.drawPlan, s.meltdownEnabled];
      s.meltdownEnabled = true; // the card is drawn only with the setting on
      s.drawPlan = { ...s.drawPlan, years: { ...s.drawPlan.years, [s.ageA + 1]: { ...s.drawPlan.years[s.ageA + 1], melt: 'none' } } };
    });
    document.getElementById('rothOptimizerCard').open = true;
  });
  await set('spending', spending); // renders
  const planMelts = await page.textContent('#rothOptimizerSummary');
  await page.evaluate(() => {
    document.getElementById('rothOptimizerCard').open = false;
    window.__test_editState((s) => { [s.drawPlan, s.meltdownEnabled] = window.__keptPlan; });
  });
  await set('spending', spending);
  check('the meltdown card names the applied plan', planMelts.includes('Your applied plan sets the RRSP meltdown year by year'), planMelts.slice(0, 300));
  await page.reload();
  check('the plan survives a reload', (await drawn()) !== base);
  await page.evaluate(() => window.__test_revealCard('planOptimizerCard'));
  await set('spending', '61,234');
  check('changed inputs are said', /Your inputs, or the planner's rules, changed since it was made\. (It still does|Your settings without it)/.test(await status()), await status());
  await set('spending', spending);
  await page.click('#planOptimizerClearBtn');
  check('Clear removes the plan', (await drawn()) === base && (await page.isHidden('#planOptimizerStatus')));

  const hist = await search('histSurvive', false);
  check('the history goal answers', /this goal/.test(hist.summary) && (!hist.apply || hist.rows === 5), hist);
  if (hist.apply) {
    await page.click('#planOptimizerApplyBtn');
    check('a history plan applies', (await drawn()) !== base);
    await page.keyboard.press('Escape');
    await page.evaluate(() => document.activeElement.blur());
    await page.click('#undoBtn');
    check('Undo takes the plan and its settings back', (await drawn()) === base);
  check('and Apply is offered again', (await page.isVisible('#planOptimizerApplyBtn')) && (await page.textContent('#planOptimizerApplyNote')) === '');
  }
  // The card's own button and the sliced job, with the timers on.
  await page.evaluate(() => (globalThis.__testHoldGuidance = false));
  await page.click('#planOptimizerSearchBtn');
  await page.waitForFunction(() => !document.getElementById('planOptimizerResult').hidden, null, { timeout: 60000 });
  check('the button searches', !(await page.isDisabled('#planOptimizerSearchBtn')));

  // The phone: nothing overflows with a result drawn.
  await page.setViewportSize({ width: 390, height: 844 });
  check('no overflow at 390 px', await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n' + fails.join('\n'));
    process.exit(1);
  }
  console.log('test_canada_plan_optimizer OK');
})();
