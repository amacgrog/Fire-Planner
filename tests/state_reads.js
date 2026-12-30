// A state's rules are read for their year through stateCodeAt (src/us/core/tax/resident-state.js), never from the resident state
// directly: a direct read ignores a move to another state. Scans src/us/core outside that file and inputs/; the pattern is tried first.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const READ = /\.stateTax\b|\[['"]stateTax['"]\]|\{[^{}]*\bstateTax\b[^{}]*\}\s*=/;
for (const bad of ['medicaidLimit(ctx.inputs.stateTax)', 'const { ageA, stateTax } = inputs;', "inputs['stateTax']"]) assert(READ.test(bad), bad);
for (const ok of ['stateTaxed.ira', 'const stateTaxPaid = x;', 'stateCodeAt(inputs, year)']) assert(!READ.test(ok), ok);

const CORE = path.join(__dirname, '..', 'src', 'us', 'core');
const EXEMPT = [path.join('tax', 'resident-state.js'), 'inputs' + path.sep];
const files = fs.readdirSync(CORE, { recursive: true }).filter((f) => f.endsWith('.js') && !EXEMPT.some((x) => f.startsWith(x)));
assert(files.length > 50, `only ${files.length} files under ${CORE}`);
const found = [];
for (const f of files)
  fs.readFileSync(path.join(CORE, f), 'utf8').split(/\r?\n/).forEach((l, i) => {
    if (READ.test(l.replace(/^\s*\/\/.*/, ''))) found.push(`src/us/core/${f}:${i + 1}: ${l.trim()}`);
  });
if (found.length) {
  console.error('state_reads FAILED: read the state with stateCodeAt(inputs, yearIndex):\n' + found.join('\n'));
  process.exit(1);
}
console.log(`state_reads: ok (${files.length} files)`);
