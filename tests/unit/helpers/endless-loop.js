// Drains a step generator, failing instead of hanging when a scan inside it never ends. A bisection stuck on one shift asks its
// Map of known shifts for the same key for ever and yields nothing, so counting the generator's steps would never see it:
// Map.prototype.has is watched while the generator runs, and LIMIT calls in a row on one map with one key throw.
const LIMIT = 10000;

export function drainWatched(gen) {
  const has = Map.prototype.has;
  let map = null,
    key,
    n = 0;
  Map.prototype.has = function (k) {
    if (this === map && Object.is(k, key)) {
      if (++n > LIMIT) throw new Error(`endless loop: shift ${k} looked up ${LIMIT} times in a row`);
    } else {
      map = this;
      key = k;
      n = 0;
    }
    return has.call(this, k);
  };
  try {
    let r = gen.next();
    while (!r.done) r = gen.next();
    return r.value;
  } finally {
    Map.prototype.has = has;
  }
}
