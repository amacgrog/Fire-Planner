# Coverage: headline numbers and analyses (US only; Canada parked by the coordinator, no Canada findings)

| Item | How | Cases | Result |
|---|---|---|---|
| Spending room | Kept-plan grid at 0-100% of the shown room, 1K-8K above it, and retyping spending with the plan recomputed | 44 random households | No shown amount failed; nothing above the maximum lasted. After replanning, +$1K also lasted in some (conservative) |
| Verdict word | projectionVerdict against reruns; words at each retirement shift | 44 + 12 households | No wrong word under its own rules. Only 2 Tight and 7 Short in the logged 41, so the Tight line is thinly tested |
| Home equity behind the verdict | Reruns requiring no home draw | default + 44 owners (cliff plan off) | H1 |
| Retirement-age answers | Every shift run by brute force | 12 households, about 7 with a boundary inside the range | All equal, all monotone |
| Tiles, nest egg, funded percent, early retirement age | Recomputed from rows | default + 40 working households | H2, H3, H4, H9; funded percent formula right for the default |
| Table, CSV, print | Built page against engine rows | 3 plans: 208 table cells, 972 CSV values, print key results for 3 | All agree (they share H2, H3, H6) |
| Historical data | CPI and yield row by row against Shiller; stocks against Shiller (December averages) and the published S&P total-return series from memory; bonds against a repricing model from Shiller yields | 98 years x 4 | CPI max 0.02 points off; yields exact but 2024; stocks CAGR 10.02% vs 10.18% Shiller averages, mean 0.38 points a year from the published index (1933 is 4.0 lower; the source is a different series); bonds mean 0.7 points from the model. Damodaran's own table could not be opened: stock and bond columns are not confirmed against their stated source |
| Backtest engine | Own Python replica, Roth only, no tax, 0/2/4/8 years of bonds, 4 spending levels, 3 timings, 69 starts | 48 settings | All stocks: every balance equal. With bonds: counts within 0-2 of 69; balances differ because the replica does not trim the reserve the same way |
| Monte Carlo | Own bootstrap, 20,000 paths against the planner's 2,000 | 4 plans | 89.7/89.6, 78.8/76.6, 86.4/86.2, 69.4/70.8. Block edges make no visible difference |
| Seed sensitivity | 12 seeds | 500, 1,000, 2,000 paths | Spread 5.2, 4.5, 2.6 points; the default is 1,000 paths, so read the rate as about +/-2 to 3 points |
| Market scenarios | Hand path for a crash, an inflation spell and a history window | 3 | Equal to rounding (H5 applies to an inflation spell) |
| Cliff plan vs none | Both rerun | 40 households | Never worse in after-tax end value or run-out age than plan off; better in 29. History success one start year lower in 1, higher in 6. Lifetime tax + healthcare rises over $5K in 5 while end value gains |
| Plan optimizer | Search, apply, rerun | 40 (20 offered a plan) | Stated gain equals the rerun difference to $1 in all 20; the applied plan was used in all; 2 of 20 lose one historical start (the card shows both rates) |
| Claiming comparison | Apply the pick and rerun; every age for singles | 8 (6 single) | Gain equal to the rerun; best age equal to brute force (one tie where both run out at 85) |
| Heirs at a flat rate | Hand figure | 1 | Equal |

## Not covered
- Percentile bands of the Monte Carlo chart against the independent bootstrap; only success rates were compared.
- Chart pixels; the chart reads the same rows. The real-return (CAGR) sweep: formula read, not rerun.
- Guardrails verdicts, survivor cases in the retirement answers, history goals and "Search deeper", market scenarios with taxes, the default (not flat) heirs' tax by hand.
- Whether the cliff plan is optimal: only that it is never worse than none.
- Claiming ages for couples by brute force (gain checked, not the choice).
- After-tax end value depends on the tax engine, audited elsewhere.
