// Splits a list of test steps into N shards for CI's parallel jobs (`--shard i/n` of tests/npm_test.js and tests/ui_scripts.js).
// Every item lands in exactly one shard, whatever the seconds say: a stale or missing figure costs balance, never coverage.
//
//   parseShard('2/3') -> { index: 2, count: 3 }; throws on anything else
//   shardOf(items, { index, count }, secsOf) -> the items of that shard, in the order of `items`
//
// Longest first, each to the shard with the least so far (ties: list order, then the lowest shard), so the split depends only on
// the list and the seconds.
function parseShard(text) {
  const m = /^(\d+)\/(\d+)$/.exec(text || '');
  const index = m && Number(m[1]), count = m && Number(m[2]);
  if (!m || index < 1 || index > count) throw new Error(`bad --shard ${text} (want i/n with 1 <= i <= n)`);
  return { index, count };
}

function shardOf(items, { index, count }, secsOf) {
  const load = new Array(count).fill(0);
  const home = new Array(items.length);
  const order = items.map((x, i) => ({ i, secs: secsOf(x) })).sort((a, b) => b.secs - a.secs || a.i - b.i);
  for (const { i, secs } of order) {
    const s = load.indexOf(Math.min(...load));
    load[s] += secs;
    home[i] = s;
  }
  return items.filter((_, i) => home[i] === index - 1);
}

module.exports = { parseShard, shardOf };
