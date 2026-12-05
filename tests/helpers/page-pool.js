// Runs a list of items through several browser processes at once, a chunk per page.evaluate, and returns the results in
// item order, so a guard's output and exit code are the same as a one-page run's (each chunk restores the page's state
// before it returns, so a household's result does not depend on the page it ran on or on what ran before it).
//
//   const results = await runChunked({ items, chunk: 12, workers: workerCount(), open, run });
//   open(browser) -> page            one per worker: launch the page, install the clock, goto, wait for the hooks
//   run(page, slice, start) -> [...] one result per item of slice (items[start .. start + slice.length))
//
// Each worker launches its own Chromium: pages of one browser on the same file:// site can share a renderer process,
// which would run them one after another. workerCount(): `--workers N` on the command line, else FIRE_TEST_WORKERS, else
// half the logical CPUs, at most 4 (one renderer per worker keeps a core busy; Node and the browsers' own threads get
// the rest). `--workers 1` is the old single-page run.
const os = require('os');
const { chromium } = require('playwright');

function workerCount(argv = process.argv) {
  const i = argv.indexOf('--workers');
  const n = i >= 0 ? Number(argv[i + 1]) : Number(process.env.FIRE_TEST_WORKERS);
  if (Number.isInteger(n) && n >= 1) return n;
  const cpus = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
  return Math.max(1, Math.min(4, Math.floor(cpus / 2)));
}

async function runChunked({ items, chunk, workers, open, run }) {
  const n = Math.max(1, Math.min(workers, Math.ceil(items.length / chunk)));
  const results = new Array(items.length);
  const browsers = [];
  let next = 0;
  const worker = async () => {
    const browser = await chromium.launch();
    browsers.push(browser);
    const page = await open(browser);
    while (next < items.length) {
      const start = next;
      next += chunk;
      const slice = items.slice(start, start + chunk);
      const out = await run(page, slice, start);
      if (!Array.isArray(out) || out.length !== slice.length) throw new Error(`runChunked: ${slice.length} items at ${start} gave ${out && out.length} results`);
      out.forEach((o, j) => (results[start + j] = o));
    }
  };
  try {
    await Promise.all(Array.from({ length: n }, worker));
  } finally {
    await Promise.all(browsers.map((b) => b.close()));
  }
  return results;
}

module.exports = { runChunked, workerCount };
