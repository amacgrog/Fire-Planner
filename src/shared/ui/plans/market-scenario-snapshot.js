// The market scenario's revert snapshot (the real settings while a scenario is on)

  // Non-null exactly while a market scenario is on: the UI's single "is a scenario on" test
  // (never read state.marketScenario for that). Imports nothing, so autosave can read it with no cycle.
  export let scenarioSnapshot = null;
  export function assignScenarioSnapshot(s) {
    scenarioSnapshot = s;
  }
  // The edit module's stash (stashHistory) of the history before Run, which Revert restores; null while no scenario is on.
  export let scenarioHistory = null;
  export function assignScenarioHistory(h) {
    scenarioHistory = h;
  }
