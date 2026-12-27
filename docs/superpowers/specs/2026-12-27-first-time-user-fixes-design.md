# First-time user fixes: early bonds, results wording, trust, landing page

Status: approved by the owner on 2026-12-27, with the recommended answer to each of the three "Owner decides" points. Written against `main` at `6dd9c334` (#227, US V312, Canada V166).

"Owner decides" marks a call only the owner can make; each has a recommendation. Everything measured here used invented households.

## Why

A review of the PR 227 build as a first-time user (2026-12-27) found one calculation rule that contradicts the help, several results
sentences that contradict each other, two dark-mode faults, and a landing page that leaves out who wrote the planner. The wizard and the
example household are the other half of that review. They belong to the fresh-start design
(`docs/superpowers/specs/2026-12-26-fresh-start-design.md`, branch `claude/fresh-start-design`).

## Goals

- No history or Monte Carlo run holds a retirement bond reserve before the plan's own buying window.
- No two sentences in the results contradict each other without saying why.
- A doubting visitor finds who wrote the planner and what was checked, from the landing page and from the limitations card.

## Non-goals

- First visit, the setup, the sidebar's unanswered states, the example view and Reset: fresh start owns them.
- Limiting contributions to what the pay leaves. The engine draws on accounts to fund them (existing behavior). This work only says so.
- The size, glide, trigger and cap of the default reserve.
- `defaults` in either country.

## Part 1. Bonds bought in working years (both engines)

**Today.** In the runs that use the bucket strategy (history, Monte Carlo, market scenarios), two rules buy bonds up to the whole reserve
target in any up year, however far off retirement is: a working year's surplus (`routeSurplus`) and a working year that draws on savings
(`refillBondReserve`). The target is not capped then: the 20% cap starts at `maintainFrom`. The main projection does neither before
`maintainFrom`. Under "Start buying: Now" both are already off before retirement (`nowGap`, bond reserve Step 4, H17).

**Why it is wrong.** The help says "The reserve is built only in the last years before it" (`bond-reserve.md`). A small overspend at 34 puts
most of the savings in bonds for 26 years. The result is a cliff: contributing more lowers the success rate.

| Household (starting years survived) | Today | Prototype |
|---|---|---|
| US single, 34, retiring at 60, 401(k) at 0% | 24 of 32 | 30 of 32 |
| the same at 25% | 31 | 32 |
| at 40% | 19 | 32 |
| at 50% | 10 | 32 |
| at 100% | 10 | 32 |
| US example couple | 41 of 41 | 41 of 41 |
| US retired at 67 | 65 of 65 | 65 of 65, same median end |
| Canada single, 34, RRSP at 15% / 50% / 100% | 30 / 25 / 19 of 32 | 32 / 32 / 32 |
| Canada example couple | 34 of 41 | 35 of 41 |
| The landing page's couple | 52 of 59 | 50 of 59 |

It is not a gain for everyone: the landing couple, six years from retirement, loses two starting years.

**The rule.** In the bucket strategy no surplus and no refill buys retirement bonds in a year before `retiredFrom` (the first year by which
every partner has reached their retirement age, as the plan stands today; a partly worked last year counts as working; both engines lower a dying partner's
retirement age to the death first, so after a death the wait is for the survivor only; the cap, the trim and the glide already read it so). The buying window's yearly purchases do not change. From `retiredFrom` on nothing changes, so an already-retired plan gives the
same numbers to the bit. The bridge reserve's own top-up is untouched.

It also covers a reserve you already hold ("Held"). If a bad market before retirement uses some of it, it is topped up again after retirement, not while you work.
Measured on the single US household: 10 to 16 of 32 with no contributions, 19 to 20 at 40%; Canada at 50%, 14 to 29.

**Owner decides 1.** This reverses a Batch 1 decision: "surplus cash refills the reserve uncapped" was tested for a high earner
30 years from retirement (`tests/unit/helpers/bond-refill.js`, the `earner` case). Recommended: reverse it, because the later defaults
(four years, a cap, a five-year glide) and the help both describe a reserve that exists only around retirement.

**What moves.** History and Monte Carlo rates of plans that still work, the word "Tight" where history alone sets it, stored history plans (the
fingerprint must go stale, but only for a plan somebody still works in), plans under a market scenario in the bucket order, the help's worked examples, and the snapshots. The main projection outside a market scenario does not move.

**The default's evidence holds.** The starting bond settings rest on 96 households, some still working (`starting-bonds.md`). Run again on the
prototype (runs that ran out, before to after):

| Bonds | Set A, of 3,064 | Set B, of 3,184 |
|---|---|---|
| None | 140 to 140 | 262 to 262 |
| 2 years, kept for life | 197 to 197 | 394 to 396 |
| 2 years, moved over 5 | 128 to 129 | 228 to 235 |
| 3 years, moved over 5 | 122 to 122 | 215 to 225 |
| **4 years, moved over 5 (a new plan)** | 118 to 119 | 215 to 219 |
| 5 years, moved over 5 | 115 to 115 | 216 to 219 |
| 4 years, kept for life | 134 to 134 | 261 to 267 |

Four years stays level with the best, so the default does not change. The page's table is updated. These households are close to
retirement, where the old rule helped a little; the large gain is for people decades away.

## Part 2. Results wording and dark mode (both planners)

| # | Today | After |
|---|---|---|
| W1 | "Held up in 100% of 41 … · see the bad ones" when none failed | "Held up in all 41 past starting years (1928–1968) · see them on the chart" |
| W2 | "Short" beside a history rate at or above the verdict's own floor (80%) | The history line ends: "These runs use what markets actually returned, not the 7% you entered." (the plan's own rate). The status bar leaves the rate out in that case |
| W3 | "Retiring at 60, your savings run out at age 50" | One more sentence: "That is while you are still working: what comes in doesn't cover what goes out." |
| W4 | "15% funded" beside "Comfortable" | "You have 15% of it today" |
| W5 | The chart stays high after "savings run out", because it includes home equity | A dashed marker "Savings run out" at that age, Projection view, only when the home pays afterwards |
| W6 | Nothing says that contributions are paid for by early withdrawals | A line under the verdict (below) |
| D1 | Two Methodology links are browser blue in dark mode, 1.8:1 | The theme's link color, at least 4.5:1 |
| D2 | Unticked checkboxes are bright white in dark mode | Dark native controls (`color-scheme`) |

**W3** applies when somebody still works in the first year the savings (or the money) run out.

**W6.** It counts the years in which nobody has retired, contributions are above 0 and a traditional or Roth withdrawal is made. A year with a one-time expense or a home purchase does not count. With at least
one such year: "From age 36 to 59 you pay into retirement accounts and draw on them in the same year, because pay doesn't cover both.
[In the US, when above $500 in total: Early-withdrawal penalties in those years come to about $42K.] Try lower contributions." The amounts are today's
dollars. (2026-12-27, owner: "Try lower contributions." shows only together with the penalty sentence, so never in Canada.) It shows for saved plans too. That does not break fresh start's "no new prompts for old plans", which is about unanswered items.

A market scenario keeps its own sentence: W1 and W2 apply only when the history line shows.

## Part 3. Trust and the landing page

- **Limitations card:** the callout says "written by an AI (Claude) at one person's direction" in place of "built with AI assistance (Claude)", which
  understates what the help says. The printed reports of both planners carry the same sentence and change with it. It gains a link, "How far can you trust the numbers?" (`Help.html#trust`). "Learn about limitations"
  still opens the card.
- **Landing, "Why I built this":** one more sentence: "I'm not a programmer or a tax professional: an AI, Claude, wrote the code and did the checks, and the help says what
  that means." **Owner decides 2:** the sentence speaks for the owner, so the owner writes or approves it, and the callout's "at one person's direction" with it. The build waits for it.
- **Landing, Canada:** under the two buttons, "The Canadian planner covers CPP, OAS, RRSPs and TFSAs. The example here is American."
- **Landing example:** it has no property tax and no home insurance. It gets $2,100 (Colorado's effective rate of about 0.5% on $420,000) and $4,300
  (LendingTree's 2026 Colorado average, as cited by ColoradoBiz). **Owner decides 3:** those costs alone take it from 50 to 42 of 59 (with Part 1). Recommended:
  they come out of the stated spending, $84,000 to $78,000 and $70,000 to $64,000 from 78, which gives 49 of 59. The household pays about the
  same in total, and the page stops hiding a cost.
  (2026-12-27, owner, after the review: the sheet also says "They own a $420,000 home with $110,000 left on the mortgage." and "Spending leaves out
  housing and healthcare, which the plan also pays: about $44K in their first retired year.", from engine figures, because `spending` holds neither.
  "the help says what that means" links to the trust page.)

## Working with the fresh-start design

- **Order:** Parts 1 to 3 here, then fresh start's three PRs. That session agreed, subject to the owner.
- Fresh start drops the landing wording from its PR 3 and takes its own figures again after Part 1. Its draft does not say so yet.
- The landing page does not describe the blank first visit until fresh start's PR 2 is out.
- Fresh start's setup reuses the W6 helper. The example-value line and the "Estimated" badges stay as they are.
- Fresh start's example view may open the landing household (its open question). Part 3 therefore keeps `scripts/landing-example.json` a plain
  patch of planner inputs.
- Both edit `plan-verdict.js`. Part 2 adds W6 in its own element, `#planVerdictContrib`, so fresh start's "Left out" line can sit after it.

## Done when

- No bucket-strategy row before `retiredFrom` adds to the retirement reserve outside the buying window, in either country (a test on every
  starting year).
- The table's households give the prototype's figures; already-retired households are unchanged to the bit.
- For each of W1 to W6, a test shows the new text and a near miss that does not show it.
- Dark-mode text and links measure at least 4.5:1 on the opening screen and in the open Methodology card.
- `npm test` and `npm run test:ui` pass.

## Sources

Both pages were opened on the owner's computer on 2026-12-27, by the session that built Part 2. The Part 3 build could not reach either site and relies on that reading.

- https://coloradobiz.com/colorado-leads-nation-home-insurance-cost-surge/ (June 10, 2026): Colorado homeowners pay "an average of $4,310 annually",
  from LendingTree's "2026 State of Home Insurance report". It does not say which coverage or home value that assumes.
- https://lincolninst.edu/sites/default/files/co_january_2024_.pdf, Table CO-1 (page 3): an effective rate of 0.5% for the median owner-occupied home in
  Colorado ($1,868 on $369,900, averages for 2016-2020).
