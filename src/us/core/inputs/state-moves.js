// The moves to another state on the page: the state labels, a row's note and the plan's states in one line

import { projectionLastYear } from '../../../shared/core/income/spending-and-loans.js';
import { state } from '../../../shared/core/store.js';
import { activeStateMoves, stateCodeAt } from '../tax/resident-state.js';
import { STATE_RULES } from '../tax/state-rules.js';

  // The state selector's options (src/us/index.html), in its order: a test holds the two equal.
  export const STATE_LABELS = [
    ['al', 'Alabama'],
    ['ak', 'Alaska — no income tax'],
    ['az', 'Arizona'],
    ['ar', 'Arkansas'],
    ['ca', 'California'],
    ['co', 'Colorado'],
    ['ct', 'Connecticut'],
    ['de', 'Delaware'],
    ['fl', 'Florida — no income tax'],
    ['ga', 'Georgia'],
    ['hi', 'Hawaii'],
    ['id', 'Idaho'],
    ['il', 'Illinois'],
    ['in', 'Indiana (with average county tax)'],
    ['ia', 'Iowa'],
    ['ks', 'Kansas'],
    ['ky', 'Kentucky'],
    ['la', 'Louisiana'],
    ['me', 'Maine'],
    ['md', 'Maryland (with average county tax)'],
    ['ma', 'Massachusetts'],
    ['mi', 'Michigan'],
    ['mn', 'Minnesota'],
    ['ms', 'Mississippi'],
    ['mo', 'Missouri'],
    ['mt', 'Montana'],
    ['ne', 'Nebraska'],
    ['nv', 'Nevada — no income tax'],
    ['nh', 'New Hampshire — no income tax'],
    ['nj', 'New Jersey'],
    ['nm', 'New Mexico'],
    ['ny', 'New York (state only)'],
    ['nc', 'North Carolina'],
    ['nd', 'North Dakota'],
    ['oh', 'Ohio (state only)'],
    ['ok', 'Oklahoma'],
    ['or', 'Oregon (state only)'],
    ['pa', 'Pennsylvania'],
    ['ri', 'Rhode Island'],
    ['sc', 'South Carolina'],
    ['sd', 'South Dakota — no income tax'],
    ['tn', 'Tennessee — no income tax'],
    ['tx', 'Texas — no income tax'],
    ['ut', 'Utah'],
    ['vt', 'Vermont'],
    ['va', 'Virginia'],
    ['wa', 'Washington — capital gains only'],
    ['wv', 'West Virginia'],
    ['wi', 'Wisconsin'],
    ['wy', 'Wyoming — no income tax'],
    ['dc', 'Washington, DC'],
  ];
  export const stateLabelOf = (code) => STATE_LABELS.find(([c]) => c === code)?.[1] ?? code;
  const nameOf = (code) => STATE_RULES[code]?.name ?? code;
  const endAge = (s) => s.ageA + projectionLastYear(s);
  // The states lived in, in order: today's, then each move that changes the state before the plan ends, with its age.
  export function statesLivedIn(s) {
    const out = [{ code: stateCodeAt(s, 0), age: null }];
    for (const m of activeStateMoves(s)) if (m.age > s.ageA && m.age <= endAge(s) && m.state !== out.at(-1).code) out.push({ code: m.state, age: m.age });
    return out;
  }
  // "Massachusetts, then Florida at 62"; '' for a plan no move changes.
  export function stateMovesText(s) {
    const lived = statesLivedIn(s);
    if (lived.length === 1 && lived[0].code === s.stateTax) return '';
    return lived.map((x) => (x.age === null ? nameOf(x.code) : `then ${nameOf(x.code)} at ${x.age}`)).join(', ');
  }
  // A row's own line: what it does, or why it does nothing.
  export function stateMoveNote(it) {
    const warn = (text) => ({ text, warn: true }),
      rows = state.stateMoves,
      i = rows.indexOf(it);
    if (it.state === '') return warn("Choose a state: until then this move isn't in the plan.");
    if (rows.some((x, j) => j > i && x.state !== '' && x.age === it.age)) return warn('A later row has the same age, so this one does nothing.');
    if (it.age <= state.ageA && rows.some((x) => x.state !== '' && x.age > it.age && x.age <= state.ageA)) return warn('A later move is already reached too, so this one does nothing.');
    if (it.age <= state.ageA) return warn('This age is already reached: if you live there now, choose it as your resident state above and remove this row.');
    if (it.age > endAge(state)) return warn('This is after the end of the plan, so it does nothing.');
    return { text: `Taxed as a resident of ${nameOf(it.state)} for the whole year ${state.singlePerson ? 'you turn' : 'Partner A turns'} ${it.age}, and after.`, warn: false };
  }
