// A state's rules are read for their year through stateCodeAt (src/us/core/tax/resident-state.js), never from the resident state
// directly: a direct read ignores a move to another state. Scans src/us/core outside that file and inputs/, and src/shared/core; the pattern is tried first.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const READ = /\.stateTax\b|[\w\])]\[['"]stateTax['"]\]|\{[^{}]*\bstateTax\b[^{}]*\}\s*=/;
for (const bad of ['medicaidLimit(ctx.inputs.stateTax)', 'const { ageA, stateTax } = inputs;', 'const {\n  ageA,\n  stateTax,\n} = inputs;', "inputs['stateTax']"]) assert(READ.test(bad), bad);
for (const ok of ["ids: ['stateTax']", 'stateTaxed.ira', 'const stateTaxPaid = x;', 'stateCodeAt(inputs, year)']) assert(!READ.test(ok), ok);

const SRC = path.join(__dirname, '..', 'src');
const EXEMPT = [path.join('us', 'core', 'tax', 'resident-state.js'), path.join('us', 'core', 'inputs') + path.sep];
const files = ['us', 'shared']
  .flatMap((d) => fs.readdirSync(path.join(SRC, d, 'core'), { recursive: true }).map((f) => path.join(d, 'core', f)))
  .filter((f) => f.endsWith('.js') && !EXEMPT.some((x) => f.startsWith(x)));
assert(files.length > 100, `only ${files.length} files under ${SRC}`);
const found = [];
for (const f of files) {
  // whole-line comments go, their line breaks stay: a destructuring can run over several lines
  const text = fs.readFileSync(path.join(SRC, f), 'utf8').replace(/^[ \t]*\/\/.*$/gm, '');
  for (const m of text.matchAll(new RegExp(READ, 'g'))) found.push(`src/${f}:${text.slice(0, m.index).split('\n').length}: ${m[0].trim()}`);
}
if (found.length) {
  console.error('state_reads FAILED: read the state with stateCodeAt(inputs, yearIndex):\n' + found.join('\n'));
  process.exit(1);
}
console.log(`state_reads: ok (${files.length} files)`);
