// Explore, the phone's results menu: a full-screen grid of tiles for the goals, "Fill these in next", the result cards and Layout

  // The screen itself (#exploreScreen, phoneScreen 'explore', its history entry, its back button and its focus) is
  // mobile-view.js's; this module fills #exploreTiles and acts on a tile. Every listener here acts only while isPhone()
  // (phone-only.js): showPhoneScreen dispatches phone-screen-change above 820 px too. Called once from main.js, right after
  // wirePhoneInputs(). The tiles come in the next step of the Explore work; for now there is nothing to wire.
  export function wireExplore() {}
