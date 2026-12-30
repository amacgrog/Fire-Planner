---
title: Where the starting bond settings come from
summary: Why a new plan holds four years of spending in bonds, and what was measured to choose that.
related: bond-reserve bond-glide checks not-checked
---
A new plan starts with these settings under [[Assets]]: a [bond reserve](bond-reserve) of **four years** of spending, moved to stocks over the **five years** after you retire. It is used when stocks are more than **10%** below their peak, and is never more than **20%** of your savings.

They are a starting point, not advice. This page shows what they rest on.

The US settings were chosen first. [Canada](starting-bonds/canada) was measured later and starts with the same ones.

## What was measured

Two sets of 48 made-up households were run through every past starting year that has enough history after it. They rent or own, are single or a couple, and retire now, in three years or in five. They take 3.5% to 5% of their savings in the first years.

- **Set A** has no Social Security for single people, so more depends on savings.
- **Set B** has Social Security for everyone, and the percentage is what they take on top of it.

Below is how often the money ran out. Lower is better. This was run on US planner V313 on December 27, 2026. Every row with bonds uses the 10% and 20% settings above, except the second, which has neither.

| Bonds | Set A, of 3,064 runs | Set B, of 3,184 runs |
|---|---|---|
| None | 140 (4.6%) | 262 (8.2%) |
| 2 years, kept for life, used only after a year in which stocks fell | 197 (6.4%) | 396 (12.4%) |
| 2 years, moved to stocks over 5 | 129 (4.2%) | 235 (7.4%) |
| 3 years, moved over 5 | 122 (4.0%) | 225 (7.1%) |
| **4 years, moved over 5 (a new plan)** | **119 (3.9%)** | **219 (6.9%)** |
| 5 years, moved over 5 | 115 (3.8%) | 219 (6.9%) |
| 4 years, kept for life | 134 (4.4%) | 267 (8.4%) |

## What it shows

- **A reserve that fades out helped a little.** The money ran out in 15% to 16% fewer runs than with no bonds.
- **How you use the bonds matters more than how many you hold.** Two years kept for life did worse than none. Between two and five years, the size made little difference.
- **It has a price.** The middle ending balance was about 5% lower than with no bonds in set A, and 9% lower in set B.
- **It doesn't help everyone.** Compared with no bonds, the new-plan settings did better in 49 of the 96 households, worse in 17 and the same in 30.

## Why four years and not five

US history alone slightly favored five. When the settings were chosen, in mid-December 2026, they were also tried on the past markets of other countries. There, larger reserves more often did worse than none. The project's owner chose four years as a balance between the two. It was a judgment: the rule written beforehand didn't pick any setting.

::: note
**Not checked again.** The other countries were measured on an earlier version, V242. The planner has been corrected since, and that part has not been repeated.
:::

## Where this is weak

- The planner measured itself. An error in how it handles bonds would affect every row.
- Past starting years overlap, so 3,064 runs are far fewer separate tests than they sound.
- The households are made up. The US ones all live in Texas, the Canadian ones in Ontario.
- The differences between nearby rows are small. Don't read much into two or three runs out of three thousand.

## Canada {#canada}

Until V196 a new Canadian plan held five years of spending in bonds for life. That was never measured. On December 30, 2026, it was, on 96 made-up households in Ontario built like the US ones. Set A has no CPP or OAS for single people; set B has them for everyone. Bonds in the last four rows use the 10% and 20% settings.

| Bonds | Set A, of 3,064 runs | Set B, of 3,064 runs |
|---|---|---|
| None | 133 (4.3%) | 147 (4.8%) |
| 5 years, kept for life, used after any year in which stocks fell (the old start) | 280 (9.1%) | 441 (14.4%) |
| 5 years, kept for life | 140 (4.6%) | 177 (5.8%) |
| 3 years, moved to stocks over 5 | 115 (3.8%) | 114 (3.7%) |
| **4 years, moved over 5 (a new plan)** | **116 (3.8%)** | **115 (3.8%)** |
| 5 years, moved over 5 | 113 (3.7%) | 126 (4.1%) |

- **The old start did worse than no bonds at all,** in 83 of the 96 households, and better in none.
- **The new one did about as well as any shape tried.** Against no bonds it did better in 41 households, worse in 12 and the same in 43.
- **It has a price here too.** The middle ending balance was about 4% lower than with no bonds in set A, and 9% lower in set B.

The markets are the US ones, as everywhere in the planner. Other countries' markets were not tried on Canadian households. A plan saved before V196 keeps its own bonds: to change them, open [[Assets]].

## What to do with it

Try your own plan with 0, 2, 4 and 6 years, and read the success rate in the [[Historical]] view. [The bond reserve](bond-reserve) shows how. Your own result matters more than this table.
