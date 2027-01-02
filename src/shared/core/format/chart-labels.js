// The projection chart's words and label places: the three retirement-date lines, the retirement markers and the line ends

import { MOVE_RULES, shiftAge, workingPartners } from '../analysis/moves.js';

  // The plan's own line, with its retirement ages: "Your plan (55 / 58)", or "Your plan (55)" for one person.
  export function planLineLabel(s) {
    return s.singlePerson ? `Your plan (${s.retireAgeA})` : `Your plan (${s.retireAgeA} / ${s.retireAgeB})`;
  }

  // A comparison line that asks for retirement `years` later or earlier (`word`); `moved` holds the years each partner's age
  // really moved, which the limits (today's age, 70) can cut short.
  export function shiftLineLabel(years, word, moved) {
    const text = (n) => `${n} year${n === 1 ? '' : 's'} ${word}`;
    if (moved.every((m) => m === 0)) return `No ${word} date possible`;
    if (moved.every((m) => m === moved[0]) && Number.isInteger(moved[0])) return text(moved[0]);
    return `Up to ${text(years)}`;
  }

  // The date comparison's heading, from the years each partner's date really moves (shiftLineLabel's `moved`): it promises only a
  // date the chart draws. A move cut short for one partner still counts as the view's own number of years. `who` is whose date moves.
  export function shiftTitle(years, movedEarlier, movedLater, who = 'you') {
    const can = (moved) => moved.some((m) => m !== 0);
    const words = [can(movedEarlier) && 'sooner', can(movedLater) && 'later'].filter(Boolean);
    if (!words.length) return 'Total assets by age';
    const whole = [...movedEarlier, ...movedLater].every((m) => m === years || m === 0);
    return `If ${who} retired ${whole ? '' : 'up to '}${years} year${years === 1 ? '' : 's'} ${words.join(' or ')}`;
  }

  // Which partner's date moves when the other's is fixed: the one picked ('A' / 'B'), else the only one who can move, else the one
  // still working, else the one who retires first by date, not by age (A on a tie).
  export function movingPartner(s, pick) {
    if (pick) return pick;
    if (canMove(s, 'A') !== canMove(s, 'B')) return canMove(s, 'A') ? 'A' : 'B';
    const w = workingPartners(s);
    if (w.A !== w.B) return w.A ? 'A' : 'B';
    return s.retireAgeB - s.ageB < s.retireAgeA - s.ageA ? 'B' : 'A';
  }

  // Partner `key`'s retirement age `years` earlier and later, and the years each really moves: the earlier age stops at today's age,
  // the later one at 70, and neither passes the plan's own age (72 for somebody of 72 still paid, whom the cap would move back).
  export function shiftedAges(s, key, years) {
    const age = s['retireAge' + key],
      early = Math.min(age, Math.max(s['age' + key], shiftAge(age, -years))),
      late = Math.max(age, Math.min(MOVE_RULES.maxRetireAge, shiftAge(age, years)));
    return { early, late, movedEarlier: shiftAge(age, -early), movedLater: shiftAge(late, -age) };
  }

  // Whether anybody in the plan could retire on another date: not when everyone is 70 or older and retires now.
  const canMove = (s, key) => {
    const { movedEarlier, movedLater } = shiftedAges(s, key, 1);
    return movedEarlier !== 0 || movedLater !== 0;
  };
  export const canShiftDates = (s) => canMove(s, 'A') || (!s.singlePerson && canMove(s, 'B'));

  // The "Both together" note's first sentence, for a couple: a partner at the limit does not move, and a limit can cut one move short.
  export function togetherNote(s, years) {
    if (!canMove(s, 'A') || !canMove(s, 'B')) return `Only Partner ${canMove(s, 'A') ? 'A' : 'B'}'s date moves; the other partner has no other date possible.`;
    const a = shiftedAges(s, 'A', years),
      b = shiftedAges(s, 'B', years);
    return a.movedEarlier === b.movedEarlier && a.movedLater === b.movedLater
      ? "Both partners' dates move together, by the same amount."
      : "Both partners' dates move together, each as far as the age limits allow.";
  }

  // The "Fix one partner" comparison: partner `key` retires `years` earlier and later, whatever the other's date.
  export function partnerShift(s, key, years) {
    const other = key === 'A' ? 'B' : 'A',
      age = s['retireAge' + key],
      { early, late, ...by } = shiftedAges(s, key, years),
      name = `Partner ${key}`,
      movedEarlier = [by.movedEarlier],
      movedLater = [by.movedLater],
      earlyEnd = shiftLineLabel(years, 'earlier', movedEarlier),
      lateEnd = shiftLineLabel(years, 'later', movedLater),
      ages = (moved) => (key === 'A' ? [moved, s.retireAgeB] : [s.retireAgeA, moved]),
      named = (moved, end) => (moved === age ? `${name}: ${end.charAt(0).toLowerCase()}${end.slice(1)}` : `${name} at ${moved} (${end.charAt(0).toLowerCase()}${end.slice(1)})`);
    return {
      earlyAges: ages(early),
      lateAges: ages(late),
      earlyEnd,
      lateEnd,
      earlyLabel: named(early, earlyEnd),
      lateLabel: named(late, lateEnd),
      title: shiftTitle(years, movedEarlier, movedLater, `only ${name}`),
      note: `Only ${name}'s date moves; Partner ${other}'s stays fixed at retirement age ${s['retireAge' + other]}.`,
      aria: `for ${name} retiring up to ${years} yr${years > 1 ? 's' : ''} earlier or later, while Partner ${other} stays fixed at retirement age ${s['retireAge' + other]}`,
    };
  }

  // Where the chart markers' labels go (the retirement lines and "Savings run out"). marks: one to three { x, width } (the line's
  // x and the label's text width); left / right: the plot's edges. Returns { side: 'right' | 'left', row, left } for each: beside
  // its own line (GAP px off it), off the other lines and labels where there is room, on a further row where there is not. Two
  // rows for one or two marks, three for three.
  const GAP = 5;
  export function placeMarkerLabels(marks, { left, right }) {
    const rows = marks.length > 2 ? [0, 1, 2] : [0, 1];
    const spots = (m) =>
      rows.flatMap((row) => [
        { side: 'right', row, left: m.x + GAP },
        { side: 'left', row, left: m.x - GAP - m.width },
      ]);
    const own = (s, m) => (s.left < left || s.left + m.width > right ? 1000 : 0) + s.row * 3 + (s.side === 'left' ? 1 : 0);
    const crosses = (s, m, x) => (x > s.left - GAP && x < s.left + m.width + GAP ? 10 : 0);
    const overlaps = (sa, a, sb, b) => sa.row === sb.row && sa.left < sb.left + b.width + GAP && sb.left < sa.left + a.width + GAP;
    let best = null,
      bestCost = Infinity;
    // Every choice of one spot per mark, the first mark's outermost; the first of the cheapest wins.
    const place = (chosen, cost) => {
      const i = chosen.length,
        m = marks[i];
      if (!m) {
        if (cost < bestCost) {
          bestCost = cost;
          best = chosen;
        }
        return;
      }
      for (const s of spots(m)) {
        let c = cost + own(s, m);
        chosen.forEach((t, j) => {
          const n = marks[j];
          c += crosses(s, m, n.x) + crosses(t, n, m.x) + (overlaps(s, m, t, n) ? 1000 : 0);
        });
        place([...chosen, s], c);
      }
    };
    place([], 0);
    return best;
  }

  // The y of each line-end label: at its line's end, moved the least that keeps the labels `gap` apart and inside top..bottom.
  export function spreadLabels(ys, gap, top, bottom) {
    const order = ys.map((y, i) => i).sort((i, j) => ys[i] - ys[j]),
      out = ys.slice();
    order.forEach((i, k) => (out[i] = Math.max(out[i], k ? out[order[k - 1]] + gap : top)));
    for (let k = order.length - 1; k >= 0; k--)
      out[order[k]] = Math.min(out[order[k]], k === order.length - 1 ? bottom : out[order[k + 1]] - gap);
    return out;
  }
