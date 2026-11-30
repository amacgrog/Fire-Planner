// Income changes (US): the change active for a partner at an age, and the base pay in force

  // The income change of partner `p` ('A' | 'B') active at the partner's own age `age`: the one that started latest among those
  // active (start age through end age, inclusive; the spending tiers' rule); on a tie of start ages, the first row. null when none
  // is active or the list is missing (a hand-built test profile).
  export function activeIncomeChange(inputs, p, age) {
    const rows = inputs.incomeChanges;
    let best = null;
    const single = inputs.singlePerson;
    if (rows !== undefined)
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if ((single ? 'A' : r.owner) === p && age >= r.startAge && age <= r.endAge && (best === null || r.startAge > best.startAge)) best = r;
      }
    return best;
  }
  // The yearly base pay of partner `p` at age `age`, in today's dollars before income growth: 0 when the active change is
  // "Unemployed", its amount otherwise, else incomeA / incomeB.
  export function basePayAt(inputs, p, age) {
    const r = activeIncomeChange(inputs, p, age);
    return r === null ? (p === 'A' ? inputs.incomeA : inputs.incomeB) : r.unemployed ? 0 : r.amount;
  }
  // Partner `p`'s unemployment benefit at age `age`, in today's dollars: weekly × weeks in the start-age year of the active change
  // when it is "Unemployed", else 0. The caller multiplies by the year's price level and pays it only while the partner is under
  // the (death-clamped) retirement age.
  export function unemploymentBenefitAt(inputs, p, age) {
    const r = activeIncomeChange(inputs, p, age);
    return r !== null && r.unemployed && age === r.startAge ? r.benefitWeekly * Math.min(52, r.weeks) : 0;
  }
