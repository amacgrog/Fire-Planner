# First-user trust review, 2026-12-25 (US V274 / Canada V134)

Two questions: what makes a first-time visitor doubt the numbers, and do the numbers deserve the doubt? Nothing under `src/`
changed. The scripts are in [outside-check/](outside-check/).

## Verdict

- **The US engine's core holds up.** Federal tax, a whole projection and the historical backtest all agree with calculations made
  outside the planner.
- **State tax is the weak part.** Two state rules undercharge early retirees by tens of thousands of dollars, and one overcharges.
- **The bigger risk to a visitor is what goes in.** Ordinary typing can turn an amount into one 100 to 1,000,000 times too large,
  with no warning.
- **Canadian tax was not confirmed.** The outside package found for it has almost no 2026 figures.

## What was tested

| Check | Compared with | Result |
|---|---|---|
| Federal income tax and taxable Social Security, 2026: 1,224 random households | PolicyEngine US 2.273.0 and Tax-Calculator 6.9.1 (tax); PolicyEngine (Social Security) | All 1,224 within $1 |
| Whole projection: 3 retired households in Texas, 25 to 33 years | A replica written from the method card's text | Two within 0.2% in total savings in every year printed; the third runs short at 94 in both |
| Historical backtest: all stocks, 30 years, six spending levels, 66 start years | Shiller's monthly data, not the planner's dataset | 61 vs 62 of 66 succeed at a 4% start; 0 to 2 start years differ at each level |
| "You could spend about $12K more" (example plan) | Reruns at higher spending | +$12K lasts; +$13K runs out |
| State income tax: 960 of those households (40 taxing states and DC, less MD and IN) | PolicyEngine US | 53% within $5, 69% within $100, 89% within $500 |

Not covered: inputs the random households lack (children, self-employment, itemized deductions beyond state tax, ACA credits,
IRMAA), working years in the whole-projection check, the cliff plan and the optimizer, Monte Carlo, and all Canadian tax. Maryland and
Indiana are left out because the planner adds county tax. The nine states without a tax on this income match exactly.
PolicyEngine and Tax-Calculator are other people's software, so those two checks are independent. The replica and backtest were
written by an AI assistant that had also seen parts of the planner's source, so they are weaker evidence. This is not a professional audit.

## Wrong numbers to fix first

1. **Amounts typed or pasted normally are misread, silently, in both planners.** `src/shared/ui/inputs/money-format.js` deletes every
   non-digit, and nothing range-checks dollar fields.

   | What the person does | What the planner stores |
   |---|---|
   | Pastes `$120,000.00` | $12,000,000 |
   | Types `120k` | $120 |
   | Clicks or taps once in a box showing `$100,000`, types `120000` | $101,200,000,000 |

   One wizard run reached a $1.1 trillion retirement and the verdict was still "Comfortable". Fix: drop cents, accept `k` and `m`, select
   the whole amount on focus, and flag implausible dollar amounts beside the field.

2. **Michigan and Maine exempt early withdrawals.** Both rows set `traditionalMinAge: 0`. Michigan Treasury requires age 59½ (or a 72(t)
   schedule, death or disability) for an IRA. Maine's Schedule 1S leaves out IRA distributions that owe the 10% federal penalty
   (search excerpt; the site refuses automated downloads, so read the form). For someone who retires at 45 on a 401(k), tax to
   59 is too low by:

   | | Single, $55K spending | Couple, $80K spending |
   |---|---:|---:|
   | Michigan | about $48,000 | about $62,000 |
   | Maine | about $54,000 | about $56,000 |

   These set the minimum age to 59½ for everyone; a 72(t) schedule would qualify earlier in Michigan.

3. **Idaho has no 0% band.** The planner taxes the first dollar at 5.3%; the 2025 schedule starts at $4,811 single and $9,622 joint, so it overcharges
   about $250 and $510 a year. Confirmed in the State Tax Commission's 2025 individual income tax instructions (EIN00046, 03-02-2026: subtract
   $4,811 or $9,622, then multiply by 5.3%). The 2026 amounts were not found; the 2025 ones are the closest published.

4. **Other state differences to read next**, not yet decided either way. The cause given is a guess from the size of the gap:
   - Massachusetts, the default state: $100 per worker too high (the deduction for up to $2,000 of payroll tax).
   - New Jersey: up to about $1,500 too high for some retirees (the rest of its retirement exclusions).
   - Wisconsin: about $1,400 too high for some couples of 67 and over.
   - Alabama: about $300 to $550 too high for retirees of 65 and over (the exclusion for retirement income).
   - West Virginia: $367 per person of 65 and over too low.
   - Oklahoma: $450 too high before 59½.
   - Virginia: about $257 too high for two-earner couples.
   - High earners in Colorado, Rhode Island and Maine: about $660 to $4,900 too low in some cases (deduction phase-outs). Oregon is at most
     $520 too low and Minnesota $405.

   Correction, 2026-12-25: the first version took state tax as total tax less a Texas household's, which mixed in the federal deduction for
   state tax and overstated the high-earner gaps (Oregon, Minnesota, Connecticut). These figures use the planner's state tax directly.

## Why a first-time visitor would doubt it

1. **The headline seems to contradict itself.** "Comfortable" sits above "Investable at retirement $1.4M" and "Nest egg for your
   retirement $2.3M, 15% funded". A visitor reads: I need $2.3M, will have $1.4M, and that is fine? Part of the answer is that the
   nest egg covers full spending while the projection also counts $60,000 a year of Social Security. The screen never says so.
2. **"Get started" leaves the example's life in the plan.** It never asks for state, housing or Social Security. A single renter
   ends with a $450,000 house, a $300,000 mortgage, Massachusetts tax and $2,500 a month of Social Security. A line says "15 of 29
   estimated", but the verdict above it is just as confident as for a finished plan.
3. **The evidence is buried.** "How this was checked" is near the end of a long method section, in a card at the bottom that is closed by default.
   The top bar links only to limitations. The landing page mentions no checking at all.
4. **Nobody can check a year by hand.** The tax is one number a year. There is no view of the income, deduction, bracket and credit lines behind it.
5. **Neither the source code nor a place to report an error is linked**, though the project is public.
6. **Precision is oversold.** "Held up in 97% of historical markets" rests on overlapping stretches of one country's past, and the table prints
   100-year-old balances to the dollar.
7. **Smaller:** the first row (age 48) shows the balance after a year, so $200,000 of 401(k) reads as $280,240 with no "end of year" label; and
   "You could spend about more than $100K more a year" is garbled.

## What to do, in order

From the full US audit (eight parts, finished 2026-12-25; every finding: `docs/validation/2026-12-25-audit-findings.md`). (R) means rechecked in
the page, the code or a primary source by the reviewer; the rest are the auditors' results.

A second, independent review then tried to disprove the findings (2026-12-25). Federal, projection and headline: 24 confirmed, 6
deliberate, 2 overstated. State: 37 confirmed, 27 where the behavior was confirmed but not the law, 1 overstated, 6 unsure, 35 not reached.
Page: 37 confirmed, 3 overstated, 3 deliberate, 2 unsure. The list below includes its corrections. It is ordered for an ordinary visitor
with a mouse or a phone.

**1. A first-time user gets a wrong or misleading answer**
1. Dollar boxes misread cents, "k" and click-then-type (R). Handled in a separate session.
2. The example values flatter the plan and "Get started" never asks for them: Social Security, home costs, health costs, state. With home
   costs of $6,900 and health costs of $29,000 a year the example goes from Comfortable to Tight with about $3,000 of room; it becomes Short only with
   lower Social Security or returns as well. Ask, and mark what is left as an example value.
3. "Investments last / no projected depletion" while investments are at $0 and the house is being spent (R). Say when the home takes over;
   show spending room with and without it.
4. Importing a plan does not open it and removes the "example" banner, so the example reads as the person's own answer (R).
5. Blank boxes: an empty mortgage term means no payments (R), an empty Social Security start age pays from today (R). Limits not
   enforced: a loan term of 360 (months typed as years) and a Social Security start age of 55 are accepted (R).
6. Rare, needs a hand-made or damaged file:  a text age blanks the page on every reload (R), "$90,000" as text gives a broken total that says Comfortable. Old pooled
   balances are dropped on purpose, but the tip says older exports keep working. An absurdly large typed number freezes the page.

**2. Wrong calculations**
1. Medicare high-income surcharges never grow (R): about $20,000 to $31,000 over 30 years for the lowest-tier couple.
2. Spousal Social Security too high when the lower earner claims late (R): $2,880 a year in the example.
3. Early retirement withdrawals untaxed in Michigan (R) and Maine: to about $4,700 a year.
4. Alaska and Hawaii use the mainland poverty line (R): can cost the whole health insurance credit.
5. Rent (R), property tax, insurance and wages ignore each historical path's inflation.
6. Dividends treated as capital gains by state tax (R): eight states, one line of code. Most
   cases are tens to hundreds of dollars; Washington matters only above $278,000 of gains and dividends a year.
7. No alternative minimum tax (R): $3,220 or more on gains of about $1 million.
8. The other out-of-date or wrong state rules, then the simplifications the $500 rule selects (below).
9. Michigan gives each spouse the full joint limit (R, in the code): about $2,250 too low for a couple drawing $100,000 each. Its note admits it.
10. Smaller: the itemized deduction limit (R), Roth conversions after a down year, withdrawals required past 100.

**3. Labels and wording**
1. "Today's dollars" balances 1.2% to 2.5% high, depending on the price date meant (settled by the owner on 2026-12-25: end-of-year prices; done in V295 / Canada V142); "Investable at retirement" is a year late; "Estimated early retirement age" a year or two early;
   "last through" gives Partner A's age unnamed; "every 1928-2025 starting year" is 41 of them in the example (R).
2. The nest egg leaves out Social Security and income tax (a recorded choice) without saying so.
3. Stale text: spousal benefits "not modeled" (R), "autosaved" on a first visit, the "Get started" spending tip.
4. A "Can I trust this?" link beside the verdict, with the copy below; "Show the math" for a year; the outside tax comparison in CI.

**4. Accessibility** (last: items 1 and 2 affect keyboard and screen-reader users only; the dark-mode link affects everyone)
1. "Get started" does not take keyboard focus: 65 Tab presses to reach it (R).
2. The whole results area is one live region, so the verdict is buried (R); on the phone a verdict change is not announced.
3. Chart values need a pointer; the dark-mode Social Security link has too little contrast.

**What held up:** ordinary federal income tax (3,452 of 3,480 new households within $1 of an outside calculator, alternative minimum tax set
aside); money conservation in 8,000 random plans; spending room, retirement age, optimizer and claiming answers against brute force; export and
import of eight plans; no code ran from a hostile plan file; no network requests.

**Open:** Canadian taxes and benefits are not audited. Shared code (dollar boxes, import, labels, accessibility) probably has the same problems
in the Canadian planner. The stock and bond returns were not checked against their stated source. No real screen reader or phone was used.

## Draft copy: "Can I trust these numbers?"

Use it only after groups 1 and 2 ship, with the state line updated to match.

> **Trust the arithmetic more than the forecast.**
>
> **Checked against outside software.** Federal income tax matched two independent tax calculators to within $1 for all 1,224 test
> households. The 30-year market history test agreed with a separate dataset in at least 64 of 66 starting years.
>
> **Less certain.** State tax is an estimate: about two in three test households were within $100 a year of an outside calculator. Canadian tax
> has not been compared with outside software.
>
> **What nobody can know.** Future returns, inflation, tax law and your own spending. Those matter more than any calculation here. Try
> a lower return and a crash before you decide.
>
> **Who made it.** Built with AI assistance. It has not been audited by a tax or financial professional. The code and the tests are public.

## Rerunning

From an empty folder: `node <repo>/docs/validation/outside-check/households.mjs` and `projection.mjs`; then `replica.py`; `backtest.py` with
Shiller's `data/shiller.csv` (github.com/datasets/s-and-p-500, `data/data.csv`). In environments with `policyengine-us` and `taxcalc`:
`policyengine_check.py fed`, `0` and `1`, `taxcalc_check.py`, then `compare.py`. `state-impact.mjs` gives the Michigan, Maine and Idaho costs.

## How the state findings are sorted

The planner simplifies state taxes on purpose (owner, 2026-12-25): similar rules in different states were modeled with one shared rule, and
items such as credits were left out where their effect on a projection was judged small. So the 75 differences the three state auditors reported
as errors are sorted into two groups (all the states, 2026-12-25; the sorting is by what kind of difference it is, not by a record of
each decision).

Recorded owner decisions (`docs/next-batches-plan.md`, "7D: all remaining states and DC" and "O6: items left out, with reasons"; PRs #9 and #18):
circuit breakers and income-tested property-tax or renter credits, state itemized deductions, short-term gains, blind or disabled status,
public or military pension differences, local taxes outside MD and IN, revenue-triggered rate cuts, and the federal and state earned income
credits and the Saver's Credit. The audit does not count these as errors. Pennsylvania's exemption of 401(k) money drawn after work stops is
also deliberate (PR #18, item O3). No recorded decision was found for the dividend treatment, separate filing on one return, Maryland's 401(k)
exclusion and senior credit, Nebraska's cap, or the other items named in the first group below.


- **44 simplified or left out** (a missing credit or deduction, a spouse's separate filing, a rule shared between states). Not errors by
  themselves. The questions are whether the effect is really small, and whether the user is told. Ten can exceed about $1,000 a year in the
  cases run or by their maximum: Washington (qualified dividends under the gains excise, up to $5,940), Maryland (no pension exclusion for
  401(k) withdrawals, up to $3,200 a person; senior credit, up to $1,757), Georgia (investment income outside the retirement exclusion, up to
  $2,900), Nebraska (tax not capped at the federal tax, up to $2,840), District of Columbia and Delaware (no separate filing on one return, up to
  $2,725 and $1,016), Minnesota (marriage credit, maximum $1,894, $260 seen), New Jersey (other retirement income exclusion, up to $1,700) and
  Colorado (deduction add-back above $300,000, up to $1,474, already disclosed). 36 of the 44 are not mentioned on screen.
- **31 wrong or out of date** (the rule is modeled, but with a wrong condition, an old figure or a law since replaced). These are errors
  whatever the simplification policy: for example Michigan and Maine (early withdrawals exempt at any age), Pennsylvania (401(k) deferrals),
  Idaho (0% band), Arkansas (top rate), Utah (credit indexed) and North Carolina (enacted cuts).

### Which simplifications to fix

Owner's rule (2026-12-25): $500 or more a year counts, because it adds up; a special credit that needs its own type of calculation stays out.
Applied to the 44 (dollar figures are the auditors' highest, not typical):

- **Fix: $500 or more, and an existing calculation nearly covers it.** Dividends counted as capital gains (Washington $5,940 but only with gains above $1.28 million, Missouri $940,
  South Carolina $688, Arkansas $585; the same fix covers the smaller Wisconsin, New Mexico, Montana and Arizona cases); Maryland 401(k)
  withdrawals from 65 ($3,200 a person without Social Security, $1,320 with $24,000 of it; `employerPlanOnly` exists), senior credit ($1,757) and exemption phase-out ($540); Georgia
  investment income in the retirement exclusion ($2,900); the 65+ deductions of Montana ($656 a couple) and Alabama ($600 a couple).
- **Leave out, and say so in the state's note: needs its own calculation.** New Jersey's other
  retirement income exclusion ($1,700), Minnesota's marriage credit ($1,894 maximum), Colorado's add-back above $300,000 ($1,474, already
  noted), Montana's unused deduction against gains ($966), Wisconsin's married-couple and property tax credits ($780), and the health
  premium subtractions (Wisconsin $670, Idaho $516). Vermont's private pensions ($760) fall under the recorded decision not to tell public
  pensions from private ones.
- **Decided by the owner on 2026-12-25, after this review:** each spouse taxed separately on one return is built, as one calculation for
  the District of Columbia ($2,725), Delaware ($1,016), Arkansas, Mississippi, Missouri and Kentucky; Nebraska's cap at the federal tax ($2,840),
  first listed under "Leave out", is built too; and balances in "today's dollars" use end-of-year prices.
- **Leave out: under $500** and not covered above.

Most state sites refuse automated reading, so many of these rest on search excerpts or another program's code; read the official form before
changing a rule.
