// Two runs of whole-plans.json side by side: node whole-plans-compare.mjs ours.json theirs.json [one plan, for its years]
import fs from 'node:fs';
const [a, b] = process.argv.slice(2, 4).map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))), one = process.argv[4], n = (x) => Math.round(x).toLocaleString('en-US').padStart(10), sum = (o, k) => o.rows.reduce((s, x) => s + x[k], 0);
if (one) {
  const keys = process.env.KEYS?.split(',') || ['state', 'pension', 'gis', 'other', 'tax', 'min', 'wReg', 'wNon', 'wTfsa', 'reg', 'non', 'tfsa', 'total'];
  console.log('ours less theirs\n age      ' + keys.map((k) => k.padStart(9)).join(''));
  a[one].rows.forEach((x, i) => { const y = b[one].rows[i]; console.log(String(x.age).padStart(4), '     ', keys.map((k) => String(Math.round(x[k] - y[k])).padStart(9)).join('')); });
} else {
  console.log('plan            end ours end theirs       gap  % of peak |  lifetime sums, ours less theirs: tax, CPP and OAS, GIS, other benefits | runs out');
  for (const k of Object.keys(b)) {
    if (!a[k]) continue;
    const A = a[k], B = b[k], ea = A.rows.at(-1).total, eb = B.rows.at(-1).total, peak = Math.max(...B.rows.map((x) => x.total)), left = Math.max(...A.rows.map((x, i) => Math.abs(x.total - B.rows[i].total) / Math.max(...B.rows.map((y) => y.total))));
    console.log(k.padEnd(11), n(ea), n(eb), n(ea - eb), ((100 * (ea - eb)) / peak).toFixed(2).padStart(7) + '%', '|', ...['tax', 'state', 'gis', 'other'].map((f) => n(sum(A, f) - sum(B, f))), '|', A.dep, B.dep, ' widest year', (100 * left).toFixed(2) + '%');
  }
}
