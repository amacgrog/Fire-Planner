// The held move preview's snapshot (the real settings while a move is previewed)

  // { real, label, history } exactly while a move is previewed, else null: the UI's single "is a move previewed" test. `history` is
  // the edit module's stash (stashHistory) of the history before the preview, which Keep and Revert restore.
  // Imports nothing, so autosave can read it with no cycle.
  export let movePreview = null;
  export function assignMovePreview(p) {
    movePreview = p;
  }
