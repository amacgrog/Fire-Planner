# Trust and upkeep wording (landing page, both planners, trust page)

From a first-time-visitor review of US V347 / Canada V201 (main at d628cdd). Text, dates and links only: no engine change, no projection figure moves.
**Status: built (US V348, Canada V202), approved by the owner on 2027-01-01 with the recommended answers to the decisions at the end.**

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

> **Checked:** US federal tax came within $1 of two outside tax programs in 1,224 test households. State tax is an estimate, and the Canadian planner has been
> checked less. How far to trust [the US planner](Help.html#trust) and [the Canadian planner](Help.html#trust/canada).

The program names are on the trust page, one click away. On a 390 px phone this line is 151 px high (76 now, 202 for the earlier draft with the names), so the example starts about 75 px lower.

Blank start screens: each shows the sentence and link its own verdict already has. `setup-panel.js` copies the child nodes of `#planVerdictChecked .checked-full`,
not the element: its class is hidden at 820 px and under. One text per country, so the two places in a planner cannot differ.
Source: README rows "Federal income tax, 2026 and 2027" and "Canada: income tax".

### 2. Trust page names the programs
- Federal: "… all came within $1 of two outside tax programs, **PolicyEngine and Tax-Calculator**."
- Simple whole plans: "… two other planners, **Owl and RetireGolden**, ended close to this one …"; harder ones: "… within 2.4% of **Owl** …"
- State: see "State figures" below
- Canada: "Against one outside calculator, **TaxTips**, …"; "Twelve plans were compared with one other planner, **Open Retire CA**."
- After the first mention: "[About these programs](sources)." (RetireGolden has no link there.)

**State figures, on this year's rules.** Since 2027-01-01 the planner uses the 2027 amounts, but the trust page, the Methodology card and `state-tax` lead with 2026's 77%. They become:
> Against one outside program, PolicyEngine, 70% of 960 test households came within $5 a year on the 2027 rules, 88% within $100 and 99% within $500. For six states and Washington DC the planner still uses some
> 2026 amounts, because no new ones were published; there both sides used 2026's. On the 2026 rules it was 77%, 89% and 98%.

Source: README row "State income tax"; 676, 849 and 947 of 960 in `tests/unit/us/outside-answers.test.js`. The same order in `register.json`. The state-by-state table stays on 2026, as that page says.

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
- Landing page, foot: "These are planning estimates, not financial advice. Last updated January 1, 2027." (The check date is left off here: the newest US check covered two states only.)
- Trust page, under "In short": "Last updated …. Most recent check: the US planner …, the Canadian planner …. Not every check was repeated then: [each one with its date](checks)."
- Planners: with the report line, item 8. The version badge stays.

`tests/snapshot_ui.js` blanks the date first, or every commit would change the baselines.

### 6. New block on the trust page, "What checking found, and what we fixed" (`trust/fixed`), after "Who did the checking"

> Checking in December 2026 turned up mistakes of our own. These are some of the larger ones, all corrected that month:
>
> - **Medicare surcharges** for higher incomes never grew with prices. Over 30 years a couple paying the lowest one was shown about $20,000 to $31,000 too little, in today's dollars.
> - **Michigan, early retirement.** Withdrawals before 59½ went untaxed by the state. One test household, retiring at 45 on a 401(k), was shown about $48,000 too little tax in all by 59.
> - **Maine, Rhode Island and Colorado.** At higher incomes the tax was too low, in our test households by up to $4,941, $1,971 and $1,474 a year.
> - **Brokerage accounts after a market fall,** in both planners. The recovery was taxed as profit. Usually that meant too much tax, but it could also make an early retiree's plan look better than it was.
> - **Canada.** 762 of 960 test returns came within $5 of TaxTips; after corrections, 849 do. A Quebec survivor's pension combined with your own could be up to $4,012 a year too high.
>
> These were found within about a week, so expect that more remain. [What nobody has checked yet](not-checked).
>
> **How it is kept up.** Every change runs the automatic checks, and the site is updated only if all of them pass. The outside programs' answers for the 1,224 households are stored and compared again
> each time. The planner began using 2027's tax amounts on January 1, 2027; the comparisons of single tax years had been run on them on December 29, 2026.
>
> **Still open.** Three of the things on our list; none has a date:
> *(a plain bullet list drawn from the register, without its "who could do it" note: 14 state rules, 4 a tax professional reads sample years, 3 a comparison with paid planners)*
> [The whole list](checks/todo)

"How it is kept up" is facts, not promises: `.github/workflows/test.yml` (deploy needs the tests; it held back publication on 2027-01-01), the README's "frozen" rows, `2026-12-29-rerun-2027.md`.
Sources: `2026-12-25-audit-findings.md` fed-1 (fix in the code: `irmaa-magi.test.js`); `2026-12-25-first-user-trust-review.md` item 2 (Michigan; today's dollars); `2026-12-28-state-tax-by-state.md`
(Maine, Rhode Island, Colorado);
`2026-12-29-harder-whole-plans.md` finding 1; README rows "Canada: income tax" and "Canada: CPP, QPP, OAS, RRIF and LIF".
README rule 5 wants every claim to have a row, so the README gets a table "Corrected errors" (error, size, version, date, source). No test compares it with the block: old figures do not drift.
Left out: New Jersey (still up to $203 off), Medicaid (no amount to give) and the rise from 71% to 77% (2026 rules); Idaho ($255 to $510 a year, smaller than others not listed); Maine's early withdrawals (the $54,000 predates the rule that 401(k) money counts from 55); the rise from
53% (V274), because the comparison itself changed in between; any total of errors, because the records hold no final one.

### 7. "Still to do"
The three items above come from the register by number (`::: register-todo only="14,4,3" /`), so they can't drift from the full list, whose heading in `checks.md` gets the anchor `{#todo}`.
The build fails if a number named there is gone. "In short" gains: "[What checking found, what we fixed and what is open](trust/fixed)."

### 8. Reporting a mistake
- Landing page, beside the date: "Found a mistake? [Report it on the project's page](https://github.com/amacgrog/Fire-Planner/issues/new). You need a free GitHub account, and everyone can read what you post, so never include your real numbers."
  The link opens a new report, not the list, where a newcomer sees no obvious button.
- Both planners: the same sentence at the end of the limitations box (`#limitationsCallout`), which already says "may contain mistakes", then "This is the US planner V348, built from the code of January 1, 2027."
  ("Updated" would be untrue when the last change was to the other planner.)
- Landing page's code link: "Read the help pages for every formula and [every check](Help.html#checks), or see [the project's page](https://github.com/amacgrog/Fire-Planner), with the code and the full records."
  The front page of the repository has a README; the `src` folder is a list of files.

### 9. "Small errors we know about"
Now: "These are open. They were left because they are small or rare."

> These are open, none has a date, and each is small or rare. Most make a plan look slightly worse than it is. Two don't: Social Security for people born before 1943 makes it look better, and the child credit cases go either way.

One list, each with its present text, plus "Low tax rates on investment gains: in eight of 3,480 households the tax came out $5 to $45 too high." Sorting them by who decides is the project's business, not the reader's, and
"waiting for a decision" reads as a promise. Directions checked against `trust.md` and `2026-12-25-veracity-checks.md`.
On `state-tax`, "The planner has not been corrected yet for the gaps in the table" becomes "The gaps in the table are open: which of them to correct is decided one by one."

## Build steps, once approved

1. `register.js`: a Date column (last), `only=`, the newest date per country, an orphan to-do text is a problem. Rows that mix runs (V298 with V334, V327 with V337) show both dates. README table, to-dos 1 and 6, and `register.json` corrected.
2. `scripts/lib/build-info.js`; `scripts/build.js` and both callers of `assembleHtml` (the other is `scripts/lib/help/markup.js`) pass the date and the version read from the `<h1>`. `snapshot_ui.js` blanks the whole build line
   before its hash and length; `help_content.js` ignores the date when it compares `dist/Help.html`.
3. The texts above. Badges US V348, Canada V202.
4. Tests first: `test_landing.js`, `test_help.js` (both trust links, `trust/fixed`, the report link), `test_fresh_first_visit.js` (the blank screen equals the verdict's sentence; the copy keeps `#setupCheckedLink`), `help_content.js` (its pattern for the verdict line; now also the landing page's figures and links), `test_info_tips.js`, `assemble_html`, the register's guards.
5. `README.md`, `docs/architecture/help.md`, `inputs-and-ui.md`, `test-inventory.md`, rule 5 of `docs/validation/README.md` (where claims stand; no longer "one text for both countries"). UI snapshots: text only.
6. 320, 390 and 1280 px, light and dark. The landing page's trust line grows by a few lines on a phone, which pushes the example down.
7. Guards and the touched scripts here; an Opus review of the diff; the full run on GitHub. No pull request without the owner's OK.

## Decisions for the owner

1. **Commitment wording.** Recommended: the facts under "How it is kept up", and no promise. Optional, only in the owner's own words: a first-person line about why they keep working on it.
2. **Small errors.** Recommended: one list that says which way each error goes. No ruling needed on which will be fixed.
3. **Reports without GitHub.** Recommended for now: GitHub only, said plainly. An address the owner really reads would suit this age group better.
4. **Dates.** Recommended: "Last updated" on the landing and trust pages, "Most recent check" on the trust page only, a date for each check in the register.

## Changed after the independent review (2027-01-01)

"Top of the list" and "what's next" were untrue (the list is in order, and two of the three items need people nobody has asked); New Jersey is not fully corrected; the Michigan amount is a total, not
yearly; larger errors were missing from the block; the landing line was too dense; six build details (hidden class on the phone, a second caller of `assembleHtml`, the snapshot, the info-tip test, mixed rows, the anchor).

## Changed after the Fable review (2027-01-01)

Taken: the 2027 state figures first; "How it is kept up"; a shorter landing line and block; one list of small errors; the report link and its place; "built from" beside a version; no figure checker.
Withdrawn: the statement that README rule 6 was not kept for 2027. No plan used the 2027 amounts before 2027-01-01, and the comparisons ran on 2026-12-29.
Not taken: "The largest" (the records don't rank them: "some of the larger ones"); "most likely in what nobody has checked" (a guess); a link "Every correction by state" (that page does not list every one).
Trap: a commit date limited to `src/` is silently wrong in CI, which checks out one commit.
