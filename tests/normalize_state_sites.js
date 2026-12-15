// Every load path runs the save migration (bond reserve Step 6): each normalizeState( call under src/ (a stored state becoming
// the plan or being simulated) passes an options object literal with `save: true`, so a save that lacks the bond reserve keys
// reads them at their pre-Step 6 values (src/us/core/inputs/bond-defaults-migration.js), or it is on EXCEPTIONS below (keyed by
// file and the call's source text, each with its reason). Left out, an old save would silently open with the new defaults and
// its stored plan would go stale. The files are parsed with espree, so comments (a trailing `// ... normalizeState(null)` as in
// store.js) and strings are never calls; the declarations and `window.__test_normalizeState = normalizeState` are not calls
// either. A stale exception (one that matches no call) fails, and so does a change in the number of checked calls (CHECKED).
const fs = require('fs');
const path = require('path');
const espree = require('espree');

const ROOT = path.join(__dirname, '..');
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
function allFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? allFiles(full) : full.endsWith('.js') ? [full] : [];
  });
}

const NEW_PLAN = 'normalizeState(null): a new plan from the defaults, not a save';
const TEST_HOOK = 'a test hook: bare patches, not saves';
const CURRENT = 'the current state, already normalized and migrated when it was loaded';
const CURRENT_PATCH = 'the current state with a patch, already normalized and migrated when it was loaded';
const EXCEPTIONS = [
  { file: 'src/us/main.js', call: 'normalizeState(null)', reason: NEW_PLAN },
  { file: 'src/canada/main.js', call: 'normalizeState(null)', reason: NEW_PLAN },
  { file: 'src/shared/ui/install-test-hooks.js', call: 'normalizeState(raw)', reason: TEST_HOOK },
  { file: 'src/us/ui/install-test-hooks.js', call: 'normalizeState(raw)', reason: TEST_HOOK },
  { file: 'src/shared/ui/plans/move-preview.js', call: 'normalizeState({ ...cloneState(state), ...cloneState(patch) })', reason: CURRENT },
  { file: 'src/shared/ui/plans/market-scenario-mode.js', call: 'normalizeState({ ...cloneState(state), marketScenario: ms })', reason: CURRENT },
  { file: 'src/shared/ui/results/guidance-answers.js', call: 'normalizeState({ ...cloneState(s), ...cloneState(c.patch) })', reason: CURRENT_PATCH },
  { file: 'src/us/ui/results/country-answers.js', call: 'normalizeState({ ...cloneState(s), rothConvEnabled: !s.rothConvEnabled })', reason: CURRENT_PATCH },
  { file: 'src/us/ui/results/plan-optimizer.js', call: 'normalizeState(s)', reason: CURRENT_PATCH },
  { file: 'src/us/ui/results/plan-optimizer.js', call: 'normalizeState(state)', reason: CURRENT_PATCH },
];
// The load paths that pass `save: true`: saved-plan.js (boot), scenarios.js (Load and the file import), scenario-comparison.js
// (two). A call the scan stops seeing, or a new one, changes the count: review it and update CHECKED.
const CHECKED = 5;

const isNormalizeCall = (n) =>
  n.type === 'CallExpression' &&
  ((n.callee.type === 'Identifier' && n.callee.name === 'normalizeState') ||
    (n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.property.name === 'normalizeState'));
const passesSave = (n) =>
  n.arguments[1]?.type === 'ObjectExpression' &&
  n.arguments[1].properties.some(
    (p) => p.type === 'Property' && !p.computed && (p.key.name === 'save' || p.key.value === 'save') && p.value.type === 'Literal' && p.value.value === true
  );
function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue;
    const v = node[key];
    if (Array.isArray(v)) v.forEach((x) => x && typeof x === 'object' && walk(x, visit));
    else if (v && typeof v === 'object' && typeof v.type === 'string') walk(v, visit);
  }
}

const bad = [];
const used = new Set();
let checked = 0,
  files = 0;
for (const f of allFiles(path.join(ROOT, 'src'))) {
  files++;
  const name = rel(f),
    text = fs.readFileSync(f, 'utf8');
  if (!text.includes('normalizeState')) continue;
  let ast;
  try {
    ast = espree.parse(text, { ecmaVersion: 'latest', sourceType: 'module', loc: true, range: true });
  } catch (e) {
    bad.push(`${name}: does not parse (${e.message})`);
    continue;
  }
  walk(ast, (n) => {
    if (!isNormalizeCall(n)) return;
    const call = text.slice(n.range[0], n.range[1]).replace(/\s+/g, ' ');
    const at = `${name}:${n.loc.start.line}`;
    const ex = EXCEPTIONS.findIndex((e) => e.file === name && e.call === call);
    if (ex >= 0) {
      if (used.has(ex)) bad.push(`${at}: ${call} matches an exception already used (one entry per call)`);
      used.add(ex);
      return;
    }
    if (passesSave(n)) checked++;
    else bad.push(`${at}: ${call} has no { save: true } (a load path runs the save migration; else add it to EXCEPTIONS with its reason)`);
  });
}
EXCEPTIONS.forEach((e, i) => {
  if (!used.has(i)) bad.push(`stale exception: ${e.file}: ${e.call} matches no call (remove it)`);
});
if (checked !== CHECKED) bad.push(`${checked} normalizeState calls with { save: true }, ${CHECKED} expected (review the change and update CHECKED)`);
if (!files) bad.push('no files under src/');
if (bad.length) {
  console.error(bad.join('\n'));
  console.error(`normalize_state_sites FAILED (${bad.length})`);
  process.exit(1);
}
console.log(`normalize_state_sites OK (${checked} load paths pass { save: true }, ${EXCEPTIONS.length} exceptions)`);
