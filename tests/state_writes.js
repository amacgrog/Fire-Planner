// State-writes guard (undo-history design, "The guards"): a ratchet of the files that still write the store's `state` directly.
// A write is an assignment / update / delete / mutating call / Object.assign on `state` (or a member chain rooted at it), or a call
// of assignState, resolved by scope to an import from src/shared/core/store.js. A write inside a function passed to applyEdit or
// withTemporaryState (edits.js) is not counted; edits.js and store.js are exempt. tests/state-writes.json holds the count per file
// and only shrinks: `node tests/state_writes.js --write` rewrites it from the tree.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const espree = require('espree');
const eslintScope = require('eslint-scope');

const ROOT = path.join(__dirname, '..');
const JSON_PATH = path.join(__dirname, 'state-writes.json');
const STORE = 'src/shared/core/store.js';
const EDITS = 'src/shared/core/edits.js';
const EXEMPT = new Set([STORE, EDITS]);
const MUTATORS = new Set(['push', 'splice', 'pop', 'shift', 'unshift', 'sort', 'reverse', 'fill', 'copyWithin']);

// Count the writes of one source; `rel` is its path from the repo root (imports resolve against it).
function countWrites(code, rel) {
  const ast = espree.parse(code, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const scopeManager = eslintScope.analyze(ast, { ecmaVersion: 2022, sourceType: 'module' });
  const refOf = new Map(); // Identifier node -> resolved variable
  for (const scope of scopeManager.scopes) for (const r of scope.references) if (r.resolved) refOf.set(r.identifier, r.resolved);

  // The imported name when `id` resolves to an import from `target`, else null.
  const importedFrom = (id, target) => {
    const v = refOf.get(id);
    if (!v || v.defs.length !== 1 || v.defs[0].type !== 'ImportBinding') return null;
    const def = v.defs[0];
    if (def.node.type !== 'ImportSpecifier') return null;
    const src = def.parent.source.value;
    if (!src.startsWith('.')) return null;
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), src));
    return resolved === target ? def.node.imported.name : null;
  };
  const isStateRoot = (id) => id.type === 'Identifier' && importedFrom(id, STORE) === 'state';
  const rooted = (n) => { // the node is `state` or a member chain rooted at it
    while (n.type === 'MemberExpression') n = n.object;
    return isStateRoot(n);
  };
  const isEditCall = (n) => n.type === 'CallExpression' && n.callee.type === 'Identifier' &&
    ['applyEdit', 'withTemporaryState'].includes(importedFrom(n.callee, EDITS));

  let count = 0;
  const walk = (node, inEdit) => {
    if (!node || typeof node.type !== 'string') return;
    switch (node.type) {
      case 'AssignmentExpression': if (!inEdit && rooted(node.left)) count++; break;
      case 'UpdateExpression': if (!inEdit && rooted(node.argument)) count++; break;
      case 'UnaryExpression': if (!inEdit && node.operator === 'delete' && node.argument.type === 'MemberExpression' && rooted(node.argument)) count++; break;
      case 'CallExpression': {
        if (inEdit) break;
        const c = node.callee;
        if (c.type === 'Identifier' && importedFrom(c, STORE) === 'assignState') count++;
        else if (c.type === 'MemberExpression' && !c.computed && c.property.type === 'Identifier') {
          if (MUTATORS.has(c.property.name) && c.object.type === 'MemberExpression' && rooted(c.object)) count++;
          else if (c.property.name === 'assign' && c.object.type === 'Identifier' && c.object.name === 'Object' &&
            node.arguments[0] && rooted(node.arguments[0])) count++;
        }
        break;
      }
      default:
    }
    const edit = isEditCall(node);
    for (const key of Object.keys(node)) {
      const child = node[key];
      if (Array.isArray(child)) {
        for (const c of child) {
          // a function passed as an argument of an edit call is the edit's body
          walk(c, inEdit || (edit && key === 'arguments' && /Function/.test(c.type)));
        }
      } else if (child && typeof child.type === 'string') walk(child, inEdit);
    }
  };
  walk(ast, false);
  return count;
}

function selfTest() {
  const imp = "import { state, assignState } from '../store.js'; import { applyEdit } from '../edits.js';\n";
  const cases = [
    ['state.a = 1;', 1],
    ['state.list.push(x);', 1],
    ['delete state[k];', 1],
    ['Object.assign(state, p);', 1],
    ['assignState(x);', 1],
    ["applyEdit('L', (s) => { state.a = 1; });", 0],
    ['function f(state) { state.a = 1; }', 0],
    ['item.a = 1;', 0],
  ];
  for (const [body, want] of cases) {
    assert.strictEqual(countWrites(imp + body, 'src/shared/core/x/y.js'), want, `self-test: ${body}`);
  }
}

function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return jsFiles(full);
    return e.name.endsWith('.js') ? [full] : [];
  });
}

function scan() {
  const counts = {};
  for (const file of jsFiles(path.join(ROOT, 'src'))) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    if (EXEMPT.has(rel)) continue;
    const n = countWrites(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), rel);
    if (n > 0) counts[rel] = n;
  }
  return Object.fromEntries(Object.keys(counts).sort().map((k) => [k, counts[k]]));
}

selfTest();
const counts = scan();
if (process.argv.includes('--write')) {
  fs.writeFileSync(JSON_PATH, JSON.stringify(counts, null, 2) + '\n');
  console.log(`state_writes: wrote ${Object.keys(counts).length} files`);
} else {
  const allowed = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  const problems = [];
  for (const [f, n] of Object.entries(counts)) {
    if (!(f in allowed)) problems.push(`${f} writes state directly (${n}) and is not in tests/state-writes.json: go through applyEdit`);
    else if (n > allowed[f]) problems.push(`${f} has ${n} direct state writes, above ${allowed[f]} in tests/state-writes.json: go through applyEdit`);
    else if (n < allowed[f]) problems.push(`lower ${f} to ${n} in tests/state-writes.json`);
  }
  for (const f of Object.keys(allowed)) if (!(f in counts)) problems.push(`remove ${f} from tests/state-writes.json`);
  assert.deepStrictEqual(problems, [], 'state_writes: the direct writers of state changed');
  console.log(`state_writes OK (${Object.keys(counts).length} files)`);
}
