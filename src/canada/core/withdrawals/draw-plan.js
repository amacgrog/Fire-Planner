// The yearly draw plan: its shape and guard, its fingerprint and its description in words

import { DRAW_LINES, DRAW_LINE_IDS, DRAW_ORDERS } from './draw-lines.js';
import { fnv1a32 } from '../../../shared/core/format/hash.js';
import { activeHomeMoves } from '../../../shared/core/income/home-moves.js';
import { workingYearBondsChanged } from '../../../shared/core/projection/year-factors.js';

  // { v: 1, years: { <Partner A's age>: { order, line, melt } }, goal, madeFor }: `order` and `line` as the two settings, `melt` 'none' or
  // the line the RRSP meltdown fills that year. A key a year does not name follows the setting, and so does a year the plan leaves out.
  // The engine reads it as an input (inputs.drawPlan), so every view and every what-if runs it.

  // load-time: a literal of imported constants (draw-lines.js is outside any cycle); reads nothing else
  const YEAR_KEYS = { order: DRAW_ORDERS, line: DRAW_LINE_IDS, melt: DRAW_LINE_IDS };
  export const PLAN_GOALS = ['endValue', 'histSurvive', 'histWorst'];
  function validYear(y) {
    if (!y || typeof y !== 'object' || Array.isArray(y)) return false;
    const keys = Object.keys(y);
    // A meltdown to 'zero' is no meltdown, and is written 'none'.
    return keys.length > 0 && keys.every((k) => Object.hasOwn(YEAR_KEYS, k) && YEAR_KEYS[k].includes(y[k])) && y.melt !== 'zero';
  }
  export function isValidDrawPlan(p) {
    if (!p || typeof p !== 'object' || p.v !== 1 || !PLAN_GOALS.includes(p.goal) || typeof p.madeFor !== 'string') return false;
    if (!p.years || typeof p.years !== 'object' || Array.isArray(p.years)) return false;
    const ages = Object.keys(p.years);
    return ages.length > 0 && ages.every((a) => /^\d{1,3}$/.test(a) && validYear(p.years[a]));
  }
  // What a plan was made for: every input but the plan itself and the keys no projection reads. A setting newer than V154 is left out while
  // it is off, so a plan applied before it existed still matches. `goal` is the plan's: one ranked on history also counts the
  // working-year bond rule where it changed those runs (V167), so a history plan made before it reads as made for other inputs.
  export function drawPlanFingerprint(inputs, goal) {
    const { fiWithdrawalRate, ...read } = inputs;
    return fingerprintOf(read, goal);
  }
  // Whether a plan was made for these inputs. Before V158 the fingerprint counted the FI withdrawal rate, which no projection reads.
  export function drawPlanIsFor(plan, inputs) {
    return plan.madeFor === drawPlanFingerprint(inputs, plan.goal) || plan.madeFor === fingerprintOf(inputs, plan.goal);
  }
  function fingerprintOf(inputs, goal) {
    const { drawPlan, rrspModeA, rrspModeB, rrspPayPctA, rrspPayPctB, dismissedEstimates, dismissedUnusualAssumptions, guidanceGoals, setupRecord, marketScenario, benefitCutPct, benefitCutYear, fedRateChangePct, fedRateChangeYear, cppWorkAgeA, cppWorkAgeB, cppEarlyA, cppEarlyB, cppWidowed, cppLateSpouseMonthly, pensionSurvivorPctA, pensionSurvivorPctB, lockedA, lockedB, lockedStartAgeA, lockedStartAgeB, lockedUnlockPctA, lockedUnlockPctB, lockedLawA, lockedLawB, spousalPctA, spousalPctB, spousalPastA, spousalPastB, homeMoves, ...rest } = inputs;
    // Home moves count only when one happens.
    const moving = activeHomeMoves(inputs);
    if (moving.length > 0) rest.homeMoves = moving;
    // An RRSP set as a percent of pay counts only while set that way, so no applied plan goes stale.
    if (rrspModeA === 'pay') Object.assign(rest, { rrspModeA, rrspPayPctA });
    if (!inputs.singlePerson && rrspModeB === 'pay') Object.assign(rest, { rrspModeB, rrspPayPctB });
    if (benefitCutPct) Object.assign(rest, { benefitCutPct, benefitCutYear });
    if (fedRateChangePct) Object.assign(rest, { fedRateChangePct, fedRateChangeYear });
    // What an early CPP start gains counts only where the estimate gave it, so no applied plan goes stale.
    if (cppEarlyA) rest.cppEarlyA = cppEarlyA;
    if (!inputs.singlePerson && cppEarlyB) rest.cppEarlyB = cppEarlyB;
    if (inputs.singlePerson && cppWidowed) Object.assign(rest, { cppWidowed, cppLateSpouseMonthly });
    const goesOn = inputs.survivorPartner === 'A' ? pensionSurvivorPctA : pensionSurvivorPctB;
    if (!inputs.singlePerson && inputs.survivorEnabled && goesOn) Object.assign(rest, { pensionGoesOnPct: goesOn });
    if (!inputs.singlePerson && spousalPctA > 0) rest.spousalPctA = spousalPctA;
    if (!inputs.singlePerson && spousalPctB > 0) rest.spousalPctB = spousalPctB;
    if (!inputs.singlePerson && spousalPastA > 0) rest.spousalPastA = spousalPastA;
    if (!inputs.singlePerson && spousalPastB > 0) rest.spousalPastB = spousalPastB;
    if (lockedA > 0) Object.assign(rest, { lockedA, lockedStartAgeA, lockedUnlockPctA });
    if (lockedA > 0 && lockedLawA && lockedLawA !== 'federal') rest.lockedLawA = lockedLawA;
    if (!inputs.singlePerson && lockedB > 0) Object.assign(rest, { lockedB, lockedStartAgeB, lockedUnlockPctB });
    if (!inputs.singlePerson && lockedB > 0 && lockedLawB && lockedLawB !== 'federal') rest.lockedLawB = lockedLawB;
    if ((goal === 'histSurvive' || goal === 'histWorst') && workingYearBondsChanged(inputs)) rest.bondsFromRetirement = true;
    const sorted = (k, v) =>
      v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).filter((x) => x !== 'name').sort().map((x) => [x, v[x]])) : v;
    return String(fnv1a32(JSON.stringify(rest, sorted)));
  }

  const labelOf = (id) => DRAW_LINES.find((l) => l.id === id).label;
  function yearText(y, settings) {
    const order = y.order === undefined ? settings.drawOrder : y.order,
      line = y.line === undefined ? settings.drawLine : y.line,
      parts = [];
    if (settings.smoothWithdrawals) {
      if (line === 'none') parts.push('non-registered and RRSP split by balance, then TFSA');
      else if (line === 'zero') parts.push('non-registered, then TFSA, and the RRSP last');
      else parts.push(`non-registered and RRSP split by balance, the RRSP up to ${labelOf(line)}, then TFSA`);
    } else if (line === 'zero') parts.push('non-registered, then TFSA, and the RRSP last');
    else if (line === 'none') parts.push(order === 'rrsp' ? 'RRSP first, then non-registered, then TFSA' : 'non-registered first, then RRSP, then TFSA');
    else parts.push(`${order === 'rrsp' ? 'RRSP first' : 'non-registered first, then RRSP'} up to ${labelOf(line)}, then ${order === 'rrsp' ? 'non-registered and ' : ''}TFSA`);
    if (y.melt !== undefined) parts.push(y.melt === 'none' ? (settings.meltdownEnabled ? 'no meltdown' : '') : `melt the RRSP down to fill ${labelOf(y.melt)}`);
    return parts.filter(Boolean).join('; ');
  }
  // The settings' own order and line in words, for the report.
  export function drawOrderText(settings) {
    const text = yearText({}, settings);
    return text[0].toUpperCase() + text.slice(1);
  }
  // Whether the draw order setting does anything: smooth withdrawals split by balance, and the 'zero' line keeps the RRSP last.
  export const rrspDrawnFirst = (s) => s.drawOrder === 'rrsp' && !s.smoothWithdrawals && s.drawLine !== 'zero';
  // Whether the applied plan sets the RRSP meltdown in some year (it then overrides the meltdown settings in that year).
  export const planSetsMeltdown = (s) => !!s.drawPlan && Object.values(s.drawPlan.years).some((y) => y.melt !== undefined);
  // The plan as a list of age ranges: [{ from, to, text }], neighbouring years that do the same joined.
  export function drawPlanPhases(years, settings) {
    const out = [];
    for (const age of Object.keys(years).map(Number).sort((a, b) => a - b)) {
      const text = yearText(years[age], settings),
        last = out[out.length - 1];
      if (last && last.to === age - 1 && last.text === text) last.to = age;
      else out.push({ from: age, to: age, text });
    }
    return out;
  }
