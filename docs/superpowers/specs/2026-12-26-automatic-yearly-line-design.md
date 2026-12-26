# An automatic yearly tax choice, and mid-year withdrawals (Canada): design

Date: 2026-12-26. PR 4 of [canada-next-roadmap.md](../../canada-next-roadmap.md). Status: **measured; the automatic choice is not built, the mid-year start is.** Written after the
measurement, because the owner's request for a reviewed spec arrived while it was running. It is reviewed before the merge.

## The question

The US planner sets its cliff plan by itself. In Canada the draw order and the income line stay as typed until someone presses Search in the plan optimizer. Should the planner choose them by itself, year by year?

## How the gain is measured

- **Households:** the 77 different ones of the stored Canadian scenarios. **Result:** the after-tax estate, for the 56 that keep money to the end. The baseline is the same plan with no line.
- **Three choices:** the best single order and line; the best order and line for each year, each one tested on the whole plan; the plan optimizer's quick search.
- **Go ahead only if** the yearly choice gets at least 80% of the optimizer's gain, at a cost the page can carry on every edit (the light render is well under half a second), and never leaves a household worse off.

## The result

| Choice | Median gain | Middle half | Time for one plan |
|---|---|---|---|
| Best single order and line | 5.0% | 1.9% to 8.4% | 0.1 s |
| Yearly choice | 5.1% | 1.0% to 16.8% | 1.5 s |
| The optimizer's quick search | 11.0% | 5.6% to 20.3% | 4.2 s |

Where the optimizer gains over 1%, the yearly choice reaches about 57% of its gain. It fails both bars: under 80%, and 1.5 seconds before history and Monte Carlo runs, which would each have to choose again or
reuse a choice made for another market. **Not built.** A later step worth more: start the optimizer's search from the yearly choice, which beat it in 8 of the 77.

The bar was written down after the measurement, so it is a reason to be checked, not a test that was passed or failed blind.

## Mid-year withdrawals

New plans take withdrawals through the year (`withdrawalTiming: 'mid'`), as the US planner does. A saved plan keeps what it has; one saved before the setting existed keeps the year's end (`normalizeState` sees a
stored object without the key). The owner's decision for saved plans is open; this is the choice that moves none of them.
