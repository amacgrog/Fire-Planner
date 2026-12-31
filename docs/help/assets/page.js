// The help in the browser: shows the page a link names, searches every page, and switches light and dark. Without it the file is one long page.
(() => {
  const root = document.documentElement, $ = (id) => document.getElementById(id);
  root.classList.add('js');
  const articles = [...document.querySelectorAll('article')], byId = new Map(articles.map((a) => [a.id, a]));
  const nav = $('nav'), menu = $('menuBtn'), box = $('q'), results = $('results'), title = document.title;

  const dark = (on) => {
    if (on) root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    $('themeBtn').textContent = on ? 'Light' : 'Dark';
  };
  dark(matchMedia('(prefers-color-scheme: dark)').matches);
  $('themeBtn').addEventListener('click', () => dark(!root.hasAttribute('data-theme')));

  const openMenu = (on) => {
    nav.classList.toggle('open', on);
    menu.setAttribute('aria-expanded', String(on));
  };
  menu.addEventListener('click', () => { openMenu(!nav.classList.contains('open')); scrollTo(0, 0); });

  function show() {
    let hash = '';
    try { hash = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken link opens the index */ }
    if (hash === 'content') return;
    const target = $(hash), page = byId.get(hash.split('/')[0]) ?? byId.get('index');
    const missing = hash && !byId.has(hash.split('/')[0]);
    results.hidden = true;
    for (const a of articles) a.classList.toggle('on', a === page);
    const name = page.querySelector('h1').textContent;
    document.title = page.id === 'index' ? title : `${name} — ${title}`;
    for (const a of nav.querySelectorAll('a')) {
      const here = a.getAttribute('href') === `#${page.id}`;
      if (here) { a.setAttribute('aria-current', 'page'); a.closest('details').open = true; } else a.removeAttribute('aria-current');
    }
    openMenu(false);
    for (const h of document.querySelectorAll('.hit')) h.classList.remove('hit');
    if (target && target !== page) {
      for (let d = target.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
      target.classList.add('hit');
      target.scrollIntoView();
    } else {
      scrollTo(0, 0);
      if (hash) page.querySelector('h1').focus({ preventScroll: true });
    }
    if (missing) box.placeholder = 'That page is not here: search for it';
  }
  addEventListener('hashchange', show);
  // A link to the place already open changes no hash: go there all the same.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') === location.hash) { box.value = ''; show(); }
    else if (a) box.value = '';
  });

  // The index: one entry per heading or term, made on the first search from the text already in the page.
  let index = null;
  function build() {
    index = [];
    for (const a of articles) {
      if (a.id === 'index') continue;
      const pageTitle = a.querySelector('h1').textContent;
      let entry = { page: pageTitle, head: pageTitle, to: a.id, text: '', main: true };
      index.push(entry);
      const walk = (n) => {
        for (const c of n.children) {
          if (/^(H1|SCRIPT)$/.test(c.tagName) || c.matches('.crumb,.related')) continue;
          const id = c.id || (/^H[2-4]$/.test(c.tagName) && c.parentElement.id) || '';
          if (/^(H[2-4]|DT)$/.test(c.tagName)) {
            entry = { page: pageTitle, head: c.textContent.trim(), to: id || entry.to, text: '', term: a.id === 'glossary' };
            index.push(entry);
          } else if (c.children.length && /^(DIV|SECTION|DETAILS|DL|DD)$/.test(c.tagName)) walk(c);
          else entry.text += ' ' + c.textContent;
        }
      };
      walk(a);
    }
    // The popular questions: each leads to its page, under that page's summary.
    for (const a of document.querySelectorAll('.ask a')) {
      const to = a.getAttribute('href').slice(1), page = byId.get(to.split('/')[0]);
      index.push({ page: page.querySelector('h1').textContent, head: a.textContent, to, text: page.querySelector('.lead')?.textContent ?? '' });
    }
    for (const e of index) { e.h = plain(e.head); e.t = plain(e.text); e.p = plain(e.page); }
  }
  // 401(k), 72(t) and the like are one word, typed with or without the brackets, a space or a plural s; so is “back up”. Losing a job is a layoff.
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/\b(401|403|457|72) ?\(?([kbt])(?:\)?s)?(?![a-z0-9])\)?/g, '$1$2').replace(/\bback up\b/g, 'backup').replace(/\b(?:lost|lose|losing) (?:my|your|a) job\b/g, 'layoff').replace(/[^a-z0-9%$.]+/g, ' ').replace(/\.(?= |$)/g, '').trim();

  // Words that say nothing about the subject of a question.
  const FILLER = new Set('a about add am an and are arent as at back be been by can cant could couldnt did didnt do does doesnt dont enter for from get go going had has have how hows i id if ill im in into is isnt it its ive many me much my of on or our should so that the their them there this to up want was we what whats when wheres where which who whos why will with wont would you your'.split(' '));
  // What people type, and the words these pages use for it.
  const SAME = {
    spouse: 'partner', wife: 'partner|spouse', husband: 'partner|spouse', married: 'couple', partner: 'spouse',
    kid: 'child|children', child: 'children', children: 'child', baby: 'child|children', college: '529|resp', tuition: 'college', university: 'college', school: 'college',
    quit: 'retire|stop working|layoff', resign: 'retire|stop working', fired: 'layoff', job: 'work', sabbatical: 'career break', salary: 'pay|wages', wage: 'pay',
    house: 'home', crash: 'bad market', recession: 'crash|bad market', die: 'dies|death', dead: 'death', widow: 'survivor|widowed', inheritance: 'inherited',
    relocate: 'moving', downsize: 'move|smaller', downsizing: 'move|smaller', rental: 'rent', landlord: 'rent', vehicle: 'car', car: 'vehicle', ss: 'social security', obamacare: 'aca|marketplace',
    backup: 'save|export', download: 'export|save', money: 'savings', disappeared: 'gone', bug: 'error', bequest: 'heirs', rmds: 'rmd', reset: 'start over',
    laptop: 'computer', tablet: 'computer', device: 'computer', pc: 'computer', transfer: 'move', send: 'move', copy: 'move',
  };
  const safe = (w) => w.replace(/[.$%]/g, '\\$&');
  // A word as typed also finds longer words that start with it, and its other forms: move finds moving, penalties finds penalty.
  function forms(w) {
    if (!/^[a-z]{4,}$/.test(w)) return safe(w);
    if (/(ies|y)$/.test(w)) return `${w}|${w.replace(/(ies|y)$/, '')}(?:y|ies|ied|ying)\\b`;
    const stem = w.replace(/(ing|ed|es|e|s)$/, '');
    return stem.length < 3 ? w : `${w}|${stem}(?:|e|s|es|ed|ing)\\b`;
  }
  const singular = (w) => (SAME[w] ? w : w.replace(/s$/, ''));
  // One matcher per word: the word itself, the words that mean the same, and how much it says (a rare word more than a common one).
  function matcher(w) {
    const same = SAME[singular(w)];
    const m = { w, own: new RegExp(`(?:^| )(?:${forms(w)})`), same: same && new RegExp(`(?:^| )(?:${same})\\b`), mark: same ? `${forms(w)}|(?:${same})\\b` : forms(w) };
    m.at = index.map((e) => (m.own.test(e.h) ? 12 : m.same?.test(e.h) ? 9 : m.own.test(e.p) ? 4 : m.own.test(e.t) ? 2 : m.same?.test(e.p) ? 3 : m.same?.test(e.t) ? 1.5 : 0));
    const n = m.at.filter(Boolean).length;
    m.weight = n && Math.log(1 + index.length / n) / 2;
    return m;
  }
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function snippet(e, known) {
    const text = e.text.replace(/\s+/g, ' ').trim();
    const mark = known.map((m) => m.mark.replace(/^(\d+)([a-z])$/, '$1\\(?$2\\)?')).join('|');
    const at = Math.max(0, (text.match(new RegExp(`\\b(?:${mark})`, 'i'))?.index ?? 0) - 50);
    const cut = text.slice(at, at + 170);
    return `${at ? '… ' : ''}${esc(cut)}${at + 170 < text.length ? ' …' : ''}`.replace(new RegExp(`\\b(?:${mark})`, 'gi'), '<mark>$&</mark>');
  }
  function search() {
    const phrase = plain(box.value);
    if (phrase.length < 2) { if (!results.hidden) show(); return; }
    if (!index) build();
    const typed = [...new Set(phrase.split(' '))], telling = typed.filter((w) => !FILLER.has(w));
    const words = (telling.length ? telling : typed).map(matcher), known = words.filter((m) => m.weight), unknown = words.filter((m) => !m.weight);
    const all = known.reduce((s, m) => s + m.weight, 0);
    // A page without some of the words may still be the answer: it counts by the share it has, and needs at least half.
    let full = false;
    const ranked = known.length ? index.map((e, i) => {
      const has = known.filter((m) => m.at[i]), share = has.reduce((s, m) => s + m.weight, 0) / all;
      if (share < 0.5) return [0, e];
      if (has.length === known.length) full = true;
      let s = has.reduce((t, m) => t + m.at[i] * m.weight, 0);
      if (`${e.h} `.startsWith(`${phrase} `) || `${e.h} `.startsWith(`${phrase}s `)) s += 25;
      if (e.t.includes(phrase)) s += 3;
      return [(s + (e.main ? 6 : 0) + (e.term ? 5 : 0)) * share * share, e];
    }).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]) : [];
    const seen = new Set(), found = ranked.filter(([, e]) => !seen.has(e.to) && seen.add(e.to)).slice(0, 25);
    const note = !found.length ? 'Try other words, or look in the <a href="#glossary">glossary</a> or the <a href="#index">contents</a>.'
      : unknown.length ? `These pages don't mention ${unknown.map((m) => `“${esc(m.w)}”`).join(' or ')}. This is what matches the rest.`
        : full ? '' : 'No page has all of these words. These come closest.';
    for (const a of articles) a.classList.remove('on');
    results.hidden = false;
    results.innerHTML = `<h1>${found.length ? 'Search results' : 'Nothing found'}</h1>${note && `<p>${note}</p>`}${found.length ? `<ol>${found.map(([, e]) => `<li><a href="#${e.to}">${esc(e.head)}</a>${e.main ? '' : ` <span class="where">in ${esc(e.page)}</span>`}<br>${snippet(e, known)}</li>`).join('')}</ol>` : ''}`;
    scrollTo(0, 0);
  }
  box.addEventListener('input', search);
  box.form.addEventListener('submit', (e) => {
    e.preventDefault();
    search();
    box.blur();
  });
  show();
})();
