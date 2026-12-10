# PR 2: the deduction-only conversion target ('b0') — Implementation Plan

> **Status: dropped (owner, 2026-12-09), not implemented.** Task 1 was built (2eee3a24) and reverted; Task 2 was built twice and
> discarded. The measurement and reasons are in the spec's Part 2 and `docs/reference.md` ("Optimizer plan quality, PR 2 dropped").

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new per-year conversion sizing target `'b0'`, the largest conversion that leaves the year's federal ordinary taxable
income at 0 (it only uses the deduction), offered in `choose`'s per-year sizing and so in the whole-run pass, ranked by the
same score as every target.

**Architecture:** A new pure function `deductionRoom` in `src/us/core/withdrawals/roth-conversion.js` finds the room per return
from the same ordinary income and deduction `taxFor` uses (no `taxFor` call). `resolveConvTarget` gets a `'b0'` branch that calls
a new `deductionRoom` callback the two conversion blocks pass beside `bracketTop`. `choose` prices `'b0'` as one more candidate.
`'b0'` is a `conv` target only: not in `BRACKET_CANDIDATES`, the flat-bracket search, the card or the sidebar select.

**Tech Stack:** plain ESM under `src/`, Vitest (`tests/unit/`), the Node engine helper (`tests/helpers/engine-node.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-08-history-ranking-design.md`, "Part 2" and "Review resolutions (Fable, 2026-12-08)",
Part 2 (the resolutions win where they differ).

## Global Constraints

- Engine rules (CLAUDE.md): `deductionRoom` takes the context first, reads only its arguments and `ctx`, allocates nothing per
  call (module scratch arrays for the age lists, registered in `tests/engine-purity.json` in the same commit), imports no store
  module.
- Exact comparisons only in Vitest (`toBe` / `toStrictEqual`); hand-computed figures stay literals; engine outputs are compared
  between two runs in one process (CLAUDE.md "Writing a Vitest test", rules 2 and 6).
- `0` keeps its meaning "no conversion" in `rothBracketByAge`; `'b0'` exists only as a `conv` target.
- The keep rules are unchanged: `pickConvTarget` (ties to the bracket, then the smaller amount; a win needs more than $1),
  `greedyAccepts` / `bracketCandidateBetter` (`max($1, 0.1%)`), `userBracketStands`, toggle on never below toggle off, the
  automatic plan never below conversions off (PR 1).
- A bug a test exposes elsewhere in `src/` is reported, not fixed here.
- Snapshot movers are listed and the owner OKs them before `npm run snapshot:update`; the commit says so.
- US version badge `V233` -> `V234` in `src/us/index.html`, in the commit with the user-facing change (main is V232 after #159,
  PR 1 is V233). Canada unchanged.
- Gates (owner, this series): full planning median within +15 ms of the base (`node tests/bench_planning.js --base <PR 1 build>`)
  and within 250 ms (toggle off) / 350 ms (toggle on); Optimize (`node tests/bench_optimize.js --base <PR 1 build>`) within +15%.
  The base is PR 1's tip `65bc597f` (it includes main's #159; a built `git worktree` of it).
- Wording fixed by the spec: the schedule's why cell for a `'b0'` year is "Used the deduction only".

## Rebased on #159 (V232) and PR 1's tip `65bc597f`, 2026-12-09

#159 made the bracket fill (`solveRothConversionTop`, new last argument `gainsBelow = 0`, the callers pass `estGain` / `gain`)
count `invOrd` as ordinary income and the year's gains, `invQual` and lump gains in provisional income, and gave the IRMAA cap a
`MAGI_ITER_TOL` margin. `deductionRoom` already counts the same terms (Design decision 4), so the room and the bracket tops now
agree on what income is; the one difference is on two returns, where the fill prices one combined return and `deductionRoom`
prices each return as `taxFor` does (Design decision 3). The deduction figures the tests use (16,100 / 32,200 / 2,050 / 6,000)
are unchanged. #159 re-pinned figures in the files Task 2 extends: `conversion-choose.test.js` (the Medicare household's year-0
winner is now `'b10'`), `conversion-plan.test.js` (count 233; NY at 100 keeps no none age; TX at 100's known exception is age 65);
start from those values. PR 1's `pickFlatBracket` tie rule (a card row's `converts`) is untouched: `'b0'` is not a card row.

## Design decisions the plan makes (beyond the spec)

1. **Not a closed form, a cheap bisection (deviation from the resolution's "closed form").** "Deduction less other ordinary
   taxable income" overshoots whenever Social Security is taxable (each converted dollar adds up to 85 cents of taxable benefit)
   and when the senior deduction or the medical floor moves with AGI. `deductionRoom` therefore bisects (24 steps, as
   `solveRothConversionTop`) on a cheap gap function, `ordinary(c) - deduction(c)`, built from the same terms as `taxFor`'s
   branches. It never calls `taxFor`, so the resolution's objection (24 `taxFor` calls, credits inflating the room) does not
   apply: credits are not in the gap. Record the deviation in the Task 1 commit message.
2. **Conservative where the true deduction depends on things the gap leaves out:** state tax paid is 0 in the itemizing test (as
   `solveRothConversionTop`), medical expenses are 0 (at the sized-year resolve `profile.medicalExpense` still holds the previous
   pass's or year's value, which is not in the snapshot, so reading it would let choose's sized phase and apply's first phase
   resolve differently: replay and apply-reproduces-choose), and the QBI deduction is left out. Both can only make the deduction smaller, so the room never adds
   federal ordinary tax.
3. **Two returns** (two separate filers, `marryLater` before the marriage): the conversion `c` lands `c x shareA` on A's return and
   `c x (1 - shareA)` on B's (as `taxFor`'s two-return branch splits `traditionalExtra`); the gap is the larger of the two returns'
   gaps, so the room adds no federal tax on either return. A return with share 0 never limits it. The bracket fill still prices
   such a couple as one combined return (one single deduction and 10% top, #159), so here 'b0' can exceed 'b10' (two filers at 60
   with no other income, shareA 0.5: 'b10' 28,500, 'b0' 32,200); Task 2's offer rule keeps 'b0' strictly below 'b10'.
4. **Gains in provisional income:** `deductionRoom` takes as `gainsBelow` (#159's name, default 0: a missing argument would give
   NaN and a silent room of 0) the `gains` the year's `taxFor` call receives (the same figure #159's fill gets at both sites) and adds `invQual` and the
   lump gains as `taxFor` does, because they raise taxable Social Security. (They do not enter `ordinary`; whether the conversion
   pushes them out of the 0% gains band is left to the target's score, as the spec says.)
4b. **Inherited extras:** the caller passes the pass's inherited extra pair: the resolve site `profile.inhEstA/B` (as
   `solveRothConversionTop` reads them; `inhExtraA/B` are reset to 0 at the pass start), `choose` the realized `inhRealA/B`.
5. **Labels:** `convChoiceOf('b0')` is `'used the deduction only'` (so `scheduleWhy`'s `cap` gives "Used the deduction only" and the
   table tooltip "Conversion: used the deduction only"); `convRunsOf` in `planning.js` writes `'the deduction only'`. A row under
   $1 whose `convChoice` is `'used the deduction only'` (a stored plan's `'b0'` year whose other income already fills the
   deduction) says "No room left under the deduction" (`scheduleWhy`, the under-$1 branch, before rule 6).
6. **Report counts:** the whole-run pass's `report.sized.convIntents` counts a kept `'b0'` under `bracket` (it is a string target);
   no new key.
7. **A test seam `ctx.test.convB0Off`** (`NO_TEST` false; `storeRunContext` passes false): `choose` does not offer `'b0'`. It is
   how the tests and the mover list compare against today's planner.

## Review Focus

1. **Taxable Social Security:** a year with benefits and room must not end with federal ordinary taxable income above 0 at the
   room — Task 1's SS case (`taxFor` at the room equals `taxFor` at 0, and $50 more costs tax).
2. **Two returns, uneven shares:** `shareA` 0.7 or 1, B over its own deduction: the room adds no tax on either return and a
   zero-share return does not set it to 0 — Task 1's two-return cases.
3. **65 and over:** the age add-on and the senior deduction (2025-2028) are in the room; a 66-year-old's room is larger than a
   64-year-old's by them — Task 1's senior case.
4. **The room at or above the convertible balance:** `'b0'` and `'b10'` resolve to the same amount as the bracket conversion, so
   neither is offered (`convOffered`) and the bracket stands — Task 2's test.
5. **A stored plan whose `'b0'` year has no room** (other income moved up after Apply): the year converts 0 (never the -1 fallback,
   never negative) and the schedule says "No room left under the deduction" — Task 1 (resolver) and Task 3 (`scheduleWhy`).

---

### Task 1: `deductionRoom`, the resolver branch and the stored-plan validator

**Files:**
- Modify: `src/us/core/withdrawals/roth-conversion.js` (new export beside `solveRothConversionTop`, line 54)
- Modify: `src/shared/core/withdrawals/conversion-targets.js:11-13` (`resolveConvTarget`, its comment's `t` shape)
- Modify: `src/us/core/cliff-plan/plan-shape.js:82-87` (`convTargetOk` and its comment)
- Modify: `tests/engine-purity.json` (the scratch arrays), then `npm run analyze` (`module-map.md`: a new export)
- Test: `tests/unit/us/deduction-room.test.js` (new), `tests/unit/shared/conversion-targets.test.js`, the stored-plan
  validator's test (`tests/unit/us/stored-plan.test.js`)

**Interfaces:**
- Produces: `deductionRoom(ctx, profile, maxAvailable, yearIndex, drawBelow, inhA, inhB, gainsBelow = 0) -> number` in
  `src/us/core/withdrawals/roth-conversion.js`: the largest `c` in `[0, maxAvailable]` (0 when `maxAvailable <= 0`) at which
  every return's `ordinary(c) - deduction(c) <= 0`, where for each `taxFor` branch (joint, `singlePerson`, two returns) `ordinary`
  is that branch's `ordinary` with `traditionalExtra = drawBelow + c` (other income net of 162(l) when `seOn`, the inherited
  extras `inhA` / `inhB` (the arguments, never `profile.inhExtraA/B`), `invOrd`, taxable Social Security on that branch's provisional income with `gainsBelow + invQual` and the lump
  gains when `lumpOn`), and `deduction` is `federalDeduction(ctx, status, yearIndex, ages, ordinary + gains', 0, propertyTax,
  mortgageInterest, 0)` (medical 0, Design decision 2). Branch choice and status as `taxFor`: joint when
  `filingRow(profile.filing).joint`; `singlePerson` with status `FILING[filing] && filing !== 'mfj' ? filing : 'single'`; else two
  returns, `statusA = returnStatusA(profile.dependents)`, B `'single'`, each with half the property tax and mortgage interest, per
  return `gainA = (gains + invQual) / 2 + lumpGainA` (B alike), `invOrd / 2`, `tradA = (drawBelow + c) x shareA` (B: `1 - shareA`),
  agi `ordinaryA + gainA`. **A return whose share is 0 is skipped in the max** (its gap does not move with `c`; counting it would
  give room 0 whenever that return is already over its own deduction). Returns `maxAvailable` when the gap at `maxAvailable` is `<= 0`, 0 when the
  gap at 0 is `>= 0`, else the bisection's `lo` after 24 steps.
  The term reads mirror the fill exactly: `Math.max(0, profile.invOrd || 0)`, `Math.max(0, profile.invQual || 0)`,
  `profile.lumpOn === true`, each added only when non-zero. No helper shared with the fill (it would need its own scratch).
- Produces: `resolveConvTarget('b0', t)` returns `Math.min(t.deductionRoom(), t.convertible)`; `t` gains `deductionRoom` (a
  no-argument function). The branch sits before the bracket branch (`Number(target.slice(1))`). Never -1.
- Produces: `convTargetOk('b0') === true` (explicitly; `BRACKET_CANDIDATES` unchanged).

- [ ] **Step 1: Write the failing tests** (`tests/unit/us/deduction-room.test.js`, `makeCounter` with an `afterAll` total)

Each case builds a hand profile in the shape of `conversion-choose.test.js`'s one-dollar profile (Texas, so `taxFor` is the
federal tax alone; no gains unless stated; year 0), computes `r = deductionRoom(ctx, p, 1e6, 0, 0, 0, 0, gains)` and asserts the room
is exact against `taxFor` (with `p.conv = x` as `choose` sets it):

```js
const taxAt = (x) => { p.conv = x; return taxFor(ctx, p, gains, x); };
c.expect(taxAt(r)).toBe(taxAt(0));          // no added tax at the room
c.expect(taxAt(r + 50) > taxAt(0)).toBe(true); // $50 more costs tax
```

- `deduction room: single at 60, other income 6,000` — also `r` is the hand figure `16100 - 6000 = 10100` within the bisection's
  step: `c.expect(Math.abs(r - 10100) <= 1e6 / 2 ** 24).toBe(true)` (written out).
- `deduction room: married filing jointly at 60` — other income 10,000 split; hand figure `32200 - 10000 = 22000` (2026 MFJ
  standard deduction; check the figure in `federal-rules.js` before writing it) within the step.
- `deduction room: single at 66 with Social Security 30,000 a year` — the exactness pair only (taxable SS moves with `c`); and
  `r` is less than the deduction less other income (the SS cost is in it).
- `deduction room: the senior add-on` — the same profile at 64 and at 66 (no Social Security): `r66 - r64` is `2050 + 6000 = 8050`
  (2026 single add-on, senior deduction; `taxIndexFactor(ctx, 0)` is 1) within two steps.
- `deduction room: two returns, shareA 0.7 and 1` — `filing: 'single'`, `singlePerson: false`, A's other income 12,000, B's 0:
  the exactness pair; and with `shareA: 1` and B's other income 40,000 (B over its own deduction) the room is A's own,
  `16100 - 12000 = 4100` within the step (B's return never limits it).
- `deduction room: gains` — the single at 60 with `gains` 20,000: assert only that the ordinary part is exact (`r` equals the
  gain-free room: gains do not enter `ordinary` without Social Security) — the pair `taxAt(r) === taxAt(0)` would also hold inside
  the 0% gains band and proves nothing about gains.
- `deduction room: medical is not counted` — a profile with `medicalExpense: 50000` gives the same room as with 0.
- `deduction room: nothing to convert, no room, room above the balance` — `maxAvailable` 0 gives 0; other income above the
  deduction gives 0; `maxAvailable` 5,000 under a 10,100 room gives exactly 5,000.

In `conversion-targets.test.js`: `r('b0', { ...t, deductionRoom: () => 7000, convertible: 9000 })` is 7000; with `convertible:
5000` it is 5000; with `deductionRoom: () => 0` it is 0 (not -1); `'b10'` still calls `bracketTop(10)` (a spy array records the
argument; `'b0'` never calls `bracketTop`).

In the validator's test: a stored plan with `conv: { 61: 'b0' }` is valid; `conv: { 61: 'b5' }` is not; the existing cases pass.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/unit/us/deduction-room.test.js tests/unit/shared/conversion-targets.test.js` and the validator's file.
Expected: FAIL (`deductionRoom` is not exported; `'b0'` resolves through `bracketTop(0)`; the validator rejects `'b0'`).

- [ ] **Step 3: Implement** `deductionRoom` (scratch age arrays: `// load-time:` comment, registered in `tests/engine-purity.json`
  by kind; an optional fast path: with no Social Security and no 65+ age the gap is linear in `c`, so the room is the closed form
  `deduction - ordinary(0)` floored at 0 and capped), the resolver branch, `convTargetOk`. Comments say what the function mirrors and the two conservative choices
  (Design decisions 1-3).

- [ ] **Step 4: Run them to verify they pass**, then `npx vitest run --sequence.shuffle tests/unit/us/deduction-room.test.js`,
  `node tests/engine_purity.js`, `npm run analyze` and `node scripts/module-map.js --check --require-purpose`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/us/core/withdrawals/roth-conversion.js src/shared/core/withdrawals/conversion-targets.js src/us/core/cliff-plan/plan-shape.js tests/engine-purity.json docs/superpowers/inventory tests/unit
git commit -m "PR 2 Task 1: deductionRoom (the deduction-only conversion), resolveConvTarget 'b0', convTargetOk"
```
(message body: the closed-form deviation, Design decision 1.)

(The earlier Step 6, reporting that the bracket fill left `invOrd` and gains out, is gone: #159 fixed it.)

### Task 2 amendment (owner, 2026-12-09: "walk it after") — overrides Task 2 below where they differ

Why: built as one more ranked candidate, `'b0'` won the per-year shortlist slot from targets that serve the whole run better
(RI held household: depletion 92 instead of 93; start-search household H with a crash at 63: end value 0.45% lower) and changed
the `'none'` winners the pass walks (5 premise pins in 4 guarantee suites). The owner chose to keep PR 1's proposal untouched
and walk `'b0'` afterwards, as the `'none'` ages are walked. What this guarantees (Opus check): each pass's final `cur` is never
below that pass's PR 1 `cur` (`greedyAccepts` chains). The final plan is not guaranteed against PR 1's: the picks between passes
(`userBracketStands`, `leverPassStands`, the no-conversion candidate, the start-search chain) are partial orders and can flip when
one side improves; the existing floors (toggle off, conversions off, the user bracket) still hold, since every comparison runs
after the walk. The named-household test below checks the final plans; a failure there is a finding for the owner. A deliberate deviation from the spec's
"ranked as every target is" (record it in the commit and `docs/reference.md`).

1. **`choose`: `'b0'` is priced, never picked.** `pickConvTarget`, the year's winner and the shortlist entry are computed from
   exactly today's `cands` (no `'b0'` in them), so a proposal run's rows, `cliffConvIntents`, `cliffConvShortlist` and
   `cliffConvNone` are byte-identical to PR 1's. After them, when `ctx.test.convB0Off` is false, `'b0'` is resolved and priced
   like any candidate (the same `priceConv` / `convScore`, the bridge check) and, if offered (`c >= 1` and
   `c < resolveConvTarget('b10', t) - 1`), not dropped, and its score is more than $1 above the year's winner's score, the year's
   Partner A age is appended to a new list `convB0` (ascending; returned as `cliffConvB0`, non-enumerable, beside
   `cliffConvNone`, only where `cliffConvNone` is defined (about 3545), not on apply runs; an empty array when nothing
   qualifies). Placement: not through `add` (it pushes into `cands`): after the line loop, `convOffered(c0, conversionAmount)`
   first, then `priceConv(c0)` BEFORE the `profile.conv = convSave` / `medicalExpense = medSave` restore (about 2578; `priceConv`
   sets both), and the bridge drop after the bridge block with the same `bridgeShort` call (`c > conversionAmount`,
   `bracketTotal`). Trace: `planTr.conv.b0 = { c, score, dropped, offered }` (null when
   not priced); `planTr.conv.candidates` is unchanged.
2. **`walk` (run-projection.js about 3881): the `'b0'` ages last.** After the all-none candidate, with the budget left (one
   `tried` count for every walk; `budgetHit` stays PR 1's, and the `'b0'` walk reports its own `b0BudgetHit`; a household that
   used the whole budget never tries `'b0'`), each age of `sv.cliffConvB0`, ascending, that is not
   an age of `conv0` (a start's prefix) tries `{ ...conv, [age]: 'b0' }` (replacing whatever `conv` holds there), accepted only
   by `greedyAccepts(m, cur)`. Counters `b0Tried`, `b0Accepted` (not added to `accepted`). `walk` returns them.
3. **`sizePass` and the report.** `report` gains `b0Proposed` (the list's length), `b0Tried`, `b0Accepted`, `b0BudgetHit` (after `allNoneAges`
   in `sizePass`'s literal, so before `userTried`; `offPass` copies them too). Three tests pin the full key list: bracket-search
   .test.js about 306, conversion-plan.test.js about 44, order-lever.test.js about 436: update them. `convIntents` counts a kept
   `'b0'` under `bracket` (no new key); `allNoneAges` can name an age the `'b0'` walk later replaced: say so in the comment. The kept test becomes `(wk.accepted > 0 || wk.allNoneAges.length > 0 || wk.b0Accepted > 0) &&
   bracketCandidateBetter(wk.cur, base)`. `walkBest` (the result before the candidate) is unchanged. Every other caller of `walk`
   (the conversion start search) gets the `'b0'` walk the same way; check that its keep tests read `cur` and are not fooled by
   an acceptance it does not count.
4. **What stays from Task 2:** `deductionRoom` at the resolve site (an apply run with `conv[age] === 'b0'` sizes it), the labels,
   `convRunsOf`, the seam (with `convB0Off: true` no age is listed, so the planner is PR 1's), the Step 0 probe result (TX gap
   household at 56-61 over the FPL, `'b0'` priced and losing) and the offer rule.
5. **Tests (replacing Task 2's "wins" and "loses" cases):**
   - *byte-identical proposal:* for the gap households, `choose` with and without `convB0Off` gives `toStrictEqual` `rows`,
     `cliffConvIntents`, `cliffConvShortlist` and `cliffConvNone`; under `convB0Off` `cliffConvB0` is `[]`; on an apply run it is
     undefined (conversion-none.test.js about 90).
   - *the walk keeps `'b0'`:* the MFJ 58 household the first attempt found (+27k against PR 1) or another synthetic one: the kept
     plan's `conv` holds `'b0'` at some age, `report.sized.b0Accepted > 0`, that row's `convChoice` is
     `'used the deduction only'`, and (an age without Social Security) its `conversionAmount` equals `deductionRoom` there within
     `MAGI_ITER_TOL`, written out.
   - *each pass never below PR 1:* `sizePass`'s final `cur` with `'b0'` against `convB0Off`: depletion age and first home draw
     no earlier; with both equal, the score not below (exactly equal when `b0Accepted` is 0).
   - *the named households' final plans:* the gap households, RI held and start-search H, the same comparison on the kept plan;
     a failure is a finding (stop and report), not a re-pin.
   - *loses in Texas ACA over the FPL:* the TX gap household at 56-61: `planTr.conv.b0` is offered, its score below the winner's,
     and those ages are not in `cliffConvB0`.
   - the convertible-balance case and the seam case as in Task 2.
6. **Docs (Task 3 adds them):** the walk comment block (about 3854-3880), the report-fields comment (about 3980), cliff-plan.md's
   walks and report fields, test-inventory.md.
   - conversion-plan.test.js's walk invariants count the `'b0'` runs apart: about 143-144 use `s.tried - s.noneTried -
     s.b0Tried`, about 150 adds the `'b0'` ages new to `conv`, about 156 allows `'b0'` replacing a `'none'` age.
   - The 5 failing premise pins must pass unchanged. A pin that moves because the `'b0'` walk accepted an age is updated only
     after its trace shows the acceptance, named in the commit.

### Task 2: `choose` offers `'b0'`; the labels; the seam

**Files:**
- Modify: `src/us/core/projection/run-projection.js` — the sized-year resolve (about 1418-1428, beside `bracketTop` at 1424: `t` gains `deductionRoom: () =>
  deductionRoom(ctx, profile, convertibleT, year, estTrad, profile.inhEstA || 0, profile.inhEstB || 0, estGain)`; `estGain`
  estimates the `wd.taxableGainGross` the settlement's `taxFor` gets; in a contribution year the price uses other gains and the
  room still uses `estGain`: say so in the comment); `choose`'s candidate list
  (about 2468-2531, `bracketTop` at 2476, `add('none', 0)` at 2525: `t` gains `deductionRoom: () => deductionRoom(ctx, profile, convertibleT, year, drawTrad, inhRealA, inhRealB, gain)`, and `'b0'` is
  added before the bracket loop unless `ctx.test.convB0Off`); `convChoiceOf` (about 97-101); the `choose` comment block
- Modify: `src/us/core/cliff-plan/planning.js:198-206` (`convRunsOf`: `'b0'` -> `'the deduction only'`)
- Modify: `src/shared/core/projection/run-context.js:7` (`NO_TEST.convB0Off: false`, after `convRunBudget`),
  `src/us/core/cliff-plan/planning.js:37` (`convB0Off: false` in the same place), `tests/unit/shared/run-context.test.js:44,193`
- Test: `tests/unit/us/conversion-choose.test.js` (new cases), `tests/unit/us/conversion-plan.test.js` (the summary clause)

**Interfaces:**
- Consumes: `deductionRoom(ctx, profile, maxAvailable, yearIndex, drawBelow, inhA, inhB, gainsBelow = 0)` and `resolveConvTarget('b0', t)` from Task 1.
- Produces: `choose`'s candidates may hold `{ target: 'b0', c, score, dropped, total }`; `sim.cliffConvShortlist` /
  `cliffConvIntents` and a plan's `conv` may hold `'b0'`; `row.convChoice === 'used the deduction only'` in a `'b0'` year;
  `ctx.test.convB0Off`.

Where `'b0'` goes in the list: after `add('none', 0)` and before the bracket loop, as `c = resolveConvTarget('b0', t)`, added only
when `c >= 1` (a room under $1 would make a row the schedule calls "No room left under the deduction") and `c <
resolveConvTarget('b10', t) - 1` (otherwise 'b10' covers it: on two returns the fill's combined-return top can sit below the
per-return room, and `pickConvTarget` gives ties to the earlier entry, so an unchecked 'b0' would win a tie at the larger
amount). The comment says the inherited extras differ from the fill's on purpose here (`inhRealA/B`, as `taxFor` prices; the
fill reads `profile.inhEstA/B`). The bracket loop's `seen` test already treats a `'b0'` entry at the same amount as
seen, so an equal `'b10'` top is not added (Review Focus 4). The bridge check and `pickConvTarget` need no change.

- [ ] **Step 0: Probe (scratchpad, not committed):** trace `choose(conv: {})` for the TX gap household `early ACA single (TX)` at
  75 and two or three Texas ACA variants (other spending / taxable mixes): per ACA year, pre-conversion MAGI against 100% FPL and
  each candidate's score. Pick the household and years for the "loses" test (MAGI at or over the FPL, 'b0' priced and losing). If
  no Texas ACA year at or over the FPL has 'b0' losing, stop and report the traces to the controller (the spec's acceptance
  needs the owner) before writing the test.

- [ ] **Step 1: Write the failing tests** (in `conversion-choose.test.js`, its `setup` / `choose` / `apply` helpers and `c`)

```js
it("'b0' wins a low-income year: a household with unused deduction converts exactly that room", async () => {
  // A household found by the implementer (record its patch here and why it fits). b10's extra dollars over b0 are worth
  // (lambda - 0.10 - state and premium marginals), and a tie keeps the smaller amount, so in Texas without ACA 'b0' wins exactly
  // when the year's lambda (solver.js, three finite-difference samples) is at most 0.10; it beats none whenever lambda > 0.
  // So: retired before 65, acaEnabled false, Texas, a SMALL traditional pool, no or small Social Security, later RMDs mostly
  // inside the deduction, spending covered from taxable / cash. (In an income-tax state 'b0' wins over a wider band, up to
  // about 0.10 plus the state marginal rate; a second household there is welcome, not required.)
  // choose(conv: {}, trace) at the early ages: planTr.conv.winner === 'b0' in at least one year; that year's row.convChoice is
  // 'used the deduction only'; the row's conversionAmount equals the 'b0' candidate's c within MAGI_ITER_TOL (written out);
  // apply(r) reproduces the choose run's rows (toStrictEqual on the conversion column, as the existing apply test does).
  // The 'c within MAGI_ITER_TOL' check needs a year WITHOUT Social Security: since #159 the room moves with the gains when the
  // benefit is taxable, and choose prices at the bracket phase's gain while the sized phase resolves at its own estGain.
});

it("'b0' loses where the premium credit outweighs it: a Texas ACA year whose pre-conversion MAGI is over 100% FPL", async () => {
  // Texas does not expand Medicaid and the 2026 single deduction (16,100) is above 100% FPL (15,650): a year under the FPL GAINS
  // the credit by converting to the room, so 'b0' rightly wins there (beating the acaFloor 'over' target). The spec's case is a
  // year at or over the FPL, where each converted dollar raises the expected contribution and loses credit. Step 0 picks the
  // household and years from a probe; assert: in those years 'b0' is a candidate (c > 0), is not the winner, and scores below it.
});

it("'b0' and 'b10' at the convertible balance: neither is offered (the bracket conversion is the whole balance too)", async () => {
  // A household whose convertible balance is below its deduction room in some year: there the user-bracket conversion is also
  // convertibleT (no MAGI ceiling sits below a deduction), so convOffered is false for both: that year's trace holds no 'b0' and
  // no 'b10' candidate and its winner is the bracket target (null).
});

it("'b0' is never offered at or above 'b10': two separate filers", async () => {
  // filing 'single', singlePerson false, both at 60, no other income, shareA 0.5: the room is 32,200 and the 10% fill 28,500
  // (Design decision 3), so no trace year holds a 'b0' candidate; and in a single-return household every 'b0' candidate's c is
  // below that year's b10 c by more than $1.
});

it('the seam: convB0Off gives no b0 candidate and is the PR 1 planner', async () => {
  // the 'b0'-winning household above: computeCliffPlan with { ...ctx.test, convB0Off: true } (newRunContext, as plan-search's
  // noConvMemo test builds its context): no candidate in any trace is 'b0', and the plan's conv holds no 'b0'.
});
```

And in `tests/unit/us/conversion-plan.test.js`: `cliffPlanSummary` of a plan with `conv: { 61: 'b0', 62: 'b0', 63: 'b12' }` says
"the deduction only at 61-62; the top of the 12% bracket at 63".

The existing `the shortlist` test (NY at 75) may change its recorded entries now that `'b0'` can be a year's best non-bracket
candidate: update its expected list only after checking each moved age's trace shows `'b0'` scoring best, and say so in the
commit message. The same rule for the Medicare household's year-0 intent (`conversion-choose.test.js:272`, `'b10'` since #159)
and for anything #159 re-pinned in `conv-zero-by.test.js`.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/unit/us/conversion-choose.test.js`
Expected: the `'b0'` tests FAIL (no `'b0'` candidate); the seam test FAILS until `convB0Off` exists in `NO_TEST`.

- [ ] **Step 3: Implement** the two `t` callbacks, the candidate, the labels, the seam (Design decisions 5-7).

- [ ] **Step 4: Run the whole unit suite**

Run: `npm run test:unit`
Expected: PASS. Every guarantee suite must pass unchanged: `conversion-none.test.js` (never below conversions off),
`order-lever.test.js` and `split-order-floor.test.js` (toggle on never below toggle off), the user-bracket and conversion start
search suites. An `afterAll` count that moves is updated with the reason in the commit; a guarantee test that fails is a
finding: stop and report it.

- [ ] **Step 5: Commit**

```bash
git add src/us/core/projection/run-projection.js src/us/core/cliff-plan/planning.js src/shared/core/projection/run-context.js tests/unit
git commit -m "PR 2 Task 2: choose offers the deduction-only target 'b0'; labels; ctx.test.convB0Off"
```

### Task 3: the schedule line, gates, movers, the review sample, docs and the badge

**Files:**
- Modify: `src/us/ui/results/roth-optimizer.js:230-252` (`scheduleWhy`: the under-$1 `'used the deduction only'` line, Design
  decision 5, placed after the `convZeroBy` checks (after the `'empty'` line, about 243) and before `filled` and rule 6: a stored
  `'b0'` year with nothing left to convert or a 72(t) lock keeps "Nothing left to convert" / "Locked by the 72(t) payments"; a
  carried sized target never gets `convZeroBy: 'full'` (run-projection.js about 1489); the rule list comment)
- Modify: `src/us/index.html` (badge V233 -> V234), `README.md` (the conversion sizing feature line: the deduction-only size),
  `docs/architecture/cliff-plan.md` ("Per-year conversion sizing": the `'b0'` target, `deductionRoom`, the label, the seam; beside
  #159's fill paragraph (about 512-520), the per-return room against the fill's combined return and the offer rule),
  `docs/architecture/test-inventory.md` (`deduction-room.test.js` and the new cases), `docs/reference.md` (a dated entry: the
  deviation, the gate figures, the movers)
- Test: `tests/unit/us/conv-zero-by.test.js` (its `scheduleWhy` cases)

- [ ] **Step 1: Write the failing test:** `scheduleWhy({ age: 61, conversionAmount: 4000, convChoice: 'used the deduction only',
  convHeldBy: 'sized' }, 12, 'the plan')` is `'Used the deduction only'` (passes already through `cap`); the same row with
  `conversionAmount: 0` is `'No room left under the deduction'` (fails today: rule 6 gives "Used the deduction only"); with
  `conversionAmount: 0, convZeroBy: 'empty'` it is `'Nothing left to convert'`. Build the
  rows with whatever fields the existing cases use for `convMoved`.
- [ ] **Step 2: Run it to verify it fails**, implement, run it to verify it passes.
- [ ] **Step 3: Gates** (`npm run build` first; the base is a built worktree of `65bc597f`):
  `node tests/bench_planning.js --base <dir>` — every row within +15 ms of base and within 250 / 350 ms;
  `node tests/bench_optimize.js --base <dir> --rounds 3` — each household within +15%. A failed gate: stop and report the figures.
- [ ] **Step 4: The review sample:** re-run PR 1's scratch check (every 4th conversions-on grid household of `scanHouseholds`
  plus the three gap households at 95; the automatic plan against the conversions-off planning on the standard projection, in
  Node through `tests/helpers/engine-node.mjs`): the count ending below conversions off by more than `max($1, 0.1%)` stays 0.
  Also record how many households' kept plans hold a `'b0'` age and the median end-value change against `convB0Off` (the PR
  description's figures). Scripts stay in the scratchpad.
- [ ] **Step 5:** `npm test` up to the snapshot step; list every snapshot mover (scenario, field, before -> after). Stop and send
  the list to the owner; no `snapshot:update` without the OK. With 0 movers, skip to Step 6.
- [ ] **Step 6:** After the OK (if needed): `npm run snapshot:update`, the badge, the docs; `npm test` green; then ALL root UI
  scripts, `node tests/ui_scripts.js` (about 2½ minutes, in the background; CI runs every one, and PR 1 failed CI when only
  `npm test` ran locally). Expected: every script passes.
- [ ] **Step 7: Commit**

```bash
git commit -am "PR 2: schedule line, docs, US V234 (snapshot movers: <none | list, owner OK <date>>)"
```
