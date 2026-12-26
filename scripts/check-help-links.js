// Opens every outside link of the built help once and records in docs/help/links.json what happened, which the help shows beside its
// sources. Run by hand after `npm run build` (it needs the network): `node scripts/check-help-links.js`. It is never part of `npm test`.
const fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'dist', 'Help.html'), 'utf8');
const urls = [...new Set([...html.matchAll(/href="(https?:[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&').split('#')[0]))].sort();
const visit = (url) => new Promise((resolve) => execFile('curl', ['-sSL', '-m', '25', '-o', '/dev/null', '-w', '%{http_code} %{url_effective}', url], { encoding: 'utf8' }, (error, out) => {
  const [code, to] = out.trim().split(' ');
  // github.com answers from the proxy of a cloud session, not from the site, so its refusal says nothing about the link.
  const state = code === '200' ? 'ok' : code === '000' || /^https:\/\/github\.com\//.test(url) ? 'unreachable' : code === '404' || code === '410' ? 'gone' : 'refused';
  resolve([url, state, code, to]);
}));
(async () => {
  const queue = [...urls], found = [];
  await Promise.all(Array.from({ length: 12 }, async () => { while (queue.length) found.push(await visit(queue.shift())); }));
  found.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  for (const [url, state, code, to] of found) if (state !== 'ok' || to !== url) console.log(`${state} ${code} ${url}${to !== url ? ` -> ${to}` : ''}`);
  fs.writeFileSync(path.join(root, 'docs', 'help', 'links.json'), `${JSON.stringify({ tried: new Date().toISOString().slice(0, 10), links: Object.fromEntries(found.map(([url, state]) => [url, state])) }, null, 2)}\n`);
})();
