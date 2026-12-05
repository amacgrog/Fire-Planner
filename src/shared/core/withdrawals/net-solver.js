// The draw solvers' root-finder: the gross draw whose net (after the tax it adds) covers a target, safeguarded Illinois

// The result of solveNet: the evaluated top of the final bracket (x) and its net. Scratch: written by every call, read right
// after it; nothing is kept from it.
export const NET_ROOT = { x: 0, net: 0 };
// A probe aims this far above the target, so a probe inside a linear piece of the tax lands a hair above it (covering) rather
// than a hair below; a top whose net is within NET_TOL of the target ends the search (a tenth of a cent).
export const NET_AIM = 1e-6;
export const NET_TOL = 1e-3;
const MAX_PROBES = 96;

// Finds a gross x in [lo, hi] whose net covers `target`, by regula falsi with the Illinois modification and a bisection
// safeguard. `netAt(x)` is the net cash of a gross draw x (gross less the tax and penalty it adds). Precondition: `netHi` is
// netAt(hi) and covers the target (the caller evaluates the top and handles a top that nets short). `netLo` is netAt(lo) when
// known, else NaN: lo is then priced first, and when it already covers it is the answer (a draw that adds no tax, a 0% gain, or
// a benefit phasing in: the bisection, which assumed lo short, ended within its final width of lo there). Measured on 19 planned
// households, pricing lo first beat leaving it assumed (3.3 probes a solve against 3.7 to 4.2). Invariant: lo < hi,
// net(hi) >= target, net(lo) < target (all evaluated); a probe
// whose net is NaN counts as covering (the bisection's `net < target` test). Stops when net(hi) - target <= NET_TOL, or the
// bracket is at most `tolX` wide (an upward jump of the net across the target: its right side, to today's width), or after
// MAX_PROBES. A step that lands outside (lo, hi), or the third of three steps that each fail to halve the bracket, bisects, so
// the bracket at least halves every 3 probes: at most 3 x 24 + 4 probes (lo included) when tolX is 2^-24 of the bracket. Writes NET_ROOT:
// x = hi, net = net(hi), the evaluated top (never re-evaluated here).
export function solveNet(netAt, target, lo, hi, netLo, netHi, tolX) {
  if (netHi - target <= NET_TOL || !(hi - lo > tolX)) {
    NET_ROOT.x = hi;
    NET_ROOT.net = netHi;
    return;
  }
  if (netLo !== netLo) {
    netLo = netAt(lo);
    if (!(netLo < target)) {
      NET_ROOT.x = lo;
      NET_ROOT.net = netLo;
      return;
    }
  }
  let fhi = netHi - target,
    ax = lo,
    af = netLo - target;
  let fhiS = fhi,
    afS = af,
    last = 0,
    prevW = hi - lo,
    slow = 0;
  for (let k = 0; k < MAX_PROBES; k++) {
    if (fhi <= NET_TOL || !(hi - lo > tolX)) break;
    let x = hi - ((fhiS - NET_AIM) * (hi - ax)) / (fhiS - afS);
    if (slow >= 2 || !(x > lo && x < hi)) {
      x = (lo + hi) / 2;
      slow = 0;
    }
    const n = netAt(x),
      fx = n - target;
    if (fx < 0) {
      lo = ax = x;
      af = afS = fx;
      if (last === -1) fhiS /= 2;
      last = -1;
    } else {
      hi = x;
      fhi = fhiS = fx;
      netHi = n;
      if (last === 1) afS /= 2;
      last = 1;
    }
    const w = hi - lo;
    slow = w > 0.5 * prevW ? slow + 1 : 0;
    prevW = w;
  }
  NET_ROOT.x = hi;
  NET_ROOT.net = netHi;
}
// Whether a bracket top that nets short of the target may still have a smaller covering draw below it, so the bisection fallback
// runs (the US solvers; Canada always runs it: DRAW_NET_MAY_DIP). A net that never falls as the draw grows, with a marginal rate
// of at most SHORT_RATE, has none. A state's all-or-nothing step (Rhode Island's retirement and Social Security modifications,
// New York's recapture, ...) makes the net fall by up to thousands of dollars, so a top can net short just past a step while a
// smaller draw covers. Measured on 384 planned RI / PA / CA / NY households (2026-12-05): 757 of 1.49M short tops had a covering
// draw the bisection finds; their top netted at most 22.5% short of the target or implied a marginal rate over 0.65 from lo.
// So the fallback runs when the top nets at most SHORT_GAP of the target short, when the average rate from lo to the top is over
// SHORT_RATE (netLo: NaN when lo is not priced, then priced here), or when the top's net is NaN (the bisection's covering test).
export const SHORT_GAP = 0.5;
export const SHORT_RATE = 0.65;
export function shortTopMayDip(netAt, target, lo, top, netLo, netTop) {
  if (netTop !== netTop || target - netTop <= SHORT_GAP * target) return true;
  if (!(top > lo)) return false;
  if (netLo !== netLo) netLo = netAt(lo);
  return 1 - (netTop - netLo) / (top - lo) > SHORT_RATE;
}
// The 24-step bisection the solvers ran before solveNet, kept as the fallback when the bracket's (capped) top nets short of the
// target: on a curve that is not monotone (a Canada benefit cliff) a midpoint inside the pool can still cover, and this finds it as
// it always did. Returns the final bracket's top; the caller clamps and prices it as before.
export function bisectNet(netAt, target, lo, hi) {
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (netAt(mid) < target) lo = mid;
    else hi = mid;
  }
  return hi;
}
