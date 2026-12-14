// SS claiming optimizer PR 4: the claiming card's text (src/us/core/format/claim-text.js). Every result is a hand-built literal
// in the shape of PR 3's (docs/superpowers/plans/2026-11-21-ss-claiming-pr3-search.md, "The result"), with invented figures;
// one case feeds a real search of a single person to check the functions read a real result.
import { it, afterAll, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 250;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const load = async () => (await world()).load('us/core/format/claim-text.js');
const M = (today, depletedAge = null) => ({ depletedAge, value: today, today });
const axis = (ages, current, fixed = null) => ({ ages: fixed === null ? ages : [], fixed, current });
const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

// A single person of 62: cells 62..70, the current choice 62 (cell 0).
function single({ values = [100000, 110000, 120000, 130000, 140000, 150000, 160000, 170000, 180000], current = 0, top, best, longevity = null, plannings = 4, curA = 62, curSameAs = null } = {}) {
  const cells = range(62, 70).map((a, i) => ({ survivor: null, a, b: null, sameAs: null, measure: M(values[i]) }));
  const cur = current >= 0 ? cells[current].measure : M(90000);
  return {
    status: 'ok', kind: 'single', ownFixed: null,
    axes: { kind: 'single', a: axis(range(62, 70), curA), b: null, survivor: null },
    cells, current: { cell: current, survivor: null, a: curA, b: null, sameAs: curSameAs, measure: cur },
    gridBest: 8, top: top ?? [{ cell: current, measure: cur }, { cell: 6, measure: M(160000) }, { cell: 7, measure: M(170000) }, { cell: 8, measure: M(185000) }],
    best: best ?? { cell: 8, isCurrent: false, measure: M(185000), gain: 85000 }, longevity, runs: 9, plannings,
  };
}
// A widowed person of 60: survivor 60..67 (rows) by own 62..70 (columns), row-major.
function widowed({ ownFixed = null, survivorFixed = null } = {}) {
  const sv = survivorFixed ? [null] : range(60, 67),
    av = ownFixed ? [null] : range(62, 70);
  const cells = [];
  for (const survivor of sv) for (const a of av) cells.push({ survivor, a, b: null, sameAs: null, measure: M(500000) });
  return {
    status: 'ok', kind: 'widowed', ownFixed,
    axes: { kind: 'widowed', a: axis(range(62, 70), 70, ownFixed), b: null, survivor: axis(range(60, 67), 67, survivorFixed) },
    cells, current: { cell: 0, survivor: sv[0], a: av[0], b: null, sameAs: null, measure: M(500000) },
    gridBest: 0, top: [{ cell: 0, measure: M(500000) }], best: { cell: 0, isCurrent: true, measure: M(500000), gain: 0 },
    longevity: null, runs: cells.length, plannings: 1,
  };
}
const at = (r, s, a) => r.cells.findIndex((x) => x.survivor === s && x.a === a);

it('names a choice', async () => {
  const t = await load();
  const s = single();
  c.expect(t.claimChoiceText(s, 8)).toBe('claim at 70');
  c.expect(t.claimChoiceText(s, 8, { short: true })).toBe('70');
  const w = widowed();
  c.expect(t.claimSurvivorFull(w)).toBe(67);
  c.expect(t.claimChoiceText(w, at(w, 60, 70))).toBe('survivor benefit at 60, then your own at 70');
  c.expect(t.claimChoiceText(w, at(w, 67, 62))).toBe('your own benefit at 62, then the survivor benefit at 67 (the full survivor amount)');
  c.expect(t.claimChoiceText(w, at(w, 64, 64))).toBe('both at 64');
  c.expect(t.claimChoiceText(w, at(w, 60, 70), { short: true })).toBe('60 / 70');
  const wo = widowed({ ownFixed: 'atClaim' });
  c.expect(t.claimChoiceText(wo, at(wo, 62, null))).toBe('survivor benefit at 62');
  c.expect(t.claimChoiceText(wo, at(wo, 62, null), { short: true })).toBe('62');
  const ws = widowed({ survivorFixed: 'collecting' });
  c.expect(t.claimSurvivorFull(ws)).toBe(null);
  c.expect(t.claimChoiceText(ws, at(ws, null, 66))).toBe('your own benefit at 66');
  // The current choice outside the grid: a start of 72.
  const out = single({ current: -1, curA: 72 });
  c.expect(t.claimChoiceText(out, -1)).toBe('claim at 72');
  c.expect(t.claimApplyLabel(single())).toBe('Apply: claim at 70');
  const wb = widowed();
  wb.best = { cell: at(wb, 60, 70), isCurrent: false, measure: M(1), gain: 1 };
  c.expect(t.claimApplyLabel(wb)).toBe('Apply: survivor at 60, own at 70');
});

it('the headline', async () => {
  const t = await load();
  c.expect(t.claimHeadline(single({ best: { cell: 0, isCurrent: true, measure: M(100000), gain: 0 } }))).toBe('Best: your current choice, claim at 62.');
  c.expect(t.claimHeadline(single({ best: { cell: 8, isCurrent: false, measure: M(112345.67), gain: 12345.67 } }))).toBe(
    "Best: claim at 70. After-tax end value $12,346 more than your current choice (claim at 62), in today's dollars.",
  );
  const out = single();
  out.top[0] = { cell: 0, measure: M(0, 84) };
  c.expect(t.claimHeadline(out)).toBe('Best: claim at 70. Your money lasts the whole plan; with your current choice (claim at 62) it runs out at 84.');
  out.best = { cell: 8, isCurrent: false, measure: M(0, 88), gain: 0 };
  c.expect(t.claimHeadline(out)).toBe('Best: claim at 70. Your money runs out at 88 instead of 84.');
});

it('the difference text', async () => {
  const t = await load();
  c.expect(t.claimDiffText(12345)).toBe('+$12.3K');
  c.expect(t.claimDiffText(-8000)).toBe('−$8K');
  c.expect(t.claimDiffText(0.4)).toBe('$0');
  c.expect(t.claimDiffText(-1)).toBe('$0');
  c.expect(t.claimDiffText(1.5)).toBe('+$1.5');
});

it("a cell's label and measure", async () => {
  const t = await load();
  const r = single();
  c.expect(t.claimCellLabel(r, 0)).toBe('current');
  c.expect(t.claimCellLabel(r, 1)).toBe('+$10K');
  // Re-measured cells show their own-plan measure.
  c.expect(t.claimShownMeasure(r, 8)).toStrictEqual(M(185000));
  c.expect(t.claimCellLabel(r, 8)).toBe('+$85K');
  c.expect(t.claimShownMeasure(r, 5)).toStrictEqual(M(150000));
  c.expect(t.claimRechecked(r, 8)).toBe(true);
  c.expect(t.claimRechecked(r, 5)).toBe(false);
  c.expect(t.claimRechecked(r, 0)).toBe(true);
  // A twin of a re-measured cell shows the twin's own-plan measure; its label names the twin.
  r.cells[5].sameAs = 8;
  c.expect(t.claimShownMeasure(r, 5)).toStrictEqual(M(185000));
  c.expect(t.claimRechecked(r, 5)).toBe(true);
  c.expect(t.claimCellLabel(r, 5)).toBe('same as 70');
  // A twin of the current choice shows top[0].
  r.cells[3].sameAs = 0;
  c.expect(t.claimShownMeasure(r, 3)).toStrictEqual(M(100000));
  c.expect(t.claimCellLabel(r, 3)).toBe('same as current');
  // The current cell is "current" even when it is itself a twin; its twin's measure shows the current one.
  const q = single({ current: 2 });
  q.cells[2].sameAs = 1;
  c.expect(t.claimCellLabel(q, 2)).toBe('current');
  c.expect(t.claimShownMeasure(q, 1)).toStrictEqual(M(120000));
  // The canonical cell of a current choice that is a twin pays as the current choice does.
  c.expect(t.claimCellLabel(q, 1)).toBe('same as current');
  // A run-out cell; "lasts" when the current choice runs out.
  const o = single();
  o.cells[1].measure = M(0, 84);
  c.expect(t.claimCellLabel(o, 1)).toBe('out at 84');
  o.top[0] = { cell: 0, measure: M(0, 80) };
  c.expect(t.claimCellLabel(o, 2)).toBe('lasts');
  c.expect(t.claimCellLabel(o, 1)).toBe('out at 84');
  // Nothing planned: nothing is re-checked.
  const n = single({ plannings: 0 });
  c.expect(t.claimRechecked(n, 8)).toBe(false);
  c.expect(t.claimRechecked(n, 0)).toBe(false);
});

it("a cell's tooltip", async () => {
  const t = await load();
  const r = single();
  c.expect(t.claimCellTip(r, 5)).toStrictEqual({ head: 'Claim at 67', lines: ["After-tax end value: $150,000 (today's dollars)", '+$50K compared with your current choice'] });
  c.expect(t.claimCellTitle(r, 5)).toBe("Claim at 67: after-tax end value: $150,000 (today's dollars); +$50K compared with your current choice.");
  c.expect(t.claimCellTip(r, 8)).toStrictEqual({
    head: 'Claim at 70',
    lines: ['Best choice', "After-tax end value: $185,000 (today's dollars)", '+$85K compared with your current choice', 'Re-checked with its own cliff plan'],
  });
  c.expect(t.claimCellTip(r, 0)).toStrictEqual({ head: 'Claim at 62', lines: ['Your current choice', "After-tax end value: $100,000 (today's dollars)"] });
  r.cells[4].sameAs = 8;
  c.expect(t.claimCellTip(r, 4).lines[2]).toBe('Pays the same Social Security every year as claim at 70, so the result is the same');
  r.cells[3].sameAs = 0;
  c.expect(t.claimCellTip(r, 3)).toStrictEqual({
    head: 'Claim at 65',
    lines: ["After-tax end value: $100,000 (today's dollars)", 'Pays the same Social Security every year as claim at 62, so the result is the same'],
  });
  // A run-out cell gives its age, never a $0 end value.
  r.cells[1].measure = M(0, 84);
  c.expect(t.claimCellTip(r, 1).lines).toStrictEqual(['Money runs out at 84', 'Your current choice never runs out']);
  const o = single();
  o.top[0] = { cell: 0, measure: M(0, 80) };
  o.cells[1].measure = M(0, 81);
  o.cells[2].measure = M(0, 80);
  o.cells[3].measure = M(0, 78);
  c.expect(t.claimCellTip(o, 1).lines[1]).toBe('1 year later than your current choice');
  c.expect(t.claimCellTip(o, 2).lines[1]).toBe('The same age as your current choice');
  c.expect(t.claimCellTip(o, 3).lines[1]).toBe('2 years earlier than your current choice');
  c.expect(t.claimCellTip(o, 4).lines).toStrictEqual(["After-tax end value: $140,000 (today's dollars)", 'Lasts the whole plan; your current choice runs out at 80']);
  const w = widowed();
  c.expect(t.claimCellTitle(w, at(w, 60, 70))).toBe("Survivor at 60, own at 70: after-tax end value: $500,000 (today's dollars); $0 compared with your current choice.");
});

it('the legend', async () => {
  const t = await load();
  c.expect(t.claimLegend(single())).toBe(
    `Columns: the age you claim at. Each cell: the after-tax end value compared with your current choice (today's dollars); "out at 68" when the money runs out at 68; "same as 62" when that choice pays exactly the same Social Security every year, so its result is the same. ★ best, • re-checked with its own cliff plan, outlined: your current choice. Hover or tap a cell for its figures.`,
  );
  c.expect(t.claimLegend(widowed()).startsWith('Rows: the age the survivor benefit starts. Columns: the age your own benefit starts. Each cell:')).toBe(true);
  c.expect(t.claimLegend(widowed()).includes('"same as 60 / 62" (survivor / own)')).toBe(true);
  c.expect(t.claimLegend(widowed({ ownFixed: 'atClaim' })).startsWith('Rows: the age the survivor benefit starts. Each cell:')).toBe(true);
});

it('the current choice outside the grid', async () => {
  const t = await load();
  c.expect(t.claimCurrentLine(single())).toBe('');
  const out = single({ current: -1, curA: 72 });
  c.expect(t.claimCurrentLine(out)).toBe("Your current choice (claim at 72) is outside the ages searched: after-tax end value $90,000 in today's dollars.");
  out.top[0] = { cell: -1, measure: M(80000, 91) };
  out.current.sameAs = 8;
  c.expect(t.claimCurrentLine(out)).toBe(
    "Your current choice (claim at 72) is outside the ages searched: after-tax end value $80,000 in today's dollars; it runs out at 91; it pays the same as claim at 70.",
  );
  c.expect(t.claimShownMeasure(out, -1)).toStrictEqual(M(80000, 91));
  // The current choice's twin cell shows its measure.
  c.expect(t.claimShownMeasure(out, 8)).toStrictEqual(M(80000, 91));
  c.expect(t.claimCellLabel(out, 8)).toBe('same as current');
});

it('the longevity sentence', async () => {
  const t = await load();
  const row = (cells, ages = [80, 85, 90, 95]) => single({ longevity: cells.map((cell, k) => ({ endAge: ages[k], cell, sameAsCurrent: cell === 0 })) });
  c.expect(t.longevitySentence(row([0, 4, 8, 8]))).toBe('If you live to 90 or longer, claim at 70 wins; to 80, claim at 62; to 85, claim at 66.');
  c.expect(t.longevitySentence(row([0, 0, 8, 8]))).toBe('If you live to 90 or longer, claim at 70 wins; to 80 or 85, claim at 62.');
  c.expect(t.longevitySentence(row([0, 0, 0, 8]))).toBe('If you live to 95 or longer, claim at 70 wins; to 80, 85 or 90, claim at 62.');
  c.expect(t.longevitySentence(row([8, 8, 8, 8]))).toBe("Whatever the plan's end age from 80 to 95, claim at 70 wins.");
  c.expect(t.longevitySentence(row([6, 8, 8], [85, 90, 95]))).toBe('If you live to 90 or longer, claim at 70 wins; to 85, claim at 68.');
  c.expect(t.longevitySentence(row([8], [95]))).toBe('If the plan ends at 95, claim at 70 wins.');
  c.expect(t.longevitySentence(single())).toBe('');
  // An extra current choice (-1) is named as the current choice.
  const out = single({ current: -1, curA: 72, longevity: [{ endAge: 80, cell: 0, sameAsCurrent: false }, { endAge: 85, cell: -1, sameAsCurrent: true }] });
  c.expect(t.longevitySentence(out)).toBe('If you live to 85 or longer, claim at 72 wins; to 80, claim at 62.');
});

it('the fixed-axis, status and measured lines', async () => {
  const t = await load();
  c.expect(t.claimFixedLine(single())).toBe('');
  c.expect(t.claimFixedLine(widowed())).toBe('');
  c.expect(t.claimFixedLine(widowed({ ownFixed: 'atClaim' }))).toBe(
    'Only the survivor start is searched: your own benefit is entered as paid at its start age; enter it at full retirement age to compare both.',
  );
  c.expect(t.claimFixedLine(widowed({ ownFixed: 'collecting' }))).toBe('Only the survivor start is searched: you already collect your own benefit.');
  c.expect(t.claimFixedLine(widowed({ ownFixed: 'past' }))).toBe('Only the survivor start is searched: your own benefit has started (you are past 70).');
  c.expect(t.claimFixedLine(widowed({ ownFixed: 'none' }))).toBe('Only the survivor start is searched: no own benefit is entered.');
  c.expect(t.claimFixedLine(widowed({ survivorFixed: 'collecting' }))).toBe('Only your own start is searched: you already collect the survivor benefit.');
  c.expect(t.claimFixedLine(widowed({ survivorFixed: 'past' }))).toBe('Only your own start is searched: the survivor benefit has reached its full amount.');
  c.expect(t.claimStatusLine('atClaim')).toBe('Enter your benefit at full retirement age (set “amount entered is” to “At full retirement age”) to compare claiming ages.');
  c.expect(t.claimStatusLine('nothing')).toBe('Nothing to choose: your claiming ages are already set (already collecting, or past the last claiming age).');
  c.expect(t.claimStatusLine('ok')).toBe('');
  const first = "Uses standard projections with guardrails off and your current plan settings; depends on life expectancy (yours: 90).";
  c.expect(t.claimLines(single(), { lifeExpectancy: 90, storedPlan: null })).toStrictEqual([
    first,
    'The best cells and your current choice were re-checked with their own cliff plan; the other cells and the end-age row use the current plan.',
  ]);
  c.expect(t.claimLines(single({ plannings: 0 }), { lifeExpectancy: 90, storedPlan: { v: 1 } })).toStrictEqual([first, 'Re-run Plan search after applying.']);
  for (const objective of ['histSurvive', 'histWorst'])
    c.expect(t.claimLines(single({ plannings: 0 }), { lifeExpectancy: 90, storedPlan: { v: 1, objective } })).toStrictEqual([first, 'Applying other ages stops using your plan checked against market history; search again after applying.']);
  // Bond reserve Step 5 (decision 15): a reserve sized net of benefits adds one last line; bondNet false is the lines without it.
  const bondLine = 'Your bond reserve stays sized on expenses less Social Security and pensions in every choice: a later claim holds a larger reserve in the years before its benefits start.';
  c.expect(t.claimLines(single({ plannings: 0 }), { lifeExpectancy: 90, storedPlan: { v: 1 }, bondNet: true })).toStrictEqual([first, 'Re-run Plan search after applying.', bondLine]);
  c.expect(t.claimLines(single({ plannings: 0 }), { lifeExpectancy: 90, storedPlan: null, bondNet: false })).toStrictEqual([first]);
});

it('reads a real search', async () => {
  const w = await world();
  await w.setState({
    singlePerson: true, ageA: 62, retireAgeA: 62, lifeExpectancyA: 90, incomeA: 0, tenure: 'rent', rent: 0, cash: 400000,
    cashReserve: 1000000, taxable: 0, tradIraA: 0, trad401kA: 0, rothIraA: 0, roth401kA: 0, returnRate: 0, hysaRate: 0,
    bondReturn: 0, bondYears: 0, dividendYield: 0, inflation: 0, spending: 10000, healthcare: 0, medicareYearly: 0,
    acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false, stateTax: 'tx', ssMonthlyA: 2000, ssStartAgeA: 62,
    ssBenefitBasisA: 'pia',
  });
  const state = (await w.load('shared/core/store.js')).state;
  const contextFor = (await w.load('shared/ui/results/state-context.js')).stateContextFor();
  const { ownPlanContextFor } = await w.load('us/core/projection/store-context.js');
  const { claimSearch } = await w.load('us/core/optimizer/claim-search.js');
  const t = await w.load('us/core/format/claim-text.js');
  const r = claimSearch(contextFor(state), contextFor, (p, q) => ownPlanContextFor(p)(q));
  // At 90 the best is 70 (PR 3's hand sums: 21 x 29,760 = 624,960 against 62's 29 x 16,800 = 487,200).
  c.expect(t.claimChoiceText(r, r.best.cell)).toBe('claim at 70');
  c.expect(t.claimHeadline(r).startsWith('Best: claim at 70. After-tax end value $')).toBe(true);
  c.expect(t.claimCellLabel(r, r.current.cell)).toBe('current');
  c.expect(r.cells.every((x, i) => t.claimCellTitle(r, i).startsWith(`Claim at ${x.a}: `))).toBe(true);
  c.expect(t.longevitySentence(r)).toBe('If you live to 85 or longer, claim at 70 wins; to 80, claim at 68.');
});

// ---- SS PR 5: couples ----

// A couple of 62: A 62..70 (rows) by B 62..70 (columns), row-major; the current choice (62, 62) is cell 0. `value(a, b)` gives
// each cell's figure; `best` defaults to the cell (70, 62) (the last cell with a fixed axis), re-measured at its grid figure.
const cAt = (r, a, b) => r.cells.findIndex((x) => x.a === a && x.b === b);
function couple({ value = (a, b) => 500000 + 1000 * a - 100 * b, fixedA = null, fixedB = null, best, top, plannings = 0, sameAs = {} } = {}) {
  const av = fixedA ? [null] : range(62, 70),
    bv = fixedB ? [null] : range(62, 70);
  const cells = [];
  for (const a of av) for (const b of bv) cells.push({ survivor: null, a, b, sameAs: null, measure: M(value(a ?? 62, b ?? 62)) });
  const r = {
    status: 'ok', kind: 'couple', ownFixed: null,
    axes: { kind: 'couple', a: axis(range(62, 70), 62, fixedA), b: axis(range(62, 70), 62, fixedB), survivor: null },
    cells, current: { cell: 0, survivor: null, a: av[0], b: bv[0], sameAs: null, measure: cells[0].measure },
    gridBest: 0, longevity: null, runs: cells.length, plannings,
  };
  for (const [k, v] of Object.entries(sameAs)) {
    const [i, j] = [k, v].map((s) => cAt(r, ...s.split(',').map(Number)));
    r.cells[i].sameAs = j;
    r.cells[i].measure = r.cells[j].measure;
  }
  const bi = best ?? (fixedA || fixedB ? cells.length - 1 : cAt(r, 70, 62));
  r.top = top ?? [{ cell: 0, measure: cells[0].measure }, { cell: bi, measure: cells[bi].measure }];
  r.best = { cell: bi, isCurrent: bi === 0, measure: r.cells[bi].measure, gain: r.cells[bi].measure.today - cells[0].measure.today };
  return r;
}

it('a couple: names, the Apply label, the cells and the tooltips', async () => {
  const t = await load();
  const r = couple({ sameAs: { '67,63': '67,62' } });
  c.expect(t.claimChoiceText(r, cAt(r, 70, 62))).toBe('Partner A at 70, Partner B at 62');
  c.expect(t.claimChoiceText(r, cAt(r, 67, 67))).toBe('both at 67');
  c.expect(t.claimChoiceText(r, cAt(r, 70, 62), { short: true })).toBe('70 / 62');
  c.expect(t.claimApplyLabel(r)).toBe('Apply: A at 70, B at 62');
  c.expect(t.claimCellLabel(r, cAt(r, 67, 63))).toBe('same as 67 / 62');
  c.expect(t.claimCellTitle(r, cAt(r, 67, 63)).endsWith('; pays the same Social Security every year as A at 67, B at 62, so the result is the same.')).toBe(true);
  c.expect(t.claimCellTip(r, cAt(r, 70, 62)).head).toBe('A at 70, B at 62');
  c.expect(t.claimCellTitle(r, cAt(r, 70, 62)).startsWith("A at 70, B at 62: best choice; after-tax end value: $563,800 (today's dollars)")).toBe(true);
  c.expect(t.claimLegend(r).startsWith("Rows: the age Partner A's benefit starts. Columns: the age Partner B's benefit starts. ")).toBe(true);
  c.expect(t.claimLegend(r).includes('"same as 67 / 62" (A / B)')).toBe(true);
  c.expect(t.claimLegend(couple({ fixedB: 'atClaim' })).startsWith('Columns: the age Partner A claims at. ')).toBe(true);
  c.expect(t.claimLegend(couple({ fixedA: 'collecting' })).startsWith('Columns: the age Partner B claims at. ')).toBe(true);
  const fb = couple({ fixedB: 'atClaim' }),
    fa = couple({ fixedA: 'collecting' });
  c.expect(t.claimChoiceText(fb, fb.best.cell)).toBe('Partner A at 70');
  c.expect(t.claimChoiceText(fa, fa.best.cell)).toBe('Partner B at 70');
  c.expect(t.claimApplyLabel(fb)).toBe('Apply: A at 70');
  // The current choice outside the grid, paying as a cell does.
  const out = couple();
  out.current = { ...out.current, cell: -1, a: 72, sameAs: cAt(out, 70, 62) };
  c.expect(t.claimCurrentLine(out).endsWith('; it pays the same as A at 70, B at 62.')).toBe(true);
});

it('a couple: the same-age pick and the headline', async () => {
  const t = await load();
  // LOW_EARLY's totals (claim-search.test.js): (70, 62) 704,640, the diagonal rising to (70, 70) 690,720.
  const diag = [591720, 607680, 620040, 642400, 659720, 672000, 682848, 689088, 690720];
  const low = couple({ value: (a, b) => (a === b ? diag[a - 62] : a === 70 && b === 62 ? 704640 : 500000) });
  c.expect(t.claimSameAge(low)).toStrictEqual({ cell: cAt(low, 70, 70), canon: cAt(low, 70, 70), measure: M(690720) });
  c.expect(t.claimHeadline(low)).toBe(
    "Best: Partner A at 70, Partner B at 62. After-tax end value $112,920 more than your current choice (both at 62), in today's dollars. Same age for both: best at 70, $13,920 less than the best.",
  );
  // The best on the diagonal.
  const onDiag = couple({ value: (a, b) => (a === b && a === 67 ? 600000 : 500000), best: cAt(couple(), 67, 67) });
  c.expect(t.claimHeadline(onDiag).endsWith(' It is also the best age for both of you to share.')).toBe(true);
  // A diagonal twin of the best: named "both at 67" and paying the same.
  const twin = couple({
    value: (a, b) => (a === 67 && b <= 67 ? 700000 : 500000),
    best: cAt(couple(), 67, 62),
    sameAs: { '67,63': '67,62', '67,64': '67,62', '67,65': '67,62', '67,66': '67,62', '67,67': '67,62' },
  });
  c.expect(t.claimSameAge(twin)).toStrictEqual({ cell: cAt(twin, 67, 67), canon: cAt(twin, 67, 62), measure: M(700000) });
  c.expect(t.claimHeadline(twin).endsWith(' Same age for both: best at 67, which pays the same.')).toBe(true);
  // Within the $1 tolerance, and below the best by a negative gap (a kept-plan diagonal figure above the re-checked best).
  for (const g of [0.4, -500]) {
    const r = couple({ value: (a, b) => (a === 70 && b === 62 ? 700000 : a === b && a === 66 ? 700000 - g : 500000) });
    c.expect(t.claimHeadline(r).endsWith(' Same age for both: best at 66, about the same as the best.')).toBe(true);
  }
  // Run-outs: every other diagonal cell runs out at 80, the (65, 65) one as given, the best as given.
  const outs = (bestOut, sameOut) => {
    const r = couple({ value: (a, b) => (a === 70 && b === 62 ? 700000 : a === b && a === 65 ? 600000 : 500000) });
    r.cells.forEach((x) => (x.measure = { ...x.measure, depletedAge: x.a === x.b && x.a !== 65 ? 80 : null }));
    r.cells[cAt(r, 65, 65)].measure.depletedAge = sameOut;
    r.best.measure = { ...r.best.measure, depletedAge: bestOut };
    r.top[0].measure = r.cells[0].measure;
    return t.claimHeadline(r);
  };
  c.expect(outs(null, 88).endsWith(' Same age for both: best at 65, which runs out at 88.')).toBe(true);
  c.expect(outs(90, null).endsWith(' Same age for both: best at 65, which lasts the whole plan on the current cliff plan.')).toBe(true);
  c.expect(outs(90, 86).endsWith(' Same age for both: best at 65, running out at 86 instead of 90.')).toBe(true);
  // Running out later than the best (a kept-plan diagonal figure beside the re-checked best) reads as about the same.
  c.expect(outs(86, 90).endsWith(' Same age for both: best at 65, about the same as the best.')).toBe(true);
  // No pick with a fixed axis or for a single person.
  c.expect(t.claimSameAge(couple({ fixedB: 'atClaim' }))).toBe(null);
  c.expect(t.claimSameAge(single())).toBe(null);
  c.expect(t.claimHeadline(couple({ fixedB: 'atClaim' })).includes('Same age')).toBe(false);
  // The current choice best: the same-age sentence still follows.
  const cur = couple({ value: (a, b) => (a === 62 && b === 62 ? 900000 : a === b ? 800000 : 500000), best: 0 });
  c.expect(t.claimHeadline(cur)).toBe('Best: your current choice, both at 62. It is also the best age for both of you to share.');
});

it('a couple: the fixed-axis, status and measured lines', async () => {
  const t = await load();
  c.expect(t.claimFixedLine(couple())).toBe('');
  c.expect(t.claimFixedLine(couple({ fixedB: 'atClaim' }))).toBe(
    "Only Partner A's start is searched: Partner B's benefit is entered as paid at its start age; enter it at full retirement age to compare both.",
  );
  c.expect(t.claimFixedLine(couple({ fixedA: 'collecting' }))).toBe("Only Partner B's start is searched: Partner A already collects.");
  c.expect(t.claimFixedLine(couple({ fixedA: 'past' }))).toBe("Only Partner B's start is searched: Partner A's benefit has started (past 70).");
  c.expect(t.claimFixedLine(couple({ fixedB: 'none' }))).toBe("Only Partner A's start is searched: Partner B has no benefit entered.");
  const both = { kind: 'couple', a: axis([], 62, 'atClaim'), b: axis([], 62, 'atClaim'), survivor: null };
  c.expect(t.claimStatusLine('atClaim', both)).toBe(
    "Enter Partner A's and Partner B's benefits at full retirement age (set “amount entered is” to “At full retirement age”) to compare claiming ages.",
  );
  c.expect(t.claimStatusLine('atClaim', { ...both, a: axis([], 70, 'collecting') })).toBe(
    "Enter Partner B's benefit at full retirement age (set “amount entered is” to “At full retirement age”) to compare claiming ages.",
  );
  c.expect(t.claimStatusLine('atClaim', { kind: 'single', a: axis([], 62, 'atClaim'), b: null, survivor: null }).startsWith('Enter your benefit')).toBe(true);
  c.expect(t.claimLines(couple(), { lifeExpectancy: 90, lifeExpectancyB: 88, survivorEnabled: true, storedPlan: null })).toStrictEqual([
    'Uses standard projections with guardrails off and your current plan settings; depends on life expectancy (A: 90, B: 88).',
    'No end-age row for a couple: survivor modeling covers the first death.',
  ]);
  c.expect(t.claimLines(couple({ plannings: 4 }), { lifeExpectancy: 90, lifeExpectancyB: 88, survivorEnabled: false, storedPlan: [1] })).toStrictEqual([
    'Uses standard projections with guardrails off and your current plan settings; depends on life expectancy (A: 90, B: 88).',
    'No end-age row for a couple: turn on survivor modeling to see a death mid-plan.',
    'The best cells and your current choice were re-checked with their own cliff plan; the other cells use the current plan.',
    'Re-run Plan search after applying.',
  ]);
});

it('reads a real couple search', async () => {
  const w = await world();
  // claim-search.test.js's LOW_EARLY: A 2,000 and B 400 at full retirement age, B dying at 75, zero tax.
  await w.setState({
    singlePerson: false, filingStatus: 'mfj', marryLater: false, ageA: 62, ageB: 62, retireAgeA: 62, retireAgeB: 62, lifeExpectancyA: 90,
    lifeExpectancyB: 90, incomeA: 0, incomeB: 0, tenure: 'rent', rent: 0, homeValue: 0, mortgage: 0, mortgagePrincipal: 0, maintenance: 0,
    cash: 400000, cashReserve: 1000000, taxable: 0, tradIraA: 0, trad401kA: 0, rothIraA: 0, roth401kA: 0, tradIraB: 0, trad401kB: 0,
    rothIraB: 0, roth401kB: 0, returnRate: 0, hysaRate: 0, bondReturn: 0, bondYears: 0, dividendYield: 0, inflation: 0, spending: 10000,
    healthcare: 0, medicareYearly: 0, acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false, stateTax: 'tx', ltcEnabled: false,
    survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 75, survivorSpendingPct: 100, ssMonthlyA: 2000, ssMonthlyB: 400,
    ssStartAgeA: 62, ssStartAgeB: 62, ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia',
  });
  const state = (await w.load('shared/core/store.js')).state;
  const contextFor = (await w.load('shared/ui/results/state-context.js')).stateContextFor();
  const { ownPlanContextFor } = await w.load('us/core/projection/store-context.js');
  const { claimSearch } = await w.load('us/core/optimizer/claim-search.js');
  const t = await w.load('us/core/format/claim-text.js');
  const r = claimSearch(contextFor(state), contextFor, (p, q) => ownPlanContextFor(p)(q));
  c.expect(t.claimChoiceText(r, r.best.cell)).toBe('Partner A at 70, Partner B at 62');
  c.expect(t.claimHeadline(r)).toBe(
    "Best: Partner A at 70, Partner B at 62. After-tax end value $112,920 more than your current choice (both at 62), in today's dollars. Same age for both: best at 70, $13,920 less than the best.",
  );
  const s = t.claimSameAge(r);
  c.expect([r.cells[s.cell].a, r.cells[s.cell].b]).toStrictEqual([70, 70]);
  c.expect(s.measure).toStrictEqual(t.claimShownMeasure(r, s.cell));
  c.expect(r.cells.every((x, i) => t.claimCellTitle(r, i).startsWith(`A at ${x.a}, B at ${x.b}: `))).toBe(true);
});

// ---- Couple survivor PR A: a death inside the claiming ages ----

// A couple of 62 where the late partner dies at `age` with the folded axis [62 .. age - 1, unclaimed] (the other partner 62..70),
// Partner A's ages the rows; the current choice (62, 62) is cell 0, the best the cell `best` ([a, b]).
function coupleDeath({ partner = 'A', age = 66, unclaimed = 66, best = [unclaimed, 62], fixedOther = null } = {}) {
  const folded = [...range(62, Math.ceil(age) - 1), unclaimed],
    other = fixedOther ? [null] : range(62, 70),
    av = partner === 'A' ? folded : other,
    bv = partner === 'A' ? other : folded;
  const cells = [];
  for (const a of av) for (const b of bv) cells.push({ survivor: null, a, b, sameAs: null, measure: M(500000 + 1000 * (a ?? 62) - 100 * (b ?? 62)) });
  const otherAxis = axis(range(62, 70), 62, fixedOther);
  const r = {
    status: 'ok', kind: 'couple', ownFixed: null,
    axes: {
      kind: 'couple',
      a: partner === 'A' ? axis(folded, 62) : otherAxis,
      b: partner === 'A' ? otherAxis : axis(folded, 62),
      survivor: null,
      death: { partner, age, unclaimed },
    },
    cells, current: { cell: 0, survivor: null, a: av[0], b: bv[0], sameAs: null, measure: cells[0].measure },
    gridBest: 0, longevity: null, runs: cells.length, plannings: 0,
  };
  const bi = cAt(r, ...best);
  r.top = [{ cell: 0, measure: cells[0].measure }, { cell: bi, measure: cells[bi].measure }];
  r.best = { cell: bi, isCurrent: bi === 0, measure: cells[bi].measure, gain: cells[bi].measure.today - cells[0].measure.today };
  return r;
}

it('a couple with a death inside the claiming ages: names, the Apply label and the same-age pick', async () => {
  const t = await load();
  const r = coupleDeath();
  c.expect(t.claimChoiceText(r, cAt(r, 66, 62))).toBe('Partner A not claiming (dies at 66), Partner B at 62');
  c.expect(t.claimChoiceText(r, cAt(r, 66, 62), { short: true })).toBe('none / 62');
  c.expect(t.claimChoiceText(r, cAt(r, 66, 66))).toBe('Partner A not claiming (dies at 66), Partner B at 66');
  c.expect(t.claimChoiceText(r, cAt(r, 65, 65))).toBe('both at 65');
  c.expect(t.claimApplyLabel(r)).toBe('Apply: A not claiming, B at 62');
  c.expect(t.claimCellTip(r, cAt(r, 66, 70)).head).toBe('A not claiming, B at 70');
  // The (66, 66) cell is never a same-age pair: with every other diagonal cell gone, no pick.
  const only = coupleDeath();
  only.cells = only.cells.filter((x) => x.a !== x.b || x.a === 66);
  only.current.cell = cAt(only, 62, 63);
  only.best = { ...only.best, cell: cAt(only, 66, 62) };
  only.top = [{ cell: only.current.cell, measure: only.cells[only.current.cell].measure }, { cell: only.best.cell, measure: only.best.measure }];
  c.expect(t.claimSameAge(only)).toBe(null);
  // With the (66, 66) cell the best of all, the pick is still a real diagonal cell.
  const big = coupleDeath({ best: [66, 66] });
  big.cells[cAt(big, 66, 66)].measure = M(900000);
  big.best.measure = M(900000);
  big.top[1].measure = M(900000);
  c.expect(big.cells[t.claimSameAge(big).cell].a).toBe(65);
  c.expect(t.claimHeadline(big).includes('It is also the best age for both')).toBe(false);
  // A representative age past the death age (a current start of 68): (68, 68) is not a same-age pair either.
  const late = coupleDeath({ unclaimed: 68, best: [68, 68] });
  late.cells[cAt(late, 68, 68)].measure = M(900000);
  c.expect(t.claimChoiceText(late, cAt(late, 68, 68))).toBe('Partner A not claiming (dies at 66), Partner B at 68');
  c.expect(late.cells[t.claimSameAge(late).cell].a).toBe(65);
  // No death on the axes (the fixtures above have no `death`): the old names.
  c.expect(t.claimChoiceText(couple(), cAt(couple(), 66, 66))).toBe('both at 66');
  // Partner B dies at 66, the representative age 68.
  const b = coupleDeath({ partner: 'B', unclaimed: 68, best: [62, 68] });
  c.expect(t.claimChoiceText(b, cAt(b, 62, 68))).toBe('Partner A at 62, Partner B not claiming (dies at 66)');
  c.expect(t.claimChoiceText(b, cAt(b, 62, 68), { short: true })).toBe('62 / none');
  c.expect(t.claimApplyLabel(b)).toBe('Apply: A at 62, B not claiming');
  c.expect(t.claimAxisHeader(b, 'b', 68)).toBe('66+');
  c.expect(t.claimAxisHeader(b, 'a', 68)).toBe('68');
  // The other partner fixed: one axis, the late partner's.
  const one = coupleDeath({ fixedOther: 'collecting', best: [66, null] });
  c.expect(t.claimChoiceText(one, one.best.cell)).toBe('Partner A not claiming (dies at 66)');
  c.expect(t.claimChoiceText(one, one.best.cell, { short: true })).toBe('none');
  c.expect(t.claimApplyLabel(one)).toBe('Apply: A not claiming');
});

it('a couple with a death inside the claiming ages: the death line, the headers, the fixed, status and current lines', async () => {
  const t = await load();
  const r = coupleDeath();
  c.expect(t.claimDeathLine(r)).toBe('Partner A dies at 66 in this plan: a start at 66 or later is never paid, so those ages are one choice.');
  c.expect(t.claimAxisHeader(r, 'a', 66)).toBe('66+');
  c.expect(t.claimAxisHeader(r, 'a', 65)).toBe('65');
  c.expect(t.claimAxisHeader(r, 'b', 66)).toBe('66');
  c.expect(t.claimDeathLine(coupleDeath({ partner: 'B', age: 64, unclaimed: 64, best: [62, 64] }))).toBe(
    'Partner B dies at 64 in this plan: a start at 64 or later is never paid, so those ages are one choice.',
  );
  const notFolded = coupleDeath();
  notFolded.axes.death = { partner: 'A', age: 75, unclaimed: null };
  c.expect(t.claimDeathLine(notFolded)).toBe('');
  c.expect(t.claimAxisHeader(notFolded, 'a', 66)).toBe('66');
  const noDeath = coupleDeath();
  noDeath.axes.death = null;
  c.expect(t.claimDeathLine(noDeath)).toBe('');
  c.expect(t.claimDeathLine(couple())).toBe('');
  c.expect(t.claimAxisHeader(couple(), 'a', 66)).toBe('66');
  // The late partner's axis fixed as 'deceased'.
  c.expect(t.claimFixedLine(couple({ fixedA: 'deceased' }))).toBe("Only Partner B's start is searched: Partner A dies before a benefit could start.");
  c.expect(t.claimFixedLine(couple({ fixedB: 'deceased' }))).toBe("Only Partner A's start is searched: Partner B dies before a benefit could start.");
  const dead = (other) => ({ kind: 'couple', a: axis([], 62, 'deceased'), b: axis([], 62, other), survivor: null, death: { partner: 'A', age: 60, unclaimed: null } });
  c.expect(t.claimStatusLine('nothing', dead('collecting'))).toBe('Nothing to choose: Partner A dies before a benefit could start and Partner B already collects.');
  c.expect(t.claimStatusLine('nothing', dead('none'))).toBe('Nothing to choose: Partner A dies before a benefit could start and Partner B has no benefit entered.');
  c.expect(t.claimStatusLine('nothing', dead('past'))).toBe("Nothing to choose: Partner A dies before a benefit could start and Partner B's benefit has started (past 70).");
  const deadB = { kind: 'couple', a: axis([], 70, 'collecting'), b: axis([], 62, 'deceased'), survivor: null, death: { partner: 'B', age: 60, unclaimed: null } };
  c.expect(t.claimStatusLine('nothing', deadB)).toBe('Nothing to choose: Partner B dies before a benefit could start and Partner A already collects.');
  c.expect(t.claimStatusLine('nothing', { kind: 'couple', a: axis([], 70, 'past'), b: axis([], 70, 'collecting'), survivor: null, death: null })).toBe(
    'Nothing to choose: your claiming ages are already set (already collecting, or past the last claiming age).',
  );
  // Under the late-start switch, a death at 72 and a current start of 73: the extra run outside the grid, never paid.
  const out = couple();
  out.axes.death = { partner: 'A', age: 72, unclaimed: null };
  out.current = { ...out.current, cell: -1, a: 73 };
  out.top[0] = { cell: -1, measure: M(450000) };
  c.expect(t.claimCurrentLine(out)).toBe(
    "Your current choice (Partner A at 73, Partner B at 62) is outside the ages searched (never paid: Partner A dies at 72): after-tax end value $450,000 in today's dollars.",
  );
  out.current.a = 71;
  c.expect(t.claimCurrentLine(out)).toBe("Your current choice (Partner A at 71, Partner B at 62) is outside the ages searched: after-tax end value $450,000 in today's dollars.");
  // A folded axis holds A's current start (the "not claiming" age 68); only B's late start (72) is outside the grid: nothing is never paid.
  const folded = coupleDeath({ age: 66, unclaimed: 68 });
  folded.current = { ...folded.current, cell: -1, a: 68, b: 72 };
  folded.top[0] = { cell: -1, measure: M(450000) };
  c.expect(t.claimCurrentLine(folded).includes('never paid')).toBe(false);
});

// ---- Couple survivor PR B: a couple's survivor start ----

// A couple where Partner A dies (at 72, past the claiming ages; at 60 when A's axis is 'deceased') and Partner B's survivor
// benefit can start at 63 to 67. Cells row-major, survivor by A by B, as the search builds them; `fixedA` / `fixedB` fix an own
// axis (null in the cells). `cur` and `best` are [survivor, a, b]; `bestToday` re-measures the best (its grid figure by default).
const sAt = (r, s, a, b) => r.cells.findIndex((x) => x.survivor === s && x.a === a && x.b === b);
function coupleSurv({ av = [62, 67, 70], bv = [62, 67], fixedA = null, fixedB = null, value = (s, a, b) => 500000 + 1000 * s + 100 * a - 10 * b, cur = [63, 67, 62], best = [66, 67, 62], bestToday = null } = {}) {
  const sv = range(63, 67),
    A = fixedA ? [null] : av,
    B = fixedB ? [null] : bv;
  const cells = [];
  for (const s of sv) for (const a of A) for (const b of B) cells.push({ survivor: s, a, b, sameAs: null, measure: M(value(s, a ?? 0, b ?? 0)) });
  const r = {
    status: 'ok', kind: 'couple', ownFixed: null,
    axes: { kind: 'couple', a: axis(av, 67, fixedA), b: axis(bv, 62, fixedB), survivor: axis(sv, cur[0]), death: { partner: 'A', age: fixedA === 'deceased' ? 60 : 72, unclaimed: null } },
    cells, gridBest: 0, longevity: null, runs: cells.length, plannings: 0,
  };
  const ci = sAt(r, cur[0], fixedA ? null : cur[1], fixedB ? null : cur[2]),
    bi = sAt(r, best[0], fixedA ? null : best[1], fixedB ? null : best[2]),
    bm = bestToday === null ? cells[bi].measure : M(bestToday);
  r.current = { cell: ci, survivor: cur[0], a: fixedA ? null : cur[1], b: fixedB ? null : cur[2], sameAs: null, measure: cells[ci].measure };
  r.top = [{ cell: ci, measure: cells[ci].measure }, { cell: bi, measure: bm }];
  r.best = { cell: bi, isCurrent: bi === ci, measure: bm, gain: bm.today - cells[ci].measure.today };
  return r;
}
const noNull = (xs) => xs.every((x) => !String(x).includes('null'));

it('a couple survivor start: names, the Apply label, the first age', async () => {
  const t = await load();
  const r = coupleSurv();
  c.expect(t.claimChoiceText(r, sAt(r, 66, 67, 62))).toBe("Partner A at 67, Partner B at 62; Partner B's survivor benefit at 66");
  c.expect(t.claimChoiceText(r, sAt(r, 63, 67, 62))).toBe("Partner A at 67, Partner B at 62; Partner B's survivor benefit at 63 (as soon as it can start)");
  c.expect(t.claimChoiceText(r, sAt(r, 66, 67, 62), { short: true })).toBe('67 / 62 / s66');
  c.expect(t.claimChoiceText(r, sAt(r, 64, 67, 67))).toBe("both at 67; Partner B's survivor benefit at 64");
  c.expect(t.claimApplyLabel(r)).toBe('Apply: A at 67, B at 62, survivor at 66');
  c.expect(t.claimCellTip(r, sAt(r, 66, 67, 62)).head).toBe('A at 67, B at 62, survivor at 66');
  c.expect(t.claimSurvivorFirst(r)).toBe(63);
  c.expect(t.claimSurvivorFull(r)).toBe(null);
  c.expect(t.claimSurvivorFirst(couple())).toBe(null);
  c.expect(t.claimSurvivorFirst(widowed())).toBe(null);
  // The headline names the survivor start.
  c.expect(t.claimHeadline(r).startsWith("Best: Partner A at 67, Partner B at 62; Partner B's survivor benefit at 66. After-tax end value $3,000 more than your current choice (Partner A at 67, Partner B at 62; Partner B's survivor benefit at 63 (as soon as it can start))")).toBe(true);
  // Partner B dies: Partner A's survivor benefit.
  r.axes.death.partner = 'B';
  c.expect(t.claimChoiceText(r, sAt(r, 66, 67, 62))).toBe("Partner A at 67, Partner B at 62; Partner A's survivor benefit at 66");
});

it('a couple survivor start: the cell a pair shows (Decision 7b)', async () => {
  const t = await load();
  // The best (64, 70, 62) is shown for its pair though the pair's 67 has the higher grid figure.
  const r = coupleSurv({ best: [64, 70, 62] });
  c.expect(t.claimPairCell(r, 70, 62)).toBe(sAt(r, 64, 70, 62));
  // Another pair: the grid winner (the latest start pays the most here).
  c.expect(t.claimPairCell(r, 67, 67)).toBe(sAt(r, 67, 67, 67));
  // The pair holding the current cell (63, 67, 62) shows its winner, 67, labelled by its difference (+$4K), not "current".
  const shown = t.claimPairCell(r, 67, 62);
  c.expect(shown).toBe(sAt(r, 67, 67, 62));
  c.expect(t.claimCellLabel(r, shown)).toBe('+$4K');
  // Ties: the current cell first (65 here), else the earliest survivor start.
  const tie = coupleSurv({ value: (s, a) => (a === 70 ? 600000 : 500000), cur: [65, 67, 62], best: [63, 70, 62] });
  c.expect(t.claimPairCell(tie, 67, 62)).toBe(sAt(tie, 65, 67, 62));
  c.expect(t.claimCellLabel(tie, sAt(tie, 65, 67, 62))).toBe('current');
  c.expect(t.claimPairCell(tie, 62, 67)).toBe(sAt(tie, 63, 62, 67));
  // No survivor axis: the pair's one cell.
  c.expect(t.claimPairCell(couple(), 70, 62)).toBe(cAt(couple(), 70, 62));
  // The same-age pick reads each diagonal pair through claimPairCell: (62, 62) shows the best (re-measured at 700,000), not its
  // 66 (800,000 on the kept plan); (67, 67) pays 500,000.
  const d = coupleSurv({ value: (s, a, b) => (a === 62 && b === 62 ? (s === 66 ? 800000 : 650000) : 500000), best: [63, 62, 62], bestToday: 700000 });
  c.expect(t.claimSameAge(d)).toStrictEqual({ cell: sAt(d, 63, 62, 62), canon: sAt(d, 63, 62, 62), measure: M(700000) });
  c.expect(t.claimHeadline(d).endsWith(' It is also the best age for both of you to share.')).toBe(true);
  const d2 = coupleSurv({ value: (s, a, b) => (a === 67 && b === 67 && s === 65 ? 650000 : 500000), best: [63, 70, 62], bestToday: 700000 });
  c.expect(t.claimHeadline(d2).endsWith(" Same age for both: best at 67 with Partner B's survivor benefit at 65, $50,000 less than the best.")).toBe(true);
});

it('a couple survivor start: the layouts (Decision 7a)', async () => {
  const t = await load();
  c.expect(t.claimGridLayout(coupleSurv())).toStrictEqual({ rowKey: 'a', colKey: 'b', head: 'A ↓<br>B →', pairs: true });
  const byB = coupleSurv({ fixedA: 'deceased', cur: [63, null, 62], best: [66, null, 62] });
  c.expect(t.claimGridLayout(byB)).toStrictEqual({ rowKey: 'survivor', colKey: 'b', head: 'Survivor ↓<br>B →', pairs: false });
  const byA = coupleSurv({ fixedB: 'collecting', cur: [63, 67, null], best: [66, 70, null] });
  c.expect(t.claimGridLayout(byA)).toStrictEqual({ rowKey: 'survivor', colKey: 'a', head: 'Survivor ↓<br>A →', pairs: false });
  const only = coupleSurv({ fixedA: 'deceased', fixedB: 'collecting', cur: [63, null, null], best: [67, null, null] });
  c.expect(t.claimGridLayout(only)).toStrictEqual({ rowKey: 'survivor', colKey: 'b', head: 'Survivor at', pairs: false });
  // The layouts without a couple's survivor axis are unchanged.
  c.expect(t.claimGridLayout(couple())).toStrictEqual({ rowKey: 'a', colKey: 'b', head: 'A ↓<br>B →', pairs: false });
  c.expect(t.claimGridLayout(couple({ fixedB: 'atClaim' }))).toStrictEqual({ rowKey: 'b', colKey: 'a', head: 'A at', pairs: false });
  c.expect(t.claimGridLayout(couple({ fixedA: 'collecting' }))).toStrictEqual({ rowKey: 'a', colKey: 'b', head: 'B at', pairs: false });
  c.expect(t.claimGridLayout(single())).toStrictEqual({ rowKey: 'survivor', colKey: 'a', head: 'Claim at', pairs: false });
  c.expect(t.claimGridLayout(widowed())).toStrictEqual({ rowKey: 'survivor', colKey: 'a', head: 'Survivor ↓<br>own →', pairs: false });
  c.expect(t.claimGridLayout(widowed({ ownFixed: 'atClaim' })).head).toBe('Survivor at');
  c.expect(t.claimGridLayout(widowed({ survivorFixed: 'collecting' })).head).toBe('Own at');
  // Survivor only.
  const so = only.best.cell;
  c.expect(t.claimChoiceText(only, so)).toBe("Partner B's survivor benefit at 67");
  c.expect(t.claimChoiceText(only, so, { short: true })).toBe('s67');
  c.expect(t.claimApplyLabel(only)).toBe('Apply: survivor at 67');
  c.expect(t.claimCellTip(only, so).head).toBe('Survivor at 67');
  c.expect(t.claimFixedLine(only)).toBe("Only Partner B's survivor benefit start is searched: Partner A dies before a benefit could start and Partner B already collects.");
  c.expect(t.claimLegend(only).startsWith("Rows: the age Partner B's survivor benefit starts at. Each cell:")).toBe(true);
  c.expect(noNull(only.cells.map((x, i) => t.claimCellTitle(only, i) + t.claimCellLabel(only, i) + t.claimChoiceText(only, i, { short: true })).concat([t.claimHeadline(only), t.claimLegend(only), t.claimCurrentLine(only)]))).toBe(true);
  // Survivor by B.
  const sb = byB.best.cell;
  c.expect(t.claimChoiceText(byB, sb)).toBe("Partner B at 62; Partner B's survivor benefit at 66");
  c.expect(t.claimChoiceText(byB, sb, { short: true })).toBe('62 / s66');
  c.expect(t.claimApplyLabel(byB)).toBe('Apply: B at 62, survivor at 66');
  c.expect(t.claimFixedLine(byB)).toBe("Only Partner B's start and survivor benefit start are searched: Partner A dies before a benefit could start.");
  c.expect(t.claimLegend(byB).startsWith("Rows: the age Partner B's survivor benefit starts at. Columns: the age Partner B claims at. Each cell:")).toBe(true);
  c.expect(noNull(byB.cells.map((x, i) => t.claimCellTitle(byB, i) + t.claimCellLabel(byB, i) + t.claimChoiceText(byB, i, { short: true })).concat([t.claimHeadline(byB), t.claimLegend(byB)]))).toBe(true);
  // The pair-reduced legend and fixed line.
  const p = coupleSurv();
  c.expect(t.claimLegend(p).startsWith("Rows: the age Partner A's benefit starts. Columns: the age Partner B's benefit starts. Each cell shows the pair with the best start for Partner B's survivor benefit. Each cell:")).toBe(true);
  c.expect(t.claimLegend(p).includes('"same as 67 / 62 / s64" (A / B / survivor)')).toBe(true);
  c.expect(t.claimFixedLine(p)).toBe('');
});

it('a couple survivor start: the shades scale over the shown cells', async () => {
  const t = await load();
  // The hidden cell (66, 67, 62) pays the most; its pair shows the best (64). Shown: (62, 62) 572,580, (62, 67) 572,530,
  // (67, 62) 570,080, (67, 67) 573,030, (70, 62) 573,380, (70, 67) 573,330.
  const r = coupleSurv({ value: (s, a, b) => (s === 66 && a === 67 && b === 62 ? 900000 : 500000 + 1000 * s + 100 * a - 10 * b), best: [64, 67, 62] });
  const shown = [];
  for (const a of [62, 67, 70]) for (const b of [62, 67]) shown.push(t.claimPairCell(r, a, b));
  const sh = t.claimShades(r, shown);
  c.expect(sh[4]).toBe('color-mix(in srgb, var(--green) 45%, transparent)');
  c.expect(sh[2]).toBe('color-mix(in srgb, var(--green) 8%, transparent)');
  // A run-out cell is on the red scale; one distinct value gives the middle shade.
  const s1 = single();
  s1.cells[1].measure = M(0, 84);
  const all = t.claimShades(s1, s1.cells.map((x, i) => i));
  c.expect(all[1]).toBe('color-mix(in srgb, var(--red) 26%, transparent)');
  c.expect(all[0]).toBe('color-mix(in srgb, var(--green) 8%, transparent)');
});

it('a re-measured top entry that is itself a twin shows its own-plan figures', async () => {
  const t = await load();
  const r = single();
  // Cell 7 (69) pays as cell 4 (66) does and was re-measured with its own plan.
  r.cells[7].sameAs = 4;
  r.cells[7].measure = r.cells[4].measure;
  r.cells[2].sameAs = 4;
  r.cells[2].measure = r.cells[4].measure;
  r.top[2] = { cell: 7, measure: M(175000) };
  c.expect(t.claimShownMeasure(r, 7)).toStrictEqual(M(175000));
  c.expect(t.claimShownMeasure(r, 4)).toStrictEqual(M(175000));
  c.expect(t.claimShownMeasure(r, 2)).toStrictEqual(M(175000));
  c.expect(t.claimRechecked(r, 4)).toBe(true);
  c.expect(t.claimCellLabel(r, 4)).toBe('+$75K');
  c.expect(t.claimCellLabel(r, 7)).toBe('same as 66');
});

it('the fixed line names the survivor; the re-checked marker on a twin', async () => {
  const t = await load();
  // B dies, A's own axis fixed (collecting): B's start varies and the survivor benefit is A's.
  const bDies = coupleSurv({ fixedA: 'collecting', cur: [63, null, 62], best: [66, null, 62] });
  bDies.axes.death = { partner: 'B', age: 72, unclaimed: null };
  c.expect(t.claimFixedLine(bDies)).toBe("Only Partner B's start and Partner A's survivor benefit start are searched: Partner A already collects.");
  // A dies with A's folded axis varied, B fixed (collecting): the survivor benefit is B's.
  const aFolded = coupleSurv({ av: [62, 63, 66], fixedB: 'collecting', cur: [63, 62, null], best: [66, 66, null] });
  aFolded.axes.death = { partner: 'A', age: 66, unclaimed: 66 };
  c.expect(t.claimFixedLine(aFolded)).toBe("Only Partner A's start and Partner B's survivor benefit start are searched: Partner B already collects.");
  // A re-measured top entry that is a twin carries the dot; another twin of its canonical cell does not; the current cell does not.
  const r = single();
  r.cells[7].sameAs = 4;
  r.cells[2].sameAs = 4;
  r.top[2] = { cell: 7, measure: M(175000) };
  c.expect(t.claimMarkRechecked(r, 7)).toBe(true);
  c.expect(t.claimMarkRechecked(r, 4)).toBe(true);
  c.expect(t.claimMarkRechecked(r, 2)).toBe(false);
  c.expect(t.claimMarkRechecked(r, 0)).toBe(false);
  c.expect(t.claimMarkRechecked(r, 5)).toBe(false);
  c.expect(t.claimMarkRechecked(single({ plannings: 0 }), 8)).toBe(false);
});
