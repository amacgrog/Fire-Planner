---
title: State income tax
summary: The steps the planner takes for any state.
related: state-tax f-income-tax not-modeled
---
Every state has its own rules. The planner keeps a table for each and works through the same steps. [Pick your state](state-tax) to see its amounts.

::: formula id="state" title="State income tax" source="planner-rule" row="State income tax"
```
state income = pay + pensions + interest and dividends + gains + withdrawals + the part of Social Security the state taxes
             − retirement income the state leaves out
             − standard deduction and exemptions
tax = the state's rate or brackets × state income − credits
```
::: example id="illinois" /

::: example id="virginia" /
:::

**In later years** brackets and deductions rise with inflation only where the state's law says so. Planned rate cuts are included where the law already sets a date.

::: formula id="separate" title="Couples taxed separately on one return" source="planner-rule" row="Spouses taxed separately on one state return (AR, DC, DE, KY, MS, MO)"
```
tax = \smaller{tax on the couple together}{tax on each partner alone, added up}
```
:::

This is a simplified estimate **on purpose**. What is left out, and why, is on the [state income tax page](state-tax).
