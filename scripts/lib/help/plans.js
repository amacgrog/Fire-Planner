// The example plans of the strategy pages: whole projections run by the planner's own engine when the help is built. Every sentence about
// their results is a claim with its own test, so a claim that stops being true fails the build's check instead of misleading a reader.
const { usd } = require('./figures');

function summarize(e, run) {
  const { inputs, sim } = run, rows = sim.rows;
  const retired = rows.filter((r) => !r.working);
  const real = (r, v) => e.displayValueOf('real', inputs.inflation, v, r.year);
  const balance = (v, r) => e.balanceValueOf('real', inputs.inflation, v, r);
  const total = (list, f) => list.reduce((t, r) => t + real(r, f(r)), 0);
  const last = rows.at(-1);
  return {
    inputs, sim, rows, retired, last,
    at: (age) => rows.find((r) => r.age === age),
    real, total, balance,
    // A row's `tax` already holds the 10% early-withdrawal tax and the payroll tax.
    tax: total(rows, (r) => r.tax),
    retiredTax: total(retired, (r) => r.tax),
    penalty: total(rows, (r) => r.earlyPenalty ?? 0),
    healthcare: total(retired, (r) => r.healthcare),
    converted: total(rows, (r) => r.conversionAmount ?? 0),
    ss: total(rows, (r) => r.ss),
    end: balance(last.total, last),
    endInvestable: balance(last.investable, last),
    endAfterTax: balance(e.afterTaxEndValueUS(run.ctx, sim), last),
    lasts: sim.depletedAge === null || sim.depletedAge === undefined,
    depletedAge: sim.depletedAge ?? null,
    history: run.cycles ? { lasted: run.cycles.filter((c) => !c.depletedAge).length, of: run.cycles.length, cycles: run.cycles } : null,
  };
}
const k = (n) => (n < 0 ? '−' : '') + usd(Math.round(Math.abs(n) / 1000) * 1000);

function runPlans(list, e) {
  const byId = new Map(), problems = [], cache = new Map();
  const go = (patch, history) => {
    const key = JSON.stringify([patch, history]);
    if (!cache.has(key)) cache.set(key, summarize(e, e.runPlan(patch, { history })));
    return cache.get(key);
  };
  for (const p of list) {
    if (byId.has(p.id)) problems.push(`two example plans are called ${p.id}`);
    const runs = p.variants.map((v) => go({ ...p.base, ...v.patch }, p.history === true));
    const claims = (p.claims ?? []).map((c, i) => {
      if (!c.holds(runs)) problems.push(`example plan ${p.id}: claim ${i + 1} no longer holds: ${c.text(runs, k)}`);
      return c.text(runs, k);
    });
    byId.set(p.id, {
      runs, claims, who: typeof p.who === 'function' ? p.who(runs, k) : p.who,
      basis: p.basis ?? "Amounts are in today's dollars, rounded to the nearest $1,000.",
      head: ['', ...p.variants.map((v) => v.label)],
      rows: p.rows.map((r) => [r.label, ...runs.map((x) => { const v = r.get(x); return typeof v === 'number' ? k(v) : v; })]),
    });
  }
  return { byId, problems };
}

module.exports = { runPlans, summarize, k };
