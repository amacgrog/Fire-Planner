# Bond reserve, Step 4 (PR A): the reserve in place on day one, and the bonds you own now

Status: design, 2026-12-12, revision 3 (the Opus review of 20a2e6cf addressed). Revision 1 (commits a7edb4e0, 5180b723, after an Opus review) made a retire-now `'build'`
plan take the `'held'` path. The owner's answers the same day (below, "Owner decisions") changed it: a retire-now purchase happens
only inside the retirement accounts, and a new set of sliders says how much of each account is in bonds today (revision 2,
770f333b). Revision 3 follows a Fable review of revision 2 and the owner's answers H11-H13: the yearly top-up of a retire-now Build
plan sells no brokerage stock either, the bridge takes spare cash, and brokerage-heavy early retirees are measured before the rule
is widened. Plan:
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
  `bond-ladder.js` gains a new function (`placeOwnedReserve`) and `bucket-order.js` one option field (`refillTaxable`), which only the US engine uses; Canada passes neither and every existing function behaves as today.
- **Not in this step** (each on the roadmap): a drawdown trigger (Step 3); sizing on the net draw (Step 5); defaults and the bond
  search on (Step 6); **moving bonds held in brokerage into the retirement accounts** (an asset-location swap; owner, 2026-12-12: on the
  roadmap, measured before it ships). The Fable review suggests framing it **at spend time**: in a down year before 59 and a half,
  sell brokerage stocks for spending and move the same amount from IRA bonds to IRA stocks, the same exposure as spending the bonds,
  with no penalty, so the bridge can live in the retirement accounts. Weighed against AC6's result; suggested right after Step 4.
  A wider no-sale rule (later retirees, held plans) or a taxed purchase, if AC6 calls for one, is also a later PR.

## Goals, non-goals, anti-goals

Goals:
- **Three sliders, "Bonds you own now"** (US): the percent of the traditional accounts, the Roth accounts and the brokerage
  account that is in bonds today (0-100, default 0). Used with `'build'`. The owned bonds are counted as bonds from day one, and
  only the rest of the reserve is bought.
- **A plan that retires now buys the rest on day one, inside the retirement accounts only** (a swap inside traditional and Roth:
  no sale, no tax). **No brokerage stock is sold to buy bonds for it, on day one or in any later year** (H11): neither the retirement
  reserve's brokerage part nor the bridge, and the yearly top-up keeps to the swap inside the retirement accounts. Cash may still buy
  bonds (no sale): spare cash above the cash reserve fills the bridge on day one (H13), and a surplus year's cash tops the reserve up
  as today (`routeSurplus`). The note says how much of the reserve stays unbought.
- With the sliders at 0, a plan that retires in year 1 or later does not move, to the bit; a `'held'` plan does not move.
- A measurement on PR D's 48 households that reproduces Step 2's held scratch for the 16 retire-now households.
- A second measurement on 24 brokerage-heavy early retirees (H12) that decides whether the no-sale rule stays as it is, widens to
  later retirees and held plans, or gives way to a taxed purchase (a later PR).

Non-goals:
- A taxed brokerage purchase for a retire-now Build plan (removed, not modelled). Held plans and plans retiring later keep today's
  top-up, whose last resort is a taxed brokerage sale; whether that changes is decided by H12's measurement, in a later PR.
- Changing `'held'` ("my balances already include the whole reserve").
- A per-person (A/B) split of the sliders; the sliders apply to each account kind's household total.
- Turning `HISTORY_BOND_SEARCH` on.

Anti-goals (a failure even if it works):
- **A saved plan changing silently.** Saved plans that retire now with `'build'` and a reserve or a bridge do move (owner, H4,
  2026-12-12). They are shown: the note under the start buttons already appears for exactly these households and its text changes;
  README and the tips say it. No saved state changes value: the sliders are new keys that read 0.
- A household outside the change moving: a plan retiring later with the sliders at 0, a `'held'` plan, or a plan with no reserve
  and no bridge.
- A brokerage sale to buy bonds for a retire-now Build plan, in any year. The step removes the ones that exist for it (the retire-now
  ramp and the top-up's last resort) and adds none.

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
| — | "Buy the bonds over (years)" | Was roadmap; **folded into Step 4 as H14** (owner, 2026-12-12). |
| H11 | Does the no-brokerage rule also stop the yearly top-up from selling brokerage stock? | **Yes, for retire-now Build plans only, for the plan's life**, in the standard projection and in history. Held plans and later retirees keep today's top-up in this PR. No cap on the target. Surplus cash still tops up (no sale). Recommended by the Fable review; owner 2026-12-12. |
| H12 | Measure brokerage-heavy early retirees before fixing the rule? | **Yes**: 24 synthetic households (AC6), before the baselines are re-recorded. |
| H13 | Fill a retire-now Build plan's bridge from spare cash above the cash reserve? | **Yes, the bridge only**, as Held does it, after the owned brokerage bonds. |
| H14 | When does a Build plan buy, and over how many years? | **A choice, in Step 4** (owner, 2026-12-12): "Start buying the bonds": **before retirement** (default, today's) or **now**; and **"Buy over (years)"**, X, for both (default: the reserve's length, so nothing moves). "Now" buys from this year over X years, then the bonds simply grow at the bond return until retirement, with no rebalancing ("it's unlikely that the person holding the bonds is going to continuously rebalance"). |
| H15 | Does X apply to both choices? | **Yes** (controller's ruling on the owner's fold-in, stated to the owner; default = the reserve's length). |
| H16 | "Now" bonds short at retirement: top up in the last working year, or year by year after retiring? | **Last working year**, to the full reserve (owner, 2026-12-12, on the Fable review's recommendation): the reserve is full on day one of retirement, the bridge has no yearly top-up, and a working-year sale rarely touches ACA income. **Option (b)** (owner, 2026-12-13, after the AC7 measurement found the top-up buying in every default projection): the ramp under "Now" buys toward the targets in the prices of the window's end (the nominal targets deflated over the whole years from the window's end to the ramp's last year), not today's dollars, so the reserve is full when the window ends and the top-up buys only when the bonds earned less than inflation or (in history and Monte Carlo, H17) a working year spent some ($0 at the default rates in the standard projection). |
| H17 | "Now": buy bonds with spare income before retirement in the history runs? | **No** (owner, on the recommendation): under "Now" the bucket mode's surplus routing and refill are off before retirement. |

N1-N6 at the end: the owner took the recommendations (2026-12-12).

## The design

### The inputs (H10)

Three US fields, `bondNowTradPct`, `bondNowRothPct`, `bondNowTaxablePct`: whole percent, 0-100, default 0. Each is the share of
that account kind's **current balance** that is in bonds today:
- traditional, Roth and brokerage as the engine opens them: `bal.traditional`, `bal.roth`, `bal.taxable` right after
  `openingAccounts` (which zeroes a single person's B slots, so a stale B balance in the state is never counted). One slider per kind
  for the household; the engine and the readout use the same totals.

The sidebar group "Bonds you own now", under the start buttons, shown only with Build and a reserve or a bridge (N3; with a bridge and no
reserve only the brokerage slider shows, the bridge being brokerage only). Labels name the group ("Bonds now: traditional", "Bonds
now: Roth", "Bonds now: brokerage"), so field search does not confuse them with the balance fields. Each slider's line shows the
dollars and the equivalent in years of the reserve, from the last run: "$120,000 in bonds (about 1.5 years of your reserve)", years =
dollars / `reserveYearToday` (Task 4a: one reserve year in today's dollars, the cap's unit (N1), the bridge's year with only a bridge;
it replaced `currentExpense`, so a slider at the reserve's years shows exactly that many and no "above" line). The descriptor says plainly that it is part of the balance entered above, not in addition to it.
`normalizeState`: round and clamp to 0-100, a non-number reads 0 (as `bondTradPct`). `FIELDS` entries (MCP takes them with
`min`/`max`). The plan fingerprint counts each only away from 0 and only when `bondStart === 'build'` with a reserve or a bridge (as
`bondGlideYears` is gated, `plan-fingerprint.js` ~48: sliders left behind under Held stale nothing), appended after `bondGlideYears`; `monteCarloSeed` leaves them out
by name. Not in the wizard, not an estimate.

### What the engine does with them

A new placement before the year loop (where `placeHeldReserve` runs; before year 0's investment income, `balSnapshot` and
`growBalances`, so no MAGI snapshot entry), for `bondStart: 'build'` with `bondYears > 0` or a bridge:

1. **The owned bonds are relabelled** (no sale, no tax): `owned_t = traditional × p_t`, `owned_r = roth × p_r`, `owned_b = taxable ×
   p_b`, from the opening balances. The brokerage part carries its basis share (`taxableBasis × p_b`).
   - Brokerage bonds fill the **bridge** first, up to `bridgeTarget` (the bridge is brokerage only), then the retirement reserve.
   - **Owned above the targets (N1):** the relabel stops at the targets (the retirement reserve's `ladderTarget`, the bridge's
     `bridgeTarget`, both in today's dollars for a later retirement: Task 4a, see N1 in the table); bonds above them are modelled as stocks, as today, and the slider's line says so and what to do about it
     ("$40,000 above your reserve; the planner counts it as stocks. Lower the stock return or raise the reserve years to reflect
     it"). The reserve is the model's only bond holding. **The order within the target:** traditional and Roth owned bonds count first
     (scaled by the same fraction if they alone exceed `ladderTarget`), the brokerage remainder last, up to what is left of the target.
2. **A plan retiring later** (`retirementYear >= 1`): today's ramp then buys the rest. `rotateIntoBondLadder` already buys only
   `ladderTarget × progress − (the reserve held)`, so it buys nothing while the owned bonds are ahead of the schedule and then follows
   it (N2). It keeps its source order (traditional, then Roth by `bondTradPct`, brokerage last as a taxed sale) and its window:
   these are working years, so that is today's behaviour, not a sale after retirement. The bridge's ramp also starts from what is
   owned.
3. **A plan retiring now** (`retirementYear < 1`, `planBondLadder`'s own test: `normalizeState` does not round the retirement ages):
   the window is empty (as for `'held'`: `rotationEndYear` -1, so the maintained rules and the glide start at year 0, `G0 = 0`), and
   the rest of the retirement reserve is bought on day one **inside the retirement accounts only**: `fillSplit` (traditional, then
   Roth, by `bondTradPct`), a reallocation inside the account, no tax. The brokerage last resort is skipped. **The bridge** takes the
   owned brokerage bonds, then spare cash above the cash reserve (H13: the caller passes `cashFree = max(0, inputs.cash -
   inputs.cashReserve)` as the held line does, `run-projection.js` ~383, and the placement takes `min(cashFree, bridgeTarget - owned
   placed, bal.cash)`, as `placeHeldReserve` does, at full basis, counted in `bridgeBonds`); the rest is not bought.
   `rotateIntoBondLadder` is skipped (`ladderGain` 0, `cfLadderTax` 0). `bondSplitHeld`, `bridgeFilled` and `bridgeShortfall` are set
   after the placement.
   **Results for the note and the readout** (whole dollars, consts set before the loop, so no snapshot entry; left out of
   `tests/snapshot.js` as `bridgeShortfall` is): `reserveShortNow` (the retirement reserve left unbought, retire-now only),
   `bridgeFromCash` (the spare cash put into the bridge), `ownedAbove` (owned bonds the relabel capped, counted as stocks, by kind:
   `{ trad, roth, taxable }`). `placeOwnedReserve` returns them.
   **Every relabel is clamped to the balance** (`min(owned, bal.x)`), so no account goes negative.
4. **The yearly top-up of a retire-now Build plan (H11).** `refillBondReserve` swaps inside traditional and Roth first and then, as a
   last resort, sells brokerage stock (taxed). For a retire-now Build plan that last step is off for the plan's life: the engine passes
   `taxable: !retireNowBuy` at the three US call sites that sell today (`run-projection.js` ~1826, the standard projection's
   withdrawal years; `bucket-order.js` ~25 and `us/core/withdrawals/strategies.js` ~136, history's up years, through a new field of
   the options object built at ~1819). The surplus-year call (~1781) already passes `taxable: false`. Canada passes nothing. Passing
   `true` is today's default, so every other plan is bit-identical. The maintained target stays the size asked for (no cap): the trim
   does nothing while the reserve is under it, and `routeSurplus` (cash, no sale) still tops it up in a surplus year.

In code: a new shared `placeOwnedReserve(bal, { target, tradShare, bridgeTarget, owned, retirementOnly, cashFree })` beside
`placeHeldReserve`, which is not touched. The owned dollars come from a US helper beside `openingAccounts` (these are US-only keys),
reading the opened `bal`.
`planBondLadder` gets `held: heldStart || retireNow` for its window. `heldStart` itself stays `bondStart === 'held'`, so every
`'held'`-only branch (the held placement, its cash-to-bridge) is untouched.

**The test-only switch (H9):** `ctx.test.retireNowBuild` (default false; production never sets it) restores today's retire-now
ramp for the suites whose household was picked at it. Its lifetime: until those suites are re-picked for production households (a
later PR); no new suite uses it, and every identity check (balance, apply-reproduces, survivor symmetry) also runs with it off
(plan Task 4a).

**Which bonds a later refill or the maintained trims touch:** owned bonds are ordinary reserve bonds from day one. The top-up is
unchanged except for item 4 (a retire-now Build plan's top-up never sells brokerage stock). A note on the sliders and `bondTradPct`:
owned Roth bonds with `bondTradPct` 100 are later pushed back toward traditional by the top-up's split; the slider tip says the split
setting governs where the reserve sits after day one.

### When a Build plan buys (H14-H17)

Revised after a Fable review (2026-12-12); H16 and H17 decided by the owner on its recommendation.

Two US fields, shown under Build with a reserve or a bridge, hidden for Held and for a plan retiring now (the engine's own test:
`retirementYear < 1` after the death clamp, unrounded ages; it buys on day one):
- `bondBuyStart`: `'retire'` (default; "Before retirement") or `'now'` ("Now"). An enum, guarded through its `FIELDS` choice as
  `bondStart` is.
- `bondBuyYears`: whole years 0-15, default 0, meaning "the reserve's length" (today's window, `max(ceil(bondYears),
  ceil(bridgeYears))`); the slider at 0 reads "the reserve's length (N years)". An explicit X stays fixed when the history search
  changes `bondYears`; X = 0 follows it. The fingerprint counts each only away from its default, under Build with a reserve or a
  bridge; `monteCarloSeed` leaves them out by name. Not searched.

The engine (Build, a plan retiring in year 1 or later; R = `ceil(retirementYear)`; X = `bondBuyYears || windowYears`):
- **Before retirement:** the ramp runs over the X years before retirement (`max(0, R - X)` to `R - 1`) toward the nominal targets,
  as today. X = the reserve's length is today's window exactly (bit-identical).
- **Now:** the ramp runs from year 0 over `min(X, R)` years toward the targets **in the prices of the window's end** (H16 option
  (b), 2026-12-13: the nominal targets deflated at the plan's inflation over the `lastBuy + 1 - buyLen` whole years from the window's
  end to the ramp's last year, `R - X` for a whole-year retirement, so the reserve is full when the window ends; revision 3 used
  today's dollars, the sliders' cap, which left the top-up buying in every default projection: see AC7), owned bonds counted (N2).
  Then:
  - **Between the buy window and retirement nothing is bought** (H17): the bonds grow or fall with the bond return. In the bucket mode
    (history, Monte Carlo) the year's surplus routing into bonds and the withdrawal-year refill are also off before retirement under
    "Now" (today they run in working years toward the year's target); defaults unchanged.
  - **In the last working year (R - 1) a top-up to the full reserve** (H16): the ordinary ramp's final step toward the nominal
    targets, buying only what is missing: nothing when the bonds earned at least the inflation over the gap (the default rates,
    under option (b)); in history, what they fell short when bonds lost to inflation or a working year spent some (H17). So "now" arrives at retirement with at least
    the full reserve (above it when the bonds outgrew inflation) and "before retirement" with the full reserve. Any excess is trimmed
    back to stocks at the first maintained year (bridge bonds above target stay in the bridge until 59 1/2). With X >= R the buy
    window and the top-up meet, the window's targets are the nominal ones, and for a whole-year retirement "now" is "before
    retirement" with X = R.
  - The bridge follows the same windows and units. A bridge that ends inside the gap years (a death before retirement) reports
    against `min(1, (year - buyStart) / buyLen)` of the window's bridge target.
- `rotationEndYear` stays `R - 1`: no maintained rule, trim or glide runs before retirement. The new windows are passed to the
  unchanged `rotateIntoBondLadder` (the US engine passes the buy window's start and end and, under "now", the deflated targets), so
  Canada, the test switch's retire-now ramp and the direct callers are untouched.
- A plan retiring now and Held ignore both fields.

What the user sees: the first start button "Build before retirement" is renamed ("Build it up"), and under it a radio pair "Start
buying: Before retirement / Now" and a slider "Buy over N years". The info tip says what "Now" does and what it costs: the bonds
earn the bond return instead of the stock return for the extra years, and a bridge (brokerage) is bought by a taxed sale while
working; for a couple retiring years apart, purchases can fall in years when one partner is retired and on ACA. Every tip that says
the reserve is built "before retirement" or "over the build window" (`src/us/index.html` ~124, ~126, ~127, ~129, the method text
~368, and a US-only clause in the shared `methodAssumptions.html`) is corrected. Defaults leave the page and every saved plan
unchanged.

Measurement (AC7, reported): on the 32 later-retiring households, "now" at X = the reserve's length against "before retirement",
2 and 5 years, glide 0 and 5: lasting and failed years, medians, standard-projection end value, Monte Carlo success, and how much the
last-working-year top-up bought.

### What a retire-now household gets

| Situation | Today | Step 4 |
|---|---|---|
| Build, sliders 0, reserve fits in traditional + Roth (most households: all 16 test households, with at least 2.3 times the 5-year target) | bought over the first retired years (taxed in brokerage when it reaches it) | whole reserve in bonds on day one, no tax |
| Build, sliders 0, retirement accounts too small | ramp reaches the brokerage account (taxed sale after retirement) | the accounts hold what they can; the rest is never bought by a sale (under target for life, except what surplus cash adds); the note says how much |
| Build, a bridge | bridge bought by brokerage sales after retirement | bridge from owned brokerage bonds, then spare cash above the cash reserve; the rest is not bought; the note says how much |
| Build, sliders set | (no such input) | owned bonds counted from day one; the rest bought inside the retirement accounts |
| Held | whole reserve relabelled (traditional, Roth, brokerage; bridge from brokerage and spare cash) | unchanged |

### Interactions

- **The glide:** `G0 = 0` for a retire-now plan (empty window). A plan retiring later glides from retirement, as today.
- **The bridge:** owned brokerage bonds fill it first; it still ends at 59 and a half, is spent first in a down year and is topped up
  only by a surplus. A bridge already over at retirement is read as 0 (`bridgeYearsEff`), so owned brokerage bonds then go to the
  retirement reserve's brokerage part.
- **The cliff plan and the MAGI iteration:** nothing new: a pre-loop relabel, the ramp skipped or unchanged. Plans change because the
  runs change.
- **The history search (H7):** `searchedFields` for `'held'` with `bondYears > 0` (a held plan with only a bridge has no glide)
  gains `bondGlideYears` as a single coordinate; the comment at `history-search.js` ~41-45 ("nor while the bonds are already held")
  is updated (Step 2's plan already
  runs it alone through `valuesFor` when the size is not searched); the size, the split and the bridge stay unsearched for held. For
  `'build'` nothing changes (the sliders are facts, never searched). Behind `HISTORY_BOND_SEARCH`, still off; the tests pass
  `bonds: true`.
- **Retirement-age variants** (the moves card's `retireShiftRange`, the goal answers' `retireShift(-1)`, the snapshot's `shift`
  scenarios): a variant whose shifted age lands on year 0 gets the day-one purchase. That is the point of the step; nothing is
  special-cased. **Known limit (a discontinuity):** a plan retiring in one year still buys its bridge and any reserve overflow by a
  taxed brokerage sale in its last working year, and its top-up may sell brokerage after retirement; the same plan retiring now buys
  neither. So "retire one year earlier" can compare a plan with a bridge against one without. H12's retire-in-1 twins measure it; the
  rule is aligned, if needed, in the later PR.
- **Market scenarios, survivor years:** the same run path; the placement reads the run's `retirementYear` (after the death clamp).
- **The results readout:** for a retire-now plan the bond row is year 0's, as for `'held'`.
- **Plan fingerprint:** the sliders count away from 0, under Build with a reserve or a bridge. Switching Build/Held still counts (`bondStart` away from `'build'`).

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
  (a swap, no tax)." Plus, when the accounts cannot hold it all: "They hold $X of the $Y reserve; the planner does not sell brokerage
  stocks to buy the rest, now or later." With a bridge: "$Z of spare cash went into bridge bonds (`bridgeFromCash`); the other $W is not bought
  (`bridgeShortfall`): the planner does not sell brokerage stocks for it." Nothing invites a user who owns no bonds to set the slider
  or pick Held to get a free reserve (those count the bonds as owned, with no tax); the slider group's own descriptor says what it is
  for.
- `#bridgeShortNote` (`render.js` ~136-139, today "Bridge short by $X: the brokerage account is too small"): false for a retire-now
  Build plan, whose shortfall is the not-bought rule even with a large brokerage account. For it the text becomes "Bridge short by
  $X: not bought, the planner does not sell brokerage stocks for it" (or the bridge sentence moves into `#bondStartNote` and this note
  hides for it); Held and later retirees keep today's text. `test-inventory.md` ~544 quotes it.
- The slider readout, when `ownedAbove` is above 0: "$Y of it above your reserve, counted as stocks. Lower the stock return or raise
  the reserve years to reflect it." 
  With the glide: "It then moves to stocks over N years."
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
search). **It measures revision 3 too:** with the sliders at 0, revision 3 differs from it only in the brokerage last resort (day
one and the yearly top-up) and the bridge, and the 16 retire-now households have no bridge, traditional and Roth accounts that hold at
least 2.3 times the 5-year target (checked 2026-12-12), and **no top-up that reaches brokerage**: the same scan with revision 1's line
plus the top-up's brokerage sale off at the three sites gave the 16 households identical figures at every key, medians included
(2026-12-12, scratch, reverted; `step4_r3_norefill16.json` in the session notes).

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

Not measured by the 48 (no household has them): the retirement-accounts-only shortfall, the unbought bridge, and owned bonds. The
16 are all alike (60% traditional, 10% Roth, 30% brokerage, 62 or 65, no bridge, Texas). The build checks the rules with exact Vitest
cases (the plan, Task 2), the scan gains an "owned" run (AC5), and a new set of brokerage-heavy households measures the rule (AC6).

**What the evidence does and does not say.** It is strong for a 5-year reserve. At the US default (2 years, lifelong) it is a wash:
1,021 to 1,023 lasting, still below no reserve's 1,028, and differences of one or two histories are noise. Default users see the main
projection fall a little (end value lower in all 16 at 2 years lifelong; "R" depletes at 84 instead of 86) while the offsetting
benefit needs a glide, which is off by default until Step 6. The owner accepted this move (H4) knowing it.

### Acceptance criteria (measured on the build)

The scan (`node --conditions=us tests/history_draw_scan.mjs --jobs 4 --glide 0,3,5,10 --plain-only`, base `main` and head, then
`--compare`) must show:

- **AC1, nothing else moves.** The 32 households that do not retire now: the same plain figures at every key; the 16 the same at
  `0g0`. `golden.js` unchanged. `us.json`: no scenario whose **run** retires in year 1 or later (the ages after the scenario's
  `shift`, `tests/snapshot.js:204`), or is `'held'`, or has no reserve and no bridge, moves. Canada's snapshot and suites unchanged.
- **AC2, the governing check: the scratch reproduced.** The 16 equal the table's Step 4 column at every key, and the 48 totals the
  Step 4 column above. A difference is explained in the PR.
- **AC3, the rules, exactly** (Vitest, hand-computed where possible): a retire-now Build plan whose reserve fits equals the `'held'`
  run, **given** (asserted in the test) that the held run never sells brokerage in a top-up (its `bondTaxable` stays 0); with
  traditional and Roth too small, the retirement bonds on day one equal their balances, `reserveShortNow` is the gap, and **the
  reserve's brokerage bonds stay 0 in every year** of a standard run and a history run with up years, for a household with no surplus
  year (the placement itself is checked on `placeOwnedReserve`'s balances and basis directly); a bridge with the brokerage slider at 0
  holds the spare cash above the cash reserve, up to its target, and shows the rest as the shortfall; owned bonds are relabelled at the
  slider's share, retirement accounts first, capped at the targets; a plan retiring in 3 years with owned bonds above the ramp's first
  steps buys nothing until the schedule passes them; a `'held'` plan and a later retiree with the same small accounts still sell
  brokerage **in a top-up** after retirement, as today (asserted on the top-up itself, not on `bondTaxable > 0`, which Held's
  placement and the later retiree's ramp already produce).
- **AC4, the floor if AC2 misses.** On the 16, Step 4 against today: at 5 years (lifelong, glide 5) no household worse; at every key
  but `0g0`, failed years lower by at least max(1, 3%).
- **AC5, owned bonds in history (reported, not a criterion).** The scan's new `--own-years Y` run (each household's sliders set so it
  owns about Y years of its reserve, traditional first) at Y = 1 and 2, on the 32 households retiring later: lasting and failed years
  against sliders 0. It shows what an early start of the reserve does; it is a measurement, not a gate.

- **AC6, brokerage-heavy early retirees (H12; reported, decides the later PR).** 24 synthetic households in a new helper (the 48 and
  their calibration untouched, so AC1 keeps its meaning):

  | Dimension | Values |
  |---|---|
  | Type | single at 50; couple at 52 and 52 |
  | Timing | retires now; in 1 year (the twin that shows the discontinuity); in 3 years |
  | Split (traditional / Roth / brokerage) | 20 / 10 / 70; 5 / 0 / 95 |
  | Draw rate | 4% and 5%, calibrated as the 48 are |
  | Fixed | spending $40,000 single / $70,000 couple; brokerage basis 50% of value; ACA on; Texas; Social Security from 67 |
  | Sensitivity (a few only) | basis 80%; one state with income tax |

  Keys: reserve 2 and 5 years with glide 5, crossed with a bridge of 0, 3 and 5 years. Variants: V0 no reserve and no bridge; V1 Step
  4 (H11, H13); V1c V1 without the spare-cash bridge; V2 Held (the upper bound: bonds on day one, no tax); V3 today's ramp (the test
  switch); V5 revision 2 (the top-up sells brokerage). Metrics: histories lasting and failed years (the material-margin key); the
  median end value; the standard projection's real end value and depletion age; Monte Carlo success (500 paths); lifetime tax plus ACA
  premiums; the years with a top-up sale and the gain realized.

  **Decision rule** (for the later PR, reported here):
  1. V2 against V1. If the upper bound is not materially better (fewer failed years by at least max(1, 3%), as AC4, and no fewer
     histories lasting), keep "no brokerage sale" as built, and propose widening it to later retirees and held plans only if the
     retire-in-1 twins differ materially.
  2. If V2 is materially better, the later PR builds V4 (a taxed day-one brokerage purchase) and compares V4, V5 and V3 with V1. A
     taxed purchase is adopted only if it keeps about two thirds of V2's failed-year gain, loses a lasting history in no household,
     and costs the standard projection no more than about 1-2% of end value; day one (V4) or over the years (V5), whichever is better.
     Otherwise the rule stays and the note keeps pointing to the slider.
  3. Either way, the roadmap's swap at spend time (below) is weighed against the result.

  It runs after the engine task and before the baselines are re-recorded, so `us.json` is recorded once.

- **AC7, buying now (H14; reported).** As the H14 section. With both fields at their defaults, AC1 holds (bit-identical).

If AC2 or AC4 fails, the builder stops and reports to the owner. The scan also reports the history search with the search on (the held
glide coordinate included) against Step 2's table, and its cost.

### Baselines that move

From revision 1's trial run (2026-12-12, reverted). **These counts are revision 1's and are re-measured, not reproduced**: a test or
snapshot household with a bridge or small retirement accounts behaves differently under revision 3 (for example `us/bridge`, "retiring
now at 57 with an empty brokerage and a 5-year bridge"):
- `tests/snapshots/us.json`: about 420 of 564 US scenarios (the "R" base retires now with a 5-year reserve). Re-recorded with the
  owner's OK (H5), after the build's check (AC1).
- `tests/snapshots/ui_us.json`: "std R" and "std R everything", and the default page (the new sliders' markup). The owner's OK.
- `tests/snapshots/legacy_state.json`: **every US hash moves** (the normalized state gains three keys), as in Step 2. Needs the
  owner's OK (N4).
- `golden.js`: unchanged (trial).
- Vitest: 59 US cases in 22 files and four plain-Node checks failed in the trial; most are households picked for another property
  that retire now. They set the switch (H9); the reserve's own cases are rewritten. Root UI scripts: 3 of 52 failed
  (`test_bond_reserve.js` as expected, `test_conversion_schedule.js` and `test_plan_optimizer.js` picked households).

## N1-N6 (owner: recommendations taken, 2026-12-12; N4 legacy_state.json update OK'd)

| # | Question | Recommendation |
|---|---|---|
| N1 | Owned bonds above the reserve's target: count them all as bonds, or only up to the target? (Owner, 2026-12-12, after the Fable review of 973c7ae0: the sliders describe today's bond bucket, so the cap is the target **in today's dollars**, deflated from retirement by `(1 + inflation)^retirementYear`; owned bonds at the cap then earn the bond return, reaching about 1.16x the target at retirement 10 years out and 1.34x at 20 years at the defaults, and the excess is trimmed back to stocks at the first maintained year (bridge bonds above target stay in the bridge until 59 1/2); the slider readout's years use the same unit; plan Task 4a.) | **Up to the target**, the rest modelled as stocks, and the slider line says so. The engine has no bond holding outside the reserve; counting more would need one, and the maintained trim would sell the excess back to stocks at retirement anyway. |
| N2 | A plan retiring later that owns some bonds: buy the rest by today's schedule (nothing until the schedule passes what is owned), or evenly over the years left? | **Today's schedule** (no new ramp code; the owned bonds simply count toward it). "Buy over (years)", on the roadmap, is where a different pace belongs. |
| N3 | Show the sliders with Held, or with no reserve and no bridge? | **No** in both: Held means the whole reserve, and with no reserve and no bridge the sliders do nothing. With a bridge and no reserve, only the brokerage slider. |
| N4 | `legacy_state.json`: every US hash moves (three new keys). OK? | Needs the owner's OK, as in Step 2. |
| N5 | Owned brokerage bonds: bridge first, then the retirement reserve? | **Bridge first** (the bridge can only be brokerage; the retirement reserve can use the other accounts). |
| N6 | The history search with sliders set (Step 6) | When `HISTORY_BOND_SEARCH` is turned on, floor the searched size at the owned amount, so the search cannot drop owned bonds tax-free. Recorded now; built in Step 6. |

## What's left to the builder

- The copy within the facts above; the slider group's layout (mobile width checked).
- Which moved tests are "about the build" and which set the switch, by the rule (the plan lists the trial's failures).
- US badge: the next free number when built (V239 if nothing lands first).
