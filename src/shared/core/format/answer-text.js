// The goal answers' and moves' sentences, from their results (no engine)

import { comfortableOpen } from '../analysis/comfortable-room.js';
import { MOVE_RULES, shiftAge, workingPartners } from '../analysis/moves.js';
import { displayRoom } from '../analysis/spending-room.js';
import { balanceValueOf } from './display-value.js';
import { compact, money } from './numbers.js';

  // The age scale of the verdict's and the answers' sentences: the partner whose life expectancy ends the run (A on a tie or
  // alone), so an end age and a run-out age read on one scale. { who ("" alone, else "A's " / "B's "), end (that partner's life
  // expectancy), shift (added to one of Partner A's ages, the engine's depletedAge, to put it on the scale) }.
  export function ageScale(s) {
    const onB = !s.singlePerson && s.lifeExpectancyB - s.ageB > s.lifeExpectancyA - s.ageA;
    return {
      who: s.singlePerson ? '' : onB ? "B's " : "A's ",
      end: onB ? s.lifeExpectancyB : s.lifeExpectancyA,
      shift: onB ? s.ageB - s.ageA : 0,
    };
  }

  // The scale's end age as text: "age 100" alone, "B's age 100" for a couple.
  export function endAgeText(scale) {
    return `${scale.who}age ${scale.end}`;
  }

  // One of Partner A's ages (the engine's depletedAge) on the scale, as text.
  export function scaledAgeText(scale, ageA) {
    return `${scale.who}age ${ageA + scale.shift}`;
  }

  // Canada: the locked-in money (row.locked: LIRAs and LIFs) still held in the year of `ageA` (Partner A's age), when the other savings are
  // gone; null without any (the US rows have none). row.lockedWait is the partner whose closed account opens first. { amount (today's dollars), until ("65", "Partner B is 65" for a couple, null when every
  // LIF is open and only its yearly maximum holds the money back) }.
  export function lockedThen(sim, s, ageA) {
    const row = ageA === null ? undefined : sim.rows?.find((r) => r.age === ageA);
    if (!row || !(row.locked > 1)) return null;
    const p = row.lockedWait;
    return {
      amount: balanceValueOf('real', s.inflation, row.locked, row),
      until: p === undefined ? null : `${s.singlePerson ? '' : `Partner ${p} is `}${Math.min(s['lockedStartAge' + p], 71)}`,
    };
  }

  // When the investments end, for the "last through" tile, the reports and the scenario comparison. A run's first draw on home
  // equity (homeDrawAge) comes after every account is spent, so it ends them as a shortfall (depletedAge) does; the home then
  // pays until depletedAge or the end. { age (Partner A's age, null when they last), byHome, label (the tile's heading), mark (the
  // chart mark's words; none when they last), text, note }; text is on the plan's scale and names the partner, as the verdict's sentence does.
  export function investmentsEnd(sim, s) {
    const scale = ageScale(s),
      short = sim.depletedAge || null,
      home = sim.homeDrawAge ?? null,
      byHome = home !== null && (short === null || home < short),
      age = byHome ? home : short,
      capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    if (age === null) return { age, byHome, label: 'Investments last through', text: `${capital(endAgeText(scale))}+`, note: 'Never run out' };
    const locked = lockedThen(sim, s, age),
      more = locked === null ? '' : `${compact(locked.amount)} more is ${locked.until === null ? 'in a LIF, at its yearly limit' : `locked in until ${locked.until}`}`;
    return {
      age,
      byHome,
      label: locked === null ? 'Investments run out at' : 'Available money runs out at',
      mark: locked === null ? 'Savings run out' : 'Available savings run out',
      text: capital(scaledAgeText(scale, age)),
      note: more ? more : !byHome ? 'Not enough to cover spending' : short === null ? 'Then your home pays the rest' : `Then your home, until ${scaledAgeText(scale, short)}`,
    };
  }

  // Distinct integer ages as ascending ranges (S4 ruling 7): [60,61,62] -> "60-62", [59,61,62,63] -> "59, 61-63", [60] -> "60",
  // [] -> "".
  export function ageRanges(ages) {
    const sorted = [...new Set(ages)].sort((a, b) => a - b),
      parts = [];
    for (let i = 0; i < sorted.length; ) {
      let j = i;
      while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
      parts.push(j > i ? `${sorted[i]}-${sorted[j]}` : String(sorted[i]));
      i = j + 1;
    }
    return parts.join(', ');
  }

  // The retirement ages of `base` shifted by k years, naming only the partners the shift moves (retireShift): "at 58"
  // (single), "at A 58 / B 58", or "at A 58" / "at B 58" when the other partner has already retired.
  export function agesText(base, k) {
    if (base.singlePerson) return `at ${shiftAge(base.retireAgeA, k)}`;
    const w = workingPartners(base);
    if (w.A && w.B) return `at A ${shiftAge(base.retireAgeA, k)} / B ${shiftAge(base.retireAgeB, k)}`;
    return w.B ? `at B ${shiftAge(base.retireAgeB, k)}` : `at A ${shiftAge(base.retireAgeA, k)}`;
  }

  const bare = (s) => s.replace(/^at /, '');
  const capital = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // The retirement-age answer r = { lastsFrom, comfortableFrom, perYear, lo, hi, empty } of retireAnswerSteps, as one
  // sentence; `empty` (no shift in range) reads as already retired when no partner is still working, else as past the cap.
  export function retireAnswerText(base, r) {
    if (r.empty) {
      const w = workingPartners(base);
      if (!w.A && !w.B) return 'In the projection: you have already retired, so no retirement age is tested.';
      return `In the projection: retirement ages past ${MOVE_RULES.maxRetireAge} are not tested here.`;
    }
    const { lastsFrom: l, comfortableFrom: c, perYear, lo, hi } = r,
      parts = [];
    if (c !== null) parts.push(c === lo ? `Comfortable even ${agesText(base, lo)}` : `Comfortable from ${bare(agesText(base, c))}`);
    if (l !== null && (c === null || l < c)) parts.push(`Tight from ${bare(agesText(base, l))}`);
    if (l === null) parts.push(`runs out at every age up to ${bare(agesText(base, hi))}`);
    else if (l > lo) parts.push(`runs out if you retire before ${bare(agesText(base, l))}`);
    let text = `In the projection: ${parts.join('; ')}.`;
    if (perYear !== null && perYear !== undefined && displayRoom(perYear) >= 500) {
      text += ` Each year earlier costs about ${compact(displayRoom(perYear))} a year of room.`;
    }
    return text;
  }

  // The spending answer from the base verdict v; offRoom is the guardrails-off room (used under guardrails only);
  // comfortable what the plan can add and stay Comfortable (null: it is not Comfortable), told first, then the most it lasts with.
  export function spendAnswerText(base, v, offRoom, comfortable = null) {
    if (v.guardrails) {
      const d = displayRoom(offRoom),
        signed = d >= 0 ? `${compact(d)} more than today` : `${compact(-d)} less than today`;
      return `Without guardrails, about ${compact(base.spending + d)} a year (${signed}). With them on, the worst year's spending is cut by up to ${v.cutPct}%.`;
    }
    if (v.unfixable) return "Even spending nothing runs out: cutting spending alone can't fix this.";
    if (comfortable !== null && v.shown > 0) {
      const open = comfortableOpen(v, comfortable),
        most = (n) => (open ? '' : v.atCap ? ` More than ${n} before your money runs out.` : ` About ${n} at most.`),
        about = open ? 'More than' : 'About';
      if (comfortable === 0) return `About what you spend now, to stay Comfortable.${most(`${compact(v.shown)} more a year`)}`;
      return base.spendingTiers && base.spendingTiers.length
        ? `${about} ${compact(comfortable)} a year more than you plan, in every retired year, and stay Comfortable.${most(`${compact(v.shown)} more`)}`
        : `${about} ${compact(base.spending + comfortable)} a year and stay Comfortable, ${compact(comfortable)} more than today.${most(compact(base.spending + v.shown))}`;
    }
    if (v.atCap) return `More than ${compact(base.spending + v.shown)} a year: the search stops at ${compact(v.shown)} more.`;
    if (base.spendingTiers && base.spendingTiers.length && v.shown !== 0) {
      return `About ${compact(Math.abs(v.shown))} a year ${v.shown > 0 ? 'more' : 'less'} than you plan, in every retired year.`;
    }
    if (v.shown > 0) return `About ${compact(base.spending + v.shown)} a year, ${compact(v.shown)} more than today.`;
    if (v.shown === 0) return `About ${compact(base.spending)} a year: what you spend now, with nothing to spare.`;
    return `About ${compact(base.spending + v.shown)} a year, ${compact(-v.shown)} less than today.`;
  }

  // What the housing comparison still needs, by houseVariants' `missing`.
  const HOUSE_MISSING = {
    rent: 'To compare with renting, enter what you would pay in rent.',
    rentExample: "To compare with renting, change the rent, which is still the old example's, or press ✓ beside it if it is right.",
    buy: "To compare with buying, choose Rent → Buy in Housing and enter the home's price and costs. That changes your plan; Undo brings it back.",
    buyExample: 'To compare with buying, choose Rent → Buy in Housing. Its home still has values from the old example: change them, or press ✓ beside those that are right. Undo brings your plan back.',
  };
  // The home a renter would buy, with the terms the comparison rests on.
  const inCash = (s) => s.buyCash || s.buyDownPct >= 100;
  const homeText = (s) => `the ${compact(s.homeValue)} home ${s.buyAge > s.ageA ? `at ${s.buyAge}` : 'now'}`;
  function purchaseText(s) {
    const loan = s.buyExtraPrincipal > 0 ? `${s.buyDownPct}% down, a ${s.mortgageRate}% loan and ${money(s.buyExtraPrincipal)} a month extra on it` : `${s.buyDownPct}% down and a ${s.mortgageRate}% loan`;
    return `${homeText(s)}, ${inCash(s) ? 'in cash' : `with ${loan}`},`;
  }
  // Instead of a figure, for a purchase the run says nothing about (purchaseProblem).
  function noPurchaseText(s, problem) {
    if (problem === 'never') return `The plan ends before you would buy the home at ${s.buyAge}, so there is nothing to compare.`;
    return `Your savings wouldn't cover the ${inCash(s) ? 'price' : 'down payment'} and closing costs of ${homeText(s)}, so buying can't be compared with renting.`;
  }

  // The housing answer: one sentence per change { key, delta } (delta: the variant's room minus the base room) or { key, problem } (purchaseProblem's), then what is `missing`.
  export function houseAnswerText(base, changes, missing = null) {
    const LITTLE = 'makes little difference (under $500 a year).';
    const sentences = changes.map(({ key, delta, problem = null }) => {
      if (problem !== null) return noPurchaseText(base, problem);
      const d = displayRoom(Math.abs(delta)),
        little = d < 500,
        more = delta > 0,
        dm = compact(d);
      if (key === 'payoff') {
        if (little) return `An extra mortgage payment ${LITTLE}`;
        if (!(base.extraPrincipal > 0)) return `Paying an extra $500 a month on the mortgage would ${more ? 'add' : 'cost'} about ${dm} a year of room.`;
        return `Your extra ${money(base.extraPrincipal)} a month on the mortgage ${more ? 'costs' : 'adds'} about ${dm} a year of room against investing it.`;
      }
      if (key === 'buy') {
        const home = purchaseText(base);
        if (little) return `Buying ${home} or renting ${LITTLE}`;
        return more ? `Buying ${home} would leave about ${dm} a year more room than renting.` : `Renting leaves about ${dm} a year more room than buying ${home.slice(0, -1)}.`;
      }
      if (base.tenure === 'rentThenBuy') {
        if (little) return `Buying at ${base.buyAge} or renting throughout ${LITTLE}`;
        return more
          ? `Renting throughout would leave about ${dm} a year more room than buying at ${base.buyAge}.`
          : `Buying at ${base.buyAge} leaves about ${dm} a year more room than renting throughout.`;
      }
      const renting = `selling the home and renting at ${money(base.rent)} a month`;
      if (little) return `Owning, or ${renting}, ${LITTLE}`;
      return more
        ? `${capital(renting)} would leave about ${dm} a year more room than owning, before selling costs and tax.`
        : `Owning leaves about ${dm} a year more room than ${renting}, before selling costs and tax.`;
    });
    return [...sentences, ...(missing === null ? [] : [HOUSE_MISSING[missing]])].join(' ');
  }

  // The survivor answer: one sentence per { partner, verdict }; partner is the one who dies, and the run-out age is the survivor's
  // (the verdict's depletedAge is Partner A's age).
  export function survivorAnswerText(base, rows) {
    return rows
      .map(({ partner, verdict: v }) => {
        const head = `If Partner ${partner} dies at ${base.survivorDeathAge}:`;
        if (v.word === 'short') {
          const age = partner === 'B' ? `A's age ${v.depletedAge}` : `B's age ${v.depletedAge - base.ageA + base.ageB}`;
          return `${head} Short, the money runs out at ${age}.`;
        }
        const byHome = (v.homeDrawAge ?? null) !== null ? ", but only by spending your home's value" : '';
        if (v.guardrails) return `${head} ${capital(v.word)}, guardrails cut spending by up to ${v.cutPct}%${byHome}.`;
        return `${head} ${capital(v.word)}, about ${compact(v.shown)} a year of room${byHome}.`;
      })
      .join(' ');
  }

  // The estate / end-value answer; `phrase` is the country's LEGACY_PHRASE (it takes the compact figure), `scale` the plan's
  // ageScale, `extra` the country's further clause (legacyExtra; '' for none), left out when the money runs out.
  export function legacyAnswerText(phrase, value, scale, depletedAge, extra = '') {
    const runOut = depletedAge ? ` The investments run out at ${scaledAgeText(scale, depletedAge)}.` : '';
    return `At ${endAgeText(scale)}, ${phrase(compact(value))}${depletedAge ? '' : extra}.${runOut}`;
  }

  // One tested change as { what, result }. `move` is { key, label, patch, verdict, fixes, gain }; `baseVerdict` is the plan's
  // verdict (its word, its guardrail cut); `base` is the inputs the move changes, `scale` their ageScale.
  export function moveText(move, base, scale, baseVerdict) {
    let what;
    if (move.key === 'retire') {
      const k = Math.round(workingPartners(base).A ? move.patch.retireAgeA - base.retireAgeA : move.patch.retireAgeB - base.retireAgeB);
      what = `Retire ${plural(k, 'year')} later (${agesText(base, k)})`;
    } else if (move.key === 'spend') {
      what = `Spend about ${compact(base.spending - move.patch.spending)} less a year`;
    } else what = move.label;
    let result;
    const v = move.verdict;
    const endAge = endAgeText(scale);
    if (move.key === 'guardrails') result = `lasts through ${endAge}, with spending cut by up to ${v.cutPct}% in bad years`;
    else if (move.fixes) result = baseVerdict.word === 'short' ? `fixes it: lasts through ${endAge}` : 'makes it Comfortable in the projection';
    else if (!v.guardrails && !baseVerdict.guardrails) result = `+${compact(displayRoom(move.gain))} a year of room`;
    else result = `worst-year cut ${baseVerdict.cutPct}% → ${v.cutPct}%`;
    return { what, result };
  }

  // The list heading above the moves; `scale` is the plan's ageScale.
  // A debt left at the end (feedback B5), as text: $2.4K, or whole dollars under $1,000 (compact would print $593.6).
  export const debtText = (n) => (n >= 1000 ? compact(n) : money(n));

  export function movesHeadText(baseVerdict, scale) {
    if (baseVerdict.word === 'short') return `Runs out at ${scaledAgeText(scale, baseVerdict.depletedAge)} in the projection. Biggest fixes:`;
    // Feedback B5: Tight with debt left at the end; the moves (a spending cut, a later retirement) cannot clear it, so none run.
    if (baseVerdict.debtLeft > 0)
      return `Tight: ${debtText(baseVerdict.debtLeft)} (today's dollars) of debt is still owed at ${endAgeText(scale)}. Raise its payment to clear it inside the plan.`;
    if ((baseVerdict.homeDrawAge ?? null) !== null)
      return `Tight in the projection: your savings run out at ${scaledAgeText(scale, baseVerdict.homeDrawAge)} and your home pays the rest. What helps most:`;
    return 'Tight in the projection. What helps most:';
  }

  export const NO_MOVES_TEXT = 'None of the changes tested here helps on its own.';
