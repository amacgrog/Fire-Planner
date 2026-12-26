// Canada RESP: each child's education savings balance, the federal grant on the yearly contributions, and the payments during the studies

  // load-time: freezes a literal; reads nothing
  // The rules (canada.ca, "Canada Education Savings Grant" and "RESP contributions", read 2026-12-26). The amounts are not indexed.
  // Not modeled: the additional grant for lower incomes, the Canada Learning Bond, Quebec's and British Columbia's own grants, and a
  // child who does not study (the grant goes back and the growth is taxed with an extra 20%).
  export const RESP = Object.freeze({ grantRate: 0.2, yearRoom: 500, yearGrantMax: 1000, lifeGrantMax: 7200, lifeContribMax: 50000, lastGrantAge: 17, earlyAge: 15, earlyTotal: 2000, earlyYear: 100, studyYears: 4 });
  const usable = (c) => c.respBalance > 0 || c.respYearly > 0;

  // The run's accounts, or null when no child has one (the year loop then runs the arithmetic it ran before).
  export function newRespRun(inputs) {
    if (!inputs.children || !inputs.children.some(usable)) return null;
    return {
      kids: inputs.children.filter(usable).map((c) => ({
        birthYear: c.birthYear,
        yearly: c.respYearly || 0,
        studyAge: Math.min(30, Math.max(16, c.respStudyAge || 18)),
        from: c.joinYear || 0, // a child who joins later: nothing paid in or out before
        balance: c.respBalance || 0,
        grants: Math.min(RESP.lifeGrantMax, c.respGrants || 0),
        // What was paid in before the plan is not asked: the contributions that earned the grants stand for it.
        paidIn: Math.min(RESP.lifeContribMax, (c.respGrants || 0) / RESP.grantRate),
        // The grant at 16 and 17 asks for $2,000 paid in, or $100 in each of four years, before the year of 16. A balance entered counts
        // without its grants (its growth included: what was paid in is not asked).
        early: Math.max((c.respGrants || 0) / RESP.grantRate, (c.respBalance || 0) - (c.respGrants || 0)),
        earlyYears: 0,
      })),
      contrib: 0,
      grant: 0,
      paid: 0,
      held: 0,
    };
  }
  // One year: growth on the opening balance, then the contribution and its grant, then, in the four study years, an even share of
  // what is there (all of it in the last). `share` is the part of the year a stub year 0 covers.
  export function respYear(run, calendarYear, stockReturn, share) {
    run.contrib = run.grant = run.paid = run.held = 0;
    for (const k of run.kids) {
      const age = calendarYear - k.birthYear;
      if (age < 0) continue;
      k.balance *= 1 + stockReturn;
      if (calendarYear < k.from) {
        run.held += k.balance;
        continue;
      }
      if (age <= RESP.lastGrantAge && age < k.studyAge) {
        const contrib = Math.max(0, Math.min(k.yearly * share, RESP.lifeContribMax - k.paidIn)),
          // Room opens every year from birth; a year can catch up one earlier year.
          room = Math.min(RESP.yearRoom * (age + 1), RESP.lifeGrantMax) - k.grants,
          grant = age > RESP.earlyAge && !(k.early >= RESP.earlyTotal || k.earlyYears >= 4) ? 0 : Math.max(0, Math.min(contrib * RESP.grantRate, room, RESP.yearGrantMax));
        if (age <= RESP.earlyAge) {
          k.early += contrib;
          if (contrib >= RESP.earlyYear) k.earlyYears++;
        }
        k.paidIn += contrib;
        k.grants += grant;
        k.balance += contrib + grant;
        run.contrib += contrib;
        run.grant += grant;
      }
      const left = k.studyAge + RESP.studyYears - age;
      if (age >= k.studyAge) {
        const paid = left > 1 ? (k.balance / left) * share : k.balance;
        k.balance -= paid;
        run.paid += paid;
      }
      run.held += k.balance;
    }
    return run;
  }
