// Fills TaxTips' calculator (all provinces but Quebec) with the cases of formulas.mjs: node taxtips-cases.cjs <part> <parts>, in the folder of cases.json.
// The site's content is under copyright: its answers stay out of the repository, only the differences are recorded.
const { chromium } = require('playwright'), fs = require('fs'), part = +process.argv[2], parts = +process.argv[3], C = JSON.parse(fs.readFileSync('cases.json'));
const F = { wage: ['TaxEmpInc', 'blankemplinc_2'], gain: ['TaxCapGains', 'XLEW_1_30_8'], div: ['TaxEligibleDivs', 'XLEW_1_33_8'], pen: ['XLEW_1_38_6', 'XLEW_1_38_8'], rrsp: ['TaxRRSP', 'XLEW_1_35_8'], oas: ['TaxOAS', 'XLEW_1_23_8'], cpp: ['TaxCPP', 'XLEW_1_24_8'] };
const form = (v) => { const o = {}; for (const [k, x] of Object.entries(v)) if (!/[AB]$/.test(k)) o[k] = x; for (const k in F) ['A', 'B'].forEach((q, i) => { o[F[k][i]] = v[k + q] || 0; }); return o; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined }), p = await b.newPage();
  p.on('dialog', (d) => d.dismiss()); await p.route('**/*', (r) => (/taxtips\.ca/.test(r.request().url()) ? r.continue() : r.abort()));
  await p.goto('https://www.taxtips.ca/calculators/canadian-tax/canadian-tax-calculator.htm', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(1200);
  const ask = (v) => p.evaluate((v) => {
    for (const [k, x] of Object.entries(v)) { const e = document.getElementById(k); if (e.value.replace(/[,\s]/g, '') === String(x)) continue; e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }
    const n = (e) => { const t = e ? e.value.replace(/[$,\s]/g, '') : ''; return t === '' || t === '-' ? 0 : /^\(/.test(t) ? -t.replace(/[()]/g, '') : +t; }, g = (id) => n(document.getElementById(id));
    const row = (re) => { const r = [...document.querySelectorAll('tr')].find((r) => re.test(r.innerText.replace(/\s+/g, ' ').trim())); return r ? [...r.querySelectorAll('input')].map(n) : null; };
    return { tax: g('Taxpayer_3') + g('Fed_2') + g('XLEW_1_7_10') + g('XLEW_1_7_12'), amt: row(/^Additional tax for minimum/), cwb: (row(/^Federal refundable Canada Workers Benefit Schedule 6 Line/) || [0]).reduce((a, x) => a + Math.abs(x || 0), 0) };
  }, form(v));
  const out = [], t0 = Date.now();
  for (let i = part; i < C.length; i += parts) {
    const c = C[i], o = await ask(c.v);
    if (c.v0) o.tax0 = (await ask(c.v0)).tax;
    out.push([i, o]); if (out.length % 20 === 0) { fs.writeFileSync(`ttc_${part}.json`, JSON.stringify(out)); console.log(part, out.length, Date.now() - t0); }
  }
  fs.writeFileSync(`ttc_${part}.json`, JSON.stringify(out)); console.log(part, 'done', out.length, Date.now() - t0); await b.close();
})().catch((e) => { console.log('FAIL', e.message.slice(0, 400)); process.exit(1); });
