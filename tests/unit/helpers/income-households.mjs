// Test helper (ESM): the 48 income households of the history draw scan (bond reserve Step 5): the draw set's grid with Social Security, calibrated on the draw net of it.

import { drawSpecs as drawSpecsOf, templateOf as drawTemplateOf, balancesAt, patchWith as drawPatchWith } from './draw-households.mjs';

export { balancesAt };

// The draw households' inputs with Social Security. A single person retires at 67 and collects $2,000 a month from 67 (spending $60,000);
// a couple retires at 65, A collects $2,200 a month from 65 and B $1,400 from 67 (spending $90,000), converting to the 22% bracket from 65 to 72.
// The rest is the draw template's (housing, Texas, end-of-year timing, the 5-year reserve, the $90,000 / $60,000 incomes before retirement).
export function templateOf(g) {
  const base = drawTemplateOf(g);
  if (g.type === 'single') return { ...base, ageA: 67 - g.retireIn, retireAgeA: 67, ssMonthlyA: 2000, ssStartAgeA: 67, ssBenefitBasisA: 'atClaim', spending: 60000 };
  return { ...base, ageA: 65 - g.retireIn, ageB: 65 - g.retireIn, retireAgeA: 65, retireAgeB: 65, ssStartAgeA: 65, ssStartAgeB: 67, ssBenefitBasisA: 'atClaim', ssBenefitBasisB: 'atClaim', ssMonthlyA: 2200, ssMonthlyB: 1400, rothConvStartAge: 65, rothConvEndAge: 72, spending: 90000 };
}

// The patch of household `g` with the balances `b` (the five fields of balancesAt).
export function patchWith(g, b) {
  return { ...drawPatchWith(g, b), ...templateOf(g) };
}

// The same 48 households in the draw set's order (rate, housing, timing, type), named with "net" after the rate ("3.5% net renter retires now single"):
// the rate is the draw net of Social Security (the first year all of it is paid), not the gross draw.
export function drawSpecs() {
  return drawSpecsOf().map(({ name, g }) => ({ name: name.replace(/^(\S+)/, '$1 net'), g }));
}

// Calibrated by `node --conditions=us tests/history_draw_scan.mjs --set income --calibrate` (clock pinned 2026-06-15, tax year 2026): each household's
// balances [trad401kA, trad401kB, rothIraA, rothIraB, taxable] at its net rate, rounded to $1,000, in drawSpecs() order; `netRate` is the realized
// net rate (the label's, to 0.05 points) and `grossRate` the gross draw (the first retired year's expenses over the money invested).
const CALIBRATED = [
  { balances: [1273000, 0, 212000, 0, 637000], netRate: 0.035, grossRate: 0.046 },
  { balances: [753000, 753000, 125000, 125000, 753000], netRate: 0.035, grossRate: 0.0508 },
  { balances: [1170000, 0, 195000, 0, 585000], netRate: 0.035, grossRate: 0.046 },
  { balances: [671000, 671000, 112000, 112000, 671000], netRate: 0.035, grossRate: 0.0507 },
  { balances: [1111000, 0, 185000, 0, 555000], netRate: 0.0351, grossRate: 0.0459 },
  { balances: [624000, 624000, 104000, 104000, 624000], netRate: 0.035, grossRate: 0.0505 },
  { balances: [1211000, 0, 202000, 0, 606000], netRate: 0.035, grossRate: 0.0466 },
  { balances: [713000, 713000, 119000, 119000, 713000], netRate: 0.035, grossRate: 0.0521 },
  { balances: [1080000, 0, 180000, 0, 540000], netRate: 0.035, grossRate: 0.0468 },
  { balances: [619000, 619000, 103000, 103000, 619000], netRate: 0.035, grossRate: 0.0523 },
  { balances: [1004000, 0, 167000, 0, 502000], netRate: 0.035, grossRate: 0.047 },
  { balances: [564000, 564000, 94000, 94000, 564000], netRate: 0.035, grossRate: 0.0524 },
  { balances: [1111000, 0, 185000, 0, 555000], netRate: 0.04, grossRate: 0.0526 },
  { balances: [668000, 668000, 111000, 111000, 668000], netRate: 0.04, grossRate: 0.0571 },
  { balances: [1025000, 0, 171000, 0, 512000], netRate: 0.04, grossRate: 0.0525 },
  { balances: [595000, 595000, 99000, 99000, 595000], netRate: 0.04, grossRate: 0.057 },
  { balances: [978000, 0, 163000, 0, 489000], netRate: 0.04, grossRate: 0.0524 },
  { balances: [554000, 554000, 92000, 92000, 554000], netRate: 0.04, grossRate: 0.0568 },
  { balances: [1056000, 0, 176000, 0, 528000], netRate: 0.04, grossRate: 0.0533 },
  { balances: [632000, 632000, 105000, 105000, 632000], netRate: 0.04, grossRate: 0.0586 },
  { balances: [945000, 0, 158000, 0, 473000], netRate: 0.04, grossRate: 0.0534 },
  { balances: [549000, 549000, 91000, 91000, 549000], netRate: 0.04, grossRate: 0.0588 },
  { balances: [883000, 0, 147000, 0, 441000], netRate: 0.04, grossRate: 0.0536 },
  { balances: [499000, 499000, 83000, 83000, 499000], netRate: 0.04, grossRate: 0.059 },
  { balances: [983000, 0, 164000, 0, 492000], netRate: 0.045, grossRate: 0.0592 },
  { balances: [600000, 600000, 100000, 100000, 600000], netRate: 0.0451, grossRate: 0.0634 },
  { balances: [912000, 0, 152000, 0, 456000], netRate: 0.045, grossRate: 0.0591 },
  { balances: [536000, 536000, 89000, 89000, 536000], netRate: 0.045, grossRate: 0.0632 },
  { balances: [874000, 0, 146000, 0, 437000], netRate: 0.045, grossRate: 0.059 },
  { balances: [498000, 498000, 83000, 83000, 498000], netRate: 0.0451, grossRate: 0.0631 },
  { balances: [936000, 0, 156000, 0, 468000], netRate: 0.045, grossRate: 0.0599 },
  { balances: [569000, 569000, 95000, 95000, 569000], netRate: 0.045, grossRate: 0.0649 },
  { balances: [841000, 0, 140000, 0, 421000], netRate: 0.045, grossRate: 0.0601 },
  { balances: [493000, 493000, 82000, 82000, 493000], netRate: 0.0451, grossRate: 0.0653 },
  { balances: [788000, 0, 131000, 0, 394000], netRate: 0.045, grossRate: 0.0603 },
  { balances: [449000, 449000, 75000, 75000, 449000], netRate: 0.045, grossRate: 0.0654 },
  { balances: [883000, 0, 147000, 0, 441000], netRate: 0.05, grossRate: 0.0657 },
  { balances: [548000, 548000, 91000, 91000, 548000], netRate: 0.05, grossRate: 0.0693 },
  { balances: [822000, 0, 137000, 0, 411000], netRate: 0.05, grossRate: 0.0657 },
  { balances: [489000, 489000, 81000, 81000, 489000], netRate: 0.05, grossRate: 0.0692 },
  { balances: [791000, 0, 132000, 0, 396000], netRate: 0.0499, grossRate: 0.0655 },
  { balances: [454000, 454000, 76000, 76000, 454000], netRate: 0.0501, grossRate: 0.0691 },
  { balances: [840000, 0, 140000, 0, 420000], netRate: 0.05, grossRate: 0.0665 },
  { balances: [518000, 518000, 86000, 86000, 518000], netRate: 0.0501, grossRate: 0.0712 },
  { balances: [757000, 0, 126000, 0, 378000], netRate: 0.05, grossRate: 0.0668 },
  { balances: [450000, 450000, 75000, 75000, 450000], netRate: 0.05, grossRate: 0.0713 },
  { balances: [712000, 0, 119000, 0, 356000], netRate: 0.0499, grossRate: 0.0669 },
  { balances: [409000, 409000, 68000, 68000, 409000], netRate: 0.0501, grossRate: 0.0716 },
];

// The households under the draw set's names (drawHouseholds, drawSpecs, balancesAt, patchWith), so the scan takes either module as its set.
export function drawHouseholds() {
  const specs = drawSpecs();
  if (CALIBRATED.length !== specs.length) throw new Error(`income households: ${CALIBRATED.length} calibrated, expected ${specs.length}`);
  return specs.map(({ name, g }, i) => {
    const { balances, netRate, grossRate } = CALIBRATED[i];
    return { name, patch: patchWith(g, balances), g: { ...g, netRate, grossRate } };
  });
}
