// The Canada bond reserve's readouts: the tile, the notes under its inputs, and the method panel's glide, cap and down-market clauses

import { state } from '../../../shared/core/store.js';
import { bondBuyYearsText } from '../../../shared/core/inputs/bond-fields.js';
import { compact, money } from '../../../shared/core/format/numbers.js';
import { getBondCapPct, getBondDrawdownPct, getBondGlideYears, getBondYears } from '../../../shared/core/projection/year-factors.js';
import { reserveReadoutYear } from '../../../shared/core/withdrawals/bond-ladder.js';
import { balanceValue } from '../../../shared/core/format/charts.js';
import { rrspTotal, tfsaTotal } from '../../core/accounts/partner-accounts.js';

  const setText = (id, text) => {
    document.getElementById(id).textContent = text;
  };
  // `selected` is the displayed projection run, `retirement` its row at retirement (the fallback for the tile).
  export function renderBondReserve(selected, retirement) {
    const years = getBondYears(state),
      capPct = getBondCapPct(state),
      glide = years > 0 ? getBondGlideYears(state) : 0,
      netSized = state.bondSizing === 'net' && years > 0,
      later = selected.retirementYear >= 1,
      build = state.bondStart === 'build' && years > 0,
      reserve = selected.reserve,
      // The build's last year (reserveReadoutYear: rows carry whole years, so a fractional retirementYear never matches R - 1).
      bondRowYear = reserveReadoutYear(selected.retirementYear),
      bondRow = selected.rows.find((r) => r.year === bondRowYear) || retirement,
      held = compact(balanceValue(bondRow.bonds, bondRow));
    // The tile. When the cap binds in the first maintained year it shows what the reserve holds once capped.
    const cappedYears = reserve.cappedToday !== null && reserve.yearToday > 0 ? reserve.cappedToday / reserve.yearToday : null,
      cappedRow = cappedYears !== null && later ? selected.rows.find((r) => !r.working) : undefined,
      fundedYears = selected.ladderTarget ? bondRow.bonds / (selected.ladderTarget / years) : 0;
    setText('bondLadder', cappedRow ? compact(balanceValue(reserve.cappedAt, cappedRow)) : held);
    setText(
      'bondLadderSub',
      netSized && !selected.ladderTarget
        ? "Your CPP, OAS and pensions cover your spending in the reserve's years from retirement: no reserve is bought at retirement (a later rise in spending or fall in benefits can still bring one)."
        : cappedRow
          ? `Capped at ${capPct}% of savings: ${cappedYears.toFixed(1)} of ${years} years${netSized ? ' of net costs' : ''} funded; ${held} is ${build ? 'built before' : 'held until'} retirement and the rest moves to stocks at retirement`
          : `${fundedYears.toFixed(1)} years of projected ${netSized ? 'net ' : ''}costs funded`,
    );
    // A plan that retires this year with the default build: say the reserve is built over the first retired years, and that
    // held is the choice for someone who already owns the bonds.
    const startNote = document.getElementById('bondStartNote'),
      n = Math.ceil(years);
    startNote.hidden = later || !build;
    if (!startNote.hidden) startNote.textContent = `You retire this year: the reserve is built over your first ${n === 1 ? 'year' : n + ' years'}. Choose held if you already own these bonds.`;
    // The bonds owned now: each slider's dollars, the years of the reserve they equal, and what lies above it (counted as stocks).
    document.getElementById('bondNowGroup').hidden = !build;
    if (build) {
      const totals = { trad: rrspTotal(state), roth: tfsaTotal(state), taxable: state.taxable };
      for (const [kind, key] of [['trad', 'bondNowTradPct'], ['roth', 'bondNowRothPct'], ['taxable', 'bondNowTaxablePct']]) {
        const dollars = Math.round(totals[kind] * (state[key] / 100)),
          over = reserve.ownedAbove !== null ? reserve.ownedAbove[kind] : 0,
          about = reserve.yearToday > 0 ? ` (about ${(dollars / reserve.yearToday).toFixed(1)} years of your reserve)` : '';
        setText(
          key + 'Readout',
          !(dollars > 0)
            ? ''
            : reserve.yearToday === 0
              ? `${money(dollars)} in bonds, counted as stocks: your CPP, OAS and pensions cover your spending in the reserve's years, so the reserve is 0.`
              : over > 0
                ? `${money(dollars)} in bonds${about}. ${money(over)} of it above your reserve, counted as stocks. Lower the stock return or raise the reserve years to reflect it.${glide > 0 ? ` The rest moves to stocks over ${glide} years.` : ''}`
                : `${money(dollars)} in bonds${about}${glide > 0 ? `; it moves to stocks over ${glide} years` : ''}`,
        );
      }
    }
    // When a Build plan buys: a plan retiring now ignores both settings.
    document.getElementById('bondBuyGroup').hidden = !(build && later);
    if (build && later) setText('bondBuyYearsOut', bondBuyYearsText(state.bondBuyYears, 0, Math.floor(selected.retirementYear)));
    // The split the reserve held at the fill, when it is off the slider.
    const splitHeld = reserve.splitHeld,
      splitOff = splitHeld !== null && Math.abs(splitHeld - state.bondTradPct) >= 1;
    setText(
      'bondSplitNote',
      !splitOff
        ? ''
        : reserve.splitFromOwned
          ? `Held ${splitHeld}% RRSP, ${100 - splitHeld}% TFSA once complete: the split reflects where you hold your bonds now.`
          : `Held ${splitHeld}% RRSP, ${100 - splitHeld}% TFSA once complete: not enough in the ${splitHeld > state.bondTradPct ? 'TFSA' : 'RRSP'}.`,
    );
    // The method panel's paragraph and clauses, each shown only while its setting is on.
    const glideNote = document.getElementById('bondGlideMethodNote');
    glideNote.hidden = glide === 0;
    glideNote.textContent = glide > 0 ? `Your bond reserve moves into stocks over ${glide} years once everyone has retired and it is complete (an exception to the "no glide path" note above; see Bond reserve size).` : '';
    for (const el of document.querySelectorAll('.bond-glide-clause, .bond-held-glide-clause')) el.hidden = glide === 0;
    for (const el of document.querySelectorAll('.bond-held-cap-clause')) el.hidden = !(years > 0 && capPct > 0);
    for (const el of document.querySelectorAll('.bond-drawdown-clause')) el.hidden = getBondDrawdownPct(state) === 0;
  }
