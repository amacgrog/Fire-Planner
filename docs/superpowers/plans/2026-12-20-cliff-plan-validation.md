# Cliff plan validation (US): plan

Owner request 2026-12-20: validate the cliff plan from inside FP plus outside benchmarks, in four tests (below). This is a
validation, not a feature: it adds two Vitest files, one measuring script and one report. **No `src/` change.** A defect found
is reported in the report (and to the owner), not fixed here (CLAUDE.md, Vitest rule 7). No version badge bump (no user-facing
change).

Branch: `claude/cliff-plan-validation-affb8a` (worktree), off `main` at `3752b1e2`.

Revision 2 (2026-12-20): after the Opus plan review. Changes: test 1's assertion follows the plan's real ranking and tolerance;
the naive fill runs on a patched copy of `src/` in the script (report only); "guard off" is pinned to `planMode 'off'` with the
guard on; test 2 is reframed (a stay-under year changes the draws, not a conversion) and reads `plan.intents` and `plan.conv`;
the measuring script moves to `tests/*.mjs` on `tests/helpers/engine-node.mjs`; the penalty check is a regression pin, not a
guarantee; the tolerance figure in test 3 is corrected; the households take the scan grid's pins.

## Facts this plan rests on (checked 2026-12-20, confirmed by the review)

- **The ACA credit** is `acaExpectedPct` / `acaNetCost` (`src/us/core/healthcare/aca.js`). `acaEnhanced` defaults to `false`
  (`src/us/core/inputs/defaults.js:165`): current law, with the 400% cliff. `REGULAR_PTS` equals Rev. Proc. 2025-25 section 3.01
  (2026 table, read from the IRS PDF on 2026-12-20): under 133% 2.10%; 133-150% 3.14 to 4.19; 150-200% 4.19 to 6.60; 200-250%
  6.60 to 8.44; 250-300% 8.44 to 9.96; 300-400% 9.96. The poverty line is the 2025 HHS guideline (15,650 + 5,500 a person, 48
  states), the one a 2026 return uses (the Form 8962 instructions use the prior year's: "For 2020, the 2019 federal poverty lines
  are used"). `ptcFloor` is 1.0 (`medicaid-rules.js:24`); `medicaidLimit('tx')` is 0, `medicaidLimit('ma')` 1.38.
- **Form 8962's method** (2020 instructions, pages 8-9, the last non-enhanced year with published instructions): line 5 is the
  ratio times 100 with the decimals dropped (0.9984 gives 99, 1.8565 gives 185, 3.997 gives 399; over 400% gives 401); line 7 is
  a Table 2 lookup at that whole percent, four decimals (each entry the band's linear interpolation, e.g. 175 gives 0.0531 from
  4.12 + 2.37 x 25/50 = 5.305); line 8a is line 3 x line 7 rounded to the dollar. FP interpolates on the exact ratio, no
  truncation, no rounding. Test 3 measures the difference.
- **FP's objective** (`US_OBJECTIVES.endValue` = `afterTaxEndValueUS`, `src/us/core/cliff-plan/solver.js:610`) takes the tax still
  owed off the end traditional balance: `endTaxUS` (:602) prices it as ten equal years of extra income on top of the last year's.
  So FP does not rank on pre-tax totals. It is FP's own pricing, so test 1 also scores with flat rates as an outside measure.
- **How the plan ranks** (`planCandidateBetter` / `bracketCandidateBetter`, solver.js:157-185): later depletion first, then a later
  first home-equity draw, then the score. A bracket replaces the kept one only if it wins by more than `max($1, 0.1% of score)`
  (:184, `keptBracketOf` :252); the no-conversion candidate is a planned conversions-off plan kept by the same rule
  (run-projection.js:4274-4291). The conversion start search is "not covered by construction" (run-projection.js:4167).
- **FP's plain fill is ACA- and IRMAA-aware.** `conversionMagiCeiling` (`src/us/core/withdrawals/roth-conversion.js:141-277`)
  caps a plain conversion at the 400% line while the pre-conversion MAGI is at or under it (:244-252), and from 63 keeps MAGI inside
  the current IRMAA tier. No switch or override removes it; `rothAmountByAge` (:292-297) lifts the cap for a mapped age but needs
  amounts from elsewhere. So a naive fill needs a patched copy of `src/` (`loadEngine({ patches })`, `tests/helpers/engine-node.mjs`:
  the ACA conditions at :197 and :244, the IRMAA ones at :208, :218, :256-259; the implementer confirms the lines).
- **Guard and modes.** "Fixed strategy" means `cliffGuardEnabled: true` and `planMode 'off'` (the plan's own baseline).
  `cliffGuardEnabled: false` is different: it turns on the brake (run-projection.js:200, :1357), never used here.
- **Rule checks.** `row.earlyPenalty` (run-projection.js:3452) is every 10% penalty, the Roth conversion recapture included (the
  Roth ledger, `src/us/core/accounts/roth-ledger.js`, charges 10% on a conversion dollar drawn inside its own 5 years before 59.5).
  The plan prices penalties into its score, so a penalty that pays may be accepted: no penalty rule is guaranteed.

## Sample households (fictional; never the owner's figures: public repo)

Households 1-3 are `GAP_CASES` (`tests/unit/helpers/scan-grid.mjs`) with `patch(90, 90)` (both to 90; one person: A to 90), which
pins `withdrawalTiming 'end'`, `bondYears 5`, the pre-step-6 bond fields and a conversion window to 74:

1. `early ACA single (TX)` (55, ACA, 1.2M traditional).
2. `couple 58, trad-heavy, ACA (NY)` (ACA, 2.0M traditional).
3. `couple 62, IRMAA (CA)` (IRMAA lines from 63; no ACA): the one household where IRMAA, not the cliff, is the line.
4. **New, `couple 57, ACA (MA)`**, built the same way as a `GAP_CASES` entry (same pins): both 57 and retired, `stateTax 'ma'`,
   `acaEnabled: true`, spending 80,000, taxable 300,000, traditional 1,400,000 and Roth 100,000 through `legacyToAccounts`,
   conversions 57 to 74, both to 90. The 12% federal + 5% MA case. MA is a Medicaid-expansion state (138%, about 29,200 for two):
   if early years sit under that line, the report says so; it is a real MA feature, not a defect.

Every household: `acaEnhanced: false`, tax year 2026 (the helper pins the clock), the default market, deterministic run.

## Test 1: the plan against fixed strategies

**Strategies** (each a full deterministic run; the same inputs except the conversion settings):

| id | conversions | plan |
|---|---|---|
| `none` | `rothConvEnabled: false` | `planMode 'off'` |
| `fill10` / `fill12` / `fill22` / `fill24` | on, `rothConvBracket` 10 / 12 / 22 / 24 | `planMode 'off'` (FP's ceilings on) |
| `naive12` / `naive22` | as `fill12` / `fill22`, on the patched copy (ceilings removed) | `planMode 'off'` (script only) |
| `plan` | on, bracket 22 (the setting) | `computeCliffPlan` (shipped options) then the `apply` run |
| `planNoStart` | as `plan`, `rothConvStartSearch: 'off'` | as `plan` |

**Measures.** M1: `afterTaxEndValueUS` through the helper's `measure` (priced with the plan-free context, as `computeCliffPlan`
prices). M2, flat discount: `e.roth + e.taxable + e.cash + e.homeEquity + (e.otherAssets || 0) - (e.loans || 0) + e.traditional x
(1 - r)` from `sim.estate`, r = 0.15, 0.22, 0.27 (22% + 5% MA). M3: lifetime tax + healthcare, today's dollars. Also each run's
`depletedAge` and `homeDrawAge`.

**The check** (what the optimizer actually promises, per the ranking above), for `planNoStart` against each of `none`, `fill10`,
`fill12`, `fill22`, `fill24`: the plan depletes later, or first draws on the home later, or both are equal and
`M1(plan) >= M1(s) - Math.max(1, 0.001 * Math.abs(M1(plan)))`. Written out (`expect(ok).toBe(true)` with both values in the
message). For `plan` (start search on) the same check is reported, not asserted: a miss there is a finding about the start search,
which the code says it does not cover. `naive*` are never asserted (nothing in the candidate set offers them); they are reported,
and are the strategies the owner's question is really about.

**Reading the result.** A fill that beats `planNoStart` beyond the tolerance is a finding (a bug, or a candidate the search never
offers). If the plan wins on M1 but loses on M2 at every r, the end-tax pricing (`endTaxUS`) carries the win: the report says so.

## Test 2: one year's ACA trade-off by hand (report)

On household 4 (MA); on household 2 if household 4 has none:

1. From the plan, take the first age with an `aca400` stay-under: in `plan.intents` (`kind` and `line`) or in `plan.conv` (a line
   target with a side). `row.cliffChoice` labels intents only.
2. A stay-under year is one whose MAGI would be over the line before any conversion: the plan converts nothing and changes the
   draws (Roth or taxable basis in place of traditional) to stay under. So the year is compared with two others at the same age:
   the `planMode 'off'` run at the plan's bracket (the natural year: FP's fill, which cannot convert there because the year is
   already over), and `naive12` (the owner's "12% fill", which converts on top).
3. The script prints, for the three rows: household size, the year's poverty line (15,650 + 5,500 x (n-1), times the year's tax
   index factor, which the script reads from the engine), MAGI (`row.magiProxy`; the script names the field it used), gross
   premium (`inputs.healthcare` x the year's medical growth, as `healthcareCost` builds it; the script reads it from the engine,
   not recomputes it), `row.healthcare`, traditional drawn, Roth and taxable drawn, conversion, federal and state tax.
4. In the report, by hand: the premium credit kept (the gross premium less the net premium at the plan year's MAGI, recomputed by
   hand from the Rev. Proc. table and checked against `row.healthcare`; a stub year 0 or a settled price is named if it applies),
   the extra tax that year in the other two rows (12% federal + 5% MA on the extra income), and the tax still owed on the traditional
   money the plan left in place (at 12% + 5%, and at the household's rate in its RMD years, read from later rows). Conclude whether
   the plan comes out ahead that year and by how much.

No Vitest case for test 2: the arithmetic is the report's, and the inputs it reads are printed by the script.

## Test 3: the premium credit against the IRS figures (Vitest)

`tests/unit/us/aca-ptc-benchmark.test.js`. `w.setState({ stateTax: 'tx', acaEnabled: true, acaEnhanced: false, singlePerson:
false, children: [] })`, tax year 2026, then `w.ctx()`; `acaNetCost(ctx, magi, 2, 30000, 0)` (year index 0: tax index factor 1).
Household of 2: poverty line 21,150.

| MAGI | ratio | band | applicable % (hand) | net premium (hand) |
|---|---|---|---|---|
| 20,000 | 0.94563 | under 100% | none | 30,000 (whole premium) |
| 25,000 | 1.18203 | < 133% | 2.10 | 525.00 |
| 30,000 | 1.41844 | 133-150 | 3.14 + 1.05 x (0.08844/0.17) | by hand |
| 40,000 | 1.89125 | 150-200 | 4.19 + 2.41 x (0.39125/0.5) | by hand |
| 50,000 | 2.36407 | 200-250 | 6.60 + 1.84 x (0.36407/0.5) | by hand |
| 60,000 | 2.83688 | 250-300 | 8.44 + 1.52 x (0.33688/0.5) | by hand |
| 80,000 | 3.78251 | 300-400 | 9.96 | 7,968.00 |
| 84,600 | 4 exactly | at 400 | 9.96 | 8,426.16 |
| 84,601 | 4.00005 | over | none | 30,000 |

The in-between rows are worked by hand to the cent in the test comment, step by step, and checked by the reviewer before the
test lands. They are kept as literals (rule 2). Where the double is exact (whole premium, 525) the test uses `toBe` on the raw
value; elsewhere it states its rounding (`Math.round(x * 100) / 100` against the cent literal), written out.

Two more rows pin the report's Form 8962 arithmetic (line 5 truncated, line 7 the 2026 band at that whole percent to 4
decimals, line 8a to the dollar) at MAGI 40,000 and 60,000, as literals computed by hand; FP is not expected to equal them. The
script sweeps MAGI from 21,150 to 84,600 in $50 steps and reports the largest FP-vs-Form difference in dollars.

The tolerance: `ratio > 4 + 1e-9` lets MAGI up to about 1e-9 x 21,150 = $0.00002 over the line keep the credit; harmless, and
stated in the report.

## Test 4: stability and the rules

**Stability (script, report only).** For each household and each nudge, the plan's shape: `plan.intents` (age, kind, line),
`plan.conv` (age, target), `plan.orders`, `plan.splits`, `plan.bracket`, the start age (`report.sized.starts` or the implementer's
named field), the conversion total over the window, and M1. Nudges: `spending` x 0.95 and x 1.05; `returnRate` +/- 0.5;
`bondReturn` +/- 0.5; `inflation` +/- 0.5 (which also moves the poverty line and the brackets); `taxable` x 0.9 and x 1.1 (moves
MAGI against the line). Reported per nudge: the ages whose intent or target changed, the bracket, the start age, the conversion
total and M1. A flip is more than a third of the planned ages changing, or the bracket moving by two or more steps, or the start
age moving by 3 years or more; each flip is listed with the M1 gap between the two plans when each is run on the other's inputs
(so a flip between near-equal plans is reported as such, not as instability).

**Rules (Vitest pin, in test 1's file).** The script reports `earlyPenalty` summed over the rows for every strategy and household.
The Vitest file then pins the `plan` run's sum at 0 only for households seen to be 0 (a regression pin, stated as such in a comment;
not a guarantee, since the plan may accept a penalty that pays). The report states whether any plan run pays a penalty and why.

## The Vitest file for test 1

`tests/unit/us/cliff-plan-validation.test.js`: households 2 and 4 (the ACA ones), `planNoStart` against `none` and `fill10..24`,
the check above, through `world()`, `w.setState`, `usPlan` / `usOptimizer` (or `w.load` of `computeCliffPlan` with
`w.ctx()`), never a context literal; `makeCounter` with the count asserted in `afterAll`. **Run time first:** the implementer times
one household before writing the rest. Over 60 s for the file: keep one household in Vitest and the rest in the script. The file
also carries the penalty pin.

## Measuring script

`tests/cliff_plan_validation.mjs`, on `tests/helpers/engine-node.mjs` (as `tests/yardstick.mjs` and `tests/fill_probe.mjs` are:
`ensureUsConditions`, `loadEngine`, `ctxOf`, `inputsOf`, `measure`, `autoPlan` or the planning entry the helper offers). Two engines:
the shipped one and `loadEngine({ patches })` for `naive*`. It runs every household x strategy, the test 2 rows and every nudge,
plus the Form 8962 sweep, and prints Markdown tables to stdout. Not in `npm test`; listed in `test-inventory.md`. It must exit 1
if test 1's check fails for `planNoStart`, so a rerun after a later change can be read at a glance. Target run time: under 10
minutes; it prints its own timing.

## Report

`docs/validation/2026-12-20-cliff-plan-validation.md` (new folder): the four tests' results, the script's tables, the test 2
arithmetic, the Form 8962 difference, and a findings list (each: what, the numbers, suggested follow-up). Linked from
`docs/architecture/cliff-plan.md` (one line) and `docs/architecture/test-inventory.md` (the two Vitest files and the script).
`docs/reference.md` gets one dated paragraph pointing at the report. The implementer checks that `tests/doc_paths.js` accepts a
`docs/validation/` link.

## Tasks

1. **Test 3** (Sonnet): `tests/unit/us/aca-ptc-benchmark.test.js` with the hand table; run alone and shuffled.
2. **Measuring script** (Opus): households, strategies (the naive patch confirmed against the current lines), measures, test 2
   rows, nudges, the Form sweep. Run it; save its output under the scratchpad for the report.
3. **Test 1 Vitest + penalty pin** (Opus): timed first, then as above; run alone and shuffled; Node 22 if available.
4. **Report** (me): from the script's output; the test 2 arithmetic by hand; the doc lines.
5. **Checks:** `npm test` passes (`vitest run` picks up the two files; `doc_paths` checks the links). No `npm run analyze` (no
   `src/` module added).
6. **Review** (Opus): the tests, the script and the report against this plan.

## Not in scope

- Any change to `src/`, including a switch for the naive fill.
- Canada (no ACA, no cliff plan).
- Historical and Monte Carlo runs (the plan is made on the deterministic run).
- The enhanced credit beyond what is free.
