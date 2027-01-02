// The bond reserve top-up names its brokerage step (bond reserve Step 4, H11): every refillBondReserve( call under src/ passes a
// `taxable:` key, and the US bucket strategy's options literal (`const wopts = mode.bucketStrategy ? { ... }`) names
// `refillTaxable`. Left out, the top-up defaults to selling brokerage stock, so a retire-now Build plan would silently sell brokerage
// stock for bonds. Known: Canada's two calls (its retire-now build still ramps; the count is checked, so a new one is seen), and the
// test hook's pass-through in src/shared/ui/install-test-hooks.js. `--root DIR` checks another tree (used for the red run).
const fs = require('fs');
const path = require('path');

function allFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? allFiles(full) : full.endsWith('.js') ? [full] : [];
  });
}
// The text of a call's arguments: from the '(' at `open` to its matching ')'.
function callArgs(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return text.slice(open + 1, i);
  }
  return null;
}
const lineOf = (text, i) => text.slice(0, i).split('\n').length;

const argv = process.argv.slice(2);
const at = argv.indexOf('--root');
const root = at >= 0 ? path.resolve(argv[at + 1]) : path.join(__dirname, '..');
const rel = (f) => path.relative(root, f).split(path.sep).join('/');

const KNOWN = { 'src/canada/core/projection/run-projection.js': 1, 'src/canada/core/projection/split-after-draws.js': 1 }; // calls not checked, by file (the count must match)
const EXCLUDED = new Set(['src/shared/ui/install-test-hooks.js']); // window.__test_refillBondReserve passes its arguments through
const BUCKET = 'src/us/core/projection/run-projection.js';

const files = allFiles(path.join(root, 'src'));
const bad = [];
let checked = 0;
for (const f of files) {
  const name = rel(f),
    text = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const calls = [];
  for (const m of text.matchAll(/\brefillBondReserve\(/g)) {
    if (/function\s+$/.test(text.slice(Math.max(0, m.index - 20), m.index))) continue; // the definition
    calls.push({ i: m.index, args: callArgs(text, m.index + m[0].length - 1) });
  }
  if (!calls.length || EXCLUDED.has(name)) continue;
  if (name in KNOWN) {
    if (calls.length !== KNOWN[name]) bad.push(`${name}: ${calls.length} refillBondReserve calls, ${KNOWN[name]} known (review the new one and update KNOWN)`);
    continue;
  }
  for (const { i, args } of calls) {
    checked++;
    if (args === null || !/\btaxable\s*:/.test(args)) bad.push(`${name}:${lineOf(text, i)}: refillBondReserve without a taxable: key`);
  }
}
// The US and shared calls checked: exactly CHECKED (a call the scan stops seeing, or a new one, fails loudly: update CHECKED after
// reviewing it).
const CHECKED = 4;
if (checked !== CHECKED) bad.push(`${checked} US/shared refillBondReserve calls checked, ${CHECKED} expected (review the change and update CHECKED)`);
// The US bucket strategy's options literal names refillTaxable.
const bucketFile = path.join(root, BUCKET);
if (!fs.existsSync(bucketFile)) bad.push(`${BUCKET}: missing`);
else {
  const text = fs.readFileSync(bucketFile, 'utf8').replace(/\r\n/g, '\n');
  const m = /const wopts = mode\.bucketStrategy\s*\?\s*(\{[^}]*\})/.exec(text);
  if (!m) bad.push(`${BUCKET}: the bucket options literal (const wopts = mode.bucketStrategy ? { ... }) not found`);
  else if (!/\brefillTaxable\s*:/.test(m[1])) bad.push(`${BUCKET}:${lineOf(text, m.index)}: the bucket options literal has no refillTaxable`);
}
if (!files.length) {
  console.error(`refill_taxable FAILED: no files under ${path.join(root, 'src')} (wrong --root?)`);
  process.exit(1);
}
if (bad.length) {
  console.error(bad.join('\n'));
  console.error(`refill_taxable FAILED (${bad.length})`);
  process.exit(1);
}
console.log(`refill_taxable OK (${checked} calls with a taxable: key, the US bucket options name refillTaxable)`);
