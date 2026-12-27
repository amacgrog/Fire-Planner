// CI runs `npm test` and the root UI scripts in parallel jobs: this guard keeps a test from dropping out of them. It checks that
// the workflow's `run:` lines cover every group of tests/npm_test.js and every shard of a sharded command, that the shards of
// each list are a partition of it, and that a bad --shard throws.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { parseShard, shardOf } = require('./helpers/shard');
const { GROUPS, secsOf } = require('./npm_test');
const ui = require('./ui_scripts');

const yml = fs.readFileSync(path.resolve(__dirname, '..', '.github', 'workflows', 'test.yml'), 'utf8');
const runs = yml.split('\n').map((l) => /^\s*(?:- )?run:\s*(\S.*?)\s*$/.exec(l)).filter(Boolean).map((m) => m[1]);

// command without its shard -> the shards run
const shards = {};
const plain = [];
for (const r of runs) {
  const m = /^(.*?) --shard[ =](\S+)$/.exec(r);
  if (m) (shards[m[1]] = shards[m[1]] || []).push(parseShard(m[2]));
  else plain.push(r);
}
for (const [cmd, list] of Object.entries(shards)) {
  const n = list[0].count;
  assert(list.every((s) => s.count === n), `${cmd}: the shards disagree on the count`);
  assert.deepStrictEqual(list.map((s) => s.index).sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i + 1), `${cmd}: a shard is missing or runs twice`);
}

const covered = new Set();
for (const cmd of [...plain, ...Object.keys(shards)]) {
  const g = /^node tests\/npm_test\.js --group (\S+)$/.exec(cmd);
  if (g) g[1].split(',').forEach((name) => covered.add(name));
}
if (shards['npx vitest run'] || plain.includes('npx vitest run')) covered.add('vitest');
if (['US', 'Canada'].every((c) => plain.includes(`node tests/snapshot_ui.js --only ${c}`))) covered.add('snapshot_ui');
assert.deepStrictEqual(GROUPS.map((g) => g.name).filter((n) => !covered.has(n)), [], 'npm test groups the workflow does not run');
assert(shards['node tests/ui_scripts.js'] || plain.includes('node tests/ui_scripts.js'), 'the workflow does not run the root UI scripts');

const partition = (label, items, secs) => {
  for (const count of [1, 2, 3, 5]) {
    const parts = Array.from({ length: count }, (_, i) => shardOf(items, { index: i + 1, count }, secs));
    assert.strictEqual(parts.reduce((n, p) => n + p.length, 0), items.length, `${label}: ${count} shards hold every item once`);
    assert.deepStrictEqual(new Set(parts.flat()), new Set(items), `${label}: ${count} shards cover the list`);
  }
};
for (const g of GROUPS.filter((x) => !x.alone)) partition(g.name, g.steps, secsOf);
partition('ui_scripts', ui.rootScripts(), ui.secsOf);
for (const bad of ['0/2', '3/2', '2', '', undefined, 'a/b']) assert.throws(() => parseShard(bad), /bad --shard/);

console.log(`ci_shards: OK (${GROUPS.length} groups, ${Object.keys(shards).length} sharded commands)`);
