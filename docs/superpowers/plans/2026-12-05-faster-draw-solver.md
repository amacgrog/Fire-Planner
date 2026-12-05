# Faster draw solver: one safeguarded root-finder for the withdrawal bisections

Status: plan, revision 1 (2026-12-05), for review. Nothing is built until the owner says go.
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

So the call count falls by about 4.8x but the planning time by about 1.3x (browser) to 1.45x (Vitest), not 2x: `taxFor` was only
part of planning's cost. The expectation set for this work is therefore **about 1.3-1.5x faster planning**, not 2x (section 8 says how it is measured,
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
  the net at `lo` when known (`lo = 0`: exactly 0, since `taxFor` at `traditionalGross + 0` is the base tax to the bit), else
  `NaN`, in which case the known point `(0, 0)` (no draw, no net) stands in for `lo` in the first interpolations and `lo` itself is
  assumed short, as the bisection assumes today.
- **Invariant:** `lo < hi`, `net(hi) >= target` (evaluated), `net(lo) < target` (evaluated or assumed, as today).
- **Step:** regula falsi through the left point and `(hi, net(hi))`, aiming at `target + AIM` (AIM = $0.000001, so a probe inside
  a linear piece lands a hair above the target rather than a hair below), with the **Illinois** modification (an endpoint kept
  twice in a row has its stored value halved in the interpolation, so one-sided convergence at a kink is broken). A probe outside
  `(lo, hi)`, or a bracket that has not halved in two steps, takes a **bisection** step instead (the safeguard: never slower than
  half the bisection's rate, so a jump costs at most about twice what it does today).
- **Stop** when `net(hi) - target <= TOL_F` ($0.001, a tenth of a cent) or `hi - lo <= tolX`, or after a hard cap of 96 probes
  (never reached in the prototype; the cap only bounds a bad input).
- **Result:** `NET_ROOT.x = hi`, `NET_ROOT.net = net(hi)`: the evaluated top, never re-evaluated, so a pure caller saves today's
  final `taxFor` call. The two callers whose probes write the profile (`solveSplitForNet`, `takeInherited`) re-evaluate at the
  result as they do today, so the profile is left at the result's values.
- **`tolX`**: the bracket width the bisection ends at today, `(hi - lo) * 2^-24` of the bracket the solve starts on (after any
  widening). Where the net has a jump (an ACA, IRMAA or benefit cliff), the answer is the jump's right side to the same width as
  today; where it is continuous, `TOL_F` stops it long before.

### 4.1 What the contract keeps

| today | after |
|---|---|
| returns the top of the final bracket, so the net covers the target (`net >= target`) on a monotone curve | same: always the evaluated top |
| overshoot of the net: up to the bracket width, about 1.2e-7 x need (`drawTaxable`) to 3e-7 x need (`FromNeed`): ~1-3 cents at $100,000 | at most $0.001, typically $0.000001 |
| at a jump: the right side, to a width of 2^-24 of the bracket | same width, same side |
| a non-monotone curve (a cliff where drawing more lowers the net): some crossing in the bracket, "a valid draw, not necessarily the smallest sale" (`canada-benefits.md`) | the same guarantee; it may be another crossing than the bisection's (counted in section 8.2) |
| a target the bracket cannot reach (the pool or balance nets short): the top (`min(pool, hi)`) and its net | the same result, found with one evaluation instead of 24 (the caller tests the capped top first) |
| `drawTaxable` widening only when the top nets short | kept, unchanged; the widening's last evaluation is the solve's `netHi`, and its last short top is a known `netLo` |
| a phase-in (net above gross near `need`, Canada's known over-sell) | the same answer within `tolX`: the bracket assumes `need` short, as today |
| `targetNet <= 0` early returns (`rothDraw`'s handback of a fraction-of-a-cent overshoot, the guards) | unchanged; the overshoot they absorb only gets smaller |

### 4.2 Caller changes (each solver keeps its signature, return shape and bracket)

- **The top is capped at the pool first.** `drawTaxable`, `solveTraditionalForNetFromNeed` (both countries) bisect today on a
  bracket that can reach past the pool or balance, then clamp (`min(pool, hi)`). After: `top = min(pool, hi)` (and `lo = min(lo,
  top)`); evaluate the net at `top`; if it is short, return `top` with that net (the same answer as today on a monotone curve); else
  `solveNet` on `[lo, top]`. `solveTraditionalForNet` and `rothDraw` already cap.
- **The two US brackets stay.** `solveTraditionalForNet` (`[0, ...]`) and `solveTraditionalForNetFromNeed` (`[need, ...]`) keep their
  brackets and names, and the bucket and historical paths keep calling the one they call. Their documented ~1e-7 disagreement
  shrinks to within `TOL_F`, which is the "unified deliberately" the docs wait for; folding them into one function is left for a
  later cleanup (it touches every caller and every strategy's argument), recorded in `engine.md`.
- `solveSplitForNet`: the closure sets `profile.ownerShareA` for each probe as today; after `solveNet` the final evaluation at
  `fromTrad = min(bal, x)` stays (it sets the share and the net).
- `takeInherited`: `netAt` as today; the final `netAt(x)` stays.
- `rothDraw`: the probe closure keeps the last `cost(g)` object for `g === NET_ROOT.x` (the top's object), so the final `cost(gross)`
  call is dropped when it is the top; otherwise it is called as today.

### 4.3 Engine rules this respects

- An engine module: no store import, context first where it takes one (`solveNet` takes no context: it never calls `taxFor`
  itself), `tests/engine_purity.js` passes; `NET_ROOT` is registered in `tests/engine-purity.json` as `scratch` in the same commit
  (every field its reader uses is written by the call: the readers read it right after `solveNet`).
- Hot path: no per-probe allocation in `solveNet`; one closure per solve, as `drawTaxable` and `rothDraw` already allocate (the US
  traditional solvers gain one; `rothDraw` keeps allocating per probe, now 4 probes instead of 25). `tests/bench_runs_interleaved.js
  --warm-analysis` is run to show no shape slip (the closures passed to `solveNet` are several; the call inside it is polymorphic,
  which costs little next to `taxFor`, and the bench shows it).
- The MAGI iteration is untouched: no new state across passes, nothing for the snapshot. The draws feed the same `wd` fields.

## 5. Tests

### 5.1 New: `tests/unit/shared/net-solver.test.js` (both projects; counted checks, exact comparisons only)

`solveNet` on hand-built `netAt` curves with hand-computed answers (literals or the written-out tolerance form, never
`toBeCloseTo`):

1. Linear (net = 0.7 g): the root `t / 0.7` within `TOL_F`, in one probe; `netLo` known and `NaN`.
2. Piecewise linear with 3 kinks (0 below 16,100, then 10%, 12%, 22%): net within `[t, t + TOL_F]`; at most 6 probes.
3. A downward jump (an ACA-style cliff: net falls by 5,000 at g = 50,000) with the target just above the pre-cliff net: the result
   is the right side of the jump, `hi - lo <= tolX`, net >= target; probes at most 2 x 24 + 4.
4. Non-monotone (a cliff with two crossings): the result is a crossing (net >= target, and the point `tolX` below it nets short).
5. A phase-in near `lo` (`netLo` `NaN`, net(lo) above the target): returns within `tolX` of `lo`, as the bisection does.
6. Probe count bound: every curve above stays under the hard cap; the counter is the test's own (a counting `netAt` wrapper).
7. `NET_ROOT` holds the evaluated top's x and net (the net equals `netAt(NET_ROOT.x)` to the bit).

Plus a parity block against a copy of the old 24-step bisection (a test helper, the reference, not code under test) on real
profiles through the world: `drawTaxable`, both US traditional solvers, `rothDraw` (through `takeRoth` on a ledger with
earnings), the split and inherited solvers, both Canada solvers, over a grid of needs ($1 to $400,000), incomes and states
(TX, CA, NY), filing statuses, a Canada GIS cliff and the Nova Scotia cliff of `benefits.test.js`: on every monotone case the new
answer's net is within `[target, target + TOL_F]` and its gross within the old bracket's final width plus `TOL_F / (1 - top rate)`
of the old answer; at a cliff both cover the need. The counted total is asserted in `afterAll`. Run alone and shuffled
(`npx vitest run tests/unit/shared/net-solver.test.js --sequence.shuffle`) and on Node 22 and 24 (it compares engine output in one
process only, so it should agree on both).

### 5.2 Existing tests that pin the bisection's exact answer (expected to change)

Found by `grep` (bisect, the solver names, `2 ** 24`): `tests/unit/us/order-draw.test.js` (`sale(need) = need + (2 need + 1) /
2 ** 24`: becomes the new solver's hand answer), `split-draw.test.js`, `penalized-drain.test.js`, `mix-fallthrough.test.js`,
`free-room.test.js`, `conversion-fill-draw.test.js`, `bridge.test.js`, `self-employment.test.js`, `shared/moves.test.js`,
`helpers/bond-refill.js`, `helpers/historical-parity.js` (its ~$2 tolerance blames the bracket difference: re-measured, tightened
if it now holds smaller), `canada/benefits.test.js` (the cliff checks keep their meaning), `tests/se_health.js` and
`tests/inherited_accounts.js` (pinned hashes), `tests/solver_primitives.js`. Each change is made only where the test pins the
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
4. **Measure** (section 8), write the numbers into the batch notes of this plan, and **stop for the owner**: speed, call counts,
   the figure deltas, the households whose run-out, first home draw or kept plan changed.
5. **On the owner's OK:** the expectation updates of 5.2 (each with its reason), `golden.js`, `npm run snapshot:update`, one commit
   saying it is an intended change.
6. **Docs and badges** (section 9), then `npm test`, `npm run test:ui`, the PR.

Implementers: tasks 1-3 are design-sensitive (Opus); 5 and 6 are mechanical once the numbers are in.

## 7. Gates (all must hold before the PR)

- `npm test` and `npm run test:ui` pass (after the owner-approved baseline update).
- `tests/compare_household_dumps.js` on the `conversion_sizing` and `solver_scan --sizing` dumps, before against after: every row
  that depletes or first draws on the house earlier is listed in the PR with its cause found (expected: a $1 tie-break in the plan
  search flipped by cents; a solver error is a bug to fix, not to explain).
- No solve returns a net below its target on a monotone curve (the parity block), and the probe histogram has no solve at the
  hard cap.
- Speed: planning at least 1.25x faster on `bench_planning.js` (median, interleaved against the base tree); `bench_runs_interleaved.js
  --warm-analysis` and `bench_canada.js` not slower (a ratio over 1.05 is re-run before acting, per their notes).

## 8. How it is measured

A **base tree** is a `git worktree` of `main` at the branch point (`df53354`), built (`npm ci`, `npm run build`); every comparison
below runs the base and the branch on the same machine, the interleaved benches in one process.

### 8.1 Speed

- `node tests/conversion_sizing.js` (the owner's yardstick: "mean ms" per planning, 334 ms on the owner's machine at HEAD with the
  'quick' start search) for the branch and `--root <base>`, run back to back, twice each in alternating order (it runs 4 page
  workers, so its summed time is noisy: the mean of the two is reported, and the interleaved bench below is the gate).
- `node tests/bench_planning.js --base <base>`: the median planning time per gap household, toggle off and on (27 samples each).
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

### 8.2 How far the figures move

- **Households:** `conversion_sizing.js --dump` and `solver_scan.js --sizing --dump` on both trees, then
  `tests/compare_household_dumps.js base.json branch.json`: the count of rows that differ, those whose run-out or first home draw
  moved (earlier is a gate failure to explain, later is reported), and the largest per-year conversion and investable deltas.
  Summarized as: rows unchanged to the cent / end value moved under $10 / $10-$1,000 / more (the last group listed one by one with
  its cause: a changed kept plan, start age or bracket, which the dump's `conv` array shows).
- **Golden and snapshots:** run `tests/golden.js` and `tests/snapshot.js` / `snapshot_ui.js` on the branch before updating; a small
  scratch script (not committed) diffs the old and new snapshot JSON field by field: how many values moved, the largest absolute
  and relative move per field kind (tax, balances, conversions, healthcare), and any field that changed type or category (a
  verdict word, a plan choice, a depletion age). Golden: each failing expectation with its old and new value.
- **Solver level:** the parity block (5.1) gives the per-solve |delta x| and |delta net| distribution and the count of solves that
  found a different crossing at a cliff.
- **Canada:** the Canada snapshots' field diff (as above) and `tests/unit/canada/*` before and after.

The report to the owner (task 4) is one table per measurement plus the list of moved outcomes.

## 9. Docs and versions

- `docs/architecture/engine.md`: the hot-path paragraph ("a withdrawal solve probes it 25 to 50 times", the bisection notes) and the
  "Withdrawals" paragraph on the two brackets: the new solver, its contract and tolerances, the measured call counts, the brackets
  kept and why, and that `solveNet` is the one place to change the search.
- `docs/architecture/canada-benefits.md` (the widening and phase-in notes: "the bisection" -> the solver, same guarantees),
  `inherited-accounts.md` (the last resort "by bisection"), `us-accounts.md` if it names the bisection, `cliff-plan.md`'s split
  line ("on every probe": still true).
- `docs/architecture/test-inventory.md`: the new suite, the changed expectations' notes, the new timings of the slow guards.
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
- **A different crossing at a cliff** (non-monotone net): allowed by today's contract, counted by the parity block.
- **Floating point across Node 22 and 24:** unchanged in kind (the engine already differs in last bits); the new suite compares
  within a process only.
- **The speed-up is about 1.3-1.5x, not 2x:** with the solvers at ~4 probes, `taxFor` is no longer most of planning. Not in this
  PR, for later if wanted: the exact "prepared profile" reuse inside `taxFor` (the 1.3x option) stacks on this one; a better first
  probe (the previous solve's marginal rate) could cut the median from 4 probes to 2.

## 11. Batch notes

(filled in by task 4)
