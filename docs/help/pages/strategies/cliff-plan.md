---
title: The cliff plan
summary: Keep your income just under the lines where health insurance suddenly costs more.
related: health roth-conversions f-health-insurance f-medicare tax-aware-order
---
Most tax rules are gentle slopes. A few are cliffs. In {{year}} a couple with an income of {{aca.cliff.2}} can get a credit for marketplace insurance. With a dollar more, they get none. For the couple in the example below, that credit is worth about $10,000 a year. Medicare surcharges have steps like this too.

The cliff plan looks for years in which you can stay under a line by taking money from somewhere else, usually a Roth or cash. It is **on in every new plan**. It can only protect the insurance credit once you tick [[Model ACA premium subsidy]].

::: fits title="Tends to fit"
- You retire before 65 and buy insurance on the marketplace.
- You have money that doesn't count as income when you use it: a Roth, cash, or a brokerage account with small gains.
- Your income is a little above a line, not far above it.
:::

::: fits title="Tends not to matter"
- An employer covers you until 65.
- Your pension or Social Security alone puts you over the line.
- All your money is in traditional accounts, so there is nothing else to draw on.
:::

## A worked example

::: plan id="cliff-plan" /

## How the planner does it

1. It runs your plan once and notes which years come close to a line, or over it.
2. For those years it tries staying just under a line: where the insurance credit ends, Medicaid's limit, or a Medicare step. If your income is very low, it also tries going just *over* a line, to qualify for the credit or, from 2027, for Medicaid.
3. It keeps a change only if more is left at the end after tax, and the money doesn't run out sooner.
4. If [conversions](roth-conversions) are on, it also looks for the best size of them. That is why your bracket setting may seem to do nothing.

It makes the plan once, with your steady returns. The Historical and Monte Carlo tests follow it without knowing what is coming.

The line at the top of [[More results]] says what it decided, or “no steering helps this plan”.

## Risks and trade-offs

- **Real income is hard to hit to the dollar.** A fund's year-end payout can push you over. Leave yourself some space.
- Spending the Roth now means less tax-free money later.
- Congress has changed these lines several times. A plan built around them needs a yearly look.

## Try it

1. Open [[Benefits]], then [[Healthcare before Medicare]], and tick [[Model ACA premium subsidy]].
2. Open [[Strategy]]. Untick [[Cliff plan]], read the result, then tick it again.
3. Open the [cash flow diagram](more-cards) for one of the years it names.
