# Owner feedback 2026-11-29 and other assets: PR order

Specs: [feedback batch](../specs/2026-11-29-feedback-batch-design.md) (pieces 1-8) and
[other assets](../specs/2026-11-29-assets-design.md). One plan per PR, written in full and reviewed just before its PR is built
(the owner's rule); this file is the order. #131 merged 2026-11-29 (c365be2a): every PR starts from `main` and targets `main`.
Badges: the next free US / Canada number at the time of each PR (US V209 and Canada V97 are taken by #131 / main).

| PR | Pieces | Planners | Plan |
| --- | --- | --- | --- |
| 1 | 1 nest egg tile $0; 6 end value subtracts loans still owed | US + Canada (6 is US only) | [2026-11-29-pr1-nest-egg-end-loans.md](2026-11-29-pr1-nest-egg-end-loans.md) |
| 2 | 7 main home growth follows the run's inflation | US + Canada | [2026-11-29-pr2-home-growth-inflation.md](2026-11-29-pr2-home-growth-inflation.md) |
| 2b | 8 bond ladder build target: loan payments in, home purchase out | US + Canada | [2026-11-29-pr2b-ladder-target-loans.md](2026-11-29-pr2b-ladder-target-loans.md) (stacked on #133) |
| 3 | 2 spending bands in the cash-flow chart | US + Canada | [2026-11-29-pr3-spending-bands.md](2026-11-29-pr3-spending-bands.md) |
| 4 | 3 "Healthcare before Medicare" first in Spending | US | [2026-11-30-pr4-healthcare-group.md](2026-11-30-pr4-healthcare-group.md) |
| 5 | 4 income changes list | US | [2026-11-30-pr5-income-changes.md](2026-11-30-pr5-income-changes.md) (built, V215) |
| — | 5 optimizer check: a diagnosis run outside the repo (the owner's scenario never enters the public repo); a PR only if it finds a defect | US | any time |
| 6 | Assets PR 1: loans with a start age | US + Canada | [2026-11-30-pr6-loan-start-age.md](2026-11-30-pr6-loan-start-age.md) |
| 7 | Assets PR 2: the Other assets list (engine) | US | [2026-12-04-pr7-other-assets-engine.md](2026-12-04-pr7-other-assets-engine.md) (built, V217) |
| 8 | Assets PR 3: the Other assets list (UI, charts, report) | US | [2026-12-05-pr8-other-assets-ui.md](2026-12-05-pr8-other-assets-ui.md) (built, V218) |

PRs 3, 4 and the optimizer check touch disjoint files and can run beside 1-2; 5 after 4 (both edit the sidebar markup); 7 after
6 and 3 (the "Other expenses" band); 8 after 7.
