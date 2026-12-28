// US retirement contributions: plan limits, employer match, Solo 401(k) and stream plans

import { pct } from '../../../shared/core/format/numbers.js';
import { figures } from '../tax/year-tables.js';
import { LIST_MAX } from '../../../shared/core/inputs/lists.js';

  // ---- Per-year helpers shared by simulate() and simulateHistoricalCore() ----
  // Fills `room` with amounts[0], amounts[1], ... in that order: out[i] is what amounts[i] gets (a negative amount gets
  // 0). Returns the room left. Pure and country-neutral (no state, no US names): Canada's port moves it into a shared
  // fragment (E1-CA). The caller passes reusable arrays; this runs every projection year.
  export function allocatePlanRoom(room, amounts, out) {
    let left = room > 0 ? room : 0;
    for (let i = 0; i < amounts.length; i++) {
      const want = amounts[i] > 0 ? amounts[i] : 0,
        got = want < left ? want : left;
      out[i] = got;
      left -= got;
    }
    return left;
  }
  // E1b: retirement contributions from contributing W-2 income streams, after the salary. Pure (rooms, limits and rates
  // passed in; country-neutral names; no allocation). The deferral and IRA rooms are per person and are what the salary
  // left (IRC 402(g), 219(b)); each stream is its own employer for the annual-additions room (415(c)) and the
  // compensation limit. Order per stream: deferral (base, then catch-up), the match, after-tax money; then, after every stream's
  // plan, the IRAs, on the pay left after the pre-tax deferrals (`rooms.comp`: that pay after the salary's own; 219(b)(1)(B)).
  // Slots: ACCOUNT_SLOTS order (IRA A, 401(k) A, IRA B, 401(k) B).
  export const STREAM_PLAN = { trad: [0, 0, 0, 0], roth: [0, 0, 0, 0], employer: 0, employeeTrad: 0, employeeRoth: 0, wageCut: [0, 0] },
    STREAM_REQ = [0],
    STREAM_GOT = [0],
    NO_STREAM_LIST = { n: 0, items: [] },
    STREAM_ROOMS = { deferral: [0, 0], catchUp: [0, 0], personal: [0, 0], comp: [0, 0] },
    STREAM_PRETAX = [false, false],
    STREAM_LIMITS = { annualAdditions: 0, compensation: 0, rothCatchUpWages: 0 };
  export function streamPlanContributions(list, rooms, limits, personalPretax, out) {
    for (let k = 0; k < 4; k++) { out.trad[k] = 0; out.roth[k] = 0; }
    out.employer = 0; out.employeeTrad = 0; out.employeeRoth = 0; out.wageCut[0] = 0; out.wageCut[1] = 0;
    for (let i = 0; i < list.n; i++) {
      const it = list.items[i], s = it.stream, o = it.owner, pay = it.pay,
        plan = o * 2 + 1;
      if (s.kind !== 'wages' || s.contribute !== true) continue;
      const want = Math.min(pay, rooms.deferral[o] + rooms.catchUp[o]) * pct(s.deferralPct),
        base = Math.min(want, rooms.deferral[o]),
        cu = want - base;
      rooms.deferral[o] -= base;
      rooms.catchUp[o] -= cu;
      const baseRoth = s.deferralType === 'roth',
        cuRoth = baseRoth || pay > limits.rothCatchUpWages;
      if (baseRoth) out.roth[plan] += base; else { out.trad[plan] += base; out.wageCut[o] += base; }
      if (cuRoth) out.roth[plan] += cu; else { out.trad[plan] += cu; out.wageCut[o] += cu; }
      STREAM_REQ[0] = Math.min(pay, limits.compensation) * pct(s.matchPct);
      const left = allocatePlanRoom(Math.min(pay, limits.annualAdditions) - base, STREAM_REQ, STREAM_GOT),
        match = STREAM_GOT[0],
        afterTax = Math.min(left, Math.max(0, pay - base - cu)) * pct(s.afterTaxPct);
      out.trad[plan] += match;
      out.employer += match;
      out.roth[plan] += afterTax;
      out.employeeTrad += (baseRoth ? 0 : base) + (cuRoth ? 0 : cu);
      out.employeeRoth += (baseRoth ? base : 0) + (cuRoth ? cu : 0) + afterTax;
    }
    for (let o = 0; o < 2; o++) rooms.personal[o] = Math.max(0, Math.min(rooms.personal[o], rooms.comp[o] - out.wageCut[o]));
    for (let i = 0; i < list.n; i++) {
      const it = list.items[i], s = it.stream, o = it.owner, ira = o * 2;
      if (s.kind !== 'wages' || s.contribute !== true) continue;
      const personal = rooms.personal[o] * pct(s.personalPct);
      rooms.personal[o] -= personal;
      if (personalPretax[o]) { out.trad[ira] += personal; out.wageCut[o] += personal; out.employeeTrad += personal; }
      else { out.roth[ira] += personal; out.employeeRoth += personal; }
    }
    return out;
  }
  // load-time: allocates scratch arrays sized by LIST_MAX, imported from a module outside any cycle
  // 401(k) / IRA / mega-backdoor and employer (match, profit sharing) contributions for one year. Wages are already
  // zero for a partner who has retired, and for B in single-person mode, which zeroes every pay-based amount. The
  // limits come from `limits` in year-tables.js (the first year's values scaled by limitFactor). Each partner's annual-additions room (the lesser
  // of the limit and 100% of pay, less the deferrals; catch-ups are outside it) is filled in plan order: the match,
  // profit sharing, then the mega backdoor. Returns the dollars that go to traditional vs Roth accounts and the
  // limited employer money.
  // E1c: the Solo 401(k) and IRA money of self-employment, after every W-2 plan (salary, W-2 streams). Pure (inputs in
  // `p`, results in `out`; no allocation). All of one person's self-employment is one business: one compensation
  // C = se - half the SE tax, one annual-additions room (IRC 415(c), common control), deferrals within the per-person room
  // the W-2 plans left (402(g)). Per person: deferrals (the main income, then `self` streams in list order), profit sharing
  // per source P_i = C_i x r / (1 + r) with the compensation limit (P = r x (C - P)), the room, after-tax money, then the
  // IRA on W-2 pay plus C less the traditional Solo money. No Roth catch-up rule (it keys on FICA wages). Every dollar is
  // the household's own cash. Slots: ACCOUNT_SLOTS order (IRA A, 401(k) A, IRA B, 401(k) B).
  export const SOLO_PLAN = { trad: [0, 0, 0, 0], roth: [0, 0, 0, 0], employeeTrad: 0, employeeRoth: 0, planCut: [0, 0], iraCut: [0, 0] },
    NO_SOLO = { trad: [0, 0, 0, 0], roth: [0, 0, 0, 0], employeeTrad: 0, employeeRoth: 0, planCut: [0, 0], iraCut: [0, 0] },
    SOLO_P = new Array(LIST_MAX + 1).fill(0),
    SOLO_GOT = new Array(LIST_MAX + 1).fill(0),
    SOLO_IN = {
      se: [0, 0], half: [0, 0], main: [0, 0], w2Comp: [0, 0], iraLeft: [0, 0],
      // `pay` (a percent of the main profit) and `iraDollars` replace the shares `deferral` / `catchUp` and `ira`; -1: the shares count.
      mainPct: [{ deferral: 0, catchUp: 0, profit: 0, afterTax: 0, ira: 0, pay: -1, iraDollars: -1 }, { deferral: 0, catchUp: 0, profit: 0, afterTax: 0, ira: 0, pay: -1, iraDollars: -1 }],
      list: null, rooms: null, annualAdditions: 0, compensation: 0, mainRoth: [false, false], iraPretax: [false, false], megaOn: false,
    };
  export function soloPlanContributions(p, out) {
    for (let k = 0; k < 4; k++) { out.trad[k] = 0; out.roth[k] = 0; }
    out.employeeTrad = 0; out.employeeRoth = 0; out.planCut[0] = 0; out.planCut[1] = 0; out.iraCut[0] = 0; out.iraCut[1] = 0;
    for (let o = 0; o < 2; o++) {
      const se = p.se[o];
      if (!(se > 0)) continue;
      const C = Math.max(0, se - p.half[o]), m = p.mainPct[o], main = p.main[o] > 0, list = p.list, rooms = p.rooms;
      let base = 0, cu = 0, trad = 0, roth = 0;
      // 1. Deferrals, at most the compensation left.
      if (main) {
        const elected = m.pay >= 0 ? p.main[o] * pct(m.pay) : 0,
          b = m.pay >= 0 ? Math.min(rooms.deferral[o], C - base - cu, elected) : Math.min(rooms.deferral[o], C - base - cu) * pct(m.deferral);
        rooms.deferral[o] -= b; base += b;
        const c = m.pay >= 0 ? Math.min(rooms.catchUp[o], C - base - cu, elected - b) : Math.min(rooms.catchUp[o], C - base - cu) * pct(m.catchUp);
        rooms.catchUp[o] -= c; cu += c;
        if (p.mainRoth[o]) roth += b + c; else trad += b + c;
      }
      for (let i = 0; i < list.n; i++) {
        const it = list.items[i], s = it.stream;
        if (it.owner !== o || s.kind !== 'self' || s.contribute !== true) continue;
        const want = Math.min(rooms.deferral[o] + rooms.catchUp[o], C - base - cu) * pct(s.deferralPct),
          b = Math.min(want, rooms.deferral[o]);
        rooms.deferral[o] -= b; rooms.catchUp[o] -= want - b; base += b; cu += want - b;
        if (s.deferralType === 'roth') roth += want; else trad += want;
      }
      // 2-3. Profit sharing per source, then the one annual-additions room (catch-ups outside it).
      let n = 0, sumP = 0;
      if (C > 0) {
        if (main) {
          const r = pct(m.profit), Ci = (C * p.main[o]) / se;
          SOLO_P[n++] = Math.min((Ci * r) / (1 + r), (r * p.compensation * Ci) / C);
        }
        for (let i = 0; i < list.n; i++) {
          const it = list.items[i], s = it.stream;
          if (it.owner !== o || s.kind !== 'self' || s.contribute !== true) continue;
          const r = pct(s.profitSharingPct), Ci = (C * it.pay) / se;
          SOLO_P[n++] = Math.min((Ci * r) / (1 + r), (r * p.compensation * Ci) / C);
        }
      }
      for (let k = n; k < SOLO_P.length; k++) SOLO_P[k] = 0;
      for (let k = 0; k < n; k++) sumP += SOLO_P[k];
      let left = allocatePlanRoom(Math.max(0, Math.min(p.annualAdditions, C - sumP) - base), SOLO_P, SOLO_GOT),
        profit = 0;
      for (let k = 0; k < n; k++) profit += SOLO_GOT[k];
      trad += profit;
      // 4. After-tax money, at most the compensation left.
      let afterTax = 0;
      if (main && p.megaOn) {
        const a = Math.min(left, Math.max(0, C - profit - base - cu - afterTax)) * pct(m.afterTax);
        left -= a; afterTax += a;
      }
      for (let i = 0; i < list.n; i++) {
        const it = list.items[i], s = it.stream;
        if (it.owner !== o || s.kind !== 'self' || s.contribute !== true) continue;
        const a = Math.min(left, Math.max(0, C - profit - base - cu - afterTax)) * pct(s.afterTaxPct);
        left -= a; afterTax += a;
      }
      roth += afterTax;
      // 5. IRA: compensation is W-2 pay plus C less the traditional Solo money.
      let iraRoom = Math.max(0, Math.min(p.iraLeft[o], p.w2Comp[o] + C - trad)), ira = 0;
      if (main) { const x = m.iraDollars >= 0 ? Math.min(iraRoom, m.iraDollars) : iraRoom * pct(m.ira); iraRoom -= x; ira += x; }
      for (let i = 0; i < list.n; i++) {
        const it = list.items[i], s = it.stream;
        if (it.owner !== o || s.kind !== 'self' || s.contribute !== true) continue;
        const x = iraRoom * pct(s.personalPct);
        iraRoom -= x; ira += x;
      }
      out.trad[o * 2 + 1] = trad;
      out.roth[o * 2 + 1] = roth;
      const iraPre = p.iraPretax[o];
      if (iraPre) out.trad[o * 2] = ira; else out.roth[o * 2] = ira;
      out.employeeTrad += trad + (iraPre ? ira : 0);
      out.employeeRoth += roth + (iraPre ? 0 : ira);
      out.planCut[o] = trad; // section 404 plan money: reduces the 162(l) cap and QBI
      out.iraCut[o] = iraPre ? ira : 0; // section 219: deducted from income only
    }
    return out;
  }
  const PLAN_REQ = [0, 0],
    PLAN_GOT = [0, 0]; // allocatePlanRoom scratch: [match, profit sharing]
  export function retirementContributions(ctx, { wageA, wageB, age, ageB, singlePerson, limitFactor, streamList = NO_STREAM_LIST, streamWagesA = 0, streamWagesB = 0, seA = 0, seB = 0, seMainA = 0, seMainB = 0, halfA = 0, halfB = 0 }) {
    const L = figures(ctx).limits,
      catchupBaseA =
        age >= 60 && age <= 63
          ? L.catchUp60to63 * limitFactor
          : age >= 50
            ? L.catchUp50 * limitFactor
            : 0,
      catchupBaseB = singlePerson
        ? 0
        : ageB >= 60 && ageB <= 63
          ? L.catchUp60to63 * limitFactor
          : ageB >= 50
            ? L.catchUp50 * limitFactor
            : 0;
    const baseLimitA = L.deferral * limitFactor,
      baseLimitB = L.deferral * limitFactor;
    // A 401(k) set as a percent of pay (`k401ModeX` 'pay'): the pay times the percent, into the base limit and then, from 50, the
    // catch-up, as a payroll election runs on into it. Any other plan keeps the share of the limit, with its own catch-up share.
    const payModeA = ctx.inputs.k401ModeA === 'pay',
      payModeB = ctx.inputs.k401ModeB === 'pay',
      electedA = payModeA ? wageA * pct(ctx.inputs.k401PayPctA) : 0,
      electedB = payModeB ? wageB * pct(ctx.inputs.k401PayPctB) : 0;
    const kBaseA = payModeA ? Math.min(electedA, baseLimitA) : Math.min(wageA, baseLimitA) * pct(ctx.inputs.k401PctA),
      kBaseB = payModeB ? Math.min(electedB, baseLimitB) : Math.min(wageB, baseLimitB) * pct(ctx.inputs.k401PctB);
    const catchupRoomA = Math.max(0, Math.min(wageA - kBaseA, catchupBaseA)),
      catchupRoomB = Math.max(0, Math.min(wageB - kBaseB, catchupBaseB));
    const kCatchupA = payModeA ? Math.min(catchupRoomA, electedA - kBaseA) : catchupRoomA * pct(ctx.inputs.catchupPctA),
      kCatchupB = payModeB ? Math.min(catchupRoomB, electedB - kBaseB) : catchupRoomB * pct(ctx.inputs.catchupPctB);
    const kA = kBaseA + kCatchupA,
      kB = kBaseB + kCatchupB;
    // SECURE 2.0: catch-up contributions must be Roth once prior-year FICA
    // wages exceed ~$150k (2026-indexed); approximated here using the
    // current-year modeled wage.
    const rothCatchupThreshold = L.rothCatchUpWages * limitFactor,
      catchupTypeA = wageA > rothCatchupThreshold ? 'roth' : ctx.inputs.k401TypeA,
      catchupTypeB = wageB > rothCatchupThreshold ? 'roth' : ctx.inputs.k401TypeB;
    const iraLimitA = (L.ira + (age >= 50 ? L.iraCatchUp : 0)) * limitFactor,
      iraLimitB = singlePerson ? 0 : (L.ira + (ageB >= 50 ? L.iraCatchUp : 0)) * limitFactor;
    // The IRA limit is the pay included in gross income when that is lower (26 U.S.C. 219(b)(1)(B), 408A(c)(2)): what is left
    // after the pre-tax deferrals. A spouse's pay (219(c)) is not counted here (listed as not modeled).
    const preTaxA = (ctx.inputs.k401TypeA === 'traditional' ? kBaseA : 0) + (catchupTypeA === 'traditional' ? kCatchupA : 0),
      preTaxB = (ctx.inputs.k401TypeB === 'traditional' ? kBaseB : 0) + (catchupTypeB === 'traditional' ? kCatchupB : 0);
    // An IRA set in dollars (`iraModeX` 'dollars') is today's dollars: it rises with prices as the limit does.
    const dollarsA = ctx.inputs.iraModeA === 'dollars',
      dollarsB = ctx.inputs.iraModeB === 'dollars';
    const iraA = dollarsA ? Math.min(wageA - preTaxA, iraLimitA, ctx.inputs.iraYearlyA * limitFactor) : Math.min(wageA - preTaxA, iraLimitA) * pct(ctx.inputs.iraPctA),
      iraB = dollarsB ? Math.min(wageB - preTaxB, iraLimitB, ctx.inputs.iraYearlyB * limitFactor) : Math.min(wageB - preTaxB, iraLimitB) * pct(ctx.inputs.iraPctB);
    const traditionalContribA =
      (ctx.inputs.k401TypeA === 'traditional' ? kBaseA : 0) +
      (catchupTypeA === 'traditional' ? kCatchupA : 0) +
      (ctx.inputs.iraTypeA === 'traditional' ? iraA : 0);
    const traditionalContribB =
      (ctx.inputs.k401TypeB === 'traditional' ? kBaseB : 0) +
      (catchupTypeB === 'traditional' ? kCatchupB : 0) +
      (ctx.inputs.iraTypeB === 'traditional' ? iraB : 0);
    const traditionalContribSalary = traditionalContribA + traditionalContribB;
    // The annual-additions room (IRC 415(c)): the lesser of the limit and 100% of pay, less the deferrals; catch-ups are
    // outside it. A plan in operation fills it in this order: deferrals as elected, the match, profit sharing, then
    // after-tax (mega backdoor) money. A percentage-of-pay contribution counts pay only up to the compensation limit.
    const annualAdditionLimit = L.annualAdditions * limitFactor,
      compLimit = L.compensation * limitFactor;
    const compA = Math.min(wageA, compLimit),
      compB = Math.min(wageB, compLimit);
    PLAN_REQ[0] = compA * pct(ctx.inputs.matchA);
    PLAN_REQ[1] = compA * pct(ctx.inputs.profitSharingPctA);
    const leftA = allocatePlanRoom(Math.min(wageA, annualAdditionLimit) - kBaseA, PLAN_REQ, PLAN_GOT);
    const matchA = PLAN_GOT[0],
      profitA = PLAN_GOT[1];
    PLAN_REQ[0] = compB * pct(ctx.inputs.matchB);
    PLAN_REQ[1] = compB * pct(ctx.inputs.profitSharingPctB);
    const leftB = allocatePlanRoom(Math.min(wageB, annualAdditionLimit) - kBaseB, PLAN_REQ, PLAN_GOT);
    const matchB = PLAN_GOT[0],
      profitB = PLAN_GOT[1];
    // After-tax money is the employee's own, like the deferral and catch-up, so it comes out of pay: at most the pay left
    // after them (the room above already keeps annual additions within 100% of pay; catch-ups sit outside that room).
    const megaA = ctx.inputs.megaBackdoor ? Math.min(leftA, Math.max(0, wageA - kA)) * pct(ctx.inputs.megaPctA) : 0,
      megaB = ctx.inputs.megaBackdoor ? Math.min(leftB, Math.max(0, wageB - kB)) * pct(ctx.inputs.megaPctB) : 0;
    // Contributing W-2 streams (E1b): what the salary left of each person's limits, then the streams in list order.
    STREAM_ROOMS.deferral[0] = Math.max(0, baseLimitA - kBaseA);
    STREAM_ROOMS.deferral[1] = singlePerson ? 0 : Math.max(0, baseLimitB - kBaseB);
    STREAM_ROOMS.catchUp[0] = Math.max(0, catchupBaseA - kCatchupA);
    STREAM_ROOMS.catchUp[1] = Math.max(0, catchupBaseB - kCatchupB);
    STREAM_ROOMS.personal[0] = Math.max(0, iraLimitA - iraA);
    STREAM_ROOMS.personal[1] = Math.max(0, iraLimitB - iraB);
    STREAM_ROOMS.comp[0] = wageA + streamWagesA - preTaxA - iraA;
    STREAM_ROOMS.comp[1] = wageB + streamWagesB - preTaxB - iraB;
    STREAM_LIMITS.annualAdditions = annualAdditionLimit;
    STREAM_LIMITS.compensation = compLimit;
    STREAM_LIMITS.rothCatchUpWages = rothCatchupThreshold;
    STREAM_PRETAX[0] = ctx.inputs.iraTypeA === 'traditional'; STREAM_PRETAX[1] = ctx.inputs.iraTypeB === 'traditional';
    const sp = streamPlanContributions(streamList, STREAM_ROOMS, STREAM_LIMITS, STREAM_PRETAX, STREAM_PLAN);
    // E1c: the Solo 401(k) and IRA of self-employment, after every W-2 plan (the rooms the salary and W-2 streams left).
    let so = NO_SOLO;
    if (seA + seB > 0) {
      const P = SOLO_IN;
      P.se[0] = seA; P.se[1] = seB; P.half[0] = halfA; P.half[1] = halfB; P.main[0] = seMainA; P.main[1] = seMainB;
      P.mainPct[0].deferral = ctx.inputs.k401PctA; P.mainPct[0].catchUp = ctx.inputs.catchupPctA; P.mainPct[0].profit = ctx.inputs.profitSharingPctA;
      P.mainPct[0].afterTax = ctx.inputs.megaPctA; P.mainPct[0].ira = ctx.inputs.iraPctA;
      P.mainPct[0].pay = payModeA ? ctx.inputs.k401PayPctA : -1; P.mainPct[0].iraDollars = dollarsA ? ctx.inputs.iraYearlyA * limitFactor : -1;
      P.mainPct[1].deferral = ctx.inputs.k401PctB; P.mainPct[1].catchUp = ctx.inputs.catchupPctB; P.mainPct[1].profit = ctx.inputs.profitSharingPctB;
      P.mainPct[1].afterTax = ctx.inputs.megaPctB; P.mainPct[1].ira = ctx.inputs.iraPctB;
      P.mainPct[1].pay = payModeB ? ctx.inputs.k401PayPctB : -1; P.mainPct[1].iraDollars = dollarsB ? ctx.inputs.iraYearlyB * limitFactor : -1;
      // The W-2 pay left after the pre-tax deferrals (wageCut also holds a pre-tax IRA, taken back out) and the IRAs so far.
      P.w2Comp[0] = STREAM_ROOMS.comp[0] - (sp.wageCut[0] - sp.trad[0]) - (sp.trad[0] + sp.roth[0]);
      P.w2Comp[1] = STREAM_ROOMS.comp[1] - (sp.wageCut[1] - sp.trad[2]) - (sp.trad[2] + sp.roth[2]);
      P.iraLeft[0] = iraLimitA - iraA - (sp.trad[0] + sp.roth[0]);
      P.iraLeft[1] = iraLimitB - iraB - (sp.trad[2] + sp.roth[2]);
      P.list = streamList; P.rooms = STREAM_ROOMS;
      P.annualAdditions = annualAdditionLimit; P.compensation = compLimit;
      P.mainRoth[0] = ctx.inputs.k401TypeA === 'roth'; P.mainRoth[1] = ctx.inputs.k401TypeB === 'roth';
      P.iraPretax[0] = ctx.inputs.iraTypeA === 'traditional'; P.iraPretax[1] = ctx.inputs.iraTypeB === 'traditional'; P.megaOn = !!ctx.inputs.megaBackdoor;
      so = soloPlanContributions(P, SOLO_PLAN);
    }
    const rothContribA =
      (ctx.inputs.k401TypeA === 'roth' ? kBaseA : 0) +
      (catchupTypeA === 'roth' ? kCatchupA : 0) +
      (ctx.inputs.iraTypeA === 'roth' ? iraA : 0) +
      megaA;
    const rothContribB =
      (ctx.inputs.k401TypeB === 'roth' ? kBaseB : 0) +
      (catchupTypeB === 'roth' ? kCatchupB : 0) +
      (ctx.inputs.iraTypeB === 'roth' ? iraB : 0) +
      megaB;
    // The Solo terms are added after today's terms and only when the year has self-employment.
    const soOn = so !== NO_SOLO;
    let rothContrib = rothContribA + rothContribB + sp.employeeRoth;
    let traditionalContrib = traditionalContribSalary + sp.employeeTrad;
    if (soOn) {
      rothContrib += so.employeeRoth;
      traditionalContrib += so.employeeTrad;
    }
    // Where each dollar lands, by account (ACCOUNT_SLOTS order: IRA A, 401(k) A,
    // IRA B, 401(k) B). Employer money (match and profit sharing) always goes to the traditional 401(k);
    // mega-backdoor money goes to the Roth 401(k) (in-plan Roth conversion).
    const acct = {
      trad: [
        (ctx.inputs.iraTypeA === 'traditional' ? iraA : 0) + sp.trad[0],
        (ctx.inputs.k401TypeA === 'traditional' ? kBaseA : 0) +
          (catchupTypeA === 'traditional' ? kCatchupA : 0) +
          matchA +
          profitA + sp.trad[1],
        (ctx.inputs.iraTypeB === 'traditional' ? iraB : 0) + sp.trad[2],
        (ctx.inputs.k401TypeB === 'traditional' ? kBaseB : 0) +
          (catchupTypeB === 'traditional' ? kCatchupB : 0) +
          matchB +
          profitB + sp.trad[3],
      ],
      roth: [
        (ctx.inputs.iraTypeA === 'roth' ? iraA : 0) + sp.roth[0],
        (ctx.inputs.k401TypeA === 'roth' ? kBaseA : 0) + (catchupTypeA === 'roth' ? kCatchupA : 0) + megaA + sp.roth[1],
        (ctx.inputs.iraTypeB === 'roth' ? iraB : 0) + sp.roth[2],
        (ctx.inputs.k401TypeB === 'roth' ? kBaseB : 0) + (catchupTypeB === 'roth' ? kCatchupB : 0) + megaB + sp.roth[3],
      ],
    };
    if (soOn) {
      for (let i = 0; i < 4; i++) {
        acct.trad[i] += so.trad[i];
        acct.roth[i] += so.roth[i];
      }
    }
    return {
      traditionalContribA, traditionalContribB, traditionalContrib, rothContrib, acct,
      // IRC 219(g): a partner is covered when any plan money lands in their 401(k) slot; the IRA dollars and 219(b) limits feed the deduction.
      coveredA: acct.trad[1] + acct.roth[1] > 0, coveredB: acct.trad[3] + acct.roth[3] > 0,
      iraTradA: acct.trad[0], iraTradB: acct.trad[2], iraLimitA, iraLimitB,
      matchA, matchB, profitA, profitB, employerContrib: matchA + matchB + profitA + profitB + sp.employer,
      streamWageCutA: sp.wageCut[0], streamWageCutB: sp.wageCut[1],
      soloPlanCutA: soOn ? so.planCut[0] : 0, soloPlanCutB: soOn ? so.planCut[1] : 0, soloIraCutA: soOn ? so.iraCut[0] : 0, soloIraCutB: soOn ? so.iraCut[1] : 0,
    };
  }
