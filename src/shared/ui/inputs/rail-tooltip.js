// The input rail's tooltip: a section's name and the state line of each of its groups

import { cardLayoutSummary } from '../layout/card-layout.js';

  // One shared element (#railTooltip, role="tooltip"), built when it shows (never in a render), placed to the right of the
  // item and named by the item's aria-describedby while it shows. Shown on a mouse or pen pointer entering an item and on
  // keyboard focus (:focus-visible); hidden on leave, blur, a click on the rail, a window scroll and Esc (which does nothing
  // else: it never closes the panel). Not on touch and not at 820 px and under (the phone's grid shows every name). Never
  // the native title, which shows on neither keyboard focus nor touch.
  let shownFor = null;
  function tipEl() {
    return document.getElementById('railTooltip');
  }
  function hideTip() {
    const tip = tipEl();
    if (tip) tip.hidden = true;
    if (shownFor) shownFor.removeAttribute('aria-describedby');
    shownFor = null;
  }
  function showTip(btn) {
    const tip = tipEl();
    if (!tip || window.innerWidth <= 820) return;
    const key = btn.dataset.cat;
    const head = document.createElement('b');
    head.textContent = btn.getAttribute('aria-label') || key;
    const lines = [head];
    // The Layout item: one line, "2 hidden, 1 pinned", "Custom layout" or "Default layout".
    if (key === 'layout') {
      const line = document.createElement('span');
      line.textContent = cardLayoutSummary();
      lines.push(line);
    }
    document.querySelectorAll(`#categoryFields > details.group[data-cat="${key}"]`).forEach((g) => {
      const title = g.querySelector(':scope > summary .group-title')?.textContent.trim() || '';
      const st = g.querySelector(':scope > summary .group-state')?.textContent.trim() || '';
      const line = document.createElement('span');
      line.textContent = st ? `${title}: ${st}` : title;
      lines.push(line);
    });
    tip.replaceChildren(...lines);
    tip.hidden = false;
    const rail = document.getElementById('categoryRail').getBoundingClientRect(),
      r = btn.getBoundingClientRect(),
      h = tip.offsetHeight;
    tip.style.left = Math.round(rail.right + 8) + 'px';
    tip.style.top = Math.round(Math.max(4, Math.min(r.top, window.innerHeight - h - 4))) + 'px';
    if (shownFor && shownFor !== btn) shownFor.removeAttribute('aria-describedby');
    btn.setAttribute('aria-describedby', 'railTooltip');
    shownFor = btn;
  }
  export function wireRailTooltip() {
    const rail = document.getElementById('categoryRail');
    if (!rail || !tipEl()) return;
    rail.addEventListener('pointerover', (e) => {
      const btn = e.target.closest('button[data-cat]');
      if (!btn || e.pointerType === 'touch' || btn === shownFor) return;
      showTip(btn);
    });
    rail.addEventListener('pointerout', (e) => {
      const btn = e.target.closest('button[data-cat]');
      if (btn && !btn.contains(e.relatedTarget)) hideTip();
    });
    rail.addEventListener('focusin', (e) => {
      const btn = e.target.closest('button[data-cat]');
      if (btn && btn.matches(':focus-visible')) showTip(btn);
    });
    rail.addEventListener('focusout', hideTip);
    rail.addEventListener('click', hideTip);
    window.addEventListener('scroll', () => { if (shownFor) hideTip(); }, { passive: true });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && shownFor) hideTip();
    });
  }
