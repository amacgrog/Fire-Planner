// Whether a draw's net can fall as the draw grows enough to matter to the draw solvers (US: only past a state's step, guarded)

  // The draw solvers (drawTaxable, shared) price a draw's net with taxFor. Where the bracket's top, capped at the pool, nets short
  // of the need, a curve that dips can still cover the need at a smaller draw inside the pool, which only the old bisection finds.
  // The US taxFor holds no benefit that a draw ends (ACA and IRMAA are priced outside it), but some states have all-or-nothing
  // steps (Rhode Island's retirement and Social Security modifications, New York's recapture): a top just past one can net short
  // while a smaller draw covers. Running the bisection on every short top cost most of the solver's speed-up (1.49M short tops on
  // 384 planned RI / PA / CA / NY households, 2026-12-05), so the US runs it only where shortTopMayDip (net-solver.js) says a
  // covering draw is possible; Canada, whose income-tested benefits stop in steps everywhere, always runs it.
  export const DRAW_NET_MAY_DIP = false;
