# Locked-in accounts (Canada): design and plan

Date: 2026-12-26. PR 3 of [canada-next-roadmap.md](../../canada-next-roadmap.md). Status: **written after the first build**, because the owner's request for a reviewed
spec arrived while the code was being written. It is reviewed before the merge, and a decision found wrong here changes the code.

## The need

Many Canadians hold a former employer's pension money in a LIRA or a locked-in RRSP. It pays nothing until it becomes a LIF, and a LIF pays between a yearly minimum and
a yearly maximum. Entered as an RRSP, the planner lets an early retiree spend money the law does not let them have.

## The rules (federal law)

Pension Benefits Standards Regulations, 1985 (SOR/87-19), read in Justice Canada's laws-lois-xml on 2026-12-26; Income Tax Regulations s. 7308 for the minimum.

| Rule | What the planner does |
|---|---|
| Maximum, s. 20.1(1)(d): C / F. C is the balance on January 1; F is the value of $1 a year to the year of 90, at the November long-bond yield for 15 years, then 6% | `lifMaxShare(age)`; one bond yield for every year (3.49%, a placeholder: item 21 of the figures list) |
| From the year the owner turns 90: no maximum | Share 1 from age 89 on January 1 |
| Minimum: 1 / (90 - age) under 71, then the RRIF table | The same, on January 1's balance |
| Unlock up to 50% once, from the calendar year of 55, s. 20.3(1)(n) | One share per partner, in the first open year that is allowed |
| Small balance (up to half the earnings ceiling) may leave whole, from the year of 55; a LIRA too, s. 20(1)(f) | Always taken |
| After a death the money is the surviving spouse's | It joins the survivor's locked balance |

Each province has its own maximum, earliest age and unlocking. They wait for the owner's browser (item 22). The one that matters most: Quebec has had no yearly maximum from 55 since January 2025 (search results of 2026-12-26; its own page not read), so the federal cap can show a Quebec plan as short of money it could use. Until the provinces are in: the pension law can be chosen and is saved, and every choice uses the federal rule, which the field says.

## Decisions

1. **A balance of its own beside the pool.** The engine pools both partners' RRSPs and keeps Partner A's share. A LIF has a cap by its owner's age, so it cannot be a share of a pool.
   Rejected: a cap on the pooled draw (wrong when one partner's LIF is used up); a separate pool for each partner's RRSP (a rewrite of every reader).
2. **One "RRSP money" for the withdrawal rules.** The draws see RRSP stocks plus this year's LIF room as one balance, so the draw order, the income line, smoothing and the bucket
   strategy need no rule of their own. The LIF pays first, since only its room is lost when unused.
3. **Tax goes to the owner.** Each draw is split by what each partner can still draw from that bucket, and the split is fixed per draw.
4. **Stocks only, not in the bond reserve.** The reserve moves money inside an account, and the reserve's RRSP share means the pool. A LIF holder's own bonds are not modeled.
5. **Never drawn early just to use the maximum up.** Some people do that to free money. It is a strategy, not a rule, and a later step if wanted.
6. **At 0 the engine runs the arithmetic it ran before**, to the bit.


**Left out, on the safe side or small:** unlocking for hardship or low income (up to half the earnings ceiling a year), which an early retiree may qualify for; the first year's maximum by months (the planner gives the whole year, as if
the LIF opened on January 1); on past and random markets, an owner of 80 with all of a LIF in stocks.

## What can be wrong, and how it is caught

| Risk | Check |
|---|---|
| Money appears or disappears | A year-by-year balance over strategies, timings, deaths and unlocking; the reviewer's 7,200 random plans |
| Income on the wrong partner's return | Mirrored couples give the same plan; a two-draw case by hand |
| More than the maximum is paid | Property test on random plans |
| A plan "runs out" with money in a LIF | Correct when the cap binds (shown in the year table); a twin plan with the same money in an RRSP agrees when it does not |
| A province allows no LIF before 55, and the federal rule lets the plan start at 50 | The start age's tip says so; its rule waits with the other provincial ones (item 22) |
| Saved plans move | `canada.json` and `us.json` unchanged |

## Plan

1. `locked-in.js`: rules, then the run object. 2. Year loop: top of year, growth, draws, settlement, timing. 3. Tax split, estate, guardrail portfolio, reserve cap, plan-search gate and fingerprint, Monte Carlo seed.
4. Inputs, year table, CSV, report, summary. 5. Tests by hand. 6. Help, README, topic file, figures list. 7. Fable on the engine, Opus on the rest, full tests.
