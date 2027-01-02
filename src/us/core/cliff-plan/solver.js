// Per-year cliff solver: MAGI thresholds, lambda estimate, candidates, after-tax value

import { stateCodeAt } from '../tax/resident-state.js';
import { spendRank } from '../../../shared/core/analysis/spend-floor.js';
import { NO_DEPENDENTS, dependentsInYear, qualifyingChildCount } from '../../../shared/core/inputs/lists.js';
import { medicalGrowth, taxIndexFactor } from '../../../shared/core/projection/year-factors.js';
import { acaHouseholdSize, fplForHousehold } from '../healthcare/aca.js';
import { filingKey, SENIOR_DEDUCTION_LAST_YEAR, SENIOR_PHASE_START, taxYearOf, filingRow } from '../tax/federal-rules.js';
import { figures } from '../tax/year-tables.js';
import { irmaaTopLineFactor, irmaaTopLineGrowth, magiForIrmaaLine, irmaaSurcharge, irmaaMagiOf } from '../healthcare/irmaa.js';
import { premiumDrift } from '../healthcare/premium-by-age.js';
import { MEDICAID_RULES, medicaidLimit, medicaidWorkIncome } from '../healthcare/medicaid-rules.js';
import { CTC_MAX_AGE, CTC_PHASE_START, taxFor } from '../tax/federal-tax.js';
import { returnStatusA, irmaaSsOf } from '../tax/social-security-tax.js';
import { paidBenefitYearly, ssPaidShare, survivorBenefitYearly } from '../income/social-security.js';
import { continuedPension } from '../../../shared/core/income/pension-income.js';
import { basePayAt } from '../../../shared/core/income/income-changes.js';
import { pct } from '../../../shared/core/format/numbers.js';
import { rmdDivisor, rmdStartAge } from '../income/distributions.js';
import { BRACKET_CANDIDATES } from './plan-shape.js';

  // What the balances are worth after the taxes still owed on them: traditional at (1 - lambda), embedded
  // taxable gains at tauGain, Roth, cash, bond principal and home equity at face value.
  export function afterTaxValue(bal, lambda, tauGain) {
    const gain = Math.max(0, bal.taxable - bal.taxableBasis) + Math.max(0, bal.bondTaxable - bal.bondTaxableBasis);
    let v = bal.taxable + bal.bondTaxable - gain * tauGain + (bal.traditional + bal.bondTraditional) * (1 - lambda) + bal.roth + bal.bondRoth + bal.cash + bal.home;
    // E1e: the open inherited accounts (appended, and only when there are any: a legacy score is the same double).
    if (bal.inheritedTrad + bal.inheritedRoth > 0) v += bal.inheritedTrad * (1 - lambda) + bal.inheritedRoth;
    return v;
  }
  // load-time: freezes a literal object; reads nothing
  // No plan this year (the natural draw).
  export const NO_PLAN = Object.freeze({ kind: 'none', magi: 0, label: '', own: 0 });
  // load-time: freezes an empty array; reads nothing
  export const NO_PLANS = Object.freeze([]);
  // A line's family (cliff plan): 'aca' (medicaid, medicaidWork, acaFloor, aca400), 'irmaa' (irmaa1 ... irmaa5) or 'tax' (the senior-deduction
  // and child-tax-credit phase-outs, never a candidate).
  export function lineFamily(id) {
    return id.startsWith('irmaa') ? 'irmaa' : id === 'senior' || id === 'ctc' ? 'tax' : 'aca';
  }
  // apply: the line an IRMAA stay-under intent falls back to when its own tier is not among the year's lines in reach: the lowest
  // higher tier of the same return that is (undefined for none). The tiers rise with their edge, so a higher tier in reach means the
  // intent's own is at or under the year's floor; each higher tier is a larger surcharge, so staying under it is the same intent one
  // step up. The lines are added in ascending edge order per return (magiThresholds), so the first match is the lowest. (A tier
  // dropped by magiThresholds' $1 dedupe, next to an ACA line or the other return's tier, also reads as absent; vanishingly rare.)
  export function nextIrmaaTier(lines, intent) {
    const k = Number(intent.line.slice(5));
    return lines.find((l) => l.family === 'irmaa' && l.ret === intent.ret && Number(l.id.slice(5)) > k);
  }
  // The year's candidate plans for the phased year (planMode 'choose'; spec 13.5-13.7 of the 3C design, section 4 of the cliff
  // plan), read off the converged natural year (c.natMagi, its conversion c.natConv, its cappable discretionary traditional
  // draw c.natTrad (wd.cappableTraditional: the retirement reserve's uncapped draw is not cappable), the gain of its stock-account
  // taxable sales and down-year bridge sales c.natGain (wd.cappableGain: what a cap can hold back) and gains c.gain), at most three,
  // in this order:
  // - 'under': a cap just under a line at or below the natural MAGI, with NO conversion that year. Only at a real cliff
  //   (13.7 B): premium + IRMAA just over the line more than $1 above just under it (costNear, this year's premium and
  //   the IRMAA charged two years on). Tax kinks (the child-tax-credit and senior-deduction phase-outs) are not cliffs.
  //   The nearest such line, and (13.6) the line with the largest cliff when it is another one (ties go to the nearer
  //   line): the full premium can lift the natural MAGI over an IRMAA tier above the ACA 400% line. Each is offered
  //   only when the natural draw took traditional money the cap can limit (or, on a household line, ret 'H', sold
  //   taxable stock or bridge bonds at a gain the cap can hold back: Batch 5 step 4b, with no bound on the money that replaces it, owner
  //   ruling R0 (c); the trial's own iteration is the test) and the natural MAGI less its conversion
  //   is still over that line: if only the conversion puts the year over a line the plan does nothing (the
  //   conversion ceiling sized it inside its tier on purpose), so it never spends Roth to make room for a conversion.
  // - 'fill': just over the nearest FLOOR above the natural MAGI (the first line in reach where this year's premium
  //   plus IRMAA is lower just over it than just under it: the income that meets Medicaid's work requirement, the
  //   Medicaid line with Medicaid declined, the 100% credit floor without Medicaid; just over a cliff, the 400% line or an IRMAA tier, costs more and is skipped), only
  //   with penalty-free traditional money (c.canFill).
  // Lines count only inside the reach: from the MAGI with no discretionary draw and no conversion (c.lo) to the
  // MAGI with the conversion and no draw plus REACH_GROSS_UP x the need (c.hi). c.thresholds is sorted by MAGI.
  // Each candidate carries its line's id and ret. Returns NO_PLANS when none.
  // The eligibility tests, shared by choose (yearPlanCandidates) and apply so the two cannot drift. c carries the converged
  // natural year: natTrad (its cappable traditional draw), natGain (its cappable gain), natMagi, natConv, lo, hi, canFill.
  // Which side of the natural MAGI a line is on is tested by the caller.
  // A stay-under: the natural draw took traditional money the cap can limit, or the line is the household's (ret 'H') and the
  // natural draw realized a gain the cap can hold back (not on a per-return line: its cap is translated with the traditional
  // share, toHousehold, while gains split half and half, returnMagis); the natural MAGI less its conversion is over the line;
  // and the target is inside the reach. A c with no natGain (an old test hook) reads as no gain.
  export function underEligible(t, c) {
    return (c.natTrad > 0 || (t.ret === 'H' && c.natGain > 0)) && c.natMagi - c.natConv > t.magi && t.magi - 1 >= c.lo;
  }
  // A fill: penalty-free traditional money, and the target inside the reach.
  export function fillEligible(t, c) {
    return c.canFill && t.magi + 1 <= c.hi;
  }
  // A plan's own is its target in the return's own MAGI (ret A / B; the household target for ret H): own - 1 under, own + 1 fill.
  export function underPlanOf(t) {
    return { kind: 'under', magi: t.magi - 1, label: t.label, id: t.id, ret: t.ret, own: t.own - 1 };
  }
  export function fillPlanOf(t) {
    return { kind: 'fill', magi: t.magi + 1, label: t.label, id: t.id, ret: t.ret, own: t.own + 1 };
  }
  // Did the year meet its plan (Batch 5 step 4d, R1 (a))? The household MAGI on the plan's side of its line, and for a
  // per-return intent (ret A / B, two-return years only) that return's own MAGI on its side of the return's own line: a line
  // is placed in household MAGI through the traditional share while gains split half and half, so the household test alone
  // can pass with the return over its own line. One predicate for choose (the trial record), apply and the row label.
  // magiA / magiB are read only for ret A / B (a caller passes 0, 0 for ret H). Every test is written in the positive form, so
  // a NaN MAGI never meets a plan.
  export function planMet(plan, realizedMagi, magiA, magiB) {
    if (plan.kind === 'under') {
      if (!(realizedMagi <= plan.magi + 1)) return false;
      return plan.ret === 'A' ? magiA <= plan.own + 1 : plan.ret === 'B' ? magiB <= plan.own + 1 : true;
    }
    if (!(realizedMagi >= plan.magi - 1)) return false;
    return plan.ret === 'A' ? magiA >= plan.own - 1 : plan.ret === 'B' ? magiB >= plan.own - 1 : true;
  }
  export function yearPlanCandidates(c) {
    let out = NO_PLANS;
    const gain = c.gain,
      costNear = (m) => c.premiumAt(m - c.magiBase - gain, gain) + c.irmaaAt(m - c.magiBase - gain, gain),
      offerUnder = (t) => underEligible(t, c),
      underOf = underPlanOf;
    let near = null,
      big = null,
      bigJump = 0;
    for (const t of c.thresholds) {
      if (t.magi > c.natMagi) break;
      if (t.magi - 1 < c.lo) continue;
      const jump = costNear(t.magi + 1) - costNear(t.magi - 1);
      if (jump <= 1) continue;
      near = t;
      if (jump >= bigJump) {
        big = t;
        bigJump = jump;
      }
    }
    if (near && offerUnder(near)) out = [underOf(near)];
    if (big && big !== near && offerUnder(big)) out = out === NO_PLANS ? [underOf(big)] : [out[0], underOf(big)];
    if (c.canFill) {
      for (const t of c.thresholds) {
        if (t.magi <= c.natMagi || !fillEligible(t, c)) continue;
        if (costNear(t.magi + 1) < costNear(t.magi - 1)) {
          const fill = fillPlanOf(t);
          out = out === NO_PLANS ? [fill] : [...out, fill];
          break;
        }
      }
    }
    return out;
  }
  // load-time: a literal profile that reads NO_DEPENDENTS, imported from a module outside any cycle
  // The future tax on one traditional dollar (lambda) and on one dollar of long-term gain (tauGain), read
  // from three synthetic future years: Partner A's first RMD year, a midpoint, and a survivor year (the year
  // after the first death: the survivor-modeling death year, else the earlier life expectancy) or the plan's
  // last year. Each walks today's traditional pool forward at the plan's real return, net of the traditional
  // share of this year's need (c.need, c.tradShare; both 0: no draws). A sample prices the traditional income
  // the walk assumes that year, the larger of the RMD on the owner's age and that year's draw (spec 13.2); if
  // the draws empty the pool before a sample year, the sample moves to the year that empties it. It adds Social
  // Security and pensions in this year's dollars and measures the marginal federal + state tax plus IRMAA (on
  // Medicare's MAGI, irmaaMagiOf: only the taxable part of Social Security; per person on two returns) over a step
  // of 10% of that income (at least $1,000), under this year's tax law and indexing, except the federal rate what-if
  // (feedback C2): each sample's rates are its own year's (P.rateYear), so a rise that starts later is priced in.
  const LAMBDA_PROFILE = { filing: 'single', otherA: 0, otherB: 0, extraA: 0, extraB: 0, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, ssA: 0, ssB: 0, ageA: 0, ageB: null, singlePerson: true, invOrd: 0, invQual: 0, propertyTax: 0, rent: 0, ownerShareA: 1, k401FracA: 0, k401FracB: 0, k401DrawFracA: 0, k401DrawFracB: 0, conv: 0, convK401FracA: 0, convK401FracB: 0, mortgageInterest: 0, medicalExpense: 0, year: 0, rateYear: 0, dependents: NO_DEPENDENTS, seOn: false };
  // Cliff plan (spec sections 3 and 5): chosen once per render on the deterministic projection. Candidates: the chooser's
  // whole plan (its own run: apply would reproduce it exactly), the ACA-family and IRMAA-family subsets when both families
  // appear, and no steering. Rule A (Batch 5 step 4b, decision 9): `a` never replaces `b` when it depletes or first draws on
  // home equity earlier (null or absent: never, the latest for both); it wins when it is later on either (and earlier on
  // neither); both equal, the objective's score (the ending after-tax value by default; Batch 5 step 4a: the measure's `score`,
  // which is the value for endValue) by more than $1 decides both ways, then fewer intents. The running best starts at no
  // steering, so the kept family never depletes or first draws on the house earlier than it, by construction (the automatic
  // plan's strict chaining; Optimize's bracketEvenBest ranks depletion before the home draw, unchanged).
  // With guardrails on, a measure marked `spendsLess` (spend-floor.js: less lifetime spending than with no cliff plan) loses to an unmarked
  // one with the same two ages, before the score; every rank below does the same (spendRank).
  export function planCandidateBetter(a, b) {
    const late = (x) => (x == null ? Infinity : x);
    const ad = late(a.depletedAge),
      bd = late(b.depletedAge),
      ah = late(a.homeDrawAge),
      bh = late(b.homeDrawAge);
    if (ad < bd || ah < bh) return false;
    if (ad > bd || ah > bh) return true;
    const sr = spendRank(a, b);
    if (sr !== 0) return sr > 0;
    if (a.score > b.score + 1) return true;
    if (b.score > a.score + 1) return false;
    return a.n < b.n;
  }
  // Plan for heirs, the never-worse check: true when `alt` (the plan made with the box off, measured at the heirs' rate) replaces `best`
  // (the searched one): `best` runs out or first draws on the house earlier than it, or it does neither and scores over $1 more.
  export function heirsCheckTakes(alt, best) {
    const late = (x) => (x === null ? Infinity : x),
      earlier = (a, b) => late(a.depletedAge) < late(b.depletedAge) || late(a.homeDrawAge) < late(b.homeDrawAge);
    if (earlier(best, alt)) return true;
    if (earlier(alt, best)) return false;
    const sr = spendRank(alt, best);
    return sr !== 0 ? sr > 0 : alt.score > best.score + 1;
  }
  // The bracket search's rank (Batch 5 step 3a, spec A3, owner decisions 9 and 14): `c` replaces the running best only when it
  // depletes no earlier and first draws on home equity no earlier (null: never, the latest for both); then it wins when it
  // depletes later or first draws on the house later, or, both equal, when its score (the after-tax end value by default) is
  // higher by more than 0.1% of the best's (at least $1). So a plan that lasts longer only by selling the house sooner is never kept.
  export function bracketCandidateBetter(c, best) {
    const cd = c.depletedAge === null ? Infinity : c.depletedAge,
      bd = best.depletedAge === null ? Infinity : best.depletedAge,
      ch = c.homeDrawAge === null ? Infinity : c.homeDrawAge,
      bh = best.homeDrawAge === null ? Infinity : best.homeDrawAge;
    if (cd < bd || ch < bh) return false;
    if (cd > bd || ch > bh) return true;
    const sr = spendRank(c, best);
    if (sr !== 0) return sr > 0;
    return c.score > best.score + Math.max(1, 0.001 * Math.abs(best.score));
  }
  // The whole-run pass's acceptance (Batch 5 step 5b piece 3, revision 2, spec B0.11.3 step 3): a trial `m` (the pass's current plan
  // with one more conversion target) becomes the current plan `cur` only when it depletes no earlier and first draws on home equity
  // no earlier (null: never, the latest for both), and it depletes later, or first draws later, or scores more than $1 above.
  export function greedyAccepts(m, cur) {
    const md = m.depletedAge === null ? Infinity : m.depletedAge,
      cd = cur.depletedAge === null ? Infinity : cur.depletedAge,
      mh = m.homeDrawAge === null ? Infinity : m.homeDrawAge,
      ch = cur.homeDrawAge === null ? Infinity : cur.homeDrawAge;
    if (md < cd || mh < ch) return false;
    if (md > cd || mh > ch) return true;
    const sr = spendRank(m, cur);
    return sr !== 0 ? sr > 0 : m.score > cur.score + 1;
  }
  // load-time: freezes a literal array; reads nothing
  // The refinement sweep's ladder of flat targets (plan 2026-12-16-conversion-refine-sweep.md); each passes plan-shape's convTargetOk.
  const REFINE_LADDER = Object.freeze(['none', 'b10', 'b12', 'b22', 'b24', 'b32', 'b35']);
  // The refinement sweep's targets for one age, in try order (no duplicates, never `current`; null: remove the age from conv).
  export function refineTargets(current, keptBracket, lineTargets) {
    const out = [],
      seen = new Set([JSON.stringify(current)]);
    const add = (t) => {
      const key = JSON.stringify(t);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(t);
    };
    const near = (t) => {
      const i = REFINE_LADDER.indexOf(t);
      if (i - 1 >= 0) add(REFINE_LADDER[i - 1]);
      if (i + 1 < REFINE_LADDER.length) add(REFINE_LADDER[i + 1]);
    };
    if (current === undefined) {
      near('b' + keptBracket);
      add('none');
      for (const l of lineTargets) add(l);
    } else if (typeof current === 'string') {
      near(current);
      for (const l of lineTargets) add(l);
      add(null);
    } else {
      add('none');
      add('b' + keptBracket);
      for (const l of lineTargets) add(l);
      add(null);
    }
    return out;
  }
  // The even bracket rank (Batch 5 step 4a, spec 4.5, decision 6; computeCliffPlan's `rankEvenly`): an argmax over every
  // bracket's best entry, with no running best, so the kept bracket does not depend on the search order. The latest depletion
  // (null: never), then of those the latest first home draw (null: never), then the top score; among the entries within
  // max($1, 0.1% of the top score) of it, the one at `tieBracket` when there is one, else the lowest bracket (BRACKET_CANDIDATES
  // order, never the list's order).
  export function bracketEvenBest(entries, tieBracket) {
    const late = (x) => (x === null ? Infinity : x);
    let dep = -Infinity,
      home = -Infinity,
      top = -Infinity;
    for (const e of entries) if (late(e.depletedAge) > dep) dep = late(e.depletedAge);
    for (const e of entries) if (late(e.depletedAge) === dep && late(e.homeDrawAge) > home) home = late(e.homeDrawAge);
    const atAges = entries.filter((e) => late(e.depletedAge) === dep && late(e.homeDrawAge) === home),
      full = atAges.filter((e) => !e.spendsLess),
      group = full.length ? full : atAges;
    for (const e of group) if (e.score > top) top = e.score;
    const tol = Math.max(1, 0.001 * Math.abs(top)),
      tied = group.filter((e) => !(top - e.score > tol));
    const atTie = tied.find((e) => e.bracket === tieBracket);
    if (atTie) return atTie;
    let low = tied[0];
    for (const e of tied) if (BRACKET_CANDIDATES.indexOf(e.bracket) < BRACKET_CANDIDATES.indexOf(low.bracket)) low = e;
    return low;
  }
  // The kept bracket over each bracket's best (entries in search order, the user's bracket first; each carries `bracket`,
  // `depletedAge`, `homeDrawAge` and `score`): with `rankEvenly`, bracketEvenBest's; otherwise the strict-win chaining from the
  // first entry (bracketCandidateBetter replaces the running best).
  export function keptBracketOf(entries, rankEvenly, tieBracket) {
    if (rankEvenly) return bracketEvenBest(entries, tieBracket).bracket;
    let kept = entries[0];
    for (let i = 1; i < entries.length; i++) if (bracketCandidateBetter(entries[i], kept)) kept = entries[i];
    return kept.bracket;
  }
  // The whole-plan check of the order lever (Batch 5 step 4c, A2): the lever plan's kept candidate stands only when it is the
  // toggle-off plan's own kept candidate or beats it by planCandidateBetter (the bracket rank is not a total order, so a lifted
  // bracket best can move the kept bracket to one with an earlier depletion or first home draw than toggle off's).
  export function leverPlanStands(leverBest, offBest) {
    return leverBest === offBest || planCandidateBetter(leverBest, offBest);
  }
  // Whether two measures (or plans) are the same plan (PR 1, the no-conversion candidate; history ranking spec Part 1): the same
  // `family`, `intents`, `orders`, `splits` and `conv`, each map compared key by key regardless of insertion order, values
  // compared deeply (an intent value field by field), with a null or absent map equal to an empty one for the four top-level map
  // fields only (`intents`, `orders`, `splits`, `conv`; a measure stores an empty map as null); nested values compare strictly.
  export function samePlanShape(a, b) {
    if (a.family !== b.family) return false;
    const same = (x, y) => {
      if (x === y) return true;
      if (x === null || y === null || typeof x !== 'object' || typeof y !== 'object') return false;
      const kx = Object.keys(x);
      if (kx.length !== Object.keys(y).length) return false;
      for (const k of kx) if (!Object.hasOwn(y, k) || !same(x[k], y[k])) return false;
      return true;
    };
    for (const f of ['intents', 'orders', 'splits', 'conv']) if (!same(a[f] ?? {}, b[f] ?? {})) return false;
    return true;
  }
  // The lever pass's guard after sizing (Batch 5 follow-ups S3 Task 8e, ruling 24): the sized lever pass (`lever`) stands against
  // toggle off's sized pass (`off`) when leverPlanStands(lever, off), or when the passes' walk plans (`leverWalk`, `offWalk`: each
  // pass's result before the all-none candidate) stood by leverPlanStands and `off` runs out or first draws on home equity earlier
  // than `leverWalk` (null: never, the latest). leverPlanStands is a partial order on the two ages, so the candidate can improve
  // toggle off's plan to one the lever plan no longer beats but that ends earlier than the walk-plan pick; the lever pass, at least
  // its walk plan on both ages, then stands, and the toggle's guarantee is held against toggle off's walk plan.
  export function leverPassStands(lever, off, leverWalk, offWalk) {
    if (leverPlanStands(lever, off)) return true;
    const late = (x) => (x == null ? Infinity : x);
    return leverPlanStands(leverWalk, offWalk) && (late(off.depletedAge) < late(leverWalk.depletedAge) || late(off.homeDrawAge) < late(leverWalk.homeDrawAge));
  }
  // The user bracket's floor after sizing (bond reserve follow-ups PR B): the user's bracket sized (`user`) replaces another
  // bracket's sized plan (`other`, toggle off's) when `other` runs out or first draws on home equity earlier than `user` (null:
  // never, the latest), or when bracketCandidateBetter(user, other). bracketCandidateBetter is a partial order on the two ages, so
  // the first clause makes the user's bracket the floor on both, as keptBracketOf's chain from the user's bracket makes it at stage 0;
  // on equal ages within the threshold `other` stands (the bracket search kept it on a strict win).
  export function userBracketStands(user, other) {
    const late = (x) => (x == null ? Infinity : x);
    if (late(other.depletedAge) < late(user.depletedAge) || late(other.homeDrawAge) < late(user.homeDrawAge)) return true;
    return bracketCandidateBetter(user, other);
  }
  // The stored plan's verdict against the automatic plan's best (Batch 5 step 4a, spec 4.3; Optimize reuses it): measures
  // `{ depletedAge, homeDrawAge, score }`, both scored on the stored plan's objective. 'depletes' / 'home' when the stored plan
  // runs out / first draws on home equity earlier (null: never, the latest), checked in that order; 'better' when it is later
  // on either, or scores higher by more than max($1, 0.1% of its own |score|); 'score' when the automatic plan scores higher by
  // more than that; else 'tie' (which keeps the stored plan, the user's applied choice). On equal ages the guardrails rule comes before the
  // score: 'spending' when only the stored plan is marked `spendsLess`, 'better' when only the automatic one is.
  export function storedPlanVerdict(stored, auto) {
    const sd = stored.depletedAge === null ? Infinity : stored.depletedAge,
      ad = auto.depletedAge === null ? Infinity : auto.depletedAge,
      sh = stored.homeDrawAge === null ? Infinity : stored.homeDrawAge,
      ah = auto.homeDrawAge === null ? Infinity : auto.homeDrawAge;
    if (sd < ad) return 'depletes';
    if (sh < ah) return 'home';
    if (sd > ad || sh > ah) return 'better';
    const sr = spendRank(stored, auto);
    if (sr !== 0) return sr > 0 ? 'better' : 'spending';
    const tol = Math.max(1, 0.001 * Math.abs(stored.score));
    if (stored.score > auto.score + tol) return 'better';
    if (auto.score > stored.score + tol) return 'score';
    return 'tie';
  }
  // A stored history plan's verdict (D4): the plan was ranked on market history, not on the end value, so there is no score test.
  // `fresh` is whether its inputs fingerprint and tax year still match what it was made for (D1); a plan that is not fresh is
  // 'stale' (it is not run at all). A fresh plan keeps unless it runs out ('depletes') or first draws on home equity ('home')
  // earlier than the automatic plan, on the end value's run, whatever its score; otherwise 'kept'.
  export function historyPlanVerdict(stored, auto, fresh) {
    if (!fresh) return 'stale';
    const sd = stored.depletedAge === null ? Infinity : stored.depletedAge,
      ad = auto.depletedAge === null ? Infinity : auto.depletedAge,
      sh = stored.homeDrawAge === null ? Infinity : stored.homeDrawAge,
      ah = auto.homeDrawAge === null ? Infinity : auto.homeDrawAge;
    if (sd < ad) return 'depletes';
    if (sh < ah) return 'home';
    return 'kept';
  }
  // ---- Per-year solver (Batch 3C) ----------------------------------------------------------------------
  // Each year with a withdrawal, the solver may test a few candidates (a MAGI target just under a line or
  // just over a floor, the stock-account order, whose accounts fund the draw) by dry-running the year's
  // real withdrawal, and keeps the one that leaves the most after-tax wealth, with traditional dollars
  // worth (1 - lambda). See docs/superpowers/specs/2026-10-06-per-year-solver-3c-design.md.
  export const SOLVER_LAMBDA_MULT = 1,
    REACH_GROSS_UP = 2,
    LAMBDA_MAX = 0.6,
    TAU_GAIN_MAX = 0.5;
  // load-time: freezes an empty array; reads nothing
  // The year's federal MAGI lines, in household MAGI: the ACA floor (100%), the Medicaid line, from 2027 the income
  // that meets Medicaid's work requirement (a fixed dollar amount, only while enrolling) and the 400% cliff for
  // partners on the individual market; the IRMAA tier edges from 63 (retired); the senior-
  // deduction phase-out start (65+, through 2028); the child-tax-credit phase-out start. With two returns
  // each return's line is translated into household MAGI through that return's share of the traditional
  // draw (the solver prices candidates with the real functions, so the translation only places them).
  // State-law cliffs are priced by taxFor but are not candidates (documented gap).
  // With c.lo / c.hi (the year's reach) only the lines in (lo, hi] are kept, the only ones the solver uses, and a
  // year with none returns a shared empty list (the skip path allocates no line objects).
  export const NO_THRESHOLDS = Object.freeze([]);
  export function magiThresholds(ctx, c) {
    const inputs = ctx.inputs,
      out = [],
      y = c.year,
      taxYear = taxYearOf(ctx, y),
      lo = c.lo === undefined ? -Infinity : c.lo,
      hi = c.hi === undefined ? Infinity : c.hi,
      // own: the line in the return's own MAGI (ret A / B, before toHousehold); a household line (ret H) owns its magi.
      add = (magi, label, id, ret, family, own = magi) => {
        if (Number.isFinite(magi) && magi > 0 && magi > lo && magi <= hi) out.push({ magi, label, id, ret, family, own });
      },
      toHousehold = (line, m, frac) => (frac > 0 ? c.preMagi + (line - m) / frac : NaN),
      shareA = c.profile.ownerShareA === undefined ? 0.5 : c.profile.ownerShareA,
      acaLines = (fpl, put) => {
        const mcd = medicaidLimit(stateCodeAt(inputs, y));
        if (mcd > 0) {
          const work = inputs.medicaidWhenEligible ? medicaidWorkIncome(inputs, taxYear) : 0;
          if (work > 0 && work < fpl * mcd) put(work, 'Medicaid work-rule income', 'medicaidWork');
          put(fpl * mcd, 'Medicaid line', 'medicaid');
        }
        put(fpl * MEDICAID_RULES.ptcFloor, 'ACA credit floor (100%)', 'acaFloor');
        if (!inputs.acaEnhanced) put(fpl * 4, 'ACA 400% line', 'aca400');
      },
      kids = qualifyingChildCount(inputs, taxYear);
    if (inputs.acaEnabled && (c.acaEligibleA || c.acaEligibleB)) {
      if (c.twoReturns) {
        if (c.acaEligibleA) acaLines(fplForHousehold(ctx, 1 + kids, y), (line, label, id) => add(toHousehold(line, c.preMagiA, shareA), label, id, 'A', 'aca', line));
        if (c.acaEligibleB) acaLines(fplForHousehold(ctx, 1, y), (line, label, id) => add(toHousehold(line, c.preMagiB, 1 - shareA), label, id, 'B', 'aca', line));
      } else acaLines(fplForHousehold(ctx, acaHouseholdSize(ctx, c.singlePerson, c.isSurvivorPeriod, y), y), (line, label, id) => add(line, label, id, 'H', 'aca'));
    }
    // IRMAA: the surcharge this year's MAGI sets is charged two years on, to the partners on Medicare then, on this year's
    // return's filing status (the return SSA will read, E3); a caller may pass those (c.irmaa: { filing, a, b }). The lines sit on the tiers of the year
    // the surcharge is charged, estimated as irmaaAt estimates them: this year's edge times c.irmaaGrowth (default 1;
    // the year loop passes irmaaGrowth2). That is where the charge jumps, so that is where a stay-under saves money.
    // E3: a caller may pass c.irmaaGrowthA / c.irmaaGrowthB (two returns, per return); a year with an in-year IRMAA
    // appeal candidate passes growth 1 (this year's edges).
    // (The conversion ceiling, irmaaTierCeiling, keeps this year's tiers: the safe side there; Batch 5 revisits it.)
    // The edges are Medicare's MAGI (only the taxable part of Social Security), translated into the engine's MAGI with
    // magiForIrmaaLine on this year's return (its benefit and filing status); the tier table is the charged year's.
    const ir = c.irmaa,
      irmaaA = ir ? ir.a : !c.workingA && c.age >= 63 && !(c.isSurvivorPeriod && c.deceasedIsA),
      irmaaB = ir ? ir.b : !c.singlePerson && !c.workingB && c.ageB >= 63 && !(c.isSurvivorPeriod && c.deceasedIsB);
    if (irmaaA || irmaaB) {
      const g = c.irmaaGrowth === undefined ? 1 : c.irmaaGrowth,
        p = c.profile,
        ssH = irmaaSsOf(p),
        stA = returnStatusA(p.dependents);
      if (c.twoReturns) {
        const fy = taxIndexFactor(ctx, y),
          gA = c.irmaaGrowthA === undefined ? g : c.irmaaGrowthA, // E3 (spec 5.5): per return
          gB = c.irmaaGrowthB === undefined ? g : c.irmaaGrowthB;
        let k = 0;
        for (const [edge, , inclusive] of figures(ctx).irmaa[filingKey('single', 'irmaa')]) {
          const f = inclusive ? fy : irmaaTopLineFactor(ctx, y);
          if (edge < Infinity) k++;
          if (irmaaA && edge < Infinity) {
            const own = magiForIrmaaLine(edge * f * (inclusive ? gA : irmaaTopLineGrowth(ctx, y, gA)), p.ssA || 0, stA);
            add(toHousehold(own, c.preMagiA, shareA), 'IRMAA tier', 'irmaa' + k, 'A', 'irmaa', own);
          }
          if (irmaaB && edge < Infinity) {
            const own = magiForIrmaaLine(edge * f * (inclusive ? gB : irmaaTopLineGrowth(ctx, y, gB)), p.ssB || 0, 'single');
            add(toHousehold(own, c.preMagiB, 1 - shareA), 'IRMAA tier', 'irmaa' + k, 'B', 'irmaa', own);
          }
        }
      } else {
        const f = taxIndexFactor(ctx, y);
        let k = 0;
        for (const [edge, , inclusive] of figures(ctx).irmaa[filingKey(ir ? ir.filing : c.filing, 'irmaa')]) if (edge < Infinity) add(magiForIrmaaLine(edge * (inclusive ? f : irmaaTopLineFactor(ctx, y)) * (inclusive ? g : irmaaTopLineGrowth(ctx, y, g)), ssH, c.filing), 'IRMAA tier', 'irmaa' + ++k, 'H', 'irmaa');
      }
    }
    if (taxYear <= SENIOR_DEDUCTION_LAST_YEAR && (c.age >= 65 || (!c.singlePerson && c.ageB >= 65)))
      add(SENIOR_PHASE_START[filingKey(c.twoReturns ? 'single' : c.filing, 'senior')], 'senior deduction phase-out', 'senior', 'H', 'tax');
    if (dependentsInYear(inputs, taxYear).some((d) => d.age <= CTC_MAX_AGE))
      add(CTC_PHASE_START[filingKey(c.twoReturns ? 'single' : c.filing, 'ctc')], 'child tax credit phase-out', 'ctc', 'H', 'tax');
    if (!out.length) return NO_THRESHOLDS;
    out.sort((a, b) => a.magi - b.magi);
    const deduped = [];
    // Two lines within $1 are one line. Keep the earlier one, except that a cliff line (aca or irmaa family) replaces a
    // tax-family line (senior, ctc): those are priced by taxFor and are never candidates, so an intent must not name one.
    for (const t of out) {
      const last = deduped[deduped.length - 1];
      if (!last || t.magi - last.magi > 1) deduped.push(t);
      else if (last.family === 'tax' && t.family !== 'tax') deduped[deduped.length - 1] = t;
    }
    return deduped;
  }
  // A partner's pension at age `a`, in this year's dollars (`factor`): lambdaEstimate's pensionOf, for benefitIncomeAt (no closure
  // per call). Social Security is the engine's own formula, paidBenefitYearly (social-security.js: own plus any spousal excess, or
  // a widowed person's higher of own and survivor), with the year's ssPaidShare.
  function pensionAt(inputs, singlePerson, p, a, factor) {
    return (inputs.pensionCoverage === 'both' || inputs.pensionCoverage === p.toLowerCase() || (p === 'A' && singlePerson)) && a >= inputs['pensionStartAge' + p] ? inputs['pensionYearly' + p] * factor : 0;
  }
  // The household's Social Security and pensions started by year `y` (Partner A at ageA + y), in this year's dollars (`factor`):
  // lambdaEstimate's walk (`wagesTo` null) and, with the run's `{ retireAgeA, retireAgeB }` as `wagesTo`, the bridge check, which
  // also counts each partner's income (wages or self-employment, a rough figure) while that partner is under the retirement age
  // (Batch 5 step 5b piece 3, builder's call C4). With `wagesTo` null the sum is lambdaEstimate's former `incomeAt`, to the bit.
  export function benefitIncomeAt(ctx, y, singlePerson, factor, wagesTo) {
    const inputs = ctx.inputs,
      paid = ssPaidShare(ctx, y);
    let v = paidBenefitYearly(ctx, 'A', inputs.ageA + y, factor, paid) + pensionAt(inputs, singlePerson, 'A', inputs.ageA + y, factor) + (singlePerson ? 0 : paidBenefitYearly(ctx, 'B', inputs.ageB + y, factor, paid) + pensionAt(inputs, singlePerson, 'B', inputs.ageB + y, factor));
    if (wagesTo !== null) {
      if (inputs.ageA + y < wagesTo.retireAgeA) v += basePayAt(inputs, 'A', inputs.ageA + y) * factor;
      if (!singlePerson && inputs.ageB + y < wagesTo.retireAgeB) v += basePayAt(inputs, 'B', inputs.ageB + y) * factor;
    }
    return v;
  }
  // The bridge a conversion year must leave money for (Batch 5 step 5b piece 3, spec B0.7, builder's calls C4 and C7): over each
  // year from next year until the youngest living partner under 59.5 reaches it (`age` / `ageB`: null for a partner not living or
  // not in the plan), this year's reserve spending (`reserveSpend`, this year's dollars, healthcare included) less the benefits and
  // wages started by then (benefitIncomeAt with the run's `wagesTo`), at least 0, undiscounted. `early` sums years year+1..year+4,
  // `late` the years after (this year's conversion is seasoned from year + 5). Both 0 when no living partner is under 59.5 next year.
  // A premium estimated by age moves the spending of each later year (premiumDrift): `covered` names the partners on the market now and
  // the share of the full premium the year pays (a credit holds the cost near a share of income, so the rise counts only in that share).
  export function bridgeNeed(ctx, { year, age, ageB, singlePerson, factor, reserveSpend, wagesTo, covered = null }) {
    let young = Infinity;
    if (age !== null) young = age;
    if (ageB !== null && ageB < young) young = ageB;
    const price = factor * medicalGrowth(ctx, year);
    let early = 0,
      late = 0;
    for (let k = 1; young + k < 59.5; k++) {
      const drift = covered === null ? 0 : covered.paid * premiumDrift(ctx, covered.a, covered.b, age, ageB, year, k, singlePerson, price),
        need = Math.max(0, reserveSpend + drift - benefitIncomeAt(ctx, year + k, singlePerson, factor, wagesTo));
      if (k <= 4) early += need;
      else late += need;
    }
    return { early, late };
  }
  export function lambdaEstimate({ tradPool, year, singlePerson, isSurvivorPeriod, deceasedIsA, deathYear, factor, need = 0, tradShare = 0, mult = 1, ctx }) {
    const inputs = ctx.inputs,
      real = (1 + pct(inputs.returnRate)) / (1 + pct(inputs.inflation)) - 1,
      endYear = singlePerson ? inputs.lifeExpectancyA - inputs.ageA : Math.max(inputs.lifeExpectancyA - inputs.ageA, inputs.lifeExpectancyB - inputs.ageB);
    let firstDeath = Infinity,
      aDiesFirst = false;
    if (!singlePerson && !isSurvivorPeriod) {
      if (deathYear < Infinity) {
        firstDeath = deathYear;
        aDiesFirst = deceasedIsA;
      } else {
        const dA = inputs.lifeExpectancyA - inputs.ageA,
          dB = inputs.lifeExpectancyB - inputs.ageB;
        if (dA !== dB) {
          firstDeath = Math.min(dA, dB);
          aDiesFirst = dA < dB;
        }
      }
    }
    const y1 = Math.max(year, rmdStartAge(ctx, inputs.ageA) - inputs.ageA),
      y3 = Math.max(year, firstDeath < endYear ? firstDeath + 1 : endYear);
    const samples = y1 > y3 ? [y3, y3, y3] : [y1, Math.round((y1 + y3) / 2), y3];
    const P = LAMBDA_PROFILE,
      pensionOf = (p, a) =>
        (inputs.pensionCoverage === 'both' || inputs.pensionCoverage === p.toLowerCase() || (p === 'A' && singlePerson)) && a >= inputs['pensionStartAge' + p] ? inputs['pensionYearly' + p] * factor : 0,
      // The late partner's pension that goes on to the survivor (the engine's own, modeled deaths only).
      goesOn = (late, lateAge) => (inputs.survivorEnabled ? continuedPension(ctx, late, lateAge, factor) : 0);
    // Note 1 (spec 13.1): walk the pool forward in real dollars net of the traditional share of each year's need
    // (this year's dollars); Social Security and pensions that start later take over part of the need. The walk
    // uses the household's benefits even past a death (close enough for an estimate; the sample's own income
    // below uses the survivor's). 13.2: walkTo(ys0) returns [year priced, pool at the start of that year grown
    // one year, that year's draw]; if a year's draw empties the pool before ys0, that year is priced (one more
    // dollar left today would be spent there).
    const incomeAt = (y) => benefitIncomeAt(ctx, y, singlePerson, factor, null);
    const incomeNow = incomeAt(year),
      drawIn = (y) => tradShare * Math.max(0, need - Math.max(0, incomeAt(y) - incomeNow));
    const walkTo = (ys0) => {
      let pool = tradPool;
      for (let y = year + 1; y <= ys0; y++) {
        const before = pool * (1 + real),
          d = drawIn(y);
        if (y === ys0 || before <= d) return [y, before, d];
        pool = before - d;
      }
      return [ys0, tradPool, drawIn(year)];
    };
    let moved = false,
      rateSum = 0,
      tauSum = 0;
    for (const ys0 of samples) {
      // With need 0 or tradShare 0 this is B2's plain compounding and no draw, to the bit.
      const [ys, trad, draw] = need > 0 && tradShare > 0 ? walkTo(ys0) : [ys0, tradPool * Math.pow(1 + real, Math.max(0, ys0 - year)), 0];
      if (ys !== ys0) moved = true;
      const ageAs = inputs.ageA + ys,
        ageBs = inputs.ageB + ys,
        survivorIsB = isSurvivorPeriod ? deceasedIsA : ys > firstDeath && aDiesFirst,
        onePerson = singlePerson || isSurvivorPeriod || ys > firstDeath,
        paid = ssPaidShare(ctx, ys);
      let ownerAge, startAge;
      if (onePerson && survivorIsB) {
        ownerAge = ageBs;
        startAge = rmdStartAge(ctx, inputs.ageB);
        P.ssA = survivorBenefitYearly(ctx, true, isSurvivorPeriod ? deathYear : firstDeath, ageAs, ageBs, factor, paid);
        P.pensionA = pensionOf('B', ageBs) + goesOn('A', ageAs);
        P.ageA = ageBs;
      } else {
        ownerAge = ageAs;
        startAge = rmdStartAge(ctx, inputs.ageA);
        P.ssA = onePerson && !singlePerson ? survivorBenefitYearly(ctx, false, isSurvivorPeriod ? deathYear : firstDeath, ageAs, ageBs, factor, paid) : paidBenefitYearly(ctx, 'A', ageAs, factor, paid);
        P.pensionA = pensionOf('A', ageAs) + (onePerson && !singlePerson ? goesOn('B', ageBs) : 0);
        P.ageA = ageAs;
      }
      if (onePerson) {
        P.singlePerson = true;
        P.filing = 'single';
        P.ssB = 0;
        P.pensionB = 0;
        P.ageB = null;
        P.ownerShareA = 1;
      } else {
        P.singlePerson = false;
        P.filing = (inputs.marryLater ? ageAs >= inputs.marriageAgeA : inputs.filingStatus === 'mfj') ? 'mfj' : 'single';
        P.ssB = paidBenefitYearly(ctx, 'B', ageBs, factor, paid);
        P.pensionB = pensionOf('B', ageBs);
        P.ageB = ageBs;
        P.ownerShareA = 0.5;
      }
      P.otherA = P.pensionA;
      P.otherB = P.pensionB;
      P.year = year;
      P.rateYear = ys;
      const rmd = ownerAge >= startAge ? trad / rmdDivisor(ownerAge) : 0,
        // 13.2: the traditional income the walk assumes this year (the RMD alone when there are no draws:
        // Math.max(rmd, Math.min(trad, 0)) is rmd itself).
        tradIncome = Math.max(rmd, Math.min(trad, draw)),
        step = Math.max(1000, 0.1 * tradIncome),
        t0 = taxFor(ctx, P, 0, tradIncome),
        t1 = taxFor(ctx, P, 0, tradIncome + step),
        g1 = taxFor(ctx, P, step, tradIncome);
      let irmaaStep;
      if (!onePerson && !filingRow(P.filing).joint) {
        // 13.2 item 1: two returns, IRMAA per person on their own MAGI (half the traditional income each, the
        // profile's ownerShareA 0.5) against the single tiers; the step is split half to each.
        const half = tradIncome / 2,
          hs = step / 2,
          mA = P.otherA + P.ssA + half,
          mB = P.otherB + P.ssB + half;
        irmaaStep =
          (P.ageA >= 65 ? irmaaSurcharge(ctx, irmaaMagiOf(mA + hs, P.ssA, 'single'), 'single', year) - irmaaSurcharge(ctx, irmaaMagiOf(mA, P.ssA, 'single'), 'single', year) : 0) +
          (P.ageB >= 65 ? irmaaSurcharge(ctx, irmaaMagiOf(mB + hs, P.ssB, 'single'), 'single', year) - irmaaSurcharge(ctx, irmaaMagiOf(mB, P.ssB, 'single'), 'single', year) : 0);
      } else {
        const magi = P.otherA + P.otherB + P.ssA + P.ssB + tradIncome,
          onMedicare = (P.ageA >= 65 ? 1 : 0) + (!onePerson && P.ageB >= 65 ? 1 : 0);
        irmaaStep = onMedicare * (irmaaSurcharge(ctx, irmaaMagiOf(magi + step, P.ssA + P.ssB, P.filing), P.filing, year) - irmaaSurcharge(ctx, irmaaMagiOf(magi, P.ssA + P.ssB, P.filing), P.filing, year));
      }
      // irmaaSurcharge is at 2026 prices; the walk is in this year's money.
      if (irmaaStep !== 0) irmaaStep *= factor * medicalGrowth(ctx, year);
      rateSum += (t1 - t0 + irmaaStep) / step;
      tauSum += (g1 - t0) / step;
    }
    return {
      lambda: Math.min(LAMBDA_MAX, Math.max(0, (SOLVER_LAMBDA_MULT * mult * rateSum) / 3)),
      tauGain: Math.min(TAU_GAIN_MAX, Math.max(0, tauSum / 3)),
      movedSample: moved,
    };
  }
  // The plan's ending value (cliff plan, spec section 5): Roth, taxable (US heirs get a stepped-up basis: no gains tax),
  // cash and home equity at face value; traditional money net of the income tax it carries, priced as ten slices of the
  // balance, each added to the last year's own return (its law, its filing status: single after a death). With
  // Plan for heirs on, the flat rate the user set prices the traditional money instead. Not modeled: the federal estate tax, state estate and inheritance taxes. `ctx` is the context of the run that made
  // `sim` (its tax year and, for a historical path, that path's tax factors), so the last year is priced under that run's law.
  // The ten-slice tax on the traditional balance at the end (`max(0, tax)`), split out of afterTaxEndValueUS so the
  // objective breakdown can show it. 0 when there is no estate profile or no traditional money. The traditional IRA basis left
  // (PR 2, e.traditionalBasis) is already taxed: only the balance above it is income to the heirs.
  export function endTaxUS(ctx, sim) {
    const e = sim.estate;
    if (!e || !e.profile) return 0;
    const T = e.traditionalBasis > 0 ? e.traditional - e.traditionalBasis : e.traditional;
    // Plan for heirs: the household set a flat all-in rate for what its heirs would pay (percent), in place of its own last year's.
    if (T > 0 && ctx.inputs.heirsEnabled) return (T * ctx.inputs.heirsTaxPct) / 100;
    let tax = 0;
    if (T > 0) tax = 10 * (taxFor(ctx, e.profile, e.lastGain, e.lastTrad + T / 10) - taxFor(ctx, e.profile, e.lastGain, e.lastTrad));
    return Math.max(0, tax);
  }
  export function afterTaxEndValueUS(ctx, sim) {
    const e = sim.estate;
    if (!e || !e.profile) return 0;
    const T = e.traditional;
    // The loans still owed at the end come off (a hand-built estate with no `loans` reads 0); the mortgage is already out of homeEquity.
    const v = e.roth + e.taxable + e.cash + e.homeEquity + T - endTaxUS(ctx, sim) - (e.loans || 0);
    // PR 7: the other assets held at the end, untaxed as the home equity (appended only when > 0: v + 0 would turn -0 into +0)
    return e.otherAssets > 0 ? v + e.otherAssets : v;
  }
