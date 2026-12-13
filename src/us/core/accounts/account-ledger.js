// US per-account share ledger: contributions, conversions, draws and opening balances

import { pct } from '../../../shared/core/format/numbers.js';
import { rule55Applies, penaltyStatus } from './penalty-status.js';

  // Each account's early-withdrawal status this year, one per ACCOUNT_SLOTS slot (IRA A, 401(k) A,
  // IRA B, 401(k) B). The traditional and Roth accounts in a slot share a status: the same owner,
  // the same age rule, and Rule of 55 on the 401(k) only. The deceased partner's accounts (survivor
  // period) are inherited by the spouse as beneficiary: penalty-free and, with the 5-year clock
  // assumed met, tax-free. Everyone else is judged by their own age.
  const SLOT_KINDS = ['ira', 'k401', 'ira', 'k401'];
  export function accountStatuses(inputs, { age, ageB, isSurvivorPeriod, deceasedIsA, workingA, workingB, retireAgeA, retireAgeB }) {
    const dead = isSurvivorPeriod ? (deceasedIsA ? 0 : 1) : -1;
    return SLOT_KINDS.map((kind, i) => {
      const partner = i < 2 ? 0 : 1;
      if (partner === dead) return { free: true, qualified: true };
      const own = partner === 0 ? [age, workingA, retireAgeA] : [ageB, workingB, retireAgeB];
      return penaltyStatus(kind, own[0], { rule55: rule55Applies(inputs, own[1], own[2], partner) });
    });
  }
  // load-time: maps [0, 1, 2, 3] to literal objects; reads nothing
  export const ALL_FREE = [0, 1, 2, 3].map(() => ({ free: true, qualified: true }));
  // Account ledger. The engine's balances stay pooled (bal.traditional +
  // bal.bondTraditional, bal.roth + bal.bondRoth: tax, RMDs, ACA/IRMAA, the bond
  // ladder and every table read the pools). Underneath, each pool is split among
  // four accounts, in ACCOUNT_SLOTS order: [IRA A, 401(k) A, IRA B, 401(k) B]
  // (for the Roth pool: Roth IRA A, Roth 401(k) A, Roth IRA B, Roth 401(k) B).
  // The ledger stores each account's SHARE of its pool: growth, ladder/refill
  // moves and draws hit every account in proportion (same-allocation assumption),
  // so shares only change when money enters or leaves one account on its own: a
  // contribution (the owner's account) or a Roth conversion (IRAs first, to keep
  // 401(k) access longest; the money lands in the same partner's Roth IRA). An
  // account's dollars are its share times the pool at that moment. The engine reads
  // each partner's current share (accountsOwnerShareA) for RMD and 72(t) sizing, and a
  // partner's RMD/72(t) distribution comes out of that partner's own accounts
  // (accountsDraw). The early-withdrawal penalty is per account (penalty-status.js).
  const ACCOUNT_SLOTS = ['iraA', 'k401A', 'iraB', 'k401B'];
  // Share of a Roth IRA balance assumed to be contributions when no basis is entered.
  const ROTH_BASIS_ASSUMED_PCT = 50;
  // The four retirement accounts' opening balances from the inputs, in ACCOUNT_SLOTS
  // order (from the plan inputs `inputs`). Partner B's accounts are ignored in single-person mode.
  export function openingAccounts(inputs) {
    const single = !!inputs.singlePerson,
      b = (v) => (single ? 0 : v);
    return {
      trad: [inputs.tradIraA, inputs.trad401kA, b(inputs.tradIraB), b(inputs.trad401kB)],
      roth: [inputs.rothIraA, inputs.roth401kA, b(inputs.rothIraB), b(inputs.roth401kB)],
    };
  }
  // Bond reserve Step 4: the bonds the user owns now, in dollars ({ trad, roth, taxable }): the opened balances (`bal` right after
  // openingAccounts, so a single person's B slots are already 0) times the bondNow sliders (whole percent). null when every slider
  // is 0 (or absent), so a plan without owned bonds takes no new branch.
  export function ownedBonds(inputs, bal) {
    const pt = inputs.bondNowTradPct > 0 ? inputs.bondNowTradPct : 0,
      pr = inputs.bondNowRothPct > 0 ? inputs.bondNowRothPct : 0,
      pb = inputs.bondNowTaxablePct > 0 ? inputs.bondNowTaxablePct : 0;
    if (pt === 0 && pr === 0 && pb === 0) return null;
    return { trad: bal.traditional * (pt / 100), roth: bal.roth * (pr / 100), taxable: bal.taxable * (pb / 100) };
  }
  export const sumSlots = (a) => a[0] + a[1] + a[2] + a[3];
  // All retirement-account money (traditional + Roth, both partners unless single-person).
  export function retirementTotal(inputs) {
    const o = openingAccounts(inputs);
    return sumSlots(o.trad) + sumSlots(o.roth);
  }
  // Each account's opening share of its pool (equal split of an empty pool: nothing to divide).
  export function accountsNew(inputs) {
    const o = openingAccounts(inputs),
      shares = (a) => {
        const total = sumSlots(a);
        return total > 0 ? a.map((x) => x / total) : [0.25, 0.25, 0.25, 0.25];
      };
    return { trad: shares(o.trad), roth: shares(o.roth) };
  }
  // Opening Roth basis (contributions) per Roth account, in ACCOUNT_SLOTS order: the entered Roth
  // IRA basis (or the assumed share of the balance when none is entered, never more than the
  // balance) and the Roth 401(k) balance times its basis slider, for each partner.
  export function openingRothBasisSlots(inputs) {
    const o = openingAccounts(inputs).roth,
      partner = (p, i) => {
        const entered = inputs['rothIraBasis' + p];
        return [
          entered > 0 ? Math.min(o[i], entered) : o[i] * pct(ROTH_BASIS_ASSUMED_PCT),
          o[i + 1] * pct(inputs['roth401kBasisPct' + p]),
        ];
      };
    return [...partner('A', 0), ...partner('B', 2)];
  }
  export function accountsClone(a) {
    return { trad: a.trad.slice(), roth: a.roth.slice() };
  }
  export function accountsRestore(a, snap) {
    for (let i = 0; i < 4; i++) {
      a.trad[i] = snap.trad[i];
      a.roth[i] = snap.roth[i];
    }
  }
  // Dollars per account for a pool worth `pool`.
  export function accountBalances(shares, pool) {
    return shares.map((sh) => sh * pool);
  }
  // `shares` are updated in place to the new dollar mix; they keep their old
  // values when the pool is empty (nothing to divide).
  export function accountsSetFromDollars(shares, dollars) {
    const total = dollars[0] + dollars[1] + dollars[2] + dollars[3];
    if (total > 1e-9) for (let i = 0; i < 4; i++) shares[i] = dollars[i] / total;
  }
  // `amounts` (one per slot) is added to the pool `pool` as it stands before the add.
  export function accountsContribute(shares, pool, amounts) {
    const d = accountBalances(shares, pool);
    for (let i = 0; i < 4; i++) d[i] += amounts[i];
    accountsSetFromDollars(shares, d);
  }
  // Partner A's current share of a pool (their IRA plus their 401(k)).
  export function accountsOwnerShareA(shares) {
    return shares[0] + shares[1];
  }
  // Takes `amounts` ([from A's accounts, from B's accounts]) out of the pool `pool` as it stands
  // before the draw, each pro rata among that partner's own accounts. A partner whose accounts
  // cannot cover their amount (a market drop since the balance the RMD was sized on) is emptied;
  // the pool itself was reduced by the full amount, and the shares are recomputed from the
  // remaining dollars, so the ledger still sums to the pool whatever the shortfall was.
  export function accountsDraw(shares, pool, amounts) {
    const d = accountBalances(shares, pool);
    for (const p of [0, 1]) {
      const own = d[2 * p] + d[2 * p + 1];
      if (own <= 0) continue;
      const f = 1 - Math.min(amounts[p], own) / own;
      d[2 * p] *= f;
      d[2 * p + 1] *= f;
    }
    accountsSetFromDollars(shares, d);
  }
  // A draw of `amounts` (one per slot) out of the specific accounts, from the pool `pool` as it stands
  // before the draw (a 72(t) payment comes out of its own account). An account cannot give more than it
  // holds.
  export function accountsDrawSlots(shares, pool, amounts) {
    const d = accountBalances(shares, pool);
    for (let i = 0; i < 4; i++) d[i] -= Math.min(amounts[i], d[i]);
    accountsSetFromDollars(shares, d);
  }
  // A discretionary draw of `amount` out of the accounts in `group` (slot indices), pro rata among
  // them, from the pool `pool` as it stands before the draw. The other accounts keep their dollars,
  // so shares move toward them. An empty group draws nothing.
  export function accountsDrawGroup(shares, pool, group, amount) {
    const d = accountBalances(shares, pool),
      total = group.reduce((sum, i) => sum + d[i], 0);
    if (!(total > 0) || !(amount > 0)) return;
    const f = 1 - Math.min(amount, total) / total;
    for (const i of group) d[i] *= f;
    accountsSetFromDollars(shares, d);
  }
  // A Roth conversion of `amount` out of the traditional pool `tradPool` into the
  // Roth pool `rothPool`: IRAs first (pro rata between the two IRAs), then 401(k)s
  // (pro rata), never from an account under a running 72(t) plan (`excluded`). Each partner's converted
  // money goes to that partner's Roth IRA. Returns the
  // amount that landed in each partner's Roth IRA, [A, B]. The dollars taken from each account (ACCOUNT_SLOTS order) are left
  // in CONV_TAKEN, a scratch overwritten by the next conversion (PR 2: the IRA basis prices the IRA slots' part): read it right
  // after the call. A call that converts nothing leaves it as it was.
  // load-time: a literal array (the conversion's scratch); reads nothing
  export const CONV_TAKEN = [0, 0, 0, 0];
  export function accountsConvert(a, tradPool, rothPool, amount, excluded = null) {
    if (!(amount > 0)) return [0, 0];
    const taken = CONV_TAKEN;
    accountsConvertTrad(a.trad, tradPool, amount, excluded, taken);
    const r = accountBalances(a.roth, rothPool);
    r[0] += taken[0] + taken[1];
    r[2] += taken[2] + taken[3];
    accountsSetFromDollars(a.roth, r);
    return [taken[0] + taken[1], taken[2] + taken[3]];
  }
  // The traditional side of accountsConvert: writes the dollars taken from each account into `taken` (ACCOUNT_SLOTS order)
  // and moves `shares` to what is left.
  function accountsConvertTrad(shares, tradPool, amount, excluded, taken) {
    const d = accountBalances(shares, tradPool),
      avail = d.map((x, i) => (excluded && excluded[i] ? 0 : x));
    for (let i = 0; i < 4; i++) taken[i] = 0;
    let rem = Math.min(amount, avail[0] + avail[1] + avail[2] + avail[3]);
    for (const group of [[0, 2], [1, 3]]) {
      const have = avail[group[0]] + avail[group[1]],
        take = Math.min(rem, have);
      if (take > 0) for (const i of group) taken[i] = take * (avail[i] / have);
      rem -= take;
    }
    for (let i = 0; i < 4; i++) d[i] -= taken[i];
    accountsSetFromDollars(shares, d);
  }
  // The year's conversion before it happens, for the state taxes (RI and PA read its 401(k) part and the 401(k) share of
  // the draws after it): the year loop's own ledger steps replayed on a copy of the traditional shares, in its order: the
  // 72(t) payments out of the grown pool `grownPool`, each partner's RMD (`rmdA` / `rmdB` when `rmdSplit`: a couple whose RMD
  // is more than the 72(t) payments), then the conversion out of `convPool` (the pool after the required distributions). The
  // result is CONV_PREVIEW, overwritten by the next call: `taken` per account, `shares` after the conversion, and two pairs
  // the caller may use as scratch (`rmd`, `drawFrac`).
  // load-time: an object literal of literal arrays (the preview scratch); reads nothing
  export const CONV_PREVIEW = { shares: [0, 0, 0, 0], taken: [0, 0, 0, 0], rmd: [0, 0], drawFrac: [0, 0] };
  export function accountsConvertPreview(shares, grownPool, seppSlots, rmdSplit, rmdA, rmdB, convPool, amount, excluded) {
    const s = CONV_PREVIEW.shares;
    for (let i = 0; i < 4; i++) s[i] = shares[i];
    const seppPaid = seppSlots[0] + seppSlots[1] + seppSlots[2] + seppSlots[3];
    if (seppPaid > 0) accountsDrawSlots(s, grownPool, seppSlots);
    if (rmdSplit) {
      CONV_PREVIEW.rmd[0] = rmdA;
      CONV_PREVIEW.rmd[1] = rmdB;
      accountsDraw(s, grownPool - seppPaid, CONV_PREVIEW.rmd);
    }
    accountsConvertTrad(s, convPool, amount, excluded, CONV_PREVIEW.taken);
    return CONV_PREVIEW;
  }
