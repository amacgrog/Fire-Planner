// Canada accounts per partner: opening balances, each partner's share of the RRSP and TFSA pools, and the contribution room

  // The engine keeps one RRSP / RRIF pool and one TFSA pool (each with its bonds), as the US engine does, and beside them Partner A's
  // share of each. Growth, reserve moves and a year's discretionary draws hit both partners in proportion, so a share only moves when
  // money enters or leaves one partner's account: a contribution, a RRIF minimum, a meltdown. Partner B holds the rest.
  export function openingRegistered(inputs) {
    const b = !inputs.singlePerson;
    return { rrspA: inputs.rrspA, rrspB: b ? inputs.rrspB : 0, tfsaA: inputs.tfsaA, tfsaB: b ? inputs.tfsaB : 0 };
  }
  export const rrspTotal = (inputs) => inputs.rrspA + (inputs.singlePerson ? 0 : inputs.rrspB);
  export const tfsaTotal = (inputs) => inputs.tfsaA + (inputs.singlePerson ? 0 : inputs.tfsaB);
  // Partner A's opening share of a pool (an empty couple's pool: half, nothing to divide; a single person's: all of it).
  export function openingShareA(a, b, single) {
    return single ? 1 : a + b > 0 ? a / (a + b) : 0.5;
  }
  // Partner A's share of a pool worth `pool` once `a` and `b` (negative: money out) have moved each partner's own part. A partner
  // cannot go below nothing; an emptied pool keeps the share.
  export function shareAfter(share, pool, a, b) {
    const ownA = Math.max(0, share * pool + a),
      ownB = Math.max(0, (1 - share) * pool + b),
      total = ownA + ownB;
    return total > 1e-9 ? ownA / total : share;
  }

  // Contribution room. RRSP: 18% of the year's earned income up to the dollar limit, less what the employer puts in (a match, a group
  // plan or a pension adjustment uses the same room), plus what earlier years left unused. The law counts last year's income; the
  // planner counts this year's. TFSA: the yearly limit, worked or not, plus what is unused, plus last year's withdrawals. (canada.ca,
  // "How contributions affect your RRSP deduction limit" and "Calculate your TFSA contribution room", read 2026-12-26.)
  // `enteredX` (year 0 only) is the room the person entered: the whole of it, this year's included; 0 is "not entered".
  export const RRSP_LAST_AGE = 71; // an RRSP takes contributions until December 31 of this year
  // ROOM_OUT: the contribution and the room left after it. A scratch object: read it right after the call.
  export const ROOM_OUT = { contrib: 0, left: 0 };
  // `rate` is the slider's share of the room this year's own pay opens; `catchUp` is the extra dollars taken from unused room; `share` is
  // the part of the year a stub year 0 covers (the contribution is returned for the whole year, the room is used at its share).
  // `payRate` (an RRSP set as a percent of pay, else -1) replaces `rate`: that part of the pay, up to the room it opens.
  export function rrspForPartner({ wage, match, moreEarned, rate, payRate = -1, catchUp, carried, entered, limit, age, share }) {
    const ownRoom = Math.max(0, Math.min(wage * 0.18, limit) - match),
      newRoom = moreEarned > 0 ? Math.max(0, Math.min((wage + moreEarned) * 0.18, limit) - match) : ownRoom,
      room = entered > 0 ? Math.max(0, entered - match) : carried + newRoom;
    ROOM_OUT.contrib = age > RRSP_LAST_AGE || !(wage > 0) ? 0 : Math.min(wage, room, (payRate >= 0 ? Math.min(wage * payRate, ownRoom) : ownRoom * rate) + catchUp);
    ROOM_OUT.left = room - ROOM_OUT.contrib * share;
    return ROOM_OUT;
  }
  export function tfsaForPartner({ wage, rate, catchUp, carried, entered, limit, share }) {
    const room = entered > 0 ? entered : carried + limit;
    ROOM_OUT.contrib = wage > 0 ? Math.min(wage, room, Math.min(wage * rate, limit) + catchUp) : 0;
    ROOM_OUT.left = room - ROOM_OUT.contrib * share;
    return ROOM_OUT;
  }
  // Partner A's own part of a couple's RRSP / RRIF draws beyond the profile's: their own meltdown, what is fixed of the draws already made
  // (drawnA of drawnAll; only with a LIF, whose limits give each draw its own split), then their share of the rest.
  const ownDrawA = (profile, traditionalExtra) => profile.meltA + (profile.drawnA + (traditionalExtra - profile.meltA - profile.meltB - profile.drawnAll) * profile.tradShareA);
  // A spousal RRSP's recent contributions: the other partner's draws up to them are the contributor's income (spousal.js).
  // A LIF is never a spousal plan, so its part of each draw stays out: what it paid already, and its room's share of the draw being sized.
  function attributedToA(profile, traditionalExtra, a) {
    const rest = traditionalExtra - profile.meltA - profile.meltB - profile.drawnAll,
      lifB = profile.lifDrawnB + Math.min(profile.lifRoomB, rest * (1 - profile.tradShareA));
    return Math.min(profile.attrToA, Math.max(0, traditionalExtra - a - lifB));
  }
  function attributedToB(profile, traditionalExtra, a) {
    const rest = traditionalExtra - profile.meltA - profile.meltB - profile.drawnAll,
      lifA = profile.lifDrawnA + Math.min(profile.lifRoomA, rest * profile.tradShareA);
    return Math.min(profile.attrToB, Math.max(0, a - lifA));
  }
  // What Partner A is taxed on of those draws (one half for a profile built without the share).
  export function extraDrawA(profile, traditionalExtra) {
    if (profile.tradShareA === undefined) return traditionalExtra / 2;
    const a = ownDrawA(profile, traditionalExtra);
    if (!(profile.attrToA > 0 || profile.attrToB > 0)) return a;
    return a + attributedToA(profile, traditionalExtra, a) - attributedToB(profile, traditionalExtra, a);
  }
  // What each partner is taxed on that the other drew: an RRSP's money, so never pension income, whatever the age of the one taxed.
  export const taxedForB = (profile, traditionalExtra) => (profile.attrToA > 0 ? attributedToA(profile, traditionalExtra, ownDrawA(profile, traditionalExtra)) : 0);
  export const taxedForA = (profile, traditionalExtra) => (profile.attrToB > 0 ? attributedToB(profile, traditionalExtra, ownDrawA(profile, traditionalExtra)) : 0);
