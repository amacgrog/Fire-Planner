// Whether a draw's net can fall as the draw grows enough to matter to the draw solvers (US: no, the bisection fallback is skipped)

  // The draw solvers (drawTaxable, shared) price a draw's net with taxFor. Where the bracket's top, capped at the pool, nets short
  // of the need, a curve that dips (a benefit that stops in a step) can still cover the need at a smaller draw inside the pool,
  // which only the old bisection finds; a curve that does not dip has no such draw, and the pool is the answer. The US taxFor
  // holds no benefit that a draw ends (ACA and IRMAA are priced outside it); its few deliberate state steps (Ohio's $332 threshold
  // amount, AGI step tables) are small, and the fallback found no covering draw inside the pool in any of 85,176 drained-pool
  // solves of 19 planned households (2026-12-05, docs/superpowers/plans/2026-12-05-faster-draw-solver.md), while running it
  // there cost most of the solver's speed-up. So the US returns the capped top.
  export const DRAW_NET_MAY_DIP = false;
