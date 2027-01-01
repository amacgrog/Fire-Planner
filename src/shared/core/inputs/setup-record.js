// The setup record of a new plan: which inputs its owner has not answered, and every change to it

import { SETUP_ITEMS } from '#country/core/seam-SETUP_ITEMS';
import { defaults } from '#country/core/seam-defaults';
import { askedKey, savingOf, setTheirWay } from './saving-kind.js';
import { everPaid, LEFT_OUT_ITEMS } from './setup-common-items.js';

// A blank plan's age, the lowest one: a load lifts a retirement age to the age, so a higher one would change a retirement age typed first.
export const AGE_PLACEHOLDER = 18;

// s.setupRecord = { open, skipped, typical }: `open` the unanswered state keys, `skipped` the ids of the left-out items not yet added or
// answered "None", `typical` the keys filled with a typical amount. A plan from before the record has no such key: it counts as fully
// answered, and no function here changes it. The engine never reads the record.
export const isTracked = (s) => s.setupRecord != null;
const openTest = (s) => (key) => isTracked(s) && s.setupRecord.open.includes(key);

// Every key a new plan starts unanswered, in table order; the keys that follow another come last.
export function allOpenKeys() {
  return [...SETUP_ITEMS.flatMap((item) => item.keys), ...SETUP_ITEMS.map((item) => item.follow).filter((key) => key !== null)];
}
// Whether a box is unanswered. A key that only follows another (the US catch-up share) is in use, so it never is. Either box of a saving
// is unanswered with it.
export const isOpenKey = (s, key) => openTest(s)(askedKey(key)) && SETUP_ITEMS.some((item) => item.keys.includes(askedKey(key)));

// Whether everybody in the plan has stopped work and is paid nothing, now or later: no other retirement date would change a thing.
// Somebody with pay who tries "retire now" still has a date to compare. An unanswered pay or household is not yet known.
export function retiredWithoutPay(s) {
  if (isOpenKey(s, 'singlePerson')) return false;
  return (s.singlePerson ? ['A'] : ['A', 'B']).every((p) => s['retireAge' + p] <= s['age' + p] && !everPaid(p, s, (key) => isOpenKey(s, key)));
}

// The items the plan uses now that still need an answer: [] for a plan without a record.
export function neededItems(s) {
  if (!isTracked(s)) return [];
  const isOpen = openTest(s);
  return SETUP_ITEMS.filter((item) => item.applies(s, isOpen) && (!item.valid(s) || item.keys.some((key) => isOpen(key) && item.counts(s, key))));
}
// No item answered yet: the plan a first visit starts from, whatever else was changed on it.
export const nothingAnswered = (s) => isTracked(s) && s.setupRecord.open.length === allOpenKeys().length;
// Of a needed item: its keys still to give, or all of them when what is there cannot stand (an original mortgage below what is owed).
export function keysToGive(s, item) {
  const isOpen = openTest(s),
    open = item.keys.filter((key) => isOpen(key) && item.counts(s, key));
  return open.length > 0 ? open : item.keys;
}
export const isReady = (s) => neededItems(s).length === 0;
// An item's name on a list: with its partner in a couple's plan.
export const itemName = (s, item) => (item.id === 'pension' && pensionLeftOutFor(s) ? `Partner ${pensionLeftOutFor(s)}'s pension` : item.partner === null || s.singlePerson || openTest(s)('singlePerson') ? item.label : `${item.label}, Partner ${item.partner}`);

// The partner whose pension is left out while the plan pays the other one's; null when both are, or neither.
export function pensionLeftOutFor(s) {
  if (!isTracked(s) || s.singlePerson || !s.setupRecord.skipped.includes('pension')) return null;
  const paid = { a: ['A'], b: ['B'], both: ['A', 'B'] }[s.pensionCoverage]?.filter((p) => s['pensionYearly' + p] > 0) ?? [];
  return paid.length !== 1 ? null : paid[0] === 'A' ? 'B' : 'A';
}

export function leftOutItems(s) {
  if (!isTracked(s)) return [];
  return LEFT_OUT_ITEMS.filter((item) => s.setupRecord.skipped.includes(item.id) && item.applies(s, openTest(s)));
}

const without = (list, gone) => list.filter((x) => !gone.includes(x));

// What an edit of `keys` does to a left-out item: true settles it, false names it (again), null leaves it. The engine pays a pension only to
// the partners the coverage names (one person: always Partner A), so one with an amount nobody is covered for, or a cover with no amount, is
// not in the plan. `grew`: one person became a couple, whose pensions nobody has asked about.
function settlesLeftOut(s, item, keys, grew) {
  if (item.id !== 'pension') return item.keys.some((key) => keys.includes(key)) || null;
  if (!keys.includes('singlePerson') && !item.keys.some((key) => keys.includes(key))) return null;
  if (keys.includes('pensionCoverage') && s.pensionCoverage === 'none') return true;
  if (grew) return false;
  const covered = s.singlePerson ? ['A'] : { a: ['A'], b: ['B'], both: ['A', 'B'] }[s.pensionCoverage] || [];
  const has = (p) => s['pensionYearly' + p] > 0;
  if (covered.length > 0 && covered.every(has)) return true;
  return !s.singlePerson && (covered.length > 0 || ['A', 'B'].some(has)) ? false : null;
}
function nameLeftOut(s, ids) {
  s.setupRecord.skipped = LEFT_OUT_ITEMS.map((item) => item.id).filter((id) => s.setupRecord.skipped.includes(id) || ids.includes(id));
}

// One person became a couple or the other way round: a typical amount nobody has edited or confirmed takes the new household's size.
function resizeTypical(s) {
  for (const item of SETUP_ITEMS) {
    const [key] = item.keys;
    if (item.typical !== null && s.setupRecord.typical.includes(key) && !s.dismissedEstimates.includes(key)) s[key] = typicalAmount(s, item);
  }
}

// An answer still being entered (a loan with no amounts yet) leaves its question open, and so does one that another answer undoes (Partner
// A's age makes a loan one that already runs). On a plan that was ready it does not: a loan added later must not take the results away.
function settleFinished(s, keys, wasOpen, wasReady) {
  const r = s.setupRecord;
  for (const item of SETUP_ITEMS) {
    const [key] = item.keys;
    if (!item.finished(s)) {
      if (wasOpen.includes(key) || !wasReady) reopenKeys(s, [key]);
    } else if (r.open.includes(key) && item.recheck.some((k) => keys.includes(k)) && s[key].length > 0) r.open = without(r.open, [key]);
  }
}

// The retirement age of somebody without pay is not asked for: until it is given, the plan holds the age now, which is no paid work and no
// employer's health cover. When pay comes the question is back, resting where a new plan's does.
function restRetireAges(s, keys) {
  for (const p of ['A', 'B']) {
    const [age, retire] = ['age' + p, 'retireAge' + p];
    if (!isOpenKey(s, retire)) continue;
    if (!everPaid(p, s, openTest(s))) s[retire] = s[age];
    else if (keys.includes('income' + p) && s[retire] <= s[age]) s[retire] = Math.max(s[age], defaults[retire]);
  }
}

// The person gave these keys their values (already written to `s`).
export function answerKeys(s, given) {
  if (!isTracked(s)) return;
  const keys = given.map(askedKey);
  const r = s.setupRecord,
    wasOpen = r.open,
    wasReady = isReady(s),
    grew = keys.includes('singlePerson') && !r.open.includes('singlePerson') && !s.singlePerson;
  for (const { keys: [from], follow } of SETUP_ITEMS)
    if (follow !== null && keys.includes(from) && !keys.includes(follow) && r.open.includes(follow)) s[follow] = s[from];
  r.open = without(r.open, keys);
  r.typical = without(r.typical, keys);
  settleFinished(s, keys, wasOpen, wasReady);
  restRetireAges(s, keys);
  if (keys.includes('singlePerson')) resizeTypical(s);
  const idsWhere = (answer) => LEFT_OUT_ITEMS.filter((item) => settlesLeftOut(s, item, keys, grew) === answer).map((item) => item.id);
  r.skipped = without(r.skipped, idsWhere(true));
  nameLeftOut(s, idsWhere(false));
}

// "None" for an item: false, with nothing written, when it is not offered.
export function answerNone(s, id) {
  const item = [...SETUP_ITEMS, ...LEFT_OUT_ITEMS].find((i) => i.id === id);
  if (!isTracked(s) || !item || item.none === null) return false;
  // "None" for the partner nobody has answered for keeps the pension the plan pays.
  const other = id === 'pension' ? pensionLeftOutFor(s) : null;
  if (other !== null) {
    s.pensionCoverage = other === 'A' ? 'b' : 'a';
    answerKeys(s, ['pensionCoverage']);
    return true;
  }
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
  s.dismissedEstimates = s.dismissedEstimates.filter((key) => key !== item.keys[0]);
  return true;
}

// A rough amount from the plan's own answers (the item's `estimate`), marked "Estimated" as a typical one is; null while there is none to offer.
export function estimateFor(s, item) {
  const e = item.estimate?.(s) ?? null;
  return e === null || e.needs.some((key) => isOpenKey(s, key)) ? null : e;
}
// `given`: an estimate worked out from something the plan does not hold (a last pay), in place of the item's own.
export function answerEstimate(s, id, given = null) {
  const item = SETUP_ITEMS.find((i) => i.id === id),
    e = given ?? estimateFor(s, item);
  if (e === null) return false;
  Object.assign(s, e.set);
  const [key] = item.keys;
  s.dismissedEstimates = s.dismissedEstimates.filter((k) => k !== key);
  if (!isTracked(s)) return true;
  answerKeys(s, [key]);
  s.setupRecord.typical.push(key);
  return true;
}

// The usual start age of a benefit whose amount is given and whose start age is not: null for somebody that old already (they have
// started, or know when they will) or whose age is not known.
export function usualAgeFor(s, item) {
  if (!item.usualAge) return null;
  const [amount, start] = item.keys,
    own = 'age' + item.partner;
  return !isOpenKey(s, amount) && s[amount] > 0 && isOpenKey(s, start) && !isOpenKey(s, own) && s[own] < item.usualAge.age ? item.usualAge.age : null;
}
export function answerUsualAge(s, id) {
  const item = SETUP_ITEMS.find((i) => i.id === id),
    age = isTracked(s) && item ? usualAgeFor(s, item) : null;
  if (age === null) return false;
  s[item.keys[1]] = age;
  answerKeys(s, [item.keys[1]]);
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
    typical = SETUP_ITEMS.filter((item) => item.typical !== null || item.estimate !== null).map((item) => item.keys[0]);
  // A list of nothing but unknown keys was not read either: with those dropped it would say that everything is answered.
  let open = known(r.open, keys, keys);
  if (open.length === 0 && r.open.length > 0) open = keys;
  return { open, skipped: known(r.skipped, ids, ids), typical: without(known(r.typical, typical, []), open) };
}

// After a load on a plan with a record: asks again for each key whose saved value in `raw` was not used as it was (missing, null, repaired by
// repairNumbers, which lists it in `problems`, or of the wrong kind), so the example's value or a silent 0 never counts as an answer. A
// left-out item is named again for the same reason.
export function reopenUnread(s, raw, problems) {
  if (!isTracked(s)) return;
  const repaired = new Set(problems.map((p) => p.key));
  const unread = (key) => {
    // A saving is read where its other box was in use; a way of setting it that cannot be read is not an answer.
    const way = savingOf(key);
    if (way !== null && raw[way.mode] !== undefined && raw[way.mode] !== s[way.mode]) return true;
    if (way !== null && setTheirWay(s, way)) return raw[way.key] === undefined || raw[way.key] === null || repaired.has(way.key);
    const was = raw[key],
      normal = defaults[key];
    if (was === undefined || was === null || repaired.has(key)) return true;
    if (typeof normal === 'number') return false;
    if (Array.isArray(normal) ? !Array.isArray(was) : typeof was !== typeof normal || s[key] !== was) return true;
    const item = [...SETUP_ITEMS, ...LEFT_OUT_ITEMS].find((i) => i.keys.includes(key));
    return item !== undefined && !item.reads(was, key);
  };
  reopenKeys(s, allOpenKeys().filter(unread));
  nameLeftOut(s, LEFT_OUT_ITEMS.filter((item) => item.keys.some(unread)).map((item) => item.id));
  // An unread age loaded as the example's, which lifted the retirement age with it: back to the blank plan's age and the age as typed.
  for (const p of ['A', 'B'])
    if (unread('age' + p)) {
      s['age' + p] = AGE_PLACEHOLDER;
      if (!unread('retireAge' + p)) s['retireAge' + p] = Math.max(AGE_PLACEHOLDER, Number(raw['retireAge' + p]));
    }
  // A plan saved before nobody without pay was asked for the retirement age may hold the example's there.
  restRetireAges(s, []);
}
