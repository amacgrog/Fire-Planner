# The verdict leads with what stays Comfortable, and Canada's bond defaults (US V340 / Canada V196)

Owner, 2026-12-30: "can you do both changes in the next pr?", for the two decisions left open by
`2026-12-30-first-time-user-fixes-2-design.md`.

## 1. The verdict

**Problem.** A Comfortable plan offered "about $15K more a year and still make it". That is the edge: spending it turns the plan Tight.

**Change.** A Comfortable plan leads with the largest addition that keeps the word, then gives the edge as a second figure. The status bar, the
gauge's green and the answer to "How much can I spend?" use the same figure. A Tight plan has no such amount, and a Short, home-spending or guardrail
plan is judged on something else: all four read as before.

**What "stays Comfortable" means: the word the person gets after typing the amount in.** So it counts the 10% margin at the higher spending, the
home, the 80% history line, and in the US the new plan chosen for that spending. The first figure is arithmetic on the room already found; the
background job then checks it and can lower it. Checked on 60 generated plans (30 per planner): typing the figure kept every one Comfortable; the
job lowered 15 of the 30 US figures, by $1K to $7K in those listed, and no Canadian one.

**Wording:** "You could spend about $28K more a year (today's dollars) and stay Comfortable, or $36K at most." A longer first version pushed the
chart off a phone's first screen.

**Two limits.** When the room search stops at its cap, the figure is told as "more than". With a survivor's spending cut it can be a step or two
low (never high): the margin is taken on the full addition.

**Cost.** One more unit of the guidance job, in its usual slices: Canada under 0.4 s; US 0.3 to 4.4 s for the whole job. `render()` runs nothing new.

## 2. Canada's bond reserve defaults

**Problem.** A new Canadian plan held 5 years of expenses in bonds for life, spent after any year in which stocks fell, with no cap. Never measured.

**The rule, set before the full run** (the US Step 6 rule with the US setting as the prior): Canada takes the US setting (4 years, moved to stocks over 5,
10% trigger, 20% cap) if, on all four history sources (two household sets, two withdrawal timings), it clearly beats today's default, is never
clearly behind no bonds, and is within 10% of the best shape on failed histories. One trial of four households had been seen by then, to fix the calibration.

**The run:** `node tests/bond_defaults_scan_ca.mjs`, 96 households, 16 shapes. A key is years `g` glide `t` trigger `c` cap; each history cell is
failed histories / failed years / worst-10% share.

```
draw: 48 households, 3064 histories; failed / failed years / worst-10% share, 'mid' then 'end'; Monte Carlo failure; median against none
0g0t0c0    133 / 1300 / 79.9      103 / 1012 / 81.5      9.04%  0.0%  better 0 worse 0
5g0t0c0    280 / 2745 / 41.7      211 / 2053 / 47.9      10.99%  -18.0%  better 0 worse 38
2g0t0c0    186 / 1770 / 61.7      127 / 1208 / 68.8      9.90%  -7.3%  better 0 worse 28
5g0t10c20  140 / 1307 / 77.8      104 / 1045 / 76.8      7.71%  -13.0%  better 6 worse 11
4g0t10c20  128 / 1189 / 83.4      101 / 932 / 80.1       7.84%  -10.0%  better 11 worse 9
2g0t10c20  124 / 1119 / 81.2      91 / 840 / 81.6        8.26%  -3.7%  better 9 worse 2
1g3t10c20  129 / 1188 / 82.0      99 / 886 / 82.9        8.72%  0.2%  better 3 worse 0
2g3t10c20  123 / 1125 / 82.5      91 / 838 / 84.2        8.57%  -0.9%  better 9 worse 1
3g3t10c20  119 / 1059 / 89.3      89 / 790 / 87.8        8.37%  -2.3%  better 14 worse 3
4g3t10c20  120 / 1056 / 91.7      85 / 768 / 89.7        8.19%  -3.7%  better 12 worse 4
5g3t10c20  119 / 1047 / 91.6      83 / 780 / 91.6        7.98%  -5.3%  better 12 worse 5
1g5t10c20  129 / 1167 / 82.8      95 / 862 / 84.4        8.66%  0.1%  better 3 worse 0
2g5t10c20  121 / 1091 / 84.5      89 / 811 / 86.5        8.53%  -1.0%  better 10 worse 1
3g5t10c20  115 / 1018 / 90.7      81 / 746 / 90.4        8.28%  -2.5%  better 16 worse 2
4g5t10c20  116 / 1019 / 93.7      83 / 747 / 92.2        8.05%  -3.9%  better 16 worse 5
5g5t10c20  113 / 1017 / 94.2      83 / 763 / 95.8        7.81%  -5.7%  better 15 worse 4

income: 48 households, 3064 histories; failed / failed years / worst-10% share, 'mid' then 'end'; Monte Carlo failure; median against none
0g0t0c0    147 / 1552 / 74.3      106 / 1177 / 80.3      10.48%  0.0%  better 0 worse 0
5g0t0c0    441 / 4863 / 14.6      347 / 3833 / 19.7      15.41%  -33.4%  better 0 worse 45
2g0t0c0    254 / 2665 / 34.2      172 / 1803 / 45.3      12.08%  -11.8%  better 1 worse 31
5g0t10c20  177 / 1992 / 59.4      147 / 1653 / 61.5      9.51%  -22.2%  better 9 worse 26
4g0t10c20  162 / 1661 / 66.2      127 / 1335 / 68.3      9.50%  -18.7%  better 13 worse 20
2g0t10c20  132 / 1328 / 70.8      98 / 1020 / 75.5       9.74%  -8.0%  better 17 worse 4
1g3t10c20  133 / 1381 / 77.7      95 / 1010 / 81.2       10.10%  -0.8%  better 14 worse 1
2g3t10c20  122 / 1270 / 78.4      95 / 934 / 82.6        9.95%  -3.0%  better 23 worse 2
3g3t10c20  118 / 1178 / 85.9      84 / 835 / 87.1        9.64%  -5.9%  better 27 worse 4
4g3t10c20  117 / 1170 / 89.6      90 / 862 / 88.6        9.49%  -8.2%  better 25 worse 7
5g3t10c20  123 / 1230 / 88.2      94 / 915 / 84.9        9.45%  -10.1%  better 20 worse 5
1g5t10c20  131 / 1358 / 78.6      95 / 994 / 82.6        10.07%  -1.0%  better 15 worse 1
2g5t10c20  121 / 1235 / 81.5      92 / 889 / 85.1        9.87%  -3.5%  better 23 worse 1
3g5t10c20  114 / 1121 / 89.8      80 / 798 / 92.9        9.56%  -6.5%  better 28 worse 4
4g5t10c20  115 / 1132 / 92.9      85 / 837 / 93.0        9.47%  -8.8%  better 25 worse 7
5g5t10c20  126 / 1204 / 91.0      89 / 894 / 91.2        9.35%  -11.1%  better 18 worse 6
```

**Result.** The US setting (`4g5t10c20`) meets every part: 116, 83, 115 and 85 failed histories against 280, 211, 441 and 347 today, 133, 103, 147 and 106
with no bonds, and 113, 81, 114 and 80 for the best shape of each column. On failed years it is 1,132 against the best 1,121 on the closest set. Its price is a
median ending balance 4% (draw) and 9% (income) under no bonds.

**Not measured:** other countries' markets on Canadian households (the data file is not in the repository; the US run covers that shape), other
provinces, and the retire-now day-one placement, which Canada does not have.

**Old plans keep their figures.** A save lacking a reserve key reads it at the old value; a save that has them keeps them. No note offers the new
shape to an old plan: the US note is built for saves from before the keys existed, and nearly every Canadian save has them.

**The help's Canadian example plans** use the planner's defaults, so four claims changed and were rewritten: with the new reserve the three meltdown
versions all last in every past year, and the early CPP start no longer runs out.
