# Canada V207: a pension split that sees the year's own withdrawals

PR 4 of `2027-01-01-canada-split-speed-cpp-estimate-grid.md`; where they differ, this file wins. Written at main `3e3fb51` (US V349 / Canada V206). Nothing in the US planner changes.

**Reviewed by Opus (2027-01-02); its findings are worked in:** a redraw that draws less can leave more split than half (now checked and drawn again), a spousal RRSP's attributed draws counted as splittable, "never more tax" claimed too widely, the two lower couples explained, a looser accuracy figure, and stronger tests.

**As built, what differs:** the need of a redraw moves by the change in the tax before the draws *with the year's sale for the bond reserve in it* (the code review found up to $5,858 lost in a year without it), and a year drawn again is split a last time for its final draws, the saving going to cash. Measured with the built code: of 190 random couples 33 gain more than $500; the example gains $3,182; its search takes 10.8 s against 6.7 to 7.5 s.

## The error

`buildTaxProfile` (`src/canada/core/income/year-stages.js`) solves the split from the income known before the year's draws. Two things are missed:
1. **The amounts.** A large RRSP / RRIF draw, a taxable sale or a meltdown lands on incomes that were split without it.
2. **What can be split.** From 71 the planner counts the whole RRIF draw for the pension credit (`RRIF_PENSION_AGE`), but lets only the yearly minimum be split. The help page says so and calls the tax a little too high.

Both make plans with splitting on look worse than they are. In the page's example the plan gains $3,200 after tax in today's dollars.

## The rule (read 2027-01-02)

- **From 65, all a RRIF or LIF pays counts, above the minimum too.** The federal worksheet for line 31400 starts from all of line 11500 and takes off, for a RRIF, only what was transferred on; T1032 line 1 takes its line 8; guide T4040
  says box 24 (the excess) "is for information purposes only". No page says it in so many words: this is a reading of the forms. (canada.ca: `5000-d1-25e.txt`, `t1032-25e.txt`, T4040, line 31400.)
- **An RRSP withdrawal never counts** (T4RSP box 22 is on the not-eligible list of line 31400). Half at most. The age is that on December 31.
- **Quebec:** the spouse who gives must be 65 at year-end; line 122 takes RL-2 box B, LIFs included. Revenu Québec's site refuses automated reading, so this rests on search extracts, as the existing `quebecKeeps` does. The draw rule above 71 is the same as the federal one.

## Design

**Eligible draws: from 71**, as the pension credit already counts them (`RRIF_PENSION_AGE`): what each partner took from their own RRSP / RRIF this year, the meltdown included. `extraDrawA` is who is TAXED on a draw: with a spousal RRSP it moves the other partner's attributed draws to the contributor. Those
are an RRSP's money and count for neither. One helper gives both partners' eligible draws, and `incomeTaxCA` uses it for the pension credit too, where the same mistake is in the live planner (only with a spousal RRSP, recent contributions and a contributor of 71 or more). See "For the owner" on 65. Not counted: a LIF's pay above its minimum from 65 to 70 (real couples can split it).

**Three steps in a year**, only for a couple with splitting on:
1. **The split before the draws, as today.** It sets the year's first tax, the cash flow and the meltdown's room. Its 96-cell search is unchanged, so a year without draws or meltdown gives today's numbers to the last bit.
2. **After the meltdown is sized, split again with it**, before the year's first tax. The meltdown's size stays the one the first split gave. The new split is taken only if `taxFor` is lower (the solver does not see dividend credits, gains or benefits).
3. **In a year that draws, after the draws:** split again with the draws and the taxable half of the year's gains (half to each, as `incomeTaxCA` taxes them).
   - Lower tax by more than $50 in today's dollars: put the accounts back as they were before the draws, set the new split, and draw once more. The need is today's plus the change in the tax with nothing drawn, so spending is the same and the couple simply draws less.
   - Lower by less: keep the draws, take the new split, and the saving goes to the year's unpaid need, then to cash (shown as the cash top-up, as `bankOvershoot`'s).
   - Not lower: keep the split the year has, and price the year again (the scratch objects hold the rejected one). The comparison is `taxFor` on the same draws, so benefits, the minimum tax and the gains count. For the same draws a new split never costs more; the redrawn year can, see below.
4. **After a redraw, hold the half.** The couple drew less, so half of the eligible income may now be below the transfer (the review: 167 of 1,696 redraws, by up to $11,513 in one case it named). Then split again, take it even if the tax rises, put back and draw a second and last time. If the transfer is still over the half (the review's worst: $183),
   it is cut to the half and the tax difference is paid by one more small draw in the standard order, with no put-back: more draws only raise the half. So the final year is always within the law and paid in full.

At most two redraws. A short first year (a plan that starts mid-year) skips steps 2 to 4: its benefit share is worked out from the tax before the draws.

**With an income line** the split decides whose income is how far under the line, so a better split can free room and the year then draws more RRSP and pays more tax now. That is the line doing its job, not a fault.

**The records.** `flow`, the guardrails' yearly draw and `firstWithdrawal` keep the tax before the draws, as today.

**Code.**
- `buildTaxProfile` returns `split`: null, or what the later solves need (the two totals, the eligible amounts, OAS, children, `splitPay`, the transfer). Two functions beside it: `splitWithDraws(ctx, split, profile, trad, gains)` returns the transfer, `setSplit(ctx, split, profile, x)` writes the six profile fields a transfer touches (`otherA/B`, `penA/B`, `provShift`, and `split.x`). `buildTaxProfile` uses `setSplit`'s rule too, so there is one copy.
- **Put back before a redraw:** every field of `bal`, `wd`, the LIF run (`locked`) and the profile, copied just before the draws. The draws and the reserve refill are one function called once to three times, not a second copy of the code. `settleLocked`, `bankOvershoot` and the depletion and home ages stay after it.
  A new mutable that the draws write must join the copy: the comment there says so, and a test checks it (below).
- **The cheaper solve** (`solvePensionSplit` with a `start`): 32 cells, the equal-income transfer and the start, then ten golden-section steps around the best. On 915 real post-draw solves it missed the full search by at most $1.33 a year, on the review's 600 others by at most $6.67, with 47 pricings for 133. 24 cells missed by up to $23. `start` joins the memo key
  and the memo's object; the full search is what runs without one.

**Left out.** Fewer cells for the first split (72 and under missed by $26 to $420 in made-up returns) and the tie rule of the series plan (seeing the draws removes its cause).

## What it does (prototype)

Random couples with splitting on (`docs/validation/outside-check/canada/random-plans.mjs`), after-tax estate in today's dollars, against solving and redrawing until nothing changes:

| 190 couples | mean distance | worst |
|---|---|---|
| Today | -$2,384 | -$80,579 |
| One redraw, half not held after it | -$29 | -$2,407 |
| (another 90) split again, never redraw | -$1,564 | -$42,506 |

The reference itself does not hold the half after its last redraw. Against one that does, over 208 couples, the review put the plan with step 4 at a mean of +$28 (one redraw only: +$30), with 64 more redraws in 26 couples. Measure this table again with the built code.

33 of 190 gain more than $500, the most 13% of the estate; most couples have nothing to split or draw little. Three end more than $100 lower. The one large case (-$22,253, seed 8025) has guardrails on: the tax saved lets them raise spending by $30,443 over the plan. The other two (-$935, seed 5042; -$276, seed 6044) draw the RRSP first up to an income line: the split frees room, and they draw more RRSP in the early years (see above).

**Time.** The example's plan search: 7.3 s today, 11.1 s with one redraw (15 to 17 s before V204); step 4 adds about 7% (the review's machine: 6.4 s today, 9.9 and 10.6 s). Almost all of it is the solve after the draws: those incomes differ between runs, so the memo seldom helps. Splitting off: unchanged.

## For the owner: count RRIF draws from 65?

The planner keeps the money in an RRSP until 71. A couple can open a RRIF at 65 with part of it and split what it pays; that part must then pay a minimum every year. Counting that would add roughly another $11,400 to the example (without the minimums, or the pension credit from 65), and over $500 to 26 of the 190 couples ($168,000 to $224,000 in the two largest). **Recommended: not in this PR.** It changes what the planner assumes people do, and it touches
the pension credit, the meltdown and the RRIF help pages, for single people too. If wanted, it is its own PR, perhaps as a setting. The help page keeps telling people they can do it.

## Tests

`tests/unit/canada/split-after-draws.test.js` (Vitest), each with a hand check or two runs in one process:
- A year with a RRIF draw at 72+: the row's tax equals `incomeTaxCA` of the two returns written out with that transfer. A draw at 70 adds nothing to what can be split; at 71 it does. Each partner's age counts for their own part only.
- **The half, on every final year** of 150 random couples: the transfer is at most half of pension, minimum, draws and meltdown that count. Seeds 6041 (age 71) and 2032 (age 73) are in the set: without step 4 they break it.
- A spousal RRSP: Ontario, A 73 with no RRSP, B 66 with $900,000, `spousalPastA` $60,000: the step changes nothing, as without attribution; A's pension credit does not count the attributed draw.
- No draws and no meltdown, splitting off, a single person, years after a death, a short first year: rows identical to a run with the step switched off (`ctx.test.splitBeforeDraws`, test-only).
- Spending is the same and paid in full in both; the cash of each year balances (income + draws = spending + tax + saved) with a redraw, and with a small saving banked.
- Put back in full: with the step's gain forced (a test-only flag that redraws with the same split), the year is the same double as one draw, in the standard and bucket modes, with LIFs, a spousal RRSP, smooth withdrawals, `rrsp` order with a line, a reserve refill and home equity. This is the test that fails when a new mutable is forgotten. A second flag redraws with another split and then with the first again, which also catches a split field left behind.
- For the same draws, a new split never costs more, over the random couples (step 4 is the exception, by law); Quebec before and after 65.
- The search with a start: within $10 of the full search on 300 returns from seeds not used above; `start` joins `split-memo.test.js`'s list of key fields.

Mutations to try: no put-back of the basis, of `locked`, of `drawnA`; eligibility from 65; gains counted in full; the need not adjusted; step 4 removed; attributed draws counted; no new pricing after a rejected split.

**Gates.** `canada.json` moves only in scenarios with splitting on (listed in the commit with before and after); `us.json` and both US pages do not move. The example's plan search takes at most 1.8 times today's, both timed in one process; `tests/bench_canada.js`: splitting off not slower. Over the same 190 couples, none worse by more than $1,000 without guardrails or an income line.
The help's worked example `ca-splitting` rebuilds with new figures: check its claims still read right.

## Docs

`docs/help/pages/canada-section/ca-pension-splitting.md`: the first bullet loses "before that year's extra withdrawals"; the last-but-one (beyond the minimum isn't split) goes, replaced by: from 71, up to half of all a RRIF pays can be split. The page's "before 72" and the new "from 71" must agree: the planner's RRIF starts the year a partner turns 71. Also `f-ca-tax.md` if it repeats either, `docs/architecture/canada-tax.md` (the split: three steps, what is put back, the cheaper solve), `canada-draw-plan.md` if it names the yearly order, `test-inventory.md`, `README.md`,
the setting's info bubble in `src/canada/index.html`, badge V207, `tests/engine-purity.json` if the memo's entry names its key.

## Order

Opus review of this plan, fixes, then build: the solve with a start, the two functions, the loop, tests, docs. Full run on GitHub, Opus review of the diff. The PR and the merge wait for the owner.
