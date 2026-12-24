// Marks which way the year table can still scroll sideways, for its edge fade and the frozen column's shadow

  // `.more-right` while columns are cut off on the right, `.scrolled` once the table has moved under its frozen first column.
  // The observer covers a resized card, a card that comes on screen (the phone) and a column that appears or goes.
  export function wireTableScrollHint() {
    const box = document.getElementById('timelineTableScroll'),
      wrap = box.querySelector('.table-wrap');
    const sync = () => {
      // 1 px of slack: scrollLeft is fractional on a zoomed page and may stop short of the end.
      box.classList.toggle('more-right', wrap.scrollWidth - wrap.clientWidth - wrap.scrollLeft > 1);
      box.classList.toggle('scrolled', wrap.scrollLeft > 0);
    };
    wrap.addEventListener('scroll', sync, { passive: true });
    if (window.ResizeObserver) {
      const observer = new ResizeObserver(sync);
      observer.observe(wrap);
      observer.observe(wrap.querySelector('table'));
    }
    sync();
  }
