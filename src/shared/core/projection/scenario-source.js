// The market-scenario year source: custom crashes, an inflation spell or a real-history window laid over the plan's rates

import { pct } from '../format/numbers.js';
import { HIST } from './historical-data.js';
import { planLastAge } from '../inputs/plan-last-age.js';

  // Same contract as historicalYearSource, but it has no `startYear`, so runProjection treats the run as non-historical.
  // `inputs.marketScenario` is already normalized (percent units). `taxFactors` is the caller's fresh array.
  // Each year is computed directly from the plan year; the only running state is the inflation factor, which follows
  // the standard pow until the first year whose inflation differs from the plan's, then a running product.
  function crashLevel(c, t) {
    const D = pct(c.drop),
      F = c.fallYears,
      N = c.recoverYears,
      R = pct(c.recoverPct),
      t0 = c.t0;
    if (t < t0) return 1;
    if (t < t0 + F) return Math.pow(1 - D, (t - t0 + 1) / F);
    const qEnd = 1 - D * (1 - R);
    // the last recovery year (and every year after) is qEnd itself, never the pow form's rounded value
    if (t < t0 + F + N - 1) return (1 - D) * Math.pow(qEnd / (1 - D), (t - t0 - F + 1) / N);
    return qEnd;
  }
  function byCrashOrder(a, b) {
    return (
      a.age - b.age || a.drop - b.drop || a.fallYears - b.fallYears || a.recoverPct - b.recoverPct || a.recoverYears - b.recoverYears
    );
  }
  export function scenarioYearSource(inputs, taxFactors) {
    const r = pct(inputs.returnRate),
      planInfl = pct(inputs.inflation),
      planBond = pct(inputs.bondReturn),
      sc = inputs.marketScenario,
      isCrash = sc.kind === 'crash',
      isSpell = sc.kind === 'inflation',
      isHistory = sc.kind === 'history';
    let listed = null,
      sorted = null,
      histT0 = 0,
      spellT0 = 0;
    if (isCrash) {
      listed = sc.crashes.map((c) => ({ ...c, t0: Math.max(0, Math.round(c.age - inputs.ageA)) }));
      sorted = listed.slice().sort(byCrashOrder);
    } else if (isSpell) {
      spellT0 = Math.max(0, Math.round(sc.spell.age - inputs.ageA));
    } else if (isHistory) {
      histT0 = Math.round(sc.history.atAge - inputs.ageA);
    }
    let cumFactor = 1,
      offPlan = false,
      yearInflation = planInfl;
    return {
      inflation: planInfl,
      pathFactor: true,
      yearInputs(year) {
        let stock = r,
          infl = planInfl,
          bond = planBond,
          yld = planBond;
        if (isCrash) {
          let qNow = 1,
            qPrev = 1;
          for (let i = 0; i < sorted.length; i++) {
            qNow *= crashLevel(sorted[i], year);
            qPrev *= crashLevel(sorted[i], year - 1);
          }
          if (qNow !== qPrev) stock = ((1 + r) * qNow) / qPrev - 1;
          for (let i = 0; i < listed.length; i++) {
            const c = listed[i];
            if (year >= c.t0 && year < c.t0 + c.fallYears) {
              infl = pct(c.inflation);
              bond = pct(c.bondReturn);
            }
          }
        } else if (isSpell) {
          // the spell's years take its inflation and bond return, and its stock return when it has one (the yield stays the plan's)
          const sp = sc.spell;
          if (year >= spellT0 && year < spellT0 + sp.years) {
            infl = pct(sp.inflation);
            bond = pct(sp.bondReturn);
            if (sp.stockReturn !== null) stock = pct(sp.stockReturn);
          }
        } else if (isHistory) {
          const h = sc.history,
            i = sc.history.startYear - HIST[0][0] + (year - histT0);
          if (year >= histT0 && i >= 0 && i < HIST.length && (h.endAge === null || inputs.ageA + year < h.endAge)) {
            const row = HIST[i];
            stock = row[1] / 100;
            infl = row[2] / 100;
            bond = row[3] / 100;
            yld = row[4] != null ? row[4] / 100 : Math.max(0, bond);
          }
        }
        const factor = offPlan ? cumFactor : Math.pow(1 + planInfl, year);
        if (!offPlan && infl !== planInfl) {
          offPlan = true;
          cumFactor = factor;
        }
        yearInflation = infl;
        taxFactors[year] = factor;
        return { stockReturn: stock, bondReturn: bond, bondYield: yld, factor, limitFactor: factor, yearInflation: infl };
      },
      endOfYear() {
        if (offPlan) cumFactor *= 1 + yearInflation;
      },
    };
  }

  // The scenario's tax-index factor for years 0..255, from a fresh source (the same values a scenario run records).
  // `inputs.marketScenario` must be set. Pricing code that runs outside the scenario run uses it (pricingContextFor).
  export function scenarioFactorPath(inputs) {
    const path = [],
      src = scenarioYearSource(inputs, path);
    for (let y = 0; y < 256; y++) {
      src.yearInputs(y);
      src.endOfYear();
    }
    return path;
  }

  // The price level of the plan and of the scenario, both 1 at age ageA: indexes 0..P, as scenarioMarketPath. plan[t] is the plan's
  // pow, scenario[t] the factor a fresh source gives year t. `inputs.marketScenario` must be set. The card's preview of a spell reads it.
  export function scenarioPricePath(inputs) {
    const P = planLastAge(inputs) - inputs.ageA,
      planInfl = pct(inputs.inflation),
      src = scenarioYearSource(inputs, []),
      ages = [],
      plan = [],
      scenario = [];
    for (let t = 0; t <= P; t++) {
      const y = src.yearInputs(t);
      src.endOfYear();
      ages.push(inputs.ageA + t);
      plan.push(Math.pow(1 + planInfl, t));
      scenario.push(y.factor);
    }
    return { ages, plan, scenario };
  }

  // The stock index of the plan's line and of the scenario, both starting at 1 at age ageA: indexes 0..P, P = the plan's last age
  // minus ageA. plan[t+1] = plan[t] * (1 + r); scenario[t+1] = scenario[t] * (1 + the scenario's stock return of year t).
  // `inputs.marketScenario` must be set. The card's chart and preview read it.
  export function scenarioMarketPath(inputs) {
    const P = planLastAge(inputs) - inputs.ageA,
      r = pct(inputs.returnRate),
      src = scenarioYearSource(inputs, []),
      ages = [inputs.ageA],
      plan = [1],
      scenario = [1];
    for (let t = 0; t < P; t++) {
      const y = src.yearInputs(t);
      src.endOfYear();
      ages.push(inputs.ageA + t + 1);
      plan.push(plan[t] * (1 + r));
      scenario.push(scenario[t] * (1 + y.stockReturn));
    }
    return { ages, plan, scenario };
  }
