// The state a plan's household lives in, year by year: the resident state, then each move

  // The state in force in projection year `yearIndex`: the move with the highest age at or under Partner A's age then (of two at one
  // age, the later row), else the resident state. A row without a state is not a move yet. Hot path (taxFor calls it): nothing is
  // allocated, and a plan without moves pays one read and one test.
  export function stateCodeAt(inputs, yearIndex) {
    const moves = inputs.stateMoves;
    if (moves === undefined || moves.length === 0) return inputs.stateTax;
    const age = inputs.ageA + yearIndex;
    let code = inputs.stateTax,
      from = -Infinity;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      if (m.state !== '' && m.age <= age && m.age >= from) {
        code = m.state;
        from = m.age;
      }
    }
    return code;
  }
  // The moves that count, by age; of two at one age only the later row.
  export function activeStateMoves(inputs) {
    const byAge = new Map();
    for (const m of inputs.stateMoves ?? []) if (m.state !== '') byAge.set(m.age, m);
    return [...byAge.values()].sort((a, b) => a.age - b.age);
  }
