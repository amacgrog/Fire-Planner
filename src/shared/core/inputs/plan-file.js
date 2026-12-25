// Reads the text of a plan file: which saved plans it holds, or why it is not one

  // Keys only one country's plans have.
  const COUNTRY_KEYS = { us: ['ssMonthlyA', 'filingStatus', 'trad401kA'], canada: ['cppMonthlyA', 'oasMonthlyA', 'province'] };
  const COUNTRY_NAMES = { us: 'US', canada: 'Canadian' };

  // { plans: [{ name, savedAt, state }] } or { error } (a sentence for the person). A plan is an object, or its `state`, with at least
  // one of the planner's own input names; the other country's plans are named as such.
  export function readPlanFile(text, defaults) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { error: 'That file is not a plan: it is not a file this planner exported (.json).' };
    }
    const here = Object.hasOwn(defaults, 'cppMonthlyA') ? 'canada' : 'us',
      other = here === 'us' ? 'canada' : 'us',
      items = Array.isArray(parsed?.scenarios) ? parsed.scenarios : [parsed],
      plans = [];
    let foreign = false;
    for (const item of items) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const state = item.state && typeof item.state === 'object' && !Array.isArray(item.state) ? item.state : item;
      const has = (keys) => keys.some((k) => Object.hasOwn(state, k));
      if (has(COUNTRY_KEYS[other]) && !has(COUNTRY_KEYS[here])) {
        foreign = true;
        continue;
      }
      if (!has(Object.keys(defaults))) continue;
      plans.push({ name: String(item.name ?? '').trim().slice(0, 60) || 'Imported scenario', savedAt: typeof item.savedAt === 'string' ? item.savedAt : null, state });
    }
    if (plans.length) return { plans };
    return { error: foreign ? `That file is a ${COUNTRY_NAMES[other]} plan. Open it in the ${COUNTRY_NAMES[other]} planner.` : 'That file holds no FIRE Planner plan.' };
  }
