// The Canada start-age card and the two what-ifs: the card hides and explains itself, compares ages, applies them (Undo takes them back),
// goes stale with an edit; the benefit cut and the rate change move the projection; no overflow at 390 px.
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
  const drawn = () => page.evaluate(() => JSON.stringify(window.fireProjectionRows.map((r) => Math.round(r.total))));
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
  // The what-ifs.
  await set('benefitCutPct', '30');
  check('a cut lowers the projection', (await drawn()) !== base);
  check('the group names it', /Pensions cut 30% from 2035/.test(await page.textContent('#retireIncomeHealthGroupState')));
  await set('benefitCutYear', '2090');
  check('a cut after the plan changes nothing', (await drawn()) === base);
  await set('benefitCutYear', '');
  check('a blank year is the default', (await page.inputValue('#benefitCutYear')) === '2035');
  await set('benefitCutPct', '0');
  check('no cut, the projection as before', (await drawn()) === base);
  await page.click('#fedRateChangeBtn');
  check('the preset sets 20% from 2030', (await page.inputValue('#fedRateChangePct')) === '20' && (await page.inputValue('#fedRateChangeYear')) === '2030' && (await drawn()) !== base);
  check('the group names it', /Federal rates \+20% from 2030/.test(await page.textContent('#provinceGroupState')));
  await page.click('#fedRateChangeBtn');
  check('the button takes it off', (await drawn()) === base);

  // Already widowed (single person only), and a pension that goes on after a modeled death.
  const shown = (id) => page.evaluate((i) => !document.getElementById(i).hidden, id);
  const tick = async (id) => {
    // (some of these sit in a closed group)
    await page.evaluate((i) => {
      document.getElementById(i).click();
      window.__test_flushRender();
    }, id);
  };
  check('a couple is not asked', !(await shown('cppWidowedField')));
  await set('pensionYearlyA', '30000');
  await tick('pensionABtn');
  await tick('survivorEnabled');
  const stops = await drawn();
  await set('pensionSurvivorPctA', '60');
  check('a pension that goes on moves the projection', (await drawn()) !== stops);
  await set('pensionSurvivorPctA', '0');
  check('0 stops it', (await drawn()) === stops);
  await tick('survivorEnabled');
  await tick('pensionNoneBtn');
  await set('pensionYearlyA', '0');
  await tick('singlePerson');
  const single = await drawn();
  check('a single person is asked', (await shown('cppWidowedField')) && !(await shown('cppWidowedFields')));
  await tick('cppWidowed');
  await set('cppLateSpouseMonthly', '1,000');
  check("the late spouse's CPP moves the projection", (await shown('cppWidowedFields')) && (await drawn()) !== single);
  check('the group says so', /widowed/.test(await page.textContent('#retireIncomeHealthGroupState')));
  await tick('cppWidowed');
  check('unticked, as before', (await drawn()) === single);
  await tick('singlePerson');
  check('the couple as before', (await drawn()) === base);

  // The card.
  await page.evaluate(() => window.__test_revealCard('cppClaimingCard'));
  await page.waitForFunction(() => !document.getElementById('cppClaimingMeasuring').hidden);
  await page.evaluate(() => window.__test_flushCppClaiming());
  const headline = () => page.textContent('#cppClaimingHeadline');
  check('a couple gets both CPP ages first, then a grid each in a fold', (await page.locator('#cppClaimingGrids > .table-wrap table').count()) === 1 && (await page.locator('#cppClaimingGrids .claim-fold table').count()) === 2);
  check('every pair of ages', (await page.locator('#cppClaimingGrids > .table-wrap .claim-cell').count()) === 121 && (await page.locator('#cppClaimingGrids .claim-cell').count()) === 253);
  const both = await page.textContent('#cppClaimingGrids > .claiming-line');
  const ages = /Partner A: CPP at (\d\d), OAS at (\d\d); Partner B: CPP at (\d\d), OAS at (\d\d)\. That/.exec(await headline()) || [];
  check('its line names the best OAS ages', both === `Both CPP start ages, with OAS at ${ages[2]} for Partner A and ${ages[4]} for Partner B, the best found`, both);
  check('its star is the headline\'s', (await page.getAttribute('#cppClaimingGrids > .table-wrap .best', 'title')).startsWith(`Partner A's CPP at ${ages[1]}, Partner B's at ${ages[3]}: `));
  check('the legend says what the outlined cell holds', /outlined: your start ages now, with the ages that table leaves out at the best found\.$/.test(await page.textContent('#cppClaimingLegend')));
  check('the fold is closed', !(await page.locator('#cppClaimingGrids .claim-fold table').first().isVisible()));
  await page.click('.claim-fold > summary');
  check('one best and one current per grid', (await page.locator('#cppClaimingGrids .best').count()) === 3 && (await page.locator('#cppClaimingGrids .current').count()) === 3);
  check('the headline names the ages', /^Best found: Partner A: CPP at \d\d, OAS at \d\d; Partner B: CPP at \d\d, OAS at \d\d\. That /.test(await headline()), await headline());
  // A list row's name draws no render, and must not leave Apply dead.
  await page.evaluate(() => window.__test_editState((s) => s.incomeSources.push({ ...(s.incomeSources[0] || {}), name: 'x', amount: 0 })));
  await set('spending', await page.inputValue('#spending'));
  await page.evaluate(() => {
    window.__test_flushCppClaiming();
    window.__test_editState((s) => (s.incomeSources[s.incomeSources.length - 1].name = 'renamed'));
  });
  await page.click('#cppClaimingApplyBtn');
  const after = await page.evaluate(() => {
    window.__test_flushRender();
    window.__test_flushCppClaiming();
    return window.__test_getState();
  });
  check('Apply writes the ages', (await headline()).startsWith('Your start ages already do best:') && (await drawn()) !== base, [await headline(), after.cppStartAgeA]);
  check('the fold stays open', await page.locator('#cppClaimingGrids .claim-fold table').first().isVisible());
  check('and the boxes', (await page.inputValue('#cppStartAgeA')) === String(after.cppStartAgeA));
  await page.click('#undoBtn');
  await page.evaluate(() => window.__test_flushRender());
  check('Undo takes them back', (await drawn()) === base);
  // No OAS age to compare: the fold would only repeat a line of the first grid.
  for (const id of ['oasBenefitBasisA', 'oasBenefitBasisB']) await page.selectOption('#' + id, 'atClaim');
  await page.evaluate(() => { window.__test_flushRender(); window.__test_flushCppClaiming(); });
  check('both CPP ages alone', (await page.locator('#cppClaimingGrids table').count()) === 1 && (await page.textContent('#cppClaimingGrids > .claiming-line')) === 'Both CPP start ages');
  // Amounts entered as paid at the start age.
  for (const id of ['cppBenefitBasisA', 'oasBenefitBasisA', 'cppBenefitBasisB', 'oasBenefitBasisB']) await page.selectOption('#' + id, 'atClaim');
  check('nothing to compare as typed', /entered as paid at your start ages/.test(await page.textContent('#cppClaimingStatusLine')) && (await page.isHidden('#cppClaimingBody')));
  await page.click('#cppClaimingFieldBtn');
  check('the button goes to the field', await page.isVisible('#cppBenefitBasisA'));
  for (const id of ['cppMonthlyA', 'cppMonthlyB', 'oasMonthlyA', 'oasMonthlyB']) await set(id, '0');
  check('hidden with no pension', await page.evaluate(() => document.getElementById('cppClaimingCard').hidden));
  await page.close();

  // Real timers and a phone.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  phone.on('pageerror', (e) => fails.push('phone page error: ' + e.message));
  await phone.goto('file://' + path.join(__dirname, 'dist', 'Planner_Canada.html'));
  await phone.evaluate(() => {
    globalThis.__testHoldGuidance = false;
    window.__test_revealCard('cppClaimingCard');
  });
  await phone.waitForFunction(() => document.querySelectorAll('#cppClaimingGrids .claim-cell').length === 253);
  check('no overflow at 390 px', await phone.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  if (process.env.SHOT) await phone.screenshot({ path: process.env.SHOT });
  await browser.close();
  if (fails.length) {
    for (const f of fails) console.log('FAIL ' + f);
    process.exit(1);
  }
  console.log('test_canada_claiming OK');
})();
