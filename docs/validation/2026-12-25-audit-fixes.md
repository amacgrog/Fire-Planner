# What was fixed after the first-user audit (2026-12-25)

Branch `claude/audit-fixes`, from main at 163f4c4. The findings are in `2026-12-25-audit-findings.md`, the order and the $500 rule in
`2026-12-25-first-user-trust-review.md`. Versions: US V287 to V297, Canada V141 to V143 for the last batches; the git log has one commit per topic.

## Tax pages still to check

Moved on 2026-12-25 to the session doing the 2027 tax-year refresh (`claude/tax-year-2027-states`), which checks official pages in the owner's
browser. The list of 29 state pages is in this file at commit 21f0569. Until then the rules concerned rest on secondary sources, as their
notes in `src/us/core/tax/state-rules.js` say, or were left as they were.

## Left out on purpose

Recorded owner decisions (7D, O6) and everything the review lists under "Leave out". Not modeled, and said in the row notes where it
matters: New Jersey's other-retirement-income exclusion, Minnesota's marriage credit, Colorado's add-back over $300,000, health-premium subtractions (WI, ID).

Decided by the owner on 2026-12-25 and done: separate filing by spouses on one state return (DC, DE, AR, MS, MO, KY) and Nebraska's cap at the
federal tax (V296); end-of-year prices for balances in today's dollars (V295 / Canada V142; the Canadian planner shares that code).

Decided by the owner on 2026-12-25 and done: a plan that lasts only by spending the home's value reads Tight at best (US V297 / Canada V143).

One earlier decision was replaced, as the brief asked: rent, property tax, insurance and wages now follow the path's inflation in
historical, Monte Carlo and inflation-scenario runs of the US planner (`docs/architecture/market-scenarios.md`, the choice of 2026-11-20).
The Canadian planner still uses its own rates.

## Merging with `claude/tax-year-2027-states`

State rows both branches change: **Maine, Missouri and Rhode Island** (the other branch in `schedule` and `notes`; Rhode Island has 2027
steps here too, so its variants need joining by hand). V296 adds one key to `base` in Arkansas, DC, Delaware, Kentucky, Mississippi, Missouri and Nebraska. A trial merge on 2026-12-25 conflicted in these source files:
`src/us/core/tax/state-rules.js`, `src/us/core/tax/federal-tax.js`, `src/us/core/cliff-plan/solver.js`,
`src/us/core/healthcare/aca.js`, `src/us/core/healthcare/irmaa.js`, `src/us/core/income/contributions.js`, the two `index.html` version
badges and `README.md`; in the tests `engine-purity.json`, `state-rules.test.js`, `tax-brackets.test.js` and `ui_us.json`. Regenerate rather than
merge `docs/state-tax-rules.md` (`npm run gen:states`), the inventory files (`npm run analyze`) and the snapshots. The surcharge and poverty-line fixes
here index from the 2026 base; the other branch's 2027 tables must become the base year, not be indexed twice.
