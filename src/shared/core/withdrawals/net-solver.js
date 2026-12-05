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
// known, else NaN: the point (0, 0) (no draw, no net) then stands in for lo in the interpolation, and lo is assumed short, as
// the bisection assumes. Invariant: lo < hi, net(hi) >= target (evaluated), net(lo) < target (evaluated or assumed); a probe
// whose net is NaN counts as covering (the bisection's `net < target` test). Stops when net(hi) - target <= NET_TOL, or the
// bracket is at most `tolX` wide (an upward jump of the net across the target: its right side, to today's width), or after
// MAX_PROBES. With lo assumed, two covering probes in a row test lo itself once (a root at lo: no tax on the draw). A step that lands outside (lo, hi), or the third of three steps that each fail to halve the bracket, bisects, so
// the bracket at least halves every 3 probes: at most 3 x 24 + 3 probes when tolX is 2^-24 of the bracket. Writes NET_ROOT:
// x = hi, net = net(hi), the evaluated top (never re-evaluated here).
export function solveNet(netAt, target, lo, hi, netLo, netHi, tolX) {
  let fhi = netHi - target,
    ax = lo,
    af = netLo - target,
    loKnown = true,
    hiRun = 0;
  if (af !== af) {
    ax = 0;
    af = -target;
    loKnown = false;
  }
  let fhiS = fhi,
    afS = af,
    last = 0,
    prevW = hi - lo,
    slow = 0;
  for (let k = 0; k < MAX_PROBES; k++) {
    if (fhi <= NET_TOL || !(hi - lo > tolX)) break;
    let x = hi - ((fhiS - NET_AIM) * (hi - ax)) / (fhiS - afS);
    if (!loKnown && hiRun >= 2) {
      // Two covering probes in a row with lo still assumed short: the root may be lo itself (no tax on the draw, a 0% gain), so
      // test it once; if it covers it is the answer.
      x = lo;
      loKnown = true;
    } else if (slow >= 2 || !(x > lo && x < hi)) {
      x = (lo + hi) / 2;
      slow = 0;
    }
    const n = netAt(x),
      fx = n - target;
    if (fx < 0) {
      hiRun = 0;
      loKnown = true;
      lo = ax = x;
      af = afS = fx;
      if (last === -1) fhiS /= 2;
      last = -1;
    } else {
      hiRun++;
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
