// The Canadian engine in plain Node and made-up plans for the money and brute-force checks (step 6). A plan is set by its seed alone.
const R = new URL('../../../../src/', import.meta.url).href;
export const L = (r) => import(R + r);
export const YEAR = +(process.env.TAX_YEAR || 2027);
const Real = Date, PIN = Real.UTC(YEAR, 5, 15, 12);
globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(PIN); } static now() { return PIN; } };
export const { normalizeState } = await L('canada/core/inputs/normalize-state.js');
export const { variantContext } = await L('canada/core/projection/store-context.js');
export const { simulateWith } = await L('shared/core/projection/runs.js');
const { defaults } = await L('canada/core/inputs/defaults.js');
export const contextFor = (v) => variantContext(v, v);
export const run = (inputs) => simulateWith(contextFor(inputs));

function rng(seed) { // mulberry32
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const PROVINCES = ['on', 'qc', 'bc', 'ab', 'sk', 'mb', 'ns', 'nb', 'nl', 'pe'];
const LAWS = ['federal', ...PROVINCES.filter((p) => p !== 'pe')];

// `simple`: no lists of one-off events (the brute-force checks run hundreds of variants of each plan).
export function household(seed, { simple = false } = {}) {
  const r = rng(seed + 1), p = (x) => r() < x, n = (lo, hi, step = 1) => lo + step * Math.floor(r() * ((hi - lo) / step + 1)), pick = (a) => a[Math.floor(r() * a.length)];
  const kind = pick(['working', 'early', 'pension', 'low']), single = p(0.4), tags = [kind];
  const ageA = kind === 'working' ? n(28, 60) : kind === 'early' ? n(48, 63) : n(64, 78), ageB = Math.max(25, ageA + n(-9, 7));
  const big = kind === 'low' ? 0.12 : p(0.25) ? 2.5 : 1, bal = (hi) => (p(0.2) ? 0 : n(0, hi, 1000) * big);
  const h = {
    ...defaults, singlePerson: single, province: PROVINCES[seed % 10], ageA, ageB,
    retireAgeA: kind === 'working' ? Math.min(70, ageA + n(1, 20)) : ageA, retireAgeB: kind === 'working' ? Math.min(70, ageB + n(0, 20)) : p(0.2) ? Math.min(70, ageB + n(1, 6)) : ageB,
    lifeExpectancyA: n(Math.max(82, ageA + 5), 100), lifeExpectancyB: n(Math.max(82, ageB + 5), 100),
    incomeA: n(30, 220) * 1000, incomeB: n(0, 160) * 1000, matchA: p(0.4) ? n(1, 6) : 0, matchB: p(0.3) ? n(1, 6) : 0,
    rrspPctA: n(0, 100, 10), rrspPctB: n(0, 100, 10), tfsaPctA: n(0, 8), tfsaPctB: n(0, 8),
    spending: kind === 'low' ? n(14, 34) * 1000 : n(30, 130) * 1000, healthcare: n(0, 6000, 500),
    taxable: bal(900000), basisRatio: n(10, 100, 5), rrspA: bal(900000), rrspB: bal(600000), tfsaA: bal(200000), tfsaB: bal(200000), cash: bal(120000), cashReserve: n(0, 60000, 5000),
    returnRate: n(1, 9, 0.5), bondReturn: n(0, 5, 0.5), hysaRate: n(0, 4, 0.5), inflation: n(0, 4, 0.5), incomeGrowth: n(0, 4, 0.5), medicalInflation: n(0, 2, 0.5),
    dividendYield: n(0, 4, 0.5), qualifiedDivPct: n(0, 100, 25),
    bondYears: p(0.4) ? 0 : n(1, 8), withdrawalTiming: pick(['mid', 'start', 'end']), smoothWithdrawals: p(0.15), drawOrder: pick(['taxable', 'rrsp']), drawLine: pick(['none', 'none', 'zero', 'basic', 'age', 'oas', 'b14', 'b20']),
    tenure: pick(['own', 'rent']), homeValue: n(250, 1200, 10) * 1000, rent: n(8, 32) * 100, maintenance: n(0, 9000, 500), propertyTax: n(0, 8000, 500), homeInsurance: n(0, 2500, 100),
    cppMonthlyA: n(0, 1500, 50), cppMonthlyB: n(0, 1500, 50), cppStartAgeA: n(60, 70), cppStartAgeB: n(60, 70), oasStartAgeA: n(65, 70), oasStartAgeB: n(65, 70),
    pensionSplitEnabled: p(0.5),
  };
  h.mortgage = h.mortgagePrincipal = p(0.4) ? 0 : n(50, 600, 10) * 1000;
  h.mortgageYears = n(5, 30);
  const tag = (t, patch) => { tags.push(t); Object.assign(h, patch); };
  if (p(0.3)) tag('pension', { pensionCoverage: single ? 'a' : pick(['a', 'b', 'both']), pensionYearlyA: n(5, 70) * 1000, pensionYearlyB: n(5, 50) * 1000, pensionStartAgeA: n(55, 67), pensionStartAgeB: n(55, 67), pensionSurvivorPctA: pick([0, 60]), pensionSurvivorPctB: pick([0, 60]) });
  if (p(0.3)) tag('melt', { meltdownEnabled: true, meltdownStartAge: n(55, 66), meltdownEndAge: n(67, 80), meltdownBracket: pick([14, 20.5, 26]) });
  if (p(0.2)) tag('guard', { guardrailsEnabled: true });
  if (p(0.15)) tag('ltc', { ltcEnabled: true });
  if (p(0.3)) tag('locked', { lockedA: n(10, 500) * 1000, lockedB: p(0.4) ? n(10, 300) * 1000 : 0, lockedStartAgeA: n(55, 71), lockedStartAgeB: n(55, 71), lockedUnlockPctA: pick([0, 0, 25, 50]), lockedLawA: pick(LAWS), lockedLawB: pick(LAWS) });
  if (h.bondYears && p(0.4)) tag('bonds', { bondStart: pick(['build', 'held']), bondSizing: pick(['gross', 'net']), bondCapPct: pick([0, 20, 40]), bondGlideYears: pick([0, 5, 10]), bondTradPct: n(0, 100, 25), bondBuyStart: pick(['retire', 'now']), bondBuyYears: n(0, 5), bondNowTradPct: pick([0, 20]), bondNowRothPct: pick([0, 20]), bondNowTaxablePct: pick([0, 20]) });
  if (!single && p(0.35)) { const who = pick(['A', 'B']), a = who === 'A' ? ageA : ageB; tag('death', { survivorEnabled: true, survivorPartner: who, survivorDeathAge: a + n(1, 25), survivorSpendingPct: n(50, 100, 5) }); }
  if (kind === 'working' && p(0.2)) tag('spousal', { spousalPctA: n(0, 100, 25), spousalPctB: 0 });
  if (kind === 'working' && p(0.2)) tag('room', { rrspRoomA: n(20, 120) * 1000, rrspCatchUpA: n(0, 20) * 1000, tfsaRoomA: n(10, 100) * 1000, tfsaCatchUpA: n(0, 15) * 1000 });
  if (simple) return { inputs: normalizeState(h), tags };
  if (kind === 'working' && p(0.25)) { tag('buys', { tenure: 'rentThenBuy', buyAge: ageA + n(1, 10), buyCash: p(0.3), buyPriceBasis: pick(['market', 'budget']), fhsa: n(0, 24000, 1000), fhsaPctA: n(0, 5), fhsaPctB: n(0, 5) }); }
  const age = () => ageA + n(0, 25);
  if (p(0.3)) { const a = age(); tag('stream', { incomeSources: [{ amount: n(3, 50) * 1000, startAge: a, endAge: a + n(0, 12), owner: pick(['A', 'B']), kind: pick(['wages', 'other', 'self']), followGrowth: p(0.5), growth: 1 }] }); }
  if (p(0.3)) tag('onetime', { oneTimeIncome: [{ amount: n(5, 400) * 1000, age: age(), flat: p(0.5), kind: pick(['free', 'wages', 'ordinary', 'gain']), owner: pick(['A', 'B']), gainPct: n(0, 100, 25) }] });
  if (p(0.3)) tag('lump', { lumpExpenses: [{ amount: n(3, 80) * 1000, age: age(), repeatEvery: n(0, 8), untilAge: 90, flat: p(0.5) }] });
  if (p(0.2)) { const a = age(); tag('extra', { extraExpenses: [{ amount: n(2, 25) * 1000, startAge: a, endAge: a + 8 }] }); }
  if (p(0.2)) tag('tier', { spendingTiers: [{ amount: n(20, 90) * 1000, startAge: age(), endAge: 120 }] });
  if (p(0.25)) { const pr = n(5, 80) * 1000; tag('loan', { loans: [{ principal: pr, balance: pr, rate: n(0, 12), term: n(2, 15), extra: n(0, 200, 50), ...(p(0.4) ? { startAge: age() } : { type: pick(['amortized', 'revolving']) }) }] }); }
  if (p(0.2)) tag('child', { children: [{ birthYear: YEAR - n(0, 16), respBalance: n(0, 30000, 1000), respYearly: n(0, 5000, 500) }] });
  if (p(0.2)) { const own = p(0.4), a = age(); tag('asset', { otherAssets: [{ type: pick(['property', 'vehicle']), owned: own, buyAge: a, price: n(20, 400) * 1000, paid: n(10, 200) * 1000, carry: n(0, 6000, 500), sell: p(0.5) ? a + n(1, 15) : 'keep', owner: pick(['A', 'B', 'joint']) }] }); }
  if (kind === 'working' && p(0.2)) { const a = ageA + n(1, 5); tag('jobchange', { incomeChanges: [{ owner: 'A', unemployed: p(0.5), amount: n(0, 90) * 1000, benefitWeekly: 600, weeks: 30, startAge: a, endAge: a + n(0, 3), ...(p(0.5) ? { startMonth: n(2, 12) } : {}) }] }); }
  return { inputs: normalizeState(h), tags };
}
