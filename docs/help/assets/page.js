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
    for (const e of index) { e.h = plain(e.head); e.t = plain(e.text); e.p = plain(e.page); }
  }
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9%$.]+/g, ' ').trim();
  function score(e, words, phrase) {
    let s = 0;
    for (const w of words) {
      const at = new RegExp(`(^| )${w.replace(/[.$%]/g, '\\$&')}`);
      if (at.test(e.h)) s += 12;
      else if (at.test(e.p)) s += 4;
      else if (at.test(e.t)) s += 2;
      else return 0;
    }
    if (e.h === phrase || e.h.startsWith(`${phrase} `)) s += 25;
    if (e.t.includes(phrase)) s += 3;
    return s + (e.main ? 6 : 0) + (e.term ? 5 : 0);
  }
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function snippet(e, words) {
    const text = e.text.replace(/\s+/g, ' ').trim(), low = text.toLowerCase();
    const at = Math.max(0, Math.min(...words.map((w) => low.indexOf(w)).filter((i) => i >= 0).concat(low.length)) - 50);
    const from = at >= low.length - 50 ? 0 : at, cut = text.slice(from, from + 170);
    return `${from ? '… ' : ''}${esc(cut)}${from + 170 < text.length ? ' …' : ''}`.replace(new RegExp(`\\b(${words.map((w) => w.replace(/[.$%]/g, '\\$&')).join('|')})`, 'gi'), '<mark>$1</mark>');
  }
  function search() {
    const phrase = plain(box.value);
    if (phrase.length < 2) { if (!results.hidden) show(); return; }
    if (!index) build();
    const words = phrase.split(' ');
    const found = index.map((e) => [score(e, words, phrase), e]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, 25);
    for (const a of articles) a.classList.remove('on');
    results.hidden = false;
    results.innerHTML = `<h1>${found.length ? 'Search results' : 'Nothing found'}</h1>${found.length ? `<ol>${found.map(([, e]) => `<li><a href="#${e.to}">${esc(e.head)}</a>${e.main ? '' : ` <span class="where">in ${esc(e.page)}</span>`}<br>${snippet(e, words)}</li>`).join('')}</ol>` : `<p>No page has all of these words. Try fewer words, or look in the <a href="#glossary">glossary</a> or the <a href="#index">contents</a>.</p>`}`;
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
