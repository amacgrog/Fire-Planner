// UI check (CI: `npm run test:ui`, not `npm test`) of the plan optimizer card's reserve-shape lines (bond reserve Step 6 PR 2, Task 3;
// src/us/ui/results/plan-optimizer.js, shapeLines): after a history search the card names the reserve shapes that held up about as well
// on the chosen goal (a range of shapes, never one "optimal" figure), says when your current reserve is one of them, and says how far
// the next shape fell behind in plain counts. Cases:
//   1. a multi-shape result: the shapes sentence with the goal and every near shape, "Your current reserve is one of them.", the next
//      line's count against the winner's stats, the Apply note;
//   2. a single-shape result that is the user's own reserve;
//   3. a winner of no reserve from a reserve of 4 years: the general-shape line; 5. Apply sets that winner and Undo restores it;
//   3b. an automatic-plan reference (the winner is a re-ranked plan): the next line's count comes from the reference, not the winner,
//      and ends "(each shape checked with the automatic plan at these settings)."; the 'winner' kind keeps the bare period;
//   4. a held plan's glide shapes ("your 5 years kept for life");
//   6. no "optimal", "best for you" or "recommended" in any card text drawn;
//   6b. one click of Search with no search options (the default: bonds on, budget 100) run to its end: the shapes are drawn;
//   8. the owned-bonds floor (N6): bonds owned now force a floor above 0; no shape below it but the user's own;
//   7. 390 px: no sideways scroll, the summary fits.
// Households: the draw scan's synthetic households (tests/unit/helpers/draw-households.mjs) at the new bond defaults (4 years moved to
// stocks over 5, trigger 10, cap 20): index 6 "3.5% owner retires now single", 14 "4.0% renter retires in 3 single", 8 "3.5% owner
// retires in 3 single" (14 and 8 found again 2026-12-25, after the engine fixes of the first-user audit), 24 "4.5% renter retires now single" (held). Found by a scratch scan of the 48 at both rankings (2026-12-15).
// (The held plan's Apply note, "Apply moves your reserve to stocks over G years" / "Apply keeps your reserve for life", is checked in case 4 only if a held household draws it.)
// Every check reads the hook's result and the DOM, never a pasted engine figure.
// The pages are held (tests/helpers/hold-guidance.js, as tests/ui_scripts.js holds them).
//   node test_history_bond_range.js
require('./tests/helpers/hold-guidance.js');
const { chromium } = require('playwright');
const path = require('path');
const { pathToFileURL } = require('url');

const T0 = Date.now();
let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) pass++;
  else {
    fail++;
    console.log('FAIL: ' + desc + (detail !== undefined ? ' -- ' + JSON.stringify(detail).slice(0, 700) : ''));
  }
}

const STORAGE_KEY = 'fireCouplePlanner.massachusettsOffline.v1';
const URL = pathToFileURL(path.resolve(__dirname, 'dist', 'Planner_US.html')).href;
const GOAL = { histSurvive: 'survive the most market histories', histWorst: 'best worst case' };
const DEFAULTS = { bondYears: 4, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 };
const PAIR = { fields: ['bondYears', 'bondGlideYears'], reRank: false, budget: 100, bonds: true };
const YOURS_MANY = 'Your current reserve is one of them.';
const YOURS_ONE = 'It is your current reserve.';
const GENERAL = 'The starting reserve is a general shape; on this goal your plan did as well without one.';
const APPLY_START = 'Apply sets ';
const AUTO = ' (each shape checked with the automatic plan at these settings).';

const yrs = (n) => `${n} year${n === 1 ? '' : 's'}`;
// A shape as the card writes it (the held form "your N years ..." when `held`).
const shapeOf = (x, held, said) => (held
  ? `your ${yrs(x.bondYears)} ${x.bondGlideYears > 0 ? 'moved to stocks over ' + x.bondGlideYears : 'kept for life'}`
  : x.bondYears === 0 ? 'no reserve' : `${yrs(x.bondYears)} ${x.bondGlideYears > 0 ? (said ? '' : 'moved to stocks ') + 'over ' + x.bondGlideYears : 'kept for life'}`);
// The shapes sentence: "moved to stocks" is dropped only after an earlier shape in the sentence has said it.
const shapesSentence = (r, held) => {
  let said = false;
  const names = r.near.map((x) => {
    const t = shapeOf(x, held, said);
    if (!held && x.bondYears > 0 && x.bondGlideYears > 0) said = true;
    return t;
  });
  return r.near.length > 1
    ? `These reserve shapes held up about as well in market history on the goal '${GOAL[r.ranking]}': ${names.join('; ')}.`
    : `This reserve shape held up best in market history on the goal '${GOAL[r.ranking]}': ${names[0]}.`;
};
// Structural: every "N years over G" (no "moved to stocks") comes after a "moved to stocks" in the same sentence.
const shortFormsOk = (summary) => {
  const m = /goal '[^']*': ([^.]*)\./.exec(summary);
  if (!m) return false;
  let said = false;
  for (const part of m[1].split('; ')) {
    if (part.includes('moved to stocks')) said = true;
    else if (/^\d+ years? over \d+$/.test(part) && !said) return false;
  }
  return true;
};
// The Apply note: the winner's own shape, in full.
const applyNote = (r, held) => `Apply sets ${shapeOf(r.settings, held, false)}; the other shapes held up about as well on this goal, so you can set one yourself under Retirement bonds.`;
// The next line as drawn, parsed, or null.
const nextLine = (summary) => {
  const m = /The next shape, (.+?), (ran out in (\d+) more of the (\d+) histories|fell short in (\d+) more years across the histories|had a (worst 10%|median end value) about (\d+)% lower|had a lower (worst 10%|median end value))( \(each shape checked with the automatic plan at these settings\))?\./.exec(summary);
  return m ? { shape: m[1], text: m[2], ranOut: m[3] && +m[3], of: m[4] && +m[4], short: m[5] && +m[5], key: m[6] || m[8], pct: m[7] && +m[7], auto: !!m[9] } : null;
};
// The key order of each ranking, read from keysOf in src/us/core/optimizer/history-rank.js.
const KEYS = { histSurvive: ['survived', 'failedYears', 'worst10', 'median'], histWorst: ['worst10', 'survived', 'failedYears', 'median'] };
// Whether stats `ref` and `x` tie on key `k` under the material rule (the tolerance is read off the next shape's figure, as
// historyDecidingKey reads the incumbent's) and whether `ref` is ahead of `x` by at least it.
function gap(k, ref, x) {
  if (k === 'survived') return { tie: ref[k] === x[k], ahead: ref[k] > x[k] };
  const d = k === 'failedYears' ? x[k] - ref[k] : ref[k] - x[k];
  const tol = k === 'failedYears' ? Math.max(1, 0.03 * x[k]) : Math.max(k === 'worst10' ? 1000 : 1, 0.03 * Math.abs(x[k]));
  return { tie: Math.abs(d) < tol, ahead: d >= tol };
}
function checkNext(label, r, summary, held) {
  const n = nextLine(summary);
  ok(`${label}: the next line is drawn`, n !== null, summary);
  if (n === null) return;
  const ref = r.nearRef.stats, x = r.next.stats;
  ok(`${label}: it names the next shape`, n.shape === shapeOf(r.next, held, false), { got: n.shape, want: shapeOf(r.next, held, false) });
  const k = n.text.startsWith('ran out') ? 'survived' : n.text.startsWith('fell short') ? 'failedYears' : n.key === 'worst 10%' ? 'worst10' : 'median';
  const order = KEYS[r.ranking], before = order.slice(0, order.indexOf(k));
  ok(`${label}: every key before ${k} ties under the material rule, and the reference is ahead on ${k}`, before.every((b) => gap(b, ref, x).tie) && gap(k, ref, x).ahead, { k, before, ref, x });
  if (k === 'survived') ok(`${label}: ran out in N more of the n histories, counted from the reference`, n.ranOut === ref.survived - x.survived && n.of === ref.n && n.ranOut >= 1, { n, ref: ref.survived, x: x.survived });
  else if (k === 'failedYears') ok(`${label}: fell short in N more years, counted from the reference`, n.short === x.failedYears - ref.failedYears && n.short >= 1, { n, ref, x });
  else ok(`${label}: a lower ${k} by a whole percent from the reference`, n.text.startsWith('had a lower') ? ref[k] <= 0 : n.pct === Math.max(1, Math.round((100 * (ref[k] - x[k])) / ref[k])), { n, ref, x });
  ok(`${label}: the clause "(each shape checked ...)" shows exactly when the reference is the automatic plan`, n.auto === (r.nearRef.kind === 'auto'), { auto: n.auto, kind: r.nearRef.kind });
  ok(`${label}: the sentence ends at its period or the clause, nothing after`, summary.includes(n.auto ? AUTO : n.text + '.'), summary);
}

const ready = (page) => page.waitForFunction(() => typeof window.__test_flushRender === 'function' && typeof window.__test_flushHistorySearch === 'function');
async function openHousehold(browser, patch) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(URL);
  await ready(page);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify({ state: patch, mode: 'real' })]);
  await page.reload();
  await ready(page);
  if (!(await page.evaluate(() => document.getElementById('planOptimizerCard').open))) await page.click('#planOptimizerCard > summary');
  return { context, page };
}
const card = (page) => page.evaluate(() => (window.__test_flushRender(), window.__test_planOptimizerCard()));
const getState = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__test_getState())));
const histSearch = (page, ranking, opts) => page.evaluate(([r, o]) => window.__test_optimizePlan(r, undefined, o), [ranking, opts]);
// The text of the whole card, for the wording scan.
const cardText = (page) => page.evaluate(() => document.getElementById('planOptimizerCard').textContent);

(async () => {
  const { drawHouseholds } = await import('./tests/unit/helpers/draw-households.mjs');
  const hs = drawHouseholds();
  const named = (i, name) => {
    if (hs[i].name !== name) throw new Error(`draw household ${i} is "${hs[i].name}", expected "${name}"`);
    return { ...hs[i].patch, ...DEFAULTS };
  };
  const browser = await chromium.launch();
  const summaries = [];
  const texts = [];

  // 1 and 3b. Household 6, histSurvive, the pair alone.
  const A = await openHousehold(browser, named(6, '3.5% owner retires now single'));
  {
    const page = A.page;
    const r = await histSearch(page, 'histSurvive', PAIR);
    const c = await card(page);
    summaries.push(c.summary);
    texts.push(await cardText(page));
    ok('1: the search finishes with a winner and several near shapes', r.status === 'ok' && r.near.length >= 2 && r.nearRef.kind === 'winner' && r.next !== null, { status: r.status, near: r.near.length, kind: r.nearRef && r.nearRef.kind });
    ok('1: the shapes sentence names the goal and every near shape, by size then glide', c.summary.includes(shapesSentence(r, false)), { summary: c.summary, want: shapesSentence(r, false) });
    ok('1: the near shapes are ordered by size then glide', r.near.every((x, i) => i === 0 || x.bondYears > r.near[i - 1].bondYears || (x.bondYears === r.near[i - 1].bondYears && x.bondGlideYears > r.near[i - 1].bondGlideYears)), r.near.map((x) => [x.bondYears, x.bondGlideYears]));
    ok('1: "Your current reserve is one of them." exactly when the result marks it', c.summary.includes(YOURS_MANY) === r.near.some((x) => x.isYours) && r.near.some((x) => x.isYours), { summary: c.summary, near: r.near.map((x) => x.isYours) });
    ok('1: not the single-shape wording', !c.summary.includes(YOURS_ONE) && !c.summary.includes('This reserve shape held up best'));
    checkNext('1', r, c.summary, false);
    ok('1: the winner stats are the reference (an automatic winner)', JSON.stringify(r.nearRef.stats) === JSON.stringify(r.stats.winner));
    ok('1: no "starting reserve" line when the reserve was not dropped', !c.summary.includes(GENERAL), c.summary);
    ok('1: no Apply note when the winner keeps the current shape', r.changed.every((f) => f !== 'bondYears' && f !== 'bondGlideYears') && !c.summary.includes(APPLY_START), { changed: r.changed, summary: c.summary });
    ok('1: the short "over G" form only after "moved to stocks"', shortFormsOk(c.summary), c.summary);
  }
  // 3b. The same household re-ranked: a trial plan wins, the reference is the automatic plan at its settings.
  {
    const page = A.page;
    const r = await histSearch(page, 'histSurvive', { ...PAIR, reRank: true });
    const c = await card(page);
    summaries.push(c.summary);
    texts.push(await cardText(page));
    ok('3b: a re-ranked plan wins and the reference is the automatic plan', r.winner === 'trial' && r.nearRef.kind === 'auto' && r.next !== null, { winner: r.winner, kind: r.nearRef && r.nearRef.kind });
    ok('3b: the shapes sentence still names every near shape', c.summary.includes(shapesSentence(r, false)), { summary: c.summary, want: shapesSentence(r, false) });
    checkNext('3b', r, c.summary, false);
    ok('3b: the reference is not the winner stats', JSON.stringify(r.nearRef.stats) !== JSON.stringify(r.stats.winner));
    ok('3b: a trial at the current shape gives no Apply note', r.changed.every((f) => f !== 'bondYears' && f !== 'bondGlideYears') && !c.summary.includes(APPLY_START), { changed: r.changed, summary: c.summary });
    ok('3b: the short form only after "moved to stocks"', shortFormsOk(c.summary), c.summary);
    // 7. 390 px with the longest drawn text (the clause)
    await page.setViewportSize({ width: 390, height: 844 });
    const o = await page.evaluate(() => {
      const el = document.getElementById('planOptimizerSummary');
      return { page: document.documentElement.scrollWidth > document.documentElement.clientWidth, summary: el.scrollWidth > el.clientWidth };
    });
    ok('7: no sideways scroll at 390 px with the shapes and the clause drawn', !o.page && !o.summary, o);
    await page.setViewportSize({ width: 1280, height: 900 });
    ok('1, 3b, 7: no page errors', page.errors.length === 0, page.errors);
  }
  await A.context.close();

  // 2. Household 14, histSurvive: a single shape, the user's own.
  {
    const { context, page } = await openHousehold(browser, named(14, '4.0% renter retires in 3 single'));
    const r = await histSearch(page, 'histSurvive', PAIR);
    const c = await card(page);
    summaries.push(c.summary);
    ok('2: a single near shape that is the user\'s', r.near.length === 1 && r.near[0].isYours && r.nearRef.kind === 'winner', { near: r.near });
    ok('2: the single-shape sentence with the goal', c.summary.includes(shapesSentence(r, false)) && c.summary.includes("held up best in market history on the goal 'survive the most market histories': 4 years moved to stocks over 5."), c.summary);
    ok('2: "It is your current reserve."', c.summary.includes(YOURS_ONE) && !c.summary.includes(YOURS_MANY), c.summary);
    ok('2: no Apply note for one shape', !c.summary.includes(APPLY_START));
    if (r.next !== null) checkNext('2', r, c.summary, false);
    else ok('2: no next line when every shape is near', nextLine(c.summary) === null);
    ok('2: no page errors', page.errors.length === 0, page.errors);
    await context.close();
  }

  // 3 and 5. Household 1, histWorst: no reserve wins from 4 years; Apply sets it, Undo restores it.
  {
    const { context, page } = await openHousehold(browser, named(1, '3.5% renter retires now couple'));
    const before = await getState(page);
    const r = await histSearch(page, 'histWorst', PAIR);
    const c = await card(page);
    summaries.push(c.summary);
    texts.push(await cardText(page));
    ok('3: no reserve wins from a reserve of 4 years', r.settings.bondYears === 0 && before.bondYears === 4 && r.from.bondYears === 4, { settings: r.settings, from: r.from });
    ok('3: the near shapes name "no reserve"', r.near.length >= 2 && r.near[0].bondYears === 0 && c.summary.includes(shapesSentence(r, false)) && c.summary.includes('goal \'best worst case\': no reserve;'), c.summary);
    ok('3: the general-shape line', c.summary.includes(GENERAL), c.summary);
    ok('3: your 4-year reserve is not near here, so no "one of them" claim', c.summary.includes(YOURS_MANY) === r.near.some((x) => x.isYours), { near: r.near.map((x) => [x.bondYears, x.bondGlideYears, x.isYours]) });
    if (r.next !== null) checkNext('3', r, c.summary, false);
    ok("3: Apply is offered and the note names the winner's own shape", c.applyShown && r.changed.includes('bondYears') && c.summary.includes(applyNote(r, false)) && c.summary.includes('Apply sets no reserve; '), c.summary);
    ok('3: the glide shape after "no reserve" says "moved to stocks"', c.summary.includes('no reserve; 2 years moved to stocks over 5') && shortFormsOk(c.summary), c.summary);
    // 5. Apply sets the winner's size and glide; Undo restores them.
    await page.click('#planOptimizerApplyBtn');
    let s = await getState(page);
    ok("5: Apply sets the winner's size and glide", s.bondYears === r.settings.bondYears && s.bondGlideYears === r.settings.bondGlideYears, { bondYears: s.bondYears, glide: s.bondGlideYears, want: r.settings });
    await page.click('#undoBtn');
    await page.evaluate(() => window.__test_flushRender());
    s = await getState(page);
    ok('5: Undo restores the size and glide', s.bondYears === before.bondYears && s.bondGlideYears === before.bondGlideYears, { bondYears: s.bondYears, glide: s.bondGlideYears });
    ok('3, 5: no page errors', page.errors.length === 0, page.errors);
    await context.close();
  }

  // 4. A held plan: the glide alone is searched, the size kept; shapes are "your N years ...".
  {
    const { context, page } = await openHousehold(browser, { ...named(24, '4.5% renter retires now single'), bondYears: 5, bondStart: 'held', bondGlideYears: 0 });
    const r = await histSearch(page, 'histSurvive', { fields: ['bondGlideYears'], reRank: false, budget: 100, bonds: true });
    const c = await card(page);
    summaries.push(c.summary);
    ok('4: a held plan searches the glide alone', JSON.stringify(r.searched) === '["bondGlideYears"]' && r.shapes.every((x) => x.bondYears === 5), { searched: r.searched, shapes: r.shapes.map((x) => [x.bondYears, x.bondGlideYears]) });
    ok('4: the shapes sentence writes the held size ("your 5 years kept for life")', c.summary.includes(shapesSentence(r, true)) && c.summary.includes('your 5 years kept for life'), { summary: c.summary, want: shapesSentence(r, true) });
    ok('4: the held size is the user\'s own', r.near.some((x) => x.isYours) === c.summary.includes(r.near.length > 1 ? YOURS_MANY : YOURS_ONE), c.summary);
    if (r.next !== null) checkNext('4', r, c.summary, true);
    // The held plan's Apply note says what Apply does to the reserve (no household here has a held glide change with several near shapes
    // to draw it, so this holds only if one shows up): never the old "Apply sets your N years moved to stocks over G".
    ok('4: a held plan never gets the old "Apply sets your ..." note', !c.summary.includes('Apply sets your'), c.summary);
    if (c.summary.includes(' held up about as well on this goal, so you can set one')) {
      const g = r.settings.bondGlideYears;
      ok("4: a drawn held Apply note reads from the winner's glide", c.summary.includes(`${g > 0 ? `Apply moves your reserve to stocks over ${yrs(g)}` : 'Apply keeps your reserve for life'}; the other shapes held up about as well on this goal, so you can set one yourself under Retirement bonds.`), c.summary);
    }
    ok('4: no page errors', page.errors.length === 0, page.errors);
    await context.close();
  }

  // 8. The owned-bonds floor (N6): household 28 (Build, retiring in 5, single) at its own 2 years with bonds owned now (the traditional
  // slider at 40, about 3 reserve years: a standard run holds them at 5 listed years, not 3), the pair searched. The sizes below the
  // floor are never tried but candidate 0's own shape.
  {
    const { context, page } = await openHousehold(browser, { ...named(28, '4.5% renter retires in 5 single'), bondYears: 2, bondNowTradPct: 40 });
    const r = await histSearch(page, 'histSurvive', { fields: ['bondYears', 'bondGlideYears'], reRank: false, budget: 20, bonds: true });
    const c = await card(page);
    summaries.push(c.summary);
    ok('8: the search finishes with a floor above 0', r.status === 'ok' && r.floor > 0, { status: r.status, floor: r.floor });
    ok("8: the floor is a listed size above the user's own 2 years", r.floor > 2, r.floor);
    const own = (x) => x.bondYears === 2 && x.bondGlideYears === 5;
    ok("8: candidate 0 is the user's own 2 years over 5", r.from.bondYears === 2 && r.from.bondGlideYears === 5, r.from);
    ok('8: the winner is at the floor or above, unless it is the user own shape (candidate 0)', r.settings.bondYears >= r.floor || own(r.settings), { floor: r.floor, settings: r.settings });
    ok('8: every shape but the user own is at the floor or above', r.shapes.length > 1 && r.shapes.every((x) => x.isYours === own(x) && (x.isYours || x.bondYears >= r.floor)), r.shapes.map((x) => [x.bondYears, x.bondGlideYears, x.isYours]));
    ok('8: the near shapes and the next one respect the floor too', r.near.every((x) => x.isYours || x.bondYears >= r.floor) && (r.next === null || own(r.next) || r.next.bondYears >= r.floor), { near: r.near.map((x) => x.bondYears), next: r.next && [r.next.bondYears, r.next.bondGlideYears] });
    ok('8: the card draws the shapes without errors', !c.resultHidden && /held up (about as well|best) in market history on the goal/.test(c.summary) && page.errors.length === 0, { summary: c.summary, errors: page.errors });
    await context.close();
  }

  // 6b and 7. One click of Search with no search options: the default (bonds on, budget 100) run to its end.
  {
    const { context, page } = await openHousehold(browser, named(6, '3.5% owner retires now single'));
    await page.check('#planGoalHistWorst');
    await page.click('#planOptimizerSearchBtn');
    await page.evaluate(() => window.__test_flushHistorySearch());
    const c = await card(page);
    summaries.push(c.summary);
    texts.push(await cardText(page));
    ok('6b: the default search finishes and draws its result', !c.resultHidden && !c.pending && c.progress === '' && c.historyRows.length === 6 && c.goal === 'histWorst', c);
    ok('6b: the result names the reserve shapes on the goal', /held up (about as well|best) in market history on the goal 'best worst case': /.test(c.summary), c.summary);
    ok('6b: a default search lists several shapes here', c.summary.includes('These reserve shapes held up about as well'), c.summary);
    await page.setViewportSize({ width: 390, height: 844 });
    const o = await page.evaluate(() => {
      const el = document.getElementById('planOptimizerSummary');
      return { page: document.documentElement.scrollWidth > document.documentElement.clientWidth, summary: el.scrollWidth > el.clientWidth };
    });
    ok('7: no sideways scroll at 390 px after the default search', !o.page && !o.summary, o);
    await page.setViewportSize({ width: 1280, height: 900 });
    ok('6b, 7: no page errors', page.errors.length === 0, page.errors);
    await context.close();
  }

  // 6. The wording rules over everything drawn.
  {
    const bad = /optimal|best for you|recommended/i;
    ok('6: no "optimal", "best for you" or "recommended" in any summary', summaries.every((s) => !bad.test(s)) && summaries.length >= 6, summaries.filter((s) => bad.test(s)));
    ok('6: nor in the card\'s text', texts.every((t) => !bad.test(t)) && texts.length >= 4, texts.filter((t) => bad.test(t)).map((t) => bad.exec(t)[0]));
  }

  await browser.close();
  const secs = ((Date.now() - T0) / 1000).toFixed(1);
  console.log(`${pass} passed, ${fail} failed (${secs} s)`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
