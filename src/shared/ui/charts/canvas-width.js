// The width a chart's canvas is drawn at

  // In device pixels: the shown width, at least 600 so labels keep their room on a small screen (the drawing is then squeezed
  // to fit). In a dashboard column the chart is narrow by choice and beside other cards: drawn at its own width, unsqueezed.
  export function canvasWidth(canvas, dpr) {
    return Math.max(canvas.closest('.card-col') ? 300 : 600, canvas.getBoundingClientRect().width * dpr);
  }
