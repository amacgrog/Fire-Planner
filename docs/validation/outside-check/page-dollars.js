// Every balance the page shows, in future dollars and in today's dollars, against the price worked out here: a year-end balance is
// divided by (1 + inflation) ^ (year + 1). Inflation is set to 10% so that a slip of one year (10%) cannot hide in rounding.
// npm run build && node docs/validation/outside-check/page-dollars.js
const path = require('node:path'), { chromium } = require('playwright');
const file = 'file://' + path.resolve(__dirname, '../../../dist/Planner_US.html');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), p = await (await b.newContext({ viewport: { width: 1300, height: 900 }, acceptDownloads: true })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(file);
  await p.evaluate(() => { window.print = () => {}; __test_editState((s) => { const t = __test_getState(); Object.assign(t, { inflation: 10, returnRate: 13, bondReturn: 11, hysaRate: 11, incomeGrowth: 11, retireAgeA: 60, retireAgeB: 57, lifeExpectancyA: 90, lifeExpectancyB: 85 }); }); __test_flushRender(); });
  const read = async (mode) => {
    await p.evaluate((m) => { document.getElementById(m === 'real' ? 'realBtn' : 'nominalBtn').click(); __test_flushRender(); }, mode);
    const [d] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => document.getElementById('exportCsvBtn').click())]);
    const csv = require('node:fs').readFileSync(await d.path(), 'utf8').split('\n').map((l) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, '').replaceAll('"', '')));
    return p.evaluate(({ csv }) => {
      document.getElementById('printReportBtn').click();
      const t = (id) => document.getElementById(id)?.textContent.trim(), cells = (sel) => [...document.querySelectorAll(sel)].map((r) => [...r.children].map((c) => c.textContent.trim()));
      return { csv, tiles: { retireAssets: t('retireAssets'), retireNW: t('retireNW'), bondLadder: t('bondLadder') }, table: cells('#projectionRows tr'), report: [...document.querySelectorAll('#printReport table')].map((tb) => [...tb.querySelectorAll('tr')].map((r) => [...r.children].map((c) => c.textContent.trim()))), rows: window.fireProjectionRows.map((r) => ({ year: r.year, age: r.age, total: r.total, investable: r.investable })) };
    }, { csv });
  };
  const N = await read('nominal'), R = await read('real');
  const num = (s) => { const m = /^-?\$?(-?[\d,.]+)\s*([KMB]?)/.exec(String(s).replace(/−/g, '-')); return m ? +m[1].replace(/,/g, '') * ({ K: 1e3, M: 1e6, B: 1e9 }[m[2]] || 1) : NaN; };
  let n = 0, bad = 0; const f = 1.1, seen = {};
  // expected exponent: end of the year for a balance, the year itself for a flow
  const near = (nom, real, y, tol) => Math.abs(nom / f ** y - real) <= tol;
  const kind = (nom, real, y, tol) => (near(nom, real, y + 1, tol) ? 'year end' : near(nom, real, y, tol) ? 'the year' : 'NEITHER');
  // the CSV: every money column
  const H = N.csv[0], iy = H.indexOf('Year index');
  H.forEach((h, c) => { const ks = {}; N.csv.slice(1).forEach((r, i) => { const a = +r[c], q = +R.csv[i + 1][c], y = +r[iy]; if (!(Math.abs(a) > 1000) || a === q) return; n++; const k = kind(a, q, y, 0.02 + Math.abs(q) * 1e-6); ks[k] = (ks[k] || 0) + 1; }); if (Object.keys(ks).length) (seen[Object.keys(ks).join('+')] ||= []).push(h); });
  console.log('CSV columns by the price they are read at:'); for (const [k, v] of Object.entries(seen)) console.log('  ' + k + ':', v.join(', ')); if (seen.NEITHER) bad++;
  // the table: balances only, whole dollars
  N.table.forEach((r, i) => r.forEach((x, c) => { const a = num(x), q = num(R.table[i][c]); if (!/\$/.test(x) || !(a > 1000)) return; const row = N.rows.find((z) => Math.abs(z.total - num(r.filter((u) => /\$/.test(u)).at(-1))) < 1); n++; if (!near(a, q, row.year + 1, 1)) { bad++; console.log('table', r[0], c, x, R.table[i][c]); } }));
  // the report: each table by its headings, and its summary lines
  N.report.forEach((tb, ti) => {
    const by = {};
    tb.forEach((r, i) => { const q = R.report[ti][i];
      if (r.length === 2) { if (/\$/.test(r[1]) && r[1] !== q[1]) console.log('  report line:', r[0], '|', r[1], '|', q[1], '| divided by 1.1 to the power', (Math.log(num(r[1].match(/\$[\d,]+/)[0]) / num(q[1].match(/\$[\d,]+/)[0])) / Math.log(f)).toFixed(3)); return; }
      const row = N.rows.find((z) => z.age === parseInt(r[0], 10)); if (!row) return;
      r.forEach((x, c) => { const a = num(x), v = num(q[c]); if (c === 0 || !(a > 1000)) return; n++; const k = kind(a, v, row.year, 1); ((by[k] ||= new Set())).add(tb[0][c]); if (k === 'NEITHER') { bad++; console.log('report', r[0], tb[0][c], x, q[c]); } }); });
    for (const [k, v] of Object.entries(by)) console.log(`  report table ${ti}, ${k}:`, [...v].join(', '));
  });
  // the tiles: rounded figures, so within 1 in the last shown digit
  const end = N.rows.at(-1);
  console.log('tiles, future then today:', JSON.stringify(N.tiles), JSON.stringify(R.tiles), 'assets at the end of the year before both are retired:', Math.round(N.rows.find((r) => r.year === 13).investable));
  console.log('end assets today by hand', Math.round(end.total / f ** (end.year + 1)));
  // Monte Carlo and past-year paths carry their own prices: the engine's real band against each path's own inflation is in the unit tests
  console.log(n, 'figures,', bad, 'wrong; page errors', errs.length); await b.close();
})();
