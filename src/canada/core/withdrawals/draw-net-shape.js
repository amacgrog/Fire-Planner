// Whether a draw's net can fall as the draw grows enough to matter to the draw solvers (Canada: yes, the income-tested benefits)

  // The Canada taxFor nets the income-tested benefits, and some stop in a step (the Nova Scotia seniors rebate with GIS, the New
  // Brunswick allowance tiers), so a draw's net can dip: where the bracket's top, capped at the pool, nets short of the need, the
  // old bisection still runs and finds a smaller covering draw inside the pool when one of its midpoints lands on it
  // (drawTaxable, the RRSP solvers; plan docs/superpowers/plans/2026-12-05-faster-draw-solver.md, review finding 1).
  export const DRAW_NET_MAY_DIP = true;
