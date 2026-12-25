# Coverage: safety and accessibility (US planner, dist build of Dec 25)
## Imported plan files
- Read: import, export, normalizeState and list normalizers, stored-plan guard, storage readers, MCP tool, print report, and the innerHTML sites listed by grep (most read in full; some long ones only in part).
- Injection, one key at a time: 180 of 180 state keys set to markup that breaks out of an attribute, with lists filled and markup in every row name, scenario name and savedAt; real file input, Load, compare, cards open, print report. 0 scripts ran, 0 elements injected. Many number keys keep the bad string in state (not validated).
- Injection, two payloads across the page: cards, compare, chart views with mouse moves, search, row rename and remove, undo menu, guidance, claiming, print report, wizard. 0 injected. The cash-flow (Sankey) card was run separately at ages 0-25 of its range; markup names were drawn as plain text at 23 of 26 ages, 0 injected.
- Row number/enum fields inside lists: checked by reading the normalizers (all coerced or listed), not fuzzed one by one.
- localStorage: 7 junk autosaves, 3 junk layouts, junk banners, chart style, scenario-card settings: no injection; only a text age or life expectancy breaks start-up.
- __proto__ / constructor keys: no pollution (file and MCP). MCP: wrong types refused; negative spending and 5,000 mortgage years accepted.
- Size: 3,000 scenarios 0.25 s; 40 MB file 6 s; list nested 200,000 deep handled.
- CSV: 0 cells start with = + @; names are not exported; every text cell is quoted. Cells starting with - are plain negative numbers if any (not counted).
- Download names are reduced to letters and digits. No URL parameter or paste import exists (grep). No network request seen. No CSP.
- Load replaces the plan with a toast and Undo; import alone never replaces it.
## Accessibility
- axe-core 4.14.1: light/dark x 1300x900/390x844: main page, 12 input sections, 11 result cards, topbar menu, dollar menu, goals dialog, wizard. The three wizard steps and the goals dialog were rechecked at phone size, light and dark, confirmed visible: 0 WCAG violations.
- By keyboard (scripted): first tabs, wizard, goals dialog, More menu, undo menu, dollar menu, info bubble, editing a field. Live-region text measured in the DOM.
- 320 px and 650x450 (200% zoom equivalent): no sideways scroll, wizard fits. At 650 px only the dashboard and wizard were reported with no problem.
## False alarms / noise
- planStatusBar (filled by script, hidden while the verdict is in view), importScenarioInput (hidden, opened by a named button), msKindCrash (named "Custom crash") are fine.
- planVerdictHist contrast (dimmed only while recalculating); 29 aria-label warnings on cash-flow paths; region and heading-order tips; summary "obscured" by sticky bars.
## Not checked
- A real screen reader, real phone, Safari, Firefox, Windows high contrast; text spacing; color-only meaning was not systematically reviewed; the full-screen chart dialogs; Canada.
