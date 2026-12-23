// The ACA premium credit against the IRS 2026 applicable percentage table (regular, non-enhanced), for a couple in Texas
// (no Medicaid expansion), gross premium 30,000. Source: IRS Rev. Proc. 2025-25 section 3.01 (read 2026-12-20): under 133% of
// the poverty line 2.10/2.10; 133-150% 3.14 to 4.19; 150-200% 4.19 to 6.60; 200-250% 6.60 to 8.44; 250-300% 8.44 to 9.96;
// 300-400% 9.96 flat; the credit stops above 400%. FP interpolates linearly on the exact ratio. The 2025 HHS poverty line
// (the one 2026 coverage uses) is 15,650 + 5,500 per extra person: 21,150 for two. The Form 8962 rows pin the form's own method
// (2020 instructions, lines 5, 7 and 8a): line 5 is the ratio as a whole percent truncated, line 7 the table's percentage at that
// whole percent as a fraction to 4 decimals, line 8a is MAGI x line 7 to the dollar. FP differs from it by a few dollars on purpose.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const cents = (x) => Math.round(x * 100) / 100;

async function setup() {
  const w = await world();
  const { acaNetCost, acaExpectedPct } = await w.load('us/core/healthcare/aca.js');
  await w.setState({ stateTax: 'tx', acaEnabled: true, acaEnhanced: false, singlePerson: false, children: [] });
  w.setTaxYear(2026);
  const ctx = await w.ctx();
  return { acaNetCost, acaExpectedPct: (...a) => acaExpectedPct(ctx, ...a), ctx };
}

// Hand work, poverty line 21,150 (two people). contribution = MAGI x pct / 100, to the cent.
//
// 20,000: ratio 20,000 / 21,150 = 0.94563, under 100%: no credit, the whole premium, 30,000.
// 25,000: ratio 1.18203, under 133%: 2.10% flat; 25,000 x 2.10 / 100 = 525.00.
// 30,000: ratio 1.41844 (1.418439716). Band 133-150 (3.14 to 4.19, width 0.17 in ratio, rise 1.05):
//   1.418439716 - 1.33 = 0.088439716; / 0.17 = 0.520233624; x 1.05 = 0.546245305; pct = 3.14 + 0.546245305 = 3.686245305;
//   30,000 x 3.686245305 / 100 = 1,105.8736, to the cent 1,105.87.
// 40,000: ratio 1.89125 (1.891252955). Band 150-200 (4.19 to 6.60, width 0.5, rise 2.41):
//   1.891252955 - 1.5 = 0.391252955; / 0.5 = 0.78250591; x 2.41 = 1.885839243; pct = 6.075839243;
//   40,000 x 6.075839243 / 100 = 2,430.3357, to the cent 2,430.34.
// 50,000: ratio 2.36407 (2.364066194). Band 200-250 (6.60 to 8.44, width 0.5, rise 1.84):
//   2.364066194 - 2 = 0.364066194; / 0.5 = 0.728132388; x 1.84 = 1.339763594; pct = 7.939763594;
//   50,000 x 7.939763594 / 100 = 3,969.8818, to the cent 3,969.88.
// 60,000: ratio 2.83688 (2.836879433). Band 250-300 (8.44 to 9.96, width 0.5, rise 1.52):
//   2.836879433 - 2.5 = 0.336879433; / 0.5 = 0.673758865; x 1.52 = 1.024113475; pct = 9.464113475;
//   60,000 x 9.464113475 / 100 = 5,678.4681, to the cent 5,678.47.
// 80,000: ratio 3.78251, in 300-400%: 9.96% flat; 80,000 x 9.96 / 100 = 7,968.00.
// 84,600: ratio exactly 4 (84,600 / 21,150), still in the band: 84,600 x 9.96 / 100 = 8,426.16.
// 84,601: ratio 4.0000473, over 400%: no credit, the whole premium, 30,000.
it('acaNetCost, 2026 regular table, household of 2, premium 30,000', async () => {
  const { acaNetCost, ctx } = await setup();
  const net = (m) => acaNetCost(ctx, m, 2, 30000, 0);
  c.expect(net(20000)).toBe(30000);
  c.expect(net(25000)).toBe(525); // exact double
  // The interpolated rows are compared to the cent: Math.round(x * 100) / 100 against the hand literal.
  c.expect(cents(net(30000))).toBe(1105.87);
  c.expect(cents(net(40000))).toBe(2430.34);
  c.expect(cents(net(50000))).toBe(3969.88);
  c.expect(cents(net(60000))).toBe(5678.47);
  c.expect(cents(net(80000))).toBe(7968);
  c.expect(cents(net(84600))).toBe(8426.16);
  c.expect(net(84601)).toBe(30000);
});

// Band edges, from the Rev. Proc. table. Exact points use the raw value; an interpolated edge is compared after rounding to
// 1e-6 (Math.round(x * 1e6) / 1e6), which only hides the last bits of the double.
it('acaExpectedPct, regular: the band edges', async () => {
  const { acaExpectedPct } = await setup();
  const r6 = (x) => Math.round(x * 1e6) / 1e6;
  c.expect(acaExpectedPct(1.33, false)).toBe(3.14);
  c.expect(acaExpectedPct(1.3299, false)).toBe(2.1);
  c.expect(r6(acaExpectedPct(1.5, false))).toBe(4.19);
  c.expect(r6(acaExpectedPct(2, false))).toBe(6.6);
  c.expect(r6(acaExpectedPct(2.5, false))).toBe(8.44);
  c.expect(r6(acaExpectedPct(3, false))).toBe(9.96);
  c.expect(acaExpectedPct(4, false)).toBe(9.96);
});

// Form 8962 method, written out here (not the code under test): line 5 = floor(ratio x 100); line 7 = the table's percentage at
// that whole percent, / 100, to 4 decimals; line 8a = round(MAGI x line 7).
const TABLE = [[133, 3.14], [150, 4.19], [200, 6.6], [250, 8.44], [300, 9.96]];
function formPct(whole) {
  for (let i = 1; i < TABLE.length; i++) {
    if (whole <= TABLE[i][0]) {
      const [a, b] = TABLE[i - 1], [d, e] = TABLE[i];
      return b + ((e - b) * (whole - a)) / (d - a);
    }
  }
  return 9.96;
}
const form = (magi) => {
  const line5 = Math.floor((magi / 21150) * 100);
  const line7 = Math.round(formPct(line5) * 100) / 10000;
  return { line5, line7, line8a: Math.round(magi * line7) };
};

// Hand work. 40,000: ratio 1.891 -> line 5 = 189; band 150-200: 4.19 + 2.41 x (189 - 150) / 50 = 4.19 + 2.41 x 0.78 = 6.0698%;
//   line 7 = 0.0607; line 8a = 40,000 x 0.0607 = 2,428. FP (2,430.34 above) is 2.34 higher, as it uses 189.125% not 189%.
// 60,000: ratio 2.837 -> line 5 = 283; band 250-300: 8.44 + 1.52 x (283 - 250) / 50 = 8.44 + 1.52 x 0.66 = 9.4432%;
//   line 7 = 0.0944; line 8a = 60,000 x 0.0944 = 5,664. FP (5,678.47 above) is 14.47 higher.
it('Form 8962 method rows (hand literals) and the FP difference', async () => {
  const { acaNetCost, ctx } = await setup();
  const f40 = form(40000), f60 = form(60000);
  c.expect(f40.line5).toBe(189);
  c.expect(f40.line7).toBe(0.0607);
  c.expect(f40.line8a).toBe(2428);
  c.expect(f60.line5).toBe(283);
  c.expect(f60.line7).toBe(0.0944);
  c.expect(f60.line8a).toBe(5664);
  // FP minus the form, to the cent: 2,430.34 - 2,428 and 5,678.47 - 5,664.
  c.expect(cents(cents(acaNetCost(ctx, 40000, 2, 30000, 0)) - 2428)).toBe(2.34);
  c.expect(cents(cents(acaNetCost(ctx, 60000, 2, 30000, 0)) - 5664)).toBe(14.47);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(24);
});
