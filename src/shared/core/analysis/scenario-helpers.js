// Scenario helpers: state cloning, delta formatting and overlay colors

import { money } from '../format/numbers.js';

  // Scenarios: named snapshots of the full input state, kept in memory for
  // this tab and optionally exported to a JSON file for safekeeping. Every
  // load path (boot, Load, and file import) runs through normalizeState(),
  // so a scenario saved by an older or newer version of this tool still
  // loads correctly — missing fields fall back to today's defaults, and
  // unrecognized old fields are simply dropped.
  export const cloneState = (s) => JSON.parse(JSON.stringify(s));
  // One colour per saved scenario, in this order, for each theme's card.
  export const overlayColorsDark = ['#dce2de', '#e08d88', '#7cc29a', '#dd9c6b', '#b79ad8', '#6fb8c4', '#e28ab0'];
  export const overlayColors = ['#1d2a27', '#a32a30', '#226343', '#a8501c', '#6d4696', '#1c6f7c', '#b81f62'];
  // Higher is better for every metric in this table (more money, longer-lasting
  // portfolio), so a single up=green/down=red convention works for all of them.
  export function deltaMoney(diff) {
    if (!diff || Math.abs(diff) < 1) return '';
    const cls = diff > 0 ? 'up' : 'down';
    return `<span class="delta ${cls}">${diff > 0 ? '+' : ''}${money(diff)}</span>`;
  }
  export function deltaAge(diff) {
    if (!diff) return '';
    const cls = diff > 0 ? 'up' : 'down';
    return `<span class="delta ${cls}">${diff > 0 ? '+' : ''}${Math.round(diff)}y</span>`;
  }
