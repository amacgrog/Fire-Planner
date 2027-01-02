# The help (`Help.html`)

One self-contained file beside the planners, built by `npm run build` from `docs/help/` by `scripts/lib/help/`. It works from `file://`
with no network. The planners only link to it: about 1 KB each. Related: [inputs-and-ui.md](inputs-and-ui.md),
[test-inventory.md](test-inventory.md), `docs/validation/README.md`.

## Where things are

- `docs/help/contents.json`: the sections and the order of the pages. `docs/help/pages/<section>/<id>.md`: one file per page; the id is
  its link (`Help.html#cliff-plan`), so never rename one that is linked from outside.
- `docs/help/questions.json`: the popular questions at the top of the front page (`q`, and `to`, the page or place it opens; the build
  checks that it exists). The search finds them too.
- `docs/help/glossary.md`: `### TERM = Full name`, the text, `see: page, glossary/term`.
- `docs/help/examples/*.js`: the worked examples. `examples/plans.js`: the example plans of the strategy
  pages; `examples/plans-canada.js`: the Canadian ones, run by the Canadian engine (`examples/canada.js`: `country: 'canada'` on each worked example).
- `docs/help/figure-sources.js`: the document, page and date behind every yearly amount, for the page `figure-sources` and the state pages.
  The page `estimates` lists every amount marked as estimated (`estimated` in a rule row, 'estimate' in a reference), with the working from the row's notes; a state page with one starts with a warning.
  `scripts/lib/help/provenance.js` makes the page and fails the build when a key of a year table, a province or a state has no line there.
- `docs/help/sources.json`, `links.json` (what happened when each link was opened: `node scripts/check-help-links.js`, by hand, after a
  build), `register.json` (a plain-language text for each row of the register of checks).
- `docs/help/assets/`: the frame, the styles and the browser script. Colours, fonts, the brand name and icon come from
  `src/shared/styles/styles.css` and `src/us/index.html`, so the help follows a change of look.
- `scripts/lib/help/`: `index.js` (blocks, links, the page), `markdown.js`, `markup.js` (reads the inputs and labels from the planners'
  markup), `engine.js` (bundles the engine for Node, with a few private tables), `figures.js`, `examples.js`, `plans.js`, `states.js`, `provenance.js`,
  `register.js`, `abbreviations.js`.

## Writing a page

Front matter: `title`, `summary`, `related`, and `covers` (ids of inputs, controls and cards the page explains) with `coversCanada`.

- `[text](page)`, `[text](page/anchor)`, `[text](term:ltc)`. `[[Label]]` quotes a label of the planner; the build checks that it exists.
- `{{name}}` inserts a figure from the rule tables (`figures.js`; `{{ca.…}}` for Canada). A dollar amount of a law that changes by the year is never typed in a
  page. Amounts fixed by law, and made-up amounts in an example, may be.
- Blocks start with `::: name` and end with `:::`, or fit on one line that ends in ` /`: `inputs group="…"` (every input of a group with
  the planner's own explanation), `note`, `fits`, `table name="…"`, `plan id="…"`, `example id="…"`, `state-list`, `register`,
  `planner-list heading="…"` (a list of the method card, word for word), `formula-list`, `gap-list`, `limit-list`, `source-list`, `estimate-list`.
- `::: notchecked id what who` marks a gap, `who` being `person`, `session` or `either`. The page "Not checked yet" collects them.
- `::: formula id title source` needs a source and either `row` (the register's row that checked it) or `gap` and `who`. Never both: the build refuses it. What a check doesn't cover goes in `limit` beside the `row`; it shows as “What this check leaves out” and the page "Not checked yet" lists it apart from the gaps (`limit-list`). A plain simplification of the planner is neither: say it in the text.
- The formula itself is a ``` block in a small LaTeX-like notation (`scripts/lib/help/math.js`, plain HTML and CSS, no font or script), one formula a line; an
  indented line goes on with the sum above it. `\frac{a}{b}`, `x^{*n*}`, `\paren{…}` (tall brackets), `\smaller{a}{b}`, `\larger{a}{b}`,
  `\cases{value & if … \\ value & if …}`, `\rows{name & text \\ …}`, `\head{…}`, `\note{never below 0}`. The build refuses `÷`, a bare `^`, an unknown
  command and an open brace: a division is always a fraction, so what is divided is never in doubt. A cap goes in `\smaller`, never as "x, at most 35".
  Hidden words (`.sr`) say the structure to a screen reader and to the search.

## Worked examples

`{ id, title, given, steps, results }`. Each step's `calc` is plain arithmetic that the build recomputes. `hand` is worked out from the
stated rule. **Never copy it from the planner.** `planner(e)` runs the engine. The build compares them to half a cent (or the stated
`tolerance`). After a tax-year refresh the examples fail until someone works them out again: that is their purpose. `RULE_YEAR` in
`engine.js` is the year of the tables (2027 since 2026-12-26); the refresh changes it, and the references in `figure-sources.js` with it.

An example plan (`plans.js`) has variants, rows and `claims`: a sentence with a test, so a sentence about a result can't become untrue.

## The search

In `docs/help/assets/page.js`, with an index made from the page's own text. It skips filler words (`FILLER`), also looks for words that mean
the same (`SAME`: what people type, and the words the pages use) and other forms of a word (move, moving), and counts a rare word more than
a common one. An entry without some of the words still shows if it has at least half of their weight; a word on no page is named above the
results. When a search people make finds nothing, add the word to a page or the glossary first, and to `SAME` if the pages say it otherwise.
A few such searches are in `tests/help_page.js`.

## The checks

- `tests/help_content.js` (plain Node): dead links, unknown labels (a label is looked for in both planners together, so one that is wrong for one country
  passes: read it by hand), a top bar button the page about it does not name, examples, claims, register rows without a text, inputs, controls and
  cards on no page, abbreviations without a glossary entry, anything loaded from outside, and a stale `dist/Help.html`.
- `tests/help_page.js` (Playwright, `file://`): every page at 390 and 1280 px, light and dark, the search, the contents list.
- `test_help.js` (root): the planners' and the landing page's links.

**Dates.** `{{updated}}` is the sentence "Last updated …" with the date of the commit the files are built from, empty without git (`scripts/lib/build-info.js`, which says why not the clock; also on the landing page's foot and, through
`{{built}}` of `assembleHtml`, in each `#buildLine`, whose `{{version}}` is the page's own badge). `{{checked.us}}` and `{{checked.canada}}` are the newest dates in the register's Date column. A row without a
date, or one in the future, fails the build's check, and so does a heading of the register that names another day than its newest US row. `::: register-todo only="14,4,3" /` shows single to-dos on another page.

The register has a table per country; a Canadian row's name starts with "Canada: ", and `::: register country="canada" /` lists them. A change to `docs/validation/README.md` needs the matching text in `register.json`. A claim about checking names a row of that register.

## The links from the planners

`#helpBtn` in the top bar (in the ⋯ menu on the phone), `#panelHelpLink` in the input panel's heading (`src/shared/ui/layout/help-links.js`
maps each section to a page), two links in the US method card and one in the Canadian one, one in each limitations callout, one in each verdict (`#planVerdictChecked`), one in a blank planner's welcome (`#setupChecked`: `wireSetupPanel` copies the verdict's sentence and link), and five on the landing page (the help, the trust page for each country, `trust/fixed`, `checks`). A planner opened as a file can't see whether
`Help.html` lies beside it, so a click there also shows a note with the online address (`#helpToast`). On the web there is no note.

## The figures typed by hand: `starting-bonds.md`

The table of `docs/help/pages/validation/starting-bonds.md` is a measurement, not generated at build time (about 25 s per set on four
processes). Run it again, and update the page's version and date, when the engine's bond, draw or history code changes:

`node tests/history_draw_scan.mjs [--set income] --jobs 4 --plain-only --timing mid --keys 0g0,2g0,2g5t10-c20,3g5t10-c20,4g5t10-c20,5g5t10-c20,4g0t10-c20 --json OUT`

Money ran out = the sum of `n - survived` over the 48 households. Leave out `--std-mc`: since V295 its own copy of the history loop
(`earlyHistory` in the scan) still turns balances into today's dollars the old way, and the scan stops on its cross-check with
`historyOutcomeSteps`. The other countries' figures behind the choice are in `docs/reference.md`, "Bond reserve Step 6 (PR 1)" (V242, not rerun).
