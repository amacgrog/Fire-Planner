// The worked examples: the hand side (typed in docs/help/examples/, never computed by the planner) and the planner's side (run here).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// "24800 * 0.10" and the like: numbers, + - * / ( ) and min / max / round, evaluated to check the typed value of the step.
function evaluate(calc) {
  const plain = calc.replace(/\b(min|max|round|floor|ceil)\b/g, 'Math.$1');
  if (!/^[\d\s.+\-*/(),]*$/.test(plain.replace(/Math\.(min|max|round|floor|ceil)/g, ''))) throw new Error(`not plain arithmetic: ${calc}`);
  return vm.runInNewContext(plain, { Math });
}

function readExamples(dir) {
  const all = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !f.startsWith('plans')).sort().flatMap((f) => require(path.join(dir, f)));
  const byId = new Map();
  for (const ex of all) {
    if (byId.has(ex.id)) throw new Error(`two worked examples are called ${ex.id}`);
    byId.set(ex.id, ex);
  }
  return byId;
}

const isMoney = (unit) => (unit ?? '$') === '$';
function show(value, unit = '$', digits) {
  if (typeof value === 'string') return value;
  const sign = value < 0 ? '−' : '', n = Math.abs(value);
  const d = digits ?? (isMoney(unit) ? (Math.abs(n - Math.round(n)) < 0.005 ? 0 : 2) : Math.min(6, (String(+n.toFixed(6)).split('.')[1] ?? '').length));
  const body = unit === 'year' ? String(n) : n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  return sign + (isMoney(unit) ? `$${body}` : unit === '%' ? `${body}%` : unit && unit !== 'year' ? `${body} ${unit}` : body);
}

// Both sides of an example, with every problem found: a step whose arithmetic is off, or a result apart from the planner's.
function runExample(ex, engine) {
  const problems = [];
  for (const s of ex.steps) {
    if (s.calc === undefined) continue;
    const got = evaluate(s.calc), tol = s.tolerance ?? 0.00501;
    if (Math.abs(got - s.value) > tol) problems.push(`${ex.id}: "${s.text}" says ${s.value}, its arithmetic gives ${got}`);
  }
  const results = ex.results.map((r) => {
    const planner = r.planner(engine), tol = r.tolerance ?? 0.00501;
    const same = typeof r.hand === 'string' ? r.hand === planner : Math.abs(planner - r.hand) <= tol;
    if (!same) problems.push(`${ex.id}: ${r.label}: by hand ${r.hand}, the planner ${planner}`);
    return { ...r, planner, difference: typeof r.hand === 'string' ? '' : planner - r.hand };
  });
  return { ex, results, problems };
}

module.exports = { evaluate, readExamples, runExample, show };
