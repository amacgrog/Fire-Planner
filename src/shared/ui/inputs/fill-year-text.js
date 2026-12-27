// Fills the [[token]] year figures in the page's text and info tips, once at start-up

import { CURRENT_YEAR } from '../../core/inputs/current-year.js';
import { assignYearValues, yearText } from '../../core/format/year-text.js';

  // `values`: the country's own tokens (text). `dollarYear`, the year today's dollars are in, is the clock's in both countries.
  export function fillYearText(values) {
    assignYearValues({ dollarYear: String(CURRENT_YEAR), ...values });
    document.querySelectorAll('[data-tip*="[["]').forEach((el) => {
      el.dataset.tip = yearText(el.dataset.tip);
    });
    const walker = document.createTreeWalker(document.body, 4 /* NodeFilter.SHOW_TEXT */);
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (node.parentNode.nodeName !== 'SCRIPT' && node.data.indexOf('[[') >= 0) node.data = yearText(node.data);
  }
