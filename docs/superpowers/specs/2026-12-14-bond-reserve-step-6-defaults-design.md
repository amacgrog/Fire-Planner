# Bond reserve Step 6: the US defaults and the bond search back on (design)

Status: draft, 2026-12-14. Owner decisions so far: D1-D4 (below). Opus spec review 2026-12-14 folded in. Earlier steps: Steps 0-1
(`2026-12-10-bond-reserve-steps-0-1-design.md`), Step 2 (`2026-12-12-bond-reserve-step-2-glide-design.md`), Step 4
(`2026-12-12-bond-reserve-step-4-held-now-design.md`), Step 3 (`2026-12-13-bond-reserve-step-3-trigger-design.md`), Step 5
(`2026-12-13-bond-reserve-step-5-net-sizing-design.md`). Measurements: `docs/reference.md`, "Bond reserve Step 1" to "Step 5".
The owner's inputs: `docs/roadmap.md`, "Inputs for Step 6 (owner, 2026-12-13)".

## Why

Steps 2-5 built four reserve settings: the glide to stocks (`bondGlideYears`), the drawdown trigger (`bondDrawdownPct`), net sizing
(`bondSizing`) and the cap (`bondCapPct`). Each ships off and unsearched, so a user who never opens them still gets the reserve that
Step 1 measured as worse than no reserve in most households: 2 years held for life. The
measurements say the settings together turn the reserve from a cost into a gain (Step 3: with the trigger and a glide, every reserve
setting beats no reserve in US history and in most other countries' stretches). Step 6 gives every new plan those settings, lets
the history search find a reserve again. Canada is not in Step 6 (D4): it lacks Steps 2-5, so it is a later series of its own.

The owner's rules (2026-12-13) shape both parts: the optimum is flat, so the planner names a range that held up, never one
"optimal" figure; it says which goal a recommendation serves; the copy says "these reserve shapes held up in history and
simulation", never "your optimal reserve".

## Owner decisions (2026-12-14)

| # | Question | Decision |
|---|---|---|
| D1 | Which measure picks the defaults, `histSurvive` or `histWorst`? | **Both: the default comes from the overlap.** For each measure, the settings within the material margin of that measure's best on every source (below) form its range; the default is chosen inside the overlap of the two ranges. If they do not overlap, the figures go to the owner, who chooses. A user who wants one goal runs the history search on it (the card already offers both). |
| D2 | Do saved plans move to the new defaults? | **No.** A save with no key for a new-default setting reads it as off (its value before Step 6); only a new plan and Reset get the new defaults. Matches Step 0's anti-goal "a saved plan changing". |
| D3 | How is the work split? | **Measure first, then two PRs:** PR 1 the US defaults (measurement, defaults, save migration, snapshots); PR 2 the US search and card. |
| D4 | Does Step 6 port the reserve to Canada? | **No, later (owner, 2026-12-14).** Canada has none of Steps 2-5 (no glide, trigger, net sizing, cap or day-one placement) and no history search, so a port is a series of its own, not a defaults PR. Noted below ("Later: the Canada reserve series") and in `docs/roadmap.md`. No Canada file changes in Step 6; Canada's badge stays V111. |

## Scope

- **PR 1 (US defaults).** The scan's new axes (Monte Carlo chunk lengths, other countries' history from an outside data file); the
  measurement; new US defaults for `bondYears`, `bondGlideYears`, `bondDrawdownPct`, `bondSizing`, `bondCapPct`; the save
  migration (D2); the copy that names the defaults' evidence; the baselines and snapshots (owner's OK before
  `npm run snapshot:update`); US badge V242. No search change, no card change.
- **PR 2 (US search and card).** `HISTORY_BOND_SEARCH` on; the search keeps the shapes close to its winner; the card names the range,
  the goal it served and how close the next shapes came; the owned-bonds floor (Step 4, N6); US badge V243.
- **Not in Step 6:** the Canada reserve (D4, below); a real-yield (TIPS) ladder; a valuation (CAPE) signal; moving held brokerage bonds into the retirement accounts
  and the brokerage rule after AC6 (roadmap loose ends); switching the product's Monte Carlo to other chunk lengths (Step 3's
  separate proposal); the Step 5 minors M3-M8 except where a default makes one user-visible (below).

## Goals, non-goals, anti-goals

Goals:
- A new US plan gets a reserve that held up under both history goals, across US history (both timings), Monte Carlo at several
  chunk lengths and other countries' history, on the draw, income and early-retiree sets.
- The history search can recommend a reserve again, and the card states a range and the goal it served.

Non-goals:
- A per-household default (the search is that).
- Searching the trigger, the sizing or the cap (decision S1 below: they are defaults, not search axes).
- Re-calibrating the measuring households.

Anti-goals (a failure even if it works):
- A saved plan's figures changing (D2).
- Any copy that calls a setting optimal, best for you, or recommended for you; any figure shown with precision the evidence lacks.
- A default picked on one source that loses clearly on another (the point of "held up").
- PR 1 changing anything but the defaults' figures: with the old values set explicitly, every figure equals main's to the bit.

## PR 1: the US defaults

### The measuring tools

`tests/history_draw_scan.mjs` already has the glide, trigger, sizing, cap and timing axes (`--glide`, `--trigger`, `--sizing`,
`--cap`, `--timing`, `--std-mc`, the draw, income and early sets), but its plain sizes are fixed (`PLAIN_BY = [0, 2, 5]`; the early
set builds its keys in `earlyKeys` with `[2, 5]` hard-coded). PR 1 adds, as committed scan options (measurement only, not in `npm test`):

- `--sizes 1,2,3,4,5`: the plain view's reserve sizes (default `0,2,5`, so old runs keep their keys; `0` adds `0g0`), on every set: it replaces both `PLAIN_BY` and the early set's
  sizes in `earlyKeys`.
- **Every key pins all five settings.** Today the scan sets the trigger, net sizing and cap only when a key asks for them, and
  otherwise inherits the household's value, which is the default. Once PR 1 changes the defaults, every "trigger 0 / gross / cap 0"
  key (the `2g0` control included) would silently run at the new defaults. PR 1 makes the scan write all five fields (size, glide,
  trigger, sizing, cap) on every key, so a key means the same before and after the defaults change.

- `--mc-block N` and `--mc-block random`: the Monte Carlo chunk length for `--std-mc` (5, the product's, is the default; `random` is
  Step 3's stationary bootstrap, mean 10, wrapping 2025 to 1928). Done as Step 3's scratch did: a load-time patch of a temporary copy
  of `src/` through `engine-node.mjs`'s `patches` (Step 3's `SIM` patch lines), so `src/` keeps its fixed 5-year chunks. The scan
  also records per key the Monte Carlo 10th-percentile real end value (summed), for the worst-case measure. Monte Carlo's survive
  measure is mean success alone (my call: no failed path-years, so the scan needs no new path record).
- `--hist FILE`: run the plain view on another return series (a JSON array in `HIST`'s row shape) instead of `HIST`, through the same
  patch mechanism (Step 3's `HD` patch). The 18 stretches from the Jordà-Schularick-Taylor Macrohistory Database R6 (CC BY-NC-SA
  4.0) stay outside the repository; the scan only reads a path. The stretch files built for Step 3 are kept in the session notes
  folder (`step6-scratch/jst-hist/`); the PR records how they were built (Step 3's spec, "Other countries' history").
- `--summary-defaults`: the population figures per key that the selection rule reads (below), as one JSON block per source.

### The candidates

Staged, because a full grid with Monte Carlo and the countries is too slow (the countries take about 5 minutes a key):

- **Stage A (shape), every source.** Size 1, 2, 3, 4, 5 years; glide 0, 3, 5; trigger 0 and 10; sizing gross and net; cap 0 and 25;
  plus no reserve (`0g0`, trigger 0 and 10). Trigger 0 and cap 0 stay in so the overlap can show what each setting adds. 146 keys
  (120, plus net at 6 and 8 years at each glide, trigger and cap (24), plus the two `0g0` keys)
  on US history (both timings, three sets) and Monte Carlo at 5-year chunks; Monte Carlo at 10, 15, 20 and random and the countries
  only on Stage A's leading keys (any key whose every score component is within twice that component's material margin of the best on US history `'mid'`, either measure,
  draw or income set), plus the controls `0g0`, today's default `2g0` and the Step 3/5 favourites `2g5t10-c25`, `5g5t10-c25`.
- **Stage B (levels), around the overlap.** At the leading shapes: trigger 10, 15, 20; cap 20, 25, 30. Every source.

Net sizing means "N years of the spending the savings pay"; gross means "N years of spending". Net keys are ranked as keys of their
own (net at N is a different reserve from gross at N, not a variant of it). Stage A therefore also runs net at 6 and 8 years, so a
net key exists at about the dollar size of gross 3-5 (Step 5's gotcha: net at the same N is about 52-60% of gross dollars on the
income set); a table of net against gross at a similar dollar size is reported, not used by the rule.

**The early set** (`--set early-brokerage`, 24 households) runs variant `V1` (the engine as built), bridge 0, 3 and 5, at the
sizes 2, 3 and 5, glides 3 and 5, trigger 0 and 10, gross and net, cap 0 and 25 (its keys carry the bridge; the sizes 1 and 4 and
the lifelong reserve are not run there: no early household keeps a lifelong reserve under any step's search). A Stage A key the
early set does not run is judged on the early set by its nearest run key (same glide, trigger, sizing and cap; the next size up, and size 5 for any size above 5, so net 6 and 8 read as net 5).

**Which keys the rule ranks.** Stage A is a filter only. The selection rule (below) ranks only the keys run on every source: the
shortlist, the controls and Stage B's keys. A source's "best" is the best of those keys on that source.

### The two measures at the population level

A default is one setting for every household, so each measure becomes a population score per source:
- **Survive (`histSurvive`):** two components, in order: failed histories summed over the set's households (fewer is better: the
  number of (household, history) pairs that ran out), then failed years summed (fewer is better). Counting failures rather than
  histories lasting gives the margin a base that is the size of the problem, not of the whole grid. Monte Carlo: one component,
  the mean success of the set's households (48, or 24 on the early set). Countries: per stretch, failed histories then failed
  years summed over the 48, and the median stretch is reported; France and Portugal are reported with and without.
- **Worst (`histWorst`):** one component. Per household, the key's worst 10% as a share of the best worst 10% over **all ranked keys**
  (the rule's keys, below), computed once after both stages so Stage B does not shift it; averaged over the households, so a rich
  household does not dominate. A household where that best is 0 (every ranked key fails in more than 10% of its histories, so
  `statsOf` reports worst 10% as 0) is left out, and the count left out is reported per source. Monte Carlo the same with the 10th
  percentile; countries the same per stretch, median over stretches.
- **The material margin, per component** (my call; it departs from `historyBetter` on purpose). `historyBetter(ranking, c, inc,
  material)` (`src/us/core/optimizer/history-rank.js`) compares one household's histories: `survived` exactly, `failedYears` by
  max(1, 3%), the dollar keys by max(floor, 3%). Summed over 48 households an exact compare would leave each range one key, so the
  population scores use max(1, 3% of the best's value) for every count (failed histories, failed years) and 3% of the best's value
  for every share or rate (Monte Carlo success, the worst share). A key is **within the margin** of the best when the best beats it
  by at least the margin on **no** component. Every score is an absolute count, rate or share, so the margin always has a base.
- **If a range comes out at one or two keys,** the measurement section also reports how many keys a 5% and a 10% margin admit, and
  the owner chooses; the rule does not loosen itself.
- **The countries as sources.** Each of the 18 stretches is a source. Requiring every stretch would make one odd stretch (postwar
  Japan, Portugal) decide alone, so for the countries "on every source" reads "within the margin in at least 15 of 18 stretches,
  and, as a guard, behind the no-reserve key `0g0` (same trigger) by at least the margin on some component in no more than 2". The
  stretches that fail are listed.

### The selection rule (D1)

1. **Sources:** US history `'mid'` and `'end'` on the draw set and the income set; the early set (`'mid'`, bridge 0, 3, 5); Monte
   Carlo at 5, 10, 15, 20 years and random lengths (`'mid'`, draw and income sets); the countries (`'mid'`).
2. **A measure's range:** the keys within the material margin of that measure's best key on every source. If no key qualifies on
   every source, the range is the keys outside the margin on the fewest sources, and the spec's measurement section lists which.
3. **The overlap:** keys in both ranges. The pick, in order:
   a. **The shape.** Group the overlap's keys by everything but the size: (glide, trigger, sizing, cap). Take the group with the
      most sizes in the overlap (the shape that holds up over the widest span of sizes). Tie: the group whose keys are inside the
      margin on the most source-measure pairs; then gross over net (simpler to explain); then the smaller cap, the smaller glide,
      the smaller trigger (in that order).
   b. **The size**, inside that group, in its own unit (gross and net years are never mixed): the middle size of the group's span;
      with two middles, the smaller (less bond drag where history is kind).
4. **Guards** (a key failing one is dropped before step 3), each tested separately on the draw set and on the income set, at
   `'mid'` (the US default timing):
   - Monte Carlo success at 5-year chunks (the product's) not below no reserve's at the same trigger;
   - the sum of the history medians not more than 3% below today's default (`2g0`, trigger 0, gross, cap 0);
   - the summed standard real end value not more than 3% below today's default.
   (The countries' guard is in the countries' reading above.)
5. **No overlap or a failed guard everywhere:** stop and bring the figures to the owner.

The measurement section of this spec (filled in before PR 1 is built) records every source's best key, both ranges, the overlap
and the pick, with the per-source figures. The owner approves the pick before the build sets it.

### What the build changes

- `src/us/core/inputs/defaults.js`: the five defaults (expected from Steps 3 and 5, to be confirmed by the measurement: about 2-3
  years, glide 3-5, trigger 10, cap 25; gross or net open).
- **The save migration (D2):** each of the five reads its pre-Step-6 value (`bondYears` 2, glide 0, trigger 0, `'gross'`, cap 0)
  when a loaded save has no key for it, so only an absent key changes reading. A save from V238-V241 has explicit values and keeps
  them; an older save without the keys reads them off. `bondYears` is migrated only if its default changes (a save older than the
  field already reads 2, Step 0). The migration is a separate function (`migrateSaveBondDefaults(raw)`, my call on the name) called
  **only on the load paths**, through an option on the existing seam: `normalizeState(raw, { save: true })` runs the migration
  first (US). Canada's `normalizeState(raw)` takes one argument and ignores the second, so the shared sites pass it with no Canada
  file change and no new seam (my call; D4 holds). The load sites, all in `src/shared/ui/plans/`: the autosave, which is also the
  start-up load (`saved-plan.js:51`, `loadSavedState`), a saved scenario and a file import (`scenarios.js:43`, `:71`), and the
  scenario comparison's stored states (`scenario-comparison.js:14`, `:36`). Not `main.js:68`'s `normalizeState(null)`, which is a
  new plan and takes the new defaults. The migration is not unconditional in `normalizeState`, because `normalizeState` also takes bare partial
  objects that are not saves: Vitest's `w.setState(patch)` (`tests/unit/helpers/world.js`) and the test hooks'
  `swapState(normalizeState(raw))` (both `install-test-hooks.js`), which take the new defaults. The MCP tool writes fields inside
  `applyEdit` and never reaches either. A shared plan link or any other path that loads a save, if one exists, gets the call too
  (the plan lists them).
- **The wizard** edits the current state and never resets it or touches a bond field, so it takes whatever the plan has: a new
  plan's defaults, or a save's own values. No wizard change.
- **Copy:** each of the five fields' info tip gains one sentence on the default's evidence, in the owner's framing ("This default
  is a reserve shape that held up in market history and in simulation, under both history goals; it is not tailored to your
  plan."). The readout under the reserve says nothing new. `README.md`'s feature list names the defaults.
- **Docs:** `engine.md` ("The bond reserve") lists the defaults; `inputs-and-ui.md` records the migration; `docs/reference.md` gains
  "Bond reserve Step 6 (PR 1)" with the measurement; `docs/roadmap.md` updated.
- **Snapshots and baselines.** The new defaults move every US figure that does not pin the bond settings: `golden.js`'s US cases,
  `tests/snapshots/us.json`, `ui_us.json`, Vitest suites that assert default-household figures. Rule (as 0b,
  O7): a test that exists to check something other than the reserve pins the old bond settings and does not move; a test about the
  default household's figures takes the new ones. `us.json`: pin every scenario (it does not move) except one new scenario at the
  new defaults. `legacy_state.json` must **not** move: every case in it loads as an autosave, so the migration pins the old values
  (a free check of AC2). The owner's OK is asked with the go, before `npm run snapshot:update`.

### PR 1 acceptance criteria

- **AC1, nothing moves but the defaults.** With the five settings pinned to their old values, every figure equals main's: golden,
  `us.json` (pinned), every engine suite, the scan's plain figures at the old default key.
- **AC2, the migration.** Vitest: a save without the keys reads the old values; a save with explicit values keeps them; Reset and a
  new plan read the new defaults; a partial patch (`w.setState`) is not migrated. A root UI script: an old-format autosave and an
  imported file load with the old values; Reset brings the new ones.
- **AC3, the measurement reproduced.** The build's scan at the chosen default equals the spec's measurement row on every source (the
  same commit range, so exact).
- **AC4.** `npm test` and `npm run test:ui` pass; mobile width unchanged.

## PR 2: the US search and card

### The search

- `HISTORY_BOND_SEARCH = true`. The searched fields stay as built: the (size, glide) pair, `bondTradPct`, `bridgeBondYears`, and for a
  held plan the glide alone (Step 4, H7).
- **S1, not searched:** the trigger, the sizing and the cap. They are defaults the search runs every candidate with (the user's
  values), as Step 3 and 5 decided (decisions I, 9). Each extra axis costs the budget, and the evidence for their levels is flat.
- **The size list** in the user's unit: `SEARCH_VALUES.bondYears` stays `[0, 2, 3, 5, 7, 8]` unless PR 1's measurement says the
  default sizing is net, where the list may need larger sizes (net years are smaller in dollars; Step 5's search picked 0.9 more
  years under net). PR 1 records the list; PR 2 sets it. The glide list adds the new default glide if it is not 0 or 5 (`SEARCH_VALUES` already appends the user's own value, so this
  matters only for a user who has moved off the default).
- **N6, the owned-bonds floor** (Step 4): a Build plan with `bondNow*Pct` set never searches a size below what it owns now, in
  reserve years at today's prices, rounded up to a listed size, so the search cannot drop owned bonds tax-free.
- **The near shapes.** The search keeps every (size, glide) pair it ranked at the winner's other settings that the winner does not
  beat under the material rule (`historyBetter(ranking, x, winner, true)` false: the winner is not materially better): the result gains `near: [{ bondYears, bondGlideYears,
  stats }]` and `next`, the best-ranked pair outside that set with its stats (null if none). A coordinate search does not rank every
  pair at the winner's other settings; PR 2 re-ranks the listed pairs it has not ranked at those settings (at most the pair list,
  8-13 plans) so the range is complete, inside the budget, after the re-rank of Optimize's trials. The cost is measured (Step 4:
  median search 3.2 s).
- **Monte Carlo for the range.** So that "held up in history and simulation" is true of what the card names, the card runs the
  product's Monte Carlo (the user's path count) on the two ends of the range and the winner, and names the range only for shapes
  whose success is within the material margin of the winner's; a shape outside it is reported as the next one. If this costs more
  than about 3 seconds on the median household, the copy says "held up in market history" instead, and the owner is told.

### The card

The history result's summary gains, when the bond settings were searched:
- **The range:** "These reserve shapes held up about as well on this goal, in market history and in simulation: 2 to 5 years of
  spending in bonds, moved to stocks over 3 to 5 years." A single shape says "This reserve shape held up best ..." and still names
  the next one. No reserve in the range says "Holding no reserve did as well as any reserve on this goal."
- **The goal:** the existing goal label ("survive the most market histories" / "best worst case") is named in the sentence: "... on
  the goal 'survive the most market histories'".
- **How close the next shape came:** "The next shape, 7 years moved over 5, fell short in 40 more history-years" (survive) or "...
  had a worst 10% 6% lower" (worst), from `next`'s stats against the winner's.
- **Apply** sets the winner's shape, as today; the copy says the range's other shapes are as good on this goal, so a user may set
  one by hand.
- Never "optimal", "best for you" or "recommended". The tips and the README use the same framing.

### PR 2 acceptance criteria

- The 48-household search (both sets, both rankings) at the new defaults: every status `ok`, no budget hit, median and maximum time
  per search reported; the winners and the ranges tabulated (as Step 3's search table) in `docs/reference.md`.
- Vitest: the near set and `next` (a hand-built household where two pairs tie within the margin); N6's floor; the switched-on
  `searchedFields`.
- A root UI script (`test_history_bond_range.js` or an extension of the card's script): the range sentence, the goal, the next shape,
  Apply.
- `npm test`, `npm run test:ui`.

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

- C1: the trigger, the sizing and the cap are defaults, not search axes (S1).
- C2: the countries count as one source with a 15-of-18 rule, not 18 sources that must all pass.
- C3: the guards are tested on the draw and income sets at `'mid'`, each separately.
- C4: the early set runs V1 at sizes 2, 3, 5 only.
- C5: net keys are their own keys; net at 6 and 8 years is run so a dollar-similar comparison exists.
- C6: the card checks the range in the product's Monte Carlo, or drops "and in simulation" if that is too slow.
- C7: the population margin is max(1, 3%) on every count and 3% on every share or rate, not `historyBetter`'s exact `survived`.
- C8: the survive score counts failed histories, not histories lasting; Monte Carlo survive is mean success alone.
- C9: the pick takes the shape with the widest size span first, then the middle size in that shape's own unit.
- C10: the migration rides on `normalizeState(raw, { save: true })`, so Canada needs no file change.

## What's left to the builder

- The Stage A shortlist's exact keys once the US history runs are in.
- The scan's patch text for `--mc-block` and `--hist` (Step 3's scratch lines are the reference).
