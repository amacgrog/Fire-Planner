# How we know the numbers are right

The register of every check of the planners' results: what was checked, against what, the result, and what is still open. Update it in the
same commit as a new check, and mark a row stale when the code or the tax year behind it changes.

**In one line (2026-12-25):** ordinary US federal tax and the year-by-year arithmetic are well checked; state tax is an estimate; whole plans
have been compared with an outside model only for three simple households; Canadian taxes have not been checked with outside software.

## How strong is a check

| Level | Meaning |
|---|---|
| A | A person with the relevant training, or an official worked example or form |
| B | Independent software or data written by someone else (PolicyEngine, Tax-Calculator, Shiller's data) |
| C | A second calculation written for the check, from the law, by the same kind of AI that wrote the planner |
| D | The planner's own tests |

A level C check finds slips, not a misunderstanding both sides share. No check so far is level A as a whole.

## What has been checked (US)

Version is the one the check ran on. V296 is branch `claude/audit-fixes`, not merged when this was written.

| Area | Against | Level | Version | Result | Weak point |
|---|---|---|---|---|---|
| Federal income tax, 2026 | PolicyEngine and Tax-Calculator, 1,224 households | B | V274; same tax on V296 | all within $1 | adults only, no itemizing |
| Federal tax, wider (children, self-employment, all filing setups, to $2M) | the same two, 3,480 households | B | V274 | 3,452 within $1 of one of them, minimum tax set aside | minimum tax added in V284, not yet rerun |
| Federal tax in later years | a calculator written from the statute, 20,712 cases | C | V274 | 20,711 match | |
| State income tax | PolicyEngine, 960 households in 39 states and DC (Maryland, Indiana and the nine states without a tax on this income left out) | B | V296 | 61% within $5, 77% within $100, 92% within $500 (V274: 53%, 69%, 89%) | rests on one outside program; most state sites cannot be read by a program |
| Health insurance credit | PolicyEngine, 1,632 households | B | V274 | 1,438 within $25, the rest explained | |
| Money conservation | 8,000 random households, 343,899 years | C | V274 | one cause of leaks (fixed in V283) | not yet rerun |
| Housing, loans, pay, Social Security, withdrawals, inherited accounts | formulas written for the check | C | V274 | match, apart from the findings | see `evidence-2026-12-25/projection-coverage.md` |
| Whole projection | a separate model, 3 retired Texas households | C | V274 | two within 0.2%; the third runs short at the same age | very few households, no state tax, one kind of account mix |
| Market history | Shiller's data, 66 start years | B | V274 | 0 to 2 start years differ at each spending level | stocks only; the planner's named source not read |
| Spending room, retirement age, optimizer, claiming age | brute force on the same engine | C | V274 | match | an engine error would not show |
| Wording, example values, saved plans, files, accessibility | real clicks and typing in the page | C | V274; main fixes again on V296 | findings listed | no real phone, Safari, Firefox or screen reader |
| Every audit finding | three reviewers trying to disprove it | C | V274 | 98 of 183 confirmed, 27 on behavior only, 9 deliberate, 6 overstated, 8 unsure, 35 not reached | |
| Cliff plan | see `2026-12-20-cliff-plan-validation.md` | C | that file | that file | |

## Still to do, in order

| # | Check | Why | Who |
|---|---|---|---|
| 1 | Review the fixes (V275 to V296) with fresh eyes | 38 commits touch most of the tax code; a fix can be wrong too | another session |
| 2 | Rerun every check above on the fixed version | most results describe V274, which has since changed | a session |
| 3 | Open the official state pages in `2026-12-25-audit-fixes.md` (branch `claude/audit-fixes`) | those rules rest on excerpts or secondary sources | a person with a browser |
| 4 | Compare whole plans with other retirement planners, about ten standard households | the biggest untested claim: three simple households so far | a session for open-source planners, a person for paid ones |
| 5 | Official worked examples (IRS publications 915, 590-B and 974, Form 8962 instructions, Social Security's examples) as permanent tests | the only level A evidence a session can add | a session |
| 6 | The planner in areas no one checked: partner B's and self-employed contributions, bond building, survivors in the retirement answers, Monte Carlo bands, state tax in later years, conversion sizing | gaps named by the auditors | a session |
| 7 | The stock and bond returns against their named source (NYU Stern) | the site is blocked here | a person, or allow the host |
| 8 | Keep a frozen set of outside answers in the automatic tests | so a later change cannot silently break a published claim | a session |
| 9 | A tax professional reads five to ten sample years | the only way past "AI checked AI" | a person |
| 10 | Five first-time users on their own phones | tests whether the answer is understood, not only right | people |
| 11 | Bring the page's "How this was checked" text up to date from this register, with its limits | it still describes the older, narrower checks | a session |
| 12 | Canada: tax, benefits, credits | not audited | later, by the owner's choice |

## Rules for a new check

1. Write down the version, date, what it was compared with, how many cases, the result and what it did not cover.
2. Save the script here, or in the evidence folder, so that someone else can rerun it.
3. Say how the source was seen: read, a search excerpt, another program's code, or memory.
4. Record findings that turned out wrong as well.
5. A claim shown to users must name a row above. When the row goes stale, the claim comes down.
6. After each tax-year change, rerun the level B rows before publishing.

## Files

- `2026-12-25-first-user-trust-review.md`: the review, the ranked list, the owner's decisions and the draft text for users.
- `2026-12-25-audit-findings.md`: every finding, with source, confidence and the second check.
- `outside-check/`: the scripts of the outside comparisons, kept runnable.
- `evidence-2026-12-25/`: each auditor's coverage note (what was and was not checked), and `scripts-and-raw-results.tar.gz` with their scripts
  and raw results as they were, a record rather than a kit: paths in them point to a machine that no longer exists.
- `2026-12-20-cliff-plan-validation.md`: the cliff plan's own validation.
