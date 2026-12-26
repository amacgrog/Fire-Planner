// Theme-aware chart colors

  export function isDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }
  export function chartAxisColor() {
    return isDarkTheme() ? '#98a49e' : '#475551';
  }
  export function chartGridColor() {
    return isDarkTheme() ? '#26302b' : '#c8d0cb';
  }
  // A line or mark drawn over bars: the page's ink, outlined in the card color so it reads on both the bars and the card.
  export function chartInkColor() {
    return isDarkTheme() ? '#dce2de' : '#1d2a27';
  }
  export function chartHaloColor() {
    return isDarkTheme() ? '#181f1c' : '#e4e8e4';
  }
  export function chartZeroLineColor() {
    return isDarkTheme() ? '#5a6862' : '#7c8a84';
  }
  // The plan's line (the ink), the later or surviving line, the earlier line and the failed line, the same as --plan,
  // --cyan, --amber and --red in the stylesheet, for a canvas; an HTML swatch uses the variable.
  export function chartPlanColor() {
    return isDarkTheme() ? '#dce2de' : '#1d2a27';
  }
  export function chartGoodColor() {
    return isDarkTheme() ? '#7cc29a' : '#226343';
  }
  export function chartEarlyColor() {
    return isDarkTheme() ? '#dd9c6b' : '#a8501c';
  }
  export function chartBadColor() {
    return isDarkTheme() ? '#e08d88' : '#a32a30';
  }
  // The Monte Carlo bands: a green that shows on the card in each theme (the outer band lies under the inner one). The key's
  // swatches are --mc-inner and --mc-outer in the stylesheet.
  export function chartBandColor(alpha) {
    return isDarkTheme() ? `rgba(141,189,180,${alpha})` : `rgba(38,90,78,${alpha})`;
  }
