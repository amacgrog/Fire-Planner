# Canada parity roadmap

Goal (owner, 2026-12-26): the Canada planner has every feature the US planner has, within reason, built in a few large pull
requests that are opened, watched and merged without the owner stepping in. This file replaces the scattered Canada items: "Batch 4" and the
CPP / OAS part of "Batch 6" in `docs/next-batches-plan.md`, and the on-hold and backlog Canada items in `docs/roadmap.md`.
Compared at US V306 / Canada V150.

**Done (V156, 2026-12-26).** What comes next is in [canada-next-roadmap.md](canada-next-roadmap.md).

## Status (2026-12-26)

Built in five pull requests: V151 (#211), V152 (#212), V153 (#213), V154 (#214) and V155 (#215), then V156 for the survivor's CPP. The table below is the starting point, kept as it was written. What is
not there, or is simpler than the US feature:

- **The survivor's CPP** follows section 58 of the CPP Act since V156 (read in Justice Canada's own copy of the Act on GitHub). Quebec uses the same rule in place of the QPP's.
- **Figures that could not be read** on their own page have a stand-in and are listed, with the page to read, in [canada-figures-to-check.md](canada-figures-to-check.md).
- **The outside check** covers yearly income tax, CPP and EI on wages in Ontario, Alberta and Nova Scotia, from the CRA's own 2026 examples. Not compared with anything outside: the
  other seven provinces, the age, pension and dividend credits, gains, the OAS recovery and the benefits.
- **No automatic yearly plan:** the income lines and the optimizer card do that job, and a plan is used only after Apply.
- Left out of self-employment: optional EI, the QPIP premium and Quebec's deductions. Quebec's own minimum tax is not modeled.

## Where Canada stands

**Already the same.** Both planners share the results page, verdict and status bar, guidance and goals, undo, scenarios, market
scenarios, history and Monte Carlo, spending bands, guardrails, loans with start ages and months, the plan start month, children, the
wizard, search, the phone layout, Help, and the basic bond reserve.

**Canada only.** Pension splitting, the RRSP meltdown, FHSA, the income-tested benefits, the after-tax estate.

**Missing.** Everything in the table below.

| US feature | Canada today | Canada version | PR |
|---|---|---|---|
| Benefit amount "at full retirement age", adjusted to the start age | CPP and OAS are used exactly as typed, so moving the start age is not priced | A basis choice: "at 65" (adjusted to the start age) or "at my start age" | 1 |
| Survivor benefit rules | The larger of the two CPPs | The CPP / QPP survivor's pension with its combined maximum | 5 |
| Withdrawal timing | Every draw at the year's end | The reviewed plan, `docs/superpowers/plans/2026-11-28-withdrawal-timing-canada.md` | 1 |
| Income changes and unemployment | One salary until retirement | The same list, with EI in place of state unemployment benefits | 1 |
| Other assets (property, vehicles) | None | The same list; half of a property's gain is taxed | 1 |
| Income streams by owner and kind | All of it on Partner A's return as other income | Owner, and employment or other income | 1 |
| One-time income by tax treatment | Always tax-free cash | Tax-free, ordinary income, or capital gain | 1 |
| Accounts per partner | One RRSP and one TFSA balance, split in half for tax | RRSP / RRIF and TFSA per partner, each RRIF minimum on its owner's age | 2 |
| Contribution limits | This year's limit only | Unused RRSP and TFSA room carried forward; employer contributions use RRSP room | 2 |
| Self-employment | None | Both halves of CPP / QPP, optional EI | 2 |
| Alternative minimum tax | None | Federal AMT and the provincial add-on | 2 |
| Bond reserve glide, drop trigger, net sizing, cap, account split, bonds owned now, buying start | The basic reserve | The same settings, over RRSP and TFSA | 3 |
| Live withdrawal order and mix | Taxable, RRSP, TFSA; or smoothed | A tax-aware yearly choice that sees the OAS recovery, GIS and age-amount ranges | 4 |
| Cliff plan | None | A yearly plan that stays under those same lines | 4 |
| Conversion bracket and start-age search, schedule | A bracket table | RRSP meltdown amounts chosen year by year, with a schedule | 4 |
| Plan optimizer, Search deeper, market-history goals | None | The same card, ranked on the after-tax estate | 4 |
| Social Security claiming card | None | A CPP / OAS start-age card | 5 |
| Benefit-cut and tax-rate what-ifs | None | The same two controls for CPP / OAS and federal rates | 5 |
| Wizard, CSV, print, Help and worked examples for the above | Partial | Finished with each PR, then checked as a whole | 1-5 |

**Left out, because Canada has no equivalent:** ACA credits, Medicaid, Medicare and IRMAA; the 10% early-withdrawal penalty, Rule of 55
and 72(t); the Roth five-year clocks and basis; backdoor and mega backdoor Roth; filing status and "marry later"; inherited IRAs and the heirs' tax rate
(an RRSP is taxed on the final return, which the after-tax estate already prices).

## The pull requests

Five, in this order. Each leaves a complete planner.

1. **Pensions, income and life events.** The table's PR 1 rows, plus a known bug: the FHSA yearly cap is
   indexed although the law fixes it at $8,000. First because each item
   is independent, most of the code exists, and the later searches need start ages that change the benefit.
2. **Accounts per partner (built, V152; optional EI is left out).** The largest change to the engine's state. Before 3 and 4, so neither is built on the pooled balances and then
   redone. With an RRSP each, the meltdown can fill each partner's own bracket (in a couple it now fills neither), so that bug is fixed here. A saved plan's pooled balance becomes two equal halves, which is how it is taxed today.
3. **The bond reserve.** The shared code already takes the account split, the bridge and the owned bonds. Canada's defaults do not change. No bridge reserve: an RRSP has no early-withdrawal penalty.
4. **Withdrawal order and the optimizer.** The scoring and search move to `src/shared/core/`, with each country supplying its lines,
   candidates and end value. The year loops stay separate. If this cannot be reviewed as one PR, it splits into engine, then card. Also fix the small negative TFSA draw
   `withdrawStandard` can record in a down year (up to about $100, found by PR 1's review; it was there before).
5. **Claiming, what-ifs and a full check.** The CPP survivor's pension combined with the survivor's own (moved from PR 1: canada.ca gives only
   the maxima, and the formula, section 58 of the CPP Act, could not be read from the build environment on 2026-12-26), the start-age card, the two what-ifs, and an outside check of Canadian tax, which has
   never been compared with another calculator.

## Rules for building without the owner

- **Saved plans keep their results.** Every new setting starts at today's behavior. A bug fix is the only thing that may move a result, and the
  PR says which and by how much.
- **US results never move.** `tests/snapshots/us.json` stays unchanged in every PR.
- **Legal figures come from a primary source** (canada.ca, revenuquebec.ca, the statutes), recorded with the date read. A figure that cannot
  be read there is marked unverified in the PR and in `docs/next-batches-plan.md`; a feature that depends on one ships off by default.
- **Merge only when** `npm test` and the UI scripts pass in CI on the final commit, the diff has been reviewed, and `main` is merged in. Merging publishes
  to the live site.
- **Stop and ask only for** a change that would lose saved data, a change to US results, or a check that cannot be made to pass honestly.

## Choices already made

- Defaults stay as they are, even where the US default differs (withdrawal timing stays at the year's end).
- CPP and OAS stay "as typed" for a saved plan. A new plan starts the same way until PR 5.
- The optimizer ranks on the after-tax estate, as the meltdown table does today.
- Territories, disability benefits and moving between provinces stay out.

## Beside this work

The 2027 figures are on `claude/tax-year-2027-canada`, waiting for the owner to check seven official sites. These PRs keep to 2026 figures and put
new ones in their own tables, so that branch still merges.
