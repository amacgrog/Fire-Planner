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
  // With guardrails the best ages are not always the cell that leaves the most: one that spends less than today is not chosen.
  function guardrailText(r) {
    const passed = r.grids.some((g) => g.cells.some((c) => c.m.depletedAge === r.best.m.depletedAge && c.m.today > r.best.m.today + 1 && c.m.spend < r.now.spend - 1));
    return passed ? ['Some ages leave more but would have your guardrails cut spending below today\'s plan, so they are not chosen.'] : [];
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
  // One partner's grid: OAS ages down, CPP ages across (one row or column when the other's age is fixed).
  function gridHtml(r, g) {
    const x = r.axes.find((y) => y.p === g.p),
      cpps = [...new Set(g.cells.map((c) => c.cpp))].sort((a, b) => a - b),
      oass = [...new Set(g.cells.map((c) => c.oas))].sort((a, b) => a - b),
      lasting = g.cells.filter((c) => c.m.depletedAge === null).map((c) => c.m.today),
      lo = Math.min(...lasting),
      span = Math.max(...lasting) - lo,
      is = (c, ages) => (x.cpp.fixed !== null || ages[x.cpp.key] === c.cpp) && (x.oas.fixed !== null || ages[x.oas.key] === c.oas);
    const cellHtml = (c) => {
      const m = c.m,
        text = m.depletedAge === null ? change(m.today - r.now.today) : `out at ${m.depletedAge}`,
        shade = m.depletedAge !== null || lasting.length < 2 || span <= 0 ? 0 : (0.4 * (m.today - lo)) / span,
        title = `${['cpp', 'oas'].filter((k) => x[k].fixed === null).map((k) => `${NAME[k]} at ${c[k]}`).join(', ')}: ${m.depletedAge === null ? `${money(m.today)} after tax at the end` : `the money runs out at ${m.depletedAge}`}`;
      return `<td class="claim-cell${is(c, r.current) ? ' current' : ''}${is(c, r.best.ages) ? ' best' : ''}" style="cursor:default;background:rgba(46,125,90,${shade.toFixed(2)})" title="${escapeHtml(title)}">${text}</td>`;
    };
    const head = `<thead><tr><th scope="col" class="claim-corner">${[x.oas.fixed === null ? 'OAS&nbsp;↓' : '', x.cpp.fixed === null ? 'CPP&nbsp;→' : ''].filter((t) => t !== '').join('<br>')}</th>${cpps.map((a) => `<th scope="col">${x.cpp.fixed === null ? a : 'Result'}</th>`).join('')}</tr></thead>`,
      body = oass.map((o) => `<tr><th scope="row">${x.oas.fixed === null ? o : 'Result'}</th>${cpps.map((a) => cellHtml(g.cells.find((c) => c.cpp === a && c.oas === o))).join('')}</tr>`).join('');
    return `${r.axes.length > 1 ? `<p class="claiming-line"><b>Partner ${g.p}</b>, with the other partner at the best ages found</p>` : ''}<div class="table-wrap claim-grid-wrap"><table class="claim-grid">${head}<tbody>${body}</tbody></table></div>`;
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
    el('cppClaimingFixed').innerHTML = paragraphs([...guardrailText(r), ...fixedTexts(r.axes)]);
    el('cppClaimingGrids').innerHTML = r.grids.filter((g) => g.cells.length > 1).map((g) => gridHtml(r, g)).join('');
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
