// Field names and the undo labels of a sidebar field edit ("Annual household spending: $60,000 → $72,000")

import { moneyText } from '../../core/format/money-text.js';
import { ownName } from '../../core/format/partner-text.js';
import { state } from '../../core/store.js';
import { FIELDS } from '#country/ui/seam-FIELDS';

  // mainLabelText() pulls only a label's direct text nodes, skipping the nested <small> help blurb, checkbox and "Estimated"
  // badge child elements, and falls back to the full text if a label has no plain leading text node. The field search matches
  // against it, so what is searched is exactly what is shown as a field's name.
  export function mainLabelText(label) {
    let text = '';
    label.childNodes.forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE) text += n.textContent;
      // A label's last word and its info button are wrapped together in a no-wrap span: that word is still part of the
      // field's name, the button text is not.
      else if (n.classList && n.classList.contains('info-nw'))
        n.childNodes.forEach((c) => {
          if (c.nodeType === Node.TEXT_NODE) text += c.textContent;
        });
    });
    text = text.trim();
    return text || label.textContent.trim();
  }
  // Breadcrumb = the outermost <details class="group"> a field lives under (walking all the way up, not just the nearest: a
  // field inside the nested "Spending changes" sub-group should still show "Household spending").
  export function groupBreadcrumb(fieldEl) {
    let topGroup = null,
      g = fieldEl.parentElement ? fieldEl.parentElement.closest('details.group') : null;
    while (g) {
      topGroup = g;
      g = g.parentElement ? g.parentElement.closest('details.group') : null;
    }
    if (!topGroup) return '';
    const titleEl = topGroup.querySelector(':scope > summary .group-title');
    return titleEl ? titleEl.textContent.trim() : topGroup.querySelector(':scope > summary').textContent.trim();
  }

  // load-time: creates an empty Map (the per-key name cache); reads nothing
  const nameCache = new Map();

  // The housing sub-blocks that repeat a field name (the mortgage on the home owned and the one on the home to buy)
  const SUB_NAMES = { ownerFields: 'home you own', buyLaterFields: 'home to buy' };

  function baseName(id) {
    const el = document.getElementById(id);
    if (!el) return id;
    const own = document.querySelector(`label[for="${id}"]`);
    if (own) return mainLabelText(own);
    const aria = el.getAttribute('aria-label');
    if (aria) return aria;
    const wrap = el.closest('.field, .range-field');
    const inner = wrap && wrap.querySelector('label');
    return inner ? mainLabelText(inner) : id;
  }
  // A group title without any trailing parenthetical (no group title has one today).
  function crumbName(crumb) {
    return crumb.replace(/\s*\([^()]*\)\s*$/, '') || crumb;
  }
  // As a one-person plan says it: "Your income", not "Partner A income".
  export const fieldName = (id) => ownName(fullName(id), state.singlePerson);
  function fullName(id) {
    if (nameCache.has(id)) return nameCache.get(id);
    const base = baseName(id);
    const clash = FIELDS.filter((f) => f.key !== id && baseName(f.key) === base);
    let name = base;
    if (clash.length) {
      const el = document.getElementById(id);
      const crumb = el ? groupBreadcrumb(el) : '';
      name = crumb ? `${base}, ${crumbName(crumb)}` : base;
      const still = clash.some((f) => {
        const o = document.getElementById(f.key);
        const oc = o ? groupBreadcrumb(o) : '';
        return (oc ? `${base}, ${crumbName(oc)}` : base) === name;
      });
      const side = /[AB]$/.exec(id);
      if (still && side && FIELDS.some((f) => f.key === id.slice(0, -1) + (side[0] === 'A' ? 'B' : 'A'))) {
        name = `${base}, Partner ${side[0]}`;
      } else if (still) {
        // The same name in one group (the loan of the home owned and the loan of the home to buy): the housing sub-block names it.
        const sub = el && el.closest('.tenure-fields');
        if (sub && SUB_NAMES[sub.id]) name = `${base}, ${SUB_NAMES[sub.id]}`;
      }
    }
    nameCache.set(id, name);
    return name;
  }

  export function fieldValueText(field, v) {
    if (field.out) return field.out(v);
    const el = document.getElementById(field.key);
    if (el && el.classList.contains('money')) return moneyText(v);
    if (field.type === 'bool') return v ? 'on' : 'off';
    if (el && el.tagName === 'SELECT') {
      const opt = Array.from(el.options).find((o) => o.value === String(v));
      return opt ? opt.textContent.trim() : String(v);
    }
    return String(v);
  }
  export function fieldEditLabel(field) {
    return (before, after) => {
      const from = fieldValueText(field, before[field.key]), to = fieldValueText(field, after[field.key]);
      // Equal shown values (a clamp changed another field, or only a dismissal was spliced): the name alone.
      return from === to ? fieldName(field.key) : `${fieldName(field.key)}: ${from} → ${to}`;
    };
  }
  // The label of a list-row box edit ("Expense 2 · Travel, Annual amount: $0 → $12,000"). The field's name and a select's option
  // texts are read when it is called (the row may be redrawn before the entry closes); the row's title is the row as it was before
  // the edit. A row a folded-in direct write removed gives the row title and the field name: the label never throws.
  export function listEditLabel(spec, i, f, el) {
    const own = el.id ? document.querySelector(`label[for="${el.id}"]`) : null,
      name = own ? mainLabelText(own) : typeof f.label === 'string' ? f.label : f.key,
      opts = f.kind === 'select' && el.tagName === 'SELECT' ? new Map(Array.from(el.options).map((o) => [o.value, o.textContent.trim()])) : null;
    const show = (v) => {
      if (f.kind === 'money') return moneyText(v);
      if (f.kind === 'check') return v ? 'on' : 'off';
      if (f.kind === 'select') {
        const key = v === undefined ? '' : String(v);
        return opts && opts.has(key) ? opts.get(key) : String(v);
      }
      if (f.kind === 'text') return v ? String(v) : '(none)';
      return v === undefined ? '(blank)' : String(v);
    };
    return (before, after) => {
      const was = before[spec.key] && before[spec.key][i],
        now = after[spec.key] && after[spec.key][i];
      if (!was || !now) return `${spec.rowTitle(i, null)}, ${name}`;
      const rowName = typeof was.name === 'string' ? was.name.trim() : '',
        head = rowName !== '' && f.key !== 'name' ? `${spec.rowTitle(i, was)} · ${rowName}` : spec.rowTitle(i, was);
      const from = show(was[f.key]), to = show(now[f.key]);
      return from === to ? `${head}, ${name}` : `${head}, ${name}: ${from} → ${to}`;
    };
  }
  // The label of a button-group edit: the values are shown as the text of the button each value selects.
  export function choiceEditLabel(name, key, idByValue) {
    const show = (v) => {
      const btn = document.getElementById(idByValue[String(v)]);
      return btn ? btn.textContent.trim() : String(v);
    };
    return (before, after) => {
      const from = show(before[key]), to = show(after[key]);
      return from === to ? name : `${name}: ${from} → ${to}`;
    };
  }
