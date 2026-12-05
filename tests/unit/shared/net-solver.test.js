// The draw solvers' root-finder (solveNet, src/shared/core/withdrawals/net-solver.js) on hand-built net curves with hand-computed
// answers: a linear piece, tax brackets, an upward step, a downward cliff, two crossings, a phase-in, a NaN probe, tiny and huge
// targets; plus bisectNet, the 24-step fallback, and shortTopMayDip, the US guard that decides when it runs. Plan: docs/superpowers/plans/2026-12-05-faster-draw-solver.md, section 5.1.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 54;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const W24 = 2 ** -24;
// at most 3 probes per halving of the bracket at tolX = 2^-24 of it, plus 4 (lo priced first included; the plan's bound)
const BOUND = 3 * 24 + 4;
async function load() {
  const w = await world();
  return w.load('shared/core/withdrawals/net-solver.js');
}
// A counting wrapper around a net curve.
function counted(f) {
  const g = (x) => {
    g.n++;
    return f(x);
  };
  g.n = 0;
  return g;
}
// Net of a gross g under a single filer's 2026-shaped brackets: 0 tax to 16,100, then 10% to 28,500, 12% to 66,500, 22% above.
function bracketNet(g) {
  let tax = 0;
  if (g > 16100) tax += 0.1 * (Math.min(g, 28500) - 16100);
  if (g > 28500) tax += 0.12 * (Math.min(g, 66500) - 28500);
  if (g > 66500) tax += 0.22 * (g - 66500);
  return g - tax;
}

it('a linear net (70%): the root t / 0.7 within a tenth of a cent in one probe (two when lo is priced first)', async () => {
  const { solveNet, NET_ROOT, NET_TOL } = await load();
  for (const netLo of [0, NaN]) {
    const f = counted((g) => 0.7 * g);
    // target 7,000: root 10,000
    solveNet(f, 7000, 0, 30001, netLo, 0.7 * 30001, 30001 * W24);
    c.expect(f.n).toBe(netLo === 0 ? 1 : 2);
    c.expect(NET_ROOT.net >= 7000 && NET_ROOT.net - 7000 <= NET_TOL).toBe(true);
    c.expect(NET_ROOT.x >= 10000 && NET_ROOT.x - 10000 <= NET_TOL / 0.7).toBe(true);
  }
});

it('tax brackets: the root in the 12% piece, net within a tenth of a cent, at most 6 probes, NET_ROOT holds the evaluated top', async () => {
  const { solveNet, NET_ROOT, NET_TOL } = await load();
  const f = counted(bracketNet);
  // target 50,000: in the 12% piece net = 0.88 g + 2,180 (tax 1,240 to 28,500), so g = 47,820 / 0.88 = 54,340.909090...
  solveNet(f, 50000, 50000, 150001, NaN, bracketNet(150001), 100001 * W24);
  c.expect(f.n <= 6).toBe(true);
  c.expect(NET_ROOT.net >= 50000 && NET_ROOT.net - 50000 <= NET_TOL).toBe(true);
  c.expect(Math.abs(NET_ROOT.x - 54340.90909090909) <= NET_TOL / 0.88 + 1e-6).toBe(true);
  // the net is the evaluated top's, to the bit
  c.expect(NET_ROOT.net).toBe(bracketNet(NET_ROOT.x));
  // from lo = 0 with the known net 0
  const g = counted(bracketNet);
  solveNet(g, 50000, 0, 150001, 0, bracketNet(150001), 150001 * W24);
  c.expect(g.n <= 6).toBe(true);
  c.expect(NET_ROOT.net >= 50000 && NET_ROOT.net - 50000 <= NET_TOL).toBe(true);
  c.expect(NET_ROOT.net).toBe(bracketNet(NET_ROOT.x));
});

it('an upward step across the target: the step\'s right side, within tolX, under the probe bound', async () => {
  const { solveNet, NET_ROOT } = await load();
  // net 0.5 g below 50,000, 0.5 g + 10,000 from 50,000 on; target 30,000: short at 25,000 just below, 35,000 at the step
  const net = (g) => (g < 50000 ? 0.5 * g : 0.5 * g + 10000);
  const f = counted(net);
  const tolX = 150000 * W24;
  solveNet(f, 30000, 0, 150000, 0, net(150000), tolX);
  c.expect(NET_ROOT.x >= 50000 && NET_ROOT.x - 50000 <= tolX).toBe(true);
  c.expect(NET_ROOT.net >= 30000).toBe(true);
  c.expect(f.n <= BOUND).toBe(true);
});

it('a downward cliff with the target above the pre-cliff net: the continuous crossing beyond it, in a few probes', async () => {
  const { solveNet, NET_ROOT, NET_TOL } = await load();
  // net 0.7 g below 50,000, 0.7 g - 5,000 from 50,000 on; target 40,000 (above the 35,000 before the cliff):
  // 0.7 g - 5,000 = 40,000 at g = 64,285.714285...
  const net = (g) => (g < 50000 ? 0.7 * g : 0.7 * g - 5000);
  const f = counted(net);
  solveNet(f, 40000, 0, 240001, 0, net(240001), 240001 * W24);
  c.expect(f.n <= 6).toBe(true);
  c.expect(NET_ROOT.net >= 40000 && NET_ROOT.net - 40000 <= NET_TOL).toBe(true);
  c.expect(Math.abs(NET_ROOT.x - 64285.71428571428) <= NET_TOL / 0.7 + 1e-6).toBe(true);
});

it('two crossings (a cliff inside the covering range): the result covers and lies in one of the two covering intervals', async () => {
  const { solveNet, NET_ROOT, NET_TOL } = await load();
  // net 0.7 g below 50,000, 0.7 g - 10,000 from 50,000 on; target 33,000: covers on [47,142.857..., 50,000) and from
  // 61,428.571... on
  const net = (g) => (g < 50000 ? 0.7 * g : 0.7 * g - 10000);
  for (const hi of [100000, 70000, 200000]) {
    const f = counted(net);
    solveNet(f, 33000, 0, hi, 0, net(hi), hi * W24);
    const x = NET_ROOT.x;
    c.expect(NET_ROOT.net >= 33000).toBe(true);
    c.expect((x >= 47142.857142857 && x < 50000) || (x >= 61428.571428571 && x <= hi)).toBe(true);
    c.expect(f.n <= BOUND && NET_ROOT.net - 33000 <= NET_TOL + 0.7 * hi * W24).toBe(true);
  }
});

it('a phase-in at lo (net above gross, lo not priced): lo itself, priced first, within one final bisection width of the old answer', async () => {
  const { solveNet, NET_ROOT, bisectNet } = await load();
  // net 1.2 g below 2,000, then 2,400 + 0.7 (g - 2,000); need 1,000 on [1,000, 3,001] (drawTaxable's bracket), net(lo) unknown
  const net = (g) => (g < 2000 ? 1.2 * g : 2400 + 0.7 * (g - 2000));
  const f = counted(net);
  const tolX = 2001 * W24;
  solveNet(f, 1000, 1000, 3001, NaN, net(3001), tolX);
  c.expect(NET_ROOT.x).toBe(1000);
  c.expect(NET_ROOT.net).toBe(1200);
  c.expect(f.n).toBe(1);
  // the bisection ends at the same place: lo plus one final width
  c.expect(bisectNet(net, 1000, 1000, 3001)).toBe(1000 + 2001 * W24);
});

it('a NaN probe counts as covering, as in the bisection; the search ends at tolX under the bound', async () => {
  const { solveNet, NET_ROOT } = await load();
  // NaN on (40,000, 60,000), 0.7 g elsewhere; target 35,000 (the root, 50,000, is inside the NaN range)
  const net = (g) => (g > 40000 && g < 60000 ? NaN : 0.7 * g);
  const f = counted(net);
  const tolX = 100000 * W24;
  solveNet(f, 35000, 0, 100000, 0, net(100000), tolX);
  // the bisection's own answer on this curve: the left end of the NaN range, to one final width
  c.expect(NET_ROOT.x >= 40000 && NET_ROOT.x - 40000 <= tolX).toBe(true);
  c.expect(f.n <= BOUND).toBe(true);
});

it('a tiny and a huge target: the net covers, the overshoot within max(a tenth of a cent, slope x tolX)', async () => {
  const { solveNet, NET_ROOT, NET_TOL } = await load();
  // $0.01 under the brackets (no tax below 16,100): root 0.01
  let f = counted(bracketNet);
  solveNet(f, 0.01, 0.01, 0.04, NaN, bracketNet(0.04), 0.03 * W24);
  // no tax: lo, priced first, covers it
  c.expect(NET_ROOT.x).toBe(0.01);
  c.expect(f.n).toBe(1);
  // $50,000,000 in the 22% piece (slope 0.78)
  const need = 50000000,
    hi = 3 * need + 1,
    tolX = (hi - need) * W24;
  f = counted(bracketNet);
  solveNet(f, need, need, hi, NaN, bracketNet(hi), tolX);
  c.expect(NET_ROOT.net >= need && NET_ROOT.net - need <= Math.max(NET_TOL, 0.78 * tolX)).toBe(true);
  c.expect(f.n <= BOUND).toBe(true);
});

it('a top that already covers within a tenth of a cent ends the search with no probe', async () => {
  const { solveNet, NET_ROOT } = await load();
  const f = counted((g) => g);
  solveNet(f, 100, 0, 100.0005, 0, 100.0005, 100 * W24);
  c.expect(f.n).toBe(0);
  c.expect(NET_ROOT.x).toBe(100.0005);
  c.expect(NET_ROOT.net).toBe(100.0005);
});

it('bisectNet is the old 24-step loop: lo plus one final width at zero tax, and a cliff\'s covering midpoint inside the pool', async () => {
  const { bisectNet } = await load();
  // zero tax, need 15,000 on [need, 3 need + 1]: the top need + (2 need + 1) / 2^24 (the old drawTaxable answer)
  c.expect(bisectNet((g) => g, 15000, 15000, 45001)).toBe(15000 + 30001 / 2 ** 24);
  // a pool in a dip: net covers 100 on [125, 210), short from 210 (net g / 4) to the pool at 250; the bisection on
  // [100, 250] finds the covering range's left end (125), never the short pool
  const dip = (g) => (g >= 125 && g < 210 ? g - 25 : g < 125 ? g - 25 : g / 4);
  const x = bisectNet(dip, 100, 100, 250);
  c.expect(x >= 125 && x - 125 <= 150 * W24).toBe(true);
  c.expect(dip(x) >= 100).toBe(true);
  // 24 probes, always
  const f = counted(dip);
  bisectNet(f, 100, 100, 250);
  c.expect(f.n).toBe(24);
});

it('probe counts on a grid of bracket targets: at most 8 probes everywhere, the net within a tenth of a cent', async () => {
  const { solveNet, NET_ROOT, NET_TOL } = await load();
  let worst = 0,
    ok = true;
  for (let need = 100; need <= 400000; need *= 1.37) {
    const f = counted(bracketNet);
    const hi = 3 * need + 1;
    solveNet(f, need, need, hi, NaN, bracketNet(hi), (hi - need) * W24);
    worst = Math.max(worst, f.n);
    if (!(NET_ROOT.net >= need && NET_ROOT.net - need <= NET_TOL)) ok = false;
  }
  c.expect(ok).toBe(true);
  c.expect(worst <= 8).toBe(true);
});

it('shortTopMayDip: a top just past a step runs the fallback (which finds the covering draw); a well-short top at a plausible rate does not', async () => {
  const { shortTopMayDip, bisectNet } = await load();
  // a state step: net 0.7 g below 15,000, 0.7 g - 3,000 from 15,000 on; target 10,000 (covered from 14,285.714... to 15,000)
  const step = (g) => (g < 15000 ? 0.7 * g : 0.7 * g - 3000);
  // the top 15,500 nets 7,850: 2,150 short, 21.5% of the target (within SHORT_GAP = 50%)
  c.expect(shortTopMayDip(step, 10000, 0, 15500, 0, step(15500))).toBe(true);
  const x = bisectNet(step, 10000, 0, 15500);
  c.expect(x >= 14285.714285714 && x < 15000 && step(x) >= 10000).toBe(true);
  // a plain 30% curve, the top 5,000 netting 3,500 against 10,000: 65% short at a 30% rate, no fallback
  c.expect(shortTopMayDip((g) => 0.7 * g, 10000, 0, 5000, 0, 3500)).toBe(false);
  // a top implying a rate over SHORT_RATE from lo: 10,000 netting 2,000 (80%) against 20,000 (90% short): the fallback runs
  c.expect(shortTopMayDip((g) => 0.2 * g, 20000, 0, 10000, 0, 2000)).toBe(true);
  // a NaN top: the bisection's covering test, so the fallback runs
  c.expect(shortTopMayDip((g) => NaN, 100, 0, 200, 0, NaN)).toBe(true);
  // lo not priced (NaN): priced here, once; 0.7 g from lo 10,000 to the top 12,000 is a 30% rate, 60% short of 30,000: no fallback
  const f = counted((g) => 0.7 * g);
  c.expect(shortTopMayDip(f, 30000, 10000, 12000, NaN, 8400)).toBe(false);
  c.expect(f.n).toBe(1);
});
