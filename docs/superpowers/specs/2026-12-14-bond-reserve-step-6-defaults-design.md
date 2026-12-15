# Bond reserve Step 6: the US defaults and the bond search back on (design)

Status: draft, 2026-12-14. Owner decisions so far: D1-D5 (below). Opus spec review and Fable review (2026-12-14) folded in. Earlier steps: Steps 0-1
(`2026-12-10-bond-reserve-steps-0-1-design.md`), Step 2 (`2026-12-12-bond-reserve-step-2-glide-design.md`), Step 4
(`2026-12-12-bond-reserve-step-4-held-now-design.md`), Step 3 (`2026-12-13-bond-reserve-step-3-trigger-design.md`), Step 5
(`2026-12-13-bond-reserve-step-5-net-sizing-design.md`). Measurements: `docs/reference.md`, "Bond reserve Step 1" to "Step 5".
The owner's inputs: `docs/roadmap.md`, "Inputs for Step 6 (owner, 2026-12-13)".

## Why

Steps 2-5 built four reserve settings: the glide to stocks (`bondGlideYears`), the drawdown trigger (`bondDrawdownPct`), net sizing
(`bondSizing`) and the cap (`bondCapPct`). Each ships off and unsearched, so a user who never opens them still gets the reserve that
Step 1 measured as worse than no reserve in most households: 2 years held for life. The
measurements say the settings together turn the reserve from a cost into a gain (Step 3: with the trigger and a glide, every reserve
setting beats no reserve in US history and in most other countries' stretches). Step 6 gives every new plan those settings and lets
the history search find a reserve again. Canada is not in Step 6 (D4): it lacks Steps 2-5, so it is a later series of its own.

The owner's rules (2026-12-13) shape both parts: the optimum is flat, so the planner names a range that held up, never one
"optimal" figure; it says which goal a recommendation serves; the copy says "these reserve shapes held up in history and
simulation", never "your optimal reserve". (The defaults were measured in history and simulation; the card's search is in market history
only, so its copy says that, C6.)

## Owner decisions (2026-12-14)

| # | Question | Decision |
|---|---|---|
| D1 | Which measure picks the defaults, `histSurvive` or `histWorst`? | **Both: the default comes from the overlap.** For each measure, the settings within the margin of that measure's best on US history form its range; the default is chosen inside the overlap of the two ranges (D5 says which sources set the range and which only guard it). If they do not overlap, the figures go to the owner, who chooses. A user who wants one goal runs the history search on it (the card already offers both). |
| D2 | Do saved plans move to the new defaults? | **No.** A save with no key for a new-default setting reads it as off (its value before Step 6); only a new plan and Reset get the new defaults. Matches Step 0's anti-goal "a saved plan changing". |
| D3 | How is the work split? | **Measure first, then two PRs:** PR 1 the US defaults (measurement, defaults, save migration, snapshots); PR 2 the US search and card. |
| D4 | Does Step 6 port the reserve to Canada? | **No, later.** Canada has none of Steps 2-5 (no glide, trigger, net sizing, cap or day-one placement) and no history search, so a port is a series of its own, not a defaults PR. Noted below ("Later: the Canada reserve series") and in `docs/roadmap.md`. No Canada file changes in Step 6; Canada's badge stays V111. |
| D5 | What is a default? (Fable review) | **A reserve that is near the best in US history and never clearly loses to no reserve anywhere else.** The sources pull the size opposite ways by far more than any margin (US history `'mid'`, draw set, trigger 10, cap 25: `5g5` 532 failed years against `2g5` 719; the early set with a 5-year bridge: `2g5` 2,345 against `5g5` 3,095; the countries: `5g5` behind no reserve in 6 of 18 stretches, `2g5` in 2), so "near the best on every source" has no answer. US history sets the range; Monte Carlo, the early set and the countries are guards against no reserve. A user who wants the US-history best runs the history search (PR 2). |
| D6 | The rule picked nothing: which default? (2026-12-14, after the full run and the checks) | **`4g5t10-c20`: 4 years, a 5-year glide, trigger 10, cap 20, gross.** The size and glide: the largest reserve that never clearly loses to no reserve on survival (`4g5`: 2 of 18 stretches behind, the limit), second to `5g5` on US history and within the margin on three of the four US sources. The countries' worst-10% share is reported, not a guard: it is thin there (in half the stretches most households are left out) and it blocks every reserve of 2 years or more. The alternatives offered were `3g5` (no stretch behind, 80 failed draw histories against 76) and keeping that guard (only a 1-year reserve passes, 94 against no reserve's 102). The cap: the checks at the pick found cap 20 within the margin of cap 25 on every US source and slightly better on almost every source ("### The checks at the pick"); the owner chose 20. |

## Scope

- **PR 1 (US defaults).** The scan's new options (sizes, Monte Carlo chunk lengths, other countries' history from an outside data
  file, all five settings pinned per key); the countries' build script; the measurement; new US defaults for `bondYears`,
  `bondGlideYears`, `bondDrawdownPct`, `bondSizing`, `bondCapPct`; the save migration (D2) and its guard test; the note offering an
  old save the new defaults; one sentence of copy; the baselines and snapshots (owner's OK before `npm run snapshot:update`); US
  badge V242. No search change, no card change.
- **PR 2 (US search and card).** `HISTORY_BOND_SEARCH` on; the search keeps the shapes close to its winner; the card names them, the
  goal they served and how close the next shape came; the owned-bonds floor (Step 4, N6); US badge V243.
- **Not in Step 6:** the Canada reserve (D4, below); a real-yield (TIPS) ladder; a valuation (CAPE) signal; moving held brokerage
  bonds into the retirement accounts and the brokerage rule after AC6 (roadmap loose ends); switching the product's Monte Carlo to
  other chunk lengths (Step 3's separate proposal); the Step 5 minors M3-M8 except where a default makes one user-visible.

## Goals, non-goals, anti-goals

Goals:
- A new US plan gets a reserve that is near the best in US history under both history goals and never clearly loses to no reserve
  in Monte Carlo at several chunk lengths, on the early-retiree set or in other countries' history (D5).
- The history search can recommend a reserve again, and the card names the shapes that held up and the goal they served.

Non-goals:
- A per-household default (the search is that).
- Searching the trigger, the sizing or the cap (S1 below: they are defaults, not search axes).
- Re-calibrating the measuring households.

Anti-goals (a failure even if it works):
- A saved plan's figures changing by itself (D2).
- Any copy that calls a setting optimal, best for you, or recommended for you; any figure shown with precision the evidence lacks.
- A default that loses clearly to no reserve on any source (the point of "held up").
- PR 1 changing anything but the defaults' figures: with the old values set explicitly, every figure equals main's to the bit.

## PR 1: the US defaults

### The measuring tools

`tests/history_draw_scan.mjs` already has the glide, trigger, sizing, cap and timing axes (`--glide`, `--trigger`, `--sizing`,
`--cap`, `--timing`, `--std-mc`, the draw, income and early sets), but its plain sizes are fixed (`PLAIN_BY = [0, 2, 5]`; the early
set builds its keys in `earlyKeys` with `[2, 5]` hard-coded). PR 1 adds, as committed scan options (measurement only, not in
`npm test`):

- `--sizes 1,2,3,4,5`: the plain view's reserve sizes (default `0,2,5`, so old runs keep their keys; `0` adds `0g0`), on every
  set: it replaces both `PLAIN_BY` and the early set's sizes in `earlyKeys`.
- **Every key pins all five settings.** Today the scan sets the trigger, net sizing and cap only when a key asks for them, and
  otherwise inherits the household's value, which is the default. Once PR 1 changes the defaults, every "trigger 0 / gross / cap 0"
  key (the `2g0` control included) would silently run at the new defaults. The scan writes all five fields on every key, so a key
  means the same before and after the defaults change.
- `--mc-block N` and `--mc-block random`: the Monte Carlo chunk length for `--std-mc` (5, the product's, is the default; `random` is
  Step 3's stationary bootstrap, mean 10, wrapping 2025 to 1928). Done as Step 3's scratch did: a load-time patch of a temporary
  copy of `src/` through `tests/helpers/engine-node.mjs`'s `patches` (Step 3's `SIM` patch lines), so `src/` keeps its fixed 5-year
  chunks. The scan records per key the Monte Carlo failure rate (1 - success) and the 10th-percentile real end value (summed).
- `--hist FILE`: run the plain view on another return series (a JSON array in `HIST`'s row shape) instead of `HIST`, through the
  same patch mechanism (Step 3's `HD` patch).
- **The countries' data, reproducible.** The 18 stretches come from the Jordà-Schularick-Taylor Macrohistory Database R6 (CC
  BY-NC-SA 4.0), which stays outside the repository. PR 1 commits the script that builds the stretch files from the public JST file
  (as Step 3's spec, "Other countries' history", describes), with a checksum of the source file and of each stretch file, so a later
  session can rebuild and verify them. The scan only reads a path.
- `--summary-defaults`: the population figures per key that the selection rule reads (below), as one JSON block per source.

### The keys

One small grid, every key run on every source (about 85 minutes for the countries at about 5 minutes a key):
- **The grid:** gross sizing, trigger 10, cap 25 (Steps 3 and 5 found both no-regret: X 10 robust, cap 25 the clear gain), sizes 1,
  2, 3, 4, 5 years by glides 0, 3, 5: 15 keys, `<size>g<glide>t10-c25`.
- **The controls:** no reserve (`0g0`) and today's default (`2g0`, trigger 0, gross, cap 0).
- **Checks at the pick** (run once the pick is known, on every source, reported, not ranked): trigger 0 and 20, cap 0, 20 and 30,
  net sizing at the pick's size and at the next listed size up. If a check is within the margin of the pick on US history and
  materially better on some source, or materially better on US history while passing the guards, the figures go to the owner.

Gross is fixed because a net default depends on Social Security and pension figures a new user has not entered yet, and Step 5
found net's gain to be mostly a smaller reserve.

**The early set** (`--set early-brokerage`, 24 households) runs variant `V1` (the engine as built) at bridge 0 on the same 17 keys:
that is the guard (a new plan's bridge is 0). Bridge 3 and 5 are run and reported, not ranked.

### The two measures at the population level

A default is one setting for every household, so each measure becomes a population score per source:
- **Survive (`histSurvive`):** two components, in order: failed histories summed over the set's households (fewer is better: the
  number of (household, history) pairs that ran out), then failed years summed (fewer is better). Monte Carlo: one component, the
  mean failure rate of the set's households (fewer is better; 48 households, 24 on the early set). Countries: per stretch, failed
  histories then failed years summed over the 48.
- **Worst (`histWorst`):** one component. Per household, the key's worst 10% as a share of the best worst 10% over the 17 keys;
  averaged over the households, so a rich household does not dominate. A household where that best is 0 (every key fails in more
  than 10% of its histories, so `statsOf` reports worst 10% as 0) is left out, and the count left out is reported. Monte Carlo the
  same with the 10th percentile; countries the same per stretch.
- **The margin, per component, fixed before any run** (my call; it departs from `historyBetter`, which compares one household's
  histories, on purpose): 10% of the reference's value, at least 1, on every count and failure rate; 3 points on the worst share (a
  share near 100%, where 10% would admit everything). A key is **within the margin** of a reference when the reference beats it by
  at least the margin on **no** component, and **clearly behind** it when the reference does.
- **If the range comes out at one key,** the measurement section also reports what 5% and 15% admit, and the owner chooses; the
  rule does not loosen itself.

### The selection rule (D1, D5)

1. **The range (US history).** For each measure, the keys within the margin of that measure's best key on all four US-history
   sources: `'mid'` and `'end'`, the draw set and the income set. The range is the keys in both measures' sets (D1).
2. **The guards (against no reserve).** A key in the range is dropped if it is clearly behind `0g0`:
   - on Monte Carlo at 5, 10, 15, 20 years or random lengths (`'mid'`, the draw set and the income set separately), either measure;
   - on the early set at bridge 0 (`'mid'`), either measure;
   - in more than 2 of the 18 countries' stretches, either measure (one odd stretch, postwar Japan or Portugal, does not decide
     alone; the stretches it is behind in are listed, and France and Portugal are reported with and without).
   And it is dropped if, on the draw or the income set at `'mid'`, the sum of the history medians or the summed standard real end
   value is more than 3% below `2g0`'s (the reserve's cost where history is kind).
3. **The pick.** For each glide, the sizes left after step 2. The glide is the one with the most sizes left (tie: the shorter
   glide). The size is the middle of that glide's sizes left (two middles: the smaller, less bond drag where history is kind).
   Explained as "the middle of the sizes that held up everywhere".
4. **Nothing left:** stop and bring the figures to the owner.

Before the scan runs, the rule is dry-run on the tables Steps 3 and 5 already measured (`docs/reference.md`; sizes 2 and 5, glides
0 and 5), to show it gives an answer on real figures; the dry run is written into the measurement section.

The measurement section of this spec (filled in before PR 1 is built) records every source's figures for the 17 keys, both
measures' sets, the guards each key failed, the pick and the checks. The owner approves the pick before the build sets it.

### What the build changes

PR 1 is built in two commits, so AC1 is proven before anything moves: first every test that should not move pins the old bond
settings, with the defaults unchanged (all green); then the defaults change and the baselines that should move are updated.

- `src/us/core/inputs/defaults.js`: the five defaults (D6: `bondYears` 4, `bondGlideYears` 5, `bondDrawdownPct` 10, `bondSizing` `'gross'`, `bondCapPct` 20).
- **The save migration (D2):** each of the five reads its pre-Step-6 value (`bondYears` 2, glide 0, trigger 0, `'gross'`, cap 0)
  when a loaded save has no key for it, so only an absent key changes reading. A save from V238-V241 has explicit values and keeps
  them; an older save without the keys reads them off. `bondYears` is migrated only if its default changes (a save older than the
  field already reads 2, Step 0). The migration is a separate function (`migrateSaveBondDefaults(raw)`, my call on the name) run
  **only on the load paths**, through an option on the existing seam: `normalizeState(raw, { save: true })` runs it first (US).
  Canada's `normalizeState(raw)` takes one argument and ignores the second, so the shared sites pass it with no Canada file change
  and no new seam (D4 holds). The load sites, all in `src/shared/ui/plans/`: the autosave, which is also the start-up load
  (`saved-plan.js:51`, `loadSavedState`), a saved scenario and a file import (`scenarios.js:43`, `:71`), and the scenario
  comparison's stored states (`scenario-comparison.js:14`, `:36`). Not `main.js:68`'s `normalizeState(null)`, which is a new plan.
  Not the bare partial objects that are not saves: Vitest's `w.setState(patch)` and the test hooks' `swapState(normalizeState(raw))`
  (both `install-test-hooks.js`), the previews (`move-preview.js`, `market-scenario-mode.js`, which normalize the current state).
  The MCP tool writes fields inside `applyEdit` and never reaches either.
- **The migration's guard test** (plain Node, in `npm test`): every `normalizeState(` call under `src/` either passes
  `{ save: true }` or is on a listed set of exceptions (the ones above), so a future load site cannot silently move a save.
- **The note for old saves.** When a loaded save was migrated (it lacked a key whose default changed), the reserve section shows a
  short note: "New plans now start with a different bond reserve: [the new shape]. Your plan keeps its own." with **Use the new
  defaults** (one `applyEdit` with `toast: true`, so it is undoable) and **Keep mine**, which writes the old values explicitly
  (`applyEdit` with `record: false`; no figure changes) so the note does not return. Nothing changes unless the user chooses.
- **The wizard** edits the current state and never resets it or touches a bond field, so it takes whatever the plan has. No change.
- **Copy:** one sentence at the top of the reserve section's tip, not one per field: "New plans start with this reserve because it
  held up across market history, other countries' markets and simulations. It is a general starting point, not fitted to your
  plan." `README.md`'s feature list names the defaults. (Owner, 2026-12-14, at the plan review: the sentence names the shape instead, "New plans start with 4 years of expenses in bonds, moved to stocks over 5 years after retirement, spent first when stocks are 10% below their peak and capped at 20% of savings: it held up across market history, other countries' markets and simulations. It is a general starting point, not fitted to your plan."; "Use the new defaults" sets each of the four still at its pre-Step-6 value, so a real old save, which holds `bondYears` 2 explicitly, gets the whole new shape while a value the user changed is kept; the shared method notes and scenario card get US-only clauses.)
- **Docs:** `engine.md` ("The bond reserve") lists the defaults; `inputs-and-ui.md` records the migration, its guard and the note;
  `test-inventory.md` the new guard and script; `docs/reference.md` gains "Bond reserve Step 6 (PR 1)" with the measurement;
  `docs/roadmap.md` updated.
- **Snapshots and baselines.** The new defaults move every US figure that does not pin the bond settings: `golden.js`'s US cases,
  `tests/snapshots/us.json`, `ui_us.json`, Vitest suites that assert default-household figures. Rule (as 0b, O7): a test that
  exists to check something other than the reserve pins the old bond settings and does not move; a test about the default
  household's figures takes the new ones. `us.json`: pin every scenario (it does not move) except one new scenario at the new
  defaults. `legacy_state.json` must **not** move: every case in it loads as an autosave, so the migration pins the old values.
  The owner's OK is asked with the go, before `npm run snapshot:update`.
- **A bench at the new defaults** (`tests/bench_runs_interleaved.js` or the gate bench): the trigger, glide and cap now run on every
  default plan, so the run time against main is reported.

### PR 1 acceptance criteria

- **AC1, nothing moves but the defaults.** After the first commit, with the defaults unchanged and the five settings pinned to
  their old values where tests pin them, every figure equals main's: golden, `us.json`, every engine suite, the scan's figures at
  `2g0`. After the second, only the tests about the default household move.
- **AC2, the migration.** Vitest: a save without the keys reads the old values; a save with explicit values keeps them; Reset and a
  new plan read the new defaults; a partial patch (`w.setState`) is not migrated. `legacy_state.json` does not move. The guard test
  passes and fails on an unlisted call. A root UI script: an old-format autosave loads with the old values and shows the note, and an
  imported old file loads with the old values and no note (owner, 2026-12-14: an import adds a scenario, not the plan); **Use the new defaults** sets them and Undo restores; **Keep mine** hides the note for good; Reset brings the new
  defaults.
- **AC3, the measurement reproduced.** The build's scan at the chosen default equals the spec's measurement row on every source.
- **AC4.** The bench reported; `npm test` and `npm run test:ui` pass; mobile width unchanged.

## PR 2: the US search and card

### The search

- `HISTORY_BOND_SEARCH = true`. The searched fields stay as built: the (size, glide) pair, `bondTradPct`, `bridgeBondYears`, and for
  a held plan the glide alone (Step 4, H7).
- **S1, not searched:** the trigger, the sizing and the cap. The search runs every candidate with the user's values, as Steps 3 and
  5 decided (decisions I, 9). Each extra axis costs the budget, and the evidence for their levels is flat.
- **The size list:** `SEARCH_VALUES.bondYears` stays `[0, 2, 3, 5, 7, 8]` (the default is gross). The glide list adds the new
  default glide if it is not 0 or 5 (`SEARCH_VALUES` already appends the user's own value, so this matters only for a user who has
  moved off the default).
- **N6, the owned-bonds floor** (Step 4): a Build plan with `bondNow*Pct` set never searches a size below what it owns now, in
  reserve years at today's prices, rounded up to a listed size, so the search cannot drop owned bonds tax-free.
- **The near shapes.** The search keeps every (size, glide) pair it ranked at the winner's other settings that the winner does not
  beat under the material rule (`historyBetter(ranking, x, winner, true)` false): the result gains `near: [{ bondYears,
  bondGlideYears, stats }]` and `next`, the best-ranked pair outside that set with its stats (null if none). A coordinate search
  does not rank every pair at the winner's other settings; PR 2 re-ranks the listed pairs it has not ranked at those settings (at
  most the pair list, 8-13 plans) so the list is complete, inside the budget. No Monte Carlo check: the card speaks of market
  history only.

### The card

The history result's summary gains, when the bond settings were searched:
- **The shapes, as pairs** (never a range sentence, which would imply combinations that were never ranked): "These reserve shapes
  held up about as well in market history on the goal 'survive the most market histories': 2 years moved to stocks over 5; 3 years
  over 5." A single shape: "This reserve shape held up best in market history on the goal ...".
- **Yours:** "Your current reserve is one of them." when it is.
- **How close the next shape came,** in plain counts: "The next shape, 7 years over 5, ran out in 2 more of the 64 histories"
  (survive; failed years when the histories tie: "fell short in 12 more years across the histories"), or "had a worst 10% about 6%
  lower" (worst), from `next`'s stats against the winner's.
- **No reserve wins:** "The starting reserve is a general shape; on this goal your plan did as well without one."
- **Apply** sets the winner's shape, as today; the copy says the other listed shapes are as good on this goal, so a user may set
  one by hand.
- Never "optimal", "best for you" or "recommended". The tips and the README use the same framing.

### PR 2 acceptance criteria

- The 48-household search (both sets, both rankings) at the new defaults: every status `ok`, no budget hit, median and maximum time
  per search reported; the median search time is at most 1.5 s above today's (Step 4: 3.2 s), or the owner is told before the PR;
  the winners and the shape lists tabulated (as Step 3's search table) in `docs/reference.md`.
- Vitest: the near set and `next` (a hand-built household where two pairs tie within the margin); N6's floor; the switched-on
  `searchedFields`.
- A root UI script (`test_history_bond_range.js` or an extension of the card's script): the shape list, the goal, "yours", the next
  shape, the no-reserve line, Apply.
- `npm test`, `npm run test:ui`.

## The measurement

### Dry run of the rule on figures already measured (2026-12-14)

From `docs/reference.md` ("Bond reserve Step 3 (PR N1)", "Step 5 (PR B)") and the Step 3 spec's countries table; only sizes 2 and 5,
glides 0 and 5, trigger 10, and only the survive measure (the tables carry no worst-10% shares). Failed histories / failed years,
`'mid'`, of 3,064 histories:

| Key (trigger 10) | Draw, cap 0 | Draw, cap 25 | Income, cap 25 | Draw `'end'`, cap 0 |
|---|---|---|---|---|
| `0g0` | 100 / 903 | 100 / 903 | n/a | 76 / 678 |
| `2g0` | 97 / 788 | 94 / 752 | 33 / 1,164 | 66 / 592 |
| `2g5` | 86 / 719 | 86 / 719 | 32 / 1,119 | 62 / 530 |
| `5g0` | 108 / 826 | 90 / 747 | 67 / 1,480 | 84 / 638 |
| `5g5` | 76 / 589 | 69 / 532 | 8 / 884 | 52 / 426 |

- **The range (step 1) is one key: `5g5`.** It is best on every US-history table, and every other key is behind it by more than 10%
  on failed histories (draw `'mid'` cap 25: `2g5` 86 against 69, 17 more, the margin 6.9). Sizes 3 and 4 and glide 3 are not in
  these tables; Step 3 found `5g3` close to `5g5` (failed years 445 against 426 `'end'`, 631 against 589 `'mid'`), so the real range
  is likely the 4-5-year glides, not `5g5` alone.
- **The guards (step 2) on what is known.** The medians: `5g5` passes (draw `'mid'` $477.9M against `2g0` X 0's $470.2M; income
  $304.2M against $308.8M, -1.5%). The countries: `5g5` is behind no reserve in 6 of 18 stretches, but Step 3 counted any amount
  behind, not 10%; with a typical gain of 7.7% the losses may be mostly inside the margin, so this guard is the one that decides.
  Monte Carlo and the early set at bridge 0 have no `0g0` figure in the tables.
- **Reading.** The rule gives an answer, and it leans to the larger reserve: on US history a 5-year glide is clearly ahead, and only
  the countries' guard can pull the pick down. The range will likely be narrow, so the 5% and 15% widths will be reported as the
  rule says. What decides the pick is how far behind no reserve the 4-5-year glides are in their losing stretches; the scan measures
  that directly.

### The full run (2026-12-14, commit 48040f74's scan, 31 sources, 53.5 min)

`tests/step6_defaults_rule.mjs` on the run's summaries: **the rule picks nothing** at 10% (and at 5% and 15%). The range on US history
is `5g5t10-c25` alone (survive also admits `5g3`), and every key fails a guard. Every guard failure of a glided key is in the
countries; Monte Carlo (every chunk length, both sets) never fails a key, and the cost guards (medians, standard end value against
`2g0`) fail only the lifelong 3-5-year keys. The lifelong keys (glide 0) also fail the early set.

Survive figures (failed histories / failed years, of 3,064 US histories per set; early set of 1,264); "countries" counts the
stretches where the key is behind no reserve by 10% on failed histories or failed years:

| Key (t10, c25, gross) | Countries behind (survive) | Draw `'mid'` | Income `'mid'` | Draw `'end'` | Income `'end'` | Early, bridge 0 |
|---|---|---|---|---|---|---|
| `0g0` (no reserve) | | 102 / 925 | 181 / 1,530 | 79 / 699 | 141 / 1,179 | 127 / 2,538 |
| `2g0` today (t0, c0) | | 141 / 1,282 | 283 / 2,326 | 104 / 880 | 203 / 1,595 | 207 / 4,412 |
| `1g3` | 0 | 95 / 806 | 162 / 1,276 | 68 / 595 | 123 / 945 | 124 / 2,313 |
| `2g3` | 0 | 90 / 748 | 159 / 1,180 | 66 / 553 | 113 / 846 | 116 / 2,197 |
| `3g3` | 0 | 82 / 687 | 151 / 1,056 | 61 / 516 | 100 / 746 | 119 / 2,099 |
| `4g3` | 2 (Netherlands 1947, UK) | 81 / 639 | 144 / 1,005 | 54 / 456 | 94 / 691 | 113 / 2,059 |
| `5g3` | 3 (+ Japan 1948) | 72 / 578 | 139 / 947 | 49 / 412 | 89 / 648 | 119 / 2,155 |
| `1g5` | 0 | 94 / 796 | 162 / 1,253 | 65 / 579 | 117 / 904 | 123 / 2,342 |
| `2g5` | 0 | 86 / 719 | 152 / 1,119 | 62 / 530 | 106 / 797 | 120 / 2,243 |
| `3g5` | 0 | 80 / 652 | 142 / 977 | 59 / 478 | 95 / 693 | 119 / 2,168 |
| `4g5` | 2 (Netherlands 1947, UK) | 76 / 591 | 133 / 910 | 51 / 429 | 86 / 644 | 115 / 2,098 |
| `5g5` | 3 (Japan 1948, Netherlands 1947, UK) | 69 / 532 | 128 / 884 | 47 / 380 | 88 / 606 | 126 / 2,209 |

(Lifelong `1g0`-`5g0`: 0, 0, 3, 3, 3 countries behind; all behind no reserve on the early set.)

**What fails the glided keys is the worst-case share in the countries.** Every reserve of 2 years or more trails no reserve by more
than 3 points on the worst 10% in 4-9 stretches (`2g5` 4, `3g5` 7, `4g5` 7, `5g5` 8; `1g3` and `1g5` 1, Norway). The share is
thin there: it leaves out every household whose best key fails in more than 10% of its histories (25-48 of 48 in Belgium, France,
both Italys, Norway, Portugal, Spain and Sweden), so in half the stretches it averages a handful of households. On survival alone,
`4g5` passes every guard (2 stretches behind, the limit) and is within the margin of the US best on three of the four US sources
(draw `'mid'` 76 against 69 failed histories, a margin of 6.9: out by 0.1).

The owner chose the size and glide of `4g5t10-c25` (D6, above): the countries' worst-10% share is reported, not a guard.

### The checks at the pick (2026-12-14)

The seven checks around `4g5t10-c25` on all 32 sources (9 keys with `0g0`, 31 minutes; the pick reproduced the full run's figures
exactly). Failed histories / failed years; "worst" is the worst-10% share against the pick, in points, averaged over the households
where either is above 0.

| Check | US draw `'mid'` | US draw `'end'` | US income `'mid'` | US income `'end'` | Early, bridge 0 | Reading |
|---|---|---|---|---|---|---|
| the pick `4g5t10-c25` | 76 / 591 | 51 / 429 | 133 / 910 | 86 / 644 | 115 / 2,098 | |
| trigger 0 (`4g5-c25`) | 96 / 808 | 63 / 503 | 177 / 1,363 | 107 / 846 | 130 / 2,432 | clearly worse everywhere; behind no reserve in 5 stretches |
| trigger 20 | 74 / 586 | 51 / 428 | 133 / 932 | 85 / 643 | 112 / 2,045 | even on US history; early bridge 5 200 against 180, income worst -6 points |
| cap 0 (`4g5t10`) | 81 / 619 | 53 / 452 | 145 / 1,042 | 100 / 750 | 122 / 2,220 | worse on the income set |
| **cap 20** | **73 / 580** | **49 / 416** | **132 / 918** | **85 / 656** | **114 / 2,059** | within the margin on every US source, slightly better almost everywhere |
| cap 30 | 78 / 607 | 53 / 443 | 135 / 929 | 89 / 659 | 119 / 2,153 | a little worse than 25 |
| net at 4 | 76 / 591 | 51 / 429 | 142 / 968 | 92 / 670 | 115 / 2,098 | as gross on the draw set, worse on the income set |
| net at 5 | 69 / 532 | 47 / 380 | 132 / 865 | 81 / 581 | 126 / 2,209 | better on US draw history; early bridge 5 198 against 180, behind no reserve in 3 stretches, standard end value -1.4% |

Cap 20 against cap 25 elsewhere: Monte Carlo a little lower failure at every chunk length (draw `'mid'` 5-year chunks 7.21% against
7.22%), income-set worst share +4.1 points, early bridge 0 worst share +7.7; the countries: Finland 7 against 8 failed histories,
Switzerland worst share +3.5, Norway -3.1, the same 2 stretches behind no reserve (Netherlands 1947, UK); medians equal or up to 1%
higher. Every gap is inside the margin on US history, but in one direction: a slightly lower ceiling on the reserve helps a little nearly
everywhere. Per the spec's rule the figures went to the owner, who chose cap 20 (D6). The full table: the scratch `compare-checks.mjs`
output, summarized here.

## Later: the Canada reserve series (not in Step 6, D4)

Recorded so the later series starts from what was found here. It gets its own spec, plan and reviews; nothing below is built
in Step 6. Its open questions: port the retire-now day-one placement (recommended yes); count OAS gross of the recovery tax
in net sizing; Canada takes the US default when it is in Canada's overlap.

### What Canada has

Canada's engine (`src/canada/core/projection/run-projection.js`, 589 lines) has the shared ladder (`planBondLadder`,
`rotateIntoBondLadder`, `refillBondReserve`, `trimBondReserve`), `bondYears` (default 5, held for life), `bondStart` (`'build'`,
`'held'`) and the bucket mode; no glide, no trigger, no net sizing, no cap, no retire-now day-one placement, no bonds-owned-now
sliders, no bridge, no traditional / Roth split, no history search. It reads the shared US-based `HIST`.

### What is ported

Read both planners side by side first (CLAUDE.md, "US vs. Canada"). Each rule is ported from the US engine's write-up
(`engine.md`: the glide, "The down-market trigger", "Net sizing and the cap"), not copied line by line:
- **The glide** (`bondGlideYears`, `glideF` on `bondTarget` and `stdBondTarget`, the gliding year trims every year).
- **The trigger** (`bondDrawdownPct`, `bucketDown`, `mktLevel` / `mktPeak`; the bucket mode only; the three bucket sites).
- **Net sizing** (`bondSizing`): Canada's guaranteed income is CPP, OAS and defined-benefit pensions (`cppAndOasIncome`,
  `pensionIncome`). OAS is shown gross of the recovery tax in the window (my call: the recovery tax is income tax, and the gross
  spending figure is before tax too); the survivor rules follow Canada's survivor remap.
- **The cap** (`bondCapPct`, a share of the investable portfolio: Canada's accounts include the FHSA).
- **The retire-now day-one placement** (Step 4's core): a retire-now Build plan buys its reserve on day one inside the RRSP / RRIF
  and TFSA (a swap, no tax), never selling taxable stock. Step 4 measured this as the largest single gain for retire-now
  households, and without it Canada's retire-now plans measure a reserve that is mostly not there.
- **Not ported:** the bonds-owned-now sliders and the buy window (input conveniences; a later PR if asked), the bridge and the
  traditional / Roth split (Canada has neither).

### Canada's measuring set and defaults

- A synthetic Canada set (`tests/unit/helpers/canada-draw-households.mjs`): the draw grid (3.5-5%, renters and owners, now / in 3 /
  in 5, single and couple), with CPP and OAS at typical synthetic levels, in Ontario; calibrated as the US sets are. A Canada
  plain-view scan (`tests/history_draw_scan_ca.mjs`, or a `--country canada` mode of the existing scan: the plan's call) with the
  same axes but no search.
- Canada's defaults by the same rule (D1), on Canada's sources: history (Canada has one withdrawal timing, so one history source),
  Monte Carlo at the same chunk lengths, the countries. The US default is the prior: if it is in Canada's overlap, Canada takes it (one rule for both planners is easier to
  explain); otherwise the owner chooses.
- The save migration (D2) for Canada's `bondYears` 5 and the four new keys.

### Its acceptance criteria (draft)

- **Nothing moves when off:** with the old values pinned, Canada's golden figures, `tests/snapshots/canada.json` and every Canada
  suite are unchanged; `tests/survivor_symmetry.js` passes.
- **The rules:** a Canada Vitest suite per rule, hand-computed, as the US suites (`bond-glide`, `bond-trigger`, `bond-net-sizing`),
  including a survivor case and an OAS-recovery household for net sizing.
- **Canada's measurement** in `docs/reference.md`; `canada-tax.md` / `engine.md` updated; the Canada badge bumped; `npm test`, `npm run test:ui`.

## Process

Each PR: plan, an Opus plan review, build with subagents (Sonnet for mechanical tasks, Opus for engine work), the owner's OK on
the baselines, the owner's go before pushing. PR 1's measurement is run and written into this spec (and approved) before PR 1's plan.

## Calls made in writing this spec (the owner checks these)

- C1: the trigger, the sizing and the cap are defaults, not search axes (S1); the grid fixes them at trigger 10, cap 25, gross.
- C2: the countries guard with a "behind no reserve in no more than 2 of 18" rule, not every stretch.
- C3: Monte Carlo is guarded on the draw and income sets separately, at `'mid'`.
- C4: the early set guards at bridge 0 only; bridge 3 and 5 are reported.
- C5: the margin is 10% on counts and failure rates, 3 points on the worst share, fixed before any run.
- C6: the card speaks of market history only (no Monte Carlo check), with a search-time limit.
- C7: the survive score counts failed histories; Monte Carlo is scored on its failure rate.
- C8: the pick is the glide with the most sizes left, then the middle size.
- C9: the migration rides on `normalizeState(raw, { save: true })`, so Canada needs no file change; a guard test lists every call.
- C10: "Keep mine" writes the old values explicitly so the note does not return.

## What's left to the builder

- The scan's patch text for `--mc-block` and `--hist` (Step 3's scratch lines are the reference).
