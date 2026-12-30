// A home move's parts on the page: its items in the cash-flow diagram and its CSV columns

  // The diagram's items. A row holds only what the sale doesn't cover (`gap`, a one-time expense) or nothing (money left over goes straight to
  // the taxable account). The spending band keeps that one item; the diagram shows the sale (`came`) and all it paid for (`went`).
  export function homeMoveItems(move) {
    const went = [
        { key: 'homeLoan', label: 'Mortgage paid off', value: move.owed },
        { key: 'homeCosts', label: 'Home selling costs', value: move.costs },
        { key: 'homeBuy', label: 'New home (down payment, closing costs)', value: move.down + move.closing },
      ],
      came = [],
      got = move.sold - move.drawn; // its value less what the plan had already spent of it
    if (move.owned && got >= 0) came.push({ key: 'homeSale', label: 'Home sale', value: got });
    else if (move.owned) went.push({ key: 'homeDrawn', label: 'Home value already spent', value: -got });
    return { gap: { key: 'homeMove', label: 'Home move: from savings', value: Math.max(0, -move.net) }, came, went };
  }
  // The home moves' own columns, only in a plan with one: a sale and a purchase meet in one step at the start of the year, and what is left
  // joins `account`, so only a shortfall is in another column. `taxed`: the planner taxes a gain (US).
  export function homeMoveColumns(rows, { account, taxed }) {
    if (!rows.some((r) => r.homeMove !== undefined)) return [];
    const home = (label, key) => ({ label, money: true, value: (r) => r.homeMove?.[key] ?? 0 });
    return [
      home('Home sold for', 'sold'),
      home('Home selling costs', 'costs'),
      home('Mortgage paid off from the sale', 'owed'),
      ...(taxed ? [home('Home sale gain taxed (in MAGI)', 'taxable')] : []),
      home('New home price', 'price'),
      home('New home mortgage', 'loan'),
      home('New home closing costs', 'closing'),
      home(`Home move: into ${account} (+) or paid from savings (-, in one-time expenses)`, 'net'),
    ];
  }
