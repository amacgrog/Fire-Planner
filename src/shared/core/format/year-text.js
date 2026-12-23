// Year-dependent page text: [[token]] replacement, the dollar-year caption and the "figures not updated yet" note

import { CURRENT_YEAR } from '../inputs/current-year.js';

  // The markup and the list-field tips write a yearly figure as [[name]] (`[[taxYear]]`, `[[annualAdditions]]`), so the copy
  // follows the figures the plan uses. The country's year-text wiring sets the values once at start-up, before anything reads
  // the text; an unknown name is left as it is, so a typo shows.
  let yearValues = {};
  export function assignYearValues(next) {
    yearValues = next;
  }
  export function yearText(s) {
    return s && s.indexOf('[[') >= 0 ? s.replace(/\[\[(\w+)\]\]/g, (whole, name) => (Object.hasOwn(yearValues, name) ? yearValues[name] : whole)) : s;
  }
  // '' when the tables hold the clock's year. Otherwise the plan is worked out with another year's figures, and the page says which.
  export function tableYearNote(tableYear, clockYear = CURRENT_YEAR) {
    return tableYear === clockYear ? '' : ` Tax figures are ${tableYear}'s: this version has none for ${clockYear}.`;
  }
  // The caption under the chart.
  export function dollarCaption(mode, tableYear, clockYear = CURRENT_YEAR) {
    return (
      (mode === 'real' ? `Values shown in inflation-adjusted ${clockYear} dollars.` : 'Future nominal dollars; expenses rise with inflation each year.') +
      tableYearNote(tableYear, clockYear)
    );
  }
