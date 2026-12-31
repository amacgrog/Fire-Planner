// The planned home moves: the finished rows, each new home's price and loan, and the year-top step that sells one home and buys the next

import { pct } from '../format/numbers.js';
import { buildDeferredMortgage, projectionLastYear } from './spending-and-loans.js';
import { planStartMonthOf, planYearShare } from './year-share.js';

  // Whether a row has every figure its choice needs (0 is an answer for the rent and the yearly costs, not for a price).
  export function homeMoveFinished(m) {
    return m.then === 'rent' ? m.rent !== null : m.price > 0 && m.propertyTax !== null && m.insurance !== null && m.maintenance !== null;
  }
  // The year index of the Rent -> Buy purchase, -1 for a home owned today.
  const firstOwnedYear = (inputs) => (inputs.tenure === 'rentThenBuy' ? Math.max(0, Math.round(inputs.buyAge - inputs.ageA)) : -1);
  // The moves that happen, by age: finished, from today's age to the plan's end, after a Rent -> Buy purchase, the first of a year.
  export function activeHomeMoves(inputs) {
    const rows = inputs.homeMoves;
    if (rows === undefined || rows.length === 0 || inputs.tenure === 'rent') return [];
    const last = projectionLastYear(inputs),
      after = firstOwnedYear(inputs),
      byYear = new Map();
    for (const m of rows) {
      const year = m.age - inputs.ageA;
      if (homeMoveFinished(m) && year >= 0 && year > after && year <= last && !byYear.has(year)) byYear.set(year, m);
    }
    return [...byYear.entries()].sort((a, b) => a[0] - b[0]).map(([year, row]) => ({ year, row }));
  }
  // The home a move leads to: `price` is the purchase price in the move year's dollars (0 for a rental). The loan pays from January, or
  // from the plan start month in a part first year (buildDeferredMortgage's `off`), with no extra principal.
  function homeEntry(ctx, { year, row }, price) {
    const buys = row.then === 'buy',
      down = !buys ? 0 : row.cash ? price : price * pct(row.downPct),
      closing = buys ? price * pct(row.closingPct) : 0,
      loan = buys ? Math.max(0, price - down) : 0,
      m = year === 0 ? planStartMonthOf(ctx.inputs) : 0;
    return { year, row, buys, price, down, closing, loan, schedule: buys ? buildDeferredMortgage(loan, pct(row.rate), row.term, 0, year, 100, m === 0 ? 0 : m - 1, 0) : null };
  }
  // Every home moved to, priced at the plan's own inflation, or null with no move. projectedExpense, the nest egg and the notes read it.
  export function planHomes(ctx) {
    const moves = activeHomeMoves(ctx.inputs);
    if (moves.length === 0) return null;
    const { inputs } = ctx,
      share = planYearShare(inputs, 0);
    return moves.map((m) => {
      const years = m.year === 0 ? 0 : m.year - 1 + share, // the home's growth since the plan start (a part first year grows for its share)
        price = m.row.then !== 'buy' ? 0 : m.row.priceBasis === 'budget' ? m.row.price * Math.pow(1 + pct(inputs.inflation), m.year) : m.row.price * Math.pow(1 + pct(inputs.homeGrowth), years);
      return homeEntry(ctx, m, price);
    });
  }
  // The moved-to home lived in that year, or null before the first move.
  export function homeInYear(homes, year) {
    let home = null;
    for (let i = 0; i < homes.length && homes[i].year <= year; i++) home = homes[i];
    return home;
  }
  // The run's homes (null with no move): `homes` starts as the plan's and each entry is re-priced in its move year. `value` is the home's
  // value without any last-resort draw, `index` the growth of home prices since the start, `cost` what the home cost (null: not entered)
  // and `bought` when it was bought, in years from the start of year 0 (-1 for today's home). Written only at the year top, before the MAGI passes: no snapshot entry.
  export function newHomeRun(ctx, plan) {
    if (plan === null) return null;
    const { inputs } = ctx;
    return { homes: plan.slice(), value: inputs.tenure === 'own' ? inputs.homeValue : 0, index: 1, growth: 0, cost: inputs.homePaid ?? null, bought: -1, expense: 0, move: null };
  }
  // The year top. Grows the untouched value by last year's growth, steps half of a couple's cost up at a death, and in a move year sells
  // the home and buys or rents the next: `bal` gets the new home, its loan and any money left over (to the brokerage account, all of it
  // cost); a shortfall is `run.expense`, a one-time expense of the year. `run.move` holds the year's figures, null in other years.
  export function homeYearTop(ctx, run, { year, bal, factor, growth, futureBuy, death }) {
    if (futureBuy !== null && year === futureBuy.buyYear + 1) {
      run.value = futureBuy.homeValueAtPurchase;
      run.cost = futureBuy.homeValueAtPurchase * (1 + (ctx.inputs.buyCash ? 0 : pct(ctx.inputs.buyClosingPct)));
      // Without a buy month, a purchase in a part first year is in the plan's first month.
      run.bought = futureBuy.buyYear + Math.max(0, (futureBuy.buyMonth || (futureBuy.buyYear === 0 ? planStartMonthOf(ctx.inputs) : 0)) - 1) / 12;
    }
    if (year > 0) {
      run.value *= 1 + run.growth;
      run.index *= 1 + run.growth;
    }
    run.growth = growth;
    run.expense = 0;
    run.move = null;
    if (death && run.cost !== null) run.cost = (run.cost + run.value) / 2;
    const i = run.homes.findIndex((h) => h.year === year);
    if (i < 0) return;
    const { row } = run.homes[i],
      owned = i === 0 || run.homes[i - 1].buys,
      sold = !owned ? 0 : row.sellPrice > 0 ? row.sellPrice * run.index : run.value,
      costs = sold * pct(row.sellCostPct),
      owed = owned ? bal.mortgage : 0,
      drawn = owned ? run.value - bal.home : 0,
      left = sold - costs - owed - drawn,
      home = homeEntry(ctx, run.homes[i], row.then !== 'buy' ? 0 : row.price * (row.priceBasis === 'budget' ? factor : run.index)),
      net = left - home.down - home.closing;
    run.move = { owned, sold, costs, owed, drawn, left, buys: home.buys, price: home.price, down: home.down, closing: home.closing, loan: home.loan, net, gain: owned && run.cost !== null ? Math.max(0, sold - costs - run.cost) : 0, bought: run.bought, taxable: 0 };
    run.homes[i] = home;
    run.value = home.price;
    run.cost = home.buys ? home.price + home.closing : null;
    run.bought = year === 0 ? Math.max(0, planStartMonthOf(ctx.inputs) - 1) / 12 : year;
    bal.home = home.price;
    bal.mortgage = home.loan;
    if (net > 0) {
      bal.taxable += net;
      bal.taxableBasis += net;
    } else run.expense = -net;
  }
