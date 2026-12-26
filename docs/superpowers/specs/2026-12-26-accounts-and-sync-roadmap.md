# Accounts and saved plans: roadmap

Written 2026-12-26 at US V303 / Canada V147; revised the same day after the owner chose standard encryption over end-to-end.
A roadmap, not a design: each phase gets its own design note when it starts. **Nothing here is built, and the owner has
asked not to start yet.** "Outlast" is used below as the product's working name; nothing in the repository uses it yet.
Paths marked **(proposed)** do not exist. Web sources were read on 2026-12-26 and are listed at the end; anything not
confirmed is marked **unverified**. Nothing here is legal advice.

## 1. Summary

**The goal:** the planner on its own domain, where people can create an account and save their plans in it. Free of
charge for now.

**The approach:**

1. **Two editions from one source.** The offline file stays exactly as it is: no accounts, no network code, opens from
   `file://`. A second, hosted edition adds optional sign-in and saving. Both can be used without an account.
2. **Your own domain, on a host that lets you set security headers.** GitHub Pages is not suitable for a page with
   accounts (section 2.3).
3. **Supabase for the back end**, in its Canada (Central) region. It handles sign-in and stores one saved plan per planner.
4. **Sign-in by a six-digit code sent by email.** No password to choose, forget or leak.
5. **Standard encryption, not end-to-end.** Data is encrypted while it travels (TLS) and while it is stored (AES-256, done
   by Supabase). Nobody can be locked out of a plan by a forgotten passphrase. In exchange, **you can technically read
   people's plans, and a mistake in the access rules would expose them** (section 2.4).
6. **All calculation stays in the browser.** The server stores plans and never runs them.
7. **Minify the hosted build; do not obfuscate** (section 2.8).
8. **An independent review** of the access rules and sign-in before sign-ups open. With readable plans on the server, this
   matters more than it did under end-to-end encryption.

**Safe to ship before any account exists:** Phases 1 and 2.

**Decided by the owner (2026-12-26):** standard encryption; minify, do not obfuscate; no charge for now; do not start yet.

**Decisions still needed from you:**

| # | Decision | Recommendation | Needed before |
|---|---|---|---|
| D1 | Name and domain (2.3) | Check trademarks as well as domains: "Outlast" is also a video game series. Moving later strands plans saved in browsers | Phase 2 |
| D2 | Page host (2.3) | Cloudflare Pages | Phase 2 |
| D3 | Back end (2.2) | Supabase, Canada (Central) | Phase 3 |
| D4 | Sign-in methods (2.4) | Email code only; add Google if people ask | Phase 4 |
| D5 | Open or closed source (2.8) | Stay open | Nothing waits on it |
| D6 | Free or paid back-end plan (2.9) | Free while testing, paid before public sign-ups | Phase 5 |
| D7 | Who reviews the security work | A paid independent reviewer | Phase 5 |

## 2. Target design

### 2.1 Two editions

"Edition" means a build variant. Both come from the same `src/`.

| | Offline edition | Hosted edition |
|---|---|---|
| Files | `dist/Planner_US.html`, `dist/Planner_Canada.html` (unchanged names) | Same names, in a separate output folder |
| Opens from | `file://` or any web address | Only the official domain |
| Network code | None. A test proves it | Sign-in and sync only |
| Accounts | No | Optional |
| Top bar text | "Runs entirely offline: nothing leaves this device" stays true | Changes when signed in |

How: `scripts/build.js` already picks country code through the `#country/*` alias in `src/package.json`. Add a second
alias, `#edition/*` **(proposed)**, with conditions `offline` and `hosted`. The offline side resolves to a stub whose
wiring function does nothing; the hosted side resolves to the real account modules. `main.js` calls one wiring function
either way, so the "import block and one IIFE" rule holds.

Why not put accounts in the offline file: a `file://` page has no stable web origin, sign-in redirects cannot return to
it, and the promise on the top bar would stop being true. People move a plan between editions with the JSON export and
import that already exist.

### 2.2 Back end: Supabase

| What matters here | Supabase | Firebase |
|---|---|---|
| Sign-in by emailed code | Yes, built in | Email link built in; code flow **unverified** |
| Access rules | SQL row-level security; testable locally | Security rules; testable in an emulator |
| Free tier | 50,000 monthly users, 500 MB; **may pause after 7 days of low activity** | 1 GiB, 50,000 reads and 20,000 writes a day; no pause found |
| Region choice | Includes Canada (Central) | Yes (not checked in detail) |
| Exit path | Open source, plain Postgres | Proprietary |
| Fit with an open-source tool | Good | Weaker |

Pick: **Supabase**. The data is one small table, SQL rules are easy for a reviewer to read, and Postgres
is easy to leave. Firebase would also work; its main advantage is no pausing.

Never build your own sign-in. I agree with the earlier advice on that.

### 2.3 Hosting and origin

An **origin** is the scheme, host and port of an address. Browsers keep each origin's storage separate.

GitHub Pages is fine for the no-account edition. It is not adequate for accounts:

- A project page lives at `<owner>.github.io/<repo>`. Every Pages site of the same owner shares that one origin, so any
  other page published there could read the stored plan and the sign-in session.
- I found no way to set response headers on GitHub Pages, so a strict Content-Security-Policy header is not possible
  (**unverified** from GitHub's own pages; the limits page does not mention headers).
- GitHub's limits page says Pages is not for running an online business or software as a service, and that Pages sites
  "shouldn't be used for sensitive transactions like sending passwords".

Recommendation: buy a domain. Serve the hosted edition from it on a static host that supports a headers file (for
example Cloudflare Pages: a `_headers` file, 500 builds a month on the free plan; bandwidth limit **unverified**).

**What a move means for existing users.** Plans saved in the browser belong to the old origin. They do not follow.

- Keep the GitHub Pages site as it is, as the no-account edition. Do **not** attach the new domain to it: I believe
  GitHub then redirects the old address, which would leave old plans unreachable (**unverified**; test on a throwaway
  repository first).
- Add a banner there: "Accounts live at the new address. Move my plan." The button opens the new site and hands the plan
  to it directly, window to window (`postMessage`, addressed to the new origin only). Nothing goes to a server or into
  the address bar or history. The new site accepts it only from the old origin and treats it like an imported file. The
  export file is the fallback.

### 2.4 Sign-in and data protection

**Sign-in.** The person types their email address and gets a six-digit code. There is no password. Whoever controls the
email inbox can therefore open the account and read the plan. That is also true of any site with a "forgot password"
email, but say it in the help. Supabase supports authenticator apps as a second step; offer that as an opt-in later.

**What protects a saved plan:**

| Layer | What it does | Who provides it |
|---|---|---|
| TLS | Protects data between browser and server | Page host and Supabase |
| Encryption at rest (AES-256) | Protects against stolen disks and backups | Supabase |
| Row-level security | Stops one user reading another's plan | **You** (2.7) |
| Content-Security-Policy | Makes it hard for injected code to run or send data out | **You** (2.5) |
| Two-factor sign-in on your own accounts | Stops someone becoming the administrator | **You** |

Encryption at rest does **not** protect against a wrong access rule, a stolen administrator login or a leaked secret key.
In each of those cases the plans come out readable. That is the main risk of this design, and why 2.7 and the review exist.

**Who can read plans.** Every administrator of the Supabase project. Keep that to one person. House rule, to be stated in
the privacy policy: open a user's plan only when they ask for help and agree to it. Better still, ask them to send an
export file.

**Collect less.** Store the email address and the plan, nothing else. No name, birth date or account number is asked for.
The plan has free-text names (scenarios, income streams, loans): a short note beside the save control says not to put
account numbers in them. Plan contents never go into logs, error messages or analytics.

**What stays in the browser.** The plan in `localStorage`, as today, plus the Supabase session token. The token can read
the saved plan, so page security (2.5) matters. "Sign out" ends the session and asks whether to clear the plan from this
device; the default answer on a shared computer should be yes, so word the question that way.

**End-to-end encryption later.** It can be added as an opt-in without changing the tables much: a saved plan would hold
an encrypted envelope instead of readable JSON. Appendix A keeps the design. Plans saved before someone opts in were
readable until then, and may sit in backups for a while after.

### 2.5 Keeping the page itself safe

Anyone who can change the page, or run a script in it, can read the plan on screen and use the signed-in session.

- **A strict Content-Security-Policy header:** scripts allowed only by the hash of the one inline script (the build
  computes it), connections only to the Supabase project, no framing. The source has no inline event handlers and no
  `eval` today (checked), so this is feasible; inline styles need `style-src 'unsafe-inline'`.
- **No third-party scripts:** no analytics, no web fonts, no error-reporting service.
- **Two-factor sign-in** on GitHub, the domain registrar, the page host, Supabase and your email. This matters more than
  any code.
- **Treat a downloaded plan as untrusted input:** it goes through `normalizeState`, and every name through `escapeHtml`
  before it reaches `innerHTML`.

**What you may claim:** "Your plan is encrypted in transit and at rest. We do not sell it or share it for advertising, and
we open it only if you ask us to." Do **not** say "end-to-end encrypted", "private to you" or "we cannot see your plan".
In the US an inaccurate security claim is itself a legal risk (2.9).

### 2.6 Saving and sync

**The unit.** One saved record per planner per account: `us` and `canada`. Each holds what autosave holds (`state` and
`mode`) plus the named scenarios. Layout and card preferences stay on the device, as they stay out of exports today. The
market scenario card's settings also stay local.

**Rules, in order of importance:**

1. The device's `localStorage` copy stays the working copy. Saving to the account never blocks typing. Offline edits wait.
2. Upload what autosave writes: `movePreview?.real ?? scenarioSnapshot ?? state`. A market scenario or a previewed move
   is never uploaded, nor is the first-run example (`hasPersonalizedData` is false).
3. **Whose plan is on this device?** Keep the account id beside the local plan. If it is empty or a different account's,
   ask before uploading or replacing anything. Otherwise a second person signing in on a shared computer would pull the
   first person's plan into their own account.
4. Each record has a whole-number **version**. An upload says "replace version N with N+1" and the database refuses
   anything else. Uploads are debounced (about 30 seconds idle). Do not rely on an upload when the page closes: a "not
   yet uploaded" flag kept in `localStorage` sends it on the next visit.
5. Download on sign-in and when the tab regains focus, if the server's version is newer.
6. **Conflict** (this device has unsent edits and the server moved on, or the server's version is lower than the last one
   seen here): ask once. "Keep this device's plan" or "Use the saved one". The one not chosen is kept as a named scenario
   with the date. Nothing is lost and nothing is merged field by field. Scenario lists are joined by id, with a short list
   of deleted ids so deletions stick.
7. A downloaded plan goes through `normalizeState(raw, { save: true })` and then `replaceState` in
   `src/shared/core/edits.js`, as one undoable entry ("Loaded from your account"), followed by `syncControls`,
   `syncContributionControls`, `render` and `saveInputs`, as `loadScenario` does. `marketScenario` is stripped, as at boot.

### 2.7 Access rules

**Row-level security (RLS)** is a database rule checked on every row: the database, not the page, decides who may read
it. The page holds a "publishable" key that is public by design; it is safe only because RLS is on. The "secret" key
bypasses RLS and must never be in the repository, the page or CI logs.

**This is the most important code in the project.** Plans are readable on the server, so a wrong rule exposes them all.

```sql
create table public.saved_plans (
  user_id    uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  planner    text   not null check (planner in ('us', 'canada')),
  version    bigint not null check (version > 0),
  data       jsonb  not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 700000),
  updated_at timestamptz not null default now(),
  primary key (user_id, planner)
);
alter table public.saved_plans enable row level security;
revoke all on public.saved_plans from anon, authenticated;
grant select, insert, update, delete on public.saved_plans to authenticated;
create policy "own rows only" on public.saved_plans
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
```

A trigger refuses an insert whose version is not 1 and an update whose version is not exactly `old.version + 1`, and sets
`updated_at`. The upload updates "where version = N" and treats zero rows changed as a conflict. The primary key caps each
user at two records; the length check caps their size (700,000 is a starting guess: measure a large real plan first).

**Tests that prove one user cannot read another's** (they run against a local Supabase in CI, then against the real
project before launch **and after every change to the database**):

- User B selects user A's row: zero rows. B updates or deletes it: zero rows changed.
- B inserts a row carrying A's id, or changes their own row's id to A's: refused.
- A visitor who is not signed in: reads nothing, writes nothing.
- Every table in the `public` schema has RLS on (a query over the catalog), so a table added later cannot be forgotten.
- No view or `security definer` function exists in an exposed schema.
- A version that does not go up by exactly one is refused. Two uploads racing from the same version: one wins, one is told.
- **The tests can fail:** one run with the policy removed must turn the suite red.

Supabase's local test tooling (the CLI and its database tests) was **not verified** in this session; the phase's design
note confirms it.

### 2.8 Minify, do not obfuscate

**Decided (owner, 2026-12-26).** The hosted build uses the existing `--minify` flag of `scripts/build.js`. The offline file
stays readable. The reasons:

- The code and its history are already public under MIT, and that cannot be withdrawn for versions already published.
- Obfuscation slows the engine. Measured on 2026-12-26 on the US planner (javascript-obfuscator 5.12.2, Chromium, the
  historical backtest, median of 10 rounds in one run):

| Build | File size | Gzipped | Load | Backtest |
|---|---|---|---|---|
| As now | 1.83 MB | 434 KB | 0.9 s | 73 ms |
| Minified | 1.18 MB | 344 KB | 0.7 s | 73 ms |
| Minified, low preset | 2.12 MB | 552 KB | 0.8 s | 113 ms (1.5 times) |
| Minified, medium preset | 7.79 MB | 2.8 MB | 4.6 s | 2,934 ms (40 times) |

- ProjectionLab, a paid product, does the same: its web app, checked the same day, ships minified JavaScript with no sign
  of obfuscation.

**Still open (D5): open or closed source.** Closing it would mean a private repository and a new licence for future versions
only. Recommendation: stay open. Nothing in the phases below depends on the answer.

### 2.9 Running it

- **Account deletion.** One button. It deletes the user's rows and then the account (cascade). Deleting the account
  itself needs a small server-side function holding the secret key (**unverified** detail). State how long backups keep
  deleted data.
- **Data export.** The JSON export that exists today, without contacting the server.
- **Backups.** Supabase's production checklist says free-plan backups cannot be downloaded. Every device also holds its
  plan, so a lost database is repaired by people's next upload. Still, restore from a backup once before launch.
- **Breach plan.** One page, written before launch: who to call, how to rotate the secret key, how to force sign-outs,
  what to tell users, where the record is kept. A leak would expose email addresses
  together with incomes, balances, ages and spending, so assume you would have to tell every affected person.
- **Abuse limits.** Two rows per user and a size cap (2.7). Supabase's default sign-in limits (one code per 60 seconds
  per address, 360 codes an hour). Add a CAPTCHA only if abuse appears; it brings in a third-party script.
- **Monitoring without plan data.** Supabase's own dashboard and logs: user count, row count, error rates. An uptime
  check on the page. No client-side analytics or error reporting.
- **Email deliverability.** Supabase's built-in sender is limited to 2 messages an hour, so set up your own sender on
  your domain (SPF, DKIM and DMARC records). With your own sender the default is 30 new users an hour, adjustable. Use
  the six-digit code template, not links: mail scanners open links and use them up. Turn off link tracking.
- **Costs.** Domain: yearly. Page host: free tier likely enough. Supabase: free while testing; the paid plan before
  public sign-ups, because of pausing and backups (price **not checked**). Email sender: free tiers exist (**not
  checked**). The security review is probably the largest single cost.
- **Privacy law (not legal advice; see a lawyer before launch).** You will hold email addresses tied to
  readable financial details, which is sensitive personal information. Publish a short privacy policy: what is stored, where (Canada), who the providers are, how to delete.
  - *Canada:* PIPEDA covers commercial activity. A breach with "a real risk of significant harm" must be reported to the
    Privacy Commissioner and to the people affected, and a record of every breach kept for two years. Quebec has its
    own, stricter law (**not researched**).
  - *US:* every state has a breach-notification law; they are generally triggered by a name with
    items such as an account number, which you do not ask for. Do not count on their exemption for encrypted data: it
    would not cover a leak through a wrong access rule. California's CCPA applies above about $26.6M
    revenue or 100,000 consumers (2026 figures; 2027 adjustments were announced on 2026-12-08 and **not read**).
    Financial-sector rules were **not researched**.
  - *Europe:* **not researched**. Simplest: do not market there until you have advice.

## 3. Phases

Sizes are relative. Each phase bumps the version badges and updates `README.md`, the help (`docs/help/`) and the topic
file `docs/architecture/inputs-and-ui.md` in the same PR, as `CLAUDE.md` requires.

### Phase 0: name and accounts (small; no code)

- **You:** settle D1 and D2. Buy the domain from a registrar with two-factor sign-in and a transfer lock. Turn on
  two-factor sign-in for GitHub and your email.
- **Exit:** decisions recorded in `docs/roadmap.md` under "Open work".

### Phase 1: named scenarios that survive a reload (small; depends on nothing; safe before accounts)

- **Why first.** Named scenarios are kept in memory only and vanish on reload. An account that saves "your plan" has to
  save them too, so they need a stored form first.
- **Files.** `src/shared/ui/plans/scenarios.js`, `src/shared/ui/plans/storage.js` (a scenarios key), both `index.html`
  shells for the version badge.
- **Watch.** Stored scenarios go through `normalizeState(raw, { save: true })`; the call count in
  `tests/normalize_state_sites.js` changes. Reset must say whether it also clears them. Handle full storage.
- **Tests.** A root `test_*.js`: save, reload, load, delete, reload; a damaged stored list does not stop the page loading.
- **Exit:** scenarios survive a reload in both planners, and the phone-width check passes.

### Phase 2: the hosted site (medium; depends on D1 and D2; safe before accounts)

- **Scope.** The `#edition/*` alias and `--edition hosted` in `scripts/build.js`, with `--minify` for the hosted build. A
  deploy job for the new host in `.github/workflows/test.yml` that publishes the tested artifact, as the Pages job does.
  The headers file with the Content-Security-Policy; the build computes the script hash. The "Move my plan" banner on the
  old site and the hand-over receiver on the new one.
- **Files.** `scripts/build.js`, `scripts/lib/assemble-html.js`, `src/package.json`, both `main.js` (one wiring call), a
  stub module per edition **(proposed)**, `.github/workflows/test.yml`, `src/shared/ui/plans/saved-plan.js`.
- **You:** create the host account with two-factor sign-in, point the domain at it, add the deploy token as a GitHub
  secret. Do not attach the domain to GitHub Pages.
- **Tests.** A structural guard in `tests/`: the offline entry's import graph contains no account module. A Playwright check
  that the offline page makes zero network requests. A check that the hosted page loads with no CSP violation. The full
  suites against the minified hosted build. A test that the hand-over is refused from any other origin and that an
  accepted plan goes through `normalizeState`.
- **Exit:** the planner is live on your domain without accounts, and the old site is unchanged for people who do nothing.

### Phase 3: back end and access rules (medium; depends on D3)

- **Scope.** The database as migration files in the repository, `supabase/` **(proposed)**: the table, the policy, the
  version trigger, the account-deletion function. No page changes.
- **You:** create the Supabase project (Canada Central) with two-factor sign-in; set up the email sender and DNS records;
  switch the email templates to the six-digit code; set the code's lifetime; keep the secret key in a password manager only.
- **Tests.** The list in 2.7, run locally and in CI if the tooling allows.
- **Exit:** every test in 2.7 passes on a local database and on the real project with two throwaway accounts.

### Phase 4: accounts in the planner (large; depends on Phases 1-3; three PRs)

1. **Sign-in** (medium). An account panel, `src/shared/ui/account/` **(proposed)**: sign in by code, sign out, and clear this
   device. The Supabase client is bundled into the hosted file, pinned; its size is **not measured**. Top bar wording
   changes when signed in.
2. **Saving and sync** (medium). The rules of 2.6, hooked beside `saveInputs` in `src/shared/ui/plans/autosave.js` and
   loading through `replaceState`. `#saveStatus` shows each state: saved, waiting, offline, conflict.
3. **Delete my account** (small), with the saved plans, plus the note about free-text names.

- **Watch.** All state writes go through `src/shared/core/edits.js` (`tests/state_writes.js`).
- **Tests.** Playwright with the back end mocked by request interception: two "devices" in two browser contexts, conflict
  both ways, offline then online, a second account on the same device, the example household and a market scenario are not
  uploaded, sign-out clears what it says it clears.
- **Test privately.** Turn new sign-ups off in Supabase and add test accounts by hand until Phase 5 is done. A hidden link
  is not enough: the page and its publishable key are public.

### Phase 5: launch gate (small to medium; depends on Phase 4)

- **You:** hire the reviewer (D7) with section 2 and the code. Publish the privacy policy and terms. Settle D6. Write the
  breach page. Do one restore from backup.
- **A session:** fixes what the review finds; adds the uptime check; writes the help pages for accounts.
- **Exit:** review findings closed or accepted in writing; a full sign-up, save, second-device and deletion run on the
  real site with a fresh email address; then open sign-ups.

### Later, optional

- **A second sign-in step** (authenticator app), opt-in. Plan limits on Supabase's free tier: **unverified**.
- **End-to-end encryption**, opt-in (Appendix A), and an export file with a passphrase.
- **Paid features.** Not planned. If that changes, charge for something the server provides: a lock in the browser can be
  removed by anyone. It would also change which privacy laws apply.

## 4. Risks

| Risk | What reduces it |
|---|---|
| **A wrong access rule exposes readable plans** | The 2.7 tests in CI, including one that must fail; the review; one small table |
| Someone gets into your Supabase account or finds the secret key | Two-factor sign-in; one administrator; the key only in a password manager; a rotation step in the breach page |
| Someone takes over your GitHub, host or domain account and serves a bad page | Two-factor sign-in everywhere; CSP; few people with access |
| A script-injection bug reads the plan or the session | CSP by hash; no third-party scripts; names go through `escapeHtml`; reviewer looks at every `innerHTML` |
| Someone gets into a user's email and so their plan | Say so in the help; opt-in second step later |
| A shared computer mixes two people's plans | The account id kept beside the local plan; the sign-out question (2.6, 2.4) |
| A free project pauses and saving stops | Paid plan before launch; a failed save never blocks the planner |
| Sync overwrites a good plan | Versions; conflicts become scenarios; every load is one Undo entry |
| A claim on the site is stronger than the truth | The wording in 2.5; reviewer reads the marketing text too |
| The offline promise breaks by accident | The import-graph guard and the zero-requests test (Phase 2) |
| You hold sensitive data without the paperwork | Privacy policy, breach page and legal advice before launch (2.9) |
| Sign-in email lands in spam | Own sender with SPF, DKIM, DMARC; code, not link |

## 5. Open questions

1. Should the hosted edition call the Supabase web interface directly with `fetch` instead of bundling the client library?
   Smaller and easier to audit, but token refresh must be written by hand.
2. Will the old GitHub Pages site stay for good, or close after a notice period?
3. Does a free tool count as commercial activity under Canada's PIPEDA, and what does Quebec's law require? (Lawyer.)
4. Is a Canadian region enough for your privacy policy, or do US users expect US storage? (Lawyer.)
5. Should accounts nobody has used for a long time be deleted, after an email warning? Holding less is safer.
6. Does the MCP tool (`src/shared/ui/mcp-tools.js`) need a note in the privacy policy, since an assistant in the browser
   can read the projection?

## 6. Sources (read 2026-12-26)

This session could not open most sites directly. Where a page is marked *source file*, I read the publisher's own copy
on GitHub. Where marked *search summary*, I saw only a search engine's summary of the page; confirm before relying on it.

- OWASP Password Storage Cheat Sheet (*source file*): Argon2id and PBKDF2 figures.
  https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- MDN, Secure contexts (*source file*): `file` and `localhost` addresses listed as potentially trustworthy.
  https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts
- MDN, `SubtleCrypto.deriveKey()` (*source file*): HKDF, PBKDF2, ECDH, X25519; no Argon2.
  https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey
- GitHub Pages limits (*source file*, plus *search summary* for the "sensitive transactions" sentence): not for online
  business or SaaS; 1 GB site; soft 100 GB a month.
  https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- GitHub, About custom domains (*source file*): says nothing on redirecting the `github.io` address.
  https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages
- GitHub Pages from private repositories needing a paid plan (*search summary* of GitHub's documentation).
- Supabase, Security and Multi-Factor Authentication (*search summary*): customer data encrypted at rest with AES-256 and in
  transit with TLS; authenticator apps supported. https://supabase.com/security ,
  https://supabase.com/docs/guides/auth/auth-mfa
- ProjectionLab, Security and data-security help (*search summary*): the same kind of encryption, access limited to few
  staff, support opens a plan with permission. https://projectionlab.com/security , https://projectionlab.com/help/data-security
- Supabase, Row Level Security (*source file*): enable on every exposed table; name the role; `(select auth.uid())`;
  secret key bypasses RLS; views and `security definer`. https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase, production checklist (*source file*): 7-day low-activity pause on the free plan; free backups not
  downloadable; auth rate limits; 30 new users an hour with your own sender. https://supabase.com/docs/guides/deployment/going-into-prod
- Supabase, passwordless email (*source file*): six-digit code, `signInWithOtp`, `verifyOtp`, the `{{ .Token }}`
  template. https://supabase.com/docs/guides/auth/auth-email-passwordless
- Supabase pricing, built-in email limit (2 an hour), paused projects restorable for 90 days, Canada (Central) region
  (*search summaries*). https://supabase.com/pricing , https://supabase.com/docs/guides/auth/auth-smtp ,
  https://supabase.com/docs/guides/platform/regions
- Firebase Firestore quotas and Authentication limits (*search summaries*). https://firebase.google.com/docs/firestore/quotas ,
  https://firebase.google.com/docs/auth/limits
- javascript-obfuscator README (*source file*, master branch, first 100,000 characters): speed and size warnings,
  presets. https://github.com/javascript-obfuscator/javascript-obfuscator
- Cloudflare Pages headers and limits (*search summary*). https://developers.cloudflare.com/pages/configuration/headers/
- WebAuthn PRF support (*search summary* of vendor posts and browser bug trackers; no authoritative table found). NIST
  SP 800-38D on random nonces in AES-GCM (*search summary*): the reason for a fresh key per save.
- Office of the Privacy Commissioner of Canada, mandatory breach reporting (*search summary*).
  https://www.priv.gc.ca/en/privacy-topics/business-privacy/safeguards-and-breaches/privacy-breaches/respond-to-a-privacy-breach-at-your-business/gd_pb_201810/
- California Privacy Protection Agency, CCPA thresholds (*search summary*). https://www.cppa.ca.gov/regulations/cpi_adjustment.html
- US state breach-notification laws and their encryption exemptions (*search summaries* of NCSL and IAPP).
  https://www.ncsl.org/technology-and-communication/security-breach-notification-laws

**Not verified at all:** prices of any paid plan;
WebCrypto from `file://` in Firefox and Safari (it works in Chromium: 600,000 PBKDF2 iterations took about 0.1 s
on a cloud machine; expect longer on a phone); Supabase's local test tooling; how an account deletes itself in Supabase; the `github.io` redirect.

## Appendix A: end-to-end encryption, if it is ever wanted

Not part of the plan. This is the design from the first version of this roadmap, kept so it need not be worked out again.
It has not been reviewed by a specialist. It would need a second table, `account_keys`, with the same policy as
`saved_plans`; "plan blob" below is an encrypted `saved_plans` record. The web-app limit applies: whoever serves the page can
change it, so it protects against a database leak, not against a bad page.

Terms: a **KDF** (key derivation function) turns a passphrase into a key, slowly on purpose. A **nonce** is a number used
once per encryption. **Associated data (AAD)** is a label that is not secret but is locked to the ciphertext, so a blob
cannot be moved or relabelled without detection. An **envelope** is the stored record: version, parameters, ciphertext.

Everything uses the browser's built-in WebCrypto (`crypto.subtle`). No crypto library is added.

**Key hierarchy**

1. **Account key.** 32 random bytes from `crypto.getRandomValues`, made once at setup. Never sent anywhere in the clear.
2. **Passphrase key.** PBKDF2-HMAC-SHA256, 600,000 iterations, 16-byte random salt, from the passphrase. It encrypts a
   copy of the account key ("wrapped key").
3. **Recovery key.** 32 random bytes shown once, as groups of letters and digits, to print or save. A key derived from it
   with HKDF-SHA256 wraps a second copy of the account key.
4. **Blob key.** For each save: HKDF-SHA256 over the account key with a fresh 32-byte random salt. It encrypts that one
   save. A new key per save means nonce reuse is not a practical concern.

**Cipher.** AES-256-GCM everywhere, random 12-byte nonce, 16-byte tag.

**Why PBKDF2 and not Argon2id.** OWASP prefers Argon2id (19 MiB, 2 passes, 1 thread, or 46 MiB with 1 pass) and lists
PBKDF2-HMAC-SHA256 at 600,000 iterations as the alternative. WebCrypto has PBKDF2 and HKDF but not Argon2, so Argon2id
means shipping a WebAssembly library in a project with no runtime dependencies. PBKDF2 is weaker against graphics-card
guessing, so the passphrase rule carries more weight: at least 14 characters or four random words, with a "generate one
for me" button. The envelope names its KDF, so Argon2id can be added later without breaking old data. This is the choice
I most want the reviewer to confirm.

**Envelope, version 1** (JSON; binary fields base64):

```json
{ "v": 1, "kdf": "PBKDF2-SHA256", "iter": 600000, "salt": "…",
  "wrapPass": { "n": "…", "ct": "…" }, "wrapRecovery": { "n": "…", "ct": "…" } }
{ "v": 1, "blobSalt": "…", "n": "…", "ct": "…" }
```

The first is the key record (one per account). The second is a plan blob. The client refuses `iter` below 600,000 or
above 10,000,000 (a huge value would freeze the page) and any `v` or `kdf` it does not know. Each HKDF use has its own
fixed `info` label (`outlast-recovery-wrap-v1`, `outlast-blob-v1`), so no two purposes can share a key.

**Encrypted export file.** It has no account, so no account key, recovery key or user id. Each file gets a fresh salt; the
passphrase key made from it encrypts that one file directly. Its envelope carries `"type": "file"`. There is no recovery
for a forgotten file passphrase; the export dialog says so.

**Associated data.** Key record: `outlast-key|1|<user id>|pass` or `…|recovery`. Plan blob:
`outlast-plan|1|<user id>|<us or canada>|<version number>`. Export file: `outlast-file|1|<us or canada>`. A blob copied to another user, planner or version fails to
decrypt.

**Login versus passphrase.** Sign-in is an emailed code (or Google). There is no login password, so nothing derived from
the passphrase is ever sent. Someone who takes over a person's email can sign in, but gets only ciphertext; the worst
they can do is delete or overwrite the server copy. If you later insist on email-and-password login, the login password must be a different
secret, or be derived separately as password managers do; that is more work and more review.

**Passphrase change.** Unwrap the account key with the old passphrase, wrap it with the new one, replace the key record.
Plans are not re-encrypted. An old backup of the key record still opens with the old passphrase, so if a passphrase may
have leaked, offer "new account key" instead: new key, new recovery key, both planners' blobs re-encrypted. The key record
and both blobs must be replaced in **one database transaction** (a database function that runs with the caller's own
rights). Done as separate requests, a dropped connection halfway leaves blobs that no stored key opens.

**Lost login versus lost passphrase.**

| Lost | Result |
|---|---|
| Access to the email inbox | Cannot sign in. The server copy is unreachable; plans on their devices still work. Offer "change email" while signed in |
| Passphrase | Use the recovery key, then set a new passphrase |
| Passphrase and recovery key | The server copy cannot be read by anyone. A device that still shows the plan can "start over": delete the server copy, make a new account key, upload again |
| Everything, and no device has the plan | Gone. Say so at setup, in plain words |

**What stays in the browser between visits.** The plan itself, unencrypted, in `localStorage`, exactly as today. The
Supabase session token. With "stay unlocked on this device" on: the account key as a non-extractable `CryptoKey` in
IndexedDB (scripts can use it but cannot read its bytes). "Sign out and clear this device" removes the key and session
and asks whether to remove the local plan too.

**What the server still sees.** Email address, user id, sign-in times, IP addresses in logs, which planners have a saved
blob, when and how often it changes, its version number, and its size (pad to 4 KiB steps to blur that). It does not
see any plan value, scenario name, passphrase or key.
