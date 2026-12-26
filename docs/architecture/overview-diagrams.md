# The project at a glance: diagrams

Mermaid diagrams of the whole project, from the outside in: the build and delivery, the source tree, the start-up, one input
change, the engine's year, and the layer of analyses and optimizers above the engine. They name modules and functions at the
level of the topic files; each section links the topic file with the detail. GitHub renders the diagrams in place; elsewhere paste
a block into <https://mermaid.live>. Related: [module-system.md](module-system.md), [engine.md](engine.md),
[inputs-and-ui.md](inputs-and-ui.md), [test-inventory.md](test-inventory.md).

When a module named here is renamed or a stage moves, update the diagram in the same commit (`npm run analyze` does not see this file).
Keep each diagram small: GitHub draws a diagram in a fixed viewer about 870 px wide, shrinks a wider one and crops a tall one, and
its font wraps a label line of more than about 15 characters. So one label line stays short (break it with `<br/>`), and a
diagram that grows past about a dozen boxes is split in two.

## 1. Source to browser: build, tests, CI and delivery

Everything is offline at runtime: the built HTML file is the whole program. `src/` is edited; `dist/` is gitignored. See "Commands" in `CLAUDE.md`.

```mermaid
flowchart TB
  US["src/us/<br/>shell + main.js"] --> BUILD
  SH["src/shared/<br/>modules, CSS,<br/>partials"] --> BUILD
  CA["src/canada/<br/>shell + main.js"] --> BUILD
  BUILD["npm run build<br/>esbuild, one bundle<br/>per country"]
  BUILD --> PUS["dist/<br/>Planner_US.html"]
  BUILD --> PIDX["dist/<br/>index.html"]
  BUILD --> PHLP["dist/<br/>Help.html"]
  BUILD --> PCA["dist/<br/>Planner_Canada.html"]
  PUS --> BROWSER
  PIDX --> BROWSER
  PHLP --> BROWSER
  PCA --> BROWSER
  BROWSER(["Browser: open the file<br/>no server, no network"])
  BUILD --> CI["CI: npm test<br/>+ UI scripts"]
  CI -->|"main only"| PAGES["GitHub Pages"]
  PAGES --> BROWSER
```

The tests read both sides: Vitest and the structural guards read `src/`; the golden math, the UI snapshot and the Playwright
`test_*.js` scripts read `dist/` ([test-inventory.md](test-inventory.md)).

## 2. The source tree: three trees, two layers, one seam

Every tree splits into `core/` (DOM-free) and `ui/`, and `core/` never imports `ui/`. A country imports shared code directly;
shared code reaches country code only through `#country/<name>`, the seam facades `seam-*.js`. Detail:
[module-system.md](module-system.md); every module is listed in `docs/superpowers/inventory/module-map.md`.

```mermaid
flowchart TB
  MAIN["main.js<br/>(one per country)"]

  subgraph SHARED["src/shared"]
    SUI["ui/<br/>charts, inputs,<br/>layout, plans,<br/>results"]
    SCORE["core/<br/>analysis, format,<br/>income, inputs,<br/>projection,<br/>withdrawals"]
    SST[("store.js<br/>chart-prefs.js")]
  end

  subgraph COUNTRY["src/us or src/canada"]
    CUI["ui/<br/>charts, inputs,<br/>plans, results"]
    CCORE["core/<br/>tax, income,<br/>projection, ...<br/>US: cliff-plan,<br/>optimizer, healthcare<br/>CA: benefits"]
    SEAM{{"seam-*.js"}}
  end

  MAIN --> SUI
  MAIN --> CUI
  SUI --> SCORE
  SUI --> SST
  CUI --> CCORE
  CUI --> SUI
  CCORE --> SCORE
  SUI -->|"#country/*"| SEAM
  SCORE -->|"#country/*"| SEAM
  SEAM --> CCORE
  SEAM --> CUI
```

The build picks one country per planner, so in `Planner_US.html` every `#country/*` arrow lands in `src/us` and the Canada tree is
absent (and the reverse). The US tree also holds its own state modules: `tax-year.js`, `cliff-plan-store.js`,
`optimizer-state.js`, `test-hooks.js`.

## 3. Start-up: what `main.js` does

The order inside the IIFE matters only for the three install calls at the end (rule 3 in `CLAUDE.md`). Detail:
[module-system.md](module-system.md), "Modules, the entry point and the tools".

```mermaid
flowchart TB
  A(["Page loads<br/>the bundle"]) --> B["assignState(<br/>normalizeState(null))"]
  B --> C["loadSavedState()<br/>localStorage"]
  C --> D["wire*() calls<br/>listeners, buttons,<br/>cards, autosave"]
  D --> E["syncControls()<br/>state to the DOM"]
  E --> F["setMode(mode)<br/>first render()"]
  F --> G["registerMcpTools()"]
  G --> H["installSharedTestHooks()<br/>installTestHooks()"]
```

## 4. One input change: from a keystroke to the redrawn page

The store layer (`storeContext`, `simulate`) is the only bridge between the store's `state` and the engine, which reads only its
run context. Detail: [inputs-and-ui.md](inputs-and-ui.md), "Syncing, rendering and the charts"; [engine.md](engine.md).

### 4a. Input to render

```mermaid
flowchart TB
  U(["User types,<br/>clicks or drags"]) --> L["field-listeners.js<br/>its FIELDS entry"]
  L -->|"writes"| ST[("state<br/>store.js")]
  ST --> AS["autosave.js<br/>localStorage"]
  L --> SCH{"render-<br/>scheduler.js"}
  SCH -->|"input:<br/>after 150 / 400 ms"| LIGHT["light render<br/>(deferred panels<br/>dimmed)"]
  SCH -->|"change<br/>or idle"| FULL["render()<br/>+ renderDeferred()"]
```

### 4b. Render to engine to page

```mermaid
flowchart TB
  R["light or<br/>full render"] --> CTX["storeContext()<br/>newRunContext"]
  CTX --> SIM["simulate()<br/>cached by context"]
  SIM --> RS["runSourceFor()<br/>rates or scenario"]
  RS --> RP[["runProjection<br/>(section 5)"]]
  RP --> ROWS["rows,<br/>depletedAge, ..."]
  ROWS --> O1["charts, table,<br/>headline tiles"]
  ROWS --> O2["full render only:<br/>verdict, guidance,<br/>open cards"]
```

The run context carries `inputs`, `taxYear`, `taxFactors`, `plan`, `planMode`, `overrides`, `stats` and `test`. Besides
`simulate`, the historical cycles and Monte Carlo summary go through the same cached store wrappers.

## 5. The engine: one `runProjection` year

Both countries run this shape; the two year loops are deliberately separate files. Detail: [engine.md](engine.md) ("Per-year
helpers", "Withdrawals"), [magi-iteration.md](magi-iteration.md), [cliff-plan.md](cliff-plan.md), [canada-tax.md](canada-tax.md),
[canada-benefits.md](canada-benefits.md).

### 5a. The year's stages

```mermaid
flowchart TB
  Y(["next year:<br/>yearInputs(year)"]) --> INC["income: lists,<br/>pensions, US Social<br/>Security, CA CPP/OAS"]
  INC --> EXP["spending: tiers,<br/>housing, loans,<br/>healthcare"]
  EXP --> REQ["required draws:<br/>US RMD,<br/>CA RRIF minimum"]
  REQ --> PROF["buildTaxProfile"]
  PROF --> PASS[["the passes<br/>(5b)"]]
  PASS --> POST["cash sweep,<br/>bond ladder,<br/>guardrails"]
  POST --> ROW["push the row"]
  ROW -->|"more years"| Y
```

### 5b. The passes: draws, tax and the MAGI iteration

```mermaid
flowchart TB
  G["growBalances"] --> CONV["Roth conversion (US)<br/>RRSP meltdown (CA)"]
  CONV --> WD["withdrawal strategy:<br/>standard or bucket"]
  WD --> TAX["taxFor(ctx, ...)"]
  TAX --> CHK{"converged?"}
  CHK -->|"no: rewind,<br/>next estimate"| G
  CHK -->|"yes"| CLIFF{"US cliff plan:<br/>phased year?"}
  CLIFF -->|"order, split,<br/>cliff trials"| G
  CLIFF -->|"keep the<br/>best pass"| DONE(["back to 5a"])
```

`taxFor` is federal and state tax, payroll and NIIT in the US; two `personTaxCA` returns, the OAS recovery and `benefitsFor` in
Canada. The MAGI iteration and the cliff plan are US-only; each pass starts from the year's snapshot.

## 6. Above the engine: analyses, optimizers and the UI that asks them

These run the engine many times on variant contexts. A variant is a shallow copy of the inputs through a `contextFor` factory the
caller passes in (the UI passes `stateContextFor()`); none of them reads the store. Detail: [engine.md](engine.md),
[cliff-plan.md](cliff-plan.md), [us-social-security.md](us-social-security.md), [market-scenarios.md](market-scenarios.md).

```mermaid
flowchart LR
  V["plan verdict"] --> PV["spending-room.js<br/>projection-verdict.js"]
  G["guidance,<br/>moves, Try"] --> MV["field-impact.js<br/>moves.js<br/>goal-answers.js"]
  PO["US plan<br/>optimizer"] --> PS["plan-search.js"]
  CC["US claiming<br/>card"] --> CS["claim-search.js"]
  RO["Roth / RRSP<br/>card"] --> RS["roth-schedule.js<br/>meltdown-answer.js"]
  MS["market<br/>scenario card"] --> SS["scenario-source.js"]

  PV --> ENG[["runProjection<br/>many variant runs"]]
  MV --> ENG
  PS --> ENG
  CS --> ENG
  RS --> ENG
  SS --> ENG
```

The left column is `ui/` (`results/`, `plans/`), the middle `core/analysis/` and `core/optimizer/`. The US cliff plan
(`cliff-plan/planning.js`, `solver.js`) reaches the engine as `ctx.plan`.
