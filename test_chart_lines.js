// The asset charts' retirement markers (labels clear of their own lines and of each other, "Both retire"), the "Savings run out"
// mark (Canada: "Available savings run out" with money locked in) and the projection's
// lines (key order and words, dashes, the readout's names, the line-end labels), both planners, 390 and 1280 px. Run: node test_chart_lines.js
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');

let failed = 0;
function ok(name, cond, detail) {
  if (cond) return;
  failed++;
  console.error('FAIL ' + name + (detail === undefined ? '' : ' ' + JSON.stringify(detail)));
}
const marks = (page) => page.evaluate(() => window.__test_chartMarks());
const legend = (page) =>
  page.evaluate(() => [...document.querySelectorAll('#chartLegend > span')].map((s) => ({ text: s.textContent.trim(), sw: s.querySelector('.swatch').className, dashed: getComputedStyle(s.querySelector('.swatch')).backgroundImage !== 'none' })));
// Sets fields as a person would (input and change on the real controls), then draws at once.
const set = (page, values) =>
  page.evaluate((vals) => {
    for (const [id, v] of Object.entries(vals)) {
      const el = document.getElementById(id);
      if (el.type === 'checkbox') el.checked = v;
      else el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    window.__test_flushRender();
  }, values);

// Every label is inside the plot, at least 3 px off every marker line it can avoid (its own always), and off every other label.
function clear(tag, m, { crossOther = false } = {}) {
  for (const a of m.markers) {
    ok(`${tag}: "${a.label}" is inside the plot`, a.left >= m.left && a.left + a.width <= m.right, m);
    for (const b of m.markers) {
      if (a !== b && crossOther) continue;
      ok(`${tag}: "${a.label}" is off the "${b.label}" line`, a.left >= b.x + 3 || a.left + a.width <= b.x - 3, m);
    }
  }
  m.markers.forEach((a, i) =>
    m.markers.slice(i + 1).forEach((b) =>
      ok(`${tag}: "${a.label}" and "${b.label}" do not overlap`, a.left + a.width <= b.left || b.left + b.width <= a.left || Math.abs(a.top - b.top) >= 14, m)));
}

const labels = (m) => m.markers.map((x) => x.label).join();
const RUN_OUT = 'Savings run out';
const AVAILABLE = 'Available savings run out'; // Canada, with money still locked in then
// What the "last through" tile says, and the chart's mark: its label and its age (null without one), from Partner A at 45.
const tileAndMark = async (page) => {
  const m = (await marks(page)).projection, mark = m.markers.find((x) => x.label === RUN_OUT || x.label === AVAILABLE);
  const t = await page.evaluate(() => ({ head: document.getElementById('lastsLabel').textContent, text: document.getElementById('lastsTo').textContent,
    verdict: document.getElementById('planVerdictText').textContent, last: window.fireProjectionRows.at(-1).age }));
  const age = Number(t.text.match(/age (\d+)$/)?.[1]);
  return { m, ...t, age, label: mark?.label ?? null, at: mark ? Math.round((45 + ((mark.x - m.left) / (m.right - m.left)) * (t.last - 45)) * 100) / 100 : null };
};

// The CAGR view draws the current return rounded to a tenth of a percent, whose savings can end a year away from the plan's: the mark
// stays at the plan's own age, the tile's.
async function cagrMark(page, tag, file) {
  await set(page, { returnRate: 6.95, spending: file === 'Planner_US.html' ? 92000 : 86850 });
  await page.evaluate(() => document.getElementById('chartViewCagrBtn').click());
  await page.waitForFunction(() => window.__test_chartMarks().projection.view === 'cagr');
  const r = await tileAndMark(page), line = r.m.lines.find((l) => l.highlight);
  ok(`${tag}: CAGR: the rounded line's savings end in another year (the premise)`, line.homeDrawAge !== null && line.homeDrawAge !== r.age, { age: r.age, line });
  ok(`${tag}: CAGR: the mark is at the tile's age`, r.at === r.age, { age: r.age, at: r.at });
  await page.evaluate(() => document.getElementById('chartView3Btn').click());
  await page.waitForFunction(() => window.__test_chartMarks().projection.view === '3yr');
  await set(page, { returnRate: 7 });
}

// Canada: with money still locked in when the savings end, the mark says "Available savings run out", as the verdict and the tile do.
// The longer label keeps its place at both ends of the axis and among the retirement dates.
async function lockedMark(page, tag) {
  const { lifeExpectancyA, lifeExpectancyB } = await page.evaluate(() => window.__test_getState());
  for (const [name, values] of [
    ['among the retirement dates', { retireAgeA: 58, retireAgeB: 60, spending: 130000 }],
    ['before the retirement dates', { spending: 150000 }],
    ['at the start', { retireAgeA: 46, retireAgeB: 47, spending: 200000 }],
    ['near the end', { retireAgeA: 58, retireAgeB: 60, spending: 130000, lifeExpectancyA: 65, lifeExpectancyB: 65 }],
  ]) {
    await set(page, { ...values, lockedA: 0 });
    const free = await tileAndMark(page);
    ok(`${tag} ${name}: nothing locked: "${RUN_OUT}"`, free.label === RUN_OUT && free.at === free.age && free.head === 'Investments run out at' && free.verdict.includes('your savings run out at'), free);
    await set(page, { lockedA: 100000 });
    const locked = await tileAndMark(page);
    ok(`${tag} ${name}: money locked in: "${AVAILABLE}"`, locked.label === AVAILABLE && locked.at === locked.age && locked.head === 'Available money runs out at' && locked.verdict.includes('your available savings run out at'), locked);
    clear(`${tag} locked in, ${name}`, locked.m, { crossOther: true });
  }
  await set(page, { lockedA: 0, lifeExpectancyA, lifeExpectancyB });
}

// "Savings run out": drawn at the age the tile names, only when the home pays afterwards, on the Projection views only.
async function runOut(page, tag) {
  await set(page, { ageA: 45, ageB: 45, retireAgeA: 58, retireAgeB: 60 });
  ok(`${tag}: no run-out mark when the savings never run out`, !labels((await marks(page)).projection).includes(RUN_OUT));
  // Among the retirement ages (both planners' savings end between 54 and 63), at the axis's start, and near its end.
  for (const [name, values, crossOther] of [
    ['among the retirement dates', { spending: 130000 }, true],
    ['before the retirement dates', { spending: 150000 }, true],
    ['at the start', { retireAgeA: 46, retireAgeB: 47, spending: 200000 }, true],
    ['late', { retireAgeA: 58, retireAgeB: 60, spending: 90000 }, false],
  ]) {
    await set(page, values);
    const m = (await marks(page)).projection;
    const t = await page.evaluate(() => ({
      tile: document.getElementById('lastsTo').textContent,
      note: document.getElementById('lastsSub').textContent,
      last: window.fireProjectionRows.at(-1).age,
    }));
    ok(`${tag} ${name}: the home pays afterwards`, t.note.startsWith('Then your home'), t);
    ok(`${tag} ${name}: three markers`, labels(m) === `A retires,B retires,${RUN_OUT}`, m.markers);
    const mark = m.markers.find((x) => x.label === RUN_OUT);
    const age = Number(t.tile.match(/age (\d+)/)[1]);
    const x = m.left + ((age - 45) / (t.last - 45)) * (m.right - m.left);
    ok(`${tag} ${name}: the mark is at the tile's age`, !!mark && Math.abs(mark.x - x) < 0.01, { age, x, mark });
    clear(`${tag} run out ${name}`, m, { crossOther });
  }
  for (const [button, view] of [['chartView1Btn', '1yr'], ['chartViewCagrBtn', 'cagr'], ['chartView3Btn', '3yr']]) {
    await page.evaluate((id) => document.getElementById(id).click(), button);
    await page.waitForFunction((v) => window.__test_chartMarks().projection.view === v, view);
    ok(`${tag} ${view}: the run-out mark`, labels((await marks(page)).projection).includes(RUN_OUT));
  }
  await page.evaluate(() => document.getElementById('chartGroupHistBtn').click());
  await page.waitForFunction(() => window.__test_chartMarks().projection.view === 'hist');
  ok(`${tag}: historical: no run-out mark`, labels((await marks(page)).projection) === 'A retires,B retires');
  await page.evaluate(() => document.getElementById('chartGroupMcBtn').click());
  await page.waitForFunction(() => window.__test_chartMarks().mc);
  ok(`${tag}: Monte Carlo: no run-out mark`, labels((await marks(page)).mc) === 'A retires,B retires');
  await page.evaluate(() => document.getElementById('chartGroupProjectionBtn').click());
  await page.waitForFunction(() => window.__test_chartMarks().projection.view === '3yr');
}

// The savings end at the retirement age: both dashed lines are at one x, and the amber one's dashes fall in the other's gaps.
async function sameAge(page, tag, file) {
  await set(page, { returnRate: 7, retireAgeA: 58, retireAgeB: 60, spending: file === 'Planner_US.html' ? 135000 : 140000 });
  const seen = await page.evaluate(() => {
    const strokes = [], proto = CanvasRenderingContext2D.prototype, stroke = proto.stroke;
    proto.stroke = function () { if (String(this.getLineDash()) === '4,4') strokes.push({ color: this.strokeStyle, offset: this.lineDashOffset }); return stroke.call(this); };
    document.getElementById('spending').dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('spending').dispatchEvent(new Event('change', { bubbles: true }));
    window.__test_flushRender();
    proto.stroke = stroke;
    return { strokes: strokes.slice(-3), after: document.getElementById('chart').getContext('2d').lineDashOffset };
  });
  const r = await tileAndMark(page);
  ok(`${tag}: B retires when the savings end (the premise)`, r.at === 60 && labels(r.m) === `A retires,B retires,${RUN_OUT}` && Math.abs(r.m.markers[1].x - r.m.markers[2].x) < 0.01, r);
  ok(`${tag}: the two lines at one age both show`, seen.strokes.map((s) => s.offset).join() === '0,0,4' && seen.strokes[1].color !== seen.strokes[2].color && seen.after === 0, seen);
  clear(`${tag} same age`, r.m, { crossOther: true });
}

// "Fix one partner" is offered to a couple with the same retirement age; the picked partner's date moves the full years, the other's stays.
async function fixOne(page, tag) {
  await set(page, { singlePerson: false, ageA: 45, ageB: 45, retireAgeA: 55, retireAgeB: 55 });
  await page.evaluate(() => document.getElementById('chartView3Btn').click());
  if (!(await page.locator('#chartShiftGapBtn').isVisible())) await page.click('#chartOptionsBtn');
  await page.click('#chartShiftGapBtn', { timeout: 5000 });
  for (const [p, other] of [['A', 'B'], ['B', 'A']]) {
    await page.click(`#chartGapPartner${p}Btn`, { timeout: 5000 });
    const got = await page.evaluate(() => ({ title: document.getElementById('chartTitle').textContent, note: document.getElementById('chartViewNote').textContent,
      ages: [window.__test_getState().retireAgeA, window.__test_getState().retireAgeB].join() }));
    const key = (await legend(page)).map((k) => k.text).join('|');
    ok(`${tag}: only Partner ${p} moves`, got.title === `If only Partner ${p} retired 3 years sooner or later` && got.ages === '55,55' &&
      got.note === `Only Partner ${p}'s date moves; Partner ${other}'s stays fixed at retirement age 55.` &&
      key === `Your plan (55 / 55)|Partner ${p} at 58 (3 years later)|Partner ${p} at 52 (3 years earlier)`, { got, key });
  }
  ok(`${tag}: no sideways scroll with the Shift row open`, await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  await page.evaluate(() => document.getElementById('chartShiftTogetherBtn').click());
}

async function run(browser, file, width) {
  const phone = width <= 820, tag = `${file} ${width}`;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_chartMarks === 'function');
  if (phone) await page.evaluate(() => window.__test_phoneScreen('dashboard'));

  // The owner's case: 58 and 60 with partners of one age, two years apart on the axis.
  await set(page, { ageA: 45, ageB: 45, retireAgeA: 58, retireAgeB: 60 });
  let m = (await marks(page)).projection;
  ok(`${tag}: two markers`, m.markers.map((x) => x.label).join() === 'A retires,B retires', m);
  clear(`${tag} projection`, m);
  let key = await legend(page);
  ok(`${tag}: the key's words and order`, key.map((k) => k.text).join('|') === 'Your plan (58 / 60)|3 years later|3 years earlier', key);
  ok(`${tag}: the key's swatches`, !key[0].dashed && key[1].dashed && key[2].dashed && new Set(key.map((k) => k.sw)).size === 3, key);
  ok(`${tag}: the plan is solid and heavy, the others dashed differently`,
    m.lines[0].label === 'Your plan' && m.lines[0].highlight && !m.lines[0].dash && m.lines[1].dash && m.lines[2].dash && String(m.lines[1].dash) !== String(m.lines[2].dash), m.lines);
  if (phone) {
    ok(`${tag}: no line-end labels on the phone`, m.ends.length === 0, m.ends);
    ok(`${tag}: no horizontal overflow`, !(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)));
  } else {
    ok(`${tag}: the line ends are named`, m.ends.map((e) => e.label).join('|') === 'Your plan|3 years later|3 years earlier', m.ends);
    const ys = m.ends.map((e) => e.y).sort((a, b) => a - b);
    ok(`${tag}: the line-end labels are apart`, ys[1] - ys[0] >= 15.9 && ys[2] - ys[1] >= 15.9, ys);
    await page.locator('#chart').scrollIntoViewIfNeeded();
    await page.locator('#chart').hover();
    const tip = await page.evaluate(() => document.getElementById('chartTooltip').innerText);
    ok(`${tag}: the readout lists the lines in the key's order`, /Your plan:[^]*3 years later:[^]*3 years earlier:/.test(tip), tip);
  }

  // Historical and Monte Carlo draw the same markers.
  await page.evaluate(() => document.getElementById('chartGroupHistBtn').click());
  await page.waitForFunction(() => window.__test_chartMarks().projection.view === 'hist');
  m = (await marks(page)).projection;
  ok(`${tag}: historical: two markers, no line-end labels`, m.markers.length === 2 && m.ends.length === 0, m);
  clear(`${tag} historical`, m);
  await page.evaluate(() => document.getElementById('chartGroupMcBtn').click());
  await page.waitForFunction(() => window.__test_chartMarks().mc);
  m = (await marks(page)).mc;
  ok(`${tag}: Monte Carlo: two markers`, m.markers.length === 2, m);
  clear(`${tag} Monte Carlo`, m);
  await page.evaluate(() => document.getElementById('chartGroupProjectionBtn').click());
  await page.waitForFunction(() => window.__test_chartMarks().projection.view === '3yr');

  // The same date: one marker. Near the axis's start: two rows. The caps: the key says the real move.
  await set(page, { retireAgeB: 58 });
  m = (await marks(page)).projection;
  ok(`${tag}: one "Both retire" marker`, m.markers.length === 1 && m.markers[0].label === 'Both retire', m.markers);
  clear(`${tag} both`, m);
  await set(page, { retireAgeA: 46, retireAgeB: 47 });
  m = (await marks(page)).projection;
  clear(`${tag} near the start`, m, { crossOther: true });
  key = await legend(page);
  ok(`${tag}: a move cut short by today's age`, key[2].text === 'Up to 3 years earlier', key);
  await set(page, { singlePerson: true, retireAgeA: 69 });
  m = (await marks(page)).projection;
  key = await legend(page);
  ok(`${tag}: one person, whose home pays at the end`, labels(m) === `Retire,${RUN_OUT}` && key.map((k) => k.text).join('|') === 'Your plan (69)|1 year later|3 years earlier', { key, m: m.markers });
  clear(`${tag} one person`, m);
  await set(page, { singlePerson: false });
  await runOut(page, tag);
  await cagrMark(page, tag, file);
  if (file === 'Planner_Canada.html') await lockedMark(page, tag);
  await sameAge(page, tag, file);
  await fixOne(page, tag);
  ok(`${tag}: no page errors`, errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await Promise.all(['Planner_US.html', 'Planner_Canada.html'].flatMap((file) => [390, 1280].map((width) => run(browser, file, width))));
  } finally {
    await browser.close();
  }
  if (failed) {
    console.log(`\n${failed} check(s) failed`);
    process.exit(1);
  }
  console.log('All chart line and marker checks passed.');
})();
