# Trust and upkeep wording (landing page, both planners, trust page)

From a first-time-visitor review of US V347 / Canada V201 (main at d628cdd). Text, dates and links only: no engine change, no projection figure moves.
**Status: proposal. Nothing is built until the owner has answered the decisions at the end.**

## Found while checking the review against the repo

- **The register does show dates, and they are wrong for older checks.** `scripts/lib/help/register.js` stamps the one date in the heading of
  `docs/validation/README.md` on every US row, so the page flows (V298) and the first audit (V274), both run on 2026-12-25, read "2026-12-31".
- **"Still to do" has 11 items, not 12.** `register.json` has a text 8 whose row is gone (the market history was compared with its source in V337). No guard notices.
- **Two of its texts are out of date:** 1 still lists California's 2025 amounts (the row uses the FTB's 2026 schedules; only the income thresholds of a credit are
  2025's, raised by the state's index), and 6 still asks to read Social Security's pages (read 2026-12-29). Both are corrected before the list gets a more visible place.
- **Finding 6 of `2026-12-25-veracity-checks.md`** (8 of 3,480 households, $5 to $45 too much) is open and is not under "Small errors we know about". Added.

## Wording, by finding

### 1 and 4. Landing page trust line, with a route for Canada
Now: "Checked against tax and retirement programs that other people wrote. See how close it came, and what's still an estimate."

> **Checked:** in 1,224 ordinary US test households, federal tax came within $1 of two programs other people wrote, PolicyEngine and Tax-Calculator. State
> tax is an estimate. [How far to trust the US planner](Help.html#trust).
> The Canadian planner has been checked less, Quebec least of all. [How far to trust the Canadian planner](Help.html#trust/canada).

The Canadian figure (849 of 960) stays on the Canadian planner's own screens: two countries' figures in one line were too much to read.

Blank start screens: each shows the sentence and link its own verdict already has. `setup-panel.js` copies the child nodes of `#planVerdictChecked .checked-full`,
not the element: its class is hidden at 820 px and under. One text per country, so the two places in a planner cannot differ.
Source: README rows "Federal income tax, 2026 and 2027" and "Canada: income tax".

### 2. Trust page names the programs
- Federal: "… all came within $1 of two outside tax programs, **PolicyEngine and Tax-Calculator**."
- Simple whole plans: "… two other planners, **Owl and RetireGolden**, ended close to this one …"; harder ones: "… within 2.4% of **Owl** …"
- State: "Against one outside program, **PolicyEngine**, …"
- Canada: "Against one outside calculator, **TaxTips**, …"; "Twelve plans were compared with one other planner, **Open Retire CA**."
- After the first mention: "[About these programs](sources)." (RetireGolden has no link there.)

### 3. "Why I built this"
Now: "I'm not a programmer or a tax professional: an AI, Claude, wrote the code and did the checks, and the help pages say what that means."

> I'm not a programmer or a tax professional: an AI, Claude, wrote the code and did the checks, and no tax professional has reviewed it. So the planners were
> compared with tax programs and retirement planners that other people wrote. That turned up mistakes, and the help pages list
> [what was fixed and what's still off](Help.html#trust/fixed).

### 5. Dates
Two dates, because they answer different questions.

- **Updated** (is it looked after?): the date of the commit the page was built from, `git log -1 --format=%cs`. Not the computer's clock: a deploy repeated by
  hand would look like an update, and two builds of one commit would differ. Nobody has to remember it. Without git (a downloaded ZIP) the date is left out;
  a guard fails if it is missing in a git checkout.
- **Most recent check** (is the evidence recent?): the newest date in the register. Each row of `docs/validation/README.md` gets its own "Date" column, which also
  corrects the wrong dates above. If nobody checks anything for a year, the page shows a year-old date: it ages in the open. A guard refuses a row without a date,
  one in the future, and a heading that differs from the newest row.

Shown:
- Landing page, foot: "These are planning estimates, not financial advice. Last updated December 31, 2026. Most recent check: US December 31, 2026; Canada December 30, 2026."
- Trust page, under "In short": "Last updated …. Most recent check: the US planner …, the Canadian planner …. Not every check was repeated then: [each one with its date](checks)."
- Planners: with the report line, item 8. The version badge stays.

`tests/snapshot_ui.js` blanks the date first, or every commit would change the baselines.

### 6. New block on the trust page, "What checking found, and what we fixed" (`trust/fixed`), after "Who did the checking"

> Checking the planners against outside programs, official pages and the law turned up mistakes of our own. These are some of them, corrected in December 2026. The amounts are from our test households; yours could have been more or less.
>
> - **Medicare surcharges** for higher incomes never grew with prices. Over 30 years a couple paying the lowest one was shown about $20,000 to $31,000 too little.
> - **Michigan, early retirement.** Withdrawals before 59½ were treated as free of state tax. One test household, a single person living on a 401(k) from 45, was shown about $48,000 too little tax in all up to 59.
> - **Maine, Rhode Island and Colorado.** At higher incomes the tax was too low, by up to $4,941, $1,971 and $1,474 a year.
> - **New Jersey.** From 62 the tax was up to $1,513 a year too high. Up to about $200 is still open, because the planner doesn't subtract Medicare premiums there.
> - **Medicaid from 2027.** The planner read the rule on working hours too strictly, and charged some early retirees with low incomes a full health premium they wouldn't owe.
> - **Brokerage accounts after a market fall,** in both planners. The recovery was taxed as if it were a profit. That usually meant too much tax, but it could also make an early retiree's plan look better than it was.
> - **Canadian income tax.** 762 of 960 test returns came within $5 of TaxTips. After we corrected our errors, 849 do.
> - **Quebec.** A survivor's pension combined with your own could be up to $4,012 a year too high or $2,402 too low.
>
> The state corrections made from December 28 to 31 raised the share of test households within $5 of PolicyEngine from 71% to 77%.
>
> **Still open.** Three of the things on our list. None of them has a date:
> *(drawn from the register, without its "who could do it" note: 14 state rules to correct, 4 a tax professional reads sample years, 3 a comparison with paid planners)*
> [The whole list](checks/todo)

Sources: `2026-12-25-audit-findings.md` fed-1 (fix in the code: `irmaa-magi.test.js`); `2026-12-25-first-user-trust-review.md` item 2 (Michigan; today's dollars); `2026-12-28-state-tax-by-state.md`
(Maine, Rhode Island, Colorado, New Jersey, 71% to 77% with investments split the same way on both sides); help page `state-tax` ($203 left in New Jersey); `2026-12-29-rerun-2027.md` finding 1;
`2026-12-29-harder-whole-plans.md` finding 1; README rows "Canada: income tax" and "Canada: CPP, QPP, OAS, RRIF and LIF".
README rule 5 wants every claim to have a row, so the README gets a table "Corrected errors" (error, size, version, date, source), and the help test checks the block's figures against it.
Left out: Idaho ($255 to $510 a year, smaller than others not listed); Maine's early withdrawals (the $54,000 predates the rule that 401(k) money counts from 55); the rise from
53% (V274), because the comparison itself changed in between; any total of errors, because the records hold no final one.

### 7. "Still to do"
The three items above come from the register by number (`::: register-todo only="14,4,3" /`), so they can't drift from the full list, whose heading in `checks.md` gets the anchor `{#todo}`.
The build fails if a number named there is gone. "In short" gains: "[What checking found, what we fixed and what is open](trust/fixed)."

### 8. Reporting a mistake
- Landing page, beside the dates: "Found a mistake? [Report it on the project's page](https://github.com/amacgrog/Fire-Planner/issues). You need a free GitHub account, and everyone can read what you post, so never include your real numbers."
- Both planners, Methodology card, inside the "Before you rely on this" box (`beforeYouRely.html`, shared; `test_info_tips.js` allows nothing between the boxes): the same sentence, then "This is the US planner V348, updated December 31, 2026."
- Landing page's code link: "Read the help pages for every formula and [every check](Help.html#checks), or see [the project's page](https://github.com/amacgrog/Fire-Planner), with the code and the full records."
  The front page of the repository has a README; the `src` folder is a list of files.

### 9. "Small errors we know about"
Now: "These are open. They were left because they are small or rare."

> These are open, and each is small or rare.
>
> **Waiting for a decision.** They are on the project's list, without a date: selling from a very large brokerage account; gains above $1.2 million with a mortgage; low tax rates on investment gains
> (new: "in eight of 3,480 households the tax came out $5 to $45 too high"); Social Security for people born before 1943; unusual child credit cases.
>
> **Left as they are for now:** selling at a loss (a simplification); North Carolina from 2035 (it depends on what the state collects, so it can't be known yet); health premiums (the form rounds and the planner doesn't).

Each keeps its present text. The first group is what `docs/validation/README.md` to-dos 1 and 6 already leave to the owner. In the second, only the loss is recorded as a simplification; the other two need the owner's word.
On `state-tax`, "The planner has not been corrected yet for the gaps in the table" becomes "The gaps in the table are open: which of them to correct is decided one by one."

## Build steps, once approved

1. `register.js`: a Date column (last), `only=`, the newest date per country, an orphan to-do text is a problem. Rows that mix runs (V298 with V334, V327 with V337) show both dates. README table, to-dos 1 and 6, and `register.json` corrected.
2. `scripts/lib/build-date.js`; `scripts/build.js` and both callers of `assembleHtml` (the other is `scripts/lib/help/markup.js`) pass the date and the version read from the `<h1>`. `snapshot_ui.js` blanks the whole build line
   before its hash and length; `help_content.js` ignores the date when it compares `dist/Help.html`.
3. The texts above. Badges US V348, Canada V202.
4. Tests first: `test_landing.js`, `test_help.js` (both trust links, `trust/fixed`, the report link), `test_fresh_first_visit.js` (the blank screen equals the verdict's sentence), `help_content.js` (now also the landing page's figures and help links), `test_info_tips.js`, `assemble_html`, the register's guards.
5. `README.md`, `docs/architecture/help.md`, `inputs-and-ui.md`, `test-inventory.md`, rule 5 of `docs/validation/README.md` (where claims stand). UI snapshots: text only.
6. 320, 390 and 1280 px, light and dark. The landing page's trust line grows by a few lines on a phone, which pushes the example down.
7. After #274 (nine checks fail on `main` since 2027-01-01 without it). Guards and the touched scripts here; an Opus review of the diff; the full run on GitHub. No pull request without the owner's OK.

## Decisions for the owner

1. **Commitment wording.** Recommended: facts only, "None of them has a date". A promise is possible: "When a new year's tax amounts go in, the comparisons with outside programs are run
   again before they are published." That is README rule 6, but it was not kept last time: the 2027 amounts came in V298 to V300 and the comparisons at V334, some days later. Not recommended until it has been kept once.
2. **Small errors.** Are the five "waiting for a decision" and the three "left as they are"?
3. **Reports without GitHub.** The only route needs an account. Recommended: say so, and add no address. An email or form would reach more people, but it would have to be read.
4. **Dates.** Both, as above? "Updated" changes with every merge to `main`, also one that only touches notes.

## Changed after the independent review (2027-01-01)

"Top of the list" and "what's next" were untrue (the list is in order, and two of the three items need people nobody has asked); New Jersey is not fully corrected; the Michigan amount is a total, not
yearly; larger errors were missing from the block; the landing line was too dense; six build details (hidden class on the phone, a second caller of `assembleHtml`, the snapshot, the info-tip test, mixed rows, the anchor).
