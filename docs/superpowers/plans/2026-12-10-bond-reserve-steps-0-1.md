# Bond reserve, Steps 0, 0b and 1: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Part 3 history search with the bond settings switched off (Step 0). Lower the US default `bondYears` to 2
(Step 0b). Add a 48-household draw-rate measuring set and a "failed years" ranking key with its card row (Step 1, PR D).

**Spec:** `docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`. The owner's decisions are O1-O4 there.

**Three PRs, in this order:**

| PR | Branch | Base | Badge (US) | Moves |
|---|---|---|---|---|
| Step 0 | `claude/optimizer-history-ranking-fb8ce9` (more commits; the Part 3 PR) | its tip `6fc01bd2` | stays V235 (unshipped) | `ui_us.json` text hash (already pending the owner's OK) |
| 0b | new, from `main` after Part 3 merges | `main` | next free (V236 if first) | the US default household: unit-test pins, golden pins, `ui_us.json` (owner's OK) |
| 1 (PR D) | new, from `main` after Part 3 merges | `main` | next free | history suites, the card's history table |

0b and PR D are independent and can run in parallel, each in its own worktree. Whichever merges second merges `main` first and
takes the next badge number. Each PR's plan section is reviewed before it is built. This document is that plan, and it gets
an Opus review before any PR starts.

## Global constraints

- `CLAUDE.md` rules, in particular:
  - Engine purity: new engine code reads `ctx.inputs`, imports no store module, and a module-level call initializer gets an
    `engine-purity.json` entry.
  - Exact comparisons in Vitest. Never `toBeCloseTo`; a tolerance is written out as a boolean check.
  - Expected values are hand-computed, or are comparisons of two runs in one process.
  - Count checks with `makeCounter` and assert the count in `afterAll`.
  - A new suite is run alone and shuffled (`npx vitest run <file> --sequence.shuffle`) before its commit.
- No projection figure moves in Step 0 or PR D. In 0b, only households that do not set `bondYears` move.
- `npm run snapshot:update` only with the owner's OK, named in the commit message.
- Synthetic households only. Never the owner's figures (public repo).
- A bug found in `src/` while testing is reported to the owner, not fixed in the same commit.
- Each PR is verified with `npm test` **and** `npm run build` then `node tests/ui_scripts.js` (every root UI script).
- Never push or open a PR without the owner's go. Reviews (per task and final) run on model opus.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

## PR Step 0: the bond settings off in the history search

Work in the worktree that has `claude/optimizer-history-ranking-fb8ce9` checked out. First merge this docs branch
(`claude/bond-roadmap-spec-b39a40`) into it (docs only; same base `6fc01bd2`), so the spec and plan travel with the PR.

### Task 0.1: the switch in the engine

**Files:** `src/us/core/optimizer/history-search.js`, `tests/unit/us/history-search.test.js`.

- [ ] **Write the failing tests first** (in `history-search.test.js`):
  - In the `searchedFields` case, pass `true` as the second argument to every existing call, so its expectations are
    unchanged. Then add the default's expectations:

```js
  // Step 0 (spec 2026-12-10 bond reserve): the bond settings are off by default; only conversions are searched
  c.expect(S.hs.HISTORY_BOND_SEARCH).toBe(false);
  c.expect(S.hs.searchedFields(single)).toStrictEqual([]);
  c.expect(S.hs.searchedFields(couple)).toStrictEqual(['rothConvEnabled']);
  c.expect(S.hs.searchedFields({ ...couple, bondStart: 'held' })).toStrictEqual(['rothConvEnabled']);
```

  - Note: the first existing line `c.expect(S.hs.searchedFields(single)).toStrictEqual(['bondYears'])` becomes
    `searchedFields(single, true)`. Every call in that case takes `true` except the four new lines.
  - Add `bonds: true` to the options of the cases that reach a bond value: `memo`, `budget`, `determinism`, `re-rank dedupe`,
    `re-rank`. Also add it to `floor` and `budget`: both pass either way (review M2), but their comments describe a settings search with
    bond values.
    Leave `statuses`, `material` (`fields: ['rothConvEnabled']`) and `isNow` (budget 1) as they are.
  - A new case after `budget`:

```js
// About 1 s. Step 0: the default search (no `bonds` option) searches conversions only: candidate 0 and conversions off.
it('default: the bond settings are not searched', async () =>
  timed('default', async () => {
    const S = await setup();
    await S.w.setState(MAT);
    const { r } = await S.search({ ranking: 'histWorst', budget: 3, reRank: false });
    c.expect(r.searched).toStrictEqual(['rothConvEnabled']);
    c.expect([r.ranked, r.budgetHit]).toStrictEqual([2, false]);
    const st = S.store.state;
    c.expect([r.settings.bondYears, r.settings.bondTradPct, r.settings.bridgeBondYears]).toStrictEqual([st.bondYears, st.bondTradPct, st.bridgeBondYears]);
  }));
```

  - The last check confirms the winner's bond settings are the inputs' own. `ranked` is 2: candidate 0, then conversions off.
    The second pass tries conversions on, which is a memo hit and ranks nothing.
  - Bump `NEW_COUNT`: count the added `c.expect` calls (4 + 3 = 7, so 69) and confirm by running the file.
- [ ] Run `npx vitest run tests/unit/us/history-search.test.js`. Expect the new checks to fail (`HISTORY_BOND_SEARCH`
  undefined; `searchedFields(single)` returns `['bondYears']`).
- [ ] **Implement** in `history-search.js`:

```js
// The bond settings (bondYears, bondTradPct, bridgeBondYears) are not searched (bond reserve Step 0, spec
// docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md): under today's reserve rules (held for life, refilled in
// any up year) the search dropped the reserve in 93 of 99 households, an effect of those rules more than of market history.
// Step 6 of that roadmap turns this back on. Tests pass `bonds: true`.
export const HISTORY_BOND_SEARCH = false;
```

  - `export function searchedFields(inputs, bonds = HISTORY_BOND_SEARCH)`: the condition becomes
    `if (bonds && inputs.bondStart !== 'held') { ... }`. Update the function's comment.
  - `historySearchSteps(ctx, { ranking, budget = HISTORY_BUDGET, reRank = true, fields = null, bonds = HISTORY_BOND_SEARCH } = {})`.
    `const applies = searchedFields(orig, bonds)`. Add `bonds` (tests only) to the doc comment beside `fields`.
  - Line 1's purpose comment: "the bond settings (off: `HISTORY_BOND_SEARCH`) and conversions on / off searched ...".
- [ ] Run the file again: all pass. Then `npx vitest run tests/unit/us/history-search.test.js --sequence.shuffle`.
- [ ] `node tests/engine_purity.js`: passes with no new entry (`false` is a literal). If it flags the binding, add a
  `"constant"` entry as for `SEARCH_VALUES`.
- [ ] `npm run analyze` (a new export), then commit: "History search: the bond settings switched off (HISTORY_BOND_SEARCH)".

### Task 0.2: the card's copy, the UI script, the docs

**Files:** `src/us/index.html`, `test_plan_optimizer_history.js`, `README.md`, `docs/architecture/cliff-plan.md`,
`docs/architecture/engine.md`, `docs/reference.md`, `docs/roadmap.md`, `docs/architecture/test-inventory.md`.

- [ ] `src/us/index.html:312`: replace "They also try your retirement and bridge bond sizes, the bond split and conversions on
  or off, and Apply sets those with the plan." with "They also try turning your conversions off, and Apply sets that with the
  plan." (The search only ever turns conversions off: `history-search.js:49`.)
- [ ] `test_plan_optimizer_history.js`, case 2: add
  `ok('2: only conversions are searched', JSON.stringify(r.searched) === '["rothConvEnabled"]', r.searched);`.
  The card's `lastPlanSearch` spreads the engine result, so check that `__test_optimizePlan`'s returned JSON carries
  `searched`. If it does not, read it from the hook's documented result fields. Do not add a hook.
- [ ] Cases 3, 4 and 4b (the click path, Stop, parking) need a job of several candidates. With bonds off, SINGLE ranks about
  2, so a fast machine can finish 4b's job in the slice after the park (a flaky failure). Set their options to
  `{ ...FAST, bonds: true }` through `__test_setHistorySearchOpts` (the card spreads its options into `historySearchSteps`,
  `plan-optimizer.js:540`). Keep plain `FAST` for case 2, so its `searched` check sees the production default. Case 5 inherits
  these options from case 3's `__test_setHistorySearchOpts`, which is fine. Update the comments of 3, 4, 4b and 5 to say why.
- [ ] `npm run build`, then `node test_plan_optimizer_history.js`: all pass.
- [ ] README line 262: "They also try your retirement and bridge bond years, the bond split and conversions on or off" becomes
  "They also try turning your conversions off". Read the whole sentence afterwards; "those settings" becomes "that setting".
- [ ] `cliff-plan.md`, "The history goals": one sentence: the bond settings are searched only when `HISTORY_BOND_SEARCH` is true
  (false since 2026-12-10, bond reserve Step 0; spec named); `searchedFields(inputs, bonds)` and the tests-only `bonds` option.
- [ ] `engine.md`, at the end of the reserve bullets: a "Known limits (bond reserve roadmap, 2026-12-10)" bullet:
  - the reserve is held for life and refilled in any year at or above 0 (Steps 2 and 3);
  - a retire-now `'build'` plan buys its reserve over its first retired years, whatever the market does (Step 4);
  - the target is gross expenses times years (Step 5).
  - Name the spec.
- [ ] `docs/reference.md`, Part 3 section: a bullet "**Bond settings off (2026-12-10, owner).**" It says:
  - the 93-of-99 result below is why;
  - the three causes, one clause each (the 1941-81 bond returns; the lifelong refill and the build ramp; a household set with no
    3.5-5% draws, mostly home-owning, and rankings blind to how early a history runs out);
  - `HISTORY_BOND_SEARCH` is false, the code and its tests stay, and Step 6 turns it on;
  - the spec is named.
  - Also edit the measured paragraph "whether the bond-reserve model undervalues bonds was not examined" to point to the
    bullet.
- [ ] `docs/roadmap.md`: one backlog line, "Bond reserve roadmap Steps 2-6 (convert over N years, drawdown trigger, retire-now
  held, net sizing and cap, defaults and search and Canada): see `docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`."
- [ ] `test-inventory.md`: `history-search.test.js`'s line names the new case and count.
- [ ] Commit: "History search: copy and docs for the bond settings switched off".

### Task 0.3: verification

- [ ] `npm test`. Everything passes except `tests/snapshot_ui.js` on `ui_us.json` (the intro's `textHash`, plus Part 3's
  pending moves). Check that the diff touches only text and DOM hashes, no figure.
- [ ] `npm run build` then `node tests/ui_scripts.js`: all pass.
- [ ] Ask the owner for the snapshot OK (one update covers Part 3 and Step 0). On OK: `npm run snapshot:update` and commit
  "Snapshot: plan optimizer card (history goals, bond settings off); owner OK".
- [ ] Opus final review of the Step 0 commits. Then report to the owner and wait for the push go.

---

## PR 0b: default `bondYears` 2 (US)

A new branch and worktree from `main` after the Part 3 PR merges.

### Task b.1: the change and the pins

- [ ] `src/us/core/inputs/defaults.js:65`: `bondYears: 5` → `bondYears: 2`. Do not touch Canada.
- [ ] `npm run test:unit:us > failures.txt` (scratch). The 2026-12-10 trial failed 59 tests in 28 files:
  - `tests/unit/shared/`: moves, plan-start-fields, projection-verdict, revolving-loan, row-months;
  - `tests/unit/us/`: bracket-search, cash-flow-balance, conv-held-by, conv-zero-by, conversion-answer, conversion-apply,
    conversion-choose, conversion-fill-draw, conversion-none, conversion-plan, gains-capped, history-search, order-lever,
    plan-fingerprint, plan-search, plan-superset, se-settlement, spending-bands, split-order-floor, ss-claim-basis,
    ss-survivor, two-return-split, withdrawal-timing.
  - Compare. A file not on this list is new: look at why before pinning.
- [ ] Pin the shared helpers first. In `tests/unit/helpers/scan-grid.mjs`, add `bondYears: 5` to `patchOf`'s object and to
  `GAP_CASES`'s patch, each with a comment: "picked and recorded at the old default of 5 reserve years (bond reserve
  Step 0b)". Re-run `npm run test:unit:us`.
- [ ] For each file still failing, find the household and apply the spec's rule:
  - A household picked for, or recorded with, a property at 5 years gets `bondYears: 5` in its own patch, with the same
    comment. Most are suite-local households (`order-lever`, `conversion-fill-draw`, `gains-capped`, ...) built on
    `w.setState({...})` with the defaults.
  - A test whose subject is the default household itself (for example a plan fingerprint of `defaults`, or a "default
    household" figure): read it. Pin it if the figure was recorded for that household; update the expectation only if it is
    hand-computed from the default and the comment says so. Record each such case for the PR notes.
  - Never re-record a literal from an engine run (CLAUDE.md rule 6).
- [ ] `npm run test:unit` (both projects): pass. The Canada project should not move; if it does, stop and report.
- [ ] `npx vitest run --sequence.shuffle`: pass.
- [ ] Commit: "Default retirement bonds 2 years (US); test households pinned at 5".

### Task b.2: golden, the plain-Node checks, the UI scripts

- [ ] `npm run build`, then `node tests/golden.js`.
  - The scenarios that set `bondYears` (`testDrawdown`, `testCompounding`, `testLiveMixRothUntouched` set 0) are unaffected.
  - For every scenario that fails: add `await setInput(page, 'bondYears', 5);` where its other inputs are set, with the pin
    comment. Never change an expected figure.
- [ ] `tests/snapshot_scenarios.js`: add `bondYears: 5` to `US_R` and to the US default scenarios' patches (each with the pin
  comment), so `tests/snapshots/us.json` keeps its figures. Decide whether one US `default` scenario should show the new
  default; if so, leave that one unpinned and name it in the commit. Run `node tests/snapshot.js`: no diff except that one.
- [ ] `node tests/legacy_state.js`: every US hash moves (old saves have no `bondYears`, so they now read 2). Check the Canada
  hashes are unchanged. With the owner's OK: `node tests/legacy_state.js --update`, then confirm the diff touches US cases only.
- [ ] Before any `npm run snapshot:update` (it also runs `tests/snapshot.js --update`): the scenario pins must be in, so its
  `us.json` diff is empty apart from the named default scenario.
- [ ] `npm test`: pass except `tests/snapshot_ui.js` (`ui_us.json`: the default household's figures and hashes). The 59-test
  trial covered Vitest only, so expect other plain-Node and Playwright checks to fail too; pin them by the same rule. The plain-Node checks in `npm test` (for example `tests/cliff_plan.js`, `tests/bracket_search.js`,
  `tests/replay_check.js`) follow the same pin rule as the Vitest suites.
- [ ] `node tests/ui_scripts.js`: pin any root script that fails in the same way, in the script's own household, with the pin
  comment. Report anything that is not a default-dependence.
- [ ] Commit: "Golden and UI scripts: households pinned at 5 reserve years".

### Task b.3: docs, badge, snapshot

- [ ] Grep for a stated default: `grep -rn -i "5 years\|bondYears" README.md src/`. The 2026-12-10 check found none in the
  field's descriptor or info tip. Known sites that are fine at 2: `src/shared/core/inputs/estimates.js:90` (a 0-8 range) and
  `src/us/ui/results/render.js:110-116` (the build note). Fix any site that states 5 as the default.
- [ ] README: in the bond reserve line of the feature list, say a new plan starts with 2 years, if the line states a size.
- [ ] `engine.md`: where the reserve's default is named (if anywhere), 2 for the US and 5 for Canada.
- [ ] `docs/reference.md`: a short section "Default retirement bonds 2 years (US), 2026-12-10". It covers:
  - why: the findings' engine figures for a renter, where 2 years held is the only size never below 0 years at a 3.5% or 3.9%
    draw (0.985 / 0.985 and 0.941 / 0.926), and 5 years costs success from 3.9% up;
  - that saved plans keep their value (`normalizeState` fills only missing fields), except a save with no `bondYears` at all,
    which now reads 2 (the `legacy_state.json` move);
  - that `getBondYears`'s fallback for a non-number stays 5 (`year-factors.js:23`, shared with Canada; `normalizeState` always
    supplies a number);
  - that Canada stays at 5 until Step 6;
  - which tests were pinned and which updated;
  - that the bench and measuring scripts built on the defaults (`tests/yardstick.mjs`, `plan_mult_table.js`, `bench_*`) now
    measure a 2-year household, so their recorded figures from before this PR are not comparable.
- [ ] Badge: US next free number in `src/us/index.html`'s `<h1>`.
- [ ] Ask the owner for the snapshot OKs (`ui_us.json`, `legacy_state.json`, and the one default scenario in `us.json` if
  any); on OK update, commit with "owner OK".
- [ ] Final verification (both commands), Opus final review, report, wait for the push go.

---

## PR D (Step 1): the failed-years key and the measuring households

A new branch and worktree from `main` after the Part 3 PR merges.

### Task D.1: `failedYears` in the outcomes and the stats

**Files:** `src/us/core/optimizer/history-rank.js`, `tests/unit/us/history-rank.test.js`.

- [ ] **Tests first** (`history-rank.test.js`):
  - The three `statsOf` cases:
    - Calls without a third argument give `failedYears: 0`.
    - Update the `toStrictEqual` literals: `{ survived: 1, n: 1, failedYears: 0, worst10: 42, median: 42 }` and the empty case.
    - Add `statsOf([0, 5], 1, 7).failedYears === 7`.
  - `st(...)` gains a fourth parameter: `const st = (survived, worst10, median, failedYears = 0) => ({ survived, n: 20, failedYears, worst10, median });`.
  - New `historyBetter` cases for `failedYears` (hand-computed):
    - `histSurvive`, material, equal `survived` (15). `inc.failedYears` 40:
      - `c` 38 wins (2 >= max(1, 1.2));
      - `c` 39 falls through to `worst10`: with `worst10` 1000 → 1000 and median equal, the result is false; with `c.worst10`
        2000 against 1000 it is true;
      - `c` 42 loses even with a higher `worst10`.
    - `histSurvive`, material, `inc.failedYears` 10: `c` 9 wins (1 >= max(1, 0.3)).
    - `histSurvive`, fine (`material` false):
      - `inc` 40, `c` 39 wins;
      - `c` 41 loses;
      - `c` 40 falls through to `worst10`.
    - `histWorst`:
      - both `worst10` 0, equal `survived`, `c.failedYears` 30 against 40: wins;
      - more `survived` wins even with more failed years (`c` survived 16 and failed 50, against 15 and 40);
      - a higher `worst10` by the material margin wins even with more failed years.
    - Both 0 (every history lasts): falls through, the old behaviour.
  - `historyOutcomeSteps`:
    - In the parity case: `result.failedYears` equals a sum built by hand from `runHistoricalCyclesWith(sc).cycles`. Each
      depleted cycle contributes `rows.length - rows.findIndex((r) => r.age === cycle.depletedAge)`. This compares two runs
      in one process. Check first that `cycles[i]` carries `rows` and `depletedAge`; if not, rebuild each depleted start year
      with `simulateHistoricalWith`, as the existing `check` helper does.
    - The default household may have no depleted cycle, which makes the check trivial (0 = 0). So add a household that has
      one:
      - a renter with a high draw (about 7% with rent and healthcare), written out in full:
        `w.setState({ tenure: 'rent', singlePerson: true, children: [], ageA: 65, retireAgeA: 65, lifeExpectancyA: 95, ssMonthlyA: 0, acaEnabled: false, stateTax: 'tx', withdrawalTiming: 'end', spending: 60000, cash: 50000, cashReserve: 30000, taxable: 400000, trad401kA: 800000, tradIraA: 0, rothIraA: 0, roth401kA: 0, rothIraBasisA: 0, rothConvEnabled: false, cliffGuardEnabled: false })`;
      - assert `result.survived < result.n` first, then the sum. If every history lasts, raise `spending` and say so in the
        comment.
      - Also assert, for one depleted cycle, that its share equals `96 - depletedAge`. That is hand-computable: the rows run
        from 65 to 95, 31 rows.
  - `NEW_COUNT`: count the added checks and confirm by running.
- [ ] Run, see the failures.
- [ ] **Implement** (`history-rank.js`):
  - `historyOutcomeSteps`:

```js
  let survived = 0,
    failedYears = 0;
  ...
    const depleted = !!sim.depletedAge;
    if (!depleted) survived++;
    else {
      // The years from the first short year to the plan's end, inclusive (row.age is A's age column, so this holds for a couple
      // and after a death).
      const at = sim.rows.findIndex((r) => r.age === sim.depletedAge);
      if (at < 0) throw new Error('history rank: depletedAge ' + sim.depletedAge + ' is not a row age');
      failedYears += sim.rows.length - at;
    }
  ...
  return { outcomes, survived, failedYears, n: outcomes.length };
```

  - `statsOf(outcomes, survived, failedYears = 0)`: returns `{ survived, n, failedYears, worst10, median }`, and
    `{ survived: 0, n: 0, failedYears: 0, worst10: 0, median: 0 }` when empty. Update its comment.
  - `keysOf`: `histSurvive` → `['survived', 'failedYears', 'worst10', 'median']`; `histWorst` →
    `['worst10', 'survived', 'failedYears', 'median']`. Update the comment.
  - `historyBetter`, inside the loop after the `survived` branch:

```js
    if (k === 'failedYears') {
      // Fewer is better (spec O3): material, by at least max(1, 3%) of the incumbent's; fine, any difference.
      const fewer = inc[k] - c[k],
        tol = Math.max(1, 0.03 * inc[k]);
      if (material ? fewer >= tol : fewer > 0) return true;
      if (material ? -fewer >= tol : fewer < 0) return false;
      continue;
    }
```

  - Update the doc comment above `historyBetter` and the file's purpose line if needed.
- [ ] Run the file alone and shuffled: pass. Commit: "History rank: failed years, a key after survived in both rankings".

### Task D.2: the search passes it through

**Files:** `src/us/core/optimizer/history-search.js`, `tests/unit/us/history-search.test.js`.

- [ ] `rankOf`: `const stats = statsOf(h.outcomes, h.survived, h.failedYears);`.
- [ ] `history-search.test.js`: any `toStrictEqual` on a stats object still passes, since both sides come from `statsOf`. Add
  one check in the `material` case: `c.expect(Number.isInteger(r.stats.now.failedYears) && r.stats.now.failedYears >= 0).toBe(true)`.
  Bump `NEW_COUNT`.
- [ ] `npx vitest run tests/unit/us/history-search.test.js tests/unit/us/history-rank.test.js`: pass. Commit.

### Task D.3: the card row and the note

**Files:** `src/us/ui/results/plan-optimizer.js`, `test_plan_optimizer_history.js`, `README.md`.

- [ ] `renderHistorySearch`: after the "Histories that last" row add
  `['Years short, all histories', w.failedYears.toLocaleString('en-US'), n.failedYears.toLocaleString('en-US')],`.
- [ ] The card's intro (`src/us/index.html:312`): "first counts the start years that never run out, then the worst 10% of end
  values" becomes "first counts the start years that never run out, then the years the others fall short, then the worst 10% of
  end values". This moves `ui_us.json`'s `textHash` (owner's OK needed, Task D.6).
- [ ] `historySummary`: the note becomes "Fewer than 9 in 10 market histories last; ranked by how many do, then by the years
  they fall short."
- [ ] `historySummary`: when `r.stats.winner.failedYears > r.stats.now.failedYears`, add the spec's line ("This plan falls short
  in a few more history-years than your plan now, ...").
- [ ] The UI script:
  - `ROW_LABELS` gains 'Years short, all histories' second.
  - "5 rows" becomes 6. The Monte Carlo row index goes from 4 to 5, and the money rows' slice from `(1, 4)` to `(2, 5)`.
  - Add `ok('2: years short equals the stats', c.historyRows[1][1] === r.stats.winner.failedYears.toLocaleString('en-US') && c.historyRows[1][2] === r.stats.now.failedYears.toLocaleString('en-US'), c.historyRows[1]);`.
  - Grep the script for every other `historyRows[` index and the note text.
- [ ] `npm run build`, `node test_plan_optimizer_history.js`: pass. Run `node tests/snapshot_ui.js`: expect `ui_us.json`'s text
  and DOM hashes to move for the intro only (no figure). Check the diff.
- [ ] README: in the history goals' sentence, after "Survive the most market histories", add that ties are broken by the years
  the histories that run out fall short, and that the card shows those years.
- [ ] Commit: "Plan optimizer card: years short, all histories".

### Task D.4: the measuring households

**Files:** `tests/unit/helpers/draw-households.mjs` (new), `tests/history_draw_scan.mjs` (new),
`tests/unit/us/draw-households.test.js` (new).

- [ ] **The script first** (`tests/history_draw_scan.mjs`), plain Node, run as
  `node --conditions=us tests/history_draw_scan.mjs [--calibrate] [--jobs N] [--only <name substring>]`:
  - Load the engine as `tests/yardstick.mjs` does: `ensureUsConditions()`, then `loadEngine()` from
    `tests/helpers/engine-node.mjs` (it pins the clock and the tax year 2026). `loadEngine` exposes no importer:
    after `loadEngine()` has pinned the clock, the script imports `src/us/core/optimizer/history-search.js` and
    `history-rank.js` itself with `import(pathToFileURL(...).href)`. Its contexts come from `loadEngine`'s `ctxOf`, whose `TEST`
    object follows the shipped sizing switch.
  - Build each household as `inputsOf(patch)` and the context as `ctxOf(inputs)`.
  - **`--calibrate`:** for each household template (no balances), find the scale `s` that multiplies the template's base
    balances so the realized draw rate hits the label.
    - Bisection on `s` over [0.2, 5], 40 steps or until within 0.0001.
    - The realized rate (a fraction: 0.035, not 3.5) is `rows[k].expenses / P`, from `run(ctxOf(inputsOf(patch)))`, the
      standard projection with **no plan** (`ctxOf` defaults to `planMode: 'off'`), where `k = retireAgeA - ageA` (the first
      retired year; 0 when retiring now). `P` is the start balances' sum (`taxable + cash + every retirement account`) when
      `k === 0`, else `rows[k - 1].investable`.
    - Print each household's balances, rounded to $1,000, as a JS object literal to paste into the helper.
    - ACA cliffs can make the rate jump with the scale. If the bisection cannot get within 0.0001, or the rounded balances
      leave the rate more than 0.0005 off, stop and report the household. Do not widen the tolerance.
    - Also print each household's `netRate` (spec, "The rate is a year-0 label"): the first year both partners collect Social
      Security (the single person: the first retired year), `(rows[j].expenses - rows[j].ss) / P_j`, where `P_j` is the start
      of that year's investable. It goes into `g` beside `rate`.
  - **The scan:** for each household and each ranking, drain
    `historySearchSteps(ctx, { ranking, bonds: true })` (the default budget, re-rank on). Print one line per household and
    ranking:
    - name;
    - the winner's `bondYears` / `bondTradPct` / `bridgeBondYears` / `rothConvEnabled`;
    - now and winner `survived/n`;
    - `failedYears` (print `-` when the field is missing);
    - `worst10`, `median`, `ranked`, seconds.
    - At the end, a summary: winners by `bondYears` value.
    - `--json OUT` writes every line's fields to a file. `--compare BASE.json HEAD.json` reads two such files and prints the
      households whose winner differs, with both winners' settings and stats.
    - `--at BASE.json` (head only): for each household, also ranks the base winner's settings (one more point, its automatic
      plan) with the key on, so both winners have `failedYears` in the comparison.
  - Per household, also report whether any history runs out at 0, 2 or 5 bond years (spec acceptance line: at least 24 of 48).
  - Also print, per renter household, the plain historical view of the household's own automatic plan at `bondYears`
    0, 2 and 5 (no search): `survived/n` and `failedYears`. Compute it with `historyOutcomeSteps` and the automatic plan.
  - `--jobs N` (default 4): split households over child processes, as `yardstick.mjs` does.
- [ ] **The helper** (`tests/unit/helpers/draw-households.mjs`):
  - Line 1 is a purpose comment. It exports `drawHouseholds()`, which returns the 48 `{ name, patch, g }` in a fixed order:
    rate, then housing, then timing, then type.
  - `g = { rate, housing: 'rent' | 'own', retireIn: 0 | 3 | 5, type: 'single' | 'couple' }`.
  - The templates and their pinned fields are listed in the spec ("The measuring households"):
    - single: `singlePerson: true`, retiring at 65 (`ageA` 65, 62 or 60), `lifeExpectancyA: 95`, `ssMonthlyA: 0`,
      `spending: 40000`, `rothConvEnabled: false`, `acaEnabled: false`;
    - couple: `singlePerson: false`, `filingStatus: 'mfj'`, retiring at 62 (`ageA`/`ageB` 62, 59 or 57), life 95,
      `ssMonthlyA: 2500`, `ssMonthlyB: 1500`, SS start age 67, `spending: 70000`, `acaEnabled: true`,
      `rothConvEnabled: true`, `rothConvStartAge` the retirement age, `rothConvEndAge: 72`, `rothConvBracket: 22`;
    - both: `tenure: 'rent'` or `'own'`, `stateTax: 'tx'`, `withdrawalTiming: 'end'`, `bondYears: 5`, `bondStart: 'build'`,
      `cliffGuardEnabled: true`, `children: []`, `smoothWithdrawals: false`, `withdrawalMixEnabled: false`, `cash: 50000`,
      `cashReserve: 30000`;
    - wages before retirement: `incomeA: 90000` (couple `incomeB: 60000`); `k401PctA/B`, `catchupPctA/B`, `iraPctA/B` 0
      (`matchA/B` are 0 by default);
    - owners keep the default home and its default mortgage ($300k, 5.5%, 30 years); renters pay the default rent;
    - the base balances `s` scales: an invested total of s × $1,000,000 split 60% traditional (A's 401(k); for a couple half
      each), 10% Roth IRA, 30% taxable. Cash stays at $50,000.
    - `ssStartAgeA/B` 67 with the default basis (`'atClaim'`), so the couple's $2,500 and $1,500 are paid at 67.
  - Check each field name against `defaults.js` (for example the SS start-age and contribution field names) before writing.
    Use `legacyToAccounts` from `scan-grid.mjs` for the account split: traditional 60% of the invested total, Roth 10%,
    taxable 30%.
  - Then paste the calibrated balances from `--calibrate` as literals, one per household (48), and write the date and the
    command in the comment.
- [ ] **The suite** (`tests/unit/us/draw-households.test.js`):
  - One `it` per household type. Each runs **the same projection as the calibration**: the standard projection with no plan.
    Load `us/core/projection/run-projection.js`, `shared/core/projection/year-sources.js` and `us/core/projection/year-modes.js`,
    `w.setState(patch)`, then
    `runProjection(await w.ctx(), { mode: STANDARD_MODE, source: standardYearSource(inputs), retireAgeA, retireAgeB })` with
    `w.ctx()`'s default `planMode` (`'off'`; confirm it in `tests/unit/helpers/world.js`). Do **not** use `simulate()`: with
    `cliffGuardEnabled: true` it applies the automatic plan, which steers MAGI and so the couples' ACA premiums, and it plans
    48 times. Compute the rate as the script does.
  - Checks:
    - `c.expect(Math.abs(rate - g.rate) <= 0.0005, name).toBe(true)`;
    - a renter's row-0 `homeEquity` is 0 and an owner's is above 0 (`run-projection.js:3246`; confirm the field name on the
      row). This guards that the patch sets `tenure`;
    - `drawHouseholds().length === 48`, and the names are unique.
  - Count the checks with `makeCounter` (48 rate checks + 48 home-equity checks + 2).
  - Run it alone, shuffled, and on Node 22 if available (the rate check has a written-out tolerance, so last-bit drift cannot
    fail it).
  - Expected time is about 3-6 s (48 plain projections). If it is over 15 s, report.
- [ ] Commit: "Measuring households at 3.5-5% draws, renters and future retirees; the history draw scan".

### Task D.5: measure before and after, and record

- [ ] Run `node --conditions=us tests/history_draw_scan.mjs --jobs 4` on this branch's head (key on). With `bonds: true`, the
  default budget and the re-rank, a search can take up to a minute: expect 10-25 minutes for 96 searches over 4 jobs. Run it
  in the background.
- [ ] Run with `--json head.json` here, and with `--json base.json` on the base (below). Then on head run `--at base.json` and
  `--compare base.json head.json`.
- [ ] **Acceptance:** at least 24 of 48 households have a depleted history at some bond size. If not, stop and report to the
  owner (spec: couples without Social Security, or couples calibrated on `netRate`).
- [ ] Run the same script on the base (key off): check out the exact merge base of this branch (`git merge-base HEAD main`;
  name the commit in the notes, since `main` may by then include 0b) in a scratch worktree, copy the two new
  test files into it, and run. The base has no `failedYears`, so those columns print `-`.
- [ ] `docs/reference.md`: a section "Bond reserve Step 1 (PR D): failed years and the draw-rate households (date; V…)":
  - the household set and the calibration command, with each household's `rate` and `netRate`, and a note that a later
    retiree's label holds only on the standard projection;
  - a table, by draw rate, of winners' `bondYears` (0 / 2 / 3 / 5 / 7 / 8) for each ranking, before and after the key;
  - the households where the key changed the winner, and how;
  - the renters' plain historical figures at 0 / 2 / 5 years: `survived/n` and `failedYears`;
  - the search's wall time, median and max, and any budget hits.
  - The figures are the baseline Steps 2-6 report against. Name the commit they were measured on.
- [ ] Share the table with the owner before the PR: it is the first measurement of the reserve on the households the
  roadmap asked for.

### Task D.6: docs, badge, verification

- [ ] `cliff-plan.md`, "The history goals":
  - the key orders with `failedYears`, its definition, and the material and fine rules;
  - the new card row;
  - the measuring set and script.
- [ ] `test-inventory.md`: the new suite, the helper, the script (a bench, not in `npm test`), and the new counts of the two
  history suites.
- [ ] Badge: US next free number.
- [ ] D.1's notes in `cliff-plan.md` record O3's small-count behaviour: below 34 failed years the margin is 1, so one fewer
  failed year decides a settings change under `histSurvive`.
- [ ] `npm test` (all but the `ui_us.json` snapshot) and `npm run build` then `node tests/ui_scripts.js`: pass. Ask the owner
  for the snapshot OK; on OK `npm run snapshot:update` and commit with "owner OK".
- [ ] Opus final review of the branch. Report to the owner and wait for the push go.

---

## Self-review against the spec

- O1 (switch off): Task 0.1. O2 (own PR, US): PR 0b. O3 (material margin): Task D.1's `historyBetter`. O4 (card row): Task
  D.3.
- No projection figure moves in Step 0 or PR D: Task 0.3 and D.6 check `npm test` (golden) and the snapshots.
- The households' draw rate is the real figure (healthcare and housing included), with renters and retirements in 3 and 5
  years: Task D.4.
- Docs named in the task (reference, README, engine.md) and the badge rule: Tasks 0.2, b.3, D.3, D.6.
