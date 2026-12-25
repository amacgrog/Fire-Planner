// Dollar text: reads what a person types or pastes in a money box ("120k", "$4,500.50", "1.5m") and writes it back

  // Splits typed text into { int, frac, scale }: the whole digits, the digits after the decimal mark (null: no mark) and the
  // multiplier of a trailing k / m / b (or thousand / million / billion). Commas and spaces group thousands; a dot is the decimal
  // mark. Exceptions, for amounts copied from elsewhere: "1.200.000" (dots group), "1.200,50" and "1 200,50" and "1200,50"
  // (a comma before one or two last digits is the decimal mark). "$1,50" stays 150: it is "$1,500" with a digit deleted.
  export function splitMoney(text) {
    let s = String(text).trim().toLowerCase(), scale = 1;
    const suffix = /[\d.]\s*(k|thousand|mm?|mil|million|bn?|billion)\b[^\d]*$/.exec(s);
    if (suffix) scale = suffix[1][0] === 'k' || suffix[1][0] === 't' ? 1e3 : suffix[1][0] === 'm' ? 1e6 : 1e9;
    s = s.replace(/[^\d.,\s]/g, '').trim();
    if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '');
    else if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s) || /^\d{1,3}(\s\d{3})+,\d{1,2}$/.test(s) || /^\d{4,},\d{1,2}$/.test(s))
      s = s.replace(/[.\s]/g, '').replace(',', '.');
    s = s.replace(/[,\s]/g, '');
    const dot = s.indexOf('.');
    if (dot === -1) return { int: s, frac: null, scale };
    return { int: s.slice(0, dot), frac: s.slice(dot + 1).replace(/\./g, ''), scale };
  }
  // The amount, to the cent; 0 for text with no digits.
  export function parseMoney(text) {
    const { int, frac, scale } = splitMoney(text);
    return Math.round((Number(`${int || 0}.${frac || 0}`) || 0) * scale * 100) / 100;
  }
  // "$1,850,000", and cents only when there are some: "$4,500.50".
  export function moneyText(value) {
    const v = Number(value) || 0;
    return '$' + v.toLocaleString('en-US', Number.isInteger(v) ? undefined : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
