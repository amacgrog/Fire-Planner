# Withdrawal timing follow-up A: the US default becomes 'mid' (plan)

Spec: `docs/superpowers/specs/2026-11-28-withdrawal-timing-design.md` (decision 1: ship opt-in, then flip the default in its own PR).
Owner decision 2026-11-28: flip the US default to `mid` after the Boldin comparison (done; not recorded in the repo at the owner's
request). Branch `claude/withdrawal-timing-followups-c7e190`, stacked on #128 (`claude/withdrawal-timing-chat-8d3866`). One PR, not
merged. Reviews on model opus.

This is an **intended behavior change**: every US projection at the default moves (each draw misses half a year of its account's
return, each deposit earns it). `'end'` stays bit-identical to today when chosen. Canada is untouched (it has no timing yet).

## What a trial flip moved (measured on this branch, Node 24)

With only the default and the fallback changed:

- Vitest (US project): 54 failures in 27 files. Every one is a scenario-dependent expectation, none a broken invariant: the cliff-plan
  suites' households no longer show the property they were picked for (an order year, a held tier, a `full` kind, a candidate
  count; e.g. `order-lever`'s replay case fails only its non-vacuity check, its rows still match), two fingerprint literals at the
  defaults (`ss-claim-basis`, `ss-survivor`: `'47067756'`), the reserve's target in RMD years (`maintained-reserve`: the bond
  bucket's timing loss lands after the refill), a profit-sharing balance difference (`contribution-limits`: the match now earns its
  half year), and the timing suite's own "the default is end" cases.
- Plain Node: `historical_tax_indexing` (its invariant reads the balance path; the comment already calls the year-end draw "a timing
  convention, not a tax effect"), `cliff_plan` (candidate counts), `bracket_search` (35 of 576 households move), `se_health` (row
  hash), `lump_income` and `inherited_accounts` (cash-conservation twins: the extra deposit now earns half a year), `snapshot.js`
  (564 of 564 US scenarios), `legacy_state.js` (the stored-plan case's card line, below), `snapshot_ui.js` (5 US mismatches).
- `tests/golden.js` passes unchanged (it prices taxes, not balances).

## Rule for each failing test

A test whose **subject is the timing or the default** is updated to the new default. A test whose subject is something else (a
plan lever, a tax, a conservation identity, a household picked for a property) **pins `withdrawalTiming: 'end'`**, so it keeps
testing what it was written for, bit-identical to today. Snapshot baselines are regenerated (they are the record of the default).

Pins go at the source of the household where one exists, so one line covers every consumer:

1. `tests/unit/helpers/scan-grid.mjs`: `patchOf` and `GAP_CASES`' `patch` add `withdrawalTiming: 'end'` (the scan grid feeds
   `bracket-search`, `order-lever`, `plan-search`, `conv-*`, `split-order-floor`, `two-return-split`, the `property:` scans,
   `tests/bracket_search.js`, `cliff_plan.js`, `conversion_sizing.js`, `replay_check.js`, `solver_scan.js` and the benches; the
   benches stay comparable with their history).
2. `tests/helpers/plan-households.js`: a `END = { withdrawalTiming: 'end' }` spread into every exported household (PLAN_G58,
   `planG62()`, ORDER_*, SPLIT_*, DEPLETING bases, ...), with a comment saying why.
3. Per file, for a suite with its own literals: the file's base patch (or its `setup` / `runAt` helper) spreads `withdrawalTiming: 'end'`.
   Expected: `maintained-reserve`, `moves`, `cash-flow-balance`, `contribution-limits`, `conversion-answer`, `conversion-fill-draw`,
   `conversion-none`, `gains-capped`, `mix-fallthrough`, `objectives`, `plan-superset`, `se-settlement`, `ss-claim-basis` and
   `ss-survivor` (the fingerprint literal cases' subject is the SS keys at their defaults: pin, keep `'47067756'`), `stored-plan`;
   plain Node `historical_tax_indexing.js` (set the field through the page's state before the runs), `se_health.js`,
   `lump_income.js`, `inherited_accounts.js`. The final list is whatever still fails after 1 and 2; each pin gets a one-line comment
   (`// Timing pinned to 'end': this test's subject is X, not the timing (the default is 'mid' since <PR>).`).
4. Not pinned (they are the record of the default, regenerated): `tests/snapshots/us.json` (`npm run snapshot:update`),
   `tests/snapshots/ui_us.json`, and `tests/snapshot_scenarios.js` stays unpinned (it is the snapshot's input). A consumer of
   `snapshot_scenarios` whose subject is not the timing (`planG62()`, `conversion-none`) is pinned where it reads the scenario.

No `src/` change is made to make a test pass (CLAUDE.md test rule 7): if a pin hides a real interaction, it is reported instead.

## Code changes

- `src/us/core/inputs/defaults.js`: `withdrawalTiming: 'mid'`; the comment says `'mid'` is the default (since this PR) and `'end'`
  the planner's behavior before.
- `src/us/ui/inputs/fields.js`: `fallback: 'mid'` (a junk value reads as the default, as every other choice field).
- `src/shared/core/projection/withdrawal-timing.js`: the comment (no longer "the default" for `'end'`; an unknown value is 0, the
  engine's safe reading; `normalizeState` maps a junk value to the default before the engine sees it). No code change: the engine
  only ever sees normalized values.
- `src/us/index.html`: `wtMidBtn` starts `aria-checked="true" class="active"`, `wtEndBtn` not (the static markup matches the default
  before the first sync); the helper line becomes "When money leaves the account (through the year, the default, is recommended)"
  or shorter if it wraps past one line (measure at 1280 and 390); the info bubble's End-of-year sentence keeps "as the planner did
  before this setting"; the method list item (line ~328) is rewritten: "by default each dollar spent misses half a year of its
  account's return (and each dollar saved earns it), close to spending monthly; 'End of year' is the old convention (every withdrawal
  after a full year of growth), 'Start of year' a full year."
- US version badge V206 -> V207. Canada badge untouched (no Canada change).

## Saved plans and the stored-plan fingerprint

- An autosave, a saved file or an undo snapshot without the key (every save made before #128, i.e. every real user's save: #128 is not
  on Pages) normalizes to `'mid'`: the intent. Its figures move on the first load.
- A save made on #128's branch with `'end'` written explicitly keeps `'end'` (normalize keeps a valid value). None exist outside
  development.
- **Fingerprint**: `fingerprintJson` keeps counting the key only away from `'end'`. So a stored plan applied before the flip (its
  `madeFor` hashed without the key) now differs from the live fingerprint (which carries `withdrawalTiming: 'mid'`), and the card says
  "computed for different inputs" until re-applied; the guard still compares it with the automatic plan on the live inputs and uses
  it only if it still wins. This is truthful (the plan was searched under year-end timing) and follows the owner's 2026-10-29 decision
  for step 5 (no fingerprint compatibility code; `legacy_state.js`'s "stored plan across step 5" case). A user who picks End of year
  gets the pre-flip fingerprint back, so an old plan reads fresh again. The alternative (count the key only away from `'mid'`) would
  keep old plans "fresh" while their numbers moved under them; rejected.
- `legacy_state.js`'s "stored plan across step 5" case: its save has no timing key, so it now loads at `'mid'`, and its card line
  changes from "computed for different inputs ... still beats" to "computed for different inputs and no longer beats the automatic
  plan, which is in use (it scores lower)". That is the real outcome for such a save, so the case is **not** pinned: the expected line
  and the corpus baseline are updated (`node tests/legacy_state.js --update`), and a comment records why. The `'empty'` and other
  corpus cases move only by the default key's value.
- The fingerprint comment and engine.md / inputs-and-ui.md say this.

## Tests (test-first where Vitest)

`tests/unit/us/withdrawal-timing.test.js` (its counter total updated):
- "the default is mid": `normalizeState({}).withdrawalTiming === 'mid'`; a junk value maps to `'mid'`; `'end'` kept.
- The rows case: a state with no key gives the same rows as `'mid'` (toStrictEqual) and carries `timingGrowth`; `'end'` has no
  `timingGrowth` field (unchanged).
- Fingerprint: `storedPlanFingerprint` of a state with no key (normalized: `'mid'`) differs from the same state at `'end'`; at
  `'end'` it equals the hash of the JSON with the key removed (the pre-flip fingerprint). A case reproduces the saved-plan story:
  a fingerprint taken over `{ ...s, withdrawalTiming: 'end' }` (what a pre-flip Apply stored) no longer matches the live default.
- A replay at the default: `apply` of `choose`'s intents reproduces `choose`'s rows at `'mid'` for PLAN_G58 (pinned households no
  longer cover the default, so one plan-level invariant is checked at it).
- The existing per-value cases stay as they are (they name each value explicitly).

`test_withdrawal_timing.js`: "Through the year is the default" (`#wtMidBtn` checked on a fresh load, rows carry `timingGrowth`),
End of year gives rows with no `timingGrowth` and a higher last balance, and clicking Through the year again gives back the
default rows exactly; the reload and fit checks stay.

## Docs

README (the feature line: "Through the year" is the default; "End of year" the old convention), engine.md's withdrawal timing
paragraph (the default, the saved-plan note), inputs-and-ui.md (no change needed beyond a default note if it names one),
test-inventory.md (the timing suite's new cases, the UI script's default, and a line for the pinned helpers in the scan-grid and
plan-households entries), `docs/roadmap.md` (the flip done; the Canada port remains). `docs/reference.md` gets a short entry (the
flip, what moved, the stored-plan note), per CLAUDE.md (this work is outside the batch plan).

## Order of work and verification

1. Tests first: the timing suite's new default cases (fail), then the defaults / fallback / markup (pass).
2. Pins: scan-grid and plan-households, re-run `npm run test:unit:us`, then per-file pins until green; `npx vitest run --sequence.shuffle`.
3. Copy, badge, docs.
4. `npm run build`, the plain-Node chain, `node tests/legacy_state.js --update` and `npm run snapshot:update` (US moves; Canada must
   not: checked by diffing `canada.json` and `ui_canada.json`, which must be byte-identical).
5. Commits: (a) tests and the flip, (b) the pins, (c) copy and docs, (d) the baselines, its message saying it is the intended
   behavior change and which baselines moved. Opus code review, fix wave, `npm test`, `npm run test:ui`, PR against #128's branch.

Not verified by this PR: Node 22 (CI) for the new engine-comparison cases (rule 6: they compare two runs in one process, so they are
version-safe by construction).

## Plan review (Opus, 2026-11-28) and what changed

No blockers; the fingerprint choice (count the key away from `'end'`) was checked as sound (the claiming card, search key and memo
keys are in-memory and miss once; undo and scenario mode hold whole states; the seed leaves the key out). Each point supersedes the
text above where they differ.

1. **plan-households.js**: pin only the US households picked for a property (PLAN_G58, `planG62()`, ORDER_*, SPLIT_*). `households()`
   (engine-ratchet, run-context: invariants) and the constants shared with Canada (`DEPLETING`, `SURVIVOR`, `CHILD`, `LOAN`, a list
   row) stay unpinned: Canada's normalizeState would carry a US key through.
2. **cash-flow-balance**: the per-row balance identity holds at end, mid and start (the reviewer measured every case within $0.03), so
   it is not pinned as a file: the balance runs at the default and the household-dependent feature checks pin `'end'` where needed.
   The same rule for Sankey and replay suites: pin a household-dependent check, never an identity.
3. **scan-grid**: `scanHouseholds({ ..., timing = 'end' })` and `GAP_CASES`' `patch` take a timing option (default `'end'`), so the
   scans and benches stay comparable; `replay_check.js` and `solver_scan.js` are run once at `'mid'` by hand before the PR and the
   result reported in the PR. `tests/yardstick.mjs`'s own `TWO_RETURN` literal is pinned too. One `bench_runs_interleaved` measurement
   at `'mid'` reported in the PR.
4. **'end' stays bit-identical, checked**: before `snapshot:update`, `snapshot.js` and `snapshot_ui.js` run once with every scenario
   forced to `'end'` (a local, uncommitted patch) against the old baselines: must match 564/564 (and the UI cases' rows hashes). The
   result goes in the baselines commit message, with the note that default rows now carry `timingGrowth`.
5. **legacy_state**: the existing step-5 case was already stale, and its assertion accepts either card line, so only its hash moves.
   Two new cases: a save whose `madeFor` is the pre-flip fresh fingerprint of its own state (recorded on the pre-flip build), which
   must now read "computed for different inputs"; and the same save with `withdrawalTiming: 'end'`, which must read fresh. Corpus
   entries for `{ withdrawalTiming: 'end' }` (kept) and a junk value (reads `'mid'`).
6. **Fingerprint test**: through `storedPlanFingerprint` the key cannot be removed (normalize puts `'mid'` back). The test uses the
   hand-recorded literal: `storedPlanFingerprint({ ...RETIREE-style state, withdrawalTiming: 'end' })` equals the pinned pre-flip
   literal and the default differs from it; the existing `noKey` case is rewritten.
7. Stale comments to fix: run-projection.js ~227 and ~3112, plan-optimizer.js ~35-43 and ~71 (and a note that the default is now in
   the hash, a deliberate break from spec 9's rule), balances.js ~30, simulate.js ~59.
8. The helper line stays short: "When money leaves the account (the default, recommended)".
9. test-inventory.md: the scan-grid `timing` option; engine.md's "bit-identical at the default" wording follows the change.
