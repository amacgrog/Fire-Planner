// Every load path runs the save migration (bond reserve Step 6): each normalizeState( call under src/ (a stored state becoming
// the plan or being simulated) passes an options object literal with `save: true`, so a save that lacks the bond reserve keys
// reads them at their pre-Step 6 values (src/us/core/inputs/bond-defaults-migration.js), or it is on EXCEPTIONS below (keyed by
// file and the call's source text, each with its reason). Left out, an old save would silently open with the new defaults and
// its stored plan would go stale. The files are parsed with espree, so comments (a trailing `// ... normalizeState(null)` as in
// store.js) and strings are never calls; the declarations and `window.__test_normalizeState = normalizeState` are not calls
// either. A stale exception (one that matches no call) fails, and so does a change in the number of checked calls (CHECKED).
// So that an aliased or indirect call cannot bypass the scan, an import or export that renames normalizeState fails, and so does
// normalizeState used as a bare value (passed as a callback, stored, shorthand in an object) other than BARE_VALUE_OK.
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
const EXAMPLE = 'the example household, a patch in this repository and not a save';
const EXCEPTIONS = [
  { file: 'src/us/ui/plans/example-household.js', call: 'normalizeState(JSON.parse(JSON.stringify(patch)))', reason: EXAMPLE },
  { file: 'src/canada/ui/plans/example-household.js', call: 'normalizeState({ ...JSON.parse(JSON.stringify(defaults)), propertyTax: 3500, homeInsurance: 1600, maintenance: 1700 })', reason: EXAMPLE },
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
// The one known bare-value use: the US test hook (a test calls it with bare patches, like the hooks in EXCEPTIONS).
const BARE_VALUE_OK = [{ file: 'src/us/ui/install-test-hooks.js', text: 'window.__test_normalizeState = normalizeState' }];

const isNormalizeCall = (n) =>
  n.type === 'CallExpression' &&
  ((n.callee.type === 'Identifier' && n.callee.name === 'normalizeState') ||
    (n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.property.name === 'normalizeState'));
const passesSave = (n) =>
  n.arguments[1]?.type === 'ObjectExpression' &&
  n.arguments[1].properties.some(
    (p) => p.type === 'Property' && !p.computed && (p.key.name === 'save' || p.key.value === 'save') && p.value.type === 'Literal' && p.value.value === true
  );
// visit(node, parent, key): `key` is the parent's property holding the node.
function walk(node, visit, parent = null, pkey = null) {
  if (!node || typeof node.type !== 'string') return;
  visit(node, parent, pkey);
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue;
    const v = node[key];
    if (Array.isArray(v)) v.forEach((x) => x && typeof x === 'object' && walk(x, visit, node, key));
    else if (v && typeof v === 'object' && typeof v.type === 'string') walk(v, visit, node, key);
  }
}
const NAME = 'normalizeState';
const nameOf = (id) => (id ? (id.type === 'Identifier' ? id.name : id.value) : undefined);
// A problem with an identifier `normalizeState` that is not a call's callee: a renaming import or export, or a bare value.
function identifierProblem(n, parent, key, text) {
  if (parent.type === 'ImportSpecifier' || parent.type === 'ExportSpecifier') {
    const a = nameOf(parent.type === 'ImportSpecifier' ? parent.imported : parent.local),
      b = nameOf(parent.type === 'ImportSpecifier' ? parent.local : parent.exported);
    return a === b ? null : `renames ${NAME} (${a} as ${b}): an aliased call would bypass the scan`;
  }
  if (parent.type === 'CallExpression' && key === 'callee') return null;
  if ((parent.type === 'FunctionDeclaration' || parent.type === 'FunctionExpression') && key === 'id') return null;
  if (parent.type === 'MemberExpression' && key === 'property' && !parent.computed) return null; // x.normalizeState: the call check sees a call
  if ((parent.type === 'Property' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') && key === 'key' && !parent.shorthand) return null;
  if (parent.type === 'AssignmentExpression' && key === 'right') {
    const whole = text.slice(parent.range[0], parent.range[1]).replace(/\s+/g, ' ');
    const ok = BARE_VALUE_OK.findIndex((e) => e.text === whole);
    if (ok >= 0) return { ok };
  }
  return `${NAME} used as a bare value (an indirect call would bypass the scan; call it directly)`;
}

const bad = [];
const used = new Set();
const bareUsed = new Set();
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
  walk(ast, (n, parent, key) => {
    if (n.type === 'Identifier' && n.name === NAME && parent) {
      const p = identifierProblem(n, parent, key, text);
      if (p && typeof p === 'object') {
        if (BARE_VALUE_OK[p.ok].file === name) bareUsed.add(p.ok);
        else bad.push(`${name}:${n.loc.start.line}: ${NAME} used as a bare value (an indirect call would bypass the scan; call it directly)`);
      } else if (p) bad.push(`${name}:${n.loc.start.line}: ${p}`);
    }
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
BARE_VALUE_OK.forEach((e, i) => {
  if (!bareUsed.has(i)) bad.push(`stale bare-value exception: ${e.file}: ${e.text} not found (remove it)`);
});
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
