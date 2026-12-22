// The charts' readout under a pointer: when a mouse or a finger shows and hides it, and where it sits

  // A browser sends mouse events after a tap; one this soon after a touch is not the mouse.
  const AFTER_TOUCH_MS = 1000;
  // How far down or up a finger has to go before a page scroll is its doing.
  const SCROLL_MOVE = 6;
  // The readout's own padding (both readouts are made with it).
  const PADDING = '8px 10px';

  // Calls show(point, touch) for a mouse move or one finger down or sliding (point: clientX, clientY), and hide() when the mouse
  // leaves, the finger lifts, the page scrolls under it or a second finger lands.
  export function wireReadout(canvas, { show, hide }) {
    let lastTouch = -Infinity;
    // The gesture under way: a finger reads the chart ('read'), or it scrolls the page or is one of several ('other') until all lift.
    let gesture = null;
    let startY = 0,
      lastY = 0;
    const mouse = (fn) => (e) => {
      if (performance.now() - lastTouch > AFTER_TOUCH_MS) fn(e);
    };
    canvas.addEventListener('mousemove', mouse((e) => show(e, false)));
    canvas.addEventListener('mouseleave', mouse(hide));
    const giveUp = () => {
      if (gesture !== 'read') return;
      gesture = 'other';
      hide();
    };
    const onTouch = (e) => {
      lastTouch = performance.now();
      if (e.touches.length > 1) giveUp();
      else if (e.type === 'touchstart') {
        gesture = 'read';
        startY = e.touches[0].clientY;
      }
      lastY = e.touches[0].clientY;
      if (gesture === 'read') show(e.touches[0], true);
    };
    const up = (e) => {
      lastTouch = performance.now();
      giveUp();
      if (e.touches.length === 0) gesture = null;
    };
    canvas.addEventListener('touchstart', onTouch, { passive: true });
    canvas.addEventListener('touchmove', onTouch, { passive: true });
    canvas.addEventListener('touchend', up);
    canvas.addEventListener('touchcancel', up);
    // Chrome sends no touchcancel when a passive touch turns into a page scroll, only fewer touchmoves.
    // A scroll under a still finger is the page's own (a line above the chart came or went), and the readout stays.
    document.addEventListener(
      'scroll',
      () => {
        if (Math.abs(lastY - startY) > SCROLL_MOVE) giveUp();
      },
      { passive: true },
    );
  }

  // Places a finger's readout against the chart's edge farther from it, wrapped (and set tighter) when the room between that edge
  // and the touched bar is too narrow, so it never covers the bar. All in the wrap's pixels: box is
  // { width, height, plotL, plotR, y, barL, barR }.
  export function placeTouchReadout(tip, { width, height, plotL, plotR, y, barL, barR }) {
    const onLeft = barL + barR < plotL + plotR,
      room = onLeft ? width - 4 - (barR + 6) : barL - 6 - 4,
      st = tip.style;
    st.boxSizing = 'border-box';
    st.width = 'max-content';
    st.maxWidth = 'none';
    st.whiteSpace = 'nowrap';
    st.fontSize = '.72rem';
    st.lineHeight = '1.55';
    st.padding = PADDING;
    st.left = '0px';
    if (tip.offsetWidth > room) {
      st.whiteSpace = 'normal';
      st.maxWidth = room + 'px';
      st.fontSize = '.66rem';
      st.lineHeight = '1.3';
      st.padding = '6px 7px';
      // A wide font wraps more lines: smaller steps until it ends inside the chart, down to a size still readable.
      for (const size of ['.63rem', '.6rem', '.57rem']) {
        if (tip.offsetHeight <= height) break;
        st.fontSize = size;
        st.lineHeight = '1.2';
      }
    }
    st.left = (onLeft ? width - 4 - tip.offsetWidth : 4) + 'px';
    st.top = Math.max(0, Math.min(y - 12, height - tip.offsetHeight - 2)) + 'px';
  }
  // Gives the mouse's readout back its own box after a touch changed it.
  export function resetReadoutBox(tip, maxWidth = '') {
    tip.style.whiteSpace = 'nowrap';
    tip.style.fontSize = '.72rem';
    tip.style.lineHeight = '1.55';
    tip.style.padding = PADDING;
    tip.style.boxSizing = '';
    tip.style.width = '';
    tip.style.maxWidth = maxWidth;
  }
