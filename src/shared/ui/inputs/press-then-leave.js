// Keeps a press on a button from moving the button away: the box being typed in is left when the click lands, not when the press begins

  // Leaving a box can show a row or a note above the button being pressed. The browser leaves the box as the press begins, so by the time
  // the finger or the mouse is up the button has moved from under it and the click falls on nothing. So the press keeps the box, and the
  // click, which has found its button by then, leaves it first: the box's `change` still runs before the button's own listener.
  export function pressThenLeave(root) {
    const pressed = (e) => {
      const btn = e.target.closest('button'),
        active = document.activeElement;
      return btn !== null && active !== btn && root.contains(active) && active.matches('input') ? btn : null;
    };
    root.addEventListener('mousedown', (e) => {
      if (pressed(e) !== null) e.preventDefault();
    });
    root.addEventListener('click', (e) => pressed(e)?.focus({ preventScroll: true }), true);
  }
