# The project at a glance: diagrams

Six Mermaid diagrams of the whole project, from the outside in: the build and delivery, the source tree, the start-up, one input
change, the engine's year loop, and the layer of analyses and optimizers above the engine. They name modules and functions at the
level of the topic files; each section links the topic file with the detail. GitHub renders the diagrams in place; elsewhere paste
a block into <https://mermaid.live>. Related: [module-system.md](module-system.md), [engine.md](engine.md),
[inputs-and-ui.md](inputs-and-ui.md), [test-inventory.md](test-inventory.md).

When a module named here is renamed or a stage moves, update the diagram in the same commit (`npm run analyze` does not see this file).

## 1. Source to browser: build, tests, CI and delivery

Everything is offline at runtime: the built HTML file is the whole program. See "Commands" in `CLAUDE.md`.

```mermaid
flowchart LR
  subgraph SRC["src/ (edit here)"]
    US["src/us/<br/>index.html shell + main.js<br/>core/ + ui/"]
    CA["src/canada/<br/>index.html shell + main.js<br/>core/ + ui/"]
    SH["src/shared/<br/>core/ + ui/ modules<br/>styles/styles.css<br/>partials/*.html"]
  end

  BUILD["npm run build<br/>scripts/build.js (esbuild)<br/>+ scripts/lib/assemble-html.js"]
  US --> BUILD
  CA --> BUILD
  SH --> BUILD
  LAND["index.html<br/>(landing template)"] --> BUILD

  subgraph DIST["dist/ (gitignored)"]
    PUS["Planner_US.html<br/>CSS + JS inlined"]
    PCA["Planner_Canada.html<br/>CSS + JS inlined"]
    PIDX["index.html"]
  end
  BUILD -->|"condition us<br/>#country/* -> src/us"| PUS
  BUILD -->|"condition canada<br/>#country/* -> src/canada"| PCA
  BUILD --> PIDX

  subgraph TESTS["Tests"]
    VIT["Vitest tests/unit/<br/>reads src/ via world()"]
    GUARD["Structural guards<br/>tests/*.js"]
    GOLD["golden.js + snapshot_ui.js<br/>exact to the cent"]
    UI["Playwright test_*.js<br/>npm run test:ui"]
  end
  SRC -.-> VIT
  SRC -.-> GUARD
  DIST -.-> GOLD
  DIST -.-> UI

  CI["GitHub Actions test.yml<br/>npm test + UI scripts"]
  TESTS --> CI
  CI -->|"artifact fire-planner-dist"| PAGES["GitHub Pages<br/>(main only)"]
  DIST -->|"open the file"| BROWSER["Browser<br/>no server, no network"]
  PAGES --> BROWSER
```

## 2. The source tree: three trees, two layers, one seam

Shared code reaches country code only through `#country/<name>` (the seam facades `seam-*.js`); `core/` is DOM-free and never
imports `ui/`. Detail: [module-system.md](module-system.md); every module is listed in
`docs/superpowers/inventory/module-map.md`.

```mermaid
flowchart TB
  subgraph ENTRY["Entry points (imports + one IIFE)"]
    MUS["src/us/main.js"]
    MCA["src/canada/main.js"]
  end

  subgraph SHARED["src/shared"]
    direction TB
    SUI["ui/<br/>charts, inputs, layout,<br/>plans, results<br/>wizard.js, mcp-tools.js,<br/>install-test-hooks.js"]
    SCORE["core/<br/>analysis, format, income,<br/>inputs, projection, withdrawals"]
    SSTATE[("store.js: state, mode, scenarios<br/>chart-prefs.js")]
  end

  subgraph USTREE["src/us"]
    direction TB
    UUI["ui/<br/>charts, inputs, plans, results"]
    UCORE["core/<br/>accounts, analysis, cliff-plan,<br/>format, healthcare, income, inputs,<br/>optimizer, projection, tax, withdrawals"]
    USTATE[("tax-year.js, cliff-plan-store.js,<br/>optimizer-state.js, test-hooks.js")]
    USEAM{{"seam-*.js facades"}}
  end

  subgraph CATREE["src/canada"]
    direction TB
    CUI["ui/<br/>charts, inputs, plans, results"]
    CCORE["core/<br/>analysis, benefits, income, inputs,<br/>projection, tax, withdrawals"]
    CSEAM{{"seam-*.js facades"}}
  end

  MUS --> SUI
  MUS --> UUI
  MCA --> SUI
  MCA --> CUI

  SUI --> SCORE
  SUI --> SSTATE
  UUI --> UCORE
  CUI --> CCORE
  UUI --> SUI
  CUI --> SUI
  UCORE --> SCORE
  CCORE --> SCORE
  UCORE --- USTATE

  SUI -->|"#country/ui/seam-*"| USEAM
  SUI -->|"#country/ui/seam-*"| CSEAM
  SCORE -->|"#country/core/seam-*"| USEAM
  SCORE -->|"#country/core/seam-*"| CSEAM
  USEAM --> UCORE
  USEAM --> UUI
  CSEAM --> CCORE
  CSEAM --> CUI
```

The build picks one country per planner, so in `Planner_US.html` every `#country/*` arrow lands in `src/us` and Canada's tree
is absent (and the reverse).

## 3. Start-up: what `main.js` does

The order inside the IIFE matters only for the three install calls at the end (rule 3 in `CLAUDE.md`). Detail:
[module-system.md](module-system.md), "Modules, the entry point and the tools".

```mermaid
flowchart TB
  A["Page loads the inlined bundle"] --> B["assignState(normalizeState(null))<br/>defaults merged and guarded"]
  B --> C["loadSavedState()<br/>localStorage -> normalizeState -> state"]
  C --> D["wire*() calls<br/>field listeners, buttons, lists, charts,<br/>guidance, verdict, scenarios, autosave,<br/>wizard, layout, theme"]
  D --> E["syncControls() + syncContributionControls()<br/>state -> DOM"]
  E --> F["setMode(mode) calls render()<br/>first full paint"]
  F --> G["registerMcpTools()"]
  G --> H["installSharedTestHooks()"]
  H --> I["installTestHooks()<br/>window.__test_* hooks"]
```

## 4. One input change: from a keystroke to the redrawn page

The store layer (`storeContext`, `simulate`) is the only bridge between the store's `state` and the engine, which reads only its
run context. Detail: [inputs-and-ui.md](inputs-and-ui.md), "Syncing, rendering and the charts"; [engine.md](engine.md).

```mermaid
flowchart TB
  U(["User types / clicks / drags"]) --> L["field-listeners.js<br/>FIELDS registry entry<br/>(+ onInput clamps)"]
  L -->|"writes"| ST[("state<br/>store.js")]
  L --> SCH{"render-scheduler.js"}
  SCH -->|"input event: wait 150 / 400 ms"| LIGHT["Light render<br/>rows, charts, table, tiles<br/>(deferred panels dimmed)"]
  SCH -->|"change event / idle"| FULL["render() full + renderDeferred()"]
  ST --> AS["autosave.js<br/>localStorage"]

  LIGHT --> CTX
  FULL --> CTX
  CTX["storeContext()<br/>newRunContext: inputs, taxYear,<br/>taxFactors, plan, planMode,<br/>overrides, stats, test"] --> SIM["simulate() / runHistoricalCycles() /<br/>monteCarloSummary()<br/>cached by context key"]
  SIM --> RS["runSourceFor()<br/>plan rates or market scenario"]
  RS --> RP[["runProjection(ctx, opts)<br/>the engine (section 5)"]]
  RP --> ROWS["{ rows, depletedAge, ... }<br/>window.fireProjectionRows"]

  ROWS --> OUT1["Charts: balance, cash flow,<br/>Sankey, historical, Monte Carlo"]
  ROWS --> OUT2["Projection table + headline tiles"]
  FULL --> OUT3["Plan verdict + status bar<br/>(spending-room search)"]
  FULL --> OUT4["Open cards: Roth / RRSP optimizer,<br/>US claiming card, US cliff plan search"]
  FULL --> OUT5["Guidance list, moves, goal answers<br/>(timer-sliced jobs)"]
```

## 5. The engine: one `runProjection` year

Both countries run this shape; the two year loops are deliberately separate files. Boxes marked US or CA exist in one country
only. Detail: [engine.md](engine.md) ("Per-year helpers", "Withdrawals"), [magi-iteration.md](magi-iteration.md),
[cliff-plan.md](cliff-plan.md), [canada-tax.md](canada-tax.md), [canada-benefits.md](canada-benefits.md).

```mermaid
flowchart TB
  START(["runProjection(ctx, mode, source)"]) --> Y["Next year: source.yearInputs(year)<br/>stock / bond return, inflation"]
  Y --> INC["Income stages<br/>listAmountsForYear, streams and lumps,<br/>pensionIncome, retirementContributions,<br/>Social Security (US) / CPP + OAS (CA)"]
  INC --> EXP["Spending stages<br/>projected expense, spending tiers,<br/>housingForYear, loanPaymentForYear,<br/>healthcareCost (US: ACA, Medicare, IRMAA)"]
  EXP --> REQ["requiredDistributions<br/>RMD (US) / RRIF minimum (CA)"]
  REQ --> PROF["filingStatusFor + buildTaxProfile"]

  PROF --> ITER
  subgraph ITER["MAGI iteration (US) - passes until converged; snapshot + restore per pass"]
    direction TB
    GROW["growBalances, withdrawRequiredDistributions"] --> CONV["applyRothConversion (US) /<br/>applyRrspMeltdown (CA)<br/>under conversionMagiCeiling"]
    CONV --> WD["Withdrawal strategy<br/>withdrawStandard or withdrawBucket<br/>takeTaxable / takeTraditional / takeRoth /<br/>takeCash / takeHomeEquity"]
    WD --> TAX["taxFor(ctx, profile, gains, extra)<br/>US: federal + stateIncomeTax, payroll, NIIT<br/>CA: personTaxCA x2, OAS recovery, benefitsFor"]
    TAX --> CHK{"MAGI / net need<br/>converged?"}
    CHK -->|"no: rewind, next estimate"| GROW
  end

  CHK -->|"yes"| CLIFF{"US cliff plan:<br/>phased year?"}
  CLIFF -->|"order / split / cliff trials"| ITER
  CLIFF -->|"keep the best pass"| POST["sweepExcessCash, rotateIntoBondLadder,<br/>guardrails, death clamp"]
  POST --> ROW["Push the year's row"]
  ROW --> MORE{"More years?"}
  MORE -->|"yes"| Y
  MORE -->|"no"| RET(["{ rows, depletedAge, ... }"])
```

## 6. Above the engine: analyses, optimizers and the UI that asks them

These run the engine many times on variant contexts. A variant is a shallow copy of the inputs through a `contextFor` factory the
caller passes in (the UI passes `stateContextFor()`); none of them reads the store. Detail: [engine.md](engine.md),
[cliff-plan.md](cliff-plan.md), [us-social-security.md](us-social-security.md), [market-scenarios.md](market-scenarios.md).

```mermaid
flowchart LR
  subgraph UIL["ui/ cards"]
    V["plan-verdict.js<br/>status bar"]
    G["guidance.js<br/>guidance-answers.js"]
    MP["move-preview.js<br/>Try / Keep / Revert"]
    PO["US plan-optimizer.js<br/>Apply -> storedPlan"]
    CC["US claiming-card.js<br/>Apply -> SS start ages"]
    RO["Roth / RRSP optimizer card"]
    MS["market-scenario-card.js<br/>Run / Revert"]
  end

  F["stateContextFor()<br/>contextFor factory"]
  UIL --> F

  subgraph AN["core/analysis + core/optimizer"]
    PV["projection-verdict.js<br/>spending-room.js"]
    FI["field-impact.js<br/>guidance-scope.js"]
    MV["moves.js + move-levers<br/>goal-answers.js"]
    PS["US plan-search.js<br/>objectives.js"]
    CS["US claim-search.js<br/>claim-rank.js"]
    RS["US roth-schedule.js<br/>CA meltdown-answer.js"]
    CP["US cliff-plan/<br/>planning.js + solver.js"]
  end

  V --> PV
  G --> FI
  G --> MV
  MP --> MV
  PO --> PS
  CC --> CS
  RO --> RS
  MS --> SRC["scenario-source.js<br/>runSourceFor"]

  F --> AN
  AN -->|"many variant runs"| ENG[["runProjection"]]
  CP -->|"plan in ctx.plan"| ENG
  SRC --> ENG
```
