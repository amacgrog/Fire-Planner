# Faster draw solver: one safeguarded root-finder for the withdrawal bisections

Status: plan, revision 2 (2026-12-05): revision 1 plus the Opus review's 17 findings (section 12).
 Nothing is built until the owner says go.
Branch: `claude/faster-solver-3bf13a` (worktree `faster-solver-3bf13a`), one PR against `main`.

## 1. Why

US planning spends most of its `taxFor` calls inside the withdrawal solvers. Each one is a fixed 24-step bisection (plus up to 12
widening steps in `drawTaxable` and the Canada solvers), one `taxFor` call per step, for an answer that is usually one straight
line away: inside a tax bracket the net of a draw is linear in its gross. Measured on 2026-12-05 (the npm-test perf session): about
68 `taxFor` calls per simulated year, about 90% of them in `drawTaxable` (34.5%), `solveTraditionalForNetFromNeed` (22%),
`solveTraditionalForNet` (18%) and `rothDraw` (13%). The conversion start search (#93) made planning about 2.3 times slower
(142 -> 334 ms per household), so these solvers now bound both the app's planning and `npm test`'s slowest guards
(`tests/bracket_search.js`, `tests/conversion_sizing.js`).

The owner chose this option (faster, the figures move by cents) over the exact one ("prepared profile" reuse inside `taxFor`,
bit-identical, about 1.3x), and rejected a run memo and checkpoint/resume (measured: 3.5% repeated runs, 24% repeated years).

## 2. Evidence from a throwaway prototype (not committed)

To size this plan, a prototype of the solver below was wired, uncommitted, into `drawTaxable`, `solveTraditionalForNet`,
`solveTraditionalForNetFromNeed` and `rothDraw` (US only; the split, inherited and Canada solvers untouched), with a global
`taxFor` call counter. 19 US households (the three gap households at life 95 and every 24th conversions-on household of the scan
grid), each planned (`storeContext` with the plan, the conversion start search at its 'quick' default) and run once, in Vitest
(Node 24):

| | `taxFor` calls | wall time (planning + run, 19 households) |
|---|---|---|
| bisection (HEAD) | 4,840,474 | 12.1 s / 14.0 s (two runs) |
| prototype | 1,008,528 (-79%) | 8.4 s / 9.0 s |

- Probes per solve (excluding the no-draw tax and the bracket top, which every solve evaluates): mean 3.7, median 4; 1-4 probes
  for 85% of solves, a tail up to 22 (a cliff or many kinks). The bisection made 24 to 36.
- Figures: 9 of the 19 end balances moved, by at most $1.06 after 40-odd years.
- Browser, `tests/conversion_sizing.js` (384 households, 4 workers): see section 8.1 for the numbers (filled in below).
- **These are US numbers only** (review 2): the prototype never touched Canada, the split solver or the inherited solver, and
  Canada is where the benefit cliffs, the widening and the phase-in live. The `drawTaxable` change reached the Canada build too,
  but nothing Canadian was measured; task 4 measures Canada on its own (section 8).

So the call count falls by about 4.8x but the planning time by about 1.3x (browser) to 1.45x (Vitest), not 2x: `taxFor` was only
part of planning's cost. The expectation set for this work is therefore **about 1.3-1.7x faster planning** (1.28x on `conversion_sizing`'s noisy
mean, 1.66x on the `bench_planning` gap households, section 8.1), not 2x (section 8 says how it is measured,
and section 10 what else would close the gap later).

## 3. Scope

The 24-step `taxFor` bisections, in both countries:

| site | file | bracket today | notes |
|---|---|---|---|
| `drawTaxable` | `src/shared/core/withdrawals/draws.js` | `[need, 3 need + 1]`, widened (doubling, at most 12 times, up to the pool) when the top nets short | **shared: both countries** (the Canada `taxFor` nets the income-tested benefits, so its curve has the benefit cliffs) |
| `solveTraditionalForNet` | `src/us/core/withdrawals/draws.js` | `[0, min(bal, 6 t + 1)]` | US; penalty term |
| `solveTraditionalForNetFromNeed` | same | `[need, 6 need + 1]`, result `min(bal, hi)` | US; penalty term |
| `solveSplitForNet` | same | either of the two above | sets `profile.ownerShareA` on every probe; must leave it at the result's share |
| `rothDraw` | same | `[0, min(avail, 6 t + 1)]` | the probe is `cost(g)`: the per-account split (`rothSlotSplit`), a `taxFor` call only when earnings are drawn |
| `takeInherited` (traditional rows) | same | `[0, min(bal, 6 need + 1)]` | sets `profile.inhExtra*` (and `inhExcl*`) on every probe; the final probe must be at the result |
| `solveTraditionalForNet` | `src/canada/core/withdrawals/draws.js` | `[0, min(bal, 3 t + 1)]`, widened | Canada |
| `solveTraditionalForNetFromNeed` | same | `[need, 6 need + 1]`, widened | Canada |

Out of scope (no `taxFor`, or not hot): the conversion fill's `ordinaryAt` bisection (`roth-conversion.js`, arithmetic only),
`gisIncomeRoom` (`benefits.js`, "not hot"), the 162(l) consistent-deduction search (`run-projection.js`, tolerance $0.01 on a
different quantity), the pension-split ternary search (`tax.js`). They keep their code.

## 4. The solver

One new engine module, `src/shared/core/withdrawals/net-solver.js` (topic folder `withdrawals/`; line-1 purpose comment; no store
import; `npm run analyze` after adding it). It exports:

```js
// The draw solvers' root-finder: the smallest-gross-found x in [lo, hi] whose net covers `target`.
export const NET_ROOT = { x: 0, net: 0 }; // scratch: written by solveNet, read right after the call
export function solveNet(netAt, target, lo, hi, netLo, netHi, tolX) { ... }
```

- `netAt(x)` is the caller's closure: the net cash of a gross draw `x` (gross less the tax it adds, less any penalty). The callers
  already build one per solve (`incrementalTax`, `cost`, `netAt`); the US traditional solvers gain one.
- **Precondition:** `netHi >= target` (the caller has evaluated the top and handles a top that nets short, see below). `netLo` is
  the net at `lo` when known (`lo = 0`: exactly 0 for the pure solvers, since `taxFor` at `traditionalGross + 0` is the base tax to the bit; for
  `solveSplitForNet` the probe at 0 rewrites `ownerShareA` to `attrA / gross`, which can differ from the share in force in the last
  bit, so 0 there is the known value up to an ulp of tax, harmless; review 12), else
  `NaN`, in which case the known point `(0, 0)` (no draw, no net) stands in for `lo` in the first interpolations and `lo` itself is
  assumed short, as the bisection assumes today.
- **Invariant:** `lo < hi`, `net(hi) >= target` (evaluated), `net(lo) < target` (evaluated or assumed, as today).
- **Step:** regula falsi through the left point and `(hi, net(hi))`, aiming at `target + AIM` (AIM = $0.000001, so a probe inside
  a linear piece lands a hair above the target rather than a hair below), with the **Illinois** modification (an endpoint kept
  twice in a row has its stored value halved in the interpolation, so one-sided convergence at a kink is broken). A probe outside
  `(lo, hi)`, or a bracket that has not halved in two steps, takes a **bisection** step instead (the safeguard, see "The probe bound" below).
- **Stop** when `net(hi) - target <= TOL_F` ($0.001, a tenth of a cent) or `hi - lo <= tolX`, or after a hard cap of 96 probes
  (never reached in the prototype; the cap only bounds a bad input).
- **Result:** `NET_ROOT.x = hi`, `NET_ROOT.net = net(hi)`: the evaluated top, never re-evaluated, so a pure caller saves today's
  final `taxFor` call. The two callers whose probes write the profile (`solveSplitForNet`, `takeInherited`) re-evaluate at the
  result as they do today, so the profile is left at the result's values.
- **`tolX`**: the bracket width the bisection ends at today, `(hi - lo) * 2^-24` of the bracket the solve starts on (after any
  widening). Under the invariant a root can sit *at* a jump only where the net jumps **up** across the target (a step in the tax
  that falls, or a benefit that starts): there the answer is the jump's right side to the same width as today (the prototype: 22-23
  probes). A **downward** cliff (a benefit or credit lost) with the target above the pre-cliff net has its root at a continuous
  crossing beyond the cliff, and `TOL_F` stops there in a few probes. Where the net is continuous, `TOL_F` stops it long before
  `tolX`.
- **NaN.** A probe whose net is `NaN` is treated as covering (it becomes `hi`), exactly as the bisection's `net < target` test
  treats it; a test pins this.
- **The probe bound** (review 3): the safeguard forces a bisection after **two** consecutive interpolation steps that each fail to
  halve the bracket, so the bracket at least halves every 3 probes: at most 3 x 24 + 3 = 75 probes on any input (the review's
  random search over 200,000 jump curves reached 50), with the hard cap of 96 as a backstop. Forcing it after one step was
  considered and rejected: an ordinary first interpolation from a wide bracket often lands just short of the root without halving
  the bracket, so the cheap common case would pay an extra bisection. The worst case is a few times today's 24-36 probes, the
  common case a sixth of it.

### 4.1 What the contract keeps

| today | after |
|---|---|
| returns the top of the final bracket, so the net covers the target (`net >= target`) on a monotone curve | same: always the evaluated top |
| overshoot of the net: up to the bracket width, about 1.2e-7 x need (`drawTaxable`) to 3e-7 x need (`FromNeed`): ~1-3 cents at $100,000 | at most min(`TOL_F`, slope x `tolX`): $0.001 when the stop is on `TOL_F`, typically $0.000001; on a `tolX` stop (an upward jump, or a huge need) the same as today (a $50M need: $5.15 either way) |
| at a jump: the right side, to a width of 2^-24 of the bracket | same width, same side |
| a non-monotone curve (a cliff where drawing more lowers the net): some crossing in the bracket, "a valid draw, not necessarily the smallest sale" (`canada-benefits.md`) | the same guarantee; it may be another crossing than the bisection's (counted in section 8.2) |
| a target the bracket cannot reach (the pool or balance nets short): the top (`min(pool, hi)`) and its net, **or**, on a non-monotone curve, a smaller covering draw the bisection's midpoints meet inside the pool | **unchanged: the old 24-step bisection runs** in this case (review 1), so the answer is today's to the bit; it is reached only when the capped top nets short, which is rare (the pool runs out) |
| `drawTaxable` widening only when the top nets short | kept, unchanged; the widening's last evaluation is the solve's `netHi`, and its last short top is a known `netLo` |
| a phase-in (net above gross near `need`, Canada's known over-sell) | the same answer within `tolX`: the bracket assumes `need` short, as today |
| `targetNet <= 0` early returns (`rothDraw`'s handback of a fraction-of-a-cent overshoot, the guards) | unchanged; the overshoot they absorb only gets smaller |

### 4.2 Caller changes (each solver keeps its signature, return shape and bracket)

- **The top is capped at the pool first.** `drawTaxable`, `solveTraditionalForNetFromNeed` (both countries) and `solveSplitForNet`
  with `fromNeed` (review 10) bisect today on a bracket that can reach past the pool or balance, then clamp (`min(pool, hi)`).
  After: `top = min(pool, hi)` (and `lo = min(lo, top)`); evaluate the net at `top`; if it covers, `solveNet` on `[lo, top]`.
  **If it is short, today's 24-step bisection runs unchanged** on today's bracket and returns today's answer (review 1: on a
  Canada benefit cliff a midpoint inside the pool can cover even when the whole pool does not, and the bisection finds it; the
  fast path must not sell the whole pool for a short net). The old loop is kept as one shared function, `bisectNet(netAt, target,
  lo, hi)` in `net-solver.js` (the same arithmetic as today's loops, returning `hi`), so it is not copied into eight sites.
  `solveTraditionalForNet` and `rothDraw` already cap their top.
- **`drawTaxable`'s widening** (review 9): the loop re-evaluates each new top (`top = min(pool, 2 top)`, then its net), so the
  last top it reaches has an evaluated net, which is the solve's `netHi` when it covers, and the last short top is a known `netLo`.
  (Today's loop does not evaluate the final `hi` after the 12th doubling or after reaching the pool; the bisection did not need it.)
  If the widened top is still short, the bisection fallback above runs on today's bracket.
- **The two US brackets stay.** `solveTraditionalForNet` (`[0, ...]`) and `solveTraditionalForNetFromNeed` (`[need, ...]`) keep their
  brackets and names, and the bucket and historical paths keep calling the one they call. Their documented ~1e-7 disagreement
  shrinks to within `TOL_F`, which is the "unified deliberately" the docs wait for; folding them into one function is left for a
  later cleanup (it touches every caller and every strategy's argument), recorded in `engine.md`.
- **Early returns.** Canada `solveTraditionalForNet` has no `bal <= 0 || target <= 0` guard today (review 13): with `target <= 0`
  the invariant fails at `lo = 0`. It gets the same guard as the US one (`{ fromTrad: 0, tradNet: 0 }`); every Canada caller
  checks `need > 0` first (verified in task 2 by grep, and a test calls it with `target <= 0`).
- `solveSplitForNet`: the closure sets `profile.ownerShareA` for each probe as today; after `solveNet` the final evaluation at
  `fromTrad = min(bal, x)` stays (it sets the share and the net).
- `takeInherited`: `netAt` as today; the final `netAt(x)` stays.
- `rothDraw`: the probe closure keeps the `cost(g)` object of the latest probe that covers (`!(c.net < target)`, the same test
  `solveNet` makes, so a `NaN` probe is kept as `hi` is; review 11), and the top's object from the first evaluation; the result's
  object is then the one for `NET_ROOT.x`, and the final `cost(gross)` call is dropped.

### 4.3 Engine rules this respects

- An engine module: no store import, context first where it takes one (`solveNet` takes no context: it never calls `taxFor`
  itself), `tests/engine_purity.js` passes; `NET_ROOT` is registered in `tests/engine-purity.json` as `scratch` in the same commit
  (every field its reader uses is written by the call: the readers read it right after `solveNet`).
- Hot path: no per-probe allocation in `solveNet`; one closure per solve, as `drawTaxable` and `rothDraw` already allocate (the US
  traditional and Canada solvers gain one, an allocation the year did not make before: about 4 per simulated year against the ~50
  `taxFor` calls they save, shown by the benches; `rothDraw` keeps allocating per probe, now 4 probes instead of 25). `tests/bench_runs_interleaved.js
  --warm-analysis` is run to show no shape slip (the closures passed to `solveNet` are several; the call inside it is polymorphic,
  which costs little next to `taxFor`, and the bench shows it).
- The MAGI iteration is untouched: no new state across passes, nothing for the snapshot. The draws feed the same `wd` fields.

## 5. Tests

### 5.1 New: `tests/unit/shared/net-solver.test.js` (both projects; counted checks, exact comparisons only)

`solveNet` on hand-built `netAt` curves with hand-computed answers (literals or the written-out tolerance form, never
`toBeCloseTo`):

1. Linear (net = 0.7 g): the root `t / 0.7` within `TOL_F`, in one probe; `netLo` known and `NaN`.
2. Piecewise linear with 3 kinks (0 below 16,100, then 10%, 12%, 22%): net within `[t, t + TOL_F]`; at most 6 probes.
3. An **upward** step (the net jumps up across the target at g = 50,000): the result is the step's right side, `hi - lo <= tolX`,
   net >= target; probes at most 3 x 24 + 3 (review 3, 4).
3b. A **downward** cliff (net falls by 5,000 at g = 50,000) with the target above the pre-cliff net: the result is the continuous
   crossing beyond the cliff, within `TOL_F`, in at most 6 probes.
4. Non-monotone (a cliff with two crossings), declared as such in the case table: the result covers the target and lies in one of
   the two hand-computed crossing intervals (no "`tolX` below nets short" check, which fails on a `TOL_F` stop; review 14).
4b. The fallback (review 1): a capped pool sitting in the dip after a cliff (net covers on [125, 210), short from 210 to the pool
   at 250, need 100): the solver returns today's bisection answer (about 125), never the pool; and the Nova Scotia case of
   `benefits.test.js` with the pool placed in its dip.
4c. NaN probe: treated as covering. `target <= 0` on the Canada solver: the new guard's zero result.
4d. Tiny and huge needs ($0.01, $50,000,000): net covers; the huge one's overshoot is bounded by slope x `tolX`.
5. A phase-in near `lo` (`netLo` `NaN`, net(lo) above the target): returns within `tolX` of `lo`, as the bisection does.
6. Probe count bound: every curve above stays under the hard cap; the counter is the test's own (a counting `netAt` wrapper).
7. `NET_ROOT` holds the evaluated top's x and net (the net equals `netAt(NET_ROOT.x)` to the bit).

Plus a parity block against a copy of the old 24-step bisection (a test helper, the reference, not code under test) on real
profiles through the world: `drawTaxable`, both US traditional solvers, `rothDraw` (through `takeRoth` on a ledger with
earnings), the split and inherited solvers, both Canada solvers, over a grid of needs ($1 to $400,000), incomes and states
(TX, CA, NY), filing statuses, a Canada GIS cliff and the Nova Scotia cliff of `benefits.test.js`: on every monotone case the new
answer's net is within `[target, target + TOL_F]` and its gross within the old bracket's final width plus `TOL_F / (1 - top rate)`
of the old answer, where each case's top marginal rate is given by hand in the case table (rule 2); cliff cases are declared up
front in the table, not detected, and for them both answers cover the need. The counted total is asserted in `afterAll`. Run alone and shuffled
(`npx vitest run tests/unit/shared/net-solver.test.js --sequence.shuffle`) and on Node 22 and 24 (it compares engine output in one
process only, so it should agree on both).

### 5.2 Existing tests that pin the bisection's exact answer (expected to change)

Found by `grep` (bisect, the solver names, `2 ** 24`): `tests/unit/us/order-draw.test.js` (`sale(need) = need + (2 need + 1) /
2 ** 24`: becomes the new solver's hand answer), `split-draw.test.js`, `penalized-drain.test.js`, `mix-fallthrough.test.js`,
`free-room.test.js`, `conversion-fill-draw.test.js`, `bridge.test.js`, `self-employment.test.js`, `shared/moves.test.js`,
`helpers/bond-refill.js`, `helpers/historical-parity.js` (its ~$2 tolerance blames the bracket difference: re-measured, tightened
if it now holds smaller), `canada/benefits.test.js` (the cliff checks keep their meaning), `tests/se_health.js` and
`tests/inherited_accounts.js` (pinned hashes), `tests/solver_primitives.js`. That list is only the grep hits (review 15): tests
that pin engine-run values without naming the solvers move too (`tests/end_value_us.js`, `tests/cliff_guard.js`'s 62,600
stay-under, `golden.js`'s `assertClose` at 1e-9 relative, ...), so task 4 lists **every** failure of a full `npm test` and
`npm run test:ui` run on the branch, with its old and new value. Each change is made only where the test pins the
bisection's arithmetic (a hand formula of the old answer, a pinned hash), never to make a behavior test pass: a failure of any
other kind is investigated as a possible bug. The plan's task 4 lists every changed expectation with its old and new value in the
batch notes.

### 5.3 Baselines (needs the owner's explicit OK)

`tests/golden.js` expectations and the snapshot baselines (`npm run snapshot:update`: `tests/snapshots/*.json`, `ui_*.json`) will
move by cents. They are updated only after the owner has seen the measured sizes (section 8.2) and said yes, in one commit that
says so ("intended behavior change: the faster draw solver; owner OK 2026-12-xx").

## 6. Tasks (one PR, commits in this order)

1. **The solver and its unit tests.** `net-solver.js`, `tests/engine-purity.json` (`NET_ROOT`), `tests/unit/shared/net-solver.test.js`
   (section 5.1 items 1-7), `npm run analyze` (module map). No caller yet: every other test and the snapshots are untouched.
2. **The shared and Canada solvers.** `drawTaxable` (`shared/.../draws.js`) and the two Canada solvers on `solveNet`. Run
   `npm run test:unit:canada`, the Canada snapshot diff (measure only, no update), `tests/bench_canada.js --base`.
3. **The US solvers.** `solveTraditionalForNet`, `solveTraditionalForNetFromNeed`, `solveSplitForNet`, `rothDraw`, `takeInherited`
   on `solveNet`. Then the parity block of 5.1. Then one bounded tuning pass on the probe histogram (the first probe's slope: the
   `(0, 0)` anchor against the evaluated `lo`, or `AIM`), kept only if it lowers the mean probes without touching the contract.
   Tasks 2-3 change the output, so `npm test` is red from task 2 until the owner-approved task 5 (review 16). They are kept
   local (committed on the branch, not pushed) until then, so no CI run or PR shows a red branch.
4. **Measure** (section 8), write the numbers into the batch notes of this plan, and **stop for the owner**: speed, call counts,
   the figure deltas, the households whose run-out, first home draw or kept plan changed.
5. **On the owner's OK:** the expectation updates of 5.2 (each with its reason), `golden.js`, `npm run snapshot:update`, one commit
   saying it is an intended change.
6. **Docs and badges** (section 9), then `npm test`, `npm run test:ui`, the PR.

Implementers: tasks 1-3 are design-sensitive (Opus); 5 and 6 are mechanical once the numbers are in.

## 7. Gates (all must hold before the PR)

- `npm test` and `npm run test:ui` pass (after the owner-approved baseline update).
- `tests/compare_household_dumps.js` on the `conversion_sizing` and `solver_scan --sizing` dumps, before against after: every row
  that depletes or first draws on the house earlier is listed in the PR with its cause found (a solver error is a bug to fix, not to
  explain).
- **Plan flips (review 6), decided now, not at task 4.** A household whose kept plan changes is traced to its first differing
  decision (the start age, the bracket, a sized year, an order or split phase) and the candidates' scores there on both trees.
  (a) The decision was a near-tie (the two candidates within the search's own thresholds on the base tree) and the run is legal:
  **accepted and reported** with its end-value change, however large the downstream change (the search is greedy, so a cents-level
  tie early can lead to a different local optimum later; the $9,687 household is expected to be this, and is traced first).
  (b) Anything else (a candidate that was clearly better on the base tree loses on the branch): a bug, fixed before the PR.
  The owner sees the full list with each household's class before the baseline OK; the solver is not tuned to steer a flip.
- No solve returns a net below its target on a monotone curve (the parity block), and the probe histogram has no solve at the
  hard cap.
- Speed: planning faster on `bench_planning.js` (median per row, base then head in one process; it is sequential, not interleaved:
  review 7) by at least BENCH_GATE (section 8.1: 1.4x on the summed medians, no row 10% slower on a second run); a miss is reported to
  the owner, who decides whether the PR goes ahead; `bench_runs_interleaved.js
  --warm-analysis` and `bench_canada.js` not slower (a ratio over 1.05 is re-run before acting, per their notes).

## 8. How it is measured

A **base tree** is a `git worktree` of `main` at the branch point (`df53354`), built (`npm ci`, `npm run build`); every comparison
below runs the base and the branch on the same machine, the interleaved benches in one process.

### 8.1 Speed

- `node tests/conversion_sizing.js` (the owner's yardstick: "mean ms" per planning, 334 ms on the owner's machine at HEAD with the
  'quick' start search) for the branch and `--root <base>`, run back to back, twice each in alternating order (it runs 4 page
  workers, so its summed time is noisy: the mean of the two is reported, and the interleaved bench below is the gate).
- `node tests/bench_planning.js --base <base>`: the median planning time per gap household, toggle off and on (27 samples each;
  it runs the base tree, then head, in one process: not interleaved, so it is run twice).
- The deferred work users wait for (review 7): the historical backtest (`runHistoricalCycles`) and the Monte Carlo summary
  (`monteCarloSummary`) on the default household and a converting ACA household, timed base and head (a scratch timing through
  their `window.__test_*` hooks, `bench_runs_interleaved.js` for the runs).
- `node tests/bench_runs_interleaved.js --base <base> --warm-analysis` (runs, not planning) and `node tests/bench_canada.js --base
  <base>` (Canada runs).
- `taxFor` calls per simulated year and probes per solve (mean, median, histogram), base and branch: a temporary counter in both
  `taxFor`s and in `solveNet`, on the 19-household Vitest harness of section 2 and on the 384 `conversion_sizing` households, never
  committed (the measurement patch is applied, measured and reverted; the numbers go in the batch notes).
- The wall time of `tests/bracket_search.js` and `tests/conversion_sizing.js` (each prints its seconds), and `npm test`'s total.

Prototype numbers so far (this machine, 8 threads, 2026-12-05; filled in from the runs of section 2):

- `conversion_sizing.js` (384 households, 4 workers, 'quick' start search): base 435 ms and 441 ms mean planning (two runs; the
  owner's 334 ms was another machine and load), prototype 344 ms: **1.28x** in the browser, against 1.44x in Vitest. The gap
  between the two is one reason the interleaved `bench_planning.js` is the gate rather than this mean.
- Figures, `compare_household_dumps.js` on the two dumps: every row's path hash differs (expected), no run-out or first home draw
  moved (exit 0). End value moved under $0.01 on 165 rows, under $1 on 192, under $10 on 23, $238 on 1, and $9,687 lower on 3 (one
  HoH household, age 62, 1,500k traditional, 300k taxable, 60k spending, in its three election variants: its conversion schedule
  changed, so the plan search kept another plan; task 4 finds why, section 10). 23 rows' conversion schedules differ; the largest
  per-year investable delta is $43,357 (in those re-planned rows).
- `bench_planning.js --base <base> --rounds 5` (review 7; the prototype at the plan's AIM = 1e-6, 15 samples per row, base then
  head in one process): median planning ms per gap household row, base -> head:

  | row | base | head | | row | base | head |
  |---|---|---|---|---|---|---|
  | TX @75 off | 262 | 310 (+18%) | | CA @100 off | 322 | 218 (-32%) |
  | TX @75 on | 306 | 227 (-26%) | | CA @100 on | 404 | 281 (-30%) |
  | TX @100 off | 326 | 206 (-37%) | | NY @75 off | 799 | 220 (-73%) |
  | TX @100 on | 342 | 215 (-37%) | | NY @75 on | 430 | 224 (-48%) |
  | CA @75 off | 183 | 108 (-41%) | | NY @100 off | 518 | 293 (-43%) |
  | CA @75 on | 190 | 151 (-21%) | | NY @100 on | 521 | 322 (-38%) |

  Summed medians 4,603 -> 2,775 ms: **1.66x**; the median row ratio is about 1.6x. TX @75 off is slower (+18%): noise or a
  re-planned household doing more work; task 4 re-runs it and, if it holds, traces it as a flip (section 7).
- **BENCH_GATE:** the shipped solver's summed-median ratio on this bench is at least **1.4x** (the prototype's 1.66x less a margin
  for noise and the fallback's cost), and no row is more than 10% slower on a second run.

### 8.2 How far the figures move

- **Households:** `conversion_sizing.js --dump` and `solver_scan.js --sizing --dump` on both trees, then
  `tests/compare_household_dumps.js base.json branch.json`: the count of rows that differ, those whose run-out or first home draw
  moved (earlier is a gate failure to explain, later is reported), and the largest per-year conversion and investable deltas.
  Summarized as: rows unchanged to the cent / end value moved under $10 / $10-$1,000 / more (the last group listed one by one with
  its cause: a changed kept plan, start age or bracket, which the dump's `conv` array shows).
- **Golden and snapshots:** the snapshot baselines hold hashes, not values (review 5), so they are compared with the existing tool:
  `node tests/snapshot.js --root <base> --dump base.json --update-nothing`, the same on the branch, then `node tests/snapshot.js
  --compare base.json branch.json` (it covers the historical grid too), for both countries. `snapshot_ui.js` failures are listed as
  they come. Golden: each failing expectation with its old and new value.
- **Verdicts** (review 6): the historical success rate and the Monte Carlo summary per household (`solver_scan.js --mc N` on both
  trees), since cents can flip a cycle that is borderline on depletion and the household dumps only see the deterministic run;
  reported as the count of households whose rate moved and the largest move.
- **Solver level:** the parity block (5.1) gives the per-solve |delta x| and |delta net| distribution and the count of solves that
  found a different crossing at a cliff.
- **Canada** (review 2): the Canada snapshot `--compare` (as above), `tests/unit/canada/*`, `bench_canada.js --base`, the probe
  histogram and `taxFor` call count per simulated year on a Canada household set (the snapshot scenarios, and a grid over the ten
  provinces x single 70 / couple 66 x three income levels, run through a scratch Vitest harness like section 2's), and the count of
  solves that took the bisection fallback (expected: only where the pool runs out).

The report to the owner (task 4) is one table per measurement plus the list of moved outcomes.

## 9. Docs and versions

- `docs/architecture/engine.md`: the hot-path paragraph ("a withdrawal solve probes it 25 to 50 times", the bisection notes) and the
  "Withdrawals" paragraph on the two brackets: the new solver, its contract and tolerances, the measured call counts, the brackets
  kept and why, and that `solveNet` is the one place to change the search.
- `docs/architecture/canada-benefits.md` (the widening and phase-in notes: "the bisection" -> the solver, same guarantees),
  `inherited-accounts.md` (the last resort "by bisection"), `us-accounts.md` if it names the bisection, `cliff-plan.md`'s split
  line ("on every probe": still true).
- `docs/architecture/test-inventory.md`: the new suite, the changed expectations' notes, the new timings of the slow guards.
- `docs/reference.md` (review 16): this work is outside the batch plan, so it gets its entry in the same PR (the decision, the
  measured figures, the gotchas: the fallback, the jump direction, the probe bound).
- The code comments that cite the bisection: `drawTaxable`'s, the "~1e-7 relative ... until unified deliberately" comments in both
  countries' `draws.js`, `rothDraw`'s "overshoot by a fraction of a cent", and `tests/unit/helpers/historical-parity.js` lines
  11-12 and 75.
- `CLAUDE.md`: none expected (no new invariant beyond the engine-purity registration, which is already a rule); if the review
  finds one, one line under "Engine and run context".
- `README.md`: no feature change. One line in its performance or "how it works" note only if one exists that states planning time.
- Badges: US V218 -> V219 and Canada V102 -> V103 (both planners' output changes by cents), in the baseline commit.
- Batch notes (this file, section 11): the measured numbers, the changed expectations, the moved outcomes.

## 10. Risks and what is not done

- **Outcome flips.** The plan search compares candidates with $1 thresholds; a draw that moves by cents can flip a near-tie
  (another kept start age, bracket or order). Expected rare: the prototype flipped one of the 384 `conversion_sizing` households (in its three election variants, $9,687
  lower end value) and none of the 19 Vitest households; no run-out or first home draw moved; measured in
  8.2 and listed, never hidden. A flip is acceptable when both plans are legal and the measured value difference is within the
  threshold that decided it.
- **`takePenalized`'s cheapest-source pick** compares probe costs with a 1e-5 margin; probes move by tenths of a cent, so a near
  tie can pick another source. Same treatment: measured, listed.
- **A different crossing at a cliff** (non-monotone net): allowed by today's contract, counted by the parity block. The two US
  solvers then also stop agreeing within `TOL_F` (review 17): their agreement holds on continuous monotone curves only.
- **Floating point across Node 22 and 24:** unchanged in kind (the engine already differs in last bits); the new suite compares
  within a process only.
- **The speed-up is about 1.3-1.7x, not 2x:** with the solvers at ~4 probes, `taxFor` is no longer most of planning. Not in this
  PR, for later if wanted: the exact "prepared profile" reuse inside `taxFor` (the 1.3x option) stacks on this one; a better first
  probe (the previous solve's marginal rate) could cut the median from 4 probes to 2.

## 11. Batch notes

Measured 2026-12-05 on this machine (8 threads, Node 24, Chromium 141), base tree = `main` at `df53354`, branch at `2d3d18a`.

**Deviations from revision 2 (decided while building):**

- **`lo` priced first.** When `netLo` is unknown (NaN), `solveNet` prices `lo` before the loop and returns it if it covers (a 0%
  gain, a benefit phasing in). This replaced two earlier ideas: a probe at `lo` after two covering probes, and an anchor at (0, 0).
  Over the 19 households it took 3.3 probes a solve, against 3.7 to 4.2 for the others. The bound is 3 x 24 + 4 probes.
- **A short top in the US.** The first version skipped the bisection fallback in the US (`DRAW_NET_MAY_DIP` false), on a
  measurement of Texas households: 0 covering draws in 1,472,693 short-pool solves. That was wrong. State all-or-nothing steps
  (Rhode Island's retirement and Social Security modifications, New York's recapture, ...) make the US net dip. On 384 planned
  RI / PA / CA / NY households (smooth withdrawals), 757 of 1.49M short tops had a covering draw inside the pool. The old
  bisection found it; the branch drew the whole balance and netted less, in one case **-$2,774** where $744 would have covered
  $655.
  - Fix (`2d3d18a`): `shortTopMayDip` runs the old bisection when the top nets at most 50% short, implies a rate over 0.65 from
    `lo`, or nets NaN. It misses 0 of the 757 dips, and 0 on MD / OR / OH / CT (out of sample). It runs on about 40% of short
    tops. Canada always runs the fallback, as before.
  - Fallback on every US short top would have cost most of the speed-up (19 households: 3.12M `taxFor` calls against 0.97M).

**Speed** (base -> branch):

| measure | base | branch | |
|---|---|---|---|
| `bench_planning.js` summed medians, run 1 / run 2 | 3,490 / 3,502 ms | 1,797 / 1,785 ms | **1.94x / 1.96x** (gate 1.4x); every row faster (worst row -43%) |
| `conversion_sizing.js` mean planning (sizing on) | 462, 435, 400 ms | 295, 255 ms | about 1.6x; wall 54 / 50 / 46 s -> 35 / 31 s |
| `bench_runs_interleaved.js --warm-analysis`, 400 simulate | 302 to 514 ms | 205 to 285 ms | -29% (TX) to -46% (NY); historical -23% to -39% |
| `bench_canada.js` | | | ratio 0.52 to 0.71 (faster everywhere) |
| `taxFor` calls, 19 US households (planning + run) | 4,840,474 | 1,316,364 | 3.7x fewer; 85,104 short tops, 15,268 fell back |
| `taxFor` calls, 16 Canada runs (4 households x ON / BC / QC / NS) | 16,232 | 9,360 | 230 fallback bisections are 5,520 of them; searched solves take 1 to 13 probes |

**Figures:**

- `conversion_sizing` (384 households): no run-out or first home draw moved. End value moved under $1 on 360 rows, $1-$10 on 23
  and $238 on 1 (a plan change, a near-tie: below).
- `solver_scan --sizing --conv-only` (960 rows, both modes, RI / PA included): no run-out or first home draw moved. End value moved
  under $1 on 841 rows, $1-$10 on 97, $10-$100 on 3, $100-$1,000 on 5, and $1,000 or more on 14 (-$11,510 to +$75,434, nearly all
  Rhode Island).
  - With an unchanged plan: Rhode Island's step gives the net two covering ranges. The bisection took the far one and the new
    solver takes the near one, which draws less and pays less tax (one household: $5,130 less tax a year at 68-70, +$75,434 at the
    end).
  - With a changed plan: classified below.
- **Kept plans** (`refreshCliffPlan` with the search and sizing on, both trees, all 960): 16 changed. Each pair of plans was
  scored on both engines. None is class (b) (section 7):
  - 10 are near-ties: on the branch's engine the two plans are within the search's own band, max($1, 0.1%).
  - 6 are engine moves: the branch's plan beats the base plan on the branch's engine by more than the band, and the base plan
    beats it on the base engine, so the value of a fixed plan moved (the next bullet's cause). Their kept plans changed in their
    intents (and one start age).
- **A pre-existing sensitivity found on the way.** In a year where conversions fill to a MAGI ceiling, the MAGI iteration has a
  line of fixed points: the conversion and the traditional draw (or a Roth draw's taxable earnings) trade one for one at the same
  MAGI and tax. Where it settles depends on cents.
  - Traced example: one Monte Carlo path converges at conversion $90.5k + traditional $83.9k on the base and at $161.2k +
    $13.1k on the branch, both at MAGI $206,582. With only $13.1k of traditional, the plan's ACA stay-under at 62 is
    ineligible, so the year converts the whole account.
  - The same is true on `main`: spending $60,005 gives $132k, and $60,020 gives the branch's $161k and a run-out at 94. Another
    path flips between $95k and $155k as spending moves by $1 to $10.
  - This is what turns 6 of 251,136 Monte Carlo / historical path runs from "never runs out" to running out at 94 or 95. Overall
    265 depletion ages moved by about a year, 174 later and 91 earlier. Success counts moved by 1 on 6 households.
  - Not a solver error, and not fixed here (a follow-up: a deterministic tie-break for that year).
- **Snapshots** (`snapshot.js --compare`): 960 of 963 scenario files differ. The largest first-row move is $21.49 (US) and $0.03
  (Canada); no depletion field moved.
- **Tests that pin the old numerics** (need the owner's OK):
  - `tests/unit/us/order-draw.test.js` (6 expectations pinned the bisection formula: at zero tax the sale is now exactly `need`);
  - `tests/unit/us/split-draw.test.js` (2: B's dollars 299999.99999999994 against 300000, ledger rounding);
  - `tests/se_health.js` (a pinned hash);
  - the `snapshot_ui.js` baselines (both countries).

  `golden.js` passes unchanged.

## 12. Review (Opus, 2026-12-05) and what revision 2 did

Verdict on revision 1: "ready after fixes" (1, 2, 4, 5 before implementation; 6, 7 before task 4). Every finding is taken:

| # | finding | revision 2 |
|---|---|---|
| 1 | returning the capped top when it nets short changes the answer on non-monotone (Canada) curves | the old bisection is the fallback there (4.1, 4.2); test 4b |
| 2 | the prototype numbers are US-only | said in section 2; Canada measured in 8.2 |
| 3 | the probe bound was 3 x 24, not 2 x 24 | the bound is stated as 3 x 24 + 3 and tested; the safeguard is kept (a one-step rule would tax the common case; section 4) |
| 4 | test 3 contradicted itself (a downward cliff's root is not at the jump) | upward step and downward cliff tested apart; section 4 reworded |
| 5 | snapshots hold hashes | `snapshot.js --dump / --compare` (8.2) |
| 6 | the flip rule did not cover the $9,687 household; no verdict deltas | the flip rule decided in section 7; `solver_scan --mc` in 8.2 |
| 7 | the speed gate was not measured on `bench_planning`; it is sequential | measured on the prototype (8.1: 1.66x); gate 1.4x; a miss goes to the owner |
| 8 | AIM in the plan (1e-6) was not the measured one (2e-4); the overshoot claim | re-measured at 1e-6; overshoot written as min(TOL_F, slope x tolX) |
| 9 | the widening loop does not evaluate its last top today | the new loop's shape is specified (4.2) |
| 10 | the split solver's from-need top is uncapped | capped as the others (4.2) |
| 11 | rothDraw's kept object and NaN | kept on `!(net < target)`; NaN pinned by a test |
| 12 | `netLo = 0` is not exact for the split solver | said, limited to the pure solvers |
| 13 | Canada `solveTraditionalForNet` has no early-return guard | guard added, tested |
| 14 | test 4's check, the parity cases and rates | declared up front, hand rates |
| 15 | the grep list misses tests that pin run values | task 4 lists every failure of a full run |
| 16 | `reference.md`, code comments, a red branch between tasks 2 and 5 | added to section 9; tasks 2-4 stay local until the OK |
| 17 | (verified claims) the closures are new allocations; agreement only on monotone curves | stated in 4.3 and section 10 |
