# ACA settlement: implementation plan (US)

Spec: [2026-12-23-aca-settlement-design.md](../specs/2026-12-23-aca-settlement-design.md). Status: approved by the owner,
2026-12-23, with the changes of a Fable review ("The review", at the end).
Branch `claude/aca-settlement-spec`, one PR. It goes before `claude/tax-year-2027`, which rebases onto it (owner, 2026-12-23).

**Goal:** a year that converts nothing and settles over the household's ACA 400% line keeps the under-the-line answer when that is
valid too. A year where it is not valid gives today's doubles exactly.

## How it works (settled by reading the pass loop)

One small state per phase, `acaRetry`: 0 not tried, 1 running, 2 done (kept, or failed and restored). All of it in the pass loop of
`src/us/core/projection/run-projection.js`.

**When it fires.** The prototype fired on any pass over the line. The build fires only where today's engine would accept "over":

- the ACA probe is about to mark the year as over the line (`acaShown`); or
- a phase would end (converged, or out of passes) on a pass that converted nothing.

So a year that finds its own way under the line is never touched. Both need: guard on, household line (not two returns), a premium
priced off the estimate, estimate and realized MAGI over the line, the *realized* MAGI by less than the premium on a converged pass, 2x it on an unconverged one (not the estimate:
after a year with a large conversion it is inflated by that conversion's tax), no 162(l) deduction held, not a forced pass, cap pick,
replay or hold release.

**The try.** Save the estimates (`estTrad`, `estGain`, `estSeA/B`, `estInhA/B`, `estShareA`), the three IRMAA holds, `acaShown`, the
secant fields (`secEst`, `secReal`, `secHc`, `secHold/A/B`, `secKept`), `passLog` without this pass's entry, and the pass index less one.
Seed the estimates $2 under the line (gains down first, then the traditional draw), clear `acaShown`, start a fresh 8-pass phase. If
gains and traditional cannot reach the seed, do not try.

**The result.**

- *Kept:* the phase converges with realized MAGI at or under the line; or it runs out of passes with estimate and realized MAGI both
  at or under the line. The second kind goes through the ordinary forced pick, over the try's own log. A conversion year is then
  capped at the line, as today.
- *Failed:* a pass converting nothing realizes over the line; or the phase ends any other way; or it is unconverged where a 162(l)
  search would start. Restore what was saved. Where the probe was about to act, restore the state it would have left (`acaShown`
  set), so no pass is repeated; at a phase's end, repeat the saved pass. The year goes on as today.

**Why failing fast is safe.** At $2 under the line the premium is the highest credited one. If the year is over the line even then,
no lower income fits either, as long as each extra premium dollar adds less than a dollar of income (true in the sloped bands).

**What is not carried.** The flag: a record holds the kept pass's estimates and `acaShown`, a replay runs one pass and never fires, and
each phase starts at 0. The estimate sites grow by 2 sites (seed, restore) and 1 literal (the saved record): `estimate_sites.js` goes from
13 / 4 to 15 / 5 with the site table.

**The test switch.** `ctx.test.acaRetryMode`: null (shipped), `'off'` (never fires), `'dry'` (every try runs, then is failed). Dry must give
the off run's rows exactly; it checks the restore on thousands of years.

## Tasks

Each task is one commit, and each ends green on its own tests.

### Task 0. Record "before"
- Keep a worktree of the start commit (`4d4b3fc7`'s `src/`) for the comparisons.
- Save the outputs of `npm test`, `cliff_plan_validation.mjs`, and `bench_runs_interleaved.js` and `bench_planning.js` run base against base
  (the noise level).

### Task 1. Tests first
- `tests/unit/us/aca-settlement.test.js`: the spec's tests 1-8, plus one for a year that already finds its way under (the try never fires).
- The switch, inert: `NO_TEST`, `storeRunContext`, `test-hooks.js` with its assign function, and the two suites that list the keys
  (`run-context.test.js`, `state_modules.js`).
- Tests 1-3 fail on today's engine: watched failing, committed as `it.fails`, turned into plain tests in Task 2.
- Added by the review: a try that runs out of passes under the line is kept; a year after a large conversion is tried; dry equals off,
  row for row; a self-employed household; an order-lever household. Test 7's split phase needs two returns, so it asserts no try fires there.

### Task 2. The retry
- The engine change above, in `run-projection.js`; `acaRetry = 0` at the five phase starts (sized, split B, split start, order, trial).
- Trace counters per year: tries, failed tries, and the passes they added (a failed year's `passes` is the off run's plus these).
- Speed, at the end of this task: dry against off (same output, so pure engine overhead) and on against off, reported separately.
- `estimate_sites.js`, the site table and the residual paragraph in `magi-iteration.md`.
- Existing suites that move: a changed premise is explained in the commit; an expected figure is never edited just to pass.

### Task 3. The scan script
- `tests/aca_settlement_scan.mjs` (not in `npm test`): retry off, dry and on, same process; dry must equal off. Four households x 11 input sets and the whole
  768-household grid, plans and plain runs; history and Monte Carlo for the four households and a grid sample. Sharded, each shard
  about a minute.
- For every plan that falls by over 0.1%: the old plan on the new engine, printed beside it. If the old plan does not fall, it is a
  search miss. If it falls too, it is the rule's own cost (a cap on a conversion that would have paid), reported to the owner.
- Medicaid-expansion states, a self-employed and an order-lever household are in the sample: the grid has none.
- For every household: the first year's conversion across the 11 input sets.
- It also counts the years the fix would reach with two returns and with the guard off.

**Checkpoint A, with the owner:** the before / after table (R1-R3, R5), and the two counts with a recommendation. Nothing is
re-recorded before this.

### Task 4. Snapshots and speed
- List every US snapshot and golden mover with its cause, then `npm run snapshot:update`, in a commit of its own (the 2027 rebase will
  re-record it). Canada must not move.
- Speed against the Task 0 worktree: engine overhead (output-identical runs) within 5%; planning time reported beside it, since
  changed plans do different work.
- `npm test`, `npm run test:ui`, and the new suite alone, shuffled, and on Node 22 and 24.

### Task 5. Docs and the re-check of the December findings
- The validation report gets an "after the ACA fix" section: household 1's lead, the knife edge, the recount of search misses,
  and how steady this year's conversion is.
- `cliff-plan.md`, `test-inventory.md`, `docs/next-batches-plan.md` (the ambiguity band item closes), README if its text changes, the US version badge.

### Task 6. Review
- An independent review of the whole branch (a fresh agent, given the diff and spec without conclusions), then fixes.

**Checkpoint B, with the owner:** the final table and the review's result. The PR opens when the owner says so; the owner merges.

## Risks

| Risk | What catches it |
|---|---|
| A failed try changes a year by cents | Tests 4 and 5: every row identical with the switch on and off |
| A year ends unresolved or bounces between answers | R5; the try has its own 8 passes and never reaches the forced pick |
| A plan gets worse | R1's explanation rule; Checkpoint A |
| A trial or split phase treats the try differently from the natural year | Test 7 with the replay check on |
| Slower planning | Measured at the end of Task 2. About 95% of plain-run tries fail (review), so the failure path is the cost |
| The 2027 rebase conflicts | The change sits in one block of `run-projection.js`; the 2027 edits there are 4 lines about IRA ranges |

## Stop and ask

Stop and bring it to the owner if any run depletes or draws on the home earlier, if a history success rate falls, if engine
overhead misses the 5% gate, or if the change needs `conversionMagiCeiling` or the forced pick to change.

## Not in this plan

The summary fix, the methodology text, the heirs' rate field, the search refinement in Quick, and (unless the owner adds them at
Checkpoint A) two returns and guard off.

## The review (Fable, 2026-12-23)

Verdict: ready with changes. It built the plan's algorithm on a patched copy. All of its changes are in the text above:

1. A try that ran out of passes under the line was thrown away. Now kept, through the forced pick (4 of 768 plain runs, up to +3.6%).
2. The bound read the estimate too, which missed years after a large conversion. Now the realized MAGI only (2 runs, +1.2%).
3. Speed was measured too late and mixed two effects: planning +11 to 13% with the fix on, +3.5% in dry mode, on a noisy machine.
4. Some tests could not be met as written (the split phase, the order of Tasks 1 and 2, the pass counts).
5. The dry mode: 0 differences over 768 plain runs and 44 plannings.
6. "Under" is not always better: 2 of 19 moved plain runs fell, by 0.064%. The rule's cost, not a defect.

Not taken: failing one pass sooner, on a pass whose realized MAGI *before its conversion* is over the line. The conversion's own tax
can lift that figure, which is the case ruling 19 protects.

Not settled there, so covered by the tests or the scan: 162(l), inherited draws, order phases, Medicaid-expansion states, history, Monte Carlo.

## Build notes

- *The bound (Task 2).* At a flat 2x, output-identical planning cost 14% (TX at 75) and 8% (TX at 100). Every kept try of the gap households
  and the grid started within 0.85 of the premium difference; a flat 1x lost 2 kept years in 2,844 plain runs (an unconverged pass at 64 in CA
  and NY). 1x converged / 2x unconverged gives the flat 2x's results on 2,844 plain runs and 153 plannings.
- *Overhead (Task 2).* Runs: +0 to 2.4% (`bench_runs_interleaved.js`, tx, ca, ny and the split household). Planning, passes spent on failed
  tries: TX 6.3% at 75 and 3.9% at 100, NY 1.4% and 0.9%, CA 0. TX at 75 is over the 5% gate: for the owner at Checkpoint A.
- *Suites.* Nine cases had a premise that the try removes (their household was picked for an over-the-line year). They are pinned with
  `acaRetryMode` `'off'`, as `retireNowBuild` pins older households; `conversion-plan`'s count moves because TX at 100's unsized plan is
  now the better one.

### Checkpoint A: before / after (`tests/aca_settlement_scan.mjs`, 2026-12-23)

| Check | Result |
|---|---|
| Dry equals off | 774 plain runs, 0 different |
| R1 plain runs, 774 | 25 moved: 19 up, 2 down (-0.064%, two twins; the rule's cost), 5 run out or draw on the home later (one of them also up), none earlier |
| R1 plans, 770 | 45 moved: 20 up (best +37%), 10 down (worst -1.275%), 17 later (two of them also up), none earlier. All 7 down by over 0.1% are search misses: the old plan keeps its value on the new engine |
| R1 four households x 11 input sets | 14 of 44 moved: 12 up (best +2.5%), 2 down (-0.007%, -0.021%), none earlier |
| R2 history, 22 households | success: 1 up by one cycle, 0 down. Worst-10% end value: 1 up, 3 down (below) |
| R3 Monte Carlo, 500 paths | largest fall 0.4 points |
| R5 unresolved years | grid in TX and NY 1 -> 1; three gap households' history 0 -> 0 |
| R6 runs | +0 to 2.4% |

- *The worst-10% falls* (TX single 601,054 -> 557,832, the same household with the order lever, and the self-employed one 1,152,456 -> 1,140,345).
  For the TX single the old plan on the new engine keeps 601,054: the engine change costs nothing there. The search now keeps a 22% plan
  over the 10% one for $112 on the standard projection, and that plan is about 4% lower on the mean historical path. The other
  two were not split that way.
- *Guard off (the try forced on, 576 plain runs):* 20 moved, 16 up (+0.5% to +5.8%), 4 later, none down.
- *Two returns:* an upper bound of 32 of 1,104 marketplace years, 15 of 192 households. Not measured further: it needs a per-return try.
- *The first-year conversion* moved in 3 of 44 input sets: household 1 (0 -> 4,081) and the New York couple (0 -> 18,469) at taxable +10%,
  the Massachusetts couple (21,358 -> 0) at taxable -10%. The New York couple still swings between 0 and 130,700.
- *Planning time in the browser* (`bench_planning.js`; two of four runs were too noisy to use): TX +10% to +17% (10-14 ms), NY +5% to +7%
  before the tighter bound and level in plain Node after it, CA level. In Node the TX plannings take 34-40% longer: the start search
  runs 122 and 91 trials where it ran 76 and 42, since early conversions are now worth trying.

### The review of the build (a fresh agent, 2026-12-23)

No correctness bug in the try or its restore: dry equals off on about 27,000 plan-free runs, 7,163 historical cycles and 83 plannings of
random households (12 states, inherited accounts, self-employment, survivors, children, mixed ages, guardrails); 0 replay mismatches over
120 plannings. Fixed from it: the self-employment test kept no year (now four households, each with kept years at their own premium), and two
comments that claimed a proof for a measured bound.

**The "none earlier" result of Checkpoint A does not hold on the wider sample (a stop condition; the owner accepted these cases, 2026-12-23).** Plan-free, some
households run out or draw on the home earlier: the review found 9 of 8,975 with guardrails on and 1 of about 11,000 with them off.
Two causes, neither an engine error: guardrails spend more because the portfolio is larger; and a fill now capped at the line converts
less, so later years draw more traditional money or cost more. Checked again with the automatic plan applied, on 26 households (the
review's 4 and every one of 15,601 new plan-free runs that came earlier or fell by over 1%):

| | plan-free | automatic plan |
|---|---:|---:|
| runs out or draws on the home earlier | 8 of 26 | 1 of 26 (home at 87, was 88; guardrails, lifetime spending +0.27%) |
| end value down by more than 1% | 21 of 26 | 5 of 26 (all with guardrails) |

The sample was picked on the plan-free runs, so it does not bound how often a plan itself moves the wrong way (the review's 83 plannings without
guardrails: one down by over 0.1%, -0.158%, none reported earlier).

One new unresolved year in 7,163 historical cycles (2 -> 3; a Pennsylvania couple at 64, no try in that year): the existing slow
convergence, reached from a different start. It misses R5 by the letter.


### Checkpoint B: final results (2026-12-23)

| Check | Result |
|---|---|
| `npm test` on the final code | all passed: build 1, guards 32, Vitest 1, checks 57, UI snapshots 1 |
| `npm run test:ui` | 64 of 66; `test_chart_fullscreen.js` and `test_sankey.js` fail the same way on the code before this change (the test browser refuses to resize a full-screen window) |
| New suite | 12 tests, 110 checks (13 and 118 after the second review): alone, shuffled, and on Node 24 as well as 22 |
| Snapshots | 19 of 587 US scenarios and one US UI surface updated; no run-out age moved; Canada exact |
| Owner's decisions | slower planning accepted; the wider sample's rare earlier cases accepted |

The pull request opens when the owner says so; the owner merges.

### The second review (a fresh agent, 2026-12-23): ready to merge

No correctness bug; the logs and the pinned tests judged sound. It measured what Checkpoint A could not bound: the try off against on **with the
automatic plan applied**, 1,949 random households (spot-checked: four named households reproduced):

| Households | n | plan's result moved | runs out or draws on the home earlier | later | end value down by over 1% |
|---|---:|---:|---:|---:|---:|
| no guardrails | 1,103 | 86 | 1 (73 -> 72; a search miss: the old plan still reaches 73) | 7 | 0 |
| guardrails | 846 | 101 | 8 (about 1%) | 2 | 22 |

With guardrails the premium saved trips a spending raise, so more is spent for some years and less is left; two of the 8 run out (at 85 and 102)
where they ended with $14,166 and $45,301 before. Planning time over the whole sample: x1.009; the larger rises are specific to the gap households.

Fixed from it: the two UI cases pinned without the try now use households that show the same thing as shipped; a new test holds a shipped plan's
ACA stay-unders and sized years; the check count in `test-inventory.md`. `cliff-plan.md` needed no change (the solver and its rules are the same).
