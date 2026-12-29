// CPP, QPP and OAS start ages, the survivor's pension, and the RRIF and LIF tables against the figures printed on official pages
// (read 2026-12-29; the pages are named in ../../2026-12-29-canada-pensions-check.md). Usage: node --conditions=canada pensions.mjs
import fs from 'node:fs';
const R = new URL('../../../../src/', import.meta.url).href, L = (r) => import(R + r);
const Real = Date, PIN = Real.UTC(2027, 5, 15, 12);
globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(PIN); } static now() { return PIN; } };
const C = await L('canada/core/income/cpp-oas.js'), Y = await L('canada/core/tax/year-tables.js'), K = await L('canada/core/accounts/locked-in.js');
const { rrifMinPct } = await L('canada/core/income/year-stages.js');
const T = JSON.parse(fs.readFileSync(new URL('./pensions-printed.json', import.meta.url)));
let n = 0, bad = 0;
const near = (what, got, want, tol) => { n++; if (!(Math.abs(got - want) <= tol)) { bad++; console.log('DIFFERS', what, 'planner', got, 'page', want); } };
const at = (age, late, own, taxYear, over = {}) => C.survivorCppYearly({ province: 'on', cppMonthlyA: late, cppMonthlyB: own, cppBenefitBasisA: 'at65', cppBenefitBasisB: 'at65', cppStartAgeA: 65, cppStartAgeB: 65, ageA: 60, ageB: 60, dependents: [], ...over }, 'B', age, taxYear) / 12;
const section = (name, f) => { const n0 = n, b0 = bad; f(); console.log(`${name}: ${n - n0 - (bad - b0)} of ${n - n0} equal`); };

section('CPP start factors', () => { for (const [a, f] of [[60, 0.64], [61, 0.712], [64, 0.928], [65, 1], [66, 1.084], [70, 1.42]]) near('CPP ' + a, C.cppStartFactor(a), f, 1e-12); });
section('OAS by start age, January 2027', () => { for (const [a, m] of Object.entries(T.oas2027)) near('OAS ' + a, 765.55 * C.oasStartFactor(+a), m, 0.0051); });
section('QPP maximum a year by start age, 2026', () => { for (const [a, m] of Object.entries(T.qpp2026Yearly)) near('QPP ' + a, 1507.65 * 12 * C.qppStartFactor(+a, 1), m, 1); });
section('QPP maximum a month at 60 and 72', () => { for (const [y, m, at60, at72] of T.qppEnds) { near('QPP 60 ' + y, m * C.qppStartFactor(60, 1), at60, 0.0051); near('QPP 72 ' + y, m * C.qppStartFactor(72, 1), at72, 0.0051); } });
section('CPP survivor maximums, 2027', () => {
  const m = T.cpp2027;
  near('under 65', at(60, m.retirement, 0, 2027), m.survivorUnder65, 0.0051); near('65', at(70, m.retirement, 0, 2027), m.survivor65, 0.0051); near('combined', at(70, m.retirement, m.retirement, 2027), m.combined, 0.0051);
});
section('CPP combined with own pension, 20,000 random pairs, against OSFI\'s wording', () => {
  // The larger earnings-related part and 60% of the smaller; the base parts together at most the largest pension at 65; own part reduced by an early start.
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {
    const y = r() < 0.5 ? 2026 : 2027, cpp = Y.figuresFor(y).cpp, late = 1 + r() * 1570, own = r() * 1570, start = 60 + Math.floor(r() * 121) / 12, age = Math.floor(start) + 1 + Math.floor(r() * 15);
    const f = start < 65 ? 1 - 0.006 * Math.round((65 - start) * 12) : 1 + 0.007 * Math.round((start - 65) * 12), share = age >= 65 ? 0.6 : 0.375;
    const part = (o, t, cap) => { const both = Math.max(o, t) + 0.6 * Math.min(o, t); return Math.min(both, cap) - o; }; // what the survivor's part adds to `o`
    const oB = Math.min(own, cpp.baseMax), tB = share * Math.min(late, cpp.baseMax), oE = own - oB, tE = share * (late - Math.min(late, cpp.baseMax)), add = part(oB, tB, cpp.baseMax) + part(oE, tE, Infinity);
    // What the survivor's part lost against its full amount came off the person's own pension: that much is not reduced by an early start.
    const lost = Math.min(own, tB + tE - add), want = own * f + add + (f < 1 ? lost * (1 - f) : 0) + (age < 65 ? cpp.flat : 0);
    near(`pair ${late.toFixed(0)} ${own.toFixed(0)} ${start.toFixed(2)} ${age}`, at(age, late, own, y, { cppStartAgeB: start }), want, 0.01);
  }
});
section('RRIF minimum, CRA chart, 71 to 95 and over', () => { for (const [a, f] of Object.entries(T.rrif)) near('RRIF ' + a, rrifMinPct(+a), f, 1e-12); near('RRIF 100', rrifMinPct(100), 0.2, 1e-12); near('CRA example, 73, 75,000', 75000 * rrifMinPct(73), 4147.5, 1e-6); });
section('LIF minimum before 71', () => { for (const a of [55, 65, 70]) near('min ' + a, K.lifMinShare(a, 0), 1 / (90 - a), 1e-12); });
for (const y of [2026, 2027]) section(`Federal LIF maximum ${y}, OSFI`, () => { for (const [a, p] of Object.entries(T['osfi' + y])) near('LIF ' + a, 100 * K.lawMaxShare(K.LIF_LAWS.federal, +a, Y.figuresFor(y).lifRate), p, 0.000051); });
section('Newfoundland and Labrador LIF maximum 2027', () => { for (const [a, p] of Object.entries(T.nl2027)) near('NL ' + a, K.lawMaxShare(K.LIF_LAWS.nl, +a, 0.0392), p, 0.000000051); });
section('Manitoba LIF factors under 65, and Nova Scotia (the same table) at every age', () => { for (const [a, p] of Object.entries(T.mb6)) { if (+a < 65) near('MB ' + a, K.lawMaxShare(K.LIF_LAWS.mb, +a, 0.0392), p, 1e-12); near('NS ' + a, K.lawMaxShare(K.LIF_LAWS.ns, +a, 0.0392), p, 1e-12); } });
section('Quebec LIF under 55, by year', () => { for (const [y, p] of T.qcUnder55) near('QC ' + y, K.lawMaxShare(K.LIF_LAWS.qc, 50, Y.figuresFor(y).lifRate, Y.figuresFor(y).qcLifRate), p, 1e-12); });
console.log(`${n} compared, ${bad} differ`);
