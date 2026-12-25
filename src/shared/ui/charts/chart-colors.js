// Theme-aware chart colors

  export function isDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }
  export function chartAxisColor() {
    return isDarkTheme() ? '#a7b4c2' : '#4c5a6b';
  }
  export function chartGridColor() {
    return isDarkTheme() ? '#2a3a4f' : '#d5e0ea';
  }
  // A line or mark drawn over bars: the page's ink, outlined in the card color so it reads on both the bars and the card.
  export function chartInkColor() {
    return isDarkTheme() ? '#e4ebf2' : '#16263d';
  }
  export function chartHaloColor() {
    return isDarkTheme() ? '#182435' : '#ffffff';
  }
  export function chartZeroLineColor() {
    return isDarkTheme() ? '#52657c' : '#9dabba';
  }
  // The plan's line (ballpoint blue), the later or surviving line, the earlier line and the failed line, the same as --blue,
  // --cyan, --amber and --red in the stylesheet, for a canvas; an HTML swatch uses the variable.
  export function chartPlanColor() {
    return isDarkTheme() ? '#9dbbf0' : '#1f56a0';
  }
  export function chartGoodColor() {
    return isDarkTheme() ? '#6fc596' : '#2b7a50';
  }
  export function chartEarlyColor() {
    return isDarkTheme() ? '#ea9a63' : '#c2622b';
  }
  export function chartBadColor() {
    return isDarkTheme() ? '#f08a86' : '#bf2f36';
  }
