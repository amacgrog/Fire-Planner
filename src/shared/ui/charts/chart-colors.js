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
