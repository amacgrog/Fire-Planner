---
title: Medical costs and HSA
summary: What you pay for care yourself, how it changes with age, and a health savings account that pays it first.
related: health spending f-contributions f-medicare
---
Open [[Benefits]], then [[Medical costs and HSA]]. This group is in the US planner only.

## Enter your medical costs

[[Medical care, per year]] is what your household pays for care itself: deductibles, co-pays, dentist, glasses, medicines. Enter one yearly figure for everyone, in today's dollars.

**Don't count anything twice.** If these costs are in [[Annual household spending]] today, take them out there first. Then enter them here. If you'd rather leave them in your spending, enter 0 here, but then an HSA can't pay them.

These stay in their own boxes: insurance premiums, Medicare and long-term care ([Health costs](health)).

The figure rises with inflation plus the extra healthcare growth you set. If you model one partner's death, half of a couple's medical care remains from that year.

## Costs that change with age

Press [[Add a medical cost change]] for a costly few years, or for higher costs from an age. Give it the ages it covers and the **new yearly total**, not the difference. It replaces the figure above between those ages. If two overlap, the one that started later counts. Ages are Partner A's.

## Enter an HSA

Tick [[I have an HSA]]. Each partner has their own account, because an [HSA](term:hsa) always belongs to one person.

1. [[Partner A HSA balance]]: today's balance. Don't also count it under Savings.
2. [[Partner A yearly HSA contribution]]: your own money for the year.
3. [[Partner A employer HSA contribution]]: what the employer adds. It is not part of your pay above. A self-employed partner has no such box.
4. [[Health plan covers]]: one person or family. This sets the yearly limit.
5. [[HSA starts to pay]]: [[As costs come up]], or [[Once retired]] if you want to let it grow while you work. For a couple, “retired” means both of you.

## What it pays, and in what order

The HSA pays before any other account does, and nothing it pays is taxed. In this order:

1. Your medical care and long-term care.
2. The standard Medicare Part B premium, {{partb.month}} a month in {{year}}, once the **owner** of the account is 65. If you entered a lower Medicare cost, it pays no more than that.

What the HSA can't cover comes from your income and your other accounts, as with every other cost. If you both have an HSA, both pay, in proportion to what is in them. Two people who aren't married each pay from their own: half of the medical care, and their own long-term care and Part B.

It doesn't pay the Medicare surcharge, a supplement or drug plan, or insurance before 65. In a year when a self-employed person can deduct health insurance, it pays no Part B, because the same dollar can't be deducted twice.

## Limits

In {{year}} an HSA can take {{hsa.self}} for one person or {{hsa.family}} for a family, **the employer's money included**. From 55 each owner can add {{hsa.catchup}} to their own account. A married couple with a family plan shares one family limit. The planner cuts what is over the limit: your own money first, the employer's only if it is over the limit alone. The limits rise with inflation, but not the extra from 55.

Your own money is also held to the pay you have left after the health premium and your traditional retirement contributions. A self-employed person's is held to the profit left after half of the self-employment tax and those contributions.

Contributions stop when the pay from your main job stops, and at Medicare. The planner stops them at 65, or later if you still have insurance from an employer and don't collect Social Security yet. If you are self-employed, they stop at 65.

## Tax while you work

- **Employee:** the planner assumes your contributions go through payroll. They are then free of income tax and of Social Security and Medicare tax.
- **Self-employed:** they lower your income tax, not your self-employment tax.
- **The employer's money** is not income to you.
- Lower income can also help with the [health insurance credit](f-health-insurance) and the [Medicare surcharge](f-medicare).
- What the HSA paid can't also be deducted as a medical expense. The planner leaves it out.

**California and New Jersey don't follow the federal rule.** There the planner adds your contributions, the employer's, and the account's dividends to the income your state taxes.

::: notchecked id="hsa-new-jersey" who="person" what="New Jersey's treatment of HSAs comes from other people's summaries. The state's own site could not be reached. A person with a browser should confirm it there. California's was read in the state's own instructions."
:::

## One year, with and without

::: example id="hsa-year" /

The gain in this one year is the tax saved. Over many years there is a second gain: growth inside the HSA is not taxed, and neither is a withdrawal for care.

## What it changes

The year-by-year table gets an **HSA** column with the balance at the end of each year. The cash-flow chart and the diagram show what came from the HSA and what went into it. The chart counts medical care under healthcare, the diagram names it, and [Export CSV](save-print-undo) has all of them for every year. The balance counts in your savings and in your net worth. It is invested in stocks like your other accounts, with no part in the bond reserve. It stays out of the [guardrails](guardrails), as does what it pays.

When one partner dies, the other takes the account over. What is left at the end of the plan is taxed to your heirs as a 401(k) would be.

## What it leaves out

- **The HSA pays health costs only.** From 65 you could use it for anything and pay just the income tax. The planner never does that. So a plan can run out of money while there is still a balance in the HSA. If that happens, look at the balance: it is money you could use.
- Paying yourself back later for old receipts.
- Using it for something else before 65, with income tax and a 20% penalty.
- The limit by months in the year you turn 65 or change plans, and contributions after you stop work.
- COBRA premiums and the Medicare surcharge paid from it.
- A part of the account kept in cash.
- Whether your health plan allows an HSA. It must be a high-deductible plan. Ask your insurer.
- In California and New Jersey: gains when investments inside the account are sold.

## Common mistakes

- **Leaving the same costs in household spending.** They are then paid twice.
- **Adding the HSA to your Roth IRA balance as well.** Older versions of these help pages suggested that, before the planner had an HSA. Take it out again.
- **Entering premiums as medical care.** They have their own boxes.

::: inputs group="Medical costs and HSA" /
