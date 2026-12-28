// The person's own plan while the example household is on screen

  // { real, history, mode, logScale } exactly while the example shows, else null: the UI's single "is this the example" test. `real` is the person's plan
  // and `history` the edit module's stash of its undo entries, `mode` and `logScale` how the results were shown; all put back by leaveExample. Imports nothing, so autosave can read it.
  export let exampleVisit = null;
  export function assignExampleVisit(v) {
    exampleVisit = v;
  }
  export const EXAMPLE_LOCK = 'This is the example. Go back to your plan first.';
