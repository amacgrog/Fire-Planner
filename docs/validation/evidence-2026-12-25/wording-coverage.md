# Coverage: wording, defaults, saving
Checked
- Wording: read all US index text, shared partials and extracted strings of US/shared JS (1,484 lines). Every sentence was READ; only the ones in findings.json, and those listed here, were checked against code or by running: list limit 10, bond years 0-15, guardrail 20%/10%/0.5-1.5, coverage ending at 65, half shares, historical count, spousal benefit, no-network load, reset text, scenario persistence.
- Defaults: 38 variants x 3 households on the built page (verdict without the historical rate, spending room, end value); sens.cjs, sens_all.json. Dataset averages: h2.mjs.
- Saving: 8 plans (example, single, all lists, early retirement, self-employed, survivor, widowed, unmarried): autosave+reload and export+import+load gave identical state and identical yearly rows, 8/8. Comparison row matched the live row, 8/8.
- Bad files: 24 cases (bad.cjs) + 5 age cases (m.cjs); 21 typed out-of-range or blank values.
- Hostile text: 19 list rows, 8 lists; two payloads in names and scenario name, a payload in every scalar field (batches of 12) and in non-number list fields; opened every details card, history, Monte Carlo, cash flow, goals, undo, print report, chart hover, reload. Script ran 0 times in all cases; a positive control ran. The one image found is the report's own chart.
Not checked
- Most tax, cliff-plan, optimizer and inherited-account sentences beyond reading them (other auditors). Optimizer/claiming result text not produced and compared.
- An applied optimizer plan or a market scenario through export/import; Firefox/Safari; storage full; phone screens; CSV formula injection.
- SSA, KFF, Tax Foundation pages could not be opened; figures are from search excerpts. Bend points and age factors are from memory.
- Actual home insurance, HYSA, bond, raise, longevity defaults were run for effect but not matched to a published source.
