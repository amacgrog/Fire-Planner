// The state a plan's household lives in, year by year: the resident state, then each move

import { projectionLastYear } from '../../../shared/core/income/spending-and-loans.js';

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
  const endAge = (s) => s.ageA + projectionLastYear(s);
  // The states lived in, in order: today's, then each move that changes the state before the plan ends, with its age.
  export function statesLivedIn(s) {
    const out = [{ code: stateCodeAt(s, 0), age: null }];
    for (const m of activeStateMoves(s)) if (m.age > s.ageA && m.age <= endAge(s) && m.state !== out.at(-1).code) out.push({ code: m.state, age: m.age });
    return out;
  }
  // Whether any move changes the plan: a state after today's, or a move already reached.
  export function movesChangePlan(s) {
    const lived = statesLivedIn(s);
    return lived.length > 1 || lived[0].code !== s.stateTax;
  }
