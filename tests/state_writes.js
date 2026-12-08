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

// One ecmaVersion for both parsers: eslint-scope rejects 'latest', so use the number (2022 covers every syntax in src/).
const ECMA = 2022;
// Hard failure: a way of reaching the store's state that this scan cannot follow.
const hard = (rel, what) => new Error(`${rel}: ${what} of ${STORE}; import { state, assignState } by name so the guard can see the writes`);

// Count the writes of one source; `rel` is its path from the repo root (imports resolve against it).
function countWrites(code, rel) {
  const ast = espree.parse(code, { ecmaVersion: ECMA, sourceType: 'module', range: true });
  const scopeManager = eslintScope.analyze(ast, { ecmaVersion: ECMA, sourceType: 'module' });
  const refOf = new Map(); // Identifier node -> resolved variable
  for (const scope of scopeManager.scopes) for (const r of scope.references) if (r.resolved) refOf.set(r.identifier, r.resolved);

  const resolveSource = (src) => (typeof src === 'string' && src.startsWith('.')
    ? path.posix.normalize(path.posix.join(path.posix.dirname(rel), src)) : null);
  // The imported name when `id` resolves to an import from `target`, else null.
  const importedFrom = (id, target) => {
    const v = refOf.get(id);
    if (!v || v.defs.length !== 1 || v.defs[0].type !== 'ImportBinding') return null;
    const def = v.defs[0];
    if (def.node.type !== 'ImportSpecifier') return null;
    return resolveSource(def.parent.source.value) === target ? def.node.imported.name : null;
  };
  const isStateRoot = (id) => id.type === 'Identifier' && importedFrom(id, STORE) === 'state';
  const rooted = (n) => { // the node is `state` or a chain of members and calls rooted at it
    for (;;) {
      if (n.type === 'MemberExpression') n = n.object;
      else if (n.type === 'CallExpression') n = n.callee;
      else if (n.type === 'ChainExpression') n = n.expression;
      else break;
    }
    return isStateRoot(n);
  };
  const isEditCall = (n) => n.type === 'CallExpression' && n.callee.type === 'Identifier' &&
    ['applyEdit', 'withTemporaryState'].includes(importedFrom(n.callee, EDITS));
  // Count the assignment targets under `t` (a member chain or a destructuring pattern) that are rooted at state.
  const targets = (t) => {
    if (!t) return 0;
    switch (t.type) {
      case 'ObjectPattern': return t.properties.reduce((n, p) => n + targets(p.type === 'Property' ? p.value : p), 0);
      case 'ArrayPattern': return t.elements.reduce((n, e) => n + targets(e), 0);
      case 'AssignmentPattern': return targets(t.left);
      case 'RestElement': return targets(t.argument);
      case 'MemberExpression': return rooted(t) ? 1 : 0;
      default: return 0;
    }
  };
  const mutatorName = (c) => (c.computed ? (c.property.type === 'Literal' ? c.property.value : null) : c.property.name);

  let count = 0;
  const walk = (node, inEdit) => {
    if (!node || typeof node.type !== 'string') return;
    switch (node.type) {
      case 'ImportDeclaration':
        if (resolveSource(node.source.value) === STORE && node.specifiers.some((x) => x.type !== 'ImportSpecifier')) throw hard(rel, 'namespace or default import');
        break;
      case 'ExportAllDeclaration':
        if (resolveSource(node.source.value) === STORE) throw hard(rel, 'export * from');
        break;
      case 'ExportNamedDeclaration':
        if (node.source && resolveSource(node.source.value) === STORE && node.specifiers.some((x) => ['state', 'assignState'].includes(x.local.name))) throw hard(rel, 're-export');
        if (!node.source) for (const x of node.specifiers) if (x.local.type === 'Identifier' && ['state', 'assignState'].includes(importedFrom(x.local, STORE))) throw hard(rel, 're-export');
        break;
      case 'ImportExpression':
        if (node.source.type === 'Literal' && resolveSource(node.source.value) === STORE) throw hard(rel, 'dynamic import');
        break;
      case 'AssignmentExpression': if (!inEdit) count += targets(node.left); break;
      case 'ForInStatement': case 'ForOfStatement': if (!inEdit) count += targets(node.left); break;
      case 'UpdateExpression': if (!inEdit && rooted(node.argument)) count++; break;
      case 'UnaryExpression': if (!inEdit && node.operator === 'delete' && rooted(node.argument)) count++; break;
      case 'CallExpression': {
        if (inEdit) break;
        const c = node.callee;
        if (c.type === 'Identifier' && importedFrom(c, STORE) === 'assignState') count++;
        else if (c.type === 'MemberExpression') {
          const name = mutatorName(c);
          if (MUTATORS.has(name) && rooted(c.object)) count++;
          else if (name === 'assign' && c.object.type === 'Identifier' && c.object.name === 'Object' &&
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
    ['[state.a] = arr;', 1],
    ['({ x: state.b } = o);', 1],
    ['[{ a: [...state.c] }] = o;', 1],
    ['[state.d = 1] = o;', 1],
    ['for (state.x of arr) {}', 1],
    ['for (state.x in o) {}', 1],
    ["state.list['push'](x);", 1],
    ['state.list.find(f).x = 1;', 1],
    ['state.list.find(f).arr.push(1);', 1],
    ['state[k] = v;', 1],
    ['state.a += 1;', 1],
    ['state.a.b.push(x);', 1],
    ['const o = {}; o.a = 1; for (const k of state.list) {}', 0],
    ["import { state as s } from '../store.js'; s.a = 1;", 1],
    ['function applyEdit(f) {} applyEdit(() => { state.a = 1; });', 1],
    ["applyEdit('L', state.a = 1);", 1],
  ];
  for (const [body, want] of cases) {
    // an import line of the same name twice would be a redeclaration, so the aliased case brings its own imports
    const src = body.startsWith('import ') ? body : imp + body;
    const text = body.startsWith('function applyEdit') ? imp.replace(" import { applyEdit } from '../edits.js';", '') + body : src;
    assert.strictEqual(countWrites(text, 'src/shared/core/x/y.js'), want, `self-test: ${body}`);
  }
  for (const body of [
    "import * as store from '../store.js';",
    "export { state } from '../store.js';",
    "export * from '../store.js';",
    "import { state } from '../store.js'; export { state };",
  ]) {
    assert.throws(() => countWrites(body, 'src/shared/core/x/y.js'), /by name so the guard can see the writes/, `self-test: ${body}`);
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
  if (!fs.existsSync(JSON_PATH)) {
    console.error('tests/state-writes.json is missing: run node tests/state_writes.js --write to create it');
    process.exit(1);
  }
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
