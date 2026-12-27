// The setup record of a new plan: which inputs its owner has not answered, and every change to it

import { SETUP_ITEMS } from '#country/core/seam-SETUP_ITEMS';
import { defaults } from '#country/core/seam-defaults';
import { LEFT_OUT_ITEMS } from './setup-common-items.js';

// s.setupRecord = { open, skipped, typical }: `open` the unanswered state keys, `skipped` the ids of the left-out items not yet added or
// answered "None", `typical` the keys filled with a typical amount. A plan from before the record has no such key: it counts as fully
// answered, and no function here changes it. The engine never reads the record.
export const isTracked = (s) => s.setupRecord != null;
const openTest = (s) => (key) => isTracked(s) && s.setupRecord.open.includes(key);

// Every key a new plan starts unanswered, in table order; the keys that follow another come last.
export function allOpenKeys() {
  return [...SETUP_ITEMS.flatMap((item) => item.keys), ...SETUP_ITEMS.map((item) => item.follow).filter((key) => key !== null)];
}
// Whether a box is unanswered. A key that only follows another (the US catch-up share) is in use, so it never is.
export const isOpenKey = (s, key) => openTest(s)(key) && SETUP_ITEMS.some((item) => item.keys.includes(key));

// The items the plan uses now that still need an answer: [] for a plan without a record.
export function neededItems(s) {
  if (!isTracked(s)) return [];
  const isOpen = openTest(s);
  return SETUP_ITEMS.filter((item) => item.applies(s, isOpen) && (!item.valid(s) || item.keys.some((key) => isOpen(key) && item.counts(s, key))));
}
export const isReady = (s) => neededItems(s).length === 0;

export function leftOutItems(s) {
  if (!isTracked(s)) return [];
  return LEFT_OUT_ITEMS.filter((item) => s.setupRecord.skipped.includes(item.id) && item.applies(s, openTest(s)));
}

const without = (list, gone) => list.filter((x) => !gone.includes(x));

// Whether an edit of `keys` settles a left-out item. A pension needs an amount for everyone it covers: the engine ignores the others'.
function settlesLeftOut(s, item, keys) {
  if (!item.keys.some((key) => keys.includes(key))) return false;
  if (item.id !== 'pension') return true;
  if (keys.includes('pensionCoverage') && s.pensionCoverage === 'none') return true;
  const covered = s.singlePerson ? ['A'] : { a: ['A'], b: ['B'], both: ['A', 'B'] }[s.pensionCoverage] || [];
  return covered.length > 0 && covered.every((p) => s['pensionYearly' + p] > 0);
}

// The person gave these keys their values (already written to `s`).
export function answerKeys(s, keys) {
  if (!isTracked(s)) return;
  const r = s.setupRecord;
  for (const { keys: [from], follow } of SETUP_ITEMS)
    if (follow !== null && keys.includes(from) && !keys.includes(follow) && r.open.includes(follow)) s[follow] = s[from];
  r.open = without(r.open, keys);
  r.typical = without(r.typical, keys);
  r.skipped = without(r.skipped, LEFT_OUT_ITEMS.filter((item) => settlesLeftOut(s, item, keys)).map((item) => item.id));
}

// "None" for an item: false, with nothing written, when it is not offered.
export function answerNone(s, id) {
  const item = [...SETUP_ITEMS, ...LEFT_OUT_ITEMS].find((i) => i.id === id);
  if (!isTracked(s) || !item || item.none === null) return false;
  for (const [key, value] of Object.entries(item.none)) s[key] = Array.isArray(value) ? [...value] : value;
  answerKeys(s, Object.keys(item.none));
  return true;
}

// null when the item has no typical amount, or before the couple question is answered (one person's is half).
export function typicalAmount(s, item) {
  if (item.typical === null || openTest(s)('singlePerson')) return null;
  return s.singlePerson ? item.typical / 2 : item.typical;
}
export function answerTypical(s, id) {
  const item = SETUP_ITEMS.find((i) => i.id === id),
    amount = isTracked(s) && item ? typicalAmount(s, item) : null;
  if (amount === null) return false;
  s[item.keys[0]] = amount;
  answerKeys(s, item.keys);
  s.setupRecord.typical.push(item.keys[0]);
  return true;
}

export function reopenKeys(s, keys) {
  if (!isTracked(s)) return;
  const r = s.setupRecord;
  r.open = allOpenKeys().filter((key) => r.open.includes(key) || keys.includes(key));
  r.typical = without(r.typical, keys);
}

// The answered retirement ages a rule moved since `before` = { retireAgeA, retireAgeB, ready } (without an age the person edited): on a plan
// that was not ready they are asked for again. Returns their keys, for the note.
export function settleMovedAges(s, before) {
  if (!isTracked(s)) return [];
  const moved = ['retireAgeA', 'retireAgeB'].filter((key) => Object.hasOwn(before, key) && !isOpenKey(s, key) && s[key] !== before[key]);
  if (!before.ready) reopenKeys(s, moved);
  return moved;
}

// A stored record as normalizeState keeps it: null when there is none (an old plan), and unanswered wherever it cannot be read.
export function normalizeSetupRecord(raw) {
  if (raw === undefined || raw === null) return null;
  const r = typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const known = (list, all, missing) => (Array.isArray(list) ? all.filter((x) => list.includes(x)) : missing);
  const keys = allOpenKeys(),
    ids = LEFT_OUT_ITEMS.map((item) => item.id),
    typical = SETUP_ITEMS.filter((item) => item.typical !== null).map((item) => item.keys[0]);
  // A list of nothing but unknown keys was not read either: with those dropped it would say that everything is answered.
  let open = known(r.open, keys, keys);
  if (open.length === 0 && r.open.length > 0) open = keys;
  return { open, skipped: known(r.skipped, ids, ids), typical: without(known(r.typical, typical, []), open) };
}

// After a load on a plan with a record: asks again for each key whose saved value in `raw` was not used as it was (missing, null, repaired by
// repairNumbers, which lists it in `problems`, or of the wrong kind), so the example's value or a silent 0 never counts as an answer.
export function reopenUnread(s, raw, problems) {
  if (!isTracked(s)) return;
  const repaired = new Set(problems.map((p) => p.key));
  const unread = (key) => {
    const was = raw[key],
      normal = defaults[key];
    if (was === undefined || was === null || repaired.has(key)) return true;
    if (typeof normal === 'number') return false;
    return Array.isArray(normal) ? !Array.isArray(was) : typeof was !== typeof normal || s[key] !== was;
  };
  reopenKeys(s, allOpenKeys().filter(unread));
}
