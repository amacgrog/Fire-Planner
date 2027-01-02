// The premium estimated by state and age, every state and age 21 to 64, against the two published tables read again from saved copies:
// node premium.mjs <kff.html> <age.txt>. kff.html: https://www.kff.org/affordable-care-act/state-indicator/marketplace-average-benchmark-premiums/ as
// saved; age.txt: `pdftotext -layout` of CMS's State Specific Age Curve Variations (statespecagecrv053117.pdf). TAX_YEAR picks the year.
import fs from 'node:fs';
import { ensureUsConditions, loadEngine } from '../../../tests/helpers/engine-node.mjs';
const Y = +(process.env.TAX_YEAR || 2026);
ensureUsConditions();
const E = await loadEngine({ taxYear: Y }), { statePremium } = await E.src('us/core/healthcare/premium-by-age.js'), { STATE_LABELS } = await E.src('us/core/inputs/state-moves.js');
const html = fs.readFileSync(process.argv[2], 'utf8'), at = html.indexOf(`<h3>${Y}</h3>`), part = html.slice(at, html.indexOf('</table>', at)), price = {};
for (const [, n, v] of part.matchAll(/<tr><td>([^<]+)<\/td><td>([\d,.]+)<\/td><\/tr>/g)) price[n] = +v.replace(/,/g, '');
const own = { 'District of Columbia': 2, Massachusetts: 3, Utah: 8 }, curve = {};
for (const line of fs.readFileSync(process.argv[3], 'utf8').split('\n')) { const m = line.trim().split(/\s{2,}/); if (/^\d\d( and Older)?$/.test(m[0]) && m.length === 10) curve[parseInt(m[0], 10)] = m.slice(1).map(Number); }
let n = 0, bad = 0;
const states = (Array.isArray(STATE_LABELS) ? STATE_LABELS : Object.entries(STATE_LABELS)).map(([c, l]) => [c, Object.keys(price).filter((p) => c === 'dc' ? p === 'District of Columbia' : l.startsWith(p))[0]]).filter(([, l]) => l);
for (const [code, name] of states)
  for (let a = 21; a <= 64; a++) {
    const col = own[name] ?? 0, f = name === 'New York' || name === 'Vermont' ? 1 : curve[a][col] / curve[40][col], want = price[name] * 12 * f,
      got = statePremium(E.ctxOf(E.inputsOf({ stateTax: code })), a, 0);
    n++; if (Math.abs(got - want) > 0.01) { bad++; if (bad < 8) console.log(name, a, got, want); }
  }
console.log(`${Y}: ${states.length} states, ${n} state-and-age prices, ${bad} different; not matched by name: ${Object.keys(price).filter((p) => !states.some(([, l]) => l === p)).join(', ') || 'none'}`);
