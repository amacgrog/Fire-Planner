// Theme-aware chart colors

  export function isDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }
  export function chartAxisColor() {
    return isDarkTheme() ? '#b0b1a2' : '#565b50';
  }
  export function chartGridColor() {
    return isDarkTheme() ? '#33352c' : '#d5e0ea';
  }
  // A line or mark drawn over bars: the page's ink, outlined in the card color so it reads on both the bars and the card.
  export function chartInkColor() {
    return isDarkTheme() ? '#edebdf' : '#1e201b';
  }
  export function chartHaloColor() {
    return isDarkTheme() ? '#20211c' : '#ffffff';
  }
  export function chartZeroLineColor() {
    return isDarkTheme() ? '#5a5c4f' : '#a9ad9d';
  }
  // The plan's line (ballpoint blue), the later or surviving line, the earlier line and the failed line, the same as --blue,
  // --cyan, --amber and --red in the stylesheet, for a canvas; an HTML swatch uses the variable.
  export function chartPlanColor() {
    return isDarkTheme() ? '#9dbbf0' : '#2450a4';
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
