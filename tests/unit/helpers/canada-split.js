// A couple's pension split (solvePensionSplit, src/canada/core/tax/tax.js) from plain figures, and a profile with a transfer on it
// written by hand: never with the module's own setSplit, whose mistakes a test must see.

// `h`: otherA/B, eligibleA/B, ageA/B, year (0) and any other field of the profile.
export function splitProfile(h, x = 0, province = null) {
  const { otherA, otherB, eligibleA, eligibleB, ...rest } = h;
  return {
    singlePerson: false, year: 0, dtcA: 0, dtcB: 0, oasA: 0, oasB: 0, dependents: [],
    tradShareA: 0.5, attrToA: 0, attrToB: 0, meltA: 0, meltB: 0, drawnA: 0, drawnAll: 0, lifDrawnA: 0, lifDrawnB: 0, lifRoomA: 0, lifRoomB: 0, ...rest,
    otherA: otherA - x, otherB: otherB + x, penA: eligibleA - x, penB: eligibleB + x,
    provShift: province === 'qc' && (x > 0 ? h.ageA : h.ageB) < 65 ? x : 0, // (Quebec: only a giver of 65 or older)
  };
}
export const splitOf = (h) => ({ x: 0, totalA: h.otherA, totalB: h.otherB, eligibleA: h.eligibleA, eligibleB: h.eligibleB, age: h.ageA, ageB: h.ageB, year: h.year ?? 0 });
export function solveSplit(tax, ctx, h, { trad = 0, gains = 0, halfA = 0.5 * h.eligibleA, halfB = 0.5 * h.eligibleB, start = 0, cells = 64 } = {}) {
  return tax.solvePensionSplit(ctx, splitOf(h), splitProfile(h), trad, gains, halfA, halfB, start, cells);
}
