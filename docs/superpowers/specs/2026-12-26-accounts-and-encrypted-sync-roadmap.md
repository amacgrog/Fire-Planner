# Accounts and encrypted sync: roadmap

Written 2026-12-26 at US V303 / Canada V147. A roadmap, not a design: each phase gets its own design note when it starts.
Nothing here is built. "Outlast" is used below as the product's working name; nothing in the repository uses it yet.
Paths marked **(proposed)** do not exist. Web sources were read on 2026-12-26 and are listed at the end; anything I could
not confirm is marked **unverified**. Nothing here is legal advice.

## 1. Summary

**What you asked for:** end-to-end encryption of plans, accounts, plans stored on a server, and scrambled code.

**What I recommend:**

1. **Two editions from one source.** The offline file stays exactly as it is: no accounts, no network code, opens from
   `file://`. A second, hosted edition adds optional sign-in and sync. Both keep the no-account mode.
2. **Supabase for the back end**, in its Canada (Central) region. It only handles sign-in and stores scrambled data.
3. **No login password.** People sign in with a six-digit code sent by email (optionally Google as well). The only secret
   they choose is the encryption passphrase, and it never leaves the browser. This removes the risk that the server
   receives something that unlocks a plan.
4. **Move the hosted edition to your own domain on a host that lets you set security headers.** The current GitHub Pages
   address is not suitable for a page that handles keys (section 2.3).
5. **Encryption:** a random account key made in the browser encrypts the plans (AES-256-GCM). The passphrase and a
   recovery key each lock a copy of that account key. The server stores only locked copies and ciphertext (section 2.4).
6. **Do not obfuscate. Minify only.** Obfuscation would cost speed and trust and protect almost nothing, because the code
   and its history are already public under MIT. Section 2.8 lays out the other options and gives the build steps if you
   decide otherwise.
7. **Pay for one independent review** of the access rules and the encryption before sign-ups open.

**Safe to ship before any account exists:** Phases 1 and 2 (encrypted export file, saved scenarios that survive a reload,
the edition split, the new host with headers, minified hosted build).

**Decisions needed from you** (each has my pick; details in the section named):

| # | Decision | My pick |
|---|---|---|
| D1 | Product name and domain (2.3) | Buy one domain now; it fixes the web origin for good |
| D2 | Back end (2.2) | Supabase, Canada (Central) |
| D3 | Sign-in methods (2.4) | Email code; add Google only if people ask |
| D4 | Where the hosted edition lives (2.3) | A static host with header control, not GitHub Pages |
| D5 | Stay open source, or close the source (2.8) | **Part decided 2026-12-26: minify, do not obfuscate.** Open or closed source is still to confirm; my pick is open |
| D6 | Free or paid back-end plan at launch (2.9) | Paid before public sign-ups; free while testing |
| D7 | Is this a business? (2.9) | Decide before launch; it changes which privacy laws apply |
| D8 | Who reviews the security work (Phase 5) | A paid independent reviewer |
| D9 | "Stay unlocked on this device" default (2.4) | On, with a clear "Sign out and clear this device" |

**Where this differs from the earlier advice:**

- "Start with autosave plus an export file": both already exist (`src/shared/ui/plans/autosave.js`,
  `src/shared/ui/plans/scenario-export.js`). What is missing is the encryption of the export, and that named scenarios
  are kept in memory only and vanish on reload. Phase 1 covers both.
- The earlier advice did not say how the login relates to the passphrase. That is the easiest place to break end-to-end
  encryption. Recommendation 3 settles it.
- "Free tiers should cover a small user base": partly. Supabase may pause a free project after 7 days of low activity,
  and its built-in email sends 2 messages an hour. A launch needs your own email sender and, I think, the paid plan.
- "Lose passphrase and recovery key and the plan is gone": only the server copy. A device that still has the plan can
  upload it again under a new key (2.4).
- "A real edge over ProjectionLab": yes, but the claim must be worded with care (2.5).
- GitHub Pages as host and code obfuscation were not covered before. Both are below.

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
it, and the promise on the top bar would stop being true. People move a plan between editions with the encrypted export
file from Phase 1.

### 2.2 Back end: Supabase

| What matters here | Supabase | Firebase |
|---|---|---|
| Sign-in by emailed code | Yes, built in | Email link built in; code flow **unverified** |
| Access rules | SQL row-level security; testable locally | Security rules; testable in an emulator |
| Free tier | 50,000 monthly users, 500 MB; **may pause after 7 days of low activity** | 1 GiB, 50,000 reads and 20,000 writes a day; no pause found |
| Region choice | Includes Canada (Central) | Yes (not checked in detail) |
| Exit path | Open source, plain Postgres | Proprietary |
| Fit with an open-source tool | Good | Weaker |

Pick: **Supabase**. The data is one small table of ciphertext, SQL rules are easy for a reviewer to read, and Postgres
is easy to leave. Firebase would also work; its main advantage is no pausing.

Never build your own sign-in. I agree with the earlier advice on that.

### 2.3 Hosting and origin

An **origin** is the scheme, host and port of an address. Browsers keep each origin's storage separate.

GitHub Pages is fine for the no-account edition. It is not adequate for accounts:

- A project page lives at `<owner>.github.io/<repo>`. Every Pages site of the same owner shares that one origin, so any
  other page published there could read the stored plan and keys.
- I found no way to set response headers on GitHub Pages, so a strict Content-Security-Policy header is not possible
  (**unverified** from GitHub's own pages; the limits page does not mention headers).
- GitHub's limits page says Pages is not for running an online business or software as a service, and that Pages sites
  "shouldn't be used for sensitive transactions like sending passwords".

Recommendation: buy a domain. Serve the hosted edition from it on a static host that supports a headers file (for
example Cloudflare Pages: a `_headers` file, 500 builds a month on the free plan; bandwidth limit **unverified**). The
back end and the page host are then two separate companies, which matters in 2.5.

**What a move means for existing users.** Plans saved in the browser belong to the old origin. They do not follow.

- Keep the GitHub Pages site as it is, as the no-account edition. Do **not** attach the new domain to it: I believe
  GitHub then redirects the old address, which would leave old plans unreachable (**unverified**; test on a throwaway
  repository first).
- Add a banner there: "Accounts live at the new address. Move my plan." The button opens the new site and hands the plan
  to it directly, window to window (`postMessage`, addressed to the new origin only). Nothing goes to a server or into
  the address bar or history. The new site accepts it only from the old origin and treats it like an imported file. The
  export file is the fallback.

### 2.4 Encryption design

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

### 2.5 The limit of end-to-end encryption in a web app

Whoever delivers the JavaScript can change it. A changed page could send the passphrase somewhere. This is true of every
web app that claims end-to-end encryption. It does not make the encryption pointless: it defeats a database leak, a
curious or compelled back-end provider, and a stolen backup. It does not defeat someone who controls your page host,
your domain, your GitHub account or your build.

**Reduce it:**

- Page host and back end are separate companies. Supabase cannot change the page.
- A strict Content-Security-Policy header: scripts allowed only by the hash of the one inline script (the build computes
  it), connections only to the Supabase project, no framing. The source has no inline event handlers and no `eval`
  today (checked), so this is feasible; inline styles need `style-src 'unsafe-inline'`. No third-party scripts at all:
  no analytics, no fonts, no error-reporting service.
- Two-factor sign-in on GitHub, the domain registrar, the page host and Supabase. This matters more than any code.
- Public source and a repeatable build. CI records the SHA-256 of each published file, so anyone can compare what they
  were served with what the source builds.
- The offline file is the answer for anyone who will not trust a served page.

**What you may claim:** "Your plan is encrypted in your browser before it is uploaded. We store only the encrypted copy
and cannot read it. As with any website, you rely on the code this site serves; the source is public." Do not say
"zero-knowledge", "we can never" or "unhackable". In the US an inaccurate security claim is itself a legal risk (2.9).

### 2.6 Sync

**The unit.** One encrypted blob per planner per account: `us` and `canada`. Each holds what autosave holds
(`state` and `mode`) plus the named scenarios. Layout and card preferences stay on the device, as they stay out of
exports today. The market scenario card's settings also stay local.

**Rules, in order of importance:**

1. The device's `localStorage` copy stays the working copy. Sync never blocks typing. Offline edits just wait.
2. Upload what autosave writes: `movePreview?.real ?? scenarioSnapshot ?? state`. A market scenario or a previewed move
   is never uploaded.
3. Each blob has a whole-number **version**. An upload says "replace version N with N+1". The database refuses anything
   else. Uploads are debounced (about 30 seconds idle). Do not rely on an upload when the page closes: encryption is
   asynchronous and browsers cut it off. A "not yet uploaded" flag kept in `localStorage` sends it on the next visit.
4. Download on unlock and when the tab regains focus, if the server's version is newer.
5. **Conflict** (this device has unsent edits and the server moved on): ask once. "Keep this device's plan" or "Use the
   other device's". The one not chosen is saved as a named scenario with the date. Nothing is lost and nothing is merged
   field by field. Scenario lists are joined by id, with a short list of deleted ids so deletions stick.
6. **Rollback** (the server returns an older version than this device last saw): refuse it, keep the local plan, show a
   warning. The version is inside the associated data, so an old blob cannot be relabelled as new. A brand-new device
   cannot detect a rollback; say so in the design note.
7. A downloaded plan goes through `normalizeState(raw, { save: true })` and then `replaceState` in
   `src/shared/core/edits.js`, as one undoable entry ("Loaded from your account"), followed by `syncControls`,
   `syncContributionControls`, `render` and `saveInputs`, as `loadScenario` does. `marketScenario` is stripped, as at boot.

### 2.7 Access rules

**Row-level security (RLS)** is a database rule checked on every row: the database, not the page, decides who may read
it. The page holds a "publishable" key that is public by design; it is safe only because RLS is on. The "secret" key
bypasses RLS and must never be in the repository, the page or CI logs.

```sql
create table public.plan_blobs (
  user_id    uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  planner    text   not null check (planner in ('us', 'canada')),
  version    bigint not null check (version > 0),
  envelope   text   not null check (char_length(envelope) <= 700000),
  updated_at timestamptz not null default now(),
  primary key (user_id, planner)
);
alter table public.plan_blobs enable row level security;
create policy "own rows only" on public.plan_blobs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
```

`account_keys` (one row per user, the key record) gets the same policy. Only the signed-in role is granted access to
either table; the anonymous role gets none. A trigger **refuses** an insert whose version is not 1 and an update whose
version is not exactly `old.version + 1`, and sets `updated_at`. It must refuse, not correct: the version is locked into
the ciphertext, so a corrected number would make the blob impossible to open. The upload updates "where version = N" and
treats zero rows changed as a conflict. After "start over", the version begins at 1 again, so the device must also forget
the last version it saw; other devices are told by a new random key id in the key record, not by a rollback warning. The
primary key caps each user at two blobs; the length check caps their size.

**Tests that prove one user cannot read another's** (they run against a local Supabase, then once against the real
project before launch):

- User B selects user A's row: zero rows. B updates or deletes it: zero rows changed.
- B inserts a row carrying A's id: refused.
- A visitor who is not signed in: reads nothing, writes nothing.
- Every table in the `public` schema has RLS on (a query over the catalog), so a table added later cannot be forgotten.
- No view or `security definer` function exists in an exposed schema.
- A version that does not go up by exactly one is refused. Two uploads racing from the same version: one wins, one is told.
- A failure in the middle of "new account key" leaves the old key record and both old blobs in place.

Supabase's local test tooling (the CLI and its database tests) was **not verified** in this session; the phase's design
note confirms it.

### 2.8 Obfuscation

**What it is.** Minifying shortens names and strips comments. Obfuscating goes further: it rewrites the code's shape so
it is tedious to read. Neither is encryption. The browser must run the code, so a determined person can always recover
working logic, and free tools undo common obfuscators.

**What it would and would not do here:**

- The whole engine, with comments, design notes and history, is public on GitHub under the MIT licence. That licence
  cannot be withdrawn for versions already published. Anyone can keep and reuse today's code forever. Obfuscating the
  published file while the source sits beside it protects nothing.
- It works against the encryption promise. "Trust that this page does not leak your passphrase" is believable when
  people can read the code and rebuild it. Scrambled code cannot be checked.
- Speed. Measured on 2026-12-26 on the US planner (javascript-obfuscator 5.12.2, Chromium, the historical backtest,
  median of 10 rounds in one run; the projection's rows matched on the figures compared):

  | Build | File size | Gzipped | Load | Backtest |
  |---|---|---|---|---|
  | As now | 1.83 MB | 434 KB | 0.9 s | 73 ms |
  | Minified | 1.18 MB | 344 KB | 0.7 s | 73 ms |
  | Minified, low preset | 2.12 MB | 552 KB | 0.8 s | 113 ms (1.5 times) |
  | Minified, medium preset | 7.79 MB | 2.8 MB | 4.6 s | 2,934 ms (40 times) |

  The low preset is noticeable; the medium one is unusable. A phone would be slower throughout.
- Debugging. Error reports from users become unreadable without a private source map, and a bug that appears only in the
  obfuscated build is hard to find.
- Results must stay exact to the cent. Every test would have to run against the obfuscated file too.

**Decided (owner, 2026-12-26): minify, do not obfuscate.** The rest of this section is the reasoning, and the steps in
case that changes. For comparison, ProjectionLab's web app, checked the same day, ships minified JavaScript with no sign of
obfuscation, and runs its simulation in a browser worker.

**The realistic options:**

| Option | What it buys | What it costs |
|---|---|---|
| A. Stay open, minify only | Smaller file. Trust for the encryption claim. No speed loss | Anyone can read and reuse the code, as now |
| B. Close the source from now on, obfuscate releases | Slows casual copying of *future* work | Old versions stay MIT and public. Private repository (GitHub Pages from a private repository needs a paid plan). Slower code. Weaker trust claim. Harder debugging |
| C. Move calculations to a server | Real secrecy for whatever moves | The server must see the plan in the clear, which ends end-to-end encryption. Ends the offline file. Adds latency and server cost to every edit |

**Recommendation: A.** If the worry is someone cloning the product, the real protections are the name, the domain, the
pace of updates, and the tax-rule upkeep that a copy would have to repeat every year. If you still want B, treat it as a
business decision (D5) and take advice on the licence change. As sole copyright holder you can relicense future
versions; how copyright applies to AI-written code is unsettled, so do not lean on it alone.

**If you choose B, the build steps** (one small PR after Phase 2):

1. Add `javascript-obfuscator` as a dev dependency, pinned to an exact version (BSD-2-Clause licence).
2. Add `--obfuscate` to `scripts/build.js`: after esbuild, with `--minify`, pass the bundle through the obfuscator
   before `assembleHtml`. Hosted edition only; the offline file stays plain.
3. Start from the low preset. Off: `controlFlowFlattening`, `deadCodeInjection`, `selfDefending`, `debugProtection`
   (the README warns it can freeze the browser), `renameProperties` (the README says it may break code; the tests reach
   the page through `window.__test_*` and `window.fireProjectionRows`). Fix `seed` so builds repeat.
4. Keep the source map out of the published folder. Store it as a private CI artifact, per release.
5. Tests: run `npm test` and `node tests/ui_scripts.js` against the obfuscated output, and compare
   `tests/bench_runs_interleaved.js` before and after. The low preset measured about 54% slower
   untuned. Turn off its string-array options first and measure again, then set a budget and fail the build past it.
6. Check the Content-Security-Policy still passes: some obfuscator features may need `eval`-like calls (**unverified**).

### 2.9 Running it

- **Account deletion.** One button. It deletes the user's rows and then the account (cascade). Deleting the account
  itself needs a small server-side function holding the secret key (**unverified** detail). State how long backups keep
  deleted data.
- **Data export.** The Phase 1 encrypted export, plus the plain JSON export, both without contacting the server.
- **Backups.** Supabase's production checklist says free-plan backups cannot be downloaded. Every device also holds its
  plan, so a lost database is repaired by people's next upload. Still, restore from a backup once before launch.
- **Breach plan.** One page, written before launch: who to call, how to rotate the secret key, how to force sign-outs,
  what to tell users, where the record is kept. A database leak exposes email addresses and ciphertext, not plans.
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
- **Privacy law (not legal advice; see a lawyer before launch).** You will hold email addresses, which are personal
  information. Publish a short privacy policy: what is stored, where (Canada), who the providers are, how to delete.
  - *Canada:* PIPEDA covers commercial activity. A breach with "a real risk of significant harm" must be reported to the
    Privacy Commissioner and to the people affected, and a record of every breach kept for two years. Quebec has its
    own, stricter law (**not researched**).
  - *US:* every state has a breach-notification law; they generally exempt encrypted data, and are triggered by a name
    with items such as an account number, which you would not hold. California's CCPA applies above about $26.6M
    revenue or 100,000 consumers (2026 figures; 2027 adjustments were announced on 2026-12-08 and **not read**).
    Financial-sector rules were **not researched**.
  - *Europe:* **not researched**. Simplest: do not market there until you have advice.

## 3. Phases

Sizes are relative. Each phase bumps the version badges and updates `README.md`, the help (`docs/help/`) and the topic
file `docs/architecture/inputs-and-ui.md` in the same PR, as `CLAUDE.md` requires.

### Phase 0: decisions and account hygiene (small; no code)

- **You:** settle D1-D5. Turn on two-factor sign-in for GitHub and your email. Buy the domain with a registrar that has
  two-factor sign-in and a transfer lock.
- **A session:** turns this roadmap's section 2.4-2.7 into a short threat model: who the attackers are, what each can see.
- **Exit:** decisions recorded in `docs/roadmap.md` under "Open work".

### Phase 1: encrypted export and lasting scenarios (medium; depends on nothing; safe before accounts)

- **Scope.** (a) A DOM-free crypto module, `src/shared/core/crypto/envelope.js` **(proposed)**: derive, wrap, encrypt,
  decrypt, with the version 1 envelope. (b) "Export with a passphrase" beside the existing exports, and import that
  recognises an encrypted file and asks for the passphrase. (c) Named scenarios saved in `localStorage` so they survive
  a reload (they do not today).
- **Files.** `src/shared/ui/plans/scenario-export.js`, `src/shared/ui/plans/scenarios.js` (`importScenarioFile`),
  `src/shared/core/inputs/plan-file.js` (`readPlanFile` learns the envelope), `src/shared/ui/plans/storage.js` (a
  scenarios key), `src/shared/partials/`, both `index.html` shells for the version badge.
- **Watch.** Imported and stored scenarios keep going through `normalizeState(raw, { save: true })`; the call count in
  `tests/normalize_state_sites.js` changes. When `crypto.subtle` is missing, hide the encrypted option and say why.
- **Tests.** Vitest in `tests/unit/shared/` with fixed test vectors (Node 22 has WebCrypto): round trip, wrong
  passphrase, a flipped byte, a changed label, too few iterations, unknown version. A root `test_*.js` for export and
  import, **opened from `file://`**. MDN lists `file` addresses as trustworthy for these features, but I did not confirm
  each browser: check Chrome, Firefox and Safari by hand once.
- **Exit:** an encrypted file made in the US planner opens after a reload, a wrong passphrase changes nothing, and the
  phone-width check passes.

### Phase 2: editions, new host, headers (medium; depends on D1 and D4; safe before accounts)

- **Scope.** The `#edition/*` alias and `--edition hosted` in `scripts/build.js`, with `--minify` for the hosted
  build. A deploy job for the new host in `.github/workflows/test.yml` that publishes the tested artifact, as the Pages
  job does. The headers file with the Content-Security-Policy; the build computes the script hash. The published
  SHA-256 list. The "Move my plan" banner on the old site and the hand-over receiver on the new one.
- **Files.** `scripts/build.js`, `scripts/lib/assemble-html.js`, `src/package.json`, both `main.js` (one wiring call),
  a stub module per edition **(proposed)**, `.github/workflows/test.yml`, `src/shared/ui/plans/saved-plan.js`.
- **You:** create the host account with two-factor sign-in, point the domain at it, add the deploy token as a GitHub
  secret. Do not attach the domain to GitHub Pages.
- **Tests.** A structural guard in `tests/`: the offline entry's import graph contains no account module. A Playwright
  check that the offline page makes zero network requests. A check that the hosted page loads with no CSP violation.
  The full suites against the minified hosted build. A test that the hand-over is refused from any other origin and
  that an accepted plan goes through `normalizeState`.
- **Exit:** both editions live, the old site unchanged for people who do nothing, the header visible in the browser's
  network tools.

### Phase 3: back end and access rules (medium; depends on D2)

- **Scope.** The database as migration files in the repository, `supabase/` **(proposed)**: the two tables, policies,
  the version trigger, the deletion function. No page changes.
- **You:** create the Supabase project (Canada Central) with two-factor sign-in; set up the email sender and DNS
  records; switch the email templates to the six-digit code; set the code's lifetime; store the secret key in a password
  manager only.
- **Tests.** The list in 2.7, run locally by a session and in CI if the tooling allows.
- **Exit:** every test in 2.7 passes on a local database and on the real project with two throwaway accounts.

### Phase 4: accounts and sync in the hosted edition (large; depends on Phases 1-3; three PRs)

1. **Sign-in and key setup** (medium). An account panel, `src/shared/ui/account/` **(proposed)**: sign in by code,
   create a passphrase, show and confirm the recovery key, unlock, change passphrase, sign out and clear. The Supabase
   client is bundled into the hosted file, pinned; its size is **not measured**. Top bar wording changes when signed in.
2. **Sync** (medium). The rules of 2.6, hooked beside `saveInputs` in `src/shared/ui/plans/autosave.js` and loading
   through `replaceState`. A `#saveStatus` line for each state: synced, waiting, offline, conflict, locked.
3. **Deletion, export, recovery, start over** (small).

- **Watch.** All state writes go through `src/shared/core/edits.js` (`tests/state_writes.js`). Sync is off while the
  first-run example is on screen (`hasPersonalizedData`), or it would upload the example household.
- **Tests.** Playwright with the back end mocked by request interception: two "devices" in two browser contexts,
  conflict both ways, rollback refused, offline then online, wrong passphrase, recovery key, a market scenario is not
  uploaded. One test reads what was sent and asserts that no plan value, scenario name or passphrase appears in it.
- **Ship it dark.** Behind a link only you know, until Phase 5 is done.

### Phase 5: launch gate (small to medium; depends on Phase 4)

- **You:** hire the reviewer (D8) with section 2 and the code. Publish the privacy policy and terms. Decide D6 and D7.
  Write the breach page. Do one restore from backup.
- **A session:** fixes what the review finds; adds the uptime check; writes the help pages for accounts.
- **Exit:** review findings closed or accepted in writing; a full sign-up, sync, recovery and deletion run on the real
  site with a fresh email address; then open sign-ups.

### Later, optional

- **Passkey unlock** (medium). A passkey feature called PRF can supply the key that wraps the account key, so no
  passphrase is typed. Browser support was uneven in 2026 by the reports I found (Chrome good; Safari and Firefox
  partial). Add it as a third wrapped copy, never as the only one.
- **Argon2id** as a second KDF, if the reviewer asks.
- **Obfuscation**, only if D5 goes to option B (steps in 2.8).

## 4. Risks

| Risk | What reduces it |
|---|---|
| A wrong access rule exposes every row | Rows are ciphertext anyway; the 2.7 tests; the review |
| Someone takes over your GitHub, host or domain account and serves a bad page | Two-factor sign-in everywhere; CSP; published hashes; few people with access (2.5) |
| A script-injection bug in the page reads the plan or uses the key | CSP by hash; no third-party scripts; names already go through `escapeHtml`; reviewer looks at every `innerHTML` |
| People forget passphrases and blame the product | Recovery key confirmed at setup; "start over" from a device; plain wording |
| A free project pauses and sync stops | Paid plan before launch; sync failure never blocks the planner |
| Sync overwrites a good plan | Versions; conflicts become scenarios; every load is one Undo entry |
| A weak passphrase is guessed after a database leak | Length rule and generator; 600,000 iterations; Argon2id later |
| A claim on the site is stronger than the truth | The wording in 2.5; reviewer reads the marketing text too |
| The offline promise breaks by accident | The import-graph guard and the zero-requests test (Phase 2) |
| You become responsible for personal data without the paperwork | D7 and legal advice before launch (2.9) |
| Sign-in email lands in spam | Own sender with SPF, DKIM, DMARC; code, not link |

## 5. Open questions

1. PBKDF2 at 600,000 or Argon2id from day one? (Reviewer.)
2. One blob per planner, or one per scenario? One is simpler; many would sync large scenario lists faster.
3. Should a person be able to use sync with no "stay unlocked" option at all on shared computers?
4. Should the hosted edition call the Supabase web interface directly with `fetch` instead of bundling the client
   library? Smaller and easier to audit, but token refresh must be written by hand.
5. Does WebCrypto work from `file://` in Firefox and Safari? It does in Chromium. (Phase 1 checks.)
6. Will the old GitHub Pages site stay for good, or close after a notice period?
7. Is a Canadian region enough for your privacy policy, or do US users expect US storage? (Lawyer.)
8. Does the MCP tool (`src/shared/ui/mcp-tools.js`) need a note in the privacy policy, since an assistant in the
   browser can read the projection?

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

**Not verified at all:** ProjectionLab's storage and encryption (taken from the earlier advice, not re-checked); prices of any paid plan;
WebCrypto from `file://` in Firefox and Safari (it works in Chromium: 600,000 PBKDF2 iterations took about 0.1 s
on a cloud machine; expect longer on a phone); Supabase's local test tooling; how an account deletes itself in Supabase; the `github.io` redirect.
