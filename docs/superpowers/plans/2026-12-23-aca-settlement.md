# ACA settlement: implementation plan (US)

Spec: [2026-12-23-aca-settlement-design.md](../specs/2026-12-23-aca-settlement-design.md). Status: for the owner's approval; no code yet.
Branch `claude/aca-settlement-spec`, one PR. It goes before `claude/tax-year-2027`, which rebases onto it (owner, 2026-12-23).

**Goal:** a year that converts nothing and settles over the household's ACA 400% line keeps the under-the-line answer when that is
valid too. A year where it is not valid gives today's doubles exactly.

## How it works (settled by reading the pass loop)

One small state per phase, `acaRetry`: 0 not tried, 1 running, 2 tried and failed. All of it in the pass loop of
`src/us/core/projection/run-projection.js`.

**When it fires.** The prototype fired on any pass over the line. The build fires only where today's engine would accept "over":

- the ACA probe is about to mark the year as over the line (`acaShown`); or
- a phase would end (converged, or out of passes) on a pass that converted nothing.

So a year that finds its own way under the line is never touched. Both need: guard on, household line (not two returns), a premium
priced off the estimate, estimate and realized MAGI over the line by less than 2x the premium, no 162(l) deduction held, not a
forced pass, cap pick, replay or hold release.

**The try.** Save the pass's inputs, `passLog`, secant pair and pass index. Seed the estimates $2 under the line (gains down first,
then the traditional draw), clear `acaShown`, start a fresh 8-pass phase. If gains and traditional cannot reach the seed because
self-employment or inherited draws hold it up, do not try.

**The result.**

- *Kept:* the phase converges with realized MAGI at or under the line. A conversion year is then capped at the line, as today.
- *Failed:* a pass converting nothing realizes over the line, or the phase ends any other way. Restore everything saved and repeat
  the saved pass; the year goes on as today. This check runs before the 162(l) search and the forced pick, so neither sees a try's pass.

**Why failing fast is safe.** At $2 under the line the premium is the highest credited one. If the year is over the line even then,
no lower income fits either, as long as each extra premium dollar adds less than a dollar of income (true in the sloped bands).

**What the spec got wrong.** It says the flag must be carried like `acaShown`. It need not be: a record already holds the kept pass's
estimates and `acaShown`, a replay runs one pass and never fires, and each new phase starts at 0. The estimate sites still grow:
2 sites (seed, restore) and 1 literal (the saved record), so `estimate_sites.js` goes from 13 / 4 to 15 / 5 with the site table.

## Tasks

Each task is one commit, and each ends green on its own tests.

### Task 0. Record "before"
- Keep a worktree of the start commit (`4d4b3fc7`'s `src/`) for the comparisons.
- Save the outputs of `npm test`, `cliff_plan_validation.mjs`, and `bench_runs_interleaved.js` run base against base (the noise level).

### Task 1. Tests first
- `tests/unit/us/aca-settlement.test.js`: the spec's tests 1-8, plus one for a year that already finds its way under (the try never fires).
- Expect tests 1-3 to fail on today's engine. Watch them fail before Task 2.

### Task 2. The retry
- The engine change above, in `run-projection.js`; `acaRetry = 0` at the five phase starts (sized, split B, split start, order, trial).
- A test-only switch `ctx.test.acaRetryOff`: `NO_TEST`, `storeRunContext`, `test-hooks.js` with its assign function, and the two
  suites that list the keys (`run-context.test.js`, `state_modules.js`).
- Trace counters: tries and tries kept, per year.
- `estimate_sites.js`, the site table and the residual paragraph in `magi-iteration.md`.
- Existing suites that move: a changed premise is explained in the commit; an expected figure is never edited just to pass.

### Task 3. The scan script
- `tests/aca_settlement_scan.mjs` (not in `npm test`): retry off against on, same process. Four households x 11 input sets and the whole
  768-household grid, plans and plain runs; history and Monte Carlo for the four households and a grid sample. Sharded, each shard
  about a minute.
- For every plan that falls by over 0.1%: the old plan on the new engine, printed beside it.
- For every household: the first year's conversion across the 11 input sets.
- It also counts the years the fix would reach with two returns and with the guard off.

**Checkpoint A, with the owner:** the before / after table (R1-R3, R5), and the two counts with a recommendation. Nothing is
re-recorded before this.

### Task 4. Snapshots and speed
- List every US snapshot and golden mover with its cause, then `npm run snapshot:update`, in a commit of its own (the 2027 rebase will
  re-record it). Canada must not move.
- Speed, against the Task 0 worktree: within 5%.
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
| Slower planning | R6. A try costs a few passes, a failed one also repeats a pass; no allocation unless it fires |
| The 2027 rebase conflicts | The change sits in one block of `run-projection.js`; the 2027 edits there are 4 lines about IRA ranges |

## Stop and ask

Stop and bring it to the owner if any run depletes or draws on the home earlier, if a history success rate falls, if speed misses
the 5% gate, or if the change needs `conversionMagiCeiling` or the forced pick to change.

## Not in this plan

The summary fix, the methodology text, the heirs' rate field, the search refinement in Quick, and (unless the owner adds them at
Checkpoint A) two returns and guard off.
