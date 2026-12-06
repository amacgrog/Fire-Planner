// The claiming search's ranking (SS claiming optimizer PR 5): a strict win and the winner of a list, shared by the search and the card's text

// The ranking (spec 6): a strict win of measure `c` over `best`. A choice that never runs out beats one that does; between two
// that never run out, the after-tax end value higher by more than the cliff plan's $1; between two that run out, the later age.
export function claimBetter(c, best) {
  if (c.depletedAge === null) return best.depletedAge !== null || c.value > best.value + 1;
  if (best.depletedAge === null) return false;
  return c.depletedAge > best.depletedAge;
}
// The index of the winner of `list` (measures) scanned in order: only a strict win replaces the best, so the first entry wins
// every tie (the callers put the current choice first, then the earlier ages).
export function claimPick(list) {
  let best = 0;
  for (let i = 1; i < list.length; i++) if (claimBetter(list[i], list[best])) best = i;
  return best;
}
// The grid pick of one (a, b) pair of a couple's pair-reduced grid (couple survivor PR B, Decision 7b): the index in `cells` (a
// search result's `cells`, each { survivor, a, b, measure }) of the claimPick winner over the pair's cells' grid measures,
// scanned with the current cell (`current`, the result's `current.cell`; -1 when outside the grid) first when it is in the pair,
// then by ascending survivor start; -1 when no cell is in the pair. A twin's measure is its canonical cell's, so ties go to the
// current cell, then to the earlier survivor start. The search's re-measure represents each pair by it, and the card shows it.
export function claimPairGridPick(cells, current, a, b) {
  const pair = [];
  for (let i = 0; i < cells.length; i++) if (cells[i].a === a && cells[i].b === b && i !== current) pair.push(i);
  pair.sort((i, j) => cells[i].survivor - cells[j].survivor);
  if (current >= 0 && cells[current].a === a && cells[current].b === b) pair.unshift(current);
  if (pair.length === 0) return -1;
  return pair[claimPick(pair.map((i) => cells[i].measure))];
}
