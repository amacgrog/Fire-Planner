# Bond reserve, Step 3 (PR N1): spend the reserve when stocks are down from their peak (the drawdown trigger)

Status: design, 2026-12-13. Decisions A-N decided by the owner 2026-12-13: the recommendations, as written below. Nothing is built
(the build waits for the owner's go). Plan:
`docs/superpowers/plans/2026-12-13-bond-reserve-step-3-trigger.md`. Roadmap and earlier decisions: Steps 0-1
(`2026-12-10-bond-reserve-steps-0-1-design.md`, O1-O7), Step 2 (`2026-12-12-bond-reserve-step-2-glide-design.md`, G1-G9), Step 4
(`2026-12-12-bond-reserve-step-4-held-now-design.md`, H1-H17, N1-N6). Baseline figures: `docs/reference.md`, "Bond reserve Step 4
(PR A)" (Step 4 as built, US V239, `main` at `ab5f2fc9`).

## Why

In the history runs and Monte Carlo the planner uses a bucket strategy (`withdrawBucket`, `src/shared/core/withdrawals/bucket-order.js`;
the US penalty-aware twin in `src/us/core/withdrawals/strategies.js`). Its one market test is the sign of the year's own stock return
(`yearReturn < 0`, from `stockReturn` at `run-projection.js` ~1896):

- **A down year** (the year's return below 0): spending comes from cash, then the bond reserve, then stocks. No refill, and the
  lifelong reserve is not trimmed.
- **An up year** (0 or above): spending comes from stocks first; then the reserve is refilled from stocks (up to one year of
  spending), the lifelong reserve is trimmed to its target, and a surplus is routed into bonds.

That test has three known faults (bond-model findings S5, roadmap Step 3):

1. **It reads one year, not the market's state.** After a crash the first up year refills the reserve from stocks that are still far
   below their peak, and a small dip spends it. A 1929 retiree's path, in real (after-inflation) terms, with the drawdown from the peak
   since the plan began:

   | Year | 1929 | 1930 | 1931 | 1932 | 1933 | 1934 |
   |---|---|---|---|---|---|---|
   | Stock return | -8.3% | -25.1% | -43.8% | -8.6% | +50.0% | -1.2% |
   | Today's rule | down | down | down | down | **up: sell stocks, refill bonds** | down |
   | Real drawdown at the year's close | 9% | 27% | 55% | 54% | **32%** | 33% |

   (The recommended trigger reads last year's close, decision C: 1933 is tested on 1932's 54%, 1934 on 1933's 32%.)

   In 1933 stocks are still a third below their peak, and today's rule sells them to buy bonds back. The same happens in 1938
   (+29%, still 16% down), 1975-76 (+37%, +24%; 33% and 21% down) and 2003-05 (27%, 21%, 20% down).
2. **It is nominal.** From 1966 to 1981 stocks ended 12 of the 16 years more than 10% below their real peak, but only 6 years were
   negative: in 1970 (+3.6%), 1978 (+6.5%) and
   1979 (+18.5%) stocks were 15-33% below their real peak, and the rule refilled the reserve each time.
3. **It peeks.** The test reads the whole calendar year's return even when the money leaves on January 1 (`'start'` timing) or
   through the year (`'mid'`, the US default): the reserve is spent in a year the household could not yet know was down.

The usual remedy in the bucket-strategy literature, and the roadmap's Step 3, is a drawdown trigger: spend the reserve while stocks
are more than X% below their peak after inflation, and refill it only when they are back within X%. The roadmap's toy model (real
terms, no tax, 30 years, a reserve held from day one) put the trigger at the top of its table: at a 4% draw, today's rules 0.913
success, the trigger alone 0.986, the trigger with a 10-year glide 1.000 and the best worst 10%. Step 3 adds it to the engine and
measures it on the 48 draw households against Step 4 as built.

## Scope

- **US only.** Canada's engine, inputs and default do not change (Canada port: Step 6). Two shared modules change without changing
  Canada: `year-factors.js` gains `getBondDrawdownPct` (Canada inputs have no key, so it reads 0), and `withdrawBucket`
  (`bucket-order.js`) reads an optional `opts.down` that only the US engine passes (absent: today's `yearReturn < 0`).
- **The bucket mode only:** the history runs, Monte Carlo, and a market scenario in its default "bonds first in down years" order.
  The standard projection (fixed returns) and a scenario in "my normal order" do not change (decision F).
- **Not in this step:** sizing on the net draw (Step 5); defaults and the bond search on (Step 6); a market-aware pre-retirement ramp
  (the toy's "ramp in up years only" did not help: 0.899, the same as the plain ramp); the brokerage-to-IRA swap and the brokerage rule after AC6
  (roadmap).

## Goals, non-goals, anti-goals

Goals:
- A new US input, `bondDrawdownPct` (whole percent, 0-50, 0 = off): a bucket year counts as down when stocks, after inflation, are
  more than that far below their highest level since the plan began, as of the end of the previous year.
- With it off, every figure is the same to the bit.
- A measurement on the 48 draw households (and the 24 brokerage-heavy early retirees, for the bridge) that says whether the trigger
  cuts the failed years against Step 4 as built, and at which X.

Non-goals:
- Changing what a down or up year does (the two orders, the refill's cap and sources, the glide's schedule, H11's no-brokerage rule).
  Only which years are down changes.
- The standard projection's withdrawal order.
- Searching the trigger in the history search (decision I).
- A new default (decision B: 0 in this step).

Anti-goals (a failure even if it works):
- **A saved plan changing silently.** Default 0; a save without the key reads 0; the plan fingerprint adds the key only away from 0.
- **The standard projection moving**, at any X, with no market scenario or a scenario in "my normal order". Its figures (the main
  chart, the dashboard, golden, `us.json`'s standard scenarios) are the same to the bit with the trigger set, because the standard
  mode never reads it. Two exceptions, by design: a scenario in the default bucket order runs the bucket mode, so its projection
  moves with X; and an applied history plan goes stale when X is set, so the standard run falls back to the automatic plan (AC2).
- **A look-ahead.** With the trigger on, the year's test reads nothing of the year's own return (decision C); today's peek stays only
  in the off case, which must not move.
- **Year-loop state in the MAGI snapshot.** The market level advances once per year, after the passes (below).

## The design

### The market level and the drawdown

The US engine keeps two run-local numbers (not module state; declared before the year loop, beside `ladder`):

```
mktLevel = 1          the real total-return level of the run's stock series at the start of the year
mktPeak  = 1          the highest mktLevel so far (the plan start counts: 1)
```

After each year's passes, beside `source.endOfYear()` (after the pass loop's `break`, so nothing inside the MAGI passes writes them):

```
mktLevel = mktLevel * (1 + stockReturn) / (1 + inflY)
mktPeak  = max(mktPeak, mktLevel)
```

`stockReturn` is the return the balances grew at (the stub's, in a stub year 0) and `inflY` the year's inflation over the same share
(`yearInflation`, or `stubReturn(yearInflation, share)` in a stub year). Every year source supplies both: the historical source (a
history start year, and each Monte Carlo path, whose block-bootstrapped rows go through the same source), the scenario source
(`scenario-source.js`: a crash, an inflation spell, a replayed history) and the standard source (fixed returns; read by nothing,
below). So the trigger needs no change to any year source, and the roadmap's "the year source tracks the peak" becomes "the engine
tracks it from what the source supplies" (author's call: one place instead of three sources).

**The drawdown is last year's close (decision C).** At the year top, before the passes, a per-year `const`:

```
drawdown = 1 - mktLevel / mktPeak          (the level and the peak at the end of last year)
```

So the year's test reads only what was known on January 1, whatever the withdrawal timing. That is what a retiree sees when deciding
where this year's spending comes from, and it is the simplest rule. Two alternatives were measured and lost (below):
- **The year's own close.** Under `'start'` and `'mid'` timing this is a peek: the spending leaves before the year's return is known.
  Under `'end'` timing it is not a peek, since the draw happens at the close.
- **Under `'mid'` only, the geometric mid-year level** `mktLevel × ((1 + stockReturn) / (1 + inflY))^0.5`. This is the engine's own
  smooth-year model of a mid-year draw.

At X 10, last year's close was better than both at every key, under the default `'mid'` timing and under the measuring
households' `'end'` timing. That includes `'end'`, where nothing peeks, so there the gain is the lag itself, not the absence of a
peek. The claim is narrower than "always":
- Under `'end'` it holds at X 10 and X 15 only. At X 5 the year's close has fewer failed years at `2g0`, `5g0` and `5g5` (637, 625,
  465 against 664, 670, 467). At X 20 it wins at `5g0` (727 against 734).
- Under `'mid'` the year's close was measured at X 10 only.
- With the glide the per-household difference is small (`'end'`, `5g5`: 12 / 3 better / worse against Step 4 at last close, 10 / 2
  at the year's close).

So the case for last year's close rests mostly on principle (no peek at any timing, one rule) and on X 10's figures.

**The lag has a price and a benefit,** one year at each end of a drawdown:
- **The price: the first fall from any peak is drawn stocks first.** That year reads the close before the fall, at or near the
  peak. That is year 0 of every plan, the falls after a peak (1929, 1937, 1973, 2000, 2008, 2022), and a one-year crash in a
  market scenario. The trigger only starts in the year after.
- **The benefit: the first year back within X is still a down year.** The reserve is spent once more and refilled a year later,
  from stocks that have had another year to recover.

The measurement says the benefit outweighs the price in 1928-2025. Why is not proven. One control was run: "last year's close
**or** the year's own return below 0". It catches every first fall, but it also brings back today's spending in small dips within X.
It was worse than last year's close alone (below), so the two effects cannot be separated with these runs. Monte Carlo
(block-bootstrapped paths, so sequences that are not 1928-2025's own) points the same way. Under `'mid'`, X 10, the mean success
of the 48 was higher at last year's close than at the year's close at every key (92.18 / 92.59 / 92.50 / 93.22 / 92.83% against
92.09 / 92.08 / 92.21 / 92.65 / 92.55%), and higher per household in 16-37 households per key against 0-1. The paths are
still drawn from the same history, so this is support, not proof.

Year 0 reads 0 (the plan start is the peak), so the first year of a plan is never down under the trigger: a crash in year 0 is
drawn stocks first. With X > 0 that is the rule's price; it matters only for a household retiring in year 0 whose first year falls
(1929, 1937, 1973, 2000-02 starts): those paths still trigger from year 1.

**The peak starts at the plan start (decision D).** A history start year begins at its own level: a 1930 start does not know 1929.
Monte Carlo paths and scenarios have no "before", so this is the one rule that works for all three. The figures are in real terms
(decision A): the nominal drawdown hides 1966-81 (toy: "a trigger on the nominal drawdown barely helps").

### The test

```
bucketDown = X > 0 ? 1 - mktLevel / mktPeak > X : stockReturn < 0          (X = bondDrawdownPct / 100; bucket mode only)
```

With X = 0 it is today's expression, so the off case is bit-identical by construction; the level updates run only when X > 0 and the
mode is the bucket mode (no cost on the standard projection or with the trigger off: the hot path stays as it is).

`bucketDown` replaces the three reads of the year's return in the bucket mode (`run-projection.js`):

| Site | Today | With the trigger |
|---|---|---|
| The draw order and the refill (`wopts`, ~1896; `withdrawBucket`, `withdrawBucketPenaltyAware`) | `yearReturn < 0`: down order, no refill; else up order, then `refillBondReserve` | `opts.down` (the US passes `bucketDown`): down order, no refill; else up order and refill |
| The lifelong reserve's trim (~1816) | in an up year | when not `bucketDown` |
| The surplus routed into bonds (`surplusBondTarget`, ~1830) | in an up year | when not `bucketDown` |

So while the market is down the reserve and the cash pay the spending first and nothing buys bonds; once stocks are back within X of
their peak, the year is an up year again (stocks first, refill, trim, surplus into bonds). One threshold for both (decision E): the
toy's best rule, and one setting.

**`withdrawBucket` reads `opts.down`.** Today both bucket orders read `yearReturn < 0`. They gain `const down = opts.down === undefined
? yearReturn < 0 : opts.down;` (shared `bucket-order.js` and the US `strategies.js`); Canada passes no `down`, so it is unchanged. The
US engine always passes `down: bucketDown`, which equals `stockReturn < 0` with the trigger off.

### The glide (Step 2) while the market is down: the schedule holds (decision G)

While gliding (`bondGlideYears > 0`) the bucket mode trims every year, down years included (G3), so the glide is a schedule. With the
trigger the trim keeps that rule: a triggered year still moves the excess over the glided target into stocks, then spends from the
cash and the (glided) reserve first. The alternative, pausing the trim while triggered (the toy's form), holds more bonds through a
long drawdown; it measured clearly worse with the glide on (below: 5 years glide 5 at X 10 on last year's close, 603 failed years
paused against 426 keeping the schedule; 17 households worse than Step 4 against 3). The lifelong reserve (glide 0) trims only when not triggered, the
mirror of its refill, as today's up-year rule.

### The bridge, cash and the pre-retirement years

- **Cash.** The down order spends cash first (`BUCKET_DOWN_YEAR_ORDER`: cash, then the bond buckets, then stocks). The trigger
  defines the down year for the whole bucket strategy, so it also decides when cash goes first, with or without a bond reserve
  (decision H). That is why the 48 households' `0g0` figures move a little (below) and why the field is shown and fingerprinted
  without a reserve.
- **The bridge (US, before 59 and a half).** In the bucket mode the bridge's bonds are part of `bondTaxable` and are spent in the down
  order. With the trigger they are spent while stocks are more than X below their peak (including an up year inside a long drawdown,
  1933, 1975) and not in a small dip that leaves stocks within X (1934, -1.2%). The bridge still ends at 59 and a half (`endBridge`)
  and is topped up only by a surplus. That top-up (`routeSurplus`'s `bridgeTarget`) reads no market test today, up or down, and
  the trigger does not gate it (decision M): it buys bridge bonds with income above spending, never by selling stocks, so a
  triggered year can still route a surplus into the bridge. The 48 households have no bridge; the 24 brokerage-heavy early retirees
  (AC6's set) measure it (reported, AC6 below).
- **The standard order's down-year bridge** (`withdrawStandard`'s pre-step, `yearReturn < 0 && bal.bridgeBonds > 0`) is not the
  bucket mode and keeps its test (decision F).
- **Working years.** The bucket mode's surplus routing and withdrawal-year refill run before retirement too, toward the year's
  target (`bondTarget` is not gated by the build window). They read the same test, so the trigger applies there as well. Under
  "Start buying: Now" both are off before retirement anyway (H17, `nowGap`). The build ramp itself (`rotateIntoBondLadder`, the
  Build plan's yearly purchases through the build window) stays market-blind: it buys on its schedule in a triggered year too
  (non-goal; the toy's market-aware ramp did not help).

### What it does not touch

- **H11 (no brokerage sale for a retire-now Build plan's top-up):** unchanged. The trigger says when the refill runs;
  `refillTaxable: !retireNowBuy` still says what it may sell.
- **Held and Build, the bonds owned now, "now" and "before retirement":** unchanged. The level is tracked from year 0 whatever the
  plan; the maintained rules still start after the build window (`year > ladder.rotationEndYear`).
- **The cliff plan and the MAGI iteration:** `bucketDown` is a per-year `const` computed before the passes, read by the passes, and the
  level advances after them: no `scalarSnapshot` entry, no estimate site, no ledger. The plan is computed on the standard run (never
  reads the trigger) or, under a market scenario in the bucket order, on the scenario's bucket run, which does read it (so a scenario
  plan can change with X; the fingerprint covers it).
- **Survivor years:** nothing per person.
- **The standard projection (decision F):** fixed returns have no market path: with the stock return at or above inflation the real
  level only rises (drawdown 0), and below inflation it falls every year, which would make every year "down" and spend the reserve
  first for life. Neither says anything about sequence risk, so the standard mode keeps its own rules at any X.

### What the user sees

- **The field** (`src/us/index.html`, right under "Move the bonds to stocks over", above the bridge): label "Spend bonds first when
  stocks are down (%)", `<small>` "0: any year stocks fall (today's rule)", and an info tip: "History, Monte Carlo and market scenarios (bonds-first order) only. A market counts as down
  when stocks, after inflation, ended last year more than this far below their highest point since your plan began. Then spending comes from cash and the bond reserve first, and the reserve is not
  refilled from stocks until they are back within this distance (the bridge can still take a surplus). In a slump that lasts decades it holds fewer bonds, which costs you if bonds beat stocks all that time (decision N). 0 uses each year's own return, as before: any year stocks fall. The main projection, with
  fixed returns, is not affected." `type="number" min="0" max="50" step="1"`. Shown always (it also governs cash, decision H). The
  final copy is the builder's, within these facts.
- **Copy that says "a year stocks fall" or "up years"**, made conditional on X > 0 (the default keeps every sentence true): the
  `bondYears` tip (`index.html` ~124: "hold it the same way in up-market years"), the bridge tip (~126: "spent first in a down
  year"), the mix-mode note (~249), the historical method note (~402), the history and Monte Carlo chart notes
  (`src/us/ui/charts/chart-view.js` ~80, ~115), the printed report (a row "Down market: stocks X% below their peak" only when X > 0),
  README (~68-74, the feature list), the methods note (`src/shared/partials/methodAssumptions.html:8`), the scenario description
  text (`src/shared/core/inputs/market-scenario-text.js:12`), the scenario card's order toggle label and its order text
  (`src/shared/partials/marketScenarioCard.html:7-8`, "in a year stocks fall"), and `docs/architecture/market-scenarios.md`. The
  shared partials and text are shared with Canada: a US-only clause inserted by the US wiring (or a seam-supplied phrase), as Step 4
  did for the method text (`insertBondBuyMethodClause`), so Canada's DOM and text do not change.
- US badge: the next free number (V240 if nothing lands first).

### The input

- `bondDrawdownPct`: whole percent 0-50; 0 = off (today's rule). Default **0** (decision B).
- `getBondDrawdownPct(inputs)` in `src/shared/core/projection/year-factors.js` beside `getBondGlideYears`: `Math.round`, clamp 0-50;
  not a finite number reads 0 (shared because the Canada port reads it; Canada inputs have no key).
- `normalizeState` (US): the same rounding and clamp, a non-number reads the default (as `bondGlideYears`'s line). `FIELDS` entry
  `{ key: 'bondDrawdownPct', type: 'number', min: 0, max: 50 }` (MCP offers it; `min`/`max` refuse an out-of-range value).
- Plan fingerprint (`src/us/core/cliff-plan/plan-fingerprint.js`, `fingerprintBody`), only when not 0 and with no reserve gate
  (decision H: it moves cash-first years with no bonds), appended after `otherAssets` (the last key appended today but
  `ssLateStartEnabled`, which only the history fingerprint keeps):
  - **The history fingerprint** (`historyPlanFingerprint`, a history plan's `madeFor`) always counts it: the history runs read it, so a
    history plan ranked without the trigger goes stale when it is set, as it must.
  - **The end-value fingerprint** (`planFingerprintJson`, the card's saved plans) counts it only under a market scenario in the bucket
    order (`rest.marketScenario !== undefined && rest.marketScenario.order !== 'standard'`): the end-value plan is computed on the
    standard run, which never reads the trigger, except under such a scenario (the cliff plan then runs on the scenario's bucket run).
    So setting the trigger does not stale a saved plan it cannot change.
  `fingerprintBody` gains the flag it needs (the history caller passes it, as `keepLateStart`).
- `monteCarloSeed`: left out by name (the same seed then runs the same paths, so a difference is the trigger's alone).
- The result caches key on the inputs' JSON (`simulate.js` `resultKey`), so they need nothing.
- Not an estimate, not in the wizard, not in the guidance moves, not searched (decision I).

## The measurement

### Scratch figures (2026-12-13; a patched copy of `src/` in a temp folder, `src/` untouched)

The design above was patched into a copy of `src/` through the scan's patch mechanism (`loadEngine({ patches })`): the level, the
drawdown at the read point, `bucketDown` at the three sites, with switches for the variants. The plain view of
`tests/history_draw_scan.mjs` (each household's automatic plan on every start year, no search) ran on all 48 households at `0g0`,
`2g0`, `2g5`, `5g0`, `5g5`. The run with the trigger off reproduces Step 4's recorded figures exactly at every key (2,985 / 699;
2,960 / 880; 2,993 / 622; 2,905 / 1,396; 3,001 / 482).

**The measuring households as recorded (`withdrawalTiming: 'end'`; lasting of 3,064 / failed years / sum of the medians; the
better / worse counts are per household against Step 4 at the same key, lasting first, then failed years):**

| Variant | `0g0` (cash only) | `2g0` | `2g5` | `5g0` | `5g5` |
|---|---|---|---|---|---|
| Step 4 as built (X 0) | 2,985 / 699 / $535.8M | 2,960 / 880 / $498.3M | 2,993 / 622 / $522.3M | 2,905 / 1,396 / $420.8M | 3,001 / 482 / $490.3M |
| **X 10, last year's close** | 2,988 / 678 / $536.4M (11 / 1) | **2,998 / 592 / $512.2M** (29 / 0) | **3,002 / 530 / $525.0M** (15 / 3) | **2,980 / 638 / $447.8M** (29 / 0) | **3,012 / 426 / $494.9M** (12 / 3) |
| X 5, last year's close | 2,987 / 688 / $536.6M (8 / 2) | 2,988 / 664 / $513.4M (28 / 0) | 2,999 / 580 / $527.0M (13 / 5) | 2,978 / 670 / $454.5M (29 / 0) | 3,007 / 467 / $494.4M (11 / 5) |
| X 15, last year's close | 2,988 / 680 / $532.1M (10 / 1) | 2,996 / 600 / $499.1M (29 / 0) | 3,000 / 541 / $517.8M (15 / 3) | 2,978 / 656 / $437.5M (29 / 0) | 3,010 / 436 / $486.7M (12 / 3) |
| X 10, last close **or** the year's return below 0 | 2,985 / 702 / $537.3M (0 / 2) | 2,986 / 640 / $516.7M (28 / 0) | 2,994 / 606 / $528.4M (9 / 4) | 2,987 / 610 / $461.8M (29 / 0) | 3,006 / 463 / $499.2M (10 / 1) |
| X 20, last year's close | 2,991 / 663 / $532.6M (15 / 0) | 3,002 / 539 / $499.4M (29 / 0) | 3,004 / 523 / $519.7M (17 / 1) | 2,975 / 734 / $434.5M (29 / 0) | 3,012 / 423 / $487.7M (12 / 1) |
| X 5, the year's close | 2,985 / 700 / $535.8M (0 / 1) | 2,985 / 637 / $512.6M (28 / 0) | 2,993 / 609 / $525.8M (9 / 5) | 2,980 / 625 / $454.5M (29 / 0) | 3,006 / 465 / $495.5M (9 / 2) |
| X 10, the year's close | 2,986 / 693 / $535.3M (5 / 1) | 2,991 / 620 / $508.7M (29 / 0) | 2,995 / 596 / $524.2M (13 / 2) | 2,975 / 666 / $442.9M (29 / 0) | 3,006 / 466 / $494.8M (10 / 2) |
| X 15, the year's close | 2,986 / 694 / $532.0M (4 / 1) | 2,989 / 655 / $497.8M (29 / 0) | 2,995 / 601 / $517.1M (13 / 2) | 2,972 / 711 / $432.1M (29 / 0) | 3,007 / 465 / $486.4M (11 / 2) |
| X 20, the year's close | 2,986 / 696 / $532.1M (3 / 2) | 2,997 / 570 / $498.2M (29 / 0) | 2,994 / 599 / $518.4M (12 / 3) | 2,973 / 727 / $429.8M (29 / 0) | 3,009 / 459 / $486.5M (12 / 0) |
| X 10, year's close, "a down year **or** a drawdown" | 2,985 / 700 / $536.3M (0 / 1) | 2,989 / 641 / $511.1M (28 / 0) | 2,993 / 616 / $525.3M (7 / 5) | 2,979 / 643 / $445.4M (29 / 0) | 3,005 / 477 / $494.8M (4 / 3) |
| X 10, year's close, refill only at a new peak | 2,986 / 693 / $535.3M (5 / 1) | 2,987 / 613 / $511.7M (29 / 0) | 2,996 / 590 / $524.9M (13 / 0) | 2,984 / 607 / $447.3M (29 / 0) | 3,006 / 465 / $495.2M (10 / 2) |
| X 10, year's close, glide trim paused while down | as X 10 | as X 10 | 2,993 / 611 / $523.8M (8 / 12) | as X 10 | 2,999 / 569 / $490.6M (6 / 13) |
| X 10, last close, glide trim paused while down | as X 10 | as X 10 | 3,001 / 563 / $524.6M (11 / 9) | as X 10 | 2,994 / 603 / $490.7M (5 / 17) |
| X 20, year's close, glide trim paused while down | as X 20 | as X 20 | 2,994 / 607 / $518.5M (9 / 11) | as X 20 | 3,002 / 560 / $484.6M (9 / 11) |

The households worse at X 10, last year's close: `0g0` 4.5% renter single in 5 (59/63, 30 failed years against 28); `2g5` 4.0% renter
single in 5 (61 / 16 against 62 / 15), 5.0% renter single now (57 / 100 against 57 / 99), 5.0% renter single in 3 (55 / 88 against
56 / 91); `5g5` 3.5%, 4.0% and 4.5% renter singles in 5, one failed year each.

**The same households at the US default timing (`'mid'`, set by the scan on every household; the balances as calibrated):**

| Variant | `0g0` | `2g0` | `2g5` | `5g0` | `5g5` |
|---|---|---|---|---|---|
| Step 4 as built (X 0) | 2,962 / 925 / $514.8M | 2,923 / 1,282 / $470.2M | 2,963 / 917 / $498.2M | 2,835 / 1,942 / $394.1M | 2,965 / 797 / $467.9M |
| **X 10, last year's close** | 2,964 / 903 / $516.1M (12 / 0) | **2,967 / 788 / $494.6M** (32 / 0) | **2,978 / 719 / $506.5M** (25 / 0) | **2,956 / 826 / $432.2M** (36 / 0) | **2,988 / 589 / $477.9M** (20 / 0) |
| X 5, last year's close | 2,963 / 911 / $516.6M (8 / 0) | 2,962 / 869 / $496.2M (32 / 0) | 2,973 / 786 / $508.3M (23 / 0) | 2,953 / 856 / $439.0M (36 / 0) | 2,984 / 636 / $478.0M (20 / 0) |
| X 15, last year's close | 2,964 / 903 / $511.8M (12 / 0) | 2,967 / 789 / $479.5M (32 / 0) | 2,977 / 729 / $496.1M (25 / 0) | 2,951 / 852 / $418.5M (36 / 0) | 2,986 / 599 / $468.3M (19 / 1) |
| X 20, last year's close | 2,964 / 891 / $512.1M (14 / 0) | 2,974 / 724 / $480.6M (32 / 0) | 2,977 / 733 / $498.4M (25 / 0) | 2,944 / 891 / $416.4M (36 / 0) | 2,987 / 596 / $469.3M (20 / 0) |
| X 10, last close **or** the year's return below 0 | 2,962 / 923 / $516.6M (1 / 0) | 2,961 / 904 / $496.0M (32 / 0) | 2,969 / 844 / $507.6M (19 / 2) | 2,951 / 880 / $441.4M (36 / 0) | 2,976 / 678 / $479.5M (18 / 0) |
| X 10, the mid-year level | 2,962 / 921 / $513.0M (3 / 0) | 2,963 / 878 / $484.8M (32 / 0) | 2,967 / 827 / $499.8M (22 / 2) | 2,949 / 893 / $427.8M (36 / 0) | 2,976 / 658 / $470.1M (19 / 1) |
| X 10, the year's close (a peek) | 2,962 / 921 / $514.5M (3 / 0) | 2,957 / 917 / $483.7M (32 / 0) | 2,968 / 864 / $500.4M (21 / 1) | 2,945 / 950 / $418.5M (36 / 0) | 2,973 / 713 / $472.0M (18 / 0) |
| X 20, the mid-year level | 2,964 / 894 / $511.9M (14 / 0) | 2,965 / 816 / $475.2M (32 / 0) | 2,976 / 747 / $495.6M (25 / 0) | 2,934 / 1,027 / $403.8M (36 / 0) | 2,984 / 619 / $467.3M (20 / 0) |

At X 10 on last year's close, by group (`'mid'`): retiring now (16) 1,023 / 369, 1,028 / 257, 1,031 / 265, 1,036 / 180, 1,041 / 164
(Step 4: 1,021 / 387, 1,014 / 429, 1,027 / 347, 995 / 502, 1,032 / 234); retiring later (32) 1,941 / 534, 1,939 / 531, 1,947 / 454,
1,920 / 646, 1,947 / 425 (Step 4: 1,941 / 538, 1,909 / 853, 1,936 / 570, 1,840 / 1,440, 1,933 / 563).

**The standard projection and Monte Carlo** (`'mid'`, each household's automatic plan, Monte Carlo 500 paths, seed 1000 + household
index, the same paths for both): the standard projection's real end value summed is identical in all 48 households at every key
($161.79M, $147.38M, $158.47M, $124.65M, $151.58M), as the design requires. Monte Carlo success, mean of the 48 (Step 4 → X 10, last
year's close; households higher / lower): `0g0` 92.06% → 92.18% (19 / 1); `2g0` 91.17% → 92.59% (43 / 1); `2g5` 92.04% → 92.50% (39 /
2); `5g0` 90.43% → 93.22% (41 / 3); `5g5` 92.40% → 92.83% (35 / 1).

**The stress grid** (synthetic market scenarios through the engine's own scenario source, in the bucket order; each of the 48
households at `'mid'` timing, its automatic plan made without a scenario and applied unchanged; X 0 against X 10 and 20 at last
year's close; the real after-tax end value and the depletion age). The grid crosses:
- a crash at retirement or 5 years in;
- a drop of 20, 35 or 50%;
- a fall over 1 or 3 years;
- a recovery in full in 3 years (fast) or 10 (slow), half in 10, or none of the drop (the plan's return resumes from the bottom, so
  stocks still recover in real terms over about 10-15 years);
- the fall at the plan's inflation, or at 8% with bonds at 0%.

That is 96 crashes, plus four more paths: a double crash (40% over 3 years from retirement, then 45% in one year at +8), and two
**Japan-like** paths (50% in one year at retirement or +5, then 20 years of 0% real stock return: no recovery at all). A second run added, at
retirement and +5: the Japan-like path with bonds at 0% and at +3% real for the 20 years (the plan's bonds are +1.5% real), and a
10-year flat spell that then recovers at the plan's rates; and two more trigger variants, a rolling peak over the last 5 and 10 years.

X 10 against X 0 (runs better / worse by real end value; runs depleted X 0 → X 10; depletion earlier / later; the change in the
sum of real end values):

| Scenarios | `2g0` | `5g0` | `2g5` | `5g5` |
|---|---|---|---|---|
| The 96-crash grid (4,608 runs) | 3,576 / 317; 855 → 710; 15 / 772; +8.0% | 3,547 / 306; 1,028 → 755; 21 / 942; +16.6% | 3,556 / 304; 691 → 661; 7 / 323; +2.5% | 3,601 / 310; 672 → 610; 15 / 316; +3.4% |
| of which 20% over 3 years (768) | 374 / 317; 74 → 76; 15 / 26; +0.2% | 359 / 306; 104 → 104; 21 / 54; +1.7% | 405 / 290; 58 → 59; 7 / 10; +0.1% | 426 / 274; 63 → 66; 15 / 14; +0.7% |
| Double crash (48) | 45 / 0; 6 → 3; +21.4% | 45 / 0; 6 → 3; +33.3% | 45 / 0; 3 → 3; +6.1% | 45 / 0; 3 → 3; +9.5% |
| Japan-like at retirement (48) | 0 / 5; 43 → 44; 16 / 0; **−23.4%** | 0 / 11; 37 → 40; 33 / 0; **−31.5%** | 4 / 0; 44 → 44; 0 / 9; +9.4% | 6 / 2; 40 → 40; 1 / 8; +2.0% |
| Japan-like at +5 (48) | 0 / 12; 36 → 36; 6 / 0; −5.8% | 0 / 16; 30 → 34; 19 / 0; −8.8% | 12 / 0; 36 → 36; 0 / 5; +2.4% | 12 / 0; 36 → 36; 0 / 1; +2.3% |

- **Every loss in the grid is one shape: a shallow, slow fall** (20% over 3 years). The trigger fires only once the fall is nearly
  over (the real drawdown crosses 10% in its second or third year), and from then on it spends the reserve into the recovery. That
  is the lag's price, and it shows as a small net change (+0.1% to +1.7%) with 7-21 earlier depletions per key. Every deeper or
  faster crash is better at X 10, with no run worse (`d35`, `d50`: 0 worse at the lifelong keys).
- **The Japan-like loss is small in years, and set by the bond return.**
  - **The path ruins nearly everyone under any rule.** At `5g0`, 37 of 48 households run out at X 0 and 40 at X 10; with no reserve,
    45. The summed real end value is $2.9M (against $123.6M under the plan's rates). So the −31.5% is $2.91M → $1.99M, held by 11
    owner couples. The 33 earlier depletions total 37 years, about one year each.
  - **It is an allocation effect.** The trigger spends the reserve in the first years and never refills it. Today's rule reads every
    flat year as up (its nominal return is the inflation) and holds a full reserve for life. So the sign depends on whether bonds
    out-earn flat stocks. In the extra cells (`5g0`, X 10, Japan-like at retirement): with bonds at 0% real the trigger *gains*
    (+16.9%, 7 households later, none sooner); at the plan's bonds (+1.5% real) it loses 31.5%; at +3% real it loses 53.0%, with
    37 households sooner by 145 years in total. Decades of bonds beating stocks did happen in Japan, so the risk is real, but its
    size is one assumed number.
  - **A 10-year flat spell that then recovers is a gain** (`5g0` +42.2%, `2g0` +26.7%): the harm needs the slump to last.
  - **The glide makes the difference small, not the outcome good.** With a glide the trigger's Japan-like difference is small and
    mostly positive (`2g5` +2.4% to +13.6%, `5g5` −1.8% to +4.6%) because the glide has sold the reserve whatever the trigger does.
    The lifelong reserve still ends better five years in (`5g0` at X 10, Japan-like at +5: $7.7M against `5g5`'s $4.4M), and with
    the crash at retirement both last about the same (Fable's count: 3.6 extra years over no reserve each).
- **X 20 is worse than X 10 in the grid** at every reserve key (`2g0`: 29 earlier depletions against 15; `5g0`: 49 against 21; the
  summed end value +6.1% against +8.0%, +11.1% against +16.6%). It never fires on a 20% fall, but it fires late on the deeper ones.
  The Japan-like paths are the same at X 20.

**Other countries' history (out of sample).** Source: the Jordà-Schularick-Taylor Macrohistory Database, release R6
(macrohistory.net, consulted 2026-12-13; CC BY-NC-SA 4.0; returns data from Jordà, Knoll, Kuvshinov, Schularick and Taylor, "The
Rate of Return on Everything, 1870-2015", QJE 134(3), 2019). The data file is kept out of the repository and used for measurement
only.

How it was run:
- **The series.** Each country's own equity total return, government bond total return and CPI inflation, in local currency, as a
  local retiree would live them. The yield column is the prior year's long-term rate.
- **The stretches.** Every unbroken stretch of 50 years or more with all four series. Canada and Ireland have none. The war,
  hyperinflation and closure gaps are dropped, not filled.
- **The runs.** 18 stretches: 17 from 15 countries, plus the JST US series as a control (61,632 histories in all, the US included). They went through the same
  history runner in place of `HIST` (a scratch patch), with the 48 households and their automatic plans, X 0 against X 10 at last
  year's close.
- **What it tests.** The households keep their US taxes and benefits, so only the market path changes.

Pooled failed years, X 0 → X 10 (per-stretch households better / worse, summed):

| Timing | `0g0` | `2g0` | `2g5` | `5g0` | `5g5` |
|---|---|---|---|---|---|
| `'mid'` | 127,718 → 127,138 (298/24) | 136,532 → 125,639 (555/50) | 129,155 → 125,551 (531/10) | 142,334 → 124,600 (539/95) | 128,583 → 123,847 (529/21) |
| `'end'` | 121,459 → 121,169 (213/72) | 126,359 → 119,675 (472/91) | 121,616 → 119,602 (426/61) | 129,753 → 117,795 (467/130) | 119,795 → 117,342 (394/84) |

Histories lasting rise at every key under both timings (for example `5g0` `'mid'` 48,311 → 50,050 of 61,632).

**France and Portugal dominate the pooled sums.** Together they hold 47-54% of all failed years at X 0 (in France only 47% of the
histories last). So the pooled table understates the typical effect. Per stretch (`'mid'`, the change in failed years at X 10):

| Key | Pooled | Without France and Portugal | Median stretch | Stretches better / worse |
|---|---|---|---|---|
| `2g0` | −8.0% | −13.9% | −14.4% | 16 / 2 |
| `2g5` | −2.8% | −4.2% | −5.0% | 18 / 0 |
| `5g0` | −12.5% | −20.9% | −22.7% | 16 / 2 |
| `5g5` | −3.7% | −5.7% | −6.3% | 18 / 0 |

Under `'end'`: `2g5` 18 / 0, `5g5` 16 / 2, `2g0` and `5g0` 15 / 3.

- **Turning the trigger on never hurt a gliding reserve at `'mid'`.** At `2g5` and `5g5` failed years fall in all 18 stretches.
  Under `'end'` two `5g5` cells are slightly worse: the UK (3,177 → 3,193; 11 households better, 11 worse) and Germany 1949-2020
  (588 → 589). Postwar Japan improves with the glide (`5g5` 743 → 711 at `'mid'`, none worse). That is against the glide's own
  X 0. **Against no reserve at all** (both at X 10), `5g5` has fewer failed years in only 12 of 18 stretches (`'mid'`; 14 at
  `'end'`): it is worse in France, postwar Japan, the Netherlands, Norway, Spain and the UK, and 2.6% better pooled (123,847 against
  127,138). The three checks below take this up across 13 reserve settings.
- **With a lifelong reserve it fails in three places.** These are the real-data version of the stress grid's Japan-like cells:
  - **Japan 1948-2020:** `2g0` 605 → 656 failed years, `5g0` 436 → 584 at `'mid'`; 21-23 households worse, 1 better.
  - **Portugal 1871-2020:** `2g0` 28,523 → 29,208, `5g0` 28,003 → 29,461 at `'mid'`; 22 and 33 households worse.
  - **Sweden 1871-2020 at `5g0`:** 10,759 → 10,733 at `'mid'` (21 better, 25 worse), and 10,073 → 10,510 at `'end'` (33 worse).
  - Germany 1949-2020 at `2g0` under `'end'` is slightly worse (691 → 699).

  Everywhere else the lifelong reserve gains the most, as in the US: Spain `5g0` 10,774 → 7,115; Switzerland 3,384 → 1,946;
  Australia 1,569 → 376.

  This is mostly the "fewer bonds" effect, visible in the data:
  - **The three losses are where bonds were worth holding.** At X 0, `5g0` is the best of the five keys in exactly those three
    stretches. Elsewhere `5g0` at X 0 is far worse than no reserve: Australia +1,252 failed years, the UK +2,353, Spain +3,365.
  - **The trigger pulls every key toward the no-reserve result.** France at X 10 across the five keys: 36,271 / 36,199 / 36,268 /
    36,341 / 36,383. So much of the lifelong reserve's "gain" is bond drag removed, and its "loss" is bond benefit removed.
  - **Lifelong with the trigger still beats the glide with the trigger in two of the three:** postwar Japan 584 against 711,
    Sweden 10,733 against 11,103. Only Portugal reverses (29,461 against 28,886). Pooled at X 10 the two are within 0.6% (124,600
    against 123,847). `5g0` is the best key in 7 stretches, `5g5` in 5.
  - **Portugal is probably Japan's case** (a hypothesis, not checked): after the 1974 revolution its equities lost most of their
    real value for decades. The peak since the plan start is never regained, so the reserve is spent once and never refilled.
- **The US control agrees with the main measurement.** The JST US series (1872-2020, a broader index than the S&P 500): `5g0`
  2,451 → 869, `5g5` 828 → 652 at `'mid'`.
- **What it cannot show.** These are 16 of today's rich economies, so it is survivorship-biased: no Russia, China or Argentina, and
  the dropped war years hide the worst losses. It is measured at X 10 only, so it supports the rule, not the exact X. Overlapping
  start years again make the independent bad eras few, though there are many more than in the US alone.

**Fewer bonds against timing (the three checks).** Does the trigger help because it times the reserve's use, or only because it
leaves the household holding fewer bonds? Measured by re-running US history (both timings) and the 18 stretches (`'mid'`) with
13 settings, 1, 2, 3 and 5 years at glides of 0, 3 and 5 plus no reserve, at X 0 and X 10. Two counters were added per run:
- the share of retired years in the down state;
- the average bond share of the investable portfolio over retired years (year-end).

1. **The down state.** It is set by the market alone, so it is the same at every setting. Today's rule (a negative year) marks
   23% of retired years in US history and 29% in the countries. X 10 marks 40% and 48%, about half of all retired years abroad.
   The trigger holds the reserve back far more often than the rule it replaces.
2. **The bond holding.** The trigger cuts the lifelong reserve's average bond share by about a third: `5g0` 15.8% → 10.8% (US
   `'end'`) and 20.7% → 12.7% (countries). A glided reserve is spent in the first years whatever the trigger does, so its average
   over retirement barely moves (`5g5` 1.7% → 1.6%, 1.9% → 1.7%).
3. **At equal bond holdings, the trigger still wins.** It is not only fewer bonds. Failed years, X 10 against an X 0 setting with
   about the same average bond share:

| Set | Trigger on (X 10) | Trigger off (X 0), similar bonds | Change |
|---|---|---|---|
| US `'end'` | `5g0` 10.8% bonds: 638 | `3g0` 8.7%: 987 | −35% |
| US `'end'` | `5g5` 1.6%: 426 | `5g5` 1.7%: 482 | −12% |
| US `'mid'` | `5g0` 11.1%: 826 | `3g0` 9.3%: 1,433 | −42% |
| US `'mid'` | `5g5` 1.6%: 589 | `5g5` 1.7%: 797 | −26% |
| Countries | `5g0` 12.7%: 124,600 | `3g0` 12.7%: 137,730 | −9.5% |
| Countries | `5g5` 1.7%: 123,847 | `5g5` 1.9%: 128,583 | −3.7% |

   Without the trigger a smaller lifelong reserve does not close the gap: US `'end'` `1g0` (2.7% bonds) loses 800 years against
   no reserve's 699. So the lifelong reserve's gain is mostly timing, not bond drag removed. The review's reading ("most of the
   gain is bond drag removed") does not hold at equal holdings; it holds only for the France-style flattening of the totals.
4. **Against no reserve** (failed years against `0g0` at X 0; median stretch and stretches better / worse for the countries):

| Setting | US `'end'` | US `'mid'` | Countries pooled | Countries median, stretches |
|---|---|---|---|---|
| no reserve, trigger on (cash only) | −3.0% | −2.4% | −0.5% | −0.8%, 18 / 0 |
| `1g5` X 10 | −17.2% | −13.9% | −1.4% | −3.4%, 16 / 1 |
| `2g5` X 10 | −24.2% | −22.3% | −1.7% | −5.1%, 16 / 2 |
| `5g3` X 10 | −36.3% | −31.8% | −2.9% | −7.7%, 12 / 6 |
| `5g5` X 10 | −39.1% | −36.3% | −3.0% | −7.7%, 12 / 6 |
| `5g0` X 10 | −8.7% | −10.7% | −2.4% | −0.3%, 10 / 8 |
| `5g5` X 0 (today) | −31.0% | −13.8% | +0.7% | +0.6%, 9 / 9 |
| `5g0` X 0 (today) | +99.7% | +109.9% | +11.4% | +21.6%, 4 / 14 |

   - **Out of sample, no reserve without the trigger beats holding none.** Every setting at X 0 is level or worse pooled, from
     +0.2% (`3g3`) to +11.4% (`5g0`). With the trigger, every setting beats holding none, pooled and in most stretches.
   - **The size of the reserve is a trade.** A 5-year glide gives the largest typical gain (median −7.7%) but loses in 6 of 18
     stretches. A 1-2-year glide gains less (−3 to −5%) but almost never loses (16 of 17-18).
   - **The glide length (3 against 5) hardly matters:** `5g3` against `5g5` is 445 against 426 (US `'end'`), 631 against 589
     (`'mid'`), and 123,975 against 123,847 (countries).
   - **With the trigger, a lifelong reserve is level across its sizes** (US `'end'` `1g0` 590, `2g0` 592, `3g0` 590, `5g0` 638),
     and is beaten by any glide of 2 years or more.

**Reading.**
- **The trigger is the largest single gain of the series for the lifelong reserve.** At 2 and 5 years lifelong it removes a third to
  more than half of the failed years (`'end'`: 880 → 592, 1,396 → 638; `'mid'`: 1,282 → 788, 1,942 → 826), with no household worse
  at any X or read point measured, and raises the medians (the reserve is refilled less often at a low).
- **With the glide it adds less but still clearly**, on last year's close: `2g5` 622 → 530, `5g5` 482 → 426 (`'end'`); 917 → 719, 797
  → 589 (`'mid'`). On the year's close it adds little (596, 466) and a few households lose a lasting history.
- **Against no reserve** (the question Step 6 asks): at `'mid'` with X 10 the 5-year reserve gliding over 5 years has 24 more
  histories lasting and 314 fewer failed years than no reserve with the trigger (2,988 / 589 against 2,964 / 903); better in 19 of 48
  households, worse in 5 (Step 4, both at X 0: 16 better, 9 worse). The `0g0` row moves only through cash.
- **The read point matters at X 10.** Last year's close beats the year's own close at every key under both timings, and the mid-year
  level sits between. At other X the read point is mixed (see "The drawdown is last year's close" above).
- **X 10 is the robust choice (at last year's close).** Per household, each X against X 10 (better / worse, at `0g0`, `2g0`, `2g5`,
  `5g0`, `5g5`):

  | X | `'end'` | `'mid'` |
  |---|---|---|
  | 5 | 0/9, 2/21, 2/16, 6/13, 0/14 | 0/8, 2/23, 1/21, 7/16, 1/17 |
  | 15 | 0/2, 1/6, 0/7, 0/11, 0/6 | 0/0, 4/5, 0/6, 1/12, 1/5 |
  | 20 | 8/0, 21/0, 5/1, 1/22, 4/2 | 7/0, 25/0, 0/7, 2/16, 2/6 |

  - X 5 and X 15 lose to X 10 nearly everywhere.
  - X 20 is the real alternative. It has fewer failed years than X 10 at 4 of 5 keys under `'end'` (663, 539, 523, 423 against
    678, 592, 530, 426) and at `0g0` and `2g0` under `'mid'` (891, 724 against 903, 788).
  - But X 20 is clearly worse with the 5-year lifelong reserve (`5g0`: 734 against 638 under `'end'`, 22 households worse; 891
    against 826 under `'mid'`, 16 worse) and worse with the glide under `'mid'`.
  - X 20's medians are lower at every key under both timings.
  - X 15 is worse than both, so the response to X is not smooth: read the choice as "about 10", not as an optimum. The toy's 10%
    agrees.
- **Catching the first fall does not pay.** "Last close or the year's return below 0" (X 10, `'end'`) has more failed years than
  last close alone at 4 of 5 keys (702, 640, 606, 463 against 678, 592, 530, 426). It is better only at `5g0` (610 against 638),
  and it has fewer histories lasting at `2g0`, `2g5` and `5g5`. It has higher medians. Under `'mid'` it is worse at every key
  (923, 904, 844, 880, 678 against 903, 788, 719, 826, 589), and worse than last close alone in 12-21 households per key. At X 20 it is weaker still (924, 905, 858, 882, 690).
- **Pausing the glide's trim while down is worse** at every X and read point (more failed years, up to 17 households worse than Step
  4). **"A down year or a drawdown"** is weaker than the drawdown alone. **Refilling only at a new peak** (a second rule), measured
  at the year's close only, had fewer failed years than the single threshold at 4 of 5 keys (613, 590, 607, 465 against 620, 596,
  666, 466) and fewer histories lasting at `2g0` (2,987 against 2,991). Its `5g0` figure (607) beats the recommended rule's 638.
  New-peak refill combined with last year's close is unmeasured (decision E).
- **Refilling only at a new peak, at last year's close** (decision E's extra cell, X 10): `'end'` 678 / 615 / 549 / 607 / 430 failed
  years (`0g0` to `5g5`) against the single threshold's 678 / 592 / 530 / 638 / 426; `'mid'` 903 / 824 / 755 / 799 / 597 against 903 /
  788 / 719 / 826 / 589. It is better only at `5g0`, and worse in 12-16 households at `2g0` and 10-16 at `2g5`. So the single
  threshold stands.
- **Part of the lifelong reserve's gain may be holding fewer bonds, not timing.** In long real drawdowns (1966-81, 2000-12) the
  triggered reserve is not refilled for years. The gain is largest where the reserve is largest (`5g0`), and X 20, which leaves
  the down state sooner and so refills more, is worse there. No control measured the average bond holding or a smaller reserve
  without the trigger. This matters for Step 6's reading (default and size), not for this build.
- **Monte Carlo at other chunk lengths agrees with history.** The product's Monte Carlo stitches 5-year chunks of 1928-2025, which
  cut the long drawdowns the trigger is about. Measured at other lengths (scratch; `'mid'`, 500 paths, seed 1000 + household index;
  "random" is a stationary bootstrap, chunk lengths drawn with a mean of 10 years, wrapping 2025 to 1928). Mean success of the 48,
  X 0 → X 10 (households higher / lower at X 10):

  | Chunks | `0g0` | `2g0` | `2g5` | `5g0` | `5g5` |
  |---|---|---|---|---|---|
  | 5 years (the product) | 92.06 → 92.18% (19/1) | 91.17 → 92.59% (43/1) | 92.04 → 92.50% (39/2) | 90.43 → 93.22% (41/3) | 92.40 → 92.83% (35/1) |
  | 10 years | 92.98 → 93.03% (13/1) | 91.93 → 93.50% (38/2) | 92.95 → 93.50% (36/1) | 90.32 → 93.20% (36/3) | 93.12 → 93.71% (33/1) |
  | 15 years | 93.56 → 93.66% (18/0) | 92.43 → 94.09% (38/0) | 93.54 → 94.08% (34/1) | 90.50 → 93.99% (37/0) | 93.77 → 94.40% (34/1) |
  | 20 years | 95.17 → 95.26% (14/1) | 94.00 → 95.58% (36/0) | 95.23 → 95.68% (28/0) | 91.85 → 95.39% (36/0) | 95.45 → 95.98% (26/1) |
  | random, mean 10 | 93.29 → 93.35% (11/2) | 92.32 → 93.82% (44/0) | 93.34 → 93.74% (33/2) | 90.72 → 93.92% (43/1) | 93.48 → 94.08% (37/0) |

  - The trigger raises success at every reserve key and every chunk length, with 0-3 households lower.
  - Only the 5-year chunks rank `5g0` above `5g5` at X 10 by the mean. From 10 years up the 5-year glide ranks above the 5-year
    lifelong reserve, as in history, also per household (`5g5` against `5g0`: 23 / 11, 24 / 6, 22 / 5 at 10, 15 and 20 years). With
    random lengths it is a tie (20 / 20 households; 94.08% against 93.92%). At 2 years of reserve the lifelong reserve is level or
    ahead (`2g5` against `2g0`: 10 / 18 at 10 years, 12 / 14 at 15, 10 / 22 with random lengths; 16 / 10 only at 20).
  - Every figure rises with the chunk length (longer chunks repeat more of the real record, whose 30-year windows mostly succeed),
    so compare within a row, not across rows.
  - The 5-year rolling peak is worse here too (5-year chunks, X 10: `2g0` 92.46% against 92.59%, 21 households lower; `5g0` 92.92%
    against 93.22%, 24 lower).
  - It is still the US record resampled: support, not an out-of-sample test. The product's Monte Carlo stays at 5-year chunks; a
    switch to random lengths (mean about 10) is a separate proposal after Step 6 (every user's Monte Carlo figure and the snapshots
    would move once).
- **The sample is small.** About 64 overlapping start years over 48 households hold only a few independent bad eras (1929-32,
  1937, 1966-81, 2000-09). Rankings between neighbouring variants (X 10 against 20, the read points at X 5) are within that noise.
- **Not measured here:** the bridge (none of the 48 has one; AC6 measures it), Monte Carlo and other countries at X 5 and 20, and the
  search's response (reported by the build).
- **Out of sample, turning the trigger on never hurt a gliding reserve (`'mid'`) and can hurt a lifelong one.** That makes the
  trigger with the glide the no-regret default for Step 6. It does not show that the glide is the better reserve under the
  trigger: lifelong and glide are within 0.6% pooled, and lifelong wins in postwar Japan and Sweden.
- **"Fewer bonds" against timing is answered: the trigger's gain is timing.** At equal average bond holdings, X 10 beats X 0 by
  12-42% in US history and 4-10% in the countries (the three checks). Out of sample the reserve only pays with the trigger: without
  it every setting is level with or worse than holding none, and with it every setting is better. For Step 6 this argues for
  defaulting the trigger together with any reserve, and puts the open choice on the reserve's size: a 5-year glide gains most
  (median stretch −7.7%) and loses in 6 of 18 stretches, while a 1-2-year glide gains less and almost never loses.
- **X 5 and 20 out of sample are low value.** They would only decide 10 against 20, and only for the lifelong reserve; with the
  glide the two are near-equal. Monte Carlo resamples the US record, where 10 against 20 is within noise. Run the countries at X 20
  (about 25 minutes) only if Step 6's choice between 10 and 20 is live.
- **The stress grid supports X 10.** The trigger helps in every crash that is deep or fast, costs a little in a shallow slow fall,
  and with a lifelong reserve loses in a market that stays flat for decades *while bonds beat stocks* (about a year of depletion on
  a path where nearly every household fails anyway). It does not argue for tying the trigger to the glide: Step 6 chooses glide
  against lifelong on history, chunk-length Monte Carlo and other countries.
- **A rolling peak does not pay.** "Below their high of the last N years" instead of the peak since the plan start:
  - **5 years:** it cuts the Japan-like loss at `5g0` (−31.5% → −10.6%, 33 households sooner → 11) but costs everywhere else: the
    grid at `5g0` (+16.6% → +13.8%; 808 depleted runs against 755) and history at `5g0` (`'end'` 638 → 718 failed years, `'mid'` 826
    → 898; 19-20 households worse than the plan-start peak). The other keys are unchanged or within a few households.
  - **10 years:** identical to the plan-start peak in history at every key and both timings; it softens the Japan-like loss only
    partly (−31.5% → −24.6%).
  So decision D keeps the peak since the plan start.

## Acceptance criteria (measured on the build)

The scan gains a trigger axis (`--trigger 0,10,20`: keys `<by>g<gl>t<X>`, `0g0t<X>` included because cash moves), a `--timing
mid` option (every household's `withdrawalTiming`, decision K) and, with `--std-mc`, the standard end value and Monte Carlo per key.
Base `main` (Step 4 as built), head the branch; then `--compare`.

- **AC1, nothing moves when off.** With `bondDrawdownPct` 0: `golden.js`, `tests/snapshots/us.json`, every engine-figure Vitest suite
  (none edited) and the scan's plain figures at every key identical to the base. The planned baseline moves: `legacy_state.json`
  (every US hash: the normalized state gains a key) and `ui_us.json` (the new field, the MCP schema), with the owner's OK.
- **AC2, the standard projection never moves.** With the trigger set (X 10 and 20), the standard run of every `us.json` scenario
  equals the trigger-off run to the bit (a scan of the snapshot scenarios with the key patched in, run by the plan's Task 2), and a
  Vitest case covers a household whose return is below inflation (where a standard-mode trigger would fire every year). **The one
  exception, by design:** with an applied history plan (`storedPlan.kind` history), setting the trigger changes the history
  fingerprint, and `computeCliffPlan` drops a stale history plan (`run-projection.js` ~4380, `plan-search.js` ~121). The standard run
  then uses the automatic plan, as it does after any other change the history plan was not ranked for. A Vitest case pins this: with
  a stored history plan, X 10 makes it stale, and the standard rows equal those of the same state with no stored plan.
- **AC3, the governing check: the scratch reproduced.** At X 10 with the read point (C) and the trim rule (G) the owner picks
  (recommended: last year's close, the schedule kept), the build's plain figures at `'end'` equal the scratch row above for all 48 at
  every key (2,988 / 678; 2,998 / 592; 3,002 / 530; 2,980 / 638; 3,012 / 426), and the `'mid'` run equals its row (2,964 / 903; 2,967 /
  788; 2,978 / 719; 2,956 / 826; 2,988 / 589). The sums, the medians and the per-household better / worse counts against Step 4 in the
  tables above must all match (the per-household scratch JSONs are outside the repository; matching sums and counts are the check).
  A difference is explained in the PR (the scratch is the design; a difference means one of them is not).
- **AC4, the floor if AC3 misses** (against Step 4 as built, all 48, at X 10, both timings): at `2g0` and `5g0` (the lifelong reserve)
  failed years lower by at least the material margin (O3: max(1, 3%)), histories lasting not lower, and no household worse; at `2g5`
  and `5g5` histories lasting not lower and failed years lower by at least the margin in total. At `0g0` (cash only) reported.
- **AC5, end value (the brief's second measure).** The sum of the history medians at each key at least Step 4's (the scratch: higher
  at every key, both timings, at X 10), per household reported; the standard end value unchanged (AC2); Monte Carlo success under
  `'mid'` (500 paths, seed 1000 + household index, the same paths for base and head): the mean of the 48 at X 10 not lower than Step
  4's mean at the same key, at each of `2g0`, `2g5`, `5g0`, `5g5`; `0g0` and the per-household counts reported.
- **AC6, the bridge (reported).** The 24 brokerage-heavy early retirees (`--set early-brokerage --variant V1`, bridge 0, 3 and 5 years,
  glide 5) with the trigger off and at the chosen X: lasting, failed years, medians, the standard end value (unchanged). Not a
  criterion: the bridge's evidence rests on 3-4 households (Step 4, AC6).
- **AC7, the rules, exactly** (Vitest, hand-computed): the level and drawdown on a hand-made row path (real: with inflation), read as
  last year's close at every timing, year 0 never down, the peak from the plan start, a stub first year (the level advances by the
  stub's return and inflation); the first fall from a peak drawn stocks first (the lag, below); an up year inside a drawdown
  spends cash and bonds first and refills nothing; a down year within X draws stocks first and refills; the lifelong trim skips a
  triggered year, the glide's trim does not; the surplus is not routed into bonds while triggered; a scenario crash triggers until the
  recovery is within X; X 0 equals today's rule (`toStrictEqual` on the rows of a history run).

- **AC8, market scenarios (reported).** The stress grid above, re-run on the build at X 0 and X 10 (its sums and counts equal the
  scratch's, as AC3), and the `us.json` scenarios in the bucket order: the end value and the depletion age at X 0 against X 10. Expected, because of the lag: the crash year draws stocks first, and the reserve is spent during the recovery. The
  scenario card's order copy says so when X > 0. Not a criterion.

If AC3 and AC4 both fail, the builder stops and reports to the owner with the figures; nothing is tuned to pass.

## Owner decisions (lettered; decided 2026-12-13: the owner took every recommendation, in bold)

| # | Question | Decision |
|---|---|---|
| A | What makes a year "down": the real drawdown from the peak, the nominal drawdown, today's down year, or either of a down year and a drawdown? | **The real drawdown alone.** The nominal one hides 1966-81 (toy); "either" measured weaker than the drawdown alone at both read points (at last year's close, X 10, `'end'`: more failed years at 4 of 5 keys, `2g5` 606 against 530, `5g5` 463 against 426; better only at `5g0`). It would catch the first fall from a peak (the lag's price), but it also brings back spending bonds in small dips. |
| B | The default, and do saved plans move? | **Default 0 (off): nothing moves**, as G4 (an applied history plan goes stale only when the user sets X, AC2). Step 6 sets a default (the measurement points to about 10; X 20 is the one close alternative, better at some keys and clearly worse at `5g0`) with the other bond defaults, after Step 5. The build measures AC3 at X 10. "About 10" is an in-sample pick (X 15 loses to both 10 and 20; Monte Carlo was run at X 10 only): Before it sets a default, Step 6 measures Monte Carlo and other countries' history at X 5 and 20 (both are measured at X 10 only), and a smaller reserve without the trigger. |
| C | When is the drawdown read: last year's close (whatever the timing), the year's own close (today's peek), or by the withdrawal timing (the mid-year level under `'mid'`)? | **Last year's close.** No peek at any timing; the simplest. Measured best at every key under both timings at X 10 (`'mid'`, `5g5`: 589 failed years against 658 at the mid-year level and 713 at the year's close; Monte Carlo higher in 16-37 households per key). Mixed at other X under `'end'` (X 5: the year's close wins 3 keys). Its price: the first fall from a peak is drawn from stocks first (most visible in a one-crash scenario, AC8). |
| D | Where does the peak start: the plan start, or the history before the start year? | **The plan start.** Monte Carlo and the scenarios have no "before"; one rule for all. The cost: year 0 is never down under the trigger, and a user who retires part-way through a real drawdown starts at "the peak" (a "stocks are now N% below their peak" input could seed it later; not in this step). A rolling peak (the high of the last 5 or 10 years) was measured and does not pay (the Reading section): 5 years costs history at `5g0` (638 → 718 failed years); 10 years equals the plan-start peak in history. |
| E | Refill at the same threshold, or only once stocks reach a new peak (a second rule)? | **The same threshold** (one setting, the toy's rule). Measured at last year's close (X 10), the new-peak refill is better only at `5g0` (`'end'` 607 against 638 failed years; `'mid'` 799 against 826) and worse at `2g0`, `2g5` and `5g5` under both timings (`'mid'` `2g0` 824 against 788, 16 households worse). At the year's close it had looked better at 4 of 5 keys: the read point changes the answer. |
| F | The standard projection and a scenario in "my normal order": read the trigger too? | **No.** Fixed returns have no market path (below inflation every year would be "down"); the standard order is the order the user chose instead of "bonds first in down years". The standard projection stays bit-identical at any X. |
| G | While gliding, does a down year still move the glide's step into stocks (G3), or pause it? | **Keep the schedule (G3).** Pausing was worse at every X and read point (at X 10, last year's close, `5g5`: 603 failed years paused against 426; 17 households worse than Step 4). |
| H | Does cash follow the trigger (the down order spends cash first)? | **Yes:** one meaning of a down year for the whole bucket strategy. So the field is shown, and fingerprinted, without a reserve. The alternative needs a second pair of orders. |
| I | Search the trigger in the (switched-off) history search now? | **No.** Step 6 decides between a default and a searched value once Step 5 has changed the reserve again; a third coordinate costs budget. |
| J | The field: whole percent 0-50, shown always under the bond settings? | **Yes.** The deepest real drawdown in the 1928-2025 data is 55% (1928-31 start years to 1931); above 50% only those start years would ever trigger, so 50 is a sensible top. **Caveat:** the field is not continuous at 0. X 1 is not "nearly off" but the new rule (real, peak-based, lagged), while 0 is today's own-year test. The copy says so (the `<small>` and the tip's "0 uses each year's own return, as before"); a checkbox plus a number is the alternative if the owner prefers. |
| K | The measuring households pin `'end'` timing, but the US default is `'mid'`: which run governs? | **Both, under AC3:** the build reproduces the scratch row at each timing. `'end'` is the record comparable with every earlier step; `'mid'` is what a user gets by default, and Monte Carlo (AC5) is measured there. The households are not re-calibrated. |
| L | Baselines: `legacy_state.json` (every US hash: a new key) and `ui_us.json` (the field, the MCP schema). | **OK asked for with the go**, as Steps 2 and 4. `us.json` and golden must not move. |
| M | The bridge's surplus top-up (`routeSurplus`'s `bridgeTarget`, ungated today) and the Build plan's ramp: gate them by the trigger too? | **No.** The top-up spends income above spending, never a stock sale, and gating it leaves a bridge short just before it is needed; the ramp is a schedule (the toy's market-aware ramp did not help). AC6 reports the bridge either way. |
| N | The trigger with a lifelong reserve (no glide): allow it, or allow the trigger only with a glide? | **Allow it (opt-in, default 0).** In history the lifelong reserve gains the most (`5g0` 1,396 → 638 failed years at `'end'`). Its risk is a slump of decades while bonds beat stocks. In postwar Japan 96% of histories last, yet the trigger raises the lifelong reserve's failed years 436 → 584 (`'mid'`, +34%; `'end'` 375 → 564, +50%), with 21-22 of 48 households worse; Portugal and Sweden (at `5g0`) also lose. The trigger never hurt a gliding reserve at `'mid'` in any of the 18 stretches. So Step 6 defaults the trigger only together with the glide, on no-regret grounds (lifelong with the trigger still beats the glide with the trigger in postwar Japan and Sweden). The field stays open to a lifelong reserve, and the tip says what the trigger costs in a long slump. |

## What's left to the builder

- The exact copy of the label, descriptor, tip and report row, within the facts above; how the US-only clause enters the shared
  scenario card.
- The scan's output format for the trigger axis.
- US badge: the next free number when built (V240 if nothing lands first).
