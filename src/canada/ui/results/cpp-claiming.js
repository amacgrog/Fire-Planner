// The When to start CPP and OAS card: the sliced start-age search, its grids and Apply

import { planReady } from '../../../shared/ui/plans/plan-ready.js';
import { compact, escapeHtml, money } from '../../../shared/core/format/numbers.js';
import { withoutListNames } from '../../../shared/core/inputs/lists.js';
import { state } from '../../../shared/core/store.js';
import { answerInput } from '../../../shared/ui/inputs/answer-input.js';
import { askPensionFirst } from './left-out-note.js';
import { revealField } from '../../../shared/ui/inputs/reveal-field.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { scenarioSnapshot } from '../../../shared/ui/plans/market-scenario-snapshot.js';
import { movePreview } from '../../../shared/ui/plans/move-preview-snapshot.js';
import { guidanceHeld } from '../../../shared/ui/results/guidance.js';
import { changeText } from '../../core/optimizer/change-text.js';
import { claimAxes, claimSearchSteps, claimStatus } from '../../core/optimizer/claim-search.js';
import { variantContext } from '../../core/projection/store-context.js';
import { syncControls } from '../inputs/sync-controls.js';
import { render } from './render.js';

  const SLICE_MS = 30;
  const NAME = { cpp: 'CPP', oas: 'OAS' };
  // The running search ({ gen, raw, it, parked }) or null; `gen` tells a live timer from a stale one. The last finished one
  // ({ raw, r }), drawn dimmed while another runs. Assigned only in this module.
  let job = null;
  let jobGen = 0;
  let last = null;
  // Whether the couple's fold of each partner's grid is open: the grids are drawn anew with each result.
  let foldOpen = false;
  // The result whose grids are on the page.
  let drawn = null;
  const el = (id) => document.getElementById(id);
  // The state without the list rows' names: typing a name changes no result, and draws no render.
  // Without the setup record: which questions were answered changes no figure.
  const stateKey = () => {
    const { setupRecord, ...rest } = withoutListNames(state);
    return JSON.stringify(rest);
  };
  const cardShown = () => el('cppClaimingCard').open && !el('cppClaimingCard').hidden;
  const who = (p, axes) => (axes.length === 1 ? 'your' : `Partner ${p}'s`);

  // "CPP at 70 and OAS at 65"; for a couple "Partner A CPP at 70 ..." . Only the ages that were compared.
  function agesText(axes, ages) {
    const parts = axes
      .map((x) => {
        const list = ['cpp', 'oas'].filter((k) => x[k].fixed === null).map((k) => `${NAME[k]} at ${ages[x[k].key]}`);
        return list.length ? `${axes.length > 1 ? `Partner ${x.p}: ` : ''}${list.join(', ')}` : '';
      })
      .filter((t) => t !== '');
    return parts.join('; ');
  }
  function headline(r) {
    if (r.best.isCurrent) return `Your start ages already do best: ${agesText(r.axes, r.current)}.`;
    return `Best found: ${agesText(r.axes, r.best.ages)}. That ${changeText(r.best.m, r.now, r.gain)}, compared with ${agesText(r.axes, r.current)} now.`;
  }
  // The best ages are not always the cell that leaves the most: one that draws on the home sooner, or with guardrails spends less than today,
  // is not chosen (planBeats).
  function passedOverTexts(r) {
    const late = (age) => age ?? Infinity,
      more = [...r.grids, ...(r.pair === null ? [] : [r.pair])].flatMap((g) => g.cells).map((c) => c.m).filter((m) => m.depletedAge === r.best.m.depletedAge && m.today > r.best.m.today + 1),
      sooner = (m) => late(m.homeDrawAge) < late(r.best.m.homeDrawAge),
      out = [];
    if (more.some(sooner)) out.push('Some ages leave more but would draw on your home sooner, so they are not chosen.');
    if (more.some((m) => !sooner(m) && m.spend < r.now.spend - 1)) out.push('Some ages leave more but would have your guardrails cut spending below today\'s plan, so they are not chosen.');
    return out;
  }
  function fixedTexts(axes) {
    const out = [];
    for (const x of axes)
      for (const k of ['cpp', 'oas']) {
        if (x[k].fixed === 'atClaim') out.push(`Not compared: ${who(x.p, axes)} ${NAME[k]}, because its amount is entered as paid at the start age. Enter the amount at 65 to compare it.`);
        if (x[k].fixed === 'collecting') out.push(`Not compared: ${who(x.p, axes)} ${NAME[k]}, which has already started.`);
      }
    return out;
  }
  const change = (n) => (Math.abs(n) < 500 ? '$0' : `${n > 0 ? '+' : '−'}${compact(Math.abs(n))}`);
  // A grid of results: `cells` are { row, col, m, title, current, best }; `rowHead` / `colHead` write an age's heading.
  function tableHtml(r, { corner, line, cells, rowHead = (a) => a, colHead = (a) => a }) {
    const cols = [...new Set(cells.map((c) => c.col))].sort((a, b) => a - b),
      rows = [...new Set(cells.map((c) => c.row))].sort((a, b) => a - b),
      lasting = cells.filter((c) => c.m.depletedAge === null).map((c) => c.m.today),
      lo = Math.min(...lasting),
      span = Math.max(...lasting) - lo;
    const cellHtml = ({ m, title, current, best }) => {
      const text = m.depletedAge === null ? change(m.today - r.now.today) : `out at ${m.depletedAge}`,
        shade = m.depletedAge !== null || lasting.length < 2 || span <= 0 ? 0 : (0.4 * (m.today - lo)) / span,
        says = `${title}: ${m.depletedAge === null ? `${money(m.today)} after tax at the end` : `the money runs out at ${m.depletedAge}`}`;
      return `<td class="claim-cell${current ? ' current' : ''}${best ? ' best' : ''}" style="cursor:default;background:rgba(46,125,90,${shade.toFixed(2)})" title="${escapeHtml(says)}">${text}</td>`;
    };
    const head = `<thead><tr><th scope="col" class="claim-corner">${corner.join('<br>')}</th>${cols.map((a) => `<th scope="col">${colHead(a)}</th>`).join('')}</tr></thead>`,
      body = rows.map((o) => `<tr><th scope="row">${rowHead(o)}</th>${cols.map((a) => cellHtml(cells.find((c) => c.col === a && c.row === o))).join('')}</tr>`).join('');
    return `${line === '' ? '' : `<p class="claiming-line">${line}</p>`}<div class="table-wrap claim-grid-wrap"><table class="claim-grid">${head}<tbody>${body}</tbody></table></div>`;
  }
  // One partner's grid: OAS ages down, CPP ages across (one row or column when the other's age is fixed).
  function gridHtml(r, g) {
    const x = r.axes.find((y) => y.p === g.p),
      is = (c, ages) => (x.cpp.fixed !== null || ages[x.cpp.key] === c.cpp) && (x.oas.fixed !== null || ages[x.oas.key] === c.oas);
    return tableHtml(r, {
      corner: [x.oas.fixed === null ? 'OAS&nbsp;↓' : '', x.cpp.fixed === null ? 'CPP&nbsp;→' : ''].filter((t) => t !== ''),
      line: r.axes.length > 1 ? `<b>Partner ${g.p}</b>, with the other partner at the best ages found` : '',
      rowHead: (a) => (x.oas.fixed === null ? a : 'Result'),
      colHead: (a) => (x.cpp.fixed === null ? a : 'Result'),
      cells: g.cells.map((c) => ({ row: c.oas, col: c.cpp, m: c.m, current: is(c, r.current), best: is(c, r.best.ages), title: ['cpp', 'oas'].filter((k) => x[k].fixed === null).map((k) => `${NAME[k]} at ${c[k]}`).join(', ') })),
    });
  }
  // A couple's two CPP ages: Partner A's down, Partner B's across, at the best OAS ages found.
  function pairHtml(r) {
    const { oasA, oasB, cells } = r.pair,
      is = (c, ages) => ages.cppStartAgeA === c.a && ages.cppStartAgeB === c.b,
      oas = [oasA === null ? '' : `${oasA} for Partner A`, oasB === null ? '' : `${oasB} for Partner B`].filter((t) => t !== '').join(' and ');
    return tableHtml(r, {
      corner: ['A&nbsp;↓', 'B&nbsp;→'],
      line: `<b>Both CPP start ages</b>${oas === '' ? '' : `, with OAS at ${oas}, the best found`}`,
      cells: cells.map((c) => ({ row: c.a, col: c.b, m: c.m, current: is(c, r.current), best: is(c, r.best.ages), title: `Partner A's CPP at ${c.a}, Partner B's at ${c.b}` })),
    });
  }
  // With both CPP ages in a grid of their own, each partner's grid is folded; with no OAS age to compare it would only repeat a line of that one.
  function gridsHtml(r) {
    const own = r.grids.filter((g) => g.cells.length > 1).map((g) => gridHtml(r, g)).join('');
    if (r.pair === null) return own;
    return pairHtml(r) + (r.axes.every((x) => x.oas.fixed !== null) ? '' : `<details class="claim-fold"${foldOpen ? ' open' : ''}><summary>Each partner's CPP and OAS</summary>${own}</details>`);
  }
  // Whether a table drawn leaves out an age that could be another: not where the two CPP ages are all there is to compare.
  function leavesAgesOut(r) {
    const moves = (a) => a.fixed === null && a.ages.length > 1;
    return r.axes.filter((x) => moves(x.cpp) || moves(x.oas)).length > 1 && !(r.pair !== null && r.pair.oasA === null && r.pair.oasB === null);
  }
  // Once for each result, so a repaint moves nothing: a table scrolled sideways, the fold, the focus.
  function drawGrids(r) {
    const box = el('cppClaimingGrids'),
      onFold = document.activeElement?.matches('.claim-fold > summary');
    // Read here, not on `toggle`: that event comes a task later, and a redraw in between would lose the press.
    foldOpen = box.querySelector('.claim-fold')?.open ?? foldOpen;
    box.innerHTML = gridsHtml(r);
    drawn = r;
    if (onFold) box.querySelector('.claim-fold > summary')?.focus({ preventScroll: true });
    // On a phone the star can lie beyond the table's edge.
    for (const star of box.querySelectorAll('.best')) {
      const wrap = star.closest('.claim-grid-wrap');
      wrap.scrollLeft = star.offsetLeft - (wrap.clientWidth - star.offsetWidth) / 2;
    }
  }
  const paragraphs = (texts) => texts.map((t) => `<p class="claiming-line claiming-muted">${escapeHtml(t)}</p>`).join('');

  function paint() {
    const axes = claimAxes(state),
      status = claimStatus(axes),
      box = el('cppClaimingStatus');
    box.hidden = status === 'ok';
    if (status !== 'ok') {
      el('cppClaimingStatusLine').textContent = status === 'atClaim' ? 'Your CPP and OAS amounts are entered as paid at your start ages, so changing an age changes nothing. Enter the amounts at 65 to compare ages.' : 'There is only one start age left to choose.';
      el('cppClaimingFieldBtn').hidden = status !== 'atClaim';
      el('cppClaimingBody').hidden = true;
      el('cppClaimingMeasuring').hidden = true;
      return;
    }
    const fresh = last !== null && last.raw === stateKey();
    el('cppClaimingMeasuring').hidden = fresh;
    el('cppClaimingBody').hidden = last === null;
    if (last === null) return;
    const { r } = last;
    el('cppClaimingBody').style.opacity = fresh ? '' : '.5';
    el('cppClaimingHeadline').textContent = headline(r);
    el('cppClaimingFixed').innerHTML = paragraphs([...passedOverTexts(r), ...fixedTexts(r.axes)]);
    if (drawn !== r) drawGrids(r);
    // In a couple's grids the ages a table does not show are the best found, so the outlined cell is not today's plan.
    el('cppClaimingLegend').textContent = `The change in what is left after tax, in today's dollars, from your plan now. ★ best found; outlined: your start ages now${leavesAgesOut(r) ? ', with the ages that table leaves out at the best found' : ''}.`;
    el('cppClaimingLongevity').innerHTML =
      r.longevity === null ? '' : paragraphs([`If the plan ends sooner or later, the best ages move. ${r.longevity.map((e) => `Ending at ${e.endAge}: ${agesText(r.axes, e.ages)}`).join('. ')}.`]);
    const locked = scenarioSnapshot || movePreview,
      btn = el('cppClaimingApplyBtn');
    btn.hidden = !fresh || r.best.isCurrent;
    btn.disabled = !!locked;
    btn.textContent = 'Use these ages →';
    el('cppClaimingApplyNote').textContent = !btn.hidden && locked ? 'Keep or revert the change or market scenario you are trying to use these ages.' : '';
  }

  // Every render: hides the card while no CPP or OAS is left to start; an open card is painted and, on a full render, searched.
  export function renderCppClaiming(light) {
    el('cppClaimingCard').hidden = claimStatus(claimAxes(state)) === 'none';
    if (!cardShown()) return;
    if (!light) scheduleCppClaiming();
    paint();
  }
  export function scheduleCppClaiming() {
    const raw = stateKey();
    if (!planReady() || !cardShown() || claimStatus(claimAxes(state)) !== 'ok' || (last !== null && last.raw === raw)) return;
    if (job !== null && job.raw === raw) {
      if (job.parked) {
        job.parked = false;
        arm(job.gen);
      }
      return;
    }
    jobGen++;
    job = { gen: jobGen, raw, it: claimSearchSteps(JSON.parse(JSON.stringify(state)), (v) => variantContext(v, v)), parked: false };
    arm(jobGen);
  }
  // Under the test hold no timer starts: __test_flushCppClaiming runs the search to its end.
  function arm(g) {
    if (!guidanceHeld()) setTimeout(() => step(g), 0);
  }
  function step(g, sync = false) {
    if (!job || job.gen !== g) return;
    if (!planReady() || stateKey() !== job.raw) {
      job = null;
      return;
    }
    if (!sync && !cardShown()) {
      job.parked = true;
      return;
    }
    const t0 = performance.now();
    let x;
    do x = job.it.next();
    while (!x.done && (sync || performance.now() - t0 < SLICE_MS));
    if (!x.done) return arm(g);
    last = { raw: job.raw, r: x.value };
    job = null;
    paint();
  }
  export function flushCppClaiming() {
    while (job) step(job.gen, true);
    return last && last.r;
  }

  export function applyCppClaiming() {
    if (last === null || last.raw !== stateKey() || last.r.best.isCurrent || scenarioSnapshot || movePreview) return false;
    const { ages } = last.r.best;
    if (askPensionFirst(el('cppClaimingApplyNote'), applyCppClaiming)) return false;
    answerInput('Applied CPP and OAS start ages', Object.keys(ages), (s) => {
      Object.assign(s, ages);
    }, { toast: true });
    syncControls();
    render();
    saveInputs();
    return true;
  }
  export function wireCppClaiming() {
    document.addEventListener('plan-unfinished', () => {
      job = null;
      jobGen++;
      last = null;
      drawn = null;
      el('cppClaimingBody').hidden = true;
      for (const id of ['cppClaimingHeadline', 'cppClaimingFixed', 'cppClaimingGrids', 'cppClaimingLongevity']) el(id).textContent = '';
    });
    el('cppClaimingCard').addEventListener('toggle', () => {
      if (!cardShown()) return;
      scheduleCppClaiming();
      paint();
    });
    el('cppClaimingApplyBtn').addEventListener('click', () => applyCppClaiming());
    el('cppClaimingFieldBtn').addEventListener('click', () => {
      const x = claimAxes(state).find((y) => y.cpp.fixed === 'atClaim' || y.oas.fixed === 'atClaim');
      if (x) revealField(`${x.cpp.fixed === 'atClaim' ? 'cpp' : 'oas'}BenefitBasis${x.p}`);
    });
  }
