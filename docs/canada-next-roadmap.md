# Canada: what comes after parity

Written 2026-12-26 at US V306 / Canada V156, at the owner's request. It follows [canada-parity-roadmap.md](canada-parity-roadmap.md), whose five pull
requests and the survivor's-pension follow-up (V151 to V156, #211 to #216) are done. That file's "Rules for building without the owner" apply here too.

The planned order puts being right before being bigger. Six pull requests; each leaves a complete planner, and only the second needs the owner's browser.

| PR | What | Needs the owner | Size |
|---|---|---|---|
| 1 | Survivors, and the tax check that needs no browser | No | Medium |
| 2 | The figures list, Quebec's own rules, and the rest of the outside check | Chrome | Medium |
| 3 | Locked-in accounts (LIRA and LIF) | Provincial tables in Chrome; the federal part does not | Large |
| 4 | An automatic yearly tax choice, and withdrawals at mid-year | One decision (below) | Medium |
| 5 | Family accounts: spousal RRSP and RESP | No | Medium |
| 6 | Help: strategies with worked examples, and the formulas | No | Medium |

## 1. Survivors, and the tax check that needs no browser

**Done** (US V307 / Canada V157, 2026-12-26).

- **Already widowed.** A single person ticks "I'm widowed" and enters the late spouse's CPP at 65. They get the survivor's pension from today, by
  `survivorCppYearly`, and the start-age card takes it into account. The US planner has this (`ssWidowed`). Also open the Allowance for the Survivor to them from 60 to
  64: `benefitsFor` pays it now only after a death inside the plan.
- **A pension that pays a survivor.** A percentage per partner that goes on after a death, 0 by default as today. The pension code is shared, so the US planner
  gets the same field at 0.
- **More of the outside check.** The CRA's payroll guide examples for the provinces not yet tested: Manitoba, New Brunswick, Newfoundland and Labrador, Prince Edward
  Island, Saskatchewan, and British Columbia's July 2026 guide. They are on canada.ca, which can be read without a browser.
- **Done when** the published examples pass for all nine provinces outside Quebec, or each difference is explained, and a widowed plan matches a hand calculation.

## 2. The figures list, Quebec, and the rest of the outside check

Work down [canada-figures-to-check.md](canada-figures-to-check.md) in Chrome with the owner. The ones that can move a result by more than a few dollars come first:

1. The QPP survivor's pension, start-age factors and last contribution age (items 1 to 3).
2. Quebec's minimum tax (item 4) and British Columbia's paused brackets (item 10).
3. The provincial benefits (items 12 to 20).

Then compare whole households with outside calculators, in the same session: Revenu Québec's source-deduction calculator, the CRA's child and family benefits
calculator, and the government's Old Age Security estimator. Use at least one retired couple per province, one with a large gain, one with children and one receiving GIS.
Record each comparison as a unit test, as `tests/unit/canada/cra-payroll-examples.test.js` does.

- **Done when** the list is empty or each row left says why, and the help's "not checked" box is rewritten to say what was compared.

## 3. Locked-in accounts (LIRA and LIF)

**Federal rule done** (Canada V159, 2026-12-26). The provinces' own tables wait for Chrome (items 21 and 22 of canada-figures-to-check.md).

First among the new features: money from a former employer's pension often sits in one, and its yearly limit can decide whether an early retirement works.

- **Inputs, per partner:** the balance; whose law governs it (federal or a province; it follows the pension, not where you live); the age it starts to pay; the
  share moved out once where the law allows it. All empty by default.
- **Engine:** its own balance per partner beside the RRSP pool. It grows like the RRSP. Once started, each year pays between the RRIF minimum and the legal maximum.
  The forced minimum comes first and the rest is one more source in the draw order, capped by the maximum. An unlocked share moves to the RRSP, untaxed. Income counts as RRIF income
  (pension splitting, the pension credit, OAS recovery). After a death it passes to the survivor.
- **What must follow it:** the bond reserve's split, the after-tax estate, the plan optimizer, the net worth tiles, the cash-flow diagram, the timeline table and the CSV.
- **The rules.** Federal: Pension Benefits Standards Regulations, 1985 (SOR/87-19), sections 20 to 20.3, readable in Justice Canada's GitHub copy: income of at least the
  minimum and at most C/F (balance over an annuity factor) until the year of age 90, 50% unlocked once from 55, and small balances paid out from 55. Provinces: each
  regulator's own table, not readable from the build environment.
- **Order inside the PR:** the federal rule for everyone first, then a province only once its own table is read. A province not read says so beside the field.
- **Review:** Fable; it adds an account to the year loop.
- **Risk:** the engine keeps pooled balances and Partner A's share. A locked-in balance has its own cap for each owner, so it cannot join the pool.

## 4. An automatic yearly tax choice, and mid-year withdrawals

**Done** (Canada V160, 2026-12-26): the timing is in; the automatic choice was measured and left out.

- **Automatic yearly choice: left out.** On the 77 different households of the stored Canadian scenarios (`tests/snapshot_scenarios.js`), 56 keep money to the end. Their gain in after-tax
  estate over the same plan with no line:

  | Choice | Median | Middle half | Time for one plan |
  |---|---|---|---|
  | The best single order and line for the whole retirement | 5.0% | 1.9% to 8.4% | 0.1 s |
  | The best order and line chosen year by year, each year tested on the whole plan | 5.1% | 1.0% to 16.8% | 1.5 s |
  | The plan optimizer's quick search | 11.0% | 5.6% to 20.3% | 4.2 s |

  Where the optimizer gains over 1%, a choice for each year reaches about 57% of its gain. It did better in 8 of the 77 (four of them by over 7 points), because the quick search tries runs of three years or more and
  then simplifies. An automatic line would need at least 13 projections for every one the page runs now (history and Monte Carlo included), for about half of what one press of Search finds.
  Worth doing instead, later: start the optimizer's search from the year-by-year choice as well.
- **Mid-year withdrawals.** The setting exists (V151) and starts at the year's end; the US planner starts at mid-year. New plans now start at mid-year; saved plans keep theirs.

## 5. Family accounts

**Done** (Canada V161, 2026-12-26). Left out: the additional CESG for lower incomes (two CRA pages of October 2026 give different income bands), the learning bond, Quebec's and British Columbia's own grants.

- **Spousal RRSP.** A share of one partner's RRSP contributions that goes to the other's account. It uses the contributor's room and deduction; a withdrawal too soon after a contribution is taxed
  to the contributor. Most useful where pension splitting does not reach: before 65.
- **RESP.** A balance per child, yearly contributions with the federal grant, and withdrawals during the child's studies (the children list already has a student flag). Read the grant's
  rates and limits on canada.ca when building.
- Left for later: the RRSP Home Buyers' Plan, capital losses, annuities, the CPP death benefit and CPP sharing.

## 6. Help

**Done (V162):** five strategy pages and three formula pages in their own section, eleven worked examples and five example plans, all run by the Canadian engine at build time.

- **Strategy pages with a worked example, run by the planner's own engine at build time:** the RRSP meltdown, pension splitting, when to start CPP and OAS, draw order and the
  income line, locked-in accounts. The help's example engine already loads the Canadian planner (`scripts/lib/help/engine.js`).
- **Formulas:** federal and provincial income tax, the OAS recovery tax, the RRIF minimum, CPP and OAS by start age, the survivor's pension, GIS, the minimum tax, the after-tax estate.
- Removes the two "not written yet" boxes in `docs/help/pages/using/canada.md`. Last, so it describes the finished planner.

## Decisions for the owner

1. **Mid-year withdrawals (PR 4): new plans only, or saved plans too?** Recommended: new plans only, so no saved plan changes by itself.
2. **Chrome (PR 2, and the provinces of PR 3).** Until then PRs 1, 5 and the federal part of 3 can go ahead.
3. **The 2027 figures** ([roadmap.md](roadmap.md), "The 2027 tax-year refresh"). Put off by the owner on 2026-12-24. From 1 January 2027 both planners go on using 2026 amounts. The Canadian branch
   (`claude/tax-year-2027-canada`) was built before V151, so merging it now needs a pass over what V151 to V156 added: the minimum tax exemption, the CPP
   survivor's amounts, the RRSP and TFSA limits, and Alberta's supplemental credit. Recommended: do it in the same Chrome session as PR 2.
