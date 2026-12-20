// Disclaimer link: shows the methodology card (revealCard) and flashes the limitations callout

import { revealCard } from './card-layout.js';

  export function wireDisclaimerLink() {
    document.getElementById('disclaimerLinkBtn').addEventListener('click', () => {
      revealCard('methodologyCard', { flash: false });
      const callout = document.getElementById('limitationsCallout');
      callout.classList.add('flash-highlight');
      setTimeout(() => callout.classList.remove('flash-highlight'), 2600);
    });
  }
