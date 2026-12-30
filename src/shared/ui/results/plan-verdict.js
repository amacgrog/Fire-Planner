// The plan verdict: Comfortable / Tight / Short, the spending room and the historical line

import { ageScale, debtText, endAgeText, lockedThen, scaledAgeText } from '../../core/format/answer-text.js';
import { failedYearsText, historyLine, shortButHeldUp, stillWorkingAt, successPercent, successTone } from '../../core/format/history-text.js';
import { compact } from '../../core/format/numbers.js';
import { retiringText } from '../../core/format/retire-text.js';
import { runHistoricalCycles } from '../../core/projection/simulate.js';
import { budgetText, contributionsText } from '../../core/format/budget-text.js';
import { yearlyBudget } from '../../core/analysis/yearly-budget.js';
import { comfortableGuess, comfortableOpen } from '../../core/analysis/comfortable-room.js';
import { contributionDraws } from '../../core/analysis/contribution-draws.js';
import { projectionVerdict } from '../../core/analysis/projection-verdict.js';
import { displayRoom, historySetsWord, planVerdict } from '../../core/analysis/spending-room.js';
import { state } from '../../core/store.js';
import { setChartView } from '../charts/chart-view-mode.js';
import { revealCard } from '../layout/card-layout.js';
import { impactKey } from './guidance.js';
import { currentMarketScenarioText } from './market-scenario-banner.js';
import { paintPlanStatusBar } from './plan-status-bar.js';
import { planReady } from '../plans/plan-ready.js';
import { stateContextFor } from './state-context.js';

  // null before the first full render, else { word, byHistory, room, shown, atCap, unfixable, guardrails, cutPct, depletedAge,
  // homeDrawAge, homeFillsGaps, whileWorking, locked, withoutHome, comfortable, debtLeft, debtExceedsAssets, scale, spending, shareBase, tiers, returnRate,
  // contributions, budget, scenarioText, retiring }; budget = yearlyBudget of the run's rows; contributions = contributionDraws of the run's rows up to the first run-out age; whileWorking = somebody still works in the
  // year the savings (or the money) run out; returnRate is the
  // plan's own, for the history line; homeFillsGaps = homeOnlyFillsGaps of the run (the sentence and the bar also count pay still coming in and locked-in money: homeGaps); debtLeft (today's dollars, 0 with none) and
  // debtExceedsAssets are projectionVerdict's (feedback B5); shown = displayRoom(room), byHistory = the historical rate alone set the
  // word (historySetsWord). depletedAge is Partner A's age; scale is ageScale(state), the one partner's scale the sentence's ages
  // are on. Assigned only in this module.
  export let lastVerdict = null;
  // The share of historical markets the plan survived (0 to 1), or null until the first backtest lands (and when the horizon is
  // longer than the 1928-2025 record); a pending backtest never clears it, so the word does not flicker. Assigned only in this module.
  export let verdictHistRate = null;
  // The starting years of that backtest that ran out, and how many there were (null with the rate). Assigned only in this module.
  let verdictHistFailed = null;
  let verdictHistTotal = null;
  let verdictHistSpan = ''; // '1928–1968': the first and last starting year of the backtest
  // The last projection verdict the card computed, for the goal answers' job to reuse as its base unit when it is provably the
  // same computation: { state (the object), key (impactKey), plan (the kept plan the state's context applied; null in Canada),
  // verdict (projectionVerdict's result) }, or null. Assigned only in this module.
  export let verdictRun = null;
  let histTimer = null;
  // The gauge under the room figure: pinned open by a click; hovered or focused shows it for a moment. Assigned only in this module.
  let gaugePinned = false;
  let gaugeHover = false;
  const WORDS = { comfortable: 'Comfortable', tight: 'Tight', short: 'Short' };

  // Runs the room search (or, with guardrails on a plan that lasts, the guardrails-off comparison) and paints the verdict.
  export function renderPlanVerdict(selected) {
    const ctxFor = stateContextFor();
    const scenarioText = currentMarketScenarioText();
    const v = projectionVerdict(state, ctxFor, selected, { withoutHome: true });
    verdictRun = { state, key: impactKey(state), plan: ctxFor(state).plan, verdict: v };
    const { guardrails, cutPct, shown, shareBase } = v;
    // The first of the two run-out ages, savings or money (Partner A's age, as the rows'; Infinity when they last): the one the
    // sentence names first.
    const runOutAge = Math.min(v.homeDrawAge ?? Infinity, selected.depletedAge || Infinity);
    const rules = {
      depleted: Boolean(selected.depletedAge),
      roomShare: shareBase > 0 ? shown / shareBase : Infinity,
      histRate: verdictHistRate,
      guardrails,
      cutPct,
      scenario: scenarioText !== null,
      debtAtEnd: v.debtLeft > 0,
      onHome: v.homeDrawAge !== null,
    };
    lastVerdict = {
      word: planVerdict(rules),
      byHistory: historySetsWord(rules),
      room: v.room,
      shown,
      atCap: v.atCap,
      unfixable: v.unfixable,
      guardrails,
      cutPct,
      depletedAge: selected.depletedAge || null,
      homeDrawAge: v.homeDrawAge,
      homeFillsGaps: v.homeDrawAge !== null && homeOnlyFillsGaps(selected.rows, v.homeDrawAge),
      whileWorking: stillWorkingAt(selected.rows, runOutAge),
      // Canada: the money still locked in when the other savings end (null without any).
      locked: lockedThen(selected, state, v.homeDrawAge ?? (selected.depletedAge || null)),
      // The shown room that never spends the home: undefined without a home or under guardrails, null when no cut keeps it.
      withoutHome: v.roomWithoutHome == null ? v.roomWithoutHome : displayRoom(v.roomWithoutHome),
      // What it can add and still read Comfortable (null under guardrails or when the projection itself is not Comfortable); the guidance
      // job lowers it to what holds once typed in, history included. Shown only while the word is Comfortable.
      comfortable: v.word === 'comfortable' && !guardrails ? comfortableGuess(v) : null,
      debtLeft: v.debtLeft,
      debtExceedsAssets: v.debtExceedsAssets,
      scale: ageScale(state),
      spending: state.spending,
      shareBase,
      tiers: (state.spendingTiers || []).length > 0,
      returnRate: state.returnRate,
      // The years after the run-out are left out: there is nothing left then for lower contributions to protect.
      contributions: contributionDraws(selected.rows.filter((r) => r.age <= runOutAge), state),
      budget: yearlyBudget(selected.rows, state),
      scenarioText,
      retiring: retiringText(state),
    };
    paintPlanVerdict();
  }

  // The end of the room sentence for a home owner: the room (or the cut) that never spends the home, when it reads differently. A plan that
  // lasts only on the home has its own sentence (keepHome).
  function homeCut(v, onHome) {
    const n = v.withoutHome;
    if (n === undefined || n === v.shown) return '';
    if (n === null) return onHome ? '; no spending cut alone keeps your home out of it' : '';
    if (n > 0) return `, or about ${compact(n)} and keep your home`;
    if (n === 0) return ', but nothing more without spending your home';
    return `, or about ${compact(-n)} less to keep your home`;
  }

  // Whether the room is told as what keeps the plan Comfortable first, and the most it lasts with after it.
  const leadsComfortable = (v) => v.word === 'comfortable' && v.comfortable !== null && v.shown > 0;

  // What a plan that lasts only on the home says instead of its room (owner, 2026-12-28): that room would come out of the home too.
  function keepHome(v, room) {
    return v.withoutHome == null ? 'No spending cut alone keeps your home out of it.' : `To keep your home, spend ${room(`about ${compact(-v.withoutHome)} less a year`)} (today's dollars).`;
  }

  // The same lines for the setup, from one projection of the plan: '' without anything to say. The yearly budget is a result, so it waits for
  // a finished plan; the contributions' line is there as soon as what it rests on is.
  export function setupWarning(run) {
    const end = run.depletedAge || Infinity,
      d = contributionDraws(run.rows.filter((r) => r.age <= end), state),
      budget = planReady() ? yearlyBudget(run.rows, state) : null;
    return [budgetText(budget), d === null ? '' : contributionsText(ageScale(state), d, isShort(budget))].filter(Boolean).join(' ');
  }
  const isShort = (budget) => budget !== null && budget.amount < 0;

  // Paints the verdict block from lastVerdict and the historical rate; computes nothing.
  export function paintPlanVerdict() {
    const box = document.getElementById('planVerdict');
    const v = lastVerdict;
    if (!box || v === null) return;
    const retiring = v.retiring;
    const room = (text) => `<b class="verdict-room" tabindex="0">${text}</b>`;
    const end = endAgeText(v.scale);
    // The savings end before the plan (or the money) does and the home pays from then on: the sentence leads with it, and says what
    // spending keeps the home out of it.
    const onHome = v.homeDrawAge !== null && (!v.depletedAge || v.homeDrawAge < v.depletedAge);
    const free = v.locked === null ? '' : 'available ';
    // Follows the sentence that says when the savings run out.
    const working = v.whileWorking ? " That is while you are still working: what comes in doesn't cover what goes out." : '';
    const lastYear = onHome && homePaysLastYearOnly(v);
    const savingsEnd = `your ${free}savings run out ${lastYear ? `during the plan's last year, ${end}` : `at ${scaledAgeText(v.scale, v.homeDrawAge)}`}.${working}`;
    // When history alone set the word, the sentence says the margin is the average market's, and how often history ran out.
    const market = v.byHistory ? ' in an average market' : '';
    // homeDrawAge is only the first year the home pays, and it may pay little: the sentence claims a life off the home only when it carries one.
    const fromHome = lastYear
      ? "Your home's value covers the rest"
      : homeGaps(v)
        ? `Your home's value then fills the gaps, and your plan lasts through ${end}`
        : `From then on you live off your home's value, through ${end}`;
    const lasts = onHome ? `${savingsEnd} ${fromHome}` : `your money lasts through ${end}${market}`;
    let text;
    if (v.guardrails) {
      text = `${retiring}, ${lasts}. ` +
        (v.cutPct === 0 ? 'Guardrails never cut your spending.' : `Guardrails cut your spending by up to <b>${v.cutPct}%</b> in the worst year.`);
    } else if (v.depletedAge) {
      // The plan runs through the end age, so running out at it is running out during its last year, not making it.
      const runsOut = v.depletedAge + v.scale.shift === v.scale.end
        ? `runs out during the plan's last year, ${end}`
        : `runs out at ${scaledAgeText(v.scale, v.depletedAge)}`;
      const spent = onHome ? `${savingsEnd} Then your home pays, and your money ${runsOut}.` : `your ${free}money ${runsOut}.${working}`;
      text = v.unfixable
        ? `${retiring}, ${spent} Cutting household spending alone can't fix this.`
        : `${retiring}, ${spent} You would need to spend about ${room(`${compact(-v.shown)} less a year`)} (today's dollars) to make it through ${end}${homeCut(v, onHome)}.`;
    } else if (onHome) {
      text = `${retiring}, ${lasts}. ${keepHome(v, room)}`;
    } else if (leadsComfortable(v)) {
      // Kept short: with three goals answered the chart must still start on a phone's first screen (test_phone_first_screen.js 7.1).
      const most = v.atCap ? `more than ${compact(v.shown)}` : `about ${compact(v.shown)}`,
        open = comfortableOpen(v, v.comfortable),
        limit = v.atCap ? `${most} before your money runs out` : `${compact(v.shown)} at most`;
      text = v.comfortable > 0
        ? `${retiring}, ${lasts}. You could spend ${room(`${open ? 'more than' : 'about'} ${compact(v.comfortable)} more a year`)} (today's dollars) and stay Comfortable${open ? '' : `, or ${limit}`}${v.withoutHome > 0 && v.withoutHome !== v.shown ? ` (${compact(v.withoutHome)} keeps your home)` : ''}.`
        : `${retiring}, ${lasts}. Spending more would make it Tight: ${room(`${most} more a year`)} (today's dollars) at most${homeCut(v, onHome)}.`;
    } else if (v.shown > 0) {
      text = `${retiring}, ${lasts}. You could spend ${room(`${v.atCap ? 'more than' : 'about'} ${compact(v.shown)} more a year`)} (today's dollars)${v.withoutHome > 0 && v.withoutHome !== v.shown ? '' : ' and still make it'}${homeCut(v, onHome)}.`;
    } else {
      text = `${retiring}, ${lasts}, with no room to spend more${homeCut(v, onHome)}.`;
    }
    if (v.locked !== null)
      text += ` <span class="verdict-locked"><b>${compact(v.locked.amount)}</b> (today's dollars) is still ${v.locked.until === null ? 'in a LIF then, which can pay only up to its yearly maximum' : `locked in then, until ${v.locked.until}. Starting the LIF earlier may close the gap`}.</span>`;
    if (v.byHistory) {
      const failed = failedYearsText(verdictHistFailed, verdictHistTotal);
      const stale = document.getElementById('planVerdictHist')?.classList.contains('stale') ? ' stale' : '';
      text += ` <b class="verdict-hist-reason${stale}">But ${v.guardrails ? 'even with guardrails ' : ''}it runs out in ${failed}.</b>`;
    }
    // Feedback B5: a loan balance outlives the plan (the word is at most Tight).
    if (v.debtLeft > 0)
      text += ` <span class="verdict-debt">But <b>${debtText(v.debtLeft)}</b> (today's dollars) of debt is still owed at ${end}${v.debtExceedsAssets ? ', more than everything you own then' : ': the plan never pays it off'}.</span>`;
    box.dataset.verdict = v.word;
    document.getElementById('planVerdictWord').textContent = WORDS[v.word];
    document.getElementById('planVerdictText').innerHTML = text;
    paintVerdictGauge();
    paintVerdictStatusBar();
    let hist = '';
    if (v.scenarioText !== null) hist = `Inside the scenario: ${v.scenarioText}.`;
    else if (verdictHistRate !== null) {
      const line = historyLine({ failed: verdictHistFailed, total: verdictHistTotal, span: verdictHistSpan, word: v.word, returnRate: v.returnRate, onHome: onHome && !v.depletedAge });
      hist = `${line.text} · <button type="button" class="link-btn" data-verdict-action="bad-years">${line.link}</button>`;
    }
    document.getElementById('planVerdictHist').innerHTML = hist;
    // Not inside a market scenario: the scenario, not the plan, may be what the pay does not cover.
    const lines = v.scenarioText !== null ? ['', ''] : [budgetText(v.budget), v.contributions === null ? '' : contributionsText(v.scale, v.contributions, isShort(v.budget))];
    ['planVerdictBudget', 'planVerdictContrib'].forEach((id, i) => {
      const el = document.getElementById(id);
      el.textContent = lines[i];
      el.hidden = lines[i] === '';
    });
  }

  // Builds (or removes) #planVerdictGauge: a bar from $0 to 1.15 times the most the plan supports, green to the spending that stays Comfortable, else to 90% of the most (or to the
  // most that never spends the home, when that is less: past it the word is Tight), amber to it, red beyond, with a marker at today's spending. It applies to a plan that lasts with room to spend, or one that runs out
  // with a cut that fixes it (the marker then sits in the red, past the most), with no guardrails and no spending tiers (a tier
  // replaces the base spending the marker shows). A plan that lasts only on the home names the most that keeps the home, the figure of its
  // sentence, not the most the home pays for; it has none when no cut keeps the home.
  function paintVerdictGauge() {
    const v = lastVerdict;
    document.getElementById('planVerdictGauge')?.remove();
    const most = v.spending + v.shown,
      onHome = v.homeDrawAge !== null && !v.depletedAge;
    if (v.guardrails || v.atCap || v.unfixable || (onHome ? v.withoutHome == null : v.shown === 0) || (v.shown < 0 && !v.depletedAge) || !(most > 0) || v.tiers) {
      gaugePinned = false;
      gaugeHover = false;
      return;
    }
    const green = leadsComfortable(v) ? v.spending + v.comfortable : Math.max(0, v.withoutHome === undefined ? 0.9 * most : Math.min(0.9 * most, v.withoutHome === null ? 0 : v.spending + v.withoutHome));
    const axis = 1.15 * Math.max(most, v.spending);
    const at = (n) => `${((n / axis) * 100).toFixed(2)}%`;
    const gauge = document.createElement('div');
    gauge.id = 'planVerdictGauge';
    gauge.className = 'verdict-gauge';
    gauge.innerHTML =
      `<div class="gauge-bar" style="background:linear-gradient(to right,var(--green) 0,var(--green) ${at(green)},` +
      `var(--amber) ${at(green)},var(--amber) ${at(most)},var(--red) ${at(most)},var(--red) 100%)">` +
      `<span class="gauge-marker" style="left:${at(v.spending)}"></span></div>` +
      `<div class="gauge-labels"><span>$0</span>` +
      // The labels read left to right as the bar does: today's spending is past the most when the money runs out.
      (onHome
        ? `<span>most that keeps your home: ${compact(Math.max(0, v.spending + v.withoutHome))}</span><span>you: ${compact(v.spending)}</span>`
        : v.spending > most
        ? `<span>most it supports: ${compact(most)}</span><span>you: ${compact(v.spending)}</span>`
        : `<span>you: ${compact(v.spending)}</span><span>most it supports: ${compact(most)}</span>`) +
      `</div>`;
    const hist = document.getElementById('planVerdictHist');
    hist.parentNode.insertBefore(gauge, hist);
    const room = document.querySelector('#planVerdictText .verdict-room');
    if (!gaugePinned) gaugeHover = Boolean(room && room.matches(':hover'));
    gauge.hidden = !(gaugePinned || gaugeHover);
  }

  function setGaugeShown(shown) {
    gaugeHover = shown;
    const gauge = document.getElementById('planVerdictGauge');
    if (gauge) gauge.hidden = !(gaugePinned || gaugeHover);
  }

  // Whether the home only fills gaps from its first year on, rather than being lived off: in some later year it pays nothing
  // (an inheritance, a late benefit), or it pays under a third of the average year's costs and tax, the rest coming from benefits or pensions.
  function homeOnlyFillsGaps(rows, homeDrawAge) {
    const years = rows.filter((r) => r.age >= homeDrawAge);
    if (years.some((r) => r.homeWithdrawn <= 1)) return true;
    const share = (r) => (r.expenses + r.tax > 0 ? r.homeWithdrawn / (r.expenses + r.tax) : 0);
    return years.reduce((sum, r) => sum + share(r), 0) / years.length < 1 / 3;
  }
  // The home shares the years left: by the run's figures, with pay still coming in, or with locked-in money still to be paid out.
  const homeGaps = (v) => v.homeFillsGaps || v.whileWorking || v.locked !== null;
  // Whether the savings end in the plan's last year, so that no year is left for the home to carry.
  const homePaysLastYearOnly = (v) => v.homeDrawAge + v.scale.shift === v.scale.end;

  // The status bar's text from the verdict: the word, the room (or when it runs out, when the home takes over, or the guardrail cut), the historical share
  // (left out when the history line has to explain it: shortButHeldUp).
  function statusBarText(v) {
    const parts = [v.byHistory ? `${WORDS[v.word]} (history)` : WORDS[v.word]],
      onHome = v.homeDrawAge !== null && !v.depletedAge;
    if (onHome) parts.push(`${v.locked === null ? '' : 'available '}savings run out at ${scaledAgeText(v.scale, v.homeDrawAge)}, ${homePaysLastYearOnly(v) ? 'home covers the rest' : homeGaps(v) ? 'home fills the gaps' : 'then the home'}`);
    if (v.depletedAge) parts.push(`runs out at ${scaledAgeText(v.scale, v.depletedAge)}`);
    else if (v.guardrails) parts.push(v.cutPct === 0 ? 'no guardrail cuts' : `cuts up to ${v.cutPct}%`);
    else if (onHome) {
      // The room comes out of the home too, so it is not offered.
    } else if (leadsComfortable(v)) parts.push(v.comfortable > 0 ? `+${compact(v.comfortable)}${comfortableOpen(v, v.comfortable) ? '+' : ''}/yr comfortably` : `+${compact(v.shown)}/yr at most`);
    else if (v.shown > 0) parts.push(`+${compact(v.shown)}${v.atCap ? '+' : ''}/yr room`);
    else parts.push('no room to spare');
    if (v.debtLeft > 0) parts.push('debt left at end');
    if (verdictHistRate !== null && v.scenarioText === null && !shortButHeldUp(v.word, verdictHistRate)) parts.push(`${successPercent(verdictHistRate)}% historical`);
    return parts.join(' · ');
  }

  // Paints the status bar from lastVerdict (nothing before the first full render).
  function paintVerdictStatusBar() {
    if (lastVerdict !== null) paintPlanStatusBar(statusBarText(lastVerdict));
  }

  // Called on every render, light or not: queues the backtest (500 ms after the last call) and repaints the bar from the
  // verdict as it stands.
  export function refreshPlanStatusBar() {
    scheduleVerdictHistRate();
    paintVerdictStatusBar();
  }

  // The backtest (about 70-90 cycles) is too slow for every keystroke, so it waits for a pause. Until it lands the previous rate
  // stays in use and the historical line is dimmed.
  export function scheduleVerdictHistRate() {
    clearTimeout(histTimer);
    histTimer = null;
    if (!planReady()) return;
    if (verdictHistRate !== null) {
      document.getElementById('planVerdictHist')?.classList.add('stale');
      document.querySelector('#planVerdictText .verdict-hist-reason')?.classList.add('stale');
    }
    histTimer = setTimeout(landVerdictHistRate, 500);
  }

  // Runs a pending backtest now (the hook __test_flushVerdictHist); nothing when none is pending.
  export function flushVerdictHistRate() {
    if (histTimer === null) return;
    clearTimeout(histTimer);
    landVerdictHistRate();
  }

  function landVerdictHistRate() {
    histTimer = null;
    if (!planReady()) return;
    const { cycles, successRate } = runHistoricalCycles();
    verdictHistRate = successRate;
    verdictHistFailed = successRate === null ? null : cycles.filter((c) => c.depletedAge).length;
    verdictHistTotal = successRate === null ? null : cycles.length;
    verdictHistSpan = successRate === null ? '' : `${cycles[0].startYear}–${cycles.at(-1).startYear}`;
    document.getElementById('planVerdictHist')?.classList.remove('stale');
    // The tile reuses this same backtest rather than running it a second time.
    const tile = document.getElementById('dashHistSuccess'),
      tileSub = document.getElementById('dashHistSuccessSub');
    if (tile && verdictHistRate === null) {
      // A horizon longer than the 1928-2025 record has no backtest: a dash, as the Historical chart view shows.
      tile.textContent = '—';
      tile.className = '';
      if (tileSub) tileSub.textContent = 'Plan longer than the 1928–2025 record';
    } else if (tile) {
      tile.textContent = `${successPercent(verdictHistRate)}%`;
      tile.className = successTone(verdictHistRate);
      if (tileSub) tileSub.textContent = `${verdictHistTotal} starting years, ${verdictHistSpan}`;
    }
    if (lastVerdict !== null) {
      decideWord();
      paintPlanVerdict();
    }
  }

  // Decides the word again from lastVerdict and the historical rate (the only way history downgrades it to Tight).
  function decideWord() {
    const rules = {
      depleted: lastVerdict.depletedAge !== null,
      roomShare: lastVerdict.shareBase > 0 ? lastVerdict.shown / lastVerdict.shareBase : Infinity,
      histRate: verdictHistRate,
      guardrails: lastVerdict.guardrails,
      cutPct: lastVerdict.cutPct,
      scenario: lastVerdict.scenarioText !== null,
      debtAtEnd: lastVerdict.debtLeft > 0,
      onHome: lastVerdict.homeDrawAge !== null,
    };
    lastVerdict = { ...lastVerdict, word: planVerdict(rules), byHistory: historySetsWord(rules) };
  }

  // Lowers the room on the card to the one that lasts once typed in (the guidance job measured it for the inputs on screen).
  export function lowerVerdictRoom(room) {
    if (lastVerdict === null || lastVerdict.shown <= room) return;
    const { withoutHome } = lastVerdict;
    lastVerdict = { ...lastVerdict, shown: room, withoutHome: withoutHome == null ? withoutHome : Math.min(withoutHome, room) };
    if (lastVerdict.comfortable !== null) lastVerdict.comfortable = Math.min(lastVerdict.comfortable, comfortableGuess({ ...lastVerdict, roomWithoutHome: lastVerdict.withoutHome }));
    decideWord();
    paintPlanVerdict();
  }

  // Lowers what keeps the plan Comfortable to the amount that does once typed in (the guidance job's, for the inputs on screen).
  export function lowerComfortableRoom(room) {
    if (lastVerdict === null || lastVerdict.comfortable === null || lastVerdict.comfortable <= room) return;
    lastVerdict = { ...lastVerdict, comfortable: room };
    paintPlanVerdict();
  }

  export function wirePlanVerdict() {
    // The plan stopped being complete: the verdict and its history go, and a pending backtest is dropped.
    document.addEventListener('plan-unfinished', () => {
      clearTimeout(histTimer);
      histTimer = null;
      lastVerdict = null;
      verdictRun = null;
      verdictHistRate = null;
      verdictHistFailed = null;
      verdictHistTotal = null;
      verdictHistSpan = '';
      gaugePinned = false;
      document.getElementById('planVerdictGauge')?.remove();
      document.getElementById('planVerdict').dataset.verdict = '';
      for (const id of ['planVerdictWord', 'planVerdictText', 'planVerdictHist', 'planVerdictBudget', 'planVerdictContrib']) document.getElementById(id).textContent = '';
    });
    const box = document.getElementById('planVerdict');
    const onRoom = (e) => e.target.closest?.('.verdict-room');
    box.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'mouse' && onRoom(e) && !gaugePinned) setGaugeShown(true);
    });
    box.addEventListener('pointerout', (e) => {
      const room = onRoom(e);
      if (e.pointerType === 'mouse' && room && !room.contains(e.relatedTarget) && !gaugePinned) setGaugeShown(false);
    });
    box.addEventListener('focusin', (e) => {
      if (onRoom(e) && !gaugePinned) setGaugeShown(true);
    });
    box.addEventListener('focusout', (e) => {
      if (onRoom(e) && !gaugePinned) setGaugeShown(false);
    });
    box.addEventListener('click', (e) => {
      if (onRoom(e) && document.getElementById('planVerdictGauge')) {
        gaugePinned = !gaugePinned;
        setGaugeShown(gaugePinned);
      }
    });
    box.addEventListener('click', (e) => {
      const el = e.target.closest('[data-verdict-action="bad-years"]');
      if (!el) return;
      setChartView('hist');
      revealCard('mainChartCard', { flash: false });
    });
  }
