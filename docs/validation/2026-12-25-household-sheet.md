# Eleven households to enter in another planner (2026-12-25)

For paid or web-only planners (ProjectionLab, Boldin, Pralana and others), which need a person at the screen. Our figures are from US V298.
Made by `outside-check/whole-plans/sheet.py`; the same households are in `households.json` there.

## Settings for every household

- Start of the plan: 1 January 2026, ages as given on that day. State: Texas (no income tax). Dollar amounts are 2026 dollars.
- Return 6.0% a year on every account, with no ups and downs; of that 1.5% is qualified dividends in the brokerage account. Inflation 2.5% for
  spending, benefits, brackets and premiums. No extra medical inflation. No cash account, no bonds.
- Withdrawals in this order: brokerage, traditional, Roth. No Roth conversions. Required withdrawals on.
- Social Security: the monthly amount is the one at full retirement age (67), claimed at the age given, no cut in benefits. A spousal top-up applies where the law gives one.
- Medicare Part B $2,435 a year for each person from 65, with income surcharges on; income of the two years before the plan: zero.
- Spending leaves out taxes and health premiums (and the mortgage payment): the planner adds them. Rent: none.
- Money leaves on 1 January ("start") or through the year ("mid", our default). Use the column that fits the other planner.
- Balances are in future dollars at the end of the year in which the first person has the age shown, the house left out.

## The households

### Single, 65, modest savings

- Age 65; plan through age 95. Spending $52,000 a year.
- Brokerage $400,000, of which 60% is what was paid for it. Traditional $600,000. Roth $100,000.
- Social Security $2,200 a month at 67, claimed at 67.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 70 | $1,266,953 | $1,275,257 | $0 | $0 |
| 75 | $1,485,909 | $1,502,953 | $5,583 | $5,583 |
| 80 | $1,719,310 | $1,749,614 | $7,221 | $7,261 |
| 85 | $1,988,654 | $2,036,966 | $10,054 | $10,368 |
| 95 | $2,648,711 | $2,754,050 | $15,752 | $16,616 |

The money: lasts (start), lasts (mid). Lifetime tax, future dollars: $216,386 (start), $222,949 (mid).

### Couple, 66 and 64

- Ages 66 / 64; plan through age 96 / 94. Spending $90,000 a year.
- Brokerage $500,000, of which 50% is what was paid for it. Traditional $500,000 / $300,000. Roth $100,000 / $50,000.
- Social Security $2,800 / $1,600 a month at 67, claimed at 67 / 67.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 70 | $1,560,649 | $1,571,397 | $0 | $0 |
| 75 | $1,787,427 | $1,810,262 | $2,772 | $2,840 |
| 80 | $2,011,986 | $2,052,826 | $9,457 | $9,554 |
| 85 | $2,245,409 | $2,312,155 | $12,076 | $12,217 |
| 96 | $2,801,384 | $2,964,465 | $17,209 | $17,773 |

The money: lasts (start), lasts (mid). Lifetime tax, future dollars: $261,855 (start), $266,630 (mid).

### Couple retiring at 52 and 50 on marketplace insurance

- Ages 52 / 50; plan through age 94 / 92. Spending $75,000 a year.
- Brokerage $1,300,000, of which 60% is what was paid for it. Traditional $700,000 / $300,000. Roth $150,000 / $50,000.
- Social Security $2,200 / $1,500 a month at 67, claimed at 67 / 67.
- Marketplace health insurance before 65: benchmark (and chosen) premium $22,000 a year for the household, tax credit on.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 65 | $3,596,312 | $3,651,389 | $0 | $0 |
| 70 | $4,344,823 | $4,431,194 | $0 | $0 |
| 75 | $5,445,784 | $5,571,799 | $12,642 | $12,642 |
| 80 | $6,753,608 | $6,935,103 | $28,152 | $28,731 |
| 85 | $8,370,162 | $8,627,297 | $41,668 | $42,659 |
| 94 | $12,359,075 | $12,824,640 | $69,955 | $72,366 |

The money: lasts (start), lasts (mid). Lifetime tax, future dollars: $823,325 (start), $844,627 (mid).

### Single, 62, nearly all in traditional accounts

- Age 62; plan through age 95. Spending $80,000 a year.
- Brokerage $150,000, of which 70% is what was paid for it. Traditional $1,800,000. Roth $0.
- Social Security $3,000 a month at 67, claimed at 70.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 65 | $2,053,701 | $2,062,837 | $12,225 | $12,225 |
| 70 | $2,159,979 | $2,188,855 | $11,530 | $11,530 |
| 75 | $2,512,896 | $2,561,817 | $20,564 | $20,962 |
| 80 | $2,878,731 | $2,954,719 | $27,516 | $28,193 |
| 85 | $3,267,128 | $3,379,448 | $36,837 | $38,058 |
| 95 | $4,078,665 | $4,298,442 | $55,574 | $58,415 |

The money: lasts (start), lasts (mid). Lifetime tax, future dollars: $922,882 (start), $951,588 (mid).

### Couple, 63, mostly Roth

- Ages 63 / 63; plan through age 95 / 95. Spending $70,000 a year.
- Brokerage $150,000, of which 80% is what was paid for it. Traditional $200,000 / $100,000. Roth $500,000 / $400,000.
- Social Security $2,400 / $1,200 a month at 67, claimed at 67 / 67.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 65 | $1,359,651 | $1,366,932 | $1,633 | $1,118 |
| 70 | $1,527,611 | $1,545,615 | $2,193 | $2,193 |
| 75 | $1,797,315 | $1,826,538 | $0 | $0 |
| 80 | $2,131,763 | $2,178,610 | $0 | $0 |
| 85 | $2,543,396 | $2,614,844 | $0 | $0 |
| 95 | $3,690,367 | $3,842,785 | $0 | $0 |

The money: lasts (start), lasts (mid). Lifetime tax, future dollars: $19,550 (start), $20,935 (mid).

### Couple, 60, large brokerage account

- Ages 60 / 60; plan through age 95 / 95. Spending $160,000 a year.
- Brokerage $3,500,000, of which 40% is what was paid for it. Traditional $400,000 / $200,000. Roth $100,000 / $0.
- Social Security $3,200 / $2,000 a month at 67, claimed at 70 / 67.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 65 | $4,672,615 | $4,708,524 | $3,682 | $3,825 |
| 70 | $5,223,324 | $5,299,240 | $10,639 | $10,894 |
| 75 | $6,140,982 | $6,264,615 | $24,614 | $25,074 |
| 80 | $7,177,386 | $7,368,743 | $32,545 | $33,283 |
| 85 | $8,397,501 | $8,682,111 | $42,078 | $43,248 |
| 95 | $11,561,818 | $12,145,380 | $62,498 | $65,064 |

The money: lasts (start), lasts (mid). Lifetime tax, future dollars: $993,372 (start), $1,023,358 (mid).

### Couple, 65 and 63, with an inflation-linked pension

- Ages 65 / 63; plan through age 95 / 93. Spending $85,000 a year.
- Brokerage $250,000, of which 70% is what was paid for it. Traditional $400,000 / $150,000. Roth $50,000 / $50,000.
- Social Security $2,000 / $1,500 a month at 67, claimed at 67 / 67. Pension $36,000 a year from 65, rising with inflation, no survivor share needed.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 70 | $1,015,673 | $1,022,966 | $3,141 | $3,188 |
| 75 | $1,246,469 | $1,259,097 | $8,420 | $8,420 |
| 80 | $1,507,074 | $1,528,459 | $11,872 | $11,896 |
| 85 | $1,826,872 | $1,860,603 | $14,438 | $14,503 |
| 95 | $2,721,612 | $2,795,427 | $20,355 | $20,685 |

The money: lasts (start), lasts (mid). Lifetime tax, future dollars: $328,254 (start), $330,636 (mid).

### Couple, 58 and 55, retiring at 60 and 60

- Ages 58 / 55; plan through age 95 / 92. Spending $85,000 a year.
- Brokerage $300,000, of which 70% is what was paid for it. Traditional $800,000 / $300,000. Roth $50,000 / $50,000.
- Social Security $2,700 / $2,200 a month at 67, claimed at 67 / 67.
- Pay $110,000 / $70,000 a year, rising with inflation, until age 60 / 60. Paid into traditional 401(k)s: $10,000 / $5,000 a year, no employer match.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 65 | $2,146,297 | $2,153,221 | $0 | $0 |
| 70 | $2,408,117 | $2,427,635 | $4,043 | $4,043 |
| 75 | $2,921,128 | $2,955,567 | $10,020 | $10,227 |
| 80 | $3,517,087 | $3,572,921 | $18,424 | $18,680 |
| 85 | $4,229,292 | $4,314,084 | $26,099 | $26,922 |
| 95 | $6,113,246 | $6,287,992 | $44,907 | $46,921 |

The money: lasts (start), lasts (mid). Lifetime tax, future dollars: $700,396 (start), $717,766 (mid).

### Couple, 64 and 62, with a mortgage

- Ages 64 / 62; plan through age 94 / 92. Spending $75,000 a year.
- Brokerage $600,000, of which 60% is what was paid for it. Traditional $600,000 / $250,000. Roth $100,000 / $50,000.
- Social Security $2,600 / $1,500 a month at 67, claimed at 67 / 67.
- Own home worth $500,000, growing with inflation; mortgage $200,000 at 5.0%, 15 years left. No property tax, insurance or upkeep.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 65 | $1,587,914 | $1,593,853 | $0 | $0 |
| 70 | $1,695,868 | $1,715,961 | $0 | $0 |
| 75 | $1,921,559 | $1,959,110 | $8,266 | $5,380 |
| 80 | $2,185,915 | $2,245,880 | $10,288 | $10,576 |
| 85 | $2,561,704 | $2,650,083 | $13,199 | $13,639 |
| 94 | $3,427,675 | $3,594,495 | $18,571 | $19,739 |

The money: lasts (start), lasts (mid). Lifetime tax, future dollars: $261,389 (start), $267,754 (mid).

### Couple, 68 and 66; the first dies at 80

- Ages 68 / 66; plan through age 80 / 95. Spending $85,000 a year. The first person dies at the end of the year they are 80; spending is then 75%.
- Brokerage $400,000, of which 60% is what was paid for it. Traditional $700,000 / $200,000. Roth $100,000 / $50,000.
- Social Security $3,000 / $1,200 a month at 67, claimed at 70 / 67.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 70 | $1,503,764 | $1,510,081 | $0 | $0 |
| 75 | $1,824,541 | $1,838,245 | $3,620 | $3,649 |
| 80 | $2,195,491 | $2,220,377 | $9,888 | $9,999 |
| 85 | $2,670,924 | $2,710,840 | $18,537 | $18,776 |
| 97 | $4,267,542 | $4,367,053 | $32,638 | $33,587 |

The money: lasts (start), lasts (mid). Lifetime tax, future dollars: $438,734 (start), $447,144 (mid).

### Single, 66, runs out of money

- Age 66; plan through age 95. Spending $52,000 a year.
- Brokerage $100,000, of which 80% is what was paid for it. Traditional $250,000. Roth $50,000.
- Social Security $1,900 a month at 67, claimed at 67.

| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |
|---|---|---|---|---|
| 70 | $298,431 | $304,664 | $4,408 | $4,408 |
| 75 | $145,666 | $161,188 | $5,245 | $5,245 |
| 80 | $0 | $0 | $0 | $0 |
| 85 | $0 | $0 | $0 | $0 |
| 95 | $0 | $0 | $0 | $0 |

The money: runs out during age 79 (start), runs out during age 80 (mid). Lifetime tax, future dollars: $38,782 (start), $40,949 (mid).

## What to compare, and what to expect

Compare the yearly tax and the balance, not only the end. Write down every setting the other planner does not have. Known differences between good
planners, found with Owl and RetireGolden (`2026-12-25-veracity-checks.md`): when in the year money leaves, whether an unspent required withdrawal is
reinvested in January or December, how the taxable share of a sale is measured, and which return is filed in the year of a death.

