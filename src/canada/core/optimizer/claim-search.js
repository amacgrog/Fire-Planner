// The Canada CPP and OAS start-age search: which start ages can vary, every pair of ages for each partner, a couple's two CPP ages against each other, and the best found

import { balanceValueOf } from '../../../shared/core/format/display-value.js';
import { cppStartAgeMax } from '../income/cpp-oas.js';
import { measureInputs, planBeats } from './plan-search.js';

  // The end ages of the longevity line (a single person's plan).
  export const CLAIM_END_AGES = [80, 85, 90, 95];
  const MIN_AGE = { cpp: 60, oas: 65 };
  const lastAge = (inputs, kind) => (kind === 'cpp' ? cppStartAgeMax(inputs) : 70);
  const KEYS = {
    A: { cpp: ['cppMonthlyA', 'cppStartAgeA', 'cppBenefitBasisA'], oas: ['oasMonthlyA', 'oasStartAgeA', 'oasBenefitBasisA'] },
    B: { cpp: ['cppMonthlyB', 'cppStartAgeB', 'cppBenefitBasisB'], oas: ['oasMonthlyB', 'oasStartAgeB', 'oasBenefitBasisB'] },
  };

  // One pension of one partner: { kind, key, current, fixed, ages }. `fixed` says why its age is not compared: 'none' (no amount),
  // 'collecting' (it started before the current age), 'atClaim' (the amount is paid as entered whatever the age), else null.
  function axisOf(inputs, p, kind) {
    const [amount, key, basis] = KEYS[p][kind],
      age = p === 'A' ? inputs.ageA : inputs.ageB,
      current = inputs[key],
      fixed = !(inputs[amount] > 0) ? 'none' : current < age ? 'collecting' : inputs[basis] !== 'at65' ? 'atClaim' : null,
      ages = [];
    if (fixed === null) for (let a = Math.max(MIN_AGE[kind], Math.ceil(age)); a <= lastAge(inputs, kind); a++) ages.push(a);
    return { kind, key, current, fixed: fixed === null && ages.length === 0 ? 'collecting' : fixed, ages };
  }
  // The partners' pensions, before any run.
  export function claimAxes(inputs) {
    return (inputs.singlePerson ? ['A'] : ['A', 'B']).map((p) => ({ p, cpp: axisOf(inputs, p, 'cpp'), oas: axisOf(inputs, p, 'oas') }));
  }
  // 'none' (nothing left to start: the card hides), 'atClaim' (every pension left is paid as entered), 'nothing' (one age left), else 'ok'.
  export function claimStatus(axes) {
    const all = axes.flatMap((x) => [x.cpp, x.oas]).filter((a) => a.fixed !== 'none' && a.fixed !== 'collecting');
    if (all.length === 0) return 'none';
    const varied = all.filter((a) => a.fixed === null);
    if (varied.length === 0) return 'atClaim';
    return varied.some((a) => a.ages.length > 1 || a.ages[0] !== a.current) ? 'ok' : 'nothing';
  }

  // claimSearchSteps(inputs, contextFor): yields after every run; returns plain data (no runs kept). A partner's grid is every CPP age by
  // every OAS age left to them. For a couple the two grids are searched in turn, each with the other partner at the best found, until
  // neither moves, from today's ages and again from the latest ones. Then `pair`: every CPP age of one by every CPP age of the other, at the best OAS
  // ages; a cell that ranks above the best starts one more search. So no cell shown beats the best, but not all four ages are tried together. Ranked by planBeats, today's ages setting the least spending;
  // today's ages win a tie, then the earlier ages.
  export function* claimSearchSteps(inputs, contextFor) {
    const axes = claimAxes(inputs),
      status = claimStatus(axes);
    if (status !== 'ok') return { status, axes };
    let runs = 0;
    const seen = new Map();
    const run = function* (ages, lifeA) {
      const id = JSON.stringify([ages, lifeA]);
      if (seen.has(id)) return seen.get(id);
      const v = { ...inputs, ...ages };
      if (lifeA !== null) v.lifeExpectancyA = lifeA;
      const { sim, ...m } = measureInputs(contextFor, v);
      m.today = balanceValueOf('real', inputs.inflation, m.value, sim.rows[sim.rows.length - 1]);
      runs++;
      seen.set(id, m);
      yield 'run';
      return m;
    };
    const agesOf = (a) => (a.fixed === null ? a.ages : [a.current]);
    // Partner x's cells with the other pensions at `ages`, the earlier ages first.
    const cellsOf = (x) => {
      const out = [];
      for (const oas of agesOf(x.oas)) for (const cpp of agesOf(x.cpp)) out.push({ cpp, oas });
      return out.sort((a, b) => a.cpp + a.oas - b.cpp - b.oas || a.cpp - b.cpp);
    };
    const at = (x, c) => ({ ...(x.cpp.fixed === null ? { [x.cpp.key]: c.cpp } : null), ...(x.oas.fixed === null ? { [x.oas.key]: c.oas } : null) });
    const current = {};
    for (const x of axes) Object.assign(current, at(x, { cpp: x.cpp.current, oas: x.oas.current }));
    const climb = function* (from, lifeA) {
      const floor = (yield* run(current, lifeA)).spend;
      let ages = from,
        m = yield* run(from, lifeA);
      for (let round = 0; round < 4; round++) {
        const before = ages;
        for (const x of axes)
          for (const c of cellsOf(x)) {
            const next = { ...ages, ...at(x, c) },
              n = yield* run(next, lifeA);
            if (planBeats(n, m, floor)) [ages, m] = [next, n];
          }
        if (ages === before || axes.length === 1) break;
      }
      return { ages, m };
    };
    const now = yield* run(current, null);
    let best = yield* climb(current, null);
    if (axes.length > 1) {
      const late = Object.fromEntries(Object.keys(current).map((k) => [k, lastAge(inputs, k.startsWith('cpp') ? 'cpp' : 'oas')])),
        other = yield* climb(late, null);
      if (planBeats(other.m, best.m, now.spend)) best = other;
    }
    // Both CPP ages, where both can move. Each round ranks strictly higher, and five are the most; the last takes its best cell as it is.
    let pair = null;
    if (axes.length > 1 && axes.every((x) => x.cpp.fixed === null && x.cpp.ages.length > 1)) {
      const [x, y] = axes;
      for (let round = 0; round < 5; round++) {
        const cells = [];
        let top = null;
        for (const a of x.cpp.ages)
          for (const b of y.cpp.ages) {
            const ages = { ...best.ages, [x.cpp.key]: a, [y.cpp.key]: b },
              m = yield* run(ages, null);
            cells.push({ a, b, m });
            if (planBeats(m, (top ?? best).m, now.spend)) top = { ages, m };
          }
        pair = { oasA: x.oas.fixed === null ? best.ages[x.oas.key] : null, oasB: y.oas.fixed === null ? best.ages[y.oas.key] : null, cells };
        if (top === null) break;
        best = round < 4 ? yield* climb(top.ages, null) : top;
      }
    }
    // The grids shown: each partner's, the other at the best.
    const grids = [];
    for (const x of axes) {
      const cells = [];
      for (const c of cellsOf(x)) cells.push({ ...c, m: yield* run({ ...best.ages, ...at(x, c) }, null) });
      grids.push({ p: x.p, cells });
    }
    let longevity = null;
    if (axes.length === 1) {
      longevity = [];
      for (const endAge of CLAIM_END_AGES) if (endAge > inputs.ageA) longevity.push({ endAge, ages: (yield* climb(current, endAge === inputs.lifeExpectancyA ? null : endAge)).ages });
    }
    return { status, axes, current, now, best: { ages: best.ages, m: best.m, isCurrent: !planBeats(best.m, now, now.spend) }, gain: best.m.today - now.today, pair, grids, longevity, runs };
  }
