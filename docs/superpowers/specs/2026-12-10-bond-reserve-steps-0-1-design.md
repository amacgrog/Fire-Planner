# Bond reserve, Steps 0 and 1: ship the history search without the bond settings, then measure the reserve properly

Status: design, 2026-12-10. Owner decisions taken 2026-12-10 (below). Plan:
`docs/superpowers/plans/2026-12-10-bond-reserve-steps-0-1.md`.

## Why

Part 3 of the history ranking (the plan optimizer card's "Survive the most market histories" and "Best worst case" goals;
spec `2026-12-08-history-ranking-design.md`, built on `claude/optimizer-history-ranking-fb8ce9` through `6fc01bd2`, US V235, not
pushed) also searches the bond settings. On 99 grid households it set `bondYears` to 0 in 93. An investigation (branch
`bond-model-check`, notes outside the repo) found three causes:

1. **The market.** The start years that fit a 29-43-year plan put their early years mostly in 1941-81. Over that stretch the
   10-year Treasury series lost about 2% a year after inflation, while stocks gained about 6%.
2. **The model.** The reserve is held for life and refilled in any flat or up year, so it is a permanent 15-20% bond holding,
   not a tent around retirement. A retire-now `'build'` household buys its reserve over its first retired years, whatever the
   market does (it buys after a crash). The target is sized on gross expenses, ignoring Social Security.
3. **The test design.** The 99 households draw either about 2.5% of the portfolio (every history lasts, so stocks always win on
   end wealth) or 6-7% (any bonds hurt). None draws 3.5-5%, where the reserve matters. Most own the default $450k home, which
   counts as a last resort, so a history can "last" on the house. And both rankings score a history that runs out at 91 the
   same as one that runs out at 89, so the reserve's main benefit, running out later, is invisible.

Shipping the bond settings now would tell most users to drop their reserve, mostly because of cause 2. The owner agreed a
six-step roadmap; this spec covers its first part.

## The roadmap (context; only Steps 0 and 1 and the default change are specified here)

| Step | What | Status |
|---|---|---|
| 0 | Ship Part 3 with the bond settings switched off in the search | **this spec** |
| 0b | Default `bondYears` 5 → 2 (US), its own PR | **this spec** |
| 1 | PR D: draw-rate households and a "failed years" ranking key | **this spec** |
| 2 | PR C: the reserve converts to stocks over N retired years (`bondGlideYears`), brokerage bonds first | later |
| 3 | PR N1: a drawdown trigger (spend when stocks are more than X% below their real peak) | later |
| 4 | PR A: a retire-now household holds its reserve from day one (in the engine, not by changing the setting) | later |
| 5 | PR B: size the reserve on the net draw, with a cap | later |
| 6 | Defaults again, the bond settings back in the search (`bondYears` values `[0, 1, 2, 3, 5]`), the Canada port | later |

Steps 2-6 each get their own spec and plan. Step 1's households and key are what Steps 2-6 measure against.

## Owner decisions (2026-12-10)

| # | Question | Decision |
|---|---|---|
| O1 | Step 0: remove the bond settings from the search, or keep them behind a switch that is off? | **A switch that is off.** |
| O2 | Lowering the default `bondYears` to 2: with Step 0, its own PR, or not yet? US, or Canada too? | **Its own PR, US only.** Canada keeps 5 until its port (Step 6). |
| O3 | When does a settings change win on failed years? | **By a material margin:** at least max(1 year, 3%) fewer. At the same settings, any reduction counts. |
| O4 | Does the card show failed years? | **Yes, as a row** under "Histories that last". |
| O5 | Below 34 failed years the margin is 1 year, so one fewer decides a settings change under `histSurvive`. Keep it? | **Keep it.** |
| O6 | If fewer than 24 of the 48 households have a depleted history: what replaces the couples? | **Decide then**, from the measured figures. |
| O7 | 0b: leave one US default scenario in `us.json` unpinned to show the new default? | **No: pin them all.** `us.json` does not move. |

Standing rules: reviews run on Opus; each PR's plan is written in full and reviewed before it is built; nothing is pushed and
no PR is opened without asking; a user-facing change bumps the badge; a bug found in `src/` while testing is reported, not
fixed in the same commit; synthetic households only (public repo).

## Goals, non-goals, anti-goals

Goals:
- Part 3 ships with the history goals searching conversions on or off and Optimize's trials only, and the card's copy says so.
- The search code for the bond settings stays, tested, so Step 6 turns it back on by changing one constant.
- A new US household gets 2 years of retirement bonds by default.
- A household set that draws 3.5-5% (on the real year-0 spending, healthcare and housing included), with renters and households
  that retire in 3-5 years, to measure every later step on.
- The rankings see when a history runs out: a "failed years" key, and a card row that shows it.

Non-goals:
- Any change to how the reserve is built, held, refilled, sized or spent (Steps 2-5).
- Treating a history that draws on the home as a softer failure. The renters measure without the home instead.
- Canada (no history search there; its default stays 5).
- A new `bondYears` search list (Step 6).

Anti-goals (a failure even if it works):
- Any projection figure moving in Step 0 or Step 1. Only the default PR (0b) moves figures, and only for households that do not
  set `bondYears`.
- A saved plan changing. `normalizeState` fills only missing fields, so a saved `bondYears` is kept. The one exception is a save
  or file with no `bondYears` at all (older than the field): it now reads 2, not 5. That is recorded in `docs/reference.md`.
- The new key letting a settings change win on noise. O3's margin (max(1 year, 3%)) needs a larger drop as the count grows: from
  34 failed years up, one fewer is not enough. Below 34 the margin is 1 year, so one fewer failed year does decide a settings
  change under `histSurvive`, even if the worst 10% falls. That is the owner's rule (O3): with few failed years, each one is a
  real year of running short. The PR D notes record it.

## Step 0: the bond settings switched off in the history search (in the Part 3 PR)

Part 3 is not pushed yet, so Step 0 is more commits on `claude/optimizer-history-ranking-fb8ce9`, in the same PR. The badge
stays V235: one bump per PR, and V235 has not shipped.

**Approaches considered:**
- **A switch that is off (chosen, O1).** It is one exported constant plus a tests-only option. The existing bond tests keep
  running with the option, and the card's bond wording stays.
- **Remove the bond fields.** Less code now, but Step 6 would have to rebuild and re-test the search values, the per-field
  conditions (D19, D22), the card's wording for each field and the re-rank cases.

**Engine (`src/us/core/optimizer/history-search.js`):**
- `export const HISTORY_BOND_SEARCH = false;` is a literal, so it needs no `engine-purity.json` entry. The plan confirms this
  with `tests/engine_purity.js`. A comment says why it is off, pointing to this spec.
- `searchedFields(inputs, bonds = HISTORY_BOND_SEARCH)`: the three bond fields are added only when `bonds` is true and
  `bondStart !== 'held'`. `rothConvEnabled` is unchanged.
- `historySearchSteps(ctx, { ..., bonds = HISTORY_BOND_SEARCH })` passes `bonds` to `searchedFields`. Like `fields`, it is
  documented as tests only. The `fields` option is still filtered to the fields that apply, so a test that wants a bond field
  passes `bonds: true`.
- Nothing else changes. `SETTINGS`, `SEARCH_VALUES`, `changed`, the budget, the floor and the re-rank stay as they are. With
  bonds off, a household with conversions off searches no setting, so its search is candidate 0 plus the re-rank of Optimize's
  trials, which is already a supported case (`searched: []`).

**The card:** the job spreads its options into `historySearchSteps` (`plan-optimizer.js:540`), so `__test_setHistorySearchOpts`
and the third argument of `__test_optimizePlan` pass `bonds` with no change. The intro paragraph (`src/us/index.html:312`)
changes from "They also try your retirement and bridge bond sizes, the bond split and conversions on or off, and Apply sets
those with the plan." to "They also try turning your conversions off, and Apply sets that with the plan." (The search tries conversions
only when they are on, and only turning them off: `history-search.js:49`.) The card's wording for
the bond fields (`plan-optimizer.js:231-233`) and the `from` record stay; they are unused while the switch is off.

**Docs:**
- README: the same sentence change at line 262.
- `cliff-plan.md`, "The history goals": a line saying the bond settings are behind `HISTORY_BOND_SEARCH`, off, and why.
- `docs/reference.md`, the Part 3 section: a bullet "Bond settings off (2026-12-10)". It keeps the 93-of-99 table as the record
  of why, names the three causes in one line each, and points to this spec.
- `engine.md`: a "Known limits" pointer in the reserve bullets (a lifelong reserve refilled in any up year; `'build'` at
  retirement buys after a crash; gross sizing), naming the roadmap steps that address each.
- `docs/roadmap.md`: one backlog line pointing to this spec for Steps 2-6.

**Tests that move:**
- `tests/unit/us/history-search.test.js`:
  - The `searchedFields` case passes `true` for its existing expectations, and adds the default's (bonds left out, `held` or
    not).
  - Every search case that reaches a bond value (memo, budget, determinism, re-rank dedupe, re-rank) passes `bonds: true`, so
    each still tests what it says.
  - A new case: a default search on MAT lists `searched: ['rothConvEnabled']`.
  - New check count.
- `test_plan_optimizer_history.js`: case 2 also checks `r.searched` is `['rothConvEnabled']` (the production default through
  the card). Cases 3, 4 and 4b (the click path, Stop, parking)
  need a job of several candidates; with bonds off the SINGLE household ranks about 2, which could make 4b flaky, so they pass
  `bonds: true` through `__test_setHistorySearchOpts`.
- `tests/snapshots/ui_us.json`: the intro text changes its `textHash`. Part 3 already awaits the owner's OK for this snapshot
  update, and one update covers both.
- Golden and every other suite: unchanged (no engine change).

## Step 0b: default `bondYears` 2 (US), its own PR

After the Part 3 PR merges. US badge: the next free number when it is built.

- `src/us/core/inputs/defaults.js:65`: `bondYears: 5` → `2`. Canada (`src/canada/core/inputs/defaults.js:31`) keeps 5 (O2).
- **What moves.** A trial run (2026-12-10, this branch) failed 59 US Vitest tests in 28 files, listed in the plan. Most of these
  households come from shared helpers (`scanHouseholds` and `GAP_CASES` in `tests/unit/helpers/scan-grid.mjs`) or are
  suite-local households that were picked for a property recorded at 5 years.
- **Rule: tests keep their meaning.** A household picked or recorded at 5 years gets `bondYears: 5` written in: in the
  helper's patch, or in the suite's own household. No expected value is re-recorded to fit the new default. A test that is
  about the default itself (if any) is updated to 2, with the reason in its comment.
- Golden (`tests/golden.js`) is exact to the cent. Its scenarios that rely on the default get `bondYears` 5 written in, so no
  golden figure moves. The plan checks each scenario.
- Three `npm test` baselines read the default (Fable review C1):
  - `tests/snapshots/us.json` (`tests/snapshot.js`): its scenarios patch the defaults (`tests/snapshot_scenarios.js`), and the
    US bases (`US_R`, the US default scenarios) do not set `bondYears`. They get `bondYears: 5` written in (they cover engine
    branches, not the default). One default scenario may move on purpose; the plan decides and names it.
  - `tests/snapshots/legacy_state.json` (`tests/legacy_state.js`): it hashes the normalized state of old saves, none of which
    has `bondYears`, so every US hash moves. This is the intended change (an old save now reads 2); updated with the owner's OK,
    Canada hashes unchanged.
  - `tests/snapshots/ui_us.json`: the default household's figures. Intended; owner's OK.
  - `npm run snapshot:update` also re-records `us.json`, so it runs only after the scenario pins, and its `us.json` diff must be
    empty apart from any default scenario named above.
- `getBondYears` (`src/shared/core/projection/year-factors.js:23`, shared with Canada) falls back to 5 when the value is not a
  number. `normalizeState` always supplies a number, so the fallback is reached only by hand-built inputs. It stays at 5 and is
  documented **(author's call)**; a country seam for it is not worth the code.
- Copy: the bond-years field's descriptor and info tip do not state a default (checked). The plan greps the README, the wizard
  and the MCP tool descriptions for a stated default.
- `docs/reference.md`: a short section with the reason (the findings' engine figures for a renter at a 3.5-3.9% draw: 2 years
  is the only size never below 0 years) and that saved plans keep their value.

## Step 1 (PR D): the measuring households and the failed-years key

After the Part 3 PR merges; independent of 0b. US badge: the next free number.

### The failed-years key

**Definition.** For one start year, the failed years are the years from the first year the plan ran short (`depletedAge`) to
the plan's last year, inclusive: `rows.length - rows.findIndex((r) => r.age === sim.depletedAge)`. It is 0 when the history
lasts. `row.age` is A's age column (`run-projection.js:403`; `depletedAge = age` at `:1831`), so the row lookup is right for a
couple and after a death. A plan's `failedYears` is the sum over its start years (lower is better).

This counts from the first shortfall to the end, even if later income (Social Security, for example) covers some later years.
It is the definition the review's toy model used, and it reads only `depletedAge`. Counting each short year instead (rows carry
`shortfall`, `run-projection.js:3310`) is possible, but it would count a
history that runs short, recovers on Social Security and runs short again as fewer failed years than one that stays short.
The chosen count is simpler and matches the measurement. **(Author's call)**

**Where it is computed:**
- `historyOutcomeSteps` (`history-rank.js`) also returns `failedYears`, the sum.
- `statsOf(outcomes, survived, failedYears = 0)` adds it to the stats. A stats object is
  `{ survived, n, failedYears, worst10, median }`. The empty case gives `failedYears: 0`.
- `history-search.js`'s `rankOf` passes it through.

**The rankings (O3):**
- `histSurvive`: `survived`, then `failedYears`, then `worst10`, then `median`.
- `histWorst`: `worst10`, then `survived`, then `failedYears`, then `median`.

Below 90% surviving, `worst10` is 0. At 90% or more it is always a surviving history: the 10% index is at least the depleted
count. So in `histWorst`, `failedYears` acts only as the tiebreak among depleted histories. In `histSurvive` it is a real key
ahead of `worst10`: with equal survivors, fewer failed years (by the margin) wins even if the worst 10% falls (the anti-goal
paragraph describes this).

**A winner can show more years short than Now (accepted).** A settings candidate within the margin on failed years (41 against
40) can still win on `worst10`, and the floor checks only the first key. The same already holds for `worst10` under
`histSurvive`. The new row makes it visible, so the summary adds a line when the winner's failed years exceed Now's: "This
plan falls short in a few more history-years than your plan now, within the margin the search allows; it wins on the worst
10%." **(Author's call; Fable review M1)**

**Comparing `failedYears` (lower is better):**
- **Material** (the settings differ): the candidate wins when `inc - c >= max(1, 0.03 × inc)` and loses when
  `c - inc >= max(1, 0.03 × inc)`. Otherwise the next key decides.
- **Fine** (same settings): the candidate wins when `c < inc` and loses when `c > inc`.
- Both histories lasting gives 0 = 0, so nothing changes for households where every history lasts.

The floor (`historyFloorOk`) is unchanged: it checks the first key only. **(Author's call)** A second floor on failed years
could stop a candidate that saves one history at the cost of many failed years elsewhere. That candidate is the right answer
under "survive the most", so no second floor.

**The card (O4):**
- A row "Years short, all histories" under "Histories that last". Each column shows the plan's `failedYears` as a whole number,
  with "0" when every history lasts.
- The `histWorst` note "Fewer than 9 in 10 market histories last; ranked by how many do." gains ", then by the years they fall
  short".
- The intro paragraph (`src/us/index.html:312`) describes `histSurvive`'s order ("first counts the start years that never run
  out, then the worst 10% of end values"), so it gains the new key: "...never run out, then the years the others fall short,
  then the worst 10% of end values". That moves `ui_us.json`'s `textHash`, which needs the owner's OK. The rows themselves are
  drawn only after a search.
- README: the history goals' sentence names the new tiebreak.

### The measuring households

A committed helper, `tests/unit/helpers/draw-households.mjs` (beside `scan-grid.mjs`), exports `drawHouseholds()`: 48 synthetic
US households, each `{ name, patch, g }`.

| Axis | Values |
|---|---|
| Draw rate | 3.5%, 4%, 4.5%, 5% |
| Housing | renter (`tenure: 'rent'`, the default rent), owner (the default $450k home) |
| Retirement | now; in 3 years; in 5 years (the 5-year case is the spec's upper bound; 3 is the lower) |
| Household | single, 65 at retirement, no Social Security; MFJ couple, both 62 at retirement, Social Security at 67 (A $2,500, B $1,500 a month), ACA on, conversions on |

**(Author's call)** for the second and fourth axes' details and the account mix: 60% traditional, 10% Roth, 30% taxable, $50k
cash, `cashReserve` 30k. Also pinned: `stateTax: 'tx'`, `withdrawalTiming: 'end'` (as the grid and the toy model, so the
down-year test reads no future return), `bondYears: 5`, `bondStart: 'build'` (today's defaults, written in so the set does not
move with 0b), `cliffGuardEnabled: true` (the search needs it), life to 95. A household that retires later has wages of $90k
(single) or $90k + $60k (couple), with 0% contributions, so the portfolio at retirement is its balance grown, plus any wages left after
spending and tax (they go to the brokerage account). Calibration absorbs this. Owners keep the default home **with** its
default mortgage ($300k, 5.5%, 30 years, `defaults.js:93-96`), so housing includes the mortgage payment. That is a typical
owner; renters pay the default rent. The scale `s` multiplies an invested total of s × $1M, split 60/10/30. Cash stays at
$50k. The contribution fields set to 0 are `k401PctA/B`, `catchupPctA/B` and `iraPctA/B`. **(Author's call)**

**The draw rate is the real figure:** the first retired year's `row.expenses` (`run-projection.js:1644`: base spending,
healthcare, LTC, housing, loans, extra and lump expenses) divided by the investable portfolio at the start of that year. For a
household that retires now, that is the inputs' `taxable + cash + every retirement account`. For a later retiree, it is the row
before retirement's `investable` (`:3243`). Both come from the standard projection **with no plan**
(`planMode: 'off'`). The calibration and the Vitest check run the same projection, so the cliff plan's steering of MAGI
(and so of ACA premiums) does not enter the rate. The rate is stored as a fraction (`g.rate` 0.035).

**Calibration:** spending is fixed per household type ($40k single, $70k couple). The account balances are scaled together to
hit the rate. Healthcare depends on income, so the scale is found by bisection, to within 0.01 percentage points, then rounded
to $1,000. The scaled balances are written into the helper as literals, so the set is fixed and the same in Node 22 and 24. A
calibration mode of the measuring script prints them.

**The rate is a year-0 label, not a lifelong draw (Fable review I1, M6).** For the couples, Social Security ($48k a year) starts
at 67 and Medicare replaces the ACA at 65, so their draw falls to about half the label within five years. For a later
retiree, the label holds only on the standard projection: in a history run the portfolio at retirement depends on the start
year. Each household's `g` therefore also carries `netRate`: the first year both partners collect Social Security (the single
person: the first retired year), `(expenses - ss) / investable at the start of that year`, from the same plan-off run. The
scan reports, per household, whether any history runs out at 0, 2 or 5 bond years. **Acceptance line:** at least half of the
48 households (24) must have a depleted history at some size before the set is called the baseline. If it falls short, the
owner chooses between couples without Social Security or couples calibrated on `netRate`; the plan stops there.

**A Vitest suite** (`tests/unit/us/draw-households.test.js`, about 3-6 s: 48 plain projections, no planning):
every household's realized rate is within 0.05
percentage points of its label, written as an explicit `Math.abs(...) <= 0.0005` check (not `toBeCloseTo`). It also checks a
renter's year-0 home equity is 0 and an owner's is above 0, and that the count is 48. A change to the expense model that moves a rate fails
here, which is the point: the set must keep meaning "draws 4%".

**The measuring script** (`tests/history_draw_scan.mjs`, committed, not in `npm test`; listed in `test-inventory.md` as a bench):
- It runs `historySearchSteps` on every household, both rankings, with `bonds: true` (what Step 6 would advise). It prints,
  per household: the winner's settings, the now and winner stats (`survived`, `failedYears`, `worst10`, `median`), the history
  runs ranked, and the wall time.
- `--jobs N` runs it in parallel (default 4). `--calibrate` prints the balances.
- PR D runs it twice: on its base (without the key; the script reads a missing `failedYears` as "-") and on its head. The
  before and after table goes into `docs/reference.md`: the winners' `bondYears` counts, the households where the key changed the
  winner, and the failed-years figures at 0, 2 and 5 bond years on the renters.
- These figures are the baseline Steps 2-6 report against.

**Tests that move:** `history-rank.test.js` (the stats shape, `historyBetter` cases for the new key at both tolerances and both
rankings, a hand-built `failedYears` check on one depleted start year, new count), `history-search.test.js` (the stats shape in
`toStrictEqual` checks, new count), `test_plan_optimizer_history.js` (6 rows; the new label; the row equals the result's stats).
No engine change, so golden and the other suites do not move.

## What's left to the builder

- The exact wording of the comments and docs lines.
- Which households in the 0b failures need a pin and which assert the default itself. The rule above decides each one.
- The measuring script's output format.
