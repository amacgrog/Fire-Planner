// The home move list's spec and its notes: what a row still needs, why it does nothing, and what the sale leaves in the plan on the page

import { displayValue } from '../format/charts.js';
import { money } from '../format/numbers.js';
import { activeHomeMoves } from '../income/home-moves.js';
import { projectionLastYear } from '../income/spending-and-loans.js';
import { planStartMonthOf } from '../income/year-share.js';
import { state } from '../store.js';
import { LIST_ROW_TITLES } from './list-titles.js';

  // The projection's rows on the page, which the result notes read; null while there is none.
  let shownRows = null;
  export function assignHomeMoveRows(rows) {
    shownRows = rows;
  }
  // Whether the plan has moves that end in renting, so that rent grows, and whether one sells the home owned today.
  export const movesToRent = (s) => activeHomeMoves(s).some((m) => m.row.then === 'rent');
  export const sellsTodaysHome = (s) => s.tenure === 'own' && activeHomeMoves(s).length > 0;
  // "Sell at 65: buy" for the summary and the report; '' without a move.
  export function homeMovesText(s) {
    let owned = true;
    return activeHomeMoves(s).map(({ row }) => {
      const did = `${owned ? 'sell and ' : ''}${row.then === 'rent' ? 'rent' : 'buy'} at ${row.age}`;
      owned = row.then !== 'rent';
      return did;
    }).join(', then ');
  }
  // The age of the move that ends the mortgage of the home owned or bought first, or null when that loan ends by itself or there is none.
  export function mortgageEndsAtSale(s, { payoffAge, payoffYearIdx, buyYearIdx }) {
    const first = activeHomeMoves(s)[0];
    return first !== undefined && (payoffYearIdx === null || payoffYearIdx >= first.year) && payoffAge !== s.ageA + (buyYearIdx ?? 0) ? first.row.age : null;
  }
  // A row sells the home lived in before it, unless that one is rented.
  function sells(it) {
    const before = activeHomeMoves(state).filter((m) => m.row !== it && m.row.age < it.age);
    return before.length === 0 || before.at(-1).row.then !== 'rent';
  }
  const warn = (text) => ({ text, warn: true }),
    listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  // Why a row changes nothing, or no text when it is in the plan.
  export function homeMoveProblem(it) {
    const s = state,
      missing = it.then === 'rent'
        ? it.rent === null ? ['monthly rent'] : []
        : [[!(it.price > 0), 'price'], [it.propertyTax === null, 'property tax'], [it.insurance === null, 'insurance'], [it.maintenance === null, 'upkeep']].filter(([open]) => open).map(([, name]) => name);
    if (missing.length > 0) return warn(`Enter the new home's ${listed(missing)}: until then this move isn't in the plan.`);
    if (it.age < s.ageA) return warn('This age has passed. Already moved? Enter your home as it is now above, and remove this.');
    if (it.age > s.ageA + projectionLastYear(s)) return warn('This is after the end of the plan, so it does nothing.');
    if (s.tenure === 'rentThenBuy' && it.age <= Math.max(s.ageA, Math.round(s.buyAge))) return warn(`You buy your first home at ${Math.max(s.ageA, Math.round(s.buyAge))}, so this move has to come later. Until then it does nothing.`);
    if (!activeHomeMoves(s).some((m) => m.row === it)) return warn('Another move above has the same age, so this one does nothing.');
    return { text: '', warn: false };
  }
  const resultRow = (it) => (homeMoveProblem(it).text !== '' || shownRows === null ? undefined : shownRows.find((r) => r.year === it.age - state.ageA && r.homeMove !== undefined));
  // What the move does with the money, from the run's own figures for the year, in the page's chosen dollars.
  export function homeMoveResult(it) {
    const r = resultRow(it);
    if (r === undefined) return { text: '', warn: false };
    const m = r.homeMove,
      $ = (n) => money(displayValue(n, r.year, r.cumFactor)),
      out = [];
    if (m.owned) {
      const less = [`${$(m.costs)} selling costs`];
      if (m.owed >= 1) less.push(`${$(m.owed)} still owed`);
      if (m.drawn >= 1) less.push(`${$(m.drawn)} of its value already spent`);
      out.push(`Sells for about ${$(m.sold)}. After ${listed(less)}, ${m.left >= 0 ? `${$(m.left)} is left` : `you are ${$(-m.left)} short`}.`);
      if (m.taxable >= 1) out.push(`${$(m.taxable)} of the gain is taxed that year.`);
    }
    if (m.buys) out.push(`The new home takes ${$(m.down + m.closing)} (${it.cash ? 'its price' : `${it.downPct}% down`} and closing costs).`);
    if (Math.abs(m.net) >= 1) out.push(m.net > 0 ? `${$(m.net)} goes into savings.` : `${$(-m.net)} comes out of savings.`);
    if (m.loan >= 1) {
      const last = it.age + it.term - 1 + (it.age === state.ageA && planStartMonthOf(state) > 1 ? 1 : 0), // a part first year pushes the last payments into one more
        next = activeHomeMoves(state).find((x) => x.row.age > it.age);
      if (next !== undefined && next.row.age <= last) out.push(`Its mortgage is paid off when you sell at ${next.row.age}.`);
      else out.push(last > state.ageA + projectionLastYear(state) ? 'Its mortgage is not paid off by the end of the plan.' : `Its mortgage is paid off at ${last}.`);
    }
    return { text: out.join(' '), warn: false };
  }
  // The savings that don't cover the new home, or the gain nobody can count yet.
  export function homeMoveWarning(it) {
    const r = resultRow(it);
    if (r === undefined) return { text: '', warn: false };
    const m = r.homeMove,
      short = Math.min(r.shortfall, Math.max(0, -m.net));
    if (short >= 1) return warn(`Your savings fall ${money(displayValue(short, r.year, r.cumFactor))} short of this ${m.buys ? 'home' : 'move'}.`);
    // Canada: a gain on a home held under 365 days is business income (the flipping rule). A move is at the start of its year, so only a
    // purchase after January (Rent -> Buy, or a part first year) can be that close.
    if (!('homePaid' in state)) return m.owned && m.bought >= 0 && r.year - m.bought < 1 ? warn('You sell this home less than a year after buying it. A gain would be taxed as income, and that tax is not counted.') : { text: '', warn: false };
    if (state.homePaid === null && sellsTodaysHome(state) && activeHomeMoves(state)[0].row === it) return warn('No tax on a gain is counted: enter what you paid for your home above.');
    return { text: '', warn: false };
  }

  // `tip`, the two cost hints and `term` (a mortgage's usual length) are the country's.
  export function homeMovesSpec({ tip, sellHint, closingHint, term }) {
    const buys = (it) => it.then !== 'rent',
      borrows = (it) => buys(it) && !it.cash,
      yearly = "A year, in today's dollars";
    return {
      key: 'homeMoves',
      container: 'homeMoveFields',
      prefix: 'homeMove',
      noun: 'home move',
      rowTitle: LIST_ROW_TITLES.homeMoves,
      addLabel: '+ Add a home move',
      note: 'Sell your home later, then buy another or rent. Keeping it and buying a second one? Add that under Assets, Other assets.',
      tip,
      fresh: () => ({
        age: Math.max(65, state.ageA + 1), sellPrice: null, sellCostPct: 7, then: 'buy', price: null, priceBasis: 'market', cash: false, downPct: 20,
        rate: state.mortgageRate, term, closingPct: 3, propertyTax: null, insurance: null, maintenance: null, rent: null,
      }),
      fields: [
        { key: 'age', kind: 'num', int: true, clamp: true, label: () => (state.singlePerson ? 'Moves at age' : 'Moves at Partner A age'), short: 'At the start of that year', min: 18, max: 120, step: 1, blankTo: () => state.ageA + 1 },
        { key: 'sellPrice', kind: 'money', label: 'Old home sells for', short: "Today's dollars; blank: its value in the plan then", step: 1000, blankTo: null, placeholder: 'Its value then', showIf: sells },
        { key: 'sellCostPct', kind: 'num', clamp: true, label: 'Selling costs (%)', short: sellHint, min: 0, max: 100, step: 0.5, showIf: sells },
        { key: 'then', kind: 'select', label: 'Then', options: [['buy', 'Buy another home'], ['rent', 'Rent']] },
        { key: 'price', kind: 'money', label: 'New home price', short: "In today's dollars", step: 1000, blankTo: null, showIf: buys },
        { key: 'priceBasis', kind: 'select', label: 'Its price until then', options: [['market', 'Follows home prices'], ['budget', 'Stays in my budget']], short: 'Budget: rises with inflation only', showIf: buys },
        { key: 'cash', kind: 'check', label: 'Pay in cash', short: 'No mortgage on the new home', showIf: buys },
        { key: 'downPct', kind: 'num', clamp: true, label: 'Down payment (%)', min: 0, max: 100, step: 1, showIf: borrows },
        { key: 'rate', kind: 'num', clamp: true, label: 'Mortgage rate (%)', min: 0, max: 30, step: 0.01, showIf: borrows },
        { key: 'term', kind: 'num', clamp: true, int: true, label: 'Mortgage length (years)', min: 1, max: 40, step: 1, blankTo: term, showIf: borrows },
        { key: 'closingPct', kind: 'num', clamp: true, label: 'Closing costs (%)', short: closingHint, min: 0, max: 100, step: 0.5, showIf: buys },
        { key: 'propertyTax', kind: 'money', label: 'Property tax', short: yearly, step: 100, blankTo: null, showIf: buys },
        { key: 'insurance', kind: 'money', label: 'Home insurance', short: yearly, step: 100, blankTo: null, showIf: buys },
        { key: 'maintenance', kind: 'money', label: 'Upkeep', short: yearly, step: 100, blankTo: null, showIf: buys },
        { key: 'rent', kind: 'money', label: 'Monthly rent', short: "In today's dollars", step: 50, blankTo: null, showIf: (it) => it.then === 'rent' },
        { key: 'moveProblem', kind: 'note', text: homeMoveProblem },
        { key: 'moveResult', kind: 'note', text: homeMoveResult },
        { key: 'moveWarning', kind: 'note', text: homeMoveWarning },
      ],
    };
  }
