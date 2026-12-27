# Fresh start: a new plan holds only what the person entered

Status: approved by the owner on 2026-12-27, with the changes from the Fable review, Social Security / CPP / OAS as must-answer, and
the welcome and Done rules below. Written against `main` at `6dd9c334` (#227).

The first-time-user fixes (`2026-12-27-first-time-user-fixes-design.md`, branch `claude/planner-ux-review-pr227-2bb82d`) merge first, all three
PRs. Re-read their changes before planning PR 2, and measure again any figure here that comes from history or Monte Carlo runs.

"Owner" marks what the owner decided. "Proposed" marks a call made here that the owner saw and approved with the design. "Builder's call"
marks one added while writing the approval in.

## Why

A first visit opens on a complete example couple, and most of the Get started boxes are filled with that couple's numbers. The owner's
worry: a new user starts editing, forgets which numbers are still the example's, and reads a verdict that rests on them. The cues we
have are easy to miss. The line under the verdict leaves out the retirement ages, the mortgage's rate and length and the yearly
contributions (the "Estimated" badges in the sidebar do cover those), and neither one covers the filing status.

## Goals

- A new user never sees a result that rests on a personal number they did not give, without being told.
- A new user is guided through the critical items (owner).
- A skipped cost holds the verdict until it has an amount or "None" (owner).
- Social Security (Canada: CPP and OAS) is answered too, as an amount and a start age or "None" (owner, 2026-12-27; this replaces the
  earlier rule that any skipped income is only named).
- Pensions and the employer match may be skipped: they are left out of the plan, and named (owner).
- The setup alone gives a reliable first plan (owner).

## Non-goals

- No change to the calculations, or to any result for the same inputs.
- The setup is not mandatory (owner): it can be closed at any step, and the sidebar answers the same items.
- No change to plans already saved, exported or in the Scenarios list: they open and calculate as they do now.
- Modeling assumptions (returns, inflation and so on) keep their defaults; they are shown, not asked.

## What would make this a failure

- A long form that people abandon. Every question can be answered with one tap where "none" or a typical figure is reasonable.
- A blank that silently counts as $0.
- An old plan that opens blank, or whose numbers move.

## The three kinds of input

**1. Must be answered** (results wait for these)

| Group | US | Canada |
|---|---|---|
| Household | one person or a couple; ages | the same |
| Work | retirement ages, pay | the same |
| Spending | yearly spending | the same |
| Savings | brokerage, cash, each 401(k) and IRA balance | non-registered, cash, each RRSP and TFSA |
| Yearly saving | 401(k) and IRA contributions | RRSP and TFSA contributions |
| Income later | Social Security: amount and start age | CPP and OAS: amount and start age for each |
| Other loans | each loan, or "None" | the same |
| Place | state | province |
| Home | own, rent, or rent then buy; then the costs that apply (below) | the same |
| Health | insurance before 65, Medicare costs, medical care paid yourself | extra health and dental insurance |

- Home costs. Rent: the rent. Own: value, mortgage owed, property tax, insurance, upkeep; with a mortgage above 0, also its original
  amount, rate and length. Rent then buy: the rent, the home's price, the purchase age, property tax, insurance, upkeep.
- The original mortgage, its rate and its length take no "None", and an original amount below what is still owed is refused with a note. (With 0
  there, a test couple went from 80% to 85%: the loan runs longer and cheaper than the real one.)
- The purchase age is asked because its default, 50, is a plan and not an assumption: 50 against 60 was 68% against 73% (US).
- Social Security is one answer per person: the amount and the start age, or "None". The amount alone does not answer it, and
  "None" does not answer the start age: an amount given later asks for it. The default start
  age of 62 pays the typed amount in full, so an age-67 figure from a statement gave 95% instead of 80%. Canada asks CPP and OAS the
  same way; OAS has a one-tap **Full amount**. The box says where to find the figure (ssa.gov/myaccount, My Service Canada Account).
- Other loans are a cost, so they hold the verdict: **None** or **Add**. At least one loan in the list, or None, answers it.
- Partner B's items count only for a couple. An item the plan does not use now is never asked for. If a later change brings one in
  (renting becomes owning), it is asked for then and results wait again.
- Nothing here depends on the retirement ages, so moving one on a finished plan never hides the results. The one rule by age: health
  insurance before 65 is not asked when everyone is already 65 or older. Someone already retired answers pay and saving with "None"
  (proposed).
- Yearly saving is asked per partner and account as **The maximum**, **Part of it** or **None** (proposed). "Part of it" opens the percent the
  planner already stores, with its amount this year in dollars beside it, so the calculations need no new input. The US 401(k) answer
  also sets the catch-up share.
- Yearly saving is an addition to the list the owner approved (proposed). Today every new plan assumes each partner contributes
  100% of the 401(k) and IRA limits (Canada: 100% of the RRSP room), and the setup never says so. The error goes either way. A US couple
  on $100,000 was shown $124,000 of early-withdrawal penalties paid to fund it. (Part of that may be the early-bonds fault the
  first-time-user fixes remove: measure again.)
- When the contributions are more than the pay leaves, the answer shows a warning. It reuses `contributionDraws(rows, inputs)` from the
  first-time-user fixes, and shows only once pay, spending and the home are answered. Their line under the verdict covers it from then on.

**2. Left out until added, and named beside the verdict:** pensions and the employer match. They count as 0. The line reads, for example,
"Left out for now: pensions, employer match. Leaving out income makes these results look worse than they are", with **Add** and, for each,
**None**, which takes it off the line. The setup asks for the match beside yearly saving, and it can be skipped there (builder's call: without
it a test household's verdict fell from Comfortable to Tight, so a setup that never asks could not meet its own test below).

In Canada a pension left out can also bring in GIS the household would not get (the review measured this for CPP: about $1.1 million over
a lifetime). So while pensions are left out, the benefits figures say so, and Apply in the plan and claiming searches asks for the pension or "None" first.

**3. Assumptions we chose:** investment returns, inflation, pay growth, home and rent growth, life expectancy, the bond reserve, the
filing status (US, for a couple), the other purchase terms (rent then buy), the emergency cash reserve, the brokerage cost basis, the Roth basis
(US). One closed line below the verdict, "Assumptions we chose", opens to a list of each
value with a link to its box (proposed). The setup keeps asking for the Roth basis, as today, but a blank there does not hold the results. Features that start switched off stay off
and are not listed. When the person turns one on, its example amounts (long-term care at $50,000 a year, say) carry the "Estimated" badge
and join this list; they never hide the results. Inputs that start at 0 or at a neutral choice and are in none of the three groups (profit
sharing, paycheck health premiums, account types, the US HSA and inherited accounts, Canada's FHSA and locked-in accounts) keep their start value and are not named (proposed).

## What a new user sees

**First visit.** No example. The dashboard shows a welcome with one prominent button, **Enter your numbers** (owner). **See an example** and
**Import a saved plan** are plain links under it, with a line saying the boxes at the side work too.

**Get started.** The same dialog, with blank boxes and a list on "Choose" where there is a choice. New questions: one person or a
couple (a choice, not a pre-set checkbox), yearly saving with the employer match, other loans, the purchase age and, in the US, medical care you pay yourself.

- **The buttons** (owner): Next is the prominent one on every step but the last. Before the last step, leaving is a quiet text button, "Save and
  close", never "Done" at Next's weight. On the last step **Done** is the prominent one.
- **Shorter steps** (builder's call): today's steps 2 and 3 are each about 2,060 px tall on a phone. Income later and health costs become a step of
  their own, and the Roth basis is asked only when that Roth balance is above 0.
- Cost boxes have **None**. The balances step has one button, "None in the ones left blank".
- The insurance and Medicare boxes have **Use typical: $X**, because few people know the figure (proposed). X is today's default for a couple
  ($18,000 and $10,000 in the US, $3,000 in Canada) and half of it for one person. These defaults have no source in the help today, so
  PR 2 finds one for each and corrects the figure if needed; one without a source gets no button. Medical care you pay yourself
  has no typical figure: it gets **None** only.
- Next is never blocked. A step with gaps is marked in the step bar. Done with gaps lands on the list below.

**Until the critical items are answered**, the dashboard shows this in place of the verdict, tiles, charts and cards:

```
Your plan needs 3 more answers                  [Continue setup]
 ✓ Household, work, spending, savings, saving, place
 ○ Health insurance before 65    [Enter] [None] [Use typical: $18,000]
 ○ Property tax                  [Enter] [None]
 ○ Home insurance                [Enter] [None]

Left out for now: pensions, employer match   [Add]
```

Rows follow the setup's order. **Enter** opens the setup at that box. The phone's status bar says "3 answers to go".

**The sidebar** works from the start. An unanswered box is blank and marked "Needed"; a left-out one is blank and marked "Not included".
The retirement ages and the contributions are sliders, which cannot be blank: an unanswered one is dimmed, reads "Not set" instead of a number, and
is answered by moving it or in the setup.
The state (province) comes before the federal tax rate what-if in the Profile section.
Typing in either place answers it in both.

**When the last answer is in**, the results appear, with the "Left out" and "Assumptions" lines by the verdict.

## Rules

- Typing any allowed value answers an item, including 0 and including a value that happens to equal the example's.
- An emptied box of an unanswered item stays unanswered. An emptied box of an answered item follows today's rule for that box.
- A refused value does not answer the item.
- Only the box the person edited is answered, never one that a rule moved. Raising an age can push the retirement age up. Before the plan is
  ready, a retirement age moved that way goes back to "Not set". On a ready plan it keeps the moved value. A note says so in both cases.
- On a fresh plan the "Estimated" badges, their count and the review follow the record and not a comparison with the example: only a
  "Use typical" amount and the amounts of a feature just turned on are badged, until edited or confirmed.
- Each answer is an ordinary undo entry; undoing it makes the item unanswered again. One setup run stays one entry.
- Progress is saved in the browser from the first answer, blanks included, so a reload continues. A visit with no answers saves
  nothing.
- **No result leaves an unfinished plan:** Print, CSV, saving or comparing a scenario, market scenarios and the optimizers are unavailable until
  it is ready. The assistant tools can fill in answers; reading results, and the reply to
  an update, return the list of what is missing. They cannot set the US state or a list today, so that reply says which items need the page.
- **Reset** becomes "Start over with a blank plan" and can be undone, as now.

## See an example

It opens the example household as a temporary view, the way a market scenario does: the person's own plan is set aside and comes back.
A banner stays for the whole visit: "This is an example household, not your plan", with **Back to my plan** (or **Enter your
numbers**). The example can be edited, to try things out, but is never saved and never becomes the person's plan. Editing no longer
hides the banner, which it does today. It is in the welcome and in the top bar's menu.

The household (owner): in the US, the landing page's, from `scripts/landing-example.json`, which gains property tax and home insurance in the
first-time-user fixes. So the US has one example everywhere. Canada gets its own: today's example couple with property tax, home
insurance and upkeep that have a source (builder's call; PR 2's plan gives the figures). `defaults` changes in neither country.

## Old plans

A saved plan, scenario or file from before this change has no record of what was answered. It counts as fully answered and keeps
today's cues: the example-value line and the badges. The new lines appear only for plans started fresh.

## Approaches

1. **Track what is unanswered** (picked by the owner). The plan records which items are unanswered. The calculations always get a number.
   The work is in the setup, the sidebar, the dashboard, saving and Reset.
2. Store true blanks. Every reader of an input, in both engines, would have to handle a missing value. Much more risk for the same screen.
3. Only make the setup mandatory. Smallest, but an example value that the setup does not ask about would still go unnoticed.

## How it fits the code

Settled here:

- `defaults` stays as it is in both countries: old saves, `normalizeState` and most tests read it. A new function builds the fresh
  plan from it, with the record and a stated placeholder for every item: every amount 0, every contribution percent 0, no loans, 18 for
  the two ages, and today's default for the retirement ages, start ages, purchase age, mortgage rate and length, couple, state or province, and tenure. An age of 18 is on purpose: the
  load rule lifts a retirement age to the age, so at 48 a retirement age of 40 typed first would come back from a reload as 48. Every
  key is stored as a real value, never blank or missing: `normalizeState` turns a blank into the example's number. A test holds that
  `normalizeState` leaves a fresh plan unchanged in both countries.
- The record is one new state key, `setupRecord`: an object with the unanswered, left-out and typical input keys. An old plan has no such
  key, which differs on purpose from an empty record, and keeps old saves and the snapshots as they are. `normalizeState` drops unknown
  ids, and reads a damaged record as nothing answered. On a plan with a record, a must-answer value that is missing or unreadable in
  the file is asked for again, never filled in from the example. It is left out of the Monte Carlo seed and the plan fingerprints, as
  `dismissedEstimates` is, and the engine never reads it.
- One shared module holds the item table and answers "what is still needed for this plan?". Every screen, export and tool asks it. Each
  country supplies its own items through a seam.
- Every write path that can answer an item goes through `applyEdit`: sidebar fields, setup, the assistant tool, None and Use typical.
- The projection may still run on the placeholders behind the list, as long as none of it is shown or handed out. The slow background
  jobs (guidance, claiming and plan searches, backtest) do not start.
- The example view follows market scenario mode: a snapshot, a stashed history, and autosave that writes the real plan. Only one
  temporary mode is on at a time.
- Tests: the Playwright scripts assume that a first visit shows the example plan. A test-only switch, preloaded as
  `show-all-sections.js` is, keeps that start for them. New scripts test the real first visit. The snapshots of results must not move.

Left to the builder: module and key names, where the marks sit, exact wording within the examples above, and animation.

## Size and order

A medium project, three PRs, both planners in each:

1. The record, the item table, the fresh-plan function and the rules, with unit tests. Nothing visible changes.
2. The blank setup and sidebar, the "needs answers" list, the left-out and assumptions lines, the example view, Reset, saving, and the first
   visit switched over. These ship together: a half-switched first visit would be worse than today's.
3. The help pages, and fixes from a phone test.

The landing page belongs to the first-time-user fixes. They do not describe the blank first visit, so PR 3 adds that sentence if one is needed.

PR 2 updates the README, the architecture files and `start.md`, and bumps both badges.

## Done when

- On a first visit in either planner, at desktop and phone width, no result shows before every must-answer item is answered.
- For each must-answer item, a test leaves only that one open and the results stay hidden; answering it shows them.
- A fresh plan with every item typed at the values in `defaults` gives exactly the results of `defaults`.
- For several invented households in each country, answering only the setup gives the same verdict word as the fully entered plan.
- The welcome has one prominent button, and no step before the last shows Done.
- Old saves and files give the same results to the cent, with no new prompts.
- Opening, editing and leaving the example does not change the person's plan or what is saved.
