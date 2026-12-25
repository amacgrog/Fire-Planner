# Writes the sheet for entering the eleven households in another planner by hand.
# node ours.mjs tx start.json; EXTRA='{"withdrawalTiming":"mid"}' node ours.mjs tx mid.json; python3 sheet.py start.json mid.json > ../../2026-12-25-household-sheet.md
import json, os, sys
D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'households.json'))); A = json.load(open(sys.argv[1])); B = json.load(open(sys.argv[2])); C = D['common']
m = lambda x: f'${x:,.0f}'
def pair(v, f=m): return ' / '.join(f(x) for x in v)
print(f'''# Eleven households to enter in another planner (2026-12-25)

For paid or web-only planners (ProjectionLab, Boldin, Pralana and others), which need a person at the screen. Our figures are from US V301.
Made by `outside-check/whole-plans/sheet.py`; the same households are in `households.json` there.

## Settings for every household

- Start of the plan: 1 January 2026, ages as given on that day. State: Texas (no income tax). Dollar amounts are 2026 dollars.
- Return {C['ret']}% a year on every account, with no ups and downs; of that {C['div']}% is qualified dividends in the brokerage account. Inflation {C['infl']}% for
  spending, benefits, brackets and premiums. No extra medical inflation. No cash account, no bonds.
- Withdrawals in this order: brokerage, traditional, Roth. No Roth conversions. Required withdrawals on.
- Social Security: the monthly amount is the one at full retirement age (67), claimed at the age given, no cut in benefits. A spousal top-up applies where the law gives one.
- Medicare Part B {m(C['partB'])} a year for each person from 65, with income surcharges on; income of the two years before the plan: zero.
- Spending leaves out taxes and health premiums (and the mortgage payment): the planner adds them. Rent: none.
- Money leaves on 1 January ("start") or through the year ("mid", our default). Use the column that fits the other planner.
- Balances are in future dollars at the end of the year in which the first person has the age shown, the house left out.

## The households
''')
for h in D['households']:
    k = h['k']; two = len(h['ages']) == 2; a, b = A[k], B[k]
    print(f"### {h['label']}\n")
    print(f"- {'Ages' if two else 'Age'} {pair(h['ages'], str)}; plan through age {pair(h['end'], str)}. Spending {m(h['spend'])} a year." + (f" The first person dies at the end of the year they are {h['deathA']}; spending is then {h['survivorPct']}%." if h['deathA'] else ''))
    print(f"- Brokerage {m(h['taxable'])}, of which {h['basisPct']}% is what was paid for it. Traditional {pair(h['trad'])}. Roth {pair(h['roth'])}.")
    print(f"- Social Security {pair(h['pia'])} a month at 67, claimed at {pair(h['claim'], str)}." + (f" Pension {m(h['pension'])} a year from {h['pensionAge']}, rising with inflation, no survivor share needed." if h['pension'] else ''))
    if any(h['wages']): print(f"- Pay {pair(h['wages'])} a year, rising with inflation, until age {pair(h['retire'], str)}. Paid into traditional 401(k)s: {pair(h['deferral'])} a year, no employer match.")
    if h['aca']: print(f"- Marketplace health insurance before 65: benchmark (and chosen) premium {m(h['aca'])} a year for the household, tax credit on.")
    if h['mortgage']: q = h['mortgage']; print(f"- Own home worth {m(h['home'])}, growing with inflation; mortgage {m(q['bal'])} at {q['rate']}%, {q['years']} years left. No property tax, insurance or upkeep.")
    ages = [x for x in (65, 70, 75, 80, 85) if h['ages'][0] < x < a['rows'][-1]['age']] + [a['rows'][-1]['age']]
    ra = {r['age']: r for r in a['rows']}; rb = {r['age']: r for r in b['rows']}
    print('\n| Age | Balance, start | Balance, mid | Tax that year, start | Tax that year, mid |\n|---|---|---|---|---|')
    for x in ages: print(f"| {x} | {m(ra[x]['total'])} | {m(rb[x]['total'])} | {m(ra[x]['tax'])} | {m(rb[x]['tax'])} |")
    f = lambda o: f"runs out during age {o['dep']}" if o['dep'] else 'lasts'
    print(f"\nThe money: {f(a)} (start), {f(b)} (mid). Lifetime tax, future dollars: {m(sum(r['tax'] for r in a['rows']))} (start), {m(sum(r['tax'] for r in b['rows']))} (mid).\n")
print('''## What to compare, and what to expect

Compare the yearly tax and the balance, not only the end. Write down every setting the other planner does not have. Known differences between good
planners, found with Owl and RetireGolden (`2026-12-25-veracity-checks.md`): when in the year money leaves, whether an unspent required withdrawal is
reinvested in January or December, how the taxable share of a sale is measured, and which return is filed in the year of a death.
''')
