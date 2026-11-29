// The withdrawal timing setting's fraction of a year of growth a withdrawn dollar misses (and a deposited dollar earns)

  // withdrawalTiming 'end' (every draw leaves on December 31, after a full year of growth) is 0, 'mid' (spread evenly through the
  // year, close to a monthly engine; the US default) 0.5, 'start' (a January lump) 1. Anything else is 0, the engine's no-op reading:
  // normalizeState maps a junk value to the planner's default before an engine sees it.
  export function withdrawalTimingFraction(value) {
    if (value === 'mid') return 0.5;
    if (value === 'start') return 1;
    return 0;
  }
