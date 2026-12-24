# The cliff plan with guardrails on (US): design

Date: 2026-12-24. Status: **built in US V272.** The owner chose the rule (decision 1) on 2026-12-24; decisions 2 and 3 were built as recommended,
without an explicit answer. V271's note under the plan summary told the user about the problem; this is the fix.

Checked on fresh households (`src/` against the commit before): guardrails on, 273 plans, 9 spend less and each lasts longer or draws on the house
later, none runs out earlier or leaves less; guardrails off, 277 plans and reports identical; planning time no slower.

## The problem

The planner picks the cliff plan that leaves the most after tax at the end. With Guyton-Klinger guardrails on, spending is not fixed: a plan
can push the withdrawal rate over the guardrail, trigger spending cuts, and win because the household spent less. It then looks like good tax
planning. Search deeper already refuses such a plan; the automatic plan and Optimize do not.

## What was measured

90 made-up households (seeds from 310000, conversions on, guardrails on), each option run on the same ones. "No plan" is the user's own
settings with the cliff plan off. Spending is lifetime spending in today's dollars. Source: a throwaway prototype, 2026-12-24.

| | Today | 1. Never spend less | 2. Plan as if guardrails were off | 2, falling back to 1 |
| --- | --- | --- | --- | --- |
| Spends less than no plan | 74 of 90 | 4 | 17 | 1 |
| Typical (median) change in spending | -3.4% | 0.0% | +1.2% | +1.0% |
| Largest cut | 61% | 6.3% | 20% | 1.2% |
| Leaves less at the end than no plan | 0 | 0 | 33 | 32 |
| Median gain in end value (future dollars) | $891,000 | $208,000 | $0 | $4,000 |
| Runs out, or first draws on the house, earlier than no plan | 0 | 0 | 3 | 0 |
| Planning time (median) | 1.17 s | 0.99 s | 0.89 s | not timed |

- The 4 plans left spending less under option 1 all make the money last 2 to 9 years longer. That is a fair trade, and lasting longer already
  outranks everything else.
- Most of today's gain in end value goes away. Some of that is the spending it was bought with; some is real tax saving in plans that also cut
  spending, which the rule cannot separate.
- Option 1 with 1% of slack: 51 plans spend less, for a median end-value gain of $307,000 instead of $208,000.

## Recommendation: option 1, never spend less

With guardrails on, **a plan that spends less over life than having no cliff plan cannot win, unless it makes the money last longer** (or puts
off drawing on the house). Among the rest, the most left after tax wins, as today.

Option 2 plans for a different household than the one that will live it: a third of its plans leave less than no plan at all, and it needs a
second rule to be safe.

With guardrails off nothing changes: spending is the same under every plan, so no figure and no saved plan moves.

## How it would be built

- `computeCliffPlan`: with guardrails on, one extra plan-off run sets the floor. Its `measure` marks each candidate that spends more than $1
  under the floor, and one shared rule ranks a marked candidate below every unmarked one with the same run-out and house-draw ages.
  The rule goes into `planCandidateBetter`, `bracketCandidateBetter`, `greedyAccepts` and `storedPlanVerdict` (`src/us/core/cliff-plan/solver.js`), so
  every stage of the search uses it. (The prototype did the same by subtracting a large number from the score; the real one uses a flag.)
- **Optimize** (`plan-search.js`) runs `computeCliffPlan` for each trial and must pass one floor from the user's own inputs to all of them.
- **Search deeper** keeps its stricter rule (no less than Optimize's plan).
- **The history goals** (`history-search.js`) rank on many market histories, not one projection. They get the rule only through the plan they start
  from; changing how they rank is not part of this.
- `lifetimeSpending` moves out of `deep-search.js` to a module both can import.
- **The note** keeps its first sentence ("the best plan here can differ..."). The "spends about $N less" sentence stays for the plans that last
  longer, and should then say so.

## What users would see

With guardrails on, most plans change: more spending along the way, less left at the end. Saved plans are kept, but one that spends less than
no plan would stop being used, with the reason shown on the Plan optimizer card. Guardrails off: no change.

## Checks before it ships

- Guardrails off: every saved projection and plan is identical.
- 400 fresh households with guardrails on: no plan spends less than no plan unless it lasts longer, and none runs out earlier.
- Optimize never returns a plan worse than the automatic one under the new rule.
- Planning time no more than 10% slower with guardrails on.

## Decisions for the owner

1. **The rule:** option 1, never spend less (recommended), or option 2.
2. **Slack:** none (recommended), or allow up to 1% less spending for more left at the end.
3. **Saved plans that break the rule:** stop using them and say why (recommended), or keep using them with the note.
