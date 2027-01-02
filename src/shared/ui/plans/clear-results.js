// Empties every result on the page, for a plan that has stopped being complete

  // Elements whose whole content is a result; the next full render writes each again. Cards with results of their own (the searches, the
  // guidance, the verdict) clear them on the event `plan-unfinished`, which clearResults() sends.
  const RESULTS = [
    '#planVerdictRetire', '#retireAssets', '#retireAssetsSub', '#retireNW', '#lastsTo', '#lastsSub', '#bondLadder', '#bondLadderSub',
    '#dashHistSuccess', '#dashHistSuccessSub', '#unusualAssumptionsList', '#cliffPlanSummary', '#cliffPlanGuardrailNote',
    '#spendingTotalNote', '#premiumByAge', '#premiumByAgeNote', '#premiumByAgeNone', '#payoffHint', '#buyPayoffHint', '#bondStartNote', '#bridgeShortNote', '#bondSplitNote', '#bondBuyYearsOut',
    '#bondNowTradPctReadout', '#bondNowRothPctReadout', '#bondNowTaxablePctReadout',
    '#guidanceMoreBtn', '#fireNumber', '#fireNumberBasis', '#fireNumberFunded', '#fiNumber', '#fiNumberBasis', '#fiNumberFunded', '#fiRetireAge',
    '#projectionRows', '#chartTitle', '#chartLegend', '#viewCaption', '#sankeySvg', '#sankeyAgeMin', '#sankeyAgeMax', '#sankeyAgeOut',
    '#scenarioCompareRows', '#overlayLegend', '#printReport',
  ];

  export function clearResults() {
    for (const el of document.querySelectorAll(RESULTS.join(','))) el.textContent = '';
    for (const canvas of document.querySelectorAll('.content canvas')) canvas.width = canvas.width; // empties it
    window.fireProjection = null;
    window.fireProjectionRows = null;
    document.dispatchEvent(new CustomEvent('plan-unfinished'));
  }
