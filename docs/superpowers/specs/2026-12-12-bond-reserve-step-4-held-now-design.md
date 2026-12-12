# Bond reserve, Step 4 (PR A): the reserve in place on day one, and the bonds you own now

Status: design, 2026-12-12, revision 2. Revision 1 (commits a7edb4e0, 5180b723, after an Opus review) made a retire-now `'build'`
plan take the `'held'` path. The owner's answers the same day (below, "Owner decisions") changed it: a retire-now purchase happens
only inside the retirement accounts, and a new set of sliders says how much of each account is in bonds today. Plan:
`docs/superpowers/plans/2026-12-12-bond-reserve-step-4-held-now.md`. Roadmap and earlier decisions (O1-O7):
`docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`. Step 2 (the glide, G1-G9):
`docs/superpowers/specs/2026-12-12-bond-reserve-step-2-glide-design.md`. Baseline figures: `docs/reference.md`, "Bond reserve
Step 1 (PR D)" and "Bond reserve Step 2 (PR C)".

## Why

Today a US plan that retires in year 0 with the default `bondStart: 'build'` buys its retirement reserve over its first retired
years: `planBondLadder` gives it the window `0 … max(bondYears, bridgeYears) - 1`, and `rotateIntoBondLadder` moves stocks into
bonds a fraction each year, after that year's growth. So it buys whatever the market did, after a crash included, and it holds the
bonds only after the years when a crash does the most damage. That is the second half of cause 2 in the bond-model investigation
(Steps 0-1 spec, "Why"). Step 2 made it visible: such a plan buys over years 0 to w-1 and only then glides (G8).

The measurement shows the cost. Of PR D's 48 draw households, 16 retire now. With today's build, a 5-year reserve gliding over 5
years still loses to no reserve in 11 of them (Step 2, "5y N 5 against 0 years": 14 worse, 11 retiring now). With the reserve in
place on day one, both 2 and 5 years gliding beat no reserve in 10 of the 16 and lose in none (scratch, below). So Step 4 puts the
reserve in place on day one for a plan that retires now, and the history figures then measure a working reserve, which Step 6
needs for its defaults and the bond search.

A second gap, raised by the owner: the model knows only "no bonds now" (`'build'`) or "the whole reserve now" (`'held'`). A
household partway through its build, or holding one year of a four-year reserve, has no way to say so, and the model guesses. So
Step 4 also lets the user say what they own.

## Scope

- **US only.** Canada's engine, inputs, note and default do not change (the Canada port is Step 6). The shared
  `bond-ladder.js` gains one option that only the US engine passes; with it off every function is today's.
- **Not in this step** (each on the roadmap): a drawdown trigger (Step 3); sizing on the net draw (Step 5); defaults and the bond
  search on (Step 6); **"Buy the bonds over (years)"**, a build window the user sets (owner, 2026-12-12: later); **moving bonds held
  in brokerage into the retirement accounts** (an asset-location swap; owner, 2026-12-12: on the roadmap, measured on households
  that hold real brokerage bonds before it ships).

## Goals, non-goals, anti-goals

Goals:
- **Three sliders, "Bonds you own now"** (US): the percent of the traditional accounts, the Roth accounts and the brokerage
  account that is in bonds today (0-100, default 0). Used with `'build'`. The owned bonds are counted as bonds from day one, and
  only the rest of the reserve is bought.
- **A plan that retires now buys the rest on day one, inside the retirement accounts only** (a swap inside traditional and Roth:
  no sale, no tax). Nothing is bought in the brokerage account for it: neither the retirement reserve's brokerage part nor the
  bridge. The note says how much of the reserve that leaves out.
- With the sliders at 0, a plan that retires in year 1 or later does not move, to the bit; a `'held'` plan does not move.
- A measurement on PR D's 48 households that reproduces Step 2's held scratch for the 16 retire-now households.

Non-goals:
- A taxed brokerage purchase after retirement (removed, not modelled).
- Changing `'held'` ("my balances already include the whole reserve").
- A per-person (A/B) split of the sliders; the sliders apply to each account kind's household total.
- Turning `HISTORY_BOND_SEARCH` on.

Anti-goals (a failure even if it works):
- **A saved plan changing silently.** Saved plans that retire now with `'build'` and a reserve or a bridge do move (owner, H4,
  2026-12-12). They are shown: the note under the start buttons already appears for exactly these households and its text changes;
  README and the tips say it. No saved state changes value: the sliders are new keys that read 0.
- A household outside the change moving: a plan retiring later with the sliders at 0, a `'held'` plan, or a plan with no reserve
  and no bridge.
- A brokerage sale after retirement to buy bonds. The step removes the one that exists (the retire-now ramp) and adds none.

## Owner decisions

| # | Question | Decision (2026-12-12) |
|---|---|---|
| H1 | A household partway through its build, near retirement? | **The user says what they own** (the sliders, H10), instead of the model guessing. The rest is bought by today's ramp before retirement. |
| H2 | A retire-now `'build'` plan with no bonds: when and how does it buy? | **On day one, inside the retirement accounts only.** "Buying on day one in brokerage is a bad idea in most cases" (owner). No brokerage purchase. |
| H3 | Its bridge reserve (brokerage only)? | **Not bought** (the same rule). A user who owns brokerage bonds sets the brokerage slider; those fill the bridge first. |
| H4 | Saved plans move? | **Yes, as recommended**, shown by the note, README and tips; applied plans stay fresh. |
| H5 | `us.json` | **Re-record** (departs from O7's "pin them all": no input restores the old figures). |
| H6 | Disable Build for a retire-now plan? | **Moot**: Build and Held differ again (Held relabels brokerage and the bridge; Build buys only inside the retirement accounts). Both stay. |
| H7 | The history search and a `'held'` plan | **Search the glide for a held plan** (how to get rid of the bonds): `bondGlideYears` as one coordinate, the size not searched (it is a fact). Behind `HISTORY_BOND_SEARCH`, still off. |
| H8 | Canada | **Step 6.** |
| H9 | The ~60 tests picked at the retire-now build | **A test-only switch** that restores it (`ctx.test.retireNowBuild`). |
| H10 | How does the user say what they own: dollars, or a share of each account? | **Sliders, one per account kind, percent of today's value** (owner: a dollar field could read as money in addition to the accounts). |
| — | Moving held brokerage bonds into the retirement accounts | **Roadmap**, its own step, only if a measurement shows it adds benefit. |
| — | "Buy the bonds over (years)" | **Roadmap**, later. |

Still open, with a recommendation: N1-N5 at the end.

## The design

### The inputs (H10)

Three US fields, `bondNowTradPct`, `bondNowRothPct`, `bondNowTaxablePct`: whole percent, 0-100, default 0. Each is the share of
that account kind's **current balance** that is in bonds today:
- traditional: `tradIraA + tradIraB + trad401kA + trad401kB` (one slider for the household's traditional money);
- Roth: `rothIraA + rothIraB + roth401kA + roth401kB`;
- brokerage: `taxable`.

The sidebar group "Bonds you own now", under the start buttons, shown only with Build (Held already says "all of it"). Each slider's
line shows the dollars and the equivalent in years of retirement spending, from the last run: "$120,000 in bonds (about 1.5 years
of retirement spending)". The descriptor says plainly that it is part of the balance entered above, not in addition to it.
`normalizeState`: round and clamp to 0-100, a non-number reads 0 (as `bondTradPct`). `FIELDS` entries (MCP takes them with
`min`/`max`). The plan fingerprint counts each only away from 0, appended after `bondGlideYears`; `monteCarloSeed` leaves them out
by name. Not in the wizard, not an estimate.

### What the engine does with them

A new placement before the year loop (where `placeHeldReserve` runs; before year 0's investment income, `balSnapshot` and
`growBalances`, so no MAGI snapshot entry), for `bondStart: 'build'` with `bondYears > 0` or a bridge:

1. **The owned bonds are relabelled** (no sale, no tax): `owned_t = traditional × p_t`, `owned_r = roth × p_r`, `owned_b = taxable ×
   p_b`, from the opening balances. The brokerage part carries its basis share (`taxableBasis × p_b`).
   - Brokerage bonds fill the **bridge** first, up to `bridgeTarget` (the bridge is brokerage only), then the retirement reserve.
   - **Owned above the targets (N1):** the relabel stops at the targets (the retirement reserve's `ladderTarget`, the bridge's
     `bridgeTarget`); bonds above them are modelled as stocks, as today, and the slider's line says so ("$40,000 above your
     reserve; the planner counts it as stocks"). The reserve is the model's only bond holding; a permanent extra bond holding is not
     something the engine has. When the retirement accounts' owned bonds exceed `ladderTarget`, each kind is scaled down by the same
     fraction (the user's own split kept).
2. **A plan retiring later** (`retirementYear >= 1`): today's ramp then buys the rest. `rotateIntoBondLadder` already buys only
   `ladderTarget × progress − (the reserve held)`, so it buys nothing while the owned bonds are ahead of the schedule and then follows
   it (N2). It keeps its source order (traditional, then Roth by `bondTradPct`, brokerage last as a taxed sale) and its window:
   these are working years, so that is today's behaviour, not a sale after retirement. The bridge's ramp also starts from what is
   owned.
3. **A plan retiring now** (`retirementYear < 1`, `planBondLadder`'s own test: `normalizeState` does not round the retirement ages):
   the window is empty (as for `'held'`: `rotationEndYear` -1, so the maintained rules and the glide start at year 0, `G0 = 0`), and
   the rest of the retirement reserve is bought on day one **inside the retirement accounts only**: `fillSplit` (traditional, then
   Roth, by `bondTradPct`), a reallocation inside the account, no tax. The brokerage last resort is skipped; the bridge's rest is not
   bought. What is left out is recorded as results `reserveShortNow` and (existing) `bridgeShortfall`, whole dollars, for the note.
   `rotateIntoBondLadder` is skipped (`ladderGain` 0, `cfLadderTax` 0). `bondSplitHeld` and `bridgeFilled` are set after the placement.

In code: `placeHeldReserve` gains an option (`{ owned: { trad, roth, taxable }, retirementOnly: true }`) or a sibling
`placeOwnedReserve`; the builder picks the form, with `placeHeldReserve`'s `'held'` behaviour byte for byte unchanged.
`planBondLadder` gets `held: heldStart || retireNow` for its window. `heldStart` itself stays `bondStart === 'held'`, so every
`'held'`-only branch (the held placement, its cash-to-bridge) is untouched.

**The test-only switch (H9):** `ctx.test.retireNowBuild` (default false; production never sets it) restores today's retire-now
ramp for the suites whose household was picked at it.

**Which bonds a later refill or the maintained trims touch:** unchanged. Owned bonds are ordinary reserve bonds from day one.

### What a retire-now household gets

| Situation | Today | Step 4 |
|---|---|---|
| Build, sliders 0, reserve fits in traditional + Roth (most households: all 16 test households, with at least 2.3 times the 5-year target) | bought over the first retired years (taxed in brokerage when it reaches it) | whole reserve in bonds on day one, no tax |
| Build, sliders 0, retirement accounts too small | ramp reaches the brokerage account (taxed sale after retirement) | the accounts hold what they can; the rest is not bought; the note says how much |
| Build, a bridge | bridge bought by brokerage sales after retirement | bridge only from owned brokerage bonds; the note says the rest is not bought |
| Build, sliders set | (no such input) | owned bonds counted from day one; the rest bought inside the retirement accounts |
| Held | whole reserve relabelled (traditional, Roth, brokerage; bridge from brokerage and spare cash) | unchanged |

### Interactions

- **The glide:** `G0 = 0` for a retire-now plan (empty window). A plan retiring later glides from retirement, as today.
- **The bridge:** owned brokerage bonds fill it first; it still ends at 59 and a half, is spent first in a down year and is topped up
  only by a surplus. A bridge already over at retirement is read as 0 (`bridgeYearsEff`), so owned brokerage bonds then go to the
  retirement reserve's brokerage part.
- **The cliff plan and the MAGI iteration:** nothing new: a pre-loop relabel, the ramp skipped or unchanged. Plans change because the
  runs change.
- **The history search (H7):** `searchedFields` for `'held'` gains `bondGlideYears` as a single coordinate (Step 2's plan already
  runs it alone through `valuesFor` when the size is not searched); the size, the split and the bridge stay unsearched for held. For
  `'build'` nothing changes (the sliders are facts, never searched). Behind `HISTORY_BOND_SEARCH`, still off; the tests pass
  `bonds: true`.
- **Retirement-age variants** (the moves card's `retireShiftRange`, the goal answers' `retireShift(-1)`, the snapshot's `shift`
  scenarios): a variant whose shifted age lands on year 0 gets the day-one purchase. That is the point of the step; nothing is
  special-cased.
- **Market scenarios, survivor years:** the same run path; the placement reads the run's `retirementYear` (after the death clamp).
- **The results readout:** for a retire-now plan the bond row is year 0's, as for `'held'`.
- **Plan fingerprint:** the sliders count away from 0. Switching Build/Held still counts (`bondStart` away from `'build'`).

### Saved plans move (H4)

Every US save that retires now with `'build'` and a reserve or a bridge changes figures (the default start is `'build'`, the US
default reserve 2 years). The figures measured on the 16 retire-now households (scratch, revision 1; the same here, since their
reserves fit in the retirement accounts):

| 16 retire-now households, standard projection | today's build | Step 4 |
|---|---|---|
| 2 years, lifelong: real end value, summed | $50.7M | $50.3M (-0.8%; lower in all 16) |
| 2 years, glide 5 | $53.9M | $54.0M (+0.1%; lower in none) |
| 5 years, lifelong | $44.7M | $42.8M (-4.2%; lower in 15) |
| 5 years, glide 5 | $51.7M | $52.4M (+1.4%; lower in none) |
| Monte Carlo success, mean (500 paths): 2y lifelong / 2y g5 / 5y lifelong / 5y g5 | 0.931 / 0.935 / 0.917 / 0.933 | 0.934 / 0.936 / 0.933 / 0.941 |

(No reserve: $55.0M, 0.930.) In the main projection, with fixed returns where stocks always beat bonds, a lifelong reserve held from
year 0 costs more than one bought over the first years; the history and Monte Carlo views improve. A heavier draw moves more: the US
snapshot's "R" base (a couple retired at 52 and 50, $90,000 spending, 5 years) depletes at 84 instead of 86 in its main projection.

Shown by: `#bondStartNote` (its condition becomes `retirementYear < 1 && bondStart === 'build'` with a reserve or a bridge), new
text below; README and `docs/reference.md` also say the main projection is a little lower with a lifelong reserve. An applied plan
stays applied and fresh (its inputs did not change); the engine replays its targets on the new run.

### Copy

The exact copy is the builder's, within these facts:
- `#bondStartNote`, Build, retiring now: "You retire this year, so the reserve is bought today inside your retirement accounts
  (a swap, no tax)." Plus, when the accounts cannot hold it all: "They hold $X of the $Y reserve; the planner does not buy the rest in
  brokerage." With a bridge: "Bridge bonds are not bought now: set the brokerage slider to the bonds you already own there." With the
  glide: "It then moves to stocks over N years."
- The start tip (`src/us/index.html:127`), the bridge tip (`:126`), the glide tip (`:125`) and the method note (`:362`): the
  retire-now build over the first retired years becomes the day-one purchase inside the retirement accounts, and the sliders.
- The `bondYears` tip (`:124`): checked, changed only where a sentence is false.
- README `:70` is shared by both planners: it keeps Canada's sentence and gains a "US:" clause; the bridge bullet (US); a new bullet
  for the sliders. US badge V238 to V239.
- Canada: untouched.

## The measurement

### Scratch figures (2026-12-12, revision 1's patch, reverted)

Revision 1's one line (a retire-now `'build'` plan on the `'held'` path) was patched in and the plain view of
`tests/history_draw_scan.mjs` run on all 48 households (`--glide 0,3,5,10 --plain-only`, the automatic plan on every start year, no
search). **It measures revision 2 too:** with the sliders at 0, revision 2 differs from it only in the brokerage last resort and
the bridge, and the 16 retire-now households have neither (no bridge; their traditional and Roth accounts hold at least 2.3 times the
5-year target, checked 2026-12-12).

- Only the 16 retire-now households move; the other 32 are identical at every key (compared with Step 2's merged scan).
- The 16 equal Step 2's `'held'` scratch exactly (`i2_held.txt`): 2 years lifelong 1,023 / 317, glide 5 1,032 / 267; 5 years
  lifelong 1,016 / 342, glide 5 1,043 / 158 (histories lasting of 1,064 / failed years); the same sums of medians.

**The 16 retire-now households** (lasting of 1,064 / failed years / sum of the medians):

| Reserve | Today's build | Step 4 |
|---|---|---|
| 0 years | 1,028 / 331 / $161.8M | the same |
| 2 years, lifelong | 1,021 / 381 / $147.9M | 1,023 / 317 / $149.1M |
| 2 years, glide 3 | 1,032 / 303 / $156.6M | 1,033 / 274 / $160.4M |
| 2 years, glide 5 | 1,033 / 305 / $156.3M | 1,032 / 267 / $159.2M |
| 2 years, glide 10 | 1,033 / 299 / $155.3M | 1,033 / 261 / $157.7M |
| 5 years, lifelong | 989 / 733 / $133.7M | 1,016 / 342 / $127.0M |
| 5 years, glide 3 | 1,020 / 473 / $146.5M | 1,038 / 183 / $154.8M |
| 5 years, glide 5 | 1,022 / 472 / $145.5M | **1,043 / 158 / $151.4M** |
| 5 years, glide 10 | 1,017 / 480 / $142.0M | 1,043 / 152 / $147.1M |

Per household, Step 4 against today (lasting first, then failed years): 5 years better in 15 / 13 / 13 / 12 (lifelong, glide 3, 5,
10), worse in none; 2 years lifelong better in 8, worse in 2; 2 years gliding better in 4-5, worse in 3 at each glide, each losing one
lasting history (at glide 5: 4.0% renter single, 4.5% renter single, 5.0% owner single; today's reserve glides from year 2 to 7, the
day-one one from 0 to 5). Against no reserve within the 16: 2 and 5 years glide 5 better in 10, worse in none.

**All 48 households** (lasting of 3,064 / failed years):

| Key | Step 2 (today) | Step 4 |
|---|---|---|
| 0 years | 2,985 / 699 | the same |
| 2 years, lifelong | 2,958 / 944 | 2,960 / 880 |
| 2 years, glide 3 | 2,991 / 668 | 2,992 / 639 |
| 2 years, glide 5 | 2,994 / 660 | 2,993 / 622 |
| 2 years, glide 10 | 2,993 / 654 | 2,993 / 616 |
| 5 years, lifelong | 2,878 / 1,787 | 2,905 / 1,396 |
| 5 years, glide 3 | 2,980 / 801 | 2,998 / 511 |
| 5 years, glide 5 | 2,980 / 796 | **3,001 / 482** |
| 5 years, glide 10 | 2,974 / 838 | 3,000 / 510 |

Against no reserve, all 48: 2 years glide 5 better in 18, worse in 6 (Step 2: 15, 8); 5 years glide 5 better in 19, worse in 3
(Step 2: 11, 14), none retiring now. With Step 4 a 5-year reserve gliding over 5 years beats no reserve over the 48 households (16
more histories lasting, 217 fewer failed years); with today's build it lost (5 fewer, 97 more).

Not measured (no test household has them): the retirement-accounts-only shortfall, the unbought bridge, and owned bonds. The build
checks them with exact Vitest cases (the plan, Task 2), and the scan gains an "owned" run (AC5).

### Acceptance criteria (measured on the build)

The scan (`node --conditions=us tests/history_draw_scan.mjs --jobs 4 --glide 0,3,5,10 --plain-only`, base `main` and head, then
`--compare`) must show:

- **AC1, nothing else moves.** The 32 households that do not retire now: the same plain figures at every key; the 16 the same at
  `0g0`. `golden.js` unchanged. `us.json`: no scenario whose **run** retires in year 1 or later (the ages after the scenario's
  `shift`, `tests/snapshot.js:204`), or is `'held'`, or has no reserve and no bridge, moves. Canada's snapshot and suites unchanged.
- **AC2, the governing check: the scratch reproduced.** The 16 equal the table's Step 4 column at every key, and the 48 totals the
  Step 4 column above. A difference is explained in the PR.
- **AC3, the rules, exactly** (Vitest, hand-computed where possible): a retire-now Build plan whose reserve fits equals the `'held'`
  run; with traditional and Roth too small, the retirement bonds on day one equal their balances, nothing is sold (year 0's
  `gainRealized` from the placement is 0), and `reserveShortNow` is the gap; a bridge with the brokerage slider at 0 holds 0 and
  shows its full target as the shortfall; owned bonds are relabelled at the slider's share, capped at the targets; a plan retiring in
  3 years with owned bonds above the ramp's first steps buys nothing until the schedule passes them.
- **AC4, the floor if AC2 misses.** On the 16, Step 4 against today: at 5 years (lifelong, glide 5) no household worse; at every key
  but `0g0`, failed years lower by at least max(1, 3%).
- **AC5, owned bonds in history (reported, not a criterion).** The scan's new `--own-years Y` run (each household's sliders set so it
  owns about Y years of its reserve, traditional first) at Y = 1 and 2, on the 32 households retiring later: lasting and failed years
  against sliders 0. It shows what an early start of the reserve does; it is a measurement, not a gate.

If AC2 or AC4 fails, the builder stops and reports to the owner. The scan also reports the history search with the search on (the held
glide coordinate included) against Step 2's table, and its cost.

### Baselines that move

From revision 1's trial run (2026-12-12, reverted; the build re-runs and lists them):
- `tests/snapshots/us.json`: about 420 of 564 US scenarios (the "R" base retires now with a 5-year reserve). Re-recorded with the
  owner's OK (H5), after the build's check (AC1).
- `tests/snapshots/ui_us.json`: "std R" and "std R everything", and the default page (the new sliders' markup). The owner's OK.
- `tests/snapshots/legacy_state.json`: **every US hash moves** (the normalized state gains three keys), as in Step 2. Needs the
  owner's OK (N4).
- `golden.js`: unchanged (trial).
- Vitest: 59 US cases in 22 files and four plain-Node checks failed in the trial; most are households picked for another property
  that retire now. They set the switch (H9); the reserve's own cases are rewritten. Root UI scripts: 3 of 52 failed
  (`test_bond_reserve.js` as expected, `test_conversion_schedule.js` and `test_plan_optimizer.js` picked households).

## Still open (recommendations)

| # | Question | Recommendation |
|---|---|---|
| N1 | Owned bonds above the reserve's target: count them all as bonds, or only up to the target? | **Up to the target**, the rest modelled as stocks, and the slider line says so. The engine has no bond holding outside the reserve; counting more would need one, and the maintained trim would sell the excess back to stocks at retirement anyway. |
| N2 | A plan retiring later that owns some bonds: buy the rest by today's schedule (nothing until the schedule passes what is owned), or evenly over the years left? | **Today's schedule** (no new ramp code; the owned bonds simply count toward it). "Buy over (years)", on the roadmap, is where a different pace belongs. |
| N3 | Show the sliders with Held? | **No**: Held means the whole reserve; the sliders are Build's. |
| N4 | `legacy_state.json`: every US hash moves (three new keys). OK? | Needs the owner's OK, as in Step 2. |
| N5 | Owned brokerage bonds: bridge first, then the retirement reserve? | **Bridge first** (the bridge can only be brokerage; the retirement reserve can use the other accounts). |

## What's left to the builder

- The copy within the facts above; the slider group's layout (mobile width checked).
- `placeHeldReserve` option or a sibling function.
- Which moved tests are "about the build" and which set the switch, by the rule (the plan lists the trial's failures).
- US badge: the next free number when built (V239 if nothing lands first).
