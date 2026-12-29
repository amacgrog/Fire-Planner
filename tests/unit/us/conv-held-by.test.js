// S4 Task 10 (rulings 1-5): the card-only row fields. `convHeldBy` names the limit that held a window year's conversion below the
// bracket fill F ('aca' / 'irmaa' from the ceiling's CEIL_OUT.kind, 'stayUnder', 'sized', 'plan', 'balance'; absent when nothing
// held it), decided in the conversion block with the pass's own fill inputs; `convOverAca` (true, else absent) marks a year that
// converts at least $1 with its pre-conversion MAGI over an ACA 400% line the ceiling computed. hookStats.heldFills counts the
// held test's fill calls (one per gated pass at most). Pinned values are what the tree gives (measured 2026-11-03, Node 24; Node 22,
// CI's, not available locally: the pins are kinds, age sets and premises, not engine doubles, except the two depletion ages 95 and
// 94, which carry their own Node 24 note).
// Not reached here: the 'plan' kind (a phased fill year whose natural cap lowered the conversion): none of the households below,
// the fixture, the gap households or the card's rows has one.
import { it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { GAP_CASES } from '../helpers/scan-grid.mjs';
import { createRequire } from 'node:module';

const { PRE_STEP6_BOND } = createRequire(import.meta.url)('../../helpers/pre-step6-bond.js');

// picked at the retire-now build (bond reserve Step 4)
// `on` false (Task 4a): the production path (the switch off), for the identity (the held test as a direct fill).
const pickedWorld = async (on = true) => { const w = await world(); if (on) (await w.load('us/core/test-hooks.js')).assignRetireNowBuild(true); return w; };

const c = makeCounter();
// Medicaid declined with the fixture: its figures were recorded when a retired couple paid the full premium under the Medicaid line from 2027 (before US V335).
const FIXTURE = JSON.parse(fs.readFileSync(new URL('../../fixtures/dana-and-chris.json', import.meta.url), 'utf8'));
// Timing pinned to 'end': this test's subject is the conversion's held kinds in households found under it, not the withdrawal timing (the US default is 'mid' since 2026-11-28).
// the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6)
const ZERO = { ...PRE_STEP6_BOND, taxable: 0, cash: 0, tradIraA: 0, tradIraB: 0, trad401kA: 0, trad401kB: 0, rothIraA: 0, rothIraB: 0, roth401kA: 0, roth401kB: 0, hysaRate: 0, withdrawalTiming: 'end',
  bondYears: 5 }; // pinned at the old default of 5 reserve years: picked and recorded at it (bond reserve Step 0b)
// a self stream owned by A (se-settlement-plan.test.js's)
const stream = (amount) => ({ amount, startAge: 55, endAge: 75, followGrowth: false, growth: 0, owner: 'A', kind: 'self', contribute: false, deferralType: 'traditional', deferralPct: 0, matchPct: 0, afterTaxPct: 0, personalPct: 0, profitSharingPct: 0, healthPremium: 0 });

// One standard run of `ctx` with its trace; `fills` is hookStats.heldFills for this run alone.
async function run(w, ctx) {
  const { runProjection } = await w.load('us/core/projection/run-projection.js');
  const { STANDARD_MODE } = await w.load('us/core/projection/year-modes.js');
  const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
  const { testHooks } = await w.load('us/core/test-hooks.js');
  const trace = [];
  const f0 = testHooks.heldFills;
  const sim = runProjection(ctx, { mode: STANDARD_MODE, source: standardYearSource(ctx.inputs), retireAgeA: ctx.inputs.retireAgeA, retireAgeB: ctx.inputs.retireAgeB, trace });
  return { sim, trace, fills: testHooks.heldFills - f0 };
}
// age -> convHeldBy over the rows that carry one, and the ages that carry convOverAca
const heldMap = (rows) => Object.fromEntries(rows.filter((r) => 'convHeldBy' in r).map((r) => [r.age, r.convHeldBy]));
const overAges = (rows) => rows.filter((r) => 'convOverAca' in r).map((r) => r.age);
const at = (sim, trace, age) => {
  const i = sim.rows.findIndex((r) => r.age === age);
  return { row: sim.rows[i], t: trace[i] };
};

it('the fixture: the dashboard run', async () => {
  const w = await pickedWorld();
  await w.setState({ ...PRE_STEP6_BOND, ...FIXTURE.state, medicaidWhenEligible: false, withdrawalTiming: 'end' }); // timing pinned to 'end' (the fixture's figures were recorded under it); the bond settings before Step 6 (bond reserve Step 6)
  const ctx = await w.ctx({ withPlan: true });
  // premises (docs/next-batches-plan.md, S3 results): the plan keeps the 10% bracket for the 22% setting; run-out 95 (a depletion
  // age, measured on Node 24: a last-bit difference on Node 22 could in principle move it, but the S3 figures carry years of margin)
  c.expect([ctx.planMode, ctx.plan.bracket, ctx.plan.bracketFrom]).toStrictEqual(['apply', 10, 22]);
  const { sim, trace, fills } = await run(w, ctx);
  c.expect(sim.depletedAge).toBe(95);
  // The brief expected no held year (the 10% fill 0 at 60-66). The tree gives one kind (re-measured for V232, the fill counting
  // the year's interest and dividends):
  // 59: converts $20,305, exactly its room under the ACA 400% line (the kept pass's MAGI 66,409 under it), the 10% fill about
  //     $56,900: the ACA line held it;
  // 60, 61: over the line and shown (room Infinity), the 10% fill 0 (the draw alone is over the 10% top): nothing held;
  // 62-66: stayed under the ACA line (the plan), the 10% fill 0 (draw estimates about $51,600 / $50,800, then about
  //     $37,000-$39,400 from 64 when B's Social Security starts): nothing held. Before V232 the fill left out the year's interest
  //     (about $1,460-$1,510) and the Social Security it makes taxable, and saw about $3,000-$3,800 of room at 64-66;
  // 67: converts 0 with room about $107,000 left (a plain year below its cap, the 10% fill 0): nothing held, no fill test.
  c.expect(heldMap(sim.rows)).toStrictEqual({ 59: 'aca' });
  const row59 = at(sim, trace, 59);
  c.expect(row59.row.conversionAmount).toBe(row59.t.magiSafeRoom);
  // the only conversion (59) is under the line: no convOverAca anywhere
  c.expect(overAges(sim.rows)).toStrictEqual([]);
  // fill calls: at least one per gated year (59 held by its room, the stay-under years 62-66: 6 years); the exact count is one per
  // gated pass and phase, a convergence pass count that a last-bit difference between Node 22 and Node 24 (CLAUDE.md test rule 6)
  // could move, so it is not pinned. The plain below-cap run (below) pins 0 calls.
  c.expect(fills >= 6).toBe(true);
});

it("the fixture: the card's 22% row", async () => {
  const w = await pickedWorld();
  await w.setState({ ...PRE_STEP6_BOND, ...FIXTURE.state, medicaidWhenEligible: false, withdrawalTiming: 'end' }); // timing pinned to 'end' (the fixture's figures were recorded under it); the bond settings before Step 6 (bond reserve Step 6)
  const store = await w.load('shared/core/store.js');
  const { optimizerState } = await w.load('us/core/optimizer-state.js');
  const { planForState } = await w.load('us/core/cliff-plan/planning.js');
  const { stateContextFor } = await w.load('shared/ui/results/state-context.js');
  const s = store.state;
  const plan = planForState(s, optimizerState);
  c.expect([plan.bracket, plan.bracketFrom]).toStrictEqual([10, 22]);
  // computeRothOptimizer's pinning (src/us/ui/results/roth-optimizer.js): the plan's bracket is not the setting, so every other
  // row pins each window age to its bracket
  const pinAges = [];
  for (let a = Math.max(s.rothConvStartAge, s.ageA); a <= s.rothConvEndAge; a++) pinAges.push(a);
  const ctx = stateContextFor()({ ...s, rothConvEnabled: true, rothConvBracket: 22 }, { rothBracketByAge: new Map(pinAges.map((a) => [a, 22])), withdrawalMixByAge: optimizerState.withdrawalMixByAge });
  const { sim, trace } = await run(w, ctx);
  c.expect(sim.depletedAge).toBe(94); // the card's row (ruling 14); measured on Node 24, as the 95 above
  // ruling 14: 60 and 61 convert $87,579 / $80,666 with the kept passes' pre-conversion MAGI (184,814 / 204,933, the draw
  // estimate included) over the line: flagged there and nowhere else
  c.expect(overAges(sim.rows)).toStrictEqual([60, 61]);
  for (const age of [60, 61]) {
    const { row, t } = at(sim, trace, age);
    c.expect(row.conversionAmount >= 1, `${age}`).toBe(true);
    c.expect(t.preConvMagi > 88883, `${age}`).toBe(true); // over the 2026 line indexed (the lower of the two years' lines)
  }
  // the held kinds (not part of the card's over-the-line line): 59 the ACA line, 62-66 the plan's stay-under (the 22% fill is
  // positive there), 67 the IRMAA tier (A at 67 on Medicare); 60, 61 converted the whole 22% fill
  c.expect(heldMap(sim.rows)).toStrictEqual({ 59: 'aca', 62: 'stayUnder', 63: 'stayUnder', 64: 'stayUnder', 65: 'stayUnder', 66: 'stayUnder', 67: 'irmaa' });
});

it("'irmaa': a retired single person on Medicare, guard off", async () => {
  const w = await pickedWorld();
  await w.setState({ ...ZERO, singlePerson: true, ageA: 66, retireAgeA: 66, lifeExpectancyA: 80, acaEnabled: false, tradIraA: 2000000, taxable: 500000, spending: 50000, ssMonthlyA: 0, stateTax: 'tx', rothConvEnabled: true, rothConvStartAge: 66, rothConvEndAge: 80, rothConvBracket: 24, cliffGuardEnabled: false });
  const { sim, trace } = await run(w, await w.ctx({ withPlan: true }));
  c.expect(Object.values(heldMap(sim.rows)).includes('irmaa')).toBe(true);
  // Hand check at 66 (year 0, no Social Security to translate): the ceiling is the first IRMAA tier's line less MAGI_ITER_TOL,
  // 109,000 - 1 = 108,999 single (re-measured for V232, the IRMAA cap's $1 margin; it was the line, 109,000); the kept pass's
  // MAGI before the conversion is about 57,016, so the room is about 51,983, and the conversion fills it exactly. The
  // 24% fill (the 24% top 201,775 + the deduction, about 220,000) is far above it: the IRMAA tier held.
  const { row, t } = at(sim, trace, 66);
  // not exact: magiSafeRoom is ceiling - preConvMagi, and adding preConvMagi back can be an ulp off the ceiling
  c.expect(Math.abs(t.preConvMagi + t.magiSafeRoom - 108999) <= 1e-6).toBe(true);
  c.expect(row.conversionAmount).toBe(t.magiSafeRoom);
  c.expect(row.convHeldBy).toBe('irmaa');
  c.expect('convOverAca' in row).toBe(false); // ACA off: no line
});

// A couple 60/60 on the marketplace (ACA on, not enhanced), retired, Texas: the 2026 ACA line for two, 21,150 x 4 = 84,600.
const COUPLE = { ...ZERO, singlePerson: false, filingStatus: 'mfj', children: [], ageA: 60, ageB: 60, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 90, lifeExpectancyB: 90, acaEnabled: true, acaEnhanced: false, ssMonthlyA: 0, ssMonthlyB: 0, stateTax: 'tx', rothConvEnabled: true, rothConvStartAge: 60, rothConvEndAge: 70, rothConvBracket: 22 };

it("'aca', guard on: the couple under the line", async () => {
  const w = await pickedWorld();
  await w.setState({ ...COUPLE, tradIraA: 300000, taxable: 400000, spending: 40000, cliffGuardEnabled: true });
  const { sim, trace } = await run(w, await w.ctx({ withPlan: true }));
  const { row, t } = at(sim, trace, 60);
  c.expect(t.preConvMagi < 84600).toBe(true); // premise: under the line before the conversion
  // the cap: the line less $1 (not exact: magiSafeRoom is ceiling - preConvMagi, and adding preConvMagi back can be an ulp off)
  c.expect(Math.abs(t.preConvMagi + t.magiSafeRoom - 84599) <= 1e-6).toBe(true);
  c.expect(row.conversionAmount).toBe(t.magiSafeRoom);
  c.expect(row.convHeldBy).toBe('aca');
  c.expect('convOverAca' in row).toBe(false);
  // the ACA line holds every marketplace year 60-64 (the 22% plan); 65-66 convert the whole balance
  c.expect(heldMap(sim.rows)).toStrictEqual({ 60: 'aca', 61: 'aca', 62: 'aca', 63: 'aca', 64: 'aca', 65: 'balance', 66: 'balance' });
});

it("'aca', guard off (the brake): over the line, held at $0, no convOverAca", async () => {
  const w = await pickedWorld();
  await w.setState({ ...COUPLE, tradIraA: 1000000, taxable: 400000, basisRatio: 0, spending: 150000, cliffGuardEnabled: false });
  const { sim, trace } = await run(w, await w.ctx({ withPlan: true }));
  const { row, t } = at(sim, trace, 60);
  c.expect(t.preConvMagi > 84600).toBe(true); // premise: over the line before the conversion
  c.expect(t.magiSafeRoom).toBe(0);
  c.expect(row.conversionAmount).toBe(0);
  c.expect(row.convHeldBy).toBe('aca'); // the 22% fill is about $243,600 there
  // no conversion of $1 or more in a year over the line: never flagged
  c.expect(overAges(sim.rows)).toStrictEqual([]);
  // 65 (on Medicare): the 22% fill, about $29,860 (the year's draw fills the rest of the bracket), is below both the room under
  // the IRMAA tier (about $60,520) and the balance: a plain year below its cap, nothing held
  c.expect(heldMap(sim.rows)).toStrictEqual({ 60: 'aca', 61: 'aca', 62: 'aca', 63: 'aca', 64: 'aca', 66: 'irmaa', 67: 'balance' });
});

// The brief named the TX gap household at 100 for both kinds: its sized years (65-71) convert more than its 10% fill (0 there), so
// none reads 'sized'. The NY gap household at 100 (couple 58, trad-heavy, ACA; sizing ships on) has both in one run.
it("'sized' and 'stayUnder': the NY gap household at 100", async () => {
  const w = await pickedWorld();
  await w.setState(GAP_CASES.find((g) => g.name === 'couple 58, trad-heavy, ACA (NY)').patch(100, 100));
  const ctx = await w.ctx({ withPlan: true });
  // premise: the kept sizing (re-measured for V232; before it the plan kept { 58: 'b10', 66, 68, 69, 73: 'none' })
  c.expect(ctx.plan.conv).toStrictEqual({ 58: 'b12', 67: 'b12', 68: 'b12', 69: 'b12', 70: 'b12' });
  const { sim } = await run(w, ctx);
  // 58, 67-70: the 'b12' targets convert under the 22% fill ($130,700 at 58, about $10,600-$12,300 at 67-70); 60-64: the plan
  // stayed under the ACA line; 59 the ACA line; 65, 66 and 71-74 the IRMAA tier
  c.expect(heldMap(sim.rows)).toStrictEqual({
    58: 'sized', 59: 'aca', 60: 'stayUnder', 61: 'stayUnder', 62: 'stayUnder', 63: 'stayUnder', 64: 'stayUnder', 65: 'irmaa', 66: 'irmaa',
    67: 'sized', 68: 'sized', 69: 'sized', 70: 'sized', 71: 'irmaa', 72: 'irmaa', 73: 'irmaa', 74: 'irmaa',
  });
  // 58 converts $130,700 over the ACA line (its 'b12' target in a year already over it)
  c.expect(overAges(sim.rows)).toStrictEqual([58]);
});

it("'balance': a small traditional balance, guard off; a plain year below its cap never calls the fill", async () => {
  const w = await pickedWorld();
  await w.setState({ ...ZERO, singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 75, acaEnabled: false, tradIraA: 30000, taxable: 500000, spending: 40000, ssMonthlyA: 0, stateTax: 'tx', rothConvEnabled: true, rothConvStartAge: 60, rothConvEndAge: 75, rothConvBracket: 22, cliffGuardEnabled: false });
  const { sim, fills } = await run(w, await w.ctx({ withPlan: true }));
  const r60 = sim.rows.find((r) => r.age === 60);
  c.expect(r60.conversionAmount).toBe(30000);
  c.expect(r60.convHeldBy).toBe('balance');
  // The brief expected nothing left after 60. The tree gives 'balance' at 61-63 too: the year's growth on the converted balance
  // stays in the traditional account ($2,100, then $84, then $3), and each later year converts all of it; from 64 nothing is left.
  c.expect(heldMap(sim.rows)).toStrictEqual({ 60: 'balance', 61: 'balance', 62: 'balance', 63: 'balance' });
  // every window year is a plain year at the balance (no call) or has nothing to convert: no fill test
  c.expect(fills).toBe(0);
});

it('a plain run whose every window year converts below its cap makes no fill call', async () => {
  const w = await pickedWorld();
  // single, 60, retired, ACA off, guard off (no plan), a large balance, the 10% bracket: 60-62 have no ceiling (no ACA, before
  // IRMAA), 63-66 fill about $30,700-$35,400 under IRMAA rooms of about $60,800-$70,200, and 67-70 fill $0 (the year's draw fills
  // the 10% bracket): never at the room or the balance, so no year is gated
  await w.setState({ ...ZERO, singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 80, acaEnabled: false, tradIraA: 2000000, taxable: 500000, spending: 40000, ssMonthlyA: 0, stateTax: 'tx', rothConvEnabled: true, rothConvStartAge: 60, rothConvEndAge: 70, rothConvBracket: 10, cliffGuardEnabled: false });
  const ctx = await w.ctx({ withPlan: true });
  c.expect(ctx.planMode).toBe('off'); // premise: no plan (no sized, phased or stay-under year)
  const { sim, trace, fills } = await run(w, ctx);
  // premise (not vacuous): 63 has a finite room (the IRMAA tier) and converts more than $1 below it and below the balance
  const { row, t } = at(sim, trace, 63);
  c.expect(Number.isFinite(t.magiSafeRoom) && row.conversionAmount >= 1 && row.conversionAmount < t.magiSafeRoom - 1 && row.conversionAmount + 1 < row.traditional).toBe(true);
  c.expect(heldMap(sim.rows)).toStrictEqual({});
  c.expect(fills).toBe(0);
});

// With the switch on and off (Task 4a): in every year held by a ceiling ('irmaa' or 'aca') the fill with the kept pass's estimates,
// capped at the conversion + 1, returns its cap (an identity); the year-63 premises and the kinds are the picked household's (on only).
it.each([true, false])('self-employed: the held kind reads the pass\'s 162(l) estimate, as a direct fill with it does (switch on: %s)', async (on) => {
  const w = await pickedWorld(on);
  // single, 60, retired, a self stream of $80,000 owned by A, on the marketplace (premium 30,000), Texas, guard on
  await w.setState({ ...ZERO, singlePerson: true, ageA: 60, retireAgeA: 60, incomeA: 0, incomeKindA: 'wages', acaEnabled: true, acaEnhanced: false, healthcare: 30000, stateTax: 'tx', inflation: 0, incomeGrowth: 0, medicalInflation: 0, ssMonthlyA: 0, tenure: 'rent', rent: 0, taxable: 100000, tradIraA: 600000, basisRatio: 30, spending: 40000, incomeSources: [stream(80000)], rothConvEnabled: true, rothConvStartAge: 60, rothConvEndAge: 70, rothConvBracket: 22, cliffGuardEnabled: true });
  const ctx = await w.ctx({ withPlan: true });
  const { solveRothConversionTop, convBracketFor } = await w.load('us/core/withdrawals/roth-conversion.js');
  const { sim, trace } = await run(w, ctx);
  const fillAt = (t, age, seA, seB, cap) => solveRothConversionTop(ctx, { ...t.profile, seHealthA: seA, seHealthB: seB }, cap, t.year, convBracketFor(ctx, age), t.estTrad, t.estGain);
  const ceilingHeld = sim.rows.map((r, i) => [r, trace[i]]).filter(([r]) => r.convHeldBy === 'irmaa' || r.convHeldBy === 'aca');
  c.expect(ceilingHeld.length > 0).toBe(true); // not vacuous, with the switch on and off (8 such years each, Task 4a review)
  c.expect(ceilingHeld.filter(([r, t]) => fillAt(t, r.age, t.estSeA, t.estSeB, r.conversionAmount + 1) !== r.conversionAmount + 1).map(([r]) => r.age)).toStrictEqual([]);
  if (!on) return;
  const { row, t } = at(sim, trace, 63);
  // premise: the held year's 162(l) estimate (the fill's, about $4,546) is not the settled deduction the row's profile carries
  // (the premium, $30,000), so a decision at the row build would read other fill inputs
  c.expect(t.estSeA > 0).toBe(true);
  c.expect(t.profile.seHealthA !== t.estSeA).toBe(true);
  c.expect(row.convHeldBy).toBe('irmaa');
  // the held test as the block runs it: the fill with the kept pass's estimates, capped at conversion + 1, returns its cap
  const x = row.conversionAmount + 1;
  const fill = (seA, seB, cap) => solveRothConversionTop(ctx, { ...t.profile, seHealthA: seA, seHealthB: seB }, cap, t.year, convBracketFor(ctx, 63), t.estTrad, t.estGain);
  c.expect(fill(t.estSeA, t.estSeB, x)).toBe(x);
  // the two pairs give different fills (about $52,000 and $77,500, uncapped at $10M), but both are above the conversion here: no
  // year was found where the settled pair answers the capped test differently in a gated year (a scratch search, 2026-11-03, of
  // 1,440 self-employed households: 480 singles over stream / premium / spending / bracket / guard / balance, 159 held years with
  // the pairs different, none; 960 singles and couples, 196 window years whose capped answers differ, none of them gated), so
  // this pins the inputs the block reads, not a case where reading the settled pair would mislabel the year
  c.expect(fill(t.estSeA, t.estSeB, 1e7) !== fill(t.profile.seHealthA, t.profile.seHealthB, 1e7)).toBe(true);
  // 60-62: over the ACA line and shown (room Infinity), the fill below the balance: nothing held; 63-70 the IRMAA tier
  c.expect(heldMap(sim.rows)).toStrictEqual({ 63: 'irmaa', 64: 'irmaa', 65: 'irmaa', 66: 'irmaa', 67: 'irmaa', 68: 'irmaa', 69: 'irmaa', 70: 'irmaa' });
});

// Two returns (ruling 3): the kind is the final minimum room's, per return. A (60, on the marketplace): its 2026 line for one
// 15,650 x 4 = 62,600, room (62,599 - MAGI A) / share A. B (65, on Medicare, no marketplace): the first IRMAA tier 109,000 single
// (no Social Security) less the $1 margin, room (108,999 - MAGI B) / share B (V232: the IRMAA cap keeps the ACA cap's $1 margin;
// it was 109,000 - MAGI B, and the tie was B 86,401). Shares 1/2.
it('two returns: CEIL_OUT.kind from the per-return rooms', async () => {
  const w = await pickedWorld();
  await w.setState({ acaEnabled: true, acaEnhanced: false, singlePerson: false, children: [] });
  const { conversionMagiCeiling, CEIL_OUT } = await w.load('us/core/withdrawals/roth-conversion.js');
  const ctx = await w.ctx();
  const base = {
    acaEligibleA: true, acaEligibleB: false, singlePerson: false, isSurvivorPeriod: false, deceasedIsA: false, deceasedIsB: false,
    workingA: false, workingB: false, age: 60, ageB: 65, filing: 'single', year: 0, twoReturns: true, shareA: 0.5,
    profile: { ssA: 0, ssB: 0, dependents: [] },
  };
  const ceil = (preMagiA, preMagiB) => [conversionMagiCeiling(ctx, { ...base, preMagiA, preMagiB, preConvMagi: preMagiA + preMagiB }), CEIL_OUT.kind];
  // A 40,000: room (62,599 - 40,000) / 0.5 = 45,198; B 60,000: (108,999 - 60,000) / 0.5 = 97,998. A's ACA room is smaller.
  c.expect(ceil(40000, 60000)).toStrictEqual([100000 + 45198, 'aca']);
  // B 100,000: (108,999 - 100,000) / 0.5 = 17,998, smaller than A's 45,198: the IRMAA tier
  c.expect(ceil(40000, 100000)).toStrictEqual([140000 + 17998, 'irmaa']);
  // a tie, B 86,400: (108,999 - 86,400) / 0.5 = 45,198 = A's room: 'aca' (applied first)
  c.expect(ceil(40000, 86400)).toStrictEqual([126400 + 45198, 'aca']);
  // the household branch: under the line, the ACA cap (84,599 for two); over it and shown, no cap: ''
  const hh = (preConvMagi) => [conversionMagiCeiling(ctx, { ...base, twoReturns: false, acaEligibleB: true, ageB: 60, filing: 'mfj', preConvMagi }), CEIL_OUT.kind];
  c.expect(hh(50000)).toStrictEqual([84599, 'aca']);
  c.expect(hh(155000)).toStrictEqual([Infinity, '']);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  // fixture 6, card 8, irmaa 5, aca guard on 6, guard off 6, NY 3, balance 4, below its cap 4, self-employed 6 + 2 (every
  // ceiling-held year, switch on and off: Task 4a), two returns 5
  expect(c.total).toBe(57); // 55 + 2: the ceiling-held years not vacuous, on and off (Task 4a review)
});
