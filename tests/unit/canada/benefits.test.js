// Hand-computed cases for the Canada income-tested benefits (7L, 7M). Cite the page, table row or statute section.
// Converted from tests/benefits.js (Playwright, one page); the old script executed 1419 checks (near calls plus
// assert calls, page errors excluded), this file asserts the same 1419. Each it block sets up its own world, so the
// old in-place state mutations need no restore; getBenefits() returns a live scratch object, so every read copies it
// right after the benefitsFor call.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 1428;
const cnt = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(cnt.total).toBe(NEW_COUNT);
});

// The ported helper: the old near(a, b, tol, label) is Math.abs(a - b) <= tol, so a tolerance of 0 accepts -0.
const makeNear = (counter, assertion = expect.soft) => (a, b, tol, label) => {
  counter.tick();
  assertion(Math.abs(a - b) <= tol, label + ': expected ' + b + ', got ' + a).toBe(true);
};
const near = makeNear(cnt);
// The old assert(cond, message).
const check = (cond, msg) => {
  cnt.tick();
  expect.soft(cond, msg).toBe(true);
};

it('near(x, 0) with tolerance 0 accepts -0', () => {
  const n = makeNear(makeCounter(), expect);
  n(-0, 0, 0, 'z');
  n(0, 0, 0, 'z');
  expect(() => n(1e-15, 0, 0, 'z')).toThrow();
});

// A single person aged 70 by default; o overrides.
const prof = (o) => ({ otherA: 0, otherB: 0, dtcA: 0, dtcB: 0, penA: 0, penB: 0, ageA: 70, ageB: null, singlePerson: true, year: 0, oasA: 0, oasB: 0, earnedA: 0, earnedB: 0, survivor: false, dependents: [], ...o });
const kid = (age) => ({ age, student: false, qualifyingChild: age <= 18 });
const kidsAt = (...ages) => ages.map(kid);
const par = (o) => prof({ ageA: 40, ageB: 40, singlePerson: false, ...o }); // a couple

// A fresh world with the functions the old window.__test_tax hook supplied, built per use from their core/ modules.
async function setup() {
  const w = await world();
  const state = await w.setState();
  const benMod = await w.load('canada/core/benefits/benefits.js');
  const taxMod = await w.load('canada/core/tax/tax.js');
  // The functions that take the run context first get one built from the store at each call (the hook's old signatures).
  const now = await w.ctxBuilder(), live = (fn) => (...a) => fn(now(), ...a);
  const ben = { ...benMod, benefitsFor: live(benMod.benefitsFor), gisIncomeRoom: live(benMod.gisIncomeRoom) };
  const tax = { ...taxMod, taxFor: live(taxMod.taxFor), incomeTaxCA: live(taxMod.incomeTaxCA) };
  const ysMod = await w.load('canada/core/income/year-stages.js');
  const cppMod = await w.load('canada/core/income/cpp-oas.js');
  const ys = { ...ysMod, ...cppMod, cppAndOasIncome: live(cppMod.cppAndOasIncome), housingForYear: live(ysMod.housingForYear) };
  const sharedMod = await w.load('shared/core/withdrawals/draws.js');
  const shared = { ...sharedMod, drawTaxable: live(sharedMod.drawTaxable) };
  const canadaMod = await w.load('canada/core/withdrawals/draws.js');
  const canada = { ...canadaMod, solveTraditionalForNet: live(canadaMod.solveTraditionalForNet), solveTraditionalForNetFromNeed: live(canadaMod.solveTraditionalForNetFromNeed) };
  const yf0 = await w.load('shared/core/projection/year-factors.js');
  const yctx = await w.ctx();
  const yf = { taxIndexFactor: (y) => yf0.taxIndexFactor(yctx, y) };
  const e = await engine(w);
  // benefitsFor, then a copy of the scratch object.
  const bn = (p, g = 0, tr = 0) => { ben.benefitsFor(p, g, tr); return { ...ben.getBenefits() }; };
  // The province is read from state: set it for the call, restore it after.
  const withProv = (code, p, g = 0, tr = 0) => {
    const saved = state.province;
    state.province = code;
    try {
      return bn(p, g, tr);
    } finally {
      state.province = saved;
    }
  };
  // Isolates one program of a province from its other programs by differencing the household with and without the input.
  const housing = (code, p, field, amount, line) => {
    const a = withProv(code, { ...p, [field]: amount });
    const z = withProv(code, { ...p, [field]: 0 });
    return a[line] - z[line];
  };
  return { w, state, ben, tax, ys, shared, canada, yf, e, bn, withProv, housing };
}

it('OAS: the 75-plus step, the defaults and cppAndOasIncome', async () => {
  const { state, ys } = await setup();
  // --- OAS: the 75-plus step (ESDC: 838.75 / 762.50 = 1.10 since July 2022) ---
  near(ys.oasAgeFactor(64), 1, 0, 'factor at 64');
  near(ys.oasAgeFactor(74), 1, 0, 'factor at 74');
  near(ys.oasAgeFactor(75), 1.1, 1e-12, 'factor at 75');
  near(ys.oasAgeFactor(95), 1.1, 1e-12, 'factor at 95');
  // The default is the maximum of January to March 2027, 765.55 a month at 65 to 74.
  const def = [state.oasMonthlyA, state.oasMonthlyB];
  near(def[0], 765.55, 0, 'default OAS A');
  near(def[1], 765.55, 0, 'default OAS B');

  // cppAndOasIncome: by actual age, gated by the start age, scaled by the inflation factor, 0 means none.
  const oas = (over) => {
    const saved = { oasMonthlyA: state.oasMonthlyA, oasMonthlyB: state.oasMonthlyB, oasStartAgeA: state.oasStartAgeA, oasStartAgeB: state.oasStartAgeB };
    Object.assign(state, over.state);
    const r = ys.cppAndOasIncome({ age: over.age, ageB: over.ageB, singlePerson: false, factor: over.factor || 1, isSurvivorPeriod: false, deceasedIsA: false });
    Object.assign(state, saved);
    return r;
  };
  let r = oas({ age: 66, ageB: 76, state: { oasMonthlyA: 762.5, oasMonthlyB: 762.5, oasStartAgeA: 65, oasStartAgeB: 65 } });
  near(r.oasGrossA, 762.5 * 12, 1e-9, 'A at 66: 762.50 x 12 = 9,150');
  near(r.oasGrossB, 762.5 * 12 * 1.1, 1e-9, 'B at 76: 9,150 x 1.10 = 10,065');
  r = oas({ age: 66, ageB: 66, state: { oasMonthlyA: 762.5, oasMonthlyB: 762.5, oasStartAgeA: 70, oasStartAgeB: 65 } });
  near(r.oasGrossA, 0, 0, 'A deferring to 70 gets nothing at 66');
  near(r.oasGrossB, 9150, 1e-9, 'B starting at 65 gets 9,150 at 66');
  r = oas({ age: 80, ageB: 80, state: { oasMonthlyA: 0, oasMonthlyB: 0, oasStartAgeA: 65, oasStartAgeB: 65 } });
  near(r.oasGrossA + r.oasGrossB, 0, 0, 'an OAS input of 0 means no OAS');
  r = oas({ age: 80, ageB: 80, factor: 1.5, state: { oasMonthlyA: 700, oasMonthlyB: 0, oasStartAgeA: 65, oasStartAgeB: 65 } });
  near(r.oasGrossA, 700 * 12 * 1.1 * 1.5, 1e-9, 'inflation factor and 75-plus step compose');
});

it('GIS in the engine: net-tax identity, situations, cliff solves and income room', async () => {
  const { tax, ben, shared, bn } = await setup();
  // --- GIS in the engine: net-tax identity and situations ---
  // Profile: a single person aged 70, CPP 10,000 plus OAS 762.50 x 12 = 9,150 -> otherA 19,150, year index 0
  // (inflation factor 1). GIS income = 19,150 - 9,150 OAS = 10,000.
  const G = (sit, y) => ben.gisAnnual(sit, y);
  const p1 = prof({ otherA: 19150, oasA: 9150 });
  const net0 = tax.taxFor(p1, 0, 0), net5 = tax.taxFor(p1, 0, 5000);
  const inc0 = tax.incomeTaxCA(p1, 0, 0), inc5 = tax.incomeTaxCA(p1, 0, 5000);
  // A 5,000 RRSP draw moves GIS income from 10,000 to 15,000: the loss is G(10,000) - G(15,000).
  const lost = G('single', 10000) - G('single', 15000);
  // taxFor is income tax minus ALL benefits: GIS and, from Task 5, the groceries benefit (CGEB) too.
  const tot = (p, g, tr) => ben.benefitsFor(p, g, tr);
  near(net5 - net0, inc5 - inc0 + tot(p1, 0, 0) - tot(p1, 0, 5000), 1e-6, 'taxFor = income tax minus benefits (single)');
  // Table 1 (ESDC): between 10,500 and 15,000 each extra dollar costs 50 cents; below 10,464 it costs 75 cents.
  near(lost, 0.75 * 464 + 0.6025 * 48 + 0.5 * 4488, 5, 'GIS lost on a 5,000 draw: slopes 0.75, then 0.60, then 0.50');
  let b = bn(p1);
  near(b.gis, G('single', 10000), 1e-9, 'benefitsFor.gis single');
  near(b.total, b.gis + b.allowance + b.ccb + b.cgeb + b.provChild + b.provSenior + b.provCredit, 1e-9, 'total is the sum of the lines');

  // Couple, both 66 with OAS: table 2, each spouse gets the amount at combined income. Combined otherA+otherB =
  // 2 x (8,000 CPP + 9,150 OAS) = 34,300; GIS income = 34,300 - 18,300 = 16,000 -> 2 x G('spouseOas', 16000).
  const pc = prof({ otherA: 17150, otherB: 17150, oasA: 9150, oasB: 9150, ageA: 66, ageB: 66, singlePerson: false });
  b = bn(pc);
  near(b.gis, 2 * G('spouseOas', 16000), 1e-9, 'couple, both on OAS: table 2 twice');
  // One pensioner, partner 62: table 4 splits the combined amount into a GIS part and an Allowance part.
  const pa = prof({ otherA: 9150, otherB: 0, oasA: 9150, ageA: 66, ageB: 62, singlePerson: false });
  b = bn(pa);
  near(b.gis, G('couplePensioner', 0), 1e-9, 'pensioner with a 62-year-old spouse: table 4 GIS part at 0 income');
  near(b.allowance, G('coupleAllowance', 0), 1e-9, 'the 62-year-old gets the Allowance part');
  // Review focus 1: a deferring pensioner gets nothing; the spouse is a spouse without OAS (table 3).
  const pd = prof({ otherA: 8000, otherB: 8000 + 9150, oasA: 0, oasB: 9150, ageA: 66, ageB: 66, singlePerson: false });
  b = bn(pd);
  near(b.gis, G('spouseNoOas', 16000), 1e-9, 'one spouse deferring OAS: the other is a spouse without OAS (table 3)');
  // Review focus 2: survivor 61 gets the Allowance for the Survivor; a non-survivor single 61 gets nothing; survivor 65 gets single GIS.
  b = bn(prof({ ageA: 61, survivor: true, otherA: 5000 }));
  near(b.allowance, G('survivorAllowance', 5000), 1e-9, 'survivor aged 61: table 5');
  b = bn(prof({ ageA: 61, survivor: false, otherA: 5000 }));
  near(b.allowance + b.gis, 0, 0, 'single aged 61, not a survivor: no Allowance and no GIS');
  b = bn(prof({ ageA: 65, survivor: true, otherA: 9150 + 5000, oasA: 9150 }));
  near(b.gis, G('single', 5000), 1e-9, 'survivor aged 65: single GIS');
  // Review focus 3: zero income gives the maximum; an income far above gives exactly zero; a cliff at 42,768.
  b = bn(prof({ otherA: 9150, oasA: 9150 }));
  near(b.gis, 13666.8, 1e-9, 'maximum at zero GIS income');
  b = bn(prof({ otherA: 1e9, oasA: 9150 }));
  near(b.total, 0, 0, 'zero far above the cutoff');
  // Employment exemption on 20,000 of wages: min(20,000, 5,000) + 0.5 x min(15,000, 10,000) = 5,000 + 5,000 = 10,000.
  near(ben.gisEmploymentExemption(20000), 10000, 1e-9, 'employment exemption on 20,000 of wages');
  near(ben.gisEmploymentExemption(3000), 3000, 1e-9, 'employment exemption below 5,000');
  // Capital gains count at 50 percent: gains 10,000 add 5,000 of income.
  const bg = bn(p1, 10000, 0).gis;
  near(bg, G('single', 15000), 1e-9, 'capital gains enter GIS income at 50 percent');

  // Review focus 3: a withdrawal solve right where table 4 ends (GIS income 42,500; table 4 ends at 42,768 because the
  // younger spouse's Allowance reaches 0 and the pensioner continues on table 3, so there is no cliff) still returns at
  // least the net it was asked for.
  // One pensioner aged 66 (OAS 9,150 inside otherA) with a 62-year-old spouse: table 4 applies (GIS part cliff at 42,768).
  const p = { otherA: 9150 + 42500, otherB: 0, dtcA: 0, dtcB: 0, penA: 0, penB: 0, ageA: 66, ageB: 62, singlePerson: false, year: 0, oasA: 9150, oasB: 0, earnedA: 0, earnedB: 0, survivor: false, dependents: [] };
  const solved = [];
  for (const need of [500, 1000, 3000, 8000]) {
    const r = shared.drawTaxable(1e6, 5e5, need, p, 0, 0); // pool, basis, need, profile, priorGains, priorTraditionalExtra
    solved.push({ need, net: r.net });
  }
  for (const s of solved) check(s.net >= s.need - 1e-3, `drawTaxable nets ${s.net} for a need of ${s.need} across the GIS cliff`);

  // Income room under the GIS cutoff (the hook Batch 4A reads): single pensioner with GIS income 10,000 has room up to
  // the table-1 zero point of 23,112, so 13,112 more income before GIS ends. No GIS situation: room 0.
  const room = ben.gisIncomeRoom(p1, 0, 0);
  near(room, 23112 - 10000, 0.01, 'GIS income room, single pensioner');
  near(ben.gisIncomeRoom(prof({ otherA: 30000, ageA: 50 }), 0, 0), 0, 0, 'no GIS situation, no room');
});

it('CGEB and CCB', async () => {
  const { yf, bn } = await setup();
  // --- CGEB, Income Tax Act 122.5(3.005) as enacted by Bill C-19 (year index 0, factor 1) ---
  // Couple, 2 children, family income 60,000: A = 445 + 445 + 2 x 234 = 1,358; B = 5% x (60,000 - 46,432) = 678.40.
  let c = bn(prof({ otherA: 30000, otherB: 30000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5), kid(10)] }));
  near(c.cgeb, 1358 - 678.4, 1e-6, 'CGEB couple 2 children at 60,000');
  // Single, no children, income 20,000: A = 445 + min(234, 2% x (20,000 - 11,564) = 168.72) = 613.72; B = 0.
  c = bn(prof({ otherA: 20000, ageA: 40 }));
  near(c.cgeb, 613.72, 1e-6, 'CGEB single at 20,000 (supplement 168.72)');
  // Single, income 60,000: A = 445 + 234 = 679; B = 678.40 -> 0.60.
  c = bn(prof({ otherA: 60000, ageA: 40 }));
  near(c.cgeb, 0.6, 1e-6, 'CGEB single at 60,000');
  // Single parent, 1 child, income 30,000: A = 445 (adult) + 445 (eligible dependant) + 234 (single parent) = 1,124; B = 0.
  c = bn(prof({ otherA: 30000, ageA: 40, dependents: [kid(8)] }));
  near(c.cgeb, 1124, 1e-6, 'CGEB single parent, 1 child');
  // Review focus 4: a child of 19 does not count; 18 does (under 19); a single parent of one 19-year-old is a single person.
  c = bn(prof({ otherA: 30000, ageA: 40, dependents: [kid(19)] }));
  near(c.cgeb, 445 + Math.min(234, 0.02 * (30000 - 11564)), 1e-6, 'CGEB: a 19-year-old child is not counted');
  c = bn(prof({ otherA: 30000, ageA: 40, dependents: [kid(18)] }));
  near(c.cgeb, 1124, 1e-6, 'CGEB: an 18-year-old child is counted');
  // Indexation: at year index 10 the amounts and thresholds scale together (factor f): cgeb(income * f, f) = f * cgeb(income, 1).
  const f10 = yf.taxIndexFactor(10);
  const cA = bn(prof({ otherA: 30000, ageA: 40, dependents: [kid(8)] }));
  const cB = bn(prof({ otherA: 30000 * f10, ageA: 40, dependents: [kid(8)], year: 10 }));
  near(cB.cgeb, cA.cgeb * f10, 1e-6, 'CGEB scales with the inflation factor');

  // --- CCB, CRA July 2026 to June 2027 ---
  // 1 child aged 4, family income 60,000: 8,157 - 7% x (60,000 - 38,237) = 8,157 - 1,523.41 = 6,633.59.
  c = bn(prof({ otherA: 60000, ageA: 40, dependents: [kid(4)] }));
  near(c.ccb, 8157 - 0.07 * (60000 - 38237), 1e-6, 'CCB one child under 6');
  // 2 children (4 and 10), family income 100,000: 8,157 + 6,883 = 15,040; reduction 6,022 + 5.7% x (100,000 - 82,847) = 6,999.72.
  c = bn(prof({ otherA: 50000, otherB: 50000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(4), kid(10)] }));
  near(c.ccb, 15040 - (6022 + 0.057 * (100000 - 82847)), 1e-6, 'CCB two children at 100,000');
  // Under 18 only: a 17-year-old gets the 6 to 17 amount, an 18-year-old gets nothing; four or more use the last column.
  c = bn(prof({ otherA: 20000, ageA: 40, dependents: [kid(17), kid(18)] }));
  near(c.ccb, 6883, 1e-6, 'CCB counts only the 17-year-old');
  c = bn(prof({ otherA: 20000, ageA: 40, dependents: [kid(1), kid(2), kid(3), kid(4), kid(5)] }));
  near(c.ccb, 5 * 8157, 1e-6, 'CCB five children under 6 at low income');
  c = bn(prof({ otherA: 90000, ageA: 40, dependents: [kid(1), kid(2), kid(3), kid(4), kid(5)] }));
  near(c.ccb, 5 * 8157 - (10260 + 0.095 * (90000 - 82847)), 1e-6, 'CCB five children uses the four-or-more column');
  // No children: nothing.
  near(bn(prof({ otherA: 20000, ageA: 40 })).ccb, 0, 0, 'no children, no CCB');
});

it('provincial rows: Ontario, British Columbia, Alberta, Quebec child and seniors programs', async () => {
  const { withProv } = await setup();
  // --- Provincial rows. Province is read from state; set it for each case. ---
  // Ontario Sales Tax Credit (CRA Ontario page): couple, 2 children, family income 50,000: max = 378 x (2 adults + 2 children)
  // = 1,512; reduction 4% x (50,000 - 36,309) = 547.64 -> 964.36. Children under 19.
  let o = withProv('on', prof({ otherA: 25000, otherB: 25000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5), kid(10)] }));
  near(o.provCredit, 1512 - 0.04 * (50000 - 36309), 1e-6, 'OSTC couple with 2 children');
  // Single, no children, 40,000: 378 - 4% x (40,000 - 29,047) = 378 - 438.12 -> 0.
  o = withProv('on', prof({ otherA: 40000, ageA: 40 }));
  near(o.provCredit, 0, 0, 'OSTC single above its threshold');
  // Ontario Child Benefit: 1,759.92 per child under 18; family 40,000, 2 children: 3,519.84 - 8% x (40,000 - 26,865) = 2,468.96.
  o = withProv('on', prof({ otherA: 20000, otherB: 20000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5), kid(10)] }));
  near(o.provChild, 3519.84 - 0.08 * (40000 - 26865), 1e-6, 'OCB two children');
  // Provinces do not leak: the same household in Manitoba gets neither Ontario program.
  o = withProv('mb', prof({ otherA: 20000, otherB: 20000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5), kid(10)] }));
  // (only Manitoba's own personal tax credit: 195 + 195 + 2 x 26 - 1% x 40,000 = 42)
  near(o.provChild + o.provCredit + o.provSenior, 42, 1e-9, 'no Ontario benefits outside Ontario');

  // BC Family Benefit (CRA BC page): 1 child, family income 50,000: max 1,749.96; reduction 4% x (50,000 - 30,176) = 792.96
  // -> 957.00, above the floor 774.96.
  o = withProv('bc', prof({ otherA: 25000, otherB: 25000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5)] }));
  near(o.provChild, 1749.96 - 0.04 * (50000 - 30176), 1e-6, 'BCFB one child at 50,000');
  // At 80,000 the floor binds: 1,749.96 - 0.04 x 49,824 = -243.00 -> floor 774.96.
  o = withProv('bc', prof({ otherA: 40000, otherB: 40000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5)] }));
  near(o.provChild, 774.96, 1e-6, 'BCFB floor between 30,176 and 96,562');
  // Above 96,562 the floor itself falls 4%: at 106,562: 774.96 - 0.04 x 10,000 = 374.96.
  o = withProv('bc', prof({ otherA: 53281, otherB: 53281, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5)] }));
  near(o.provChild, 774.96 - 0.04 * (106562 - 96562), 1e-6, 'BCFB above 96,562');
  // Single parent adds 499.92 to the first child: 1 child, income 30,000 (below the threshold): 1,749.96 + 499.92.
  o = withProv('bc', prof({ otherA: 30000, ageA: 40, dependents: [kid(5)] }));
  near(o.provChild, 1749.96 + 499.92, 1e-6, 'BCFB single parent first child');

  // Alberta Child and Family Benefit (Alberta page): 2 children, family income 40,000 all wages:
  // base 2,293 - 12.07% x (40,000 - 28,116) = 858.59; working min(1,494, 15% x (40,000 - 2,760)) = 1,494 -> 2,352.59.
  o = withProv('ab', prof({ otherA: 20000, otherB: 20000, earnedA: 20000, earnedB: 20000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5), kid(10)] }));
  near(o.provChild, 2293 - 0.1207 * (40000 - 28116) + 1494, 1e-6, 'ACFB two children at 40,000');
  // Working component phases in at 15 percent: earned 5,000, income 5,000, one child: base 1,529, working 15% x 2,240 = 336.
  o = withProv('ab', prof({ otherA: 5000, earnedA: 5000, ageA: 40, dependents: [kid(5)] }));
  near(o.provChild, 1529 + 0.15 * (5000 - 2760), 1e-6, 'ACFB working phase-in');

  // Alberta Seniors Benefit (Alberta page): couple both 66 with OAS, income 48,000 (OAS 18,300 inside); income used
  // = 48,000 - 18,300 = 29,700; benefit = 5,918 - 17.17% x 29,700 = 818.51. GIS is zero at this income.
  o = withProv('ab', prof({ otherA: 24000, otherB: 24000, oasA: 9150, oasB: 9150, ageA: 66, ageB: 66, singlePerson: false }));
  near(o.provSenior, 5918 - 0.1717 * (48000 - 18300), 1e-6, 'Alberta Seniors Benefit couple');
  // Requires OAS in payment: a 66-year-old deferring OAS to 70 gets nothing.
  o = withProv('ab', prof({ otherA: 20000, oasA: 0, ageA: 66 }));
  near(o.provSenior, 0, 0, 'no Alberta Seniors Benefit while OAS is deferred');
  // Single 70, income 20,000 (OAS 9,150): 3,946 - 17.14% x 10,850 = 2,086.11.
  o = withProv('ab', prof({ otherA: 20000, oasA: 9150, ageA: 70 }));
  near(o.provSenior, 3946 - 0.1714 * (20000 - 9150), 1e-6, 'Alberta Seniors Benefit single');

  // Quebec Family Allowance (Finance Quebec Table 3, 2026): per child 3,068 down to 1,221; a single-parent family also gets
  // 1,077 down to 430 once. The total falls by 4% of the income over 60,398 (couple) or 44,032 (single parent).
  // Two parents, 1 child, family income 83,699: 3,068 - 4% x 23,301 = 2,135.96.
  o = withProv('qc', prof({ otherA: 41849.5, otherB: 41849.5, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5)] }));
  near(o.provChild, 2135.96, 1e-6, 'Quebec family allowance two parents midway');
  // Single parent, 2 children, income 40,000 (at or under 44,032): 2 x 3,068 + 1,077 = 7,213.
  o = withProv('qc', prof({ otherA: 40000, ageA: 40, dependents: [kid(5), kid(8)] }));
  near(o.provChild, 2 * 3068 + 1077, 1e-6, 'Quebec family allowance single parent maximum');
  // The minimum, 2 x 1,221 + 430 = 2,872, from 44,032 + 4,341 / 4% = 152,557.
  o = withProv('qc', prof({ otherA: 160000, ageA: 40, dependents: [kid(5), kid(8)] }));
  near(o.provChild, 2 * 1221 + 430, 1e-6, 'Quebec family allowance single parent minimum');
  // Two children, two parents, 107,000: 6,136 - 4% x 46,602 = 4,271.92.
  o = withProv('qc', prof({ otherA: 53500, otherB: 53500, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5), kid(8)] }));
  near(o.provChild, 4271.92, 1e-6, 'Quebec family allowance: 4% on the family total');
  // Children over 17 are not counted.
  o = withProv('qc', prof({ otherA: 40000, ageA: 40, dependents: [kid(18)] }));
  near(o.provChild, 0, 0, 'Quebec: an 18-year-old gets no family allowance');
});

it('Ontario Energy and Property Tax Credit, senior homeowners grant and housingForYear plumbing', async () => {
  const { state, ys, withProv } = await setup();
  // --- Ontario Energy and Property Tax Credit (CRA 2026 sheets) and senior homeowners grant ---
  // (a) Couple, both under 64, renting 18,000, family income 50,000, no children.
  //     Occupancy 0.20 x 18,000 = 3,600; energy min(3,600, 290) = 290; property tax component min(10% x 3,600 = 360, 944) + 73
  //     = 433, capped at 3,600 -> 433; credit 723 (the CRA example: a 1,500 a month renter gets 723) less 2% x (50,000 - 36,309)
  //     = 273.82 -> 449.18. Sales tax credit: 2 adults 756 less 4% x 13,691 = 547.64 -> 208.36. provCredit = 657.54.
  let o = withProv('on', prof({ otherA: 25000, otherB: 25000, ageA: 40, ageB: 40, singlePerson: false, rentPaid: 18000 }));
  near(o.provCredit, 723 - 0.02 * (50000 - 36309) + (756 - 0.04 * (50000 - 36309)), 1e-6, 'OEPTC and OSTC, couple renting');
  near(o.provSenior, 0, 0, 'no grant for a renter');
  // (b) Single, 40, owner paying 3,000 property tax, income 20,000: occupancy 3,000; energy 290; property tax min(300, 944) + 73
  //     = 373 -> credit 663 (income under 29,047, no reduction); OSTC 378 (income under 29,047). provCredit 1,041.
  o = withProv('on', prof({ otherA: 20000, ageA: 40, propertyTaxPaid: 3000 }));
  near(o.provCredit, 663 + 378, 1e-6, 'OEPTC and OSTC, single owner');
  // (c) Single senior 70, owner paying 500 property tax, family income 30,000 (senior figures: 581 cap, 617 add-on, 36,309).
  //     Occupancy 500; energy min(500, 290) = 290; property tax min(min(50, 581) + 617 = 667, 500) = 500; step 4 = 790.
  //     Grant: income 30,000 under 35,000 -> 500. Step 5: A = 500 + 790 = 1,290; B = 1,290 - 290 = 1,000; C = 1,000 - 500 = 500;
  //     OEPTC = 790 - 500 = 290. OSTC: 378 - 4% x (30,000 - 29,047) = 339.88. provCredit = 629.88, provSenior (grant) = 500.
  o = withProv('on', prof({ otherA: 30000, ageA: 70, propertyTaxPaid: 500 }));
  near(o.provCredit, 290 + (378 - 0.04 * (30000 - 29047)), 1e-6, 'OEPTC with the grant interaction, OSTC');
  near(o.provSenior, 500, 1e-9, 'grant 500 at income 30,000');
  // (d) Senior couple (66 and 66), renting 12,000, family income 50,000: occupancy 2,400; energy 290; property tax
  //     min(240, 581) + 617 = 857 -> 857; 1,147 less 2% x (50,000 - 43,571) = 128.58 -> 1,018.42. OSTC, with the limit of 37,273 for a couple with a
  //     partner of 64 or older: 756 - 0.04 x 12,727 = 246.92.
  o = withProv('on', prof({ otherA: 25000, otherB: 25000, ageA: 66, ageB: 66, singlePerson: false, rentPaid: 12000 }));
  near(o.provCredit, 1147 - 0.02 * (50000 - 43571) + (756 - 0.04 * (50000 - 37273)), 1e-6, 'OEPTC senior couple renting');
  // (e) The grant: single at 42,500 gets 500 - 3.33% x 7,500 = 250.25; a couple at 60,000 or more gets nothing; a tenant never does.
  o = withProv('on', prof({ otherA: 42500, ageA: 70, propertyTaxPaid: 4000 }));
  near(o.provSenior, 500 - 0.0333 * 7500, 1e-6, 'grant single at 42,500');
  o = withProv('on', prof({ otherA: 30000, otherB: 30000, ageA: 70, ageB: 70, singlePerson: false, propertyTaxPaid: 4000 }));
  near(o.provSenior, 0, 1e-9, 'grant couple at 60,000');
  // (f) No rent and no property tax: no energy and property tax credit (the sales tax credit still applies).
  o = withProv('on', prof({ otherA: 20000, ageA: 40 }));
  near(o.provCredit, 378, 1e-9, 'only the sales tax credit without housing costs');
  // (g) A single parent of a child under 18 uses the sole-care threshold 36,309 (not 29,047): income 33,000, rent 12,000.
  //     Occupancy 2,400; energy 290; property tax min(240, 944) + 73 = 313; credit 603 less 2% x 0 = 603 (33,000 < 36,309);
  //     with the 29,047 threshold it would be reduced by 79.06.
  o = withProv('on', prof({ otherA: 33000, ageA: 40, rentPaid: 12000, dependents: [kid(5)] }));
  near(o.provCredit - (378 * 2 - 0.04 * Math.max(0, 33000 - 36309)), 603, 1e-6, 'OEPTC single parent uses the sole-care threshold');

  // Plumbing: housingForYear reports the rent and the property tax paid (annual, nominal).
  const sched = { payments: [0, 0], balances: [0, 0] };
  const fb = { buyYear: 99 };
  Object.assign(state, { tenure: 'rent', rent: 2000, rentGrowth: 0, propertyTax: 4800, propertyTaxGrowth: 0 });
  const renter = ys.housingForYear(1, 1, sched, fb);
  state.tenure = 'own';
  const owner = ys.housingForYear(1, 1, sched, fb);
  const hy = { renter, owner };
  near(hy.renter.rentPaid, 24000, 1e-9, 'renter pays 2,000 x 12');
  near(hy.renter.propertyTaxPaid, 0, 0, 'renter pays no property tax');
  near(hy.owner.propertyTaxPaid, 4800, 1e-9, 'owner pays the property tax');
  near(hy.owner.rentPaid, 0, 0, 'owner pays no rent');
});

it('Quebec solidarity credit and work premium', async () => {
  const { withProv } = await setup();
  // --- Quebec solidarity credit and work premium (Finance Quebec Tables 3 and 4, July 2026 to June 2027) ---
  // Single living alone, family income 30,000: QST 363 + 172 + housing 746 = 1,281; under 43,195, no reduction.
  let o = withProv('qc', prof({ otherA: 30000, ageA: 40 }));
  near(o.provCredit, 1281, 1e-6, 'solidarity credit, single living alone');
  // Same, income 50,000: 1,281 - 6% x (50,000 - 43,195) = 872.70.
  o = withProv('qc', prof({ otherA: 50000, ageA: 40 }));
  near(o.provCredit, 1281 - 0.06 * (50000 - 43195), 1e-6, 'solidarity credit reduced');
  // Couple with 2 children, income 60,000: 363 + 363 + 906 + 2 x 158 = 1,948; less 6% x 16,805 = 1,008.30 -> 939.70.
  o = withProv('qc', prof({ otherA: 30000, otherB: 30000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5), kid(10)] }));
  near(o.provCredit, 1948 - 0.06 * (60000 - 43195), 1e-6, 'solidarity credit, couple with two children');
  // Work premium, person living alone, work income 8,000 (family 8,000): 11.6% x (8,000 - 2,400) = 649.60, plus the solidarity credit 1,281.
  o = withProv('qc', prof({ otherA: 8000, earnedA: 8000, ageA: 40 }));
  near(o.provCredit, 1281 + 0.116 * (8000 - 2400), 1e-6, 'work premium phase-in, living alone');
  // Work income 15,000: 11.6% x (12,808 - 2,400) = 1,207.33 (the 2026 maximum) less 10% x (15,000 - 12,808) = 219.20 -> 988.13.
  o = withProv('qc', prof({ otherA: 15000, earnedA: 15000, ageA: 40 }));
  near(o.provCredit, 1281 + 0.116 * (12808 - 2400) - 0.1 * (15000 - 12808), 1e-6, 'work premium reduction, living alone');
  near(0.116 * (12808 - 2400), 1207.33, 0.005, 'the phase-in rate reproduces the published 2026 maximum');
  // Couple with children, combined work income 30,000: 25% x (19,828 - 3,600) = 4,057.00 less 10% x (30,000 - 19,828) = 1,017.20 -> 3,039.80; + 1,948.
  o = withProv('qc', prof({ otherA: 15000, otherB: 15000, earnedA: 15000, earnedB: 15000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(5), kid(10)] }));
  near(o.provCredit, 1948 + 0.25 * (19828 - 3600) - 0.1 * (30000 - 19828), 1e-6, 'work premium, couple with children');
  // Work income at or below the exclusion: nothing. Single parent maximum 3,122.40 reached at the threshold 12,808, nil at 44,032.
  o = withProv('qc', prof({ otherA: 2400, earnedA: 2400, ageA: 40 }));
  near(o.provCredit, 1281, 1e-6, 'no work premium at the exclusion');
  o = withProv('qc', prof({ otherA: 44032, earnedA: 44032, ageA: 40, dependents: [kid(5)] }));
  near(o.provCredit - (363 + 172 + 746 + 158 - 0.06 * (44032 - 43195)), 0, 1e-6, 'single parent work premium is nil at 44,032');
});

it('early exit threshold', async () => {
  const { withProv } = await setup();
  // --- Early exit: with no children, family income above 125,000 (indexed) can receive nothing; just below, the largest
  // case (a senior couple owning a home with a large property tax: OEPTC 290 + 581 + 617 = 1,488 less 2% over 43,571, nil at
  // 117,971) still receives something. Pins the threshold used to skip the evaluators on the hot path.
  let o;
  for (const prov of ['on', 'bc', 'ab', 'qc']) {
    o = withProv(prov, prof({ otherA: 62500.5, otherB: 62500.5, ageA: 70, ageB: 70, singlePerson: false, oasA: 9150, oasB: 9150, propertyTaxPaid: 9000 }));
    near(o.total, 0, 0, prov + ': nothing at family income 125,001 with no children');
  }
  o = withProv('on', prof({ otherA: 58500, otherB: 58500, ageA: 70, ageB: 70, singlePerson: false, propertyTaxPaid: 9000 }));
  check(o.provCredit > 0, 'a large-property-tax senior couple still gets the Ontario credit at family income 117,000');
  // With children the exit does not apply: the Canada Child Benefit reaches high incomes (one child under 6 to about 196,000).
  o = withProv('on', prof({ otherA: 80000, otherB: 80000, ageA: 40, ageB: 40, singlePerson: false, dependents: [kid(3)] }));
  check(o.ccb > 0, 'the child benefit is still paid at family income 160,000');
});

it('review fixes: table 4 continuity, OAS not inherited, Allowance for the Survivor in the engine', async () => {
  const { state, ys, ben, bn, e } = await setup();
  // --- Review fixes ---
  // C1: table 4 ends at 42,768 only because the younger spouse's Allowance reaches 0. The pensioner then continues on
  // table 3 (ESDC table 3, band 42,720 to 42,768: 263.49 a month; next band 262.49), so the GIS is continuous.
  const pc4 = (inc) => prof({ otherA: 9150 + inc, otherB: 0, oasA: 9150, ageA: 66, ageB: 62, singlePerson: false });
  const lo4 = bn(pc4(42700)), hi4 = bn(pc4(42800));
  near(hi4.gis, ben.gisAnnual('spouseNoOas', 42800), 1e-9, 'past the Allowance cutoff the pensioner is on table 3');
  near(hi4.allowance, 0, 0, 'no Allowance past its cutoff');
  // The two points are 100 of income apart (about 25 a year of ordinary slope); the old cliff was about 3,150.
  check(Math.abs(lo4.gis + lo4.allowance - hi4.gis) < 60, 'GIS plus Allowance is continuous across 42,768 (' + (lo4.gis + lo4.allowance) + ' vs ' + hi4.gis + ')');
  // I1: OAS is not inherited. A survivor under 65 gets none; at 65 or older the greater-of rule is kept.
  const sv = (over) => {
    const saved = { oasMonthlyA: state.oasMonthlyA, oasMonthlyB: state.oasMonthlyB, oasStartAgeA: state.oasStartAgeA, oasStartAgeB: state.oasStartAgeB };
    Object.assign(state, { oasMonthlyA: 762.5, oasMonthlyB: 762.5, oasStartAgeA: 65, oasStartAgeB: 65 });
    const r = ys.cppAndOasIncome({ age: over.age, ageB: over.ageB, singlePerson: false, factor: 1, isSurvivorPeriod: true, deceasedIsA: over.deceasedIsA });
    Object.assign(state, saved);
    return r;
  };
  let r = sv({ age: 71, ageB: 62, deceasedIsA: true });
  near(r.oasGrossA + r.oasGrossB, 0, 0, 'a survivor aged 62 gets no OAS (A, 71, died)');
  r = sv({ age: 62, ageB: 71, deceasedIsA: false });
  near(r.oasGrossA + r.oasGrossB, 0, 0, 'a survivor aged 62 gets no OAS (B, 71, died)');
  r = sv({ age: 71, ageB: 66, deceasedIsA: true });
  near(r.oasGrossB, 9150, 1e-9, 'a survivor aged 66 keeps the greater-of OAS');
  near(r.oasGrossA, 0, 0, 'the deceased receives nothing');
  // I2: the Allowance for the Survivor in the engine. A (70) dies at 71; B (62) is the survivor from age 63: no OAS, the
  // Allowance for the Survivor instead (ESDC table 5), and the pension income is the CPP survivor's pension only (their own CPP starts at 65).
  Object.assign(state, { singlePerson: false, ageA: 70, ageB: 62, retireAgeA: 70, retireAgeB: 62, lifeExpectancyA: 95, lifeExpectancyB: 95, incomeA: 0, incomeB: 0, pensionCoverage: 'none', inflation: 0, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 71, cppMonthlyA: 500, cppMonthlyB: 500, cppStartAgeA: 65, cppStartAgeB: 65, oasMonthlyA: 762.5, oasMonthlyB: 762.5, taxable: 0, traditional: 0, roth: 150000, cash: 50000, spending: 20000, healthcare: 0, dividendYield: 0, tenure: 'rent', rent: 0 });
  const row = e.simulate().rows.find((x) => x.ageB === 63);
  const sr = { ss: row.ss, allowance: row.benefitAllowance, gis: row.benefitGis };
  near(sr.ss, 5108.04, 1e-6, 'survivor aged 63: the CPP survivor pension only (238.17 + 37.5% of 500, x 12), no inherited OAS');
  check(sr.allowance > 0 && sr.allowance < 20714.16, 'survivor aged 63 receives the Allowance for the Survivor, within the table-5 maximum (got ' + sr.allowance + ')');
  near(sr.gis, 0, 0, 'a survivor under 65 receives no GIS');
});

it('7M: rent and property-tax programs of New Brunswick, Nova Scotia and Manitoba', async () => {
  const { withProv, housing } = await setup();
  // --- 7M: rent and property-tax programs of NB, NS and MB. housing() isolates one program from the other programs of the
  // province (credits, child benefits) by differencing the same household with and without the housing input.
  // New Brunswick Residential Property Tax Allowance (gnb.ca property tax allowance page): income below 22,001: 300;
  // below 25,001: 200; below 30,001: 100; never more than the property tax; nothing at 30,001 or more.
  const nb = (inc, pt, extra = {}) => housing('nb', prof({ otherA: inc, ageA: 50, ...extra }), 'propertyTaxPaid', pt, 'provCredit');
  near(nb(20000, 3000), 300, 1e-9, 'NB allowance, income 20,000');
  near(nb(22000, 3000), 300, 1e-9, 'NB allowance, income 22,000 (the 300 tier runs to 22,001)');
  near(nb(22001, 3000), 200, 1e-9, 'NB allowance, income 22,001');
  near(nb(25000, 3000), 200, 1e-9, 'NB allowance, income 25,000');
  near(nb(25001, 3000), 100, 1e-9, 'NB allowance, income 25,001');
  near(nb(30000, 3000), 100, 1e-9, 'NB allowance, income 30,000');
  near(nb(30001, 3000), 0, 0, 'NB allowance, income 30,001');
  // Capped at the property tax paid: a 150 bill returns 150, not 300.
  near(nb(10000, 150), 150, 1e-9, 'NB allowance never exceeds the property tax paid');
  // Renters pay no property tax: nothing.
  near(nb(10000, 0), 0, 0, 'NB renter gets no property tax allowance');
  // A couple counts combined income: 12,000 + 12,000 = 24,000 -> the 200 tier.
  near(
    housing('nb', prof({ otherA: 12000, otherB: 12000, ageA: 50, ageB: 50, singlePerson: false }), 'propertyTaxPaid', 3000, 'provCredit'),
    200, 1e-9, 'NB allowance, couple on combined income',
  );
  // Provinces do not leak: in a province with no property-tax program of its own (BC, AB, SK, QC, PE, NL: the Ontario credit
  // and the NS rebate need other conditions) a 50-year-old owner on 20,000 gets nothing from property tax paid.
  for (const code of ['bc', 'ab', 'sk', 'qc', 'pe', 'nl', 'ns']) {
    const p0 = prof({ otherA: 20000, ageA: 50 });
    near(housing(code, p0, 'propertyTaxPaid', 3000, 'provCredit'), 0, 0, code + ': no property-tax credit leaks from the NB row');
    near(housing(code, p0, 'propertyTaxPaid', 3000, 'provSenior'), 0, 0, code + ': no property-tax seniors benefit leaks from the NB row');
  }

  // Nova Scotia Property Tax Rebate for Seniors (Senior Citizens Property Tax Rebate Regulations s. 3(b), 3(ba), 7): the
  // greater of 15 and half of the property tax, to a maximum of 800, for someone receiving GIS or an Allowance. Single 70,
  // OAS 9,150, other income 5,000 -> GIS income 5,000 (single table, positive).
  const ns = (inc, pt, extra = {}) => housing('ns', prof({ otherA: inc, oasA: 9150, ageA: 70, ...extra }), 'propertyTaxPaid', pt, 'provSenior');
  near(ns(9150 + 5000, 3000), 800, 1e-9, 'NS rebate: 0.5 x 3,000 = 1,500, capped at 800');
  near(ns(9150 + 5000, 1200), 600, 1e-9, 'NS rebate: half of 1,200');
  near(ns(9150 + 5000, 0), 0, 0, 'NS renter: no rebate');
  // Regulation s. 7: the greater of 15 and 50 percent of the tax: a 20 dollar bill gives 15.
  near(ns(9150 + 5000, 20), 15, 1e-9, 'NS rebate: the 15 dollar floor');
  // Income so high that GIS is 0 (single table ends at 23,112 of GIS income): no rebate.
  near(ns(9150 + 30000, 3000), 0, 0, 'NS rebate needs GIS: none at GIS income 30,000');
  // Just under the cutoff GIS is still positive (single table: 5.88 at 23,088): the rebate is paid.
  near(ns(9150 + 23088, 3000), 800, 1e-9, 'NS rebate while the GIS is still positive');
  // Not a pensioner (age 50): no GIS, no rebate.
  near(housing('ns', prof({ otherA: 5000, ageA: 50 }), 'propertyTaxPaid', 3000, 'provSenior'), 0, 0, 'NS rebate: no GIS at 50');
  // Allowance only: a survivor aged 61 with income 5,000 gets the Allowance for the Survivor (table 5): s. 3(b) counts it.
  near(housing('ns', prof({ otherA: 5000, ageA: 61, survivor: true }), 'propertyTaxPaid', 3000, 'provSenior'), 800, 1e-9, 'NS rebate: Allowance for the Survivor counts');
  // Couple, A 66 with OAS and B 62 (Allowance, table 4): eligible; one household rebate, 0.5 x 1,000 = 500.
  near(
    housing('ns', prof({ otherA: 9150 + 3000, otherB: 0, oasA: 9150, ageA: 66, ageB: 62, singlePerson: false }), 'propertyTaxPaid', 1000, 'provSenior'),
    500, 1e-9, 'NS rebate: couple, one pensioner, one household rebate',
  );

  // Manitoba Homeowners Affordability Tax Credit (2025 Form MB479, page 2, lines 22 to 28): the lesser of the base amount
  // (1,600 for 2026, Information Bulletin 126) and school taxes; the planner proxies school taxes by the property tax paid. No income test.
  const mbc = (inc, pt, extra = {}) => housing('mb', prof({ otherA: inc, ageA: 50, ...extra }), 'propertyTaxPaid', pt, 'provCredit');
  near(mbc(50000, 3000), 1600, 1e-9, 'MB homeowners credit: capped at 1,600');
  near(mbc(50000, 1000), 1000, 1e-9, 'MB homeowners credit: the property tax when smaller');
  near(mbc(100000, 3000), 1600, 1e-9, 'MB homeowners credit has no income test');
  near(mbc(300000, 3000), 1600, 1e-9, 'MB homeowners credit is paid above the 125,000 early-exit income');
  near(mbc(50000, 0), 0, 0, 'MB renter: no homeowners credit');
  // Seniors School Tax Rebate (2025 Form MB479, page 4, lines 42 to 52): age 65 or older, school taxes less the homeowners
  // credit (maximum 235), less 1.0 percent of family income over 40,000; family income under 63,500. Single 70 at 50,000: 235 - 0.01 x 10,000 = 135.
  const mbs = (inc, pt, extra = {}) => housing('mb', prof({ otherA: inc, ageA: 70, ...extra }), 'propertyTaxPaid', pt, 'provSenior');
  near(mbs(50000, 3000), 135, 1e-9, 'MB seniors rebate at 50,000');
  near(mbs(40000, 3000), 235, 1e-9, 'MB seniors rebate: maximum at 40,000');
  near(mbs(30000, 3000), 235, 1e-9, 'MB seniors rebate: maximum below 40,000');
  near(mbs(63500, 3000), 0, 1e-9, 'MB seniors rebate: nil at 63,500');
  near(mbs(80000, 3000), 0, 0, 'MB seniors rebate: nil above 63,500');
  near(mbs(50000, 0), 0, 0, 'MB seniors rebate: a renter gets none');
  near(housing('mb', prof({ otherA: 50000, ageA: 64 }), 'propertyTaxPaid', 3000, 'provSenior'), 0, 0, 'MB seniors rebate: not at 64');
  // The page says the rebate is based on school taxes less the credit received: with the whole property tax as the proxy,
  // the rebate cannot exceed what is left after the homeowners credit. Tax 1,000: credit 1,000, nothing left -> 0.
  // Tax 1,800: credit 1,600, 200 left -> 200 (below 235). Tax 1,835: 235 left -> the full 235.
  near(mbs(20000, 1000), 0, 1e-9, 'MB seniors rebate: nothing left after the homeowners credit on a 1,000 bill');
  near(mbs(20000, 1800), 200, 1e-9, 'MB seniors rebate: limited to the 200 left on a 1,800 bill');
  near(mbs(20000, 1835), 235, 1e-9, 'MB seniors rebate: the full 235 on a 1,835 bill');
  // Credit plus rebate never exceed the tax paid.
  {
    const o2 = withProv('mb', prof({ otherA: 20000, ageA: 70, propertyTaxPaid: 1000 }));
    // 108: the personal tax credit, 195 + 113 - 1% x 20,000
    check(o2.provCredit - 108 + o2.provSenior <= 1000 + 1e-9, 'MB credit plus rebate must not exceed the property tax paid');
  }
  // Couple, B is 65: the household qualifies; combined income 50,000 -> 135.
  near(
    housing('mb', prof({ otherA: 25000, otherB: 25000, ageA: 60, ageB: 65, singlePerson: false }), 'propertyTaxPaid', 3000, 'provSenior'),
    135, 1e-9, 'MB seniors rebate: couple with one 65-year-old',
  );

  // Manitoba Renters Affordability Tax Credit (2025 Form MB479, page 3, lines 29 to 40, with Information Bulletin 126's 2026 amounts): 625 a year to a
  // renter, no income test; a household with a person 65 or older gets 625 + max(0, 357.14 - 0.0089285 x income); the credit is the lesser of the rent paid
  // and that amount.
  const mbr = (inc, rent, extra = {}) => housing('mb', prof({ otherA: inc, ageA: 50, ...extra }), 'rentPaid', rent, 'provCredit');
  near(mbr(20000, 12000), 625, 1e-9, 'MB renters credit: 625 at low income');
  near(mbr(150000, 12000), 625, 1e-9, 'MB renters credit has no income test');
  near(mbr(20000, 0), 0, 0, 'MB owner (no rent): no renters credit');
  // Line 39: the lesser of the rent paid and the computed amount: 300 of rent gives 300.
  near(mbr(20000, 300), 300, 1e-9, 'MB renters credit is limited by the rent paid');
  // Single 70, income 20,000: 625 + (357.14 - 0.0089285 x 20,000 = 178.57) = 803.57.
  near(mbr(20000, 12000, { ageA: 70 }), 803.57, 1e-9, 'MB renters credit with the seniors top-up');
  // Income 0: 982.14 (line 31); rent 800 limits it to 800.
  near(mbr(0, 12000, { ageA: 70 }), 982.14, 1e-9, 'MB renters credit, senior at no income: 982.14');
  near(mbr(0, 800, { ageA: 70 }), 800, 1e-9, 'MB renters credit, senior, limited by 800 of rent');
  // Income 60,000: the reduction is capped at 357.14, so the credit is the 625 floor.
  near(mbr(60000, 12000, { ageA: 70 }), 625, 1e-9, 'MB seniors top-up is floored at 0');
  // Couple, B is 65, combined income 30,000: one credit 625 + (357.14 - 0.0089285 x 30,000 = 89.285) = 714.285.
  near(
    housing('mb', prof({ otherA: 15000, otherB: 15000, ageA: 60, ageB: 65, singlePerson: false }), 'rentPaid', 12000, 'provCredit'),
    714.285, 1e-9, 'MB renters credit: couple, one household credit, top-up once',
  );
});

it('7M: the programs in the engine rows', async () => {
  const { state, e } = await setup();
  // Engine: a single 70, retired, CPP 6,000 + OAS 9,150, owning with 3,000 property tax, inflation 0 (factor 1). The row
  // fields move by exactly the program amount compared with the same plan with no property tax.
  const engineRun = (prov, pt) => {
    Object.assign(state, { province: prov, singlePerson: true, ageA: 70, retireAgeA: 70, lifeExpectancyA: 95, incomeA: 0, pensionCoverage: 'none', inflation: 0, cppMonthlyA: 500, cppStartAgeA: 65, oasMonthlyA: 762.5, oasStartAgeA: 65, taxable: 0, traditional: 0, roth: 400000, cash: 50000, spending: 20000, healthcare: 0, dividendYield: 0, tenure: 'own', propertyTax: pt, propertyTaxGrowth: 0 });
    const row = e.simulate().rows.find((x) => x.age === 71);
    return { income: row.grossIncome, credit: row.benefitProvCredit, senior: row.benefitProvSenior };
  };
  // Income 15,150 (GIS income 6,000 > 0): NB allowance 300 (income under 22,001); NS rebate min(800, 1,500) = 800;
  // MB: homeowners credit 1,600 and seniors rebate 235 (income under 40,000).
  let e1 = engineRun('nb', 3000), e0 = engineRun('nb', 0);
  near(e1.credit - e0.credit, 300, 1e-6, 'engine, NB: allowance in the row');
  e1 = engineRun('ns', 3000); e0 = engineRun('ns', 0);
  near(e1.senior - e0.senior, 800, 1e-6, 'engine, NS: rebate in the row');
  e1 = engineRun('mb', 3000); e0 = engineRun('mb', 0);
  // The credit leaves less to draw, so the personal tax credit (less 1% of income) is a little higher too.
  near(e1.credit - e0.credit, 1600 + 0.01 * (e0.income - e1.income), 1e-6, 'engine, MB: homeowners credit in the row');
  near(e1.senior - e0.senior, 235, 1e-6, 'engine, MB: seniors rebate in the row');
});

it("Manitoba's personal tax credit (Form MB479 lines 7 to 19)", async () => {
  const { withProv } = await setup();
  const pc = (o) => withProv('mb', prof(o)).provCredit;
  near(pc({ otherA: 10000, ageA: 50 }), 95, 1e-9, '195 - 1% x 10,000');
  near(pc({ otherA: 10000, ageA: 65 }), 208, 1e-9, '195 + 113 - 100');
  near(pc({ otherA: 20000, otherB: 10000, ageA: 70, ageB: 66, singlePerson: false }), 316, 1e-9, '2 x 308 - 300, one claim for the couple');
  near(pc({ otherA: 10000, ageA: 40, dependents: [kid(5), kid(8)] }), 316, 1e-9, 'single parent: 195 + 195 + 26 - 100');
  near(pc({ otherA: 40000, ageA: 70 }), 0, 0, 'nil from 30,800');
});

it('7M: housing programs never rise with income', async () => {
  const { withProv } = await setup();
  // No phase-in: every new program is non-increasing in income (a rise would meet the known drawTaxable over-sell limitation
  // and break the gisIncomeRoom bisection). Scan 9,150 to 150,000 in 500 steps, single 70 owner and couple 66 renter.
  for (const [code, mk] of [
    ['nb', (y) => prof({ otherA: y, ageA: 70, oasA: 9150, propertyTaxPaid: 3000 })],
    ['ns', (y) => prof({ otherA: y, ageA: 70, oasA: 9150, propertyTaxPaid: 3000 })],
    ['mb', (y) => prof({ otherA: y, ageA: 70, oasA: 9150, propertyTaxPaid: 3000 })],
    ['mb', (y) => prof({ otherA: y / 2, otherB: y / 2, ageA: 66, ageB: 66, singlePerson: false, oasA: 9150, oasB: 9150, rentPaid: 12000 })],
  ]) {
    let prev = Infinity;
    for (let y = 9150; y <= 150000; y += 500) {
      const b = withProv(code, mk(y));
      const v = b.provCredit + b.provSenior;
      check(v <= prev + 1e-9, code + ': housing programs rise with income at ' + y + ' (' + prev + ' -> ' + v + ')');
      prev = v;
    }
  }
});

it('step cliffs and the withdrawal solvers (Nova Scotia rebate)', async () => {
  const { state, shared, canada } = await setup();
  // --- Step cliffs and the withdrawal solvers (7M review finding): the Nova Scotia rebate (800) ends the moment GIS ends, so a
  // small draw that crosses that income loses 800 of benefit. The solvers bracket the draw at 3 x need + 1 (6 x need + 1); the
  // net at the top of that bracket can then be below the need, and the bisection used to return the top with a negative net
  // (measured: single 70, OAS 9,150, property tax 3,000, other income 32,212, need 100: taken 301, net -563). They now widen the
  // bracket when, and only when, the net at its top is short of the need.
  state.province = 'ns';
  const p = { otherA: 32212, otherB: 0, dtcA: 0, dtcB: 0, penA: 0, penB: 0, ageA: 70, ageB: null, singlePerson: true, year: 0, oasA: 9150, oasB: 0, earnedA: 0, earnedB: 0, survivor: false, dependents: [], propertyTaxPaid: 3000 };
  // Before the cliff GIS is positive (it ends near other income 32,262), after it the rebate and the last GIS dollars are gone.
  let d = shared.drawTaxable(100000, 0, 100, p, 0, 0);
  check(d.net >= 100 - 1e-6, 'drawTaxable across the NS cliff: net ' + d.net + ' must cover the need of 100');
  check(d.net < 100 + 1500, 'drawTaxable across the NS cliff: net ' + d.net + ' must not be absurdly above the need');
  const t1 = canada.solveTraditionalForNet(100000, 100, 0, 0, p);
  check(t1.tradNet >= 100 - 1e-6, 'solveTraditionalForNet across the NS cliff: net ' + t1.tradNet + ' must cover the need of 100');
  const t2 = canada.solveTraditionalForNetFromNeed(100000, 100, 0, 0, p);
  check(t2.tradNet >= 100 - 1e-6, 'solveTraditionalForNetFromNeed across the NS cliff: net ' + t2.tradNet + ' must cover the need of 100');
  // Away from any cliff nothing changes: the draw nets the need to within the bisection tolerance.
  d = shared.drawTaxable(100000, 0, 1000, { ...p, otherA: 60000 }, 0, 0);
  near(d.net, 1000, 0.01, 'drawTaxable away from a cliff nets the need');
});

it('7M: Saskatchewan Low-Income Tax Credit and Seniors Income Plan', async () => {
  const { withProv } = await setup();
  // ===== 7M: child benefits, credits and seniors programs of SK, MB, NS, NB, NL and PEI (2026-27). =====
  // Each case cites its page. Lines: provChild (child benefits), provCredit (credits), provSenior (seniors programs).
  // --- Saskatchewan Low-Income Tax Credit (CRA Saskatchewan page 2026-27): 460 individual, 460 spouse or eligible dependant,
  // 181 a child (two children at most), family maximum 1,282, reduced above 39,345 and nil at 81,668. The reduction rate
  // 1,282 / (81,668 - 39,345) = 3.029 percent is derived (secondary).
  const slitcRate = 1282 / (81668 - 39345);
  let o = withProv('sk', prof({ otherA: 30000, ageA: 40 }));
  near(o.provCredit, 460, 1e-9, 'SLITC: a single person at 30,000');
  o = withProv('sk', par({ otherA: 20000, otherB: 19345, dependents: kidsAt(5, 10) }));
  near(o.provCredit, 460 + 460 + 2 * 181, 1e-9, 'SLITC: couple with two children at 39,345 gets the 1,282 maximum');
  o = withProv('sk', par({ otherA: 30000, otherB: 30000, dependents: kidsAt(5, 10) }));
  near(o.provCredit, 1282 - slitcRate * (60000 - 39345), 1e-9, 'SLITC: reduced above 39,345');
  o = withProv('sk', par({ otherA: 45000, otherB: 45000, dependents: kidsAt(5, 10) }));
  near(o.provCredit, 0, 1e-6, 'SLITC: nil at 81,668 and above (90,000 here)');
  o = withProv('sk', par({ otherA: 0, otherB: 0, dependents: kidsAt(1, 5, 10) }));
  near(o.provCredit, 1282, 1e-9, 'SLITC: only two children count');
  o = withProv('sk', prof({ otherA: 20000, ageA: 40, dependents: kidsAt(5) }));
  near(o.provCredit, 920, 1e-9, 'SLITC: a single parent of one: 460 and 460 for the eligible dependant (Act s. 39)');
  o = withProv('sk', prof({ otherA: 20000, ageA: 40, dependents: kidsAt(5, 10, 12) }));
  near(o.provCredit, 1101, 1e-9, 'SLITC: a single parent of three: 460 + 460 + one child amount of 181');
  o = withProv('sk', par({ otherA: 20000, otherB: 0, dependents: kidsAt(18) }));
  near(o.provCredit, 1101, 1e-9, 'SLITC: a child of 18 counts');

  // --- Saskatchewan Seniors Income Plan (saskatchewan.ca, April 2026): 360 a month for a single recipient (4,320 a year) falling to nil at
  // 4,560 of income excluding OAS and GIS; both spouses on OAS and GIS 325 each (7,800) nil at 7,440; one spouse under 60 360
  // (4,320) nil at 11,568; spouse on the Allowance 360 nil at 9,120. The straight line between the maximum at no income and the
  // published nil point is a reading (secondary).
  const sip = (pp) => withProv('sk', pp).provSenior;
  near(sip(prof({ otherA: 9150, oasA: 9150, ageA: 70 })), 4320, 1e-9, 'SIP: single, no other income');
  near(sip(prof({ otherA: 9150 + 2280, oasA: 9150, ageA: 70 })), 4320 * (1 - 2280 / 4560), 1e-9, 'SIP: single, halfway');
  near(sip(prof({ otherA: 9150 + 4560, oasA: 9150, ageA: 70 })), 0, 1e-9, 'SIP: single, nil at 4,560');
  near(sip(prof({ otherA: 9150 + 30000, oasA: 9150, ageA: 70 })), 0, 0, 'SIP: nothing once the GIS has ended');
  near(sip(prof({ otherA: 5000, ageA: 62 })), 0, 0, 'SIP: nothing for a 62-year-old without OAS');
  near(sip(par({ otherA: 9150 + 3720, otherB: 9150, oasA: 9150, oasB: 9150, ageA: 66, ageB: 66 })), 7800 * (1 - 3720 / 7440), 1e-6, 'SIP: couple both on OAS, halfway');
  // Seniors Income Plan Regulations s. 5(2): the maximum falls by 6.55 dollars for every dollar of reduction in the GIS. For a pensioner
  // whose spouse is not a pensioner (ESDC table 3) the base GIS is flat until income 9,184, so the benefit stays at the maximum, then
  // falls to nil at the published 11,808 (a straight line between).
  near(sip(par({ otherA: 9150 + 5784, otherB: 0, oasA: 9150, ageA: 66, ageB: 50 })), 4320, 1e-9, 'SIP: spouse under 60, still the maximum at 5,784');
  near(sip(par({ otherA: 9150 + 9184, otherB: 0, oasA: 9150, ageA: 66, ageB: 50 })), 4320, 1e-9, 'SIP: spouse under 60, the maximum up to 9,184');
  near(sip(par({ otherA: 9150 + 10496, otherB: 0, oasA: 9150, ageA: 66, ageB: 50 })), 2160, 1e-6, 'SIP: spouse under 60, halfway between 9,184 and 11,808');
  near(sip(par({ otherA: 9150 + 11808, otherB: 0, oasA: 9150, ageA: 66, ageB: 50 })), 0, 1e-6, 'SIP: spouse under 60, nil at 11,808');
  near(sip(par({ otherA: 9150 + 4560, otherB: 0, oasA: 9150, ageA: 66, ageB: 62 })), 4320 * (1 - 4560 / 9120), 1e-6, 'SIP: spouse on the Allowance, halfway');
});

it('7M: Manitoba Child Benefit and 55 PLUS junior component', async () => {
  const { withProv } = await setup();
  // --- Manitoba Child Benefit (gov.mb.ca mcb pages): 420 a child under 18, full at 15,000 or less; one to three children nil at
  // 20,435, four children 22,242, five 24,052 and six 25,864 (all published). The benefit falls in a straight line from the full
  // amount at 15,000 to nil at the published point (the shape between is a reading, secondary).
  let o = withProv('mb', par({ otherA: 7500, otherB: 7500, dependents: kidsAt(5, 10) }));
  near(o.provChild, 840, 1e-9, 'MCB: two children at 15,000');
  o = withProv('mb', par({ otherA: 8858.75, otherB: 8858.75, dependents: kidsAt(5, 10) }));
  near(o.provChild, 840 * 0.5, 1e-9, 'MCB: two children halfway to 20,435 (17,717.50)');
  o = withProv('mb', par({ otherA: 10217.5, otherB: 10217.5, dependents: kidsAt(5, 10) }));
  near(o.provChild, 0, 1e-9, 'MCB: nil at 20,435');
  o = withProv('mb', par({ otherA: 9000, otherB: 9000, dependents: kidsAt(1, 3, 5, 10) }));
  near(o.provChild, 1680 * (1 - (18000 - 15000) / (22242 - 15000)), 1e-9, 'MCB: four children at 18,000 (nil at 22,242)');
  o = withProv('mb', par({ otherA: 11121, otherB: 11121, dependents: kidsAt(1, 3, 5, 10) }));
  near(o.provChild, 0, 1e-9, 'MCB: four children are nil at 22,242');
  o = withProv('mb', par({ otherA: 12026, otherB: 12026, dependents: kidsAt(1, 3, 5, 8, 10) }));
  near(o.provChild, 0, 1e-9, 'MCB: five children are nil at 24,052');
  o = withProv('mb', par({ otherA: 12932, otherB: 12932, dependents: kidsAt(1, 2, 3, 5, 8, 10) }));
  near(o.provChild, 0, 1e-9, 'MCB: six children are nil at 25,864');
  o = withProv('mb', par({ otherA: 7500, otherB: 7500, dependents: kidsAt(18) }));
  near(o.provChild, 0, 0, 'MCB: an 18-year-old does not count');

  // --- Manitoba 55 PLUS, junior component (Regulation 64/90 s. 4, the tables): a person 55 or older who is not eligible for OAS gets
  // 647.20 a year (single, 161.80 a quarter) up to 8,930.40, then falling in 24 dollar bands to 55.60 in the last band
  // (9,722.41 to 9,746.40) and nil above; a couple 695.60 each up to 14,479.20, then 48 dollar bands to 52.00 (16,207.21 to
  // 16,255.20). The senior component (for OAS recipients) is not modeled.
  const jr = (pp) => withProv('mb', pp).provSenior;
  near(jr(prof({ otherA: 5000, ageA: 60 })), 647.2, 1e-9, 'junior 55 PLUS: single at 5,000');
  near(jr(prof({ otherA: 8930.4, ageA: 60 })), 647.2, 1e-9, 'junior 55 PLUS: single at 8,930.40');
  near(jr(prof({ otherA: 8940, ageA: 60 })), 630.0, 1e-9, 'junior 55 PLUS: first band (8,930.41 to 8,954.40)');
  near(jr(prof({ otherA: 9000, ageA: 60 })), 595.2, 1e-9, 'junior 55 PLUS: third band (8,978.41 to 9,002.40)');
  near(jr(prof({ otherA: 9746.4, ageA: 60 })), 55.6, 1e-9, 'junior 55 PLUS: last band');
  near(jr(prof({ otherA: 9746.41, ageA: 60 })), 0, 0, 'junior 55 PLUS: nil above 9,746.40');
  near(jr(prof({ otherA: 5000, ageA: 54 })), 0, 0, 'junior 55 PLUS: not at 54');
  // An OAS recipient is not eligible for the junior component; the senior component (income excluding OAS is 0) pays 4 x 161.80.
  near(jr(prof({ otherA: 5000, ageA: 65, oasA: 9150 })), 4 * 161.8, 1e-9, 'junior 55 PLUS: an OAS recipient gets only the senior component');
  near(jr(par({ otherA: 7000, otherB: 7000, ageA: 60, ageB: 60 })), 2 * 695.6, 1e-9, 'junior 55 PLUS: couple at 14,000, each person');
  near(jr(par({ otherA: 7250, otherB: 7250, ageA: 60, ageB: 60 })), 2 * 678.4, 1e-9, 'junior 55 PLUS: couple first band (14,479.21 to 14,527.20)');
  near(jr(par({ otherA: 8127.6, otherB: 8127.6, ageA: 60, ageB: 60 })), 2 * 52.0, 1e-9, 'junior 55 PLUS: couple last band');
  near(jr(par({ otherA: 8200, otherB: 8200, ageA: 60, ageB: 60 })), 0, 0, 'junior 55 PLUS: couple nil above 16,255.20');
  // The partner is 65 but not receiving OAS (deferring), so there is no Allowance and only the 60-year-old is paid.
  near(jr(par({ otherA: 7000, otherB: 7000, ageA: 60, ageB: 66, oasB: 0 })), 695.6, 1e-9, 'junior 55 PLUS: only the eligible partner is paid');
});

it('7M: Nova Scotia, New Brunswick, Newfoundland and Labrador and Prince Edward Island child benefits and credits', async () => {
  const { withProv, state } = await setup();
  // --- Nova Scotia Child Benefit (CRA Nova Scotia page; novascotia.ca childbenefit): 127.08 a month (1,524.96 a year) a child under
  // 18 below 26,000; from 26,000 to 33,999 the first child is full and later children half (762.48); nil from 34,000.
  let o = withProv('ns', par({ otherA: 10000, otherB: 10000, dependents: kidsAt(5, 10) }));
  near(o.provChild, 2 * 1524.96, 1e-9, 'NSCB: two children below 26,000');
  o = withProv('ns', par({ otherA: 15000, otherB: 15000, dependents: kidsAt(5, 10) }));
  near(o.provChild, 1524.96 + 762.48, 1e-9, 'NSCB: later children half at 30,000');
  o = withProv('ns', par({ otherA: 17000, otherB: 17000, dependents: kidsAt(5, 10) }));
  near(o.provChild, 0, 0, 'NSCB: nil at 34,000');
  // Affordable Living Tax Credit (CRA Nova Scotia page): 255 an individual or couple, 60 a child, less 5 percent of income over 30,000.
  o = withProv('ns', prof({ otherA: 25000, ageA: 40 }));
  near(o.provCredit, 255, 1e-9, 'NSALTC: single');
  o = withProv('ns', par({ otherA: 12500, otherB: 12500, dependents: kidsAt(5, 10) }));
  near(o.provCredit, 255 + 120, 1e-9, 'NSALTC: couple with two children');
  o = withProv('ns', par({ otherA: 16500, otherB: 16500, dependents: kidsAt(5, 10) }));
  near(o.provCredit, 375 - 0.05 * (33000 - 30000), 1e-9, 'NSALTC: reduced above 30,000');
  o = withProv('ns', prof({ otherA: 20000, ageA: 40, dependents: kidsAt(5) }));
  near(o.provCredit, 255 + 60, 1e-9, 'NSALTC: a single parent');
  o = withProv('ns', prof({ otherA: 35100, ageA: 40 }));
  near(o.provCredit, 0, 1e-9, 'NSALTC: nil at 35,100 for a single person');

  // --- New Brunswick (gnb.ca child tax benefit page; CRA New Brunswick page 2026-27).
  // Child Tax Benefit: 250 a child under 18 less 2.5 percent (one child) or 5 percent (more) of income over 20,000.
  o = withProv('nb', prof({ otherA: 25000, ageA: 40, dependents: kidsAt(5) }));
  near(o.provChild, 250 - 0.025 * 5000, 1e-9, 'NBCTB: one child at 25,000');
  o = withProv('nb', par({ otherA: 11000, otherB: 11000, dependents: kidsAt(5, 10) }));
  near(o.provChild, 500 - 0.05 * 2000 + 0, 1e-9, 'NBCTB: two children at 22,000 (earned income 0, no supplement, children under 8 gets no school supplement)');
  // Working Income Supplement: the lesser of 250 and 4 percent of earned income over 3,750, less 5 percent of income over 20,921.
  o = withProv('nb', prof({ otherA: 10000, earnedA: 10000, ageA: 40, dependents: kidsAt(4) }));
  near(o.provChild, 250 + 250, 1e-9, 'NBWIS: full 250 at earned income 10,000 (plus the child tax benefit 250)');
  o = withProv('nb', prof({ otherA: 5000, earnedA: 5000, ageA: 40, dependents: kidsAt(4) }));
  near(o.provChild, 250 + 0.04 * (5000 - 3750), 1e-9, 'NBWIS: phase-in at earned income 5,000');
  o = withProv('nb', prof({ otherA: 23000, earnedA: 23000, ageA: 40, dependents: kidsAt(5) }));
  near(o.provChild, (250 - 0.025 * 3000) + (250 - 0.05 * (23000 - 20921)), 1e-9, 'NBWIS: reduced above 20,921');
  // School Supplement: 100 a child aged 8 to 17 when income is 20,000 or less.
  o = withProv('nb', par({ otherA: 5000, otherB: 5000, dependents: kidsAt(9, 12) }));
  near(o.provChild, 500 + 200, 1e-9, 'NBSS: two children aged 9 and 12 at 10,000 (plus the child tax benefit 500)');
  o = withProv('nb', par({ otherA: 10000.5, otherB: 10000.5, dependents: kidsAt(9, 12) }));
  near(o.provChild, 500 - 0.05 * 1, 1e-9, 'NBSS: nothing above 20,000');
  // CRA NB page: 100 for each child born between January 1 2009 and December 31 2021 (July 2026 payment): ages 5 to 17 in 2026.
  o = withProv('nb', par({ otherA: 5000, otherB: 5000, dependents: kidsAt(4) }));
  near(o.provChild, 250, 1e-9, 'NBSS: a 4-year-old (born 2022) gets no school supplement');
  o = withProv('nb', par({ otherA: 5000, otherB: 5000, dependents: kidsAt(5) }));
  near(o.provChild, 250 + 100, 1e-9, 'NBSS: a 5-year-old (born 2021) gets the school supplement');
  o = withProv('nb', par({ otherA: 5000, otherB: 5000, dependents: kidsAt(6) }));
  near(o.provChild, 250 + 100, 1e-9, 'NBSS: a 6-year-old gets the school supplement');
  // HST credit: 300 an individual, 300 a spouse, 100 a child under 19 (300 for the first child of a single parent), less 2 percent over 35,000.
  o = withProv('nb', prof({ otherA: 30000, ageA: 40 }));
  near(o.provCredit, 300, 1e-9, 'NBHSTC: single');
  o = withProv('nb', prof({ otherA: 45000, ageA: 40 }));
  near(o.provCredit, 300 - 0.02 * 10000, 1e-9, 'NBHSTC: single reduced');
  o = withProv('nb', prof({ otherA: 30000, ageA: 40, dependents: kidsAt(5, 10) }));
  near(o.provCredit, 300 + 300 + 100, 1e-9, 'NBHSTC: single parent, first child 300');
  o = withProv('nb', par({ otherA: 30000, otherB: 30000, dependents: kidsAt(5, 10) }));
  near(o.provCredit, 300 + 300 + 200 - 0.02 * 25000, 1e-9, 'NBHSTC: couple with two children at 60,000');
  // Low-Income Seniors Benefit: 629 for a household that receives GIS or an Allowance (once per household).
  o = withProv('nb', prof({ otherA: 9150 + 3000, oasA: 9150, ageA: 70 }));
  near(o.provSenior, 629, 1e-9, 'NBLISB: a GIS recipient');
  o = withProv('nb', prof({ otherA: 9150 + 40000, oasA: 9150, ageA: 70 }));
  near(o.provSenior, 0, 0, 'NBLISB: nothing without GIS');
  o = withProv('nb', par({ otherA: 9150 + 3000, otherB: 9150, oasA: 9150, oasB: 9150, ageA: 66, ageB: 66 }));
  near(o.provSenior, 629, 1e-9, 'NBLISB: one benefit for a couple');

  // --- Newfoundland and Labrador (gov.nl.ca child benefit and income supplement pages).
  // Child Benefit: 157.33, 166.83, 179.16 and 192.50 a month for the first, second, third and each later child under 18, full below
  // 20,397 and nil at 38,193; the straight line reproduces the regulation rates (10.61, 21.86 and 33.94 percent).
  const nlcb = (n) => [157.33, 166.83, 179.16].slice(0, n).reduce((a, b) => a + b, 0) * 12 + Math.max(0, n - 3) * 192.5 * 12;
  o = withProv('nl', prof({ otherA: 20397, ageA: 40, dependents: kidsAt(5) }));
  near(o.provChild, 157.33 * 12, 1e-9, 'NLCB: one child at 20,397');
  o = withProv('nl', prof({ otherA: 29295, ageA: 40, dependents: kidsAt(5, 8) }));
  near(o.provChild, nlcb(2) * (1 - (29295 - 20397) / (38193 - 20397)), 1e-9, 'NLCB: two children partway');
  o = withProv('nl', par({ otherA: 10000, otherB: 10000, dependents: kidsAt(1, 3, 5, 8) }));
  near(o.provChild, nlcb(4) + 2 * 1800, 1e-9, 'NLCB: four children at 20,000 (8,349.84) plus the nutrition supplement for the two under five');
  o = withProv('nl', prof({ otherA: 38193, ageA: 40, dependents: kidsAt(5) }));
  near(o.provChild, 0, 1e-9, 'NLCB: nil at 38,193');
  // Income Supplement (gov.nl.ca, 2025 benefit year, the same maxima as the CRA 2026-27 page): basic 254, plus 266 phased in at 5.32
  // percent above 15,000 (so 520 at 20,000), spouse 69, 231 a child under 19, reduced at 9 percent above 40,000.
  o = withProv('nl', prof({ otherA: 10000, ageA: 40 }));
  near(o.provCredit, 254, 1e-9, 'NLIS: single at 10,000 (basic only)');
  o = withProv('nl', prof({ otherA: 17500, ageA: 40 }));
  near(o.provCredit, 254 + 0.0532 * 2500, 1e-9, 'NLIS: phase-in at 17,500');
  o = withProv('nl', prof({ otherA: 30000, ageA: 40 }));
  near(o.provCredit, 520, 1e-9, 'NLIS: single maximum');
  o = withProv('nl', par({ otherA: 15000, otherB: 15000, dependents: kidsAt(5, 10) }));
  near(o.provCredit, 520 + 69 + 462, 1e-9, 'NLIS: couple with two children at 30,000');
  o = withProv('nl', prof({ otherA: 45000, ageA: 40 }));
  near(o.provCredit, 520 - 0.09 * 5000, 1e-9, 'NLIS: reduced above 40,000');
  o = withProv('nl', prof({ otherA: 60000, ageA: 40 }));
  near(o.provCredit, 0, 0, 'NLIS: nil at 60,000');
  // Later years at 100% inflation (factor 2 in year 1): the Income Supplement stays (Reg. 32/16 s. 3.1); the Child Benefit's monthly amounts
  // double, its 20,397 limit and the 150 nutrition amount do not (Reg. 43/09 s. 8(1)). Nil at 20,397 + 2 x 17,796 = 55,989.
  const inflation = state.inflation;
  state.inflation = 100;
  o = withProv('nl', prof({ year: 1, otherA: 30000, ageA: 40 }));
  near(o.provCredit, 520, 1e-9, 'NLIS: still 520 once prices have doubled');
  o = withProv('nl', prof({ year: 1, otherA: 20397, ageA: 40, dependents: kidsAt(3) }));
  near(o.provChild, 3775.92 + 1800, 1e-9, 'NLCB: twice 1,887.96, and the same 1,800');
  o = withProv('nl', prof({ year: 1, otherA: 38193, ageA: 40, dependents: kidsAt(5) }));
  near(o.provChild, 1887.96, 1e-9, 'NLCB: half of 3,775.92, halfway from 20,397 to 55,989');
  state.inflation = inflation;
  // Seniors Benefit (gov.nl.ca): 1,882 up to 30,409, less 11.66 percent above, for someone 64 or older (either spouse).
  o = withProv('nl', prof({ otherA: 30409, ageA: 64 }));
  near(o.provSenior, 1882, 1e-9, 'NL Seniors Benefit: maximum at 30,409');
  o = withProv('nl', prof({ otherA: 40000, ageA: 64 }));
  near(o.provSenior, 1882 - 0.1166 * (40000 - 30409), 1e-9, 'NL Seniors Benefit: reduced');
  o = withProv('nl', prof({ otherA: 47000, ageA: 64 }));
  near(o.provSenior, 0, 1e-9, 'NL Seniors Benefit: nil above 46,550');
  o = withProv('nl', prof({ otherA: 20000, ageA: 63 }));
  near(o.provSenior, 0, 0, 'NL Seniors Benefit: not at 63');
  o = withProv('nl', par({ otherA: 10000, otherB: 10000, ageA: 64, ageB: 50 }));
  near(o.provSenior, 1882, 1e-9, 'NL Seniors Benefit: a couple with one person 64');

  // --- Prince Edward Island (CRA PEI page 2026-27; princeedwardisland.ca Island Essentials Benefit FAQ, 2026-04-23).
  // Child Benefit: 34.16 a month a child under 18 below 45,000, 24.16 from 45,000 to 80,000, nil above.
  o = withProv('pe', par({ otherA: 20000, otherB: 24999, dependents: kidsAt(5, 10) }));
  near(o.provChild, 2 * 34.16 * 12, 1e-9, 'PEICB: two children at 44,999');
  o = withProv('pe', par({ otherA: 20000, otherB: 25000, dependents: kidsAt(5, 10) }));
  near(o.provChild, 2 * 24.16 * 12, 1e-9, 'PEICB: two children at 45,000');
  o = withProv('pe', par({ otherA: 40000, otherB: 40000, dependents: kidsAt(5, 10) }));
  near(o.provChild, 2 * 24.16 * 12, 1e-9, 'PEICB: two children at 80,000');
  o = withProv('pe', par({ otherA: 40000.5, otherB: 40000.5, dependents: kidsAt(5, 10) }));
  near(o.provChild, 0, 0, 'PEICB: nil above 80,000');
  // Island Essentials Benefit: 310 a single, 365 a couple or single parent, to 95,000; prorated to the minimum 175 at 108,500
  // (single) or 114,000 (couple, single parent); 175 above. It has no upper income limit.
  o = withProv('pe', prof({ otherA: 50000, ageA: 40 }));
  near(o.provCredit, 310, 1e-9, 'IEB: single at 50,000');
  o = withProv('pe', prof({ otherA: 101750, ageA: 40 }));
  near(o.provCredit, 310 - 135 * 0.5, 1e-9, 'IEB: single halfway to 108,500');
  o = withProv('pe', prof({ otherA: 108500, ageA: 40 }));
  near(o.provCredit, 175, 1e-9, 'IEB: single at 108,500');
  o = withProv('pe', prof({ otherA: 300000, ageA: 40 }));
  near(o.provCredit, 175, 1e-9, 'IEB: still 175 at 300,000 (no income limit, so the early exit must not apply)');
  o = withProv('pe', par({ otherA: 52250, otherB: 52250 }));
  near(o.provCredit, 365 - 190 * 0.5, 1e-9, 'IEB: couple halfway between 95,000 and 114,000 (104,500)');
  o = withProv('pe', prof({ otherA: 20000, ageA: 40, dependents: kidsAt(5) }));
  near(o.provCredit, 365, 1e-9, 'IEB: a single parent gets 365');
});

it('7M review fixes: Manitoba 55 PLUS and Allowance recipients, band edges, indexing', async () => {
  const { withProv, yf } = await setup();
  // --- 7M review fixes ---
  // Manitoba 55 PLUS (Regulation 64/90 s. 2(3)(a)): not paid to a person who is eligible for OAS Act benefits, and the Allowance and the
  // Allowance for the Survivor are OAS Act benefits. A 62-year-old spouse of a pensioner and a 61-year-old survivor receive the Allowance,
  // so they get no junior component.
  let o = withProv('mb', par({ otherA: 9150 + 2000, otherB: 0, oasA: 9150, ageA: 66, ageB: 62 }));
  check(o.allowance > 0, 'the 62-year-old spouse receives the Allowance (test set-up)');
  // The Allowance recipient gets no junior component; the pensioner gets the senior component (Regulation 65/90 s. 2(4): income 2,000 is
  // band 41 (1,968 to 2,015.99), 84.70 a quarter).
  near(o.provSenior, 4 * 84.7, 1e-9, 'junior 55 PLUS: nothing for an Allowance recipient (only the pensioner senior component)');
  o = withProv('mb', prof({ otherA: 5000, ageA: 61, survivor: true }));
  check(o.allowance > 0, 'the 61-year-old survivor receives the Allowance for the Survivor (test set-up)');
  near(o.provSenior, 0, 0, 'junior 55 PLUS: nothing for a survivor on the Allowance for the Survivor');
  // A float sum just above the first threshold must stay in the first band (it was NaN: the band index came out 0).
  o = withProv('mb', prof({ otherA: 8930.400000000001, ageA: 60 }));
  check(Number.isFinite(o.provSenior) && Number.isFinite(o.total), 'junior 55 PLUS at 8930.400000000001 must be finite (got ' + o.provSenior + ')');
  near(o.provSenior, 630.0, 1e-9, 'junior 55 PLUS: just above 8,930.40 is the first band');
  o = withProv('mb', par({ otherA: 7239.600000000001, otherB: 7239.6, ageA: 60, ageB: 60 }));
  check(Number.isFinite(o.provSenior), 'couple junior 55 PLUS just above 14,479.20 must be finite');

  // Indexing: every row flagged amountsAndThresholds scales amounts and thresholds together, so a household whose income and
  // children are the same in real terms gets the benefit times the inflation factor (Saskatchewan, NL Seniors Benefit; MB, NB, NS, PEI rows are flat, and NL's other two are partly or not indexed).
  const f5 = yf.taxIndexFactor(5);
  check(f5 > 1.05, 'the inflation factor at year 5 should exceed 1 (got ' + f5 + ')');
  const scaled = (code, base) => {
    const a = withProv(code, { ...base, year: 0 });
    const b = withProv(code, { ...base, year: 5, otherA: base.otherA * f5, otherB: (base.otherB || 0) * f5, oasA: (base.oasA || 0) * f5, oasB: (base.oasB || 0) * f5 });
    return { a, b };
  };
  let r = scaled('sk', par({ otherA: 30000, otherB: 25000, dependents: kidsAt(5, 10) }));
  near(r.b.provCredit, r.a.provCredit * f5, 1e-6, 'SLITC scales with the inflation factor');
  r = scaled('sk', prof({ otherA: 9150 + 2280, oasA: 9150, ageA: 70 }));
  near(r.b.provSenior, r.a.provSenior * f5, 1e-6, 'SK Income Plan scales with the inflation factor');
  r = scaled('nl', par({ otherA: 15000, otherB: 14000, ageA: 65, ageB: 60, dependents: kidsAt(5, 8) }));
  near(r.b.provSenior, r.a.provSenior * f5, 1e-6, 'NL Seniors Benefit scales with the inflation factor');
});

it('NL Prenatal-Early Childhood Nutrition Supplement and the Manitoba 55 PLUS senior component', async () => {
  const { withProv } = await setup();
  // --- NL Prenatal-Early Childhood Nutrition Supplement (gov.nl.ca nutrition supplement page): 150 a month (1,800 a year) for each child
  // under five, paid with the NL Child Benefit to families eligible for it (income below 38,193). Pregnancy and the birth payment are not modeled.
  let o = withProv('nl', prof({ otherA: 20000, ageA: 40, dependents: kidsAt(3) }));
  near(o.provChild, 157.33 * 12 + 1800, 1e-9, 'PECNS: one child aged 3 at 20,000 (child benefit plus 1,800)');
  o = withProv('nl', prof({ otherA: 20000, ageA: 40, dependents: kidsAt(5) }));
  near(o.provChild, 157.33 * 12, 1e-9, 'PECNS: a 5-year-old gets no supplement');
  o = withProv('nl', par({ otherA: 10000, otherB: 10000, dependents: kidsAt(0, 4) }));
  near(o.provChild, (157.33 + 166.83) * 12 + 2 * 1800, 1e-9, 'PECNS: two children under five');
  o = withProv('nl', prof({ otherA: 38193, ageA: 40, dependents: kidsAt(3) }));
  near(o.provChild, 0, 1e-9, 'PECNS: not paid once the NL Child Benefit is nil (38,193)');

  // --- Manitoba 55 PLUS, senior component (Regulation 65/90 s. 2, current at 5 October 2026): quarterly amounts by total annual income
  // declared (income excluding OAS and GIS), for a pensioner (OAS recipient). Single (24 dollar bands): 161.80 at 0 to 23.99 down to
  // 13.90 at 816 to 839.99. Both spouses pensioners (48 dollar bands), each: 173.90 down to 39.10 at 1,488 to 1,535.99. A pensioner whose
  // spouse is not a pensioner and gets no Allowance (bands start 47.99 above the OAS): 161.80 down to 18.30 at 528 to 575.99. A pensioner
  // whose spouse is 60 to 64 on the Allowance: 173.90 down to 10.70 at 3,600 to 3,647.99. A survivor 60 to 64 on the Allowance for the
  // Survivor: as the both-pensioners table. The amounts below are annual (4 x the quarterly amount).
  const seniorMb = (pp) => withProv('mb', pp).provSenior;
  near(seniorMb(prof({ otherA: 9150, oasA: 9150, ageA: 70 })), 4 * 161.8, 1e-9, 'senior 55 PLUS: single at no income');
  near(seniorMb(prof({ otherA: 9150 + 24, oasA: 9150, ageA: 70 })), 4 * 157.5, 1e-9, 'senior 55 PLUS: single, second band (24 to 47.99)');
  near(seniorMb(prof({ otherA: 9150 + 839.99, oasA: 9150, ageA: 70 })), 4 * 13.9, 1e-9, 'senior 55 PLUS: single, last band');
  near(seniorMb(prof({ otherA: 9150 + 840, oasA: 9150, ageA: 70 })), 0, 0, 'senior 55 PLUS: single, nil at 840');
  near(seniorMb(par({ otherA: 9150, otherB: 9150, oasA: 9150, oasB: 9150, ageA: 66, ageB: 66 })), 2 * 4 * 173.9, 1e-9, 'senior 55 PLUS: couple both pensioners, each 173.90');
  near(seniorMb(par({ otherA: 9150 + 1535.99, otherB: 9150, oasA: 9150, oasB: 9150, ageA: 66, ageB: 66 })), 2 * 4 * 39.1, 1e-9, 'senior 55 PLUS: couple, last band');
  near(seniorMb(par({ otherA: 9150 + 1536, otherB: 9150, oasA: 9150, oasB: 9150, ageA: 66, ageB: 66 })), 0, 0, 'senior 55 PLUS: couple, nil at 1,536');
  near(seniorMb(par({ otherA: 9150, otherB: 0, oasA: 9150, ageA: 66, ageB: 50 })), 4 * 161.8, 1e-9, 'senior 55 PLUS: spouse not a pensioner, at no income');
  near(seniorMb(par({ otherA: 9150 + 623.98, otherB: 0, oasA: 9150, ageA: 66, ageB: 50 })), 4 * 18.3, 1e-9, 'senior 55 PLUS: spouse not a pensioner, last band (47.99 above 575.99)');
  near(seniorMb(par({ otherA: 9150 + 623.99, otherB: 0, oasA: 9150, ageA: 66, ageB: 50 })), 0, 0, 'senior 55 PLUS: spouse not a pensioner, nil above');
  near(seniorMb(par({ otherA: 9150, otherB: 0, oasA: 9150, ageA: 66, ageB: 62 })), 4 * 173.9, 1e-9, 'senior 55 PLUS: spouse on the Allowance, at no income');
  near(seniorMb(par({ otherA: 9150 + 3647.99, otherB: 0, oasA: 9150, ageA: 66, ageB: 62 })), 4 * 10.7, 1e-9, 'senior 55 PLUS: spouse on the Allowance, last band');
  near(seniorMb(par({ otherA: 9150 + 3648, otherB: 0, oasA: 9150, ageA: 66, ageB: 62 })), 0, 0, 'senior 55 PLUS: spouse on the Allowance, nil at 3,648');
  near(seniorMb(prof({ otherA: 20, ageA: 61, survivor: true })), 4 * 173.9, 1e-9, 'senior 55 PLUS: a survivor on the Allowance for the Survivor');
  near(seniorMb(prof({ otherA: 5000, oasA: 0, ageA: 70 })), 0, 0, 'senior 55 PLUS: nothing without OAS');
});
