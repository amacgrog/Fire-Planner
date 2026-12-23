# Cliff plan validation (US), 2026-12-20

The owner asked how far the cliff plan can be trusted. Projection Lab has nothing like it (its conversions don't respond to
ACA), so the check comes from inside FP plus outside benchmarks, in four tests. Plan:
[2026-12-20-cliff-plan-validation.md](../superpowers/plans/2026-12-20-cliff-plan-validation.md) (reviewed on Opus before any
code). Nothing under `src/` changed.

What ran:

- `tests/unit/us/aca-ptc-benchmark.test.js` (Vitest, in `npm test`): test 3.
- `tests/unit/us/cliff-plan-validation.test.js` (Vitest, in `npm test`): test 1's check and the penalty pin, households 2 and 4.
- `tests/cliff_plan_validation.mjs` (plain Node, about 20 s, not in `npm test`): every table below. Rerun with
  `node tests/cliff_plan_validation.mjs`; it exits 1 if test 1's check fails.

All figures: tax year 2026, `acaEnhanced: false` (current law, the 400% cliff), the default market, deterministic runs, both
partners to 90. The households are made up (public repo).

| # | household | the line that matters |
|---|---|---|
| 1 | single, 55, retired, TX, 1.2M traditional, 600k taxable, ACA | ACA 400%, then IRMAA |
| 2 | couple 58, retired, NY, 2.0M traditional, 200k taxable, ACA | ACA 400% |
| 3 | couple 62, retired, CA, 2.5M traditional, 800k taxable | IRMAA (no ACA) |
| 4 | couple 57, retired, MA, 1.4M traditional, 300k taxable, ACA | Medicaid (138%), ACA 400%, 12% federal + 5% MA |

## Summary

1. **The plan beats every fixed strategy in every household** on FP's after-tax end value. In the three ACA households it also wins
   on a flat-rate discount of the traditional balance at 15%, 22% and 27%; in the IRMAA-only household (3) it does not (below). Its lead over the best fixed bracket fill is +6.5% (household 1), +7.3% (2), 0 (3: the
   plan *is* the 24% fill) and +22% (4), in real end value. Over a naive 12% fill that ignores the 400% line, the lead is +6.3% (2)
   and +49% (4).
2. **The hand check holds.** In household 4 at 61, staying $1 under the line keeps an $11,375 premium credit and saves $12,688
   in tax that year. The plan comes out ahead unless the money it leaves in traditional accounts is later taxed at more than 36.7%.
   Without the credit the break-even would be 19.4%, below the household's later 27%: the subsidy is what makes the choice right.
3. **FP's premium credit matches the IRS 2026 table to the cent** at nine income levels. Form 8962 truncates the income ratio
   and FP does not, so FP charges up to $20.79 a year more premium than the form would (mean $5): small, and on the safe side.
4. **Stability is mixed.** Household 4 holds its shape under ±5% spending, ±0.5 point returns and inflation, and ±10% taxable;
   household 2 keeps its bracket and start, and only which years stay under shifts by a year or two. Household 1 flips between a
   10% and a 22% ladder that score within 0.003-0.63% of each other on the nudged inputs, and in 4 nudged plannings the search
   missed a better plan by 0.11-0.63%. No base plan run pays an early-withdrawal penalty, so no conversion is spent inside its five
   years before 59½.

Findings and follow-ups are at the end.

## Test 1: the plan against fixed strategies

Strategies: `none` (no conversions); `fill10` to `fill24` (FP's bracket fill, guard on, `planMode 'off'`, which already stops at
the 400% line and inside the IRMAA tier); `naive12`, `naive22` (the same fill on a patched copy of `src/` with those two ceilings
removed, the fill the owner described; the script shows years where the shipped fill stops at the line and the naive one goes
$130k over); `plan` (`computeCliffPlan`, shipped options, then the `apply` run); `planNoStart` (the same with the conversion start
search off, the variant the optimizer's ranking actually guarantees; here the start search kept no start anywhere, so the two are
the same plan).

M1 is FP's objective: the estate at 90 with the traditional balance taxed as ten years of extra income (`afterTaxEndValueUS`).
M2 discounts the traditional balance at a flat r instead. M1 in real figures (today's dollars), thousands:

| strategy | HH1 | HH2 | HH3 | HH4 |
|---|---:|---:|---:|---:|
| none | 1,795 | 2,074 | 4,727 | 1,289 |
| fill10 | 1,871 | 2,111 | 4,797 | 1,289 |
| fill12 | 1,469 | 2,140 | 5,100 | 1,309 |
| fill22 | 1,408 | 1,851 | 5,136 | 986 |
| fill24 | 1,480 | 1,624 | 5,176 | 931 |
| naive12 | 1,469 (= fill12) | 2,160 | 5,100 (= fill12) | 1,075 |
| naive22 | 1,226 | 1,564 | 4,866 | 785 |
| **plan** | **1,992** | **2,297** | **5,176** | **1,598** |

On M2 at 27% (nominal) the ACA households rank the same way: plan 4.66M against the best fixed 4.37M (household 1), 4.98M against
4.79M (2), 3.52M against 2.95M (4), and likewise at 15% and 22%.

**Household 3 is the exception, and it shows what carries the plan there.** Its plan is the 24% fill. On M2 it loses: at 15% and
22% to `none`, `fill10`, `fill12` and `fill22` (at 15%, `none` 10.90M against the plan's 10.41M); at 27% to `fill12` (10.40M, +1.4%)
and `fill22` (10.36M, +0.9%). FP's own end tax is much heavier than those rates: comparing `none`'s M1 with its M2 at the three rates,
FP prices `none`'s end traditional balance (about 6.1M nominal, taken out over ten years on top of the last year's income in CA) at
about 39%. So converting a lot at 24% wins only because FP expects the balance left at 90 to be taxed near 39%; if it would really
come out at 27% or less (heirs in a lower bracket, a longer spread), a 12% or 22% fill would do better. Full tables, with M3
(lifetime tax plus healthcare) and every check, are in the script's output.

The check the code promises (later depletion, or a later first draw on the home, or equal on both and M1 within
`max($1, 0.1%)`) passes for `planNoStart` and `plan` against every fixed strategy in all four households. No run depletes or draws on
the home.

**Why fixed fills do so badly in the ACA households.** Household 1's 12% fill ends $326k (real) below converting nothing, though
its lifetime tax plus healthcare is about the same. Traced year by year: without conversions the person lives on taxable money to
63 with MAGI of 58-66k (mostly gains, just under the 400% line: premium about $6k, tax about $0). At 57 the fill converts 67,942:
MAGI rises 82.5k, the tax goes from 0 to 15,126 (22% of the conversion, since the gains stacked on top leave the 0% bracket) and the
premium rises 13,294 (each dollar of MAGI shrinks the credit). About 42% now, against about 20% later. It also
empties the traditional account by 72, so the 10% and 12% brackets go unused for the 18 years after. And what it pays early would
have compounded for 20 to 35 years. This is the cost the cliff plan avoids; it is not a modeling error.

## Test 2: one year by hand (household 4, MA, age 61)

The plan's first `aca400` intent is at 60, but that year needs no action: FP's own fill already stops at the line (the apply run
counts it as "skipped, already on the plan's side"). The first year the plan changes anything is 61. Nominal dollars of that year
(year 4; tax index factor 1.103813 = 1.025⁴):

| | plan | FP's fill (bracket 12, `planMode 'off'`) | naive 12% fill |
|---|---:|---:|---:|
| MAGI (`row.magiProxy`) | 93,381.57 | 160,161.68 | 159,055.28 |
| traditional drawn | 93,381.57 | 158,869.41 | 159,055.28 |
| Roth drawn | 41,909.79 | 0 | 0 |
| taxable drawn | 0 | 484.60 | 0 |
| conversion | 0 | 0 | 0 |
| federal tax | 6,393.16 | 15,742.23 | 15,498.83 |
| MA tax | 4,229.08 | 7,568.08 | 7,512.76 |
| healthcare (net premium) | 9,300.80 | 20,675.38 | 20,675.38 |

**The line.** Poverty line for two: (15,650 + 5,500) x 1.103813 = 23,345.64; 400% = 93,382.57. The plan's MAGI is $1 under it.

**The credit kept.** Ratio 93,381.57 / 23,345.64 = 3.99996: the 300-400% band, 9.96%. Expected contribution 93,381.57 x 0.0996 =
9,300.80, which is the row's healthcare to the cent. Gross premium 20,675.38 (the engine's inflated premium), so the credit is
20,675.38 - 9,300.80 = **11,374.58**. Over the line (the other two columns) there is no credit: the whole 20,675.38.

**What the year is.** This is a stay-under year: the household's spending already puts MAGI over the line before any
conversion, so neither fill converts (FP's fill can't, the naive fill is already past the 12% bracket's top). The plan instead
spends 41,910 of Roth and draws 65,488 less traditional. FP's fill draws that 65,488 traditional and pays:

- federal tax 15,742.23 - 6,393.16 = 9,349.07 (14.3%: the 12% bracket and some 22%);
- MA tax 7,568.08 - 4,229.08 = 3,339.00 (5.1%);
- premium 20,675.38 - 9,300.80 = 11,374.58 (the lost credit);
- together **24,062.65**, leaving 65,488 - 24,063 = 41,425 to spend, which is the 41,910 of Roth less the 485 of taxable. ✓

**Who comes out ahead.** The plan keeps 65,488 in traditional accounts in place of 41,910 of Roth. Both grow alike, so the
plan is ahead if 65,488 x (1 - t) > 41,425, where t is the tax rate when the traditional money finally comes out: t < **36.7%**.

- At 12% + 5% = 17%: 54,355, ahead by **12,930**.
- At the household's rate in its RMD years (age 75: MAGI 191k on a joint return, 22% federal + 5% MA = 27%): 47,806, ahead by
  **6,381**.
- Without the credit the cost would be 12,688, leaving 52,800: break-even t = 19.4%, so at 27% the plan's choice would *lose*. The
  premium credit is what makes staying under right.

The naive 12% fill looks like FP's fill this year; its damage came earlier: at 60 its traditional balance was already 467k against
868k, after converting over the line at 57, 58 and 59 (MAGI 213,962 at 57) and losing the credit there; FP's fill had 868k, the plan 1,059k.

## Test 3: the premium credit against the IRS figures

Source: Rev. Proc. 2025-25 section 3.01 (2026 applicable percentages), read from the IRS PDF on 2026-12-20; FP's table
(`REGULAR_PTS`, `src/us/core/healthcare/aca.js`) is the same, band for band. Poverty line: the 2025 HHS guideline (15,650 + 5,500
a person), the one a 2026 return uses. Household of two, TX (no Medicaid line), gross premium 30,000:

| MAGI | % of poverty line | applicable % | FP net premium = hand figure |
|---:|---:|---:|---:|
| 20,000 | 94.6 | none (under 100%) | 30,000 |
| 25,000 | 118.2 | 2.10 | 525.00 |
| 30,000 | 141.8 | 3.6862 | 1,105.87 |
| 40,000 | 189.1 | 6.0758 | 2,430.34 |
| 50,000 | 236.4 | 7.9398 | 3,969.88 |
| 60,000 | 283.7 | 9.4641 | 5,678.47 |
| 80,000 | 378.3 | 9.96 | 7,968.00 |
| 84,600 | 400.0 | 9.96 | 8,426.16 |
| 84,601 | 400.005 | none (over 400%) | 30,000 |

Each hand figure is worked step by step in the test file and was recomputed independently; the band edges (133%, 150%, 200%,
250%, 300%, 400%) match too.

**Form 8962's method** (2020 instructions, lines 5, 7, 8a; the last non-enhanced year with published instructions) drops the
decimals of the ratio, looks up the applicable figure at that whole percent to four decimals, and rounds the contribution to the
dollar. FP uses the exact ratio. Swept from 21,150 to 84,600 in $50 steps: the largest gap is **$20.79 a year** (MAGI 60,700: FP
5,805.79, the form 5,785), about $20 in each sloped band and $0.50 in the flat ones; mean $5.07. FP is higher (it charges the
household more) at all but a few points, where it is lower by at most $2.09. The 400% test's tolerance (`ratio > 4 + 1e-9`) lets
MAGI about $0.00002 over the line keep the credit: harmless.

## Test 4: stability and the rules

Each household's plan was remade under ten nudges: spending x0.95 / x1.05, stock return ±0.5, bond return ±0.5, inflation ±0.5
(which also moves the poverty line and the brackets), taxable balance x0.9 / x1.1. A **flip** is more than a third of the
planned ages changing, or the bracket moving two steps, or the start age moving 3 years. For each flip the script runs each plan
on the other's inputs.

| household | flips | what moves |
|---|---:|---|
| 1 (TX single) | 3 of 10 | spending x0.95 and taxable x0.9 / x1.1 move the bracket from 10% to 22% |
| 2 (NY couple) | 4 of 10 | which years stay under shifts by a year or two; bracket and start hold |
| 3 (CA couple) | 8 of 10 | the plan has 0-3 intents, so one changed age is a flip; every alternative is within 0.1-1.0% |
| 4 (MA couple) | 0 of 10 | |

Household 1 is the fragile one. At spending x0.95 the planner picks the 22% ladder, which on those inputs scores 0.1% below the
10% ladder it picks at the base, so the two are a near tie there. But run on the base inputs, the 22% ladder is 19% worse. So for
this household the best ladder sits on a knife edge between two very different shapes, and the wrong one costs a lot if the
inputs move back.

Four flips have a negative gap: the base plan, run on the nudged inputs, beats the plan made for them, each by more than the 0.1%
tolerance. These are search misses: household 1 taxable x1.1 by 0.63%, household 2 spending x1.05 by 0.45% and return +0.5 by
0.44%, household 1 spending x0.95 by 0.11%. Only flips were run across, so 4 is a lower bound.

**Rules.** The summed early-withdrawal penalty is 0 in every base plan run and every shipped strategy, in every household (the
nudged plans were not summed). The Roth
ledger charges that penalty on a conversion dollar spent inside its own five years before 59½, so no conversion was spent that way.
Only the naive fills pay penalties (households 2 and 4: 3,650 to 15,157), from early traditional draws once the conversions and
the lost credit drain the taxable and Roth money. The Vitest file pins the plan's penalty at 0 for households 2 and 4 (a
regression pin: the plan may legitimately accept a penalty that pays).

## Findings

1. **No defect in the plan's choice or the credit math.** Tests 1-3 pass with wide margins.
2. **Household 1's knife edge (test 4).** Two ladders of very different shape tie within 0.003-0.63% under small nudges, and one of
   them is 19% worse at the base inputs. The plan is optimal for the inputs as given but not robust for this kind of household (a
   single person with a large traditional balance near the ACA line). Follow-up: say so in the plan card when the runner-up ladder
   is within a small margin but very different, or rank candidates on a few nudged inputs as well.
3. **The search misses by up to 0.63% (test 4).** In 4 nudged plannings (a lower bound: only the 15 flips were checked) the base
   plan beats the new plan on the new inputs by more than the 0.1% tolerance. Small, but a sign the local search can stop early. Follow-up: seed each planning with the
   previous plan as a candidate (the stored plan already exists).
4. **A listed stay-under that did not happen (household 2, age 63).** The plan lists `aca400` at 63, but the apply run falls back
   (`fallback: 1`): the row converts 65,102 over the line and pays the full premium of 21,404. Follow-up: find why the trial that
   `choose` kept fails in `apply`, and have the summary not name an intent the run did not follow.
5. **An intent that needs no action (household 4, age 60).** Listed, then skipped because FP's fill already stops at the line.
   Cosmetic: the summary could leave such years out.
6. **Form 8962 rounding (test 3).** FP is up to $20.79 a year higher than the form. Not worth changing; the methodology card could
   mention it.
7. **Household 4 relies on one year of MassHealth (57).** The plan keeps MAGI under 138% at 57 (premium $0, since
   `medicaidWhenEligible` is on). That is the real MA rule (no asset test for MAGI Medicaid), but a user who would not enroll should
   switch that setting off.
8. **In the IRMAA-only household the plan rests on FP's end tax (test 1).** FP prices the large balance left at 90 near 39%, so it
   converts heavily at 24%; at a flat 15-27% a smaller fill wins. Follow-up: say in the methodology card how the end balance is taxed
   (ten years on top of the last year's income), and consider letting the user set the heirs' rate.

Limits: four made-up households, one tax year's law carried forward, deterministic returns only. The plan's objective prices the
end traditional balance with FP's own tax model; the flat-rate measure (M2) agrees with it except where noted.

## After the ACA fix (2026-12-23)

Everything above is as measured on 2026-12-20. The engine now tries a no-conversion year under the 400% line before accepting it over
([spec](../superpowers/specs/2026-12-23-aca-settlement-design.md), [plan and full scan](../superpowers/plans/2026-12-23-aca-settlement.md)).
Rerun with `node tests/cliff_plan_validation.mjs`: test 1's check still passes, and households 2, 3 and 4 keep their base plans' values.

| | before | after |
|---|---:|---:|
| Household 1, the plan | 4,728,163 | 4,728,430 |
| Household 1, plain 22% fill | 3,342,004 | 4,426,766 |
| Household 1, no conversions | 4,260,299 | 4,390,843 |
| Household 1, the plan's lead over the best plain strategy | 288,061 | 288,328 |
| Household 1, the spending x0.95 plan run on the base inputs | 19.4% worse | 0.14% worse |
| Flips, all households | 15 of 40 | 14 of 40 |
| Search misses over 0.1% among the flips | 4 | 2 |

- **Finding 2 (the knife edge) was the settlement.** The 22% ladder scored 19% worse because its first years settled over the line at the
  full premium although they also settle under it. With the fix the two ladders are within 0.2% on either set of inputs, and the planner now
  keeps the 22% one, by $267. On historical paths that choice is weaker: the worst-10% end value falls from 601,054 to 557,832
  (today's dollars), while the old plan on the new engine keeps 601,054.
- **Finding 3 (search misses) is smaller, not gone:** household 1 at spending x0.95 (0.12%) and household 2 at return +0.5 (0.44%). A Thorough
  search does not find the better plan in the four grid cases tried. Next: a deeper search level, specified separately.
- **Findings 4 to 8** are unchanged.
