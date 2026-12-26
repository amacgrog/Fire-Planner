# An automatic yearly tax choice, and mid-year withdrawals (Canada): design

Date: 2026-12-26. PR 4 of [canada-next-roadmap.md](../../canada-next-roadmap.md). Status: **measured; the automatic choice is not built, the mid-year start is.** Written after the
measurement, because the owner's request for a reviewed spec arrived while it was running. It is reviewed before the merge.

## The question

The US planner sets its cliff plan by itself. In Canada the draw order and the income line stay as typed until someone presses Search in the plan optimizer. Should the planner choose them by itself, year by year?

## How the gain is measured

- **Households:** the 77 different ones of the stored Canadian scenarios. **Result:** the after-tax estate, for the 56 that keep money to the end. The baseline is the same plan with no line.
- **Three choices:** the best single order and line; the best order and line for each year, each one tested on the whole plan; the plan optimizer's quick search.
- **Not like for like:** the optimizer also searches the meltdown; the first two choices are order and line only.
- **How it ran:** each year in turn, first to last, took the order and line (of 13) that ranked best on the whole plan with the later years on the settings. The ranking is the optimizer's
  own `planBeats`: lasts longest, home drawn on latest, most spending, then most left after tax. The script was a throwaway test and is not kept.
- **Go ahead only if** the yearly choice gets at least 80% of the optimizer's gain, at a cost the page can carry on every edit (the light render is well under half a second), and never leaves a household worse off.

## The result

| Choice | Median gain | Middle half | Time for one plan |
|---|---|---|---|
| Best single order and line | 5.0% | 1.9% to 8.4% | 0.1 s |
| Yearly choice | 5.1% | 1.0% to 16.8% | 1.5 s |
| The optimizer's quick search | 11.0% | 5.6% to 20.3% | 4.2 s |

Where the optimizer gains over 1%, the yearly choice reaches about 57% of its gain. It fails the first two bars: under 80%, and 1.5 seconds before history and Monte Carlo runs, which would each have to choose again or
reuse a choice made for another market. On the third, none of the 77 runs out earlier; two, both with guardrails on, leave less (0.3% and 17.9%) because the ranking puts more spending first. **Not built.**

**The stronger reason:** all of this is at steady returns. The help's own meltdown example leaves $133,000 more that way while the past starting years that last fall from 60 to 54 of 63. A choice made on this measure
without being asked could make a plan less safe and never say so. The optimizer is pressed on purpose and can rank on history.

**The cheap version, one fixed order and line, is also left out as an automatic choice** for that reason, though it gets 5.0% in 0.1 s. It would do well as a suggestion with a button, showing its effect on history. Another later step: start the optimizer's search from the yearly choice, which beat it in 8 of the 77.

The bar was written down after the measurement, so it is a reason to be checked, not a test that was passed or failed blind.

## Mid-year withdrawals

New plans take withdrawals through the year (`withdrawalTiming: 'mid'`), as the US planner does. A saved plan keeps what it has; one saved before the setting existed keeps the year's end (`normalizeState` sees a
stored object without the key). The owner's decision for saved plans is open; this is the choice that moves none of them.
