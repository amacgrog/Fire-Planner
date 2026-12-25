// Theme-aware chart colors

  export function isDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }
  export function chartAxisColor() {
    return isDarkTheme() ? '#c3d1dd' : '#4c5a6b';
  }
  export function chartGridColor() {
    return isDarkTheme() ? '#435c74' : '#d5e0ea';
  }
  // A line or mark drawn over bars: the page's ink, outlined in the card color so it reads on both the bars and the card.
  export function chartInkColor() {
    return isDarkTheme() ? '#e8eff5' : '#16263d';
  }
  export function chartHaloColor() {
    return isDarkTheme() ? '#31475c' : '#ffffff';
  }
  export function chartZeroLineColor() {
    return isDarkTheme() ? '#7f9ab2' : '#9dabba';
  }
  // The plan's line (ballpoint blue), the later or surviving line, the earlier line and the failed line, the same as --blue,
  // --cyan, --amber and --red in the stylesheet, for a canvas; an HTML swatch uses the variable.
  export function chartPlanColor() {
    return isDarkTheme() ? '#b9d0f7' : '#1f56a0';
  }
  export function chartGoodColor() {
    return isDarkTheme() ? '#8bd6b0' : '#2b7a50';
  }
  export function chartEarlyColor() {
    return isDarkTheme() ? '#f5b688' : '#c2622b';
  }
  export function chartBadColor() {
    return isDarkTheme() ? '#f9b0ac' : '#bf2f36';
  }
  // The Monte Carlo bands: a blue that shows on the card in each theme (the outer band lies under the inner one). The key's
  // swatches are --mc-inner and --mc-outer in the stylesheet.
  export function chartBandColor(alpha) {
    return isDarkTheme() ? `rgba(185,208,247,${alpha})` : `rgba(68,112,190,${alpha})`;
  }
