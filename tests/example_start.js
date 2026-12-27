// Guard: a tests/*.js that launches a browser requires tests/helpers/example-start.js, or it opens on the blank first visit and
// measures a page with no results. A script about the real first visit goes on the EXCEPT list.
const fs = require('fs');
const path = require('path');

const EXCEPT = new Set([]);
const USES = /(chromium|firefox|webkit)\b[\s\S]*\.launch\(/;
const REQUIRES = /require\('\.\/helpers\/example-start(\.js)?'\)/;

const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.js')).sort();
const launch = files.filter((f) => f !== path.basename(__filename) && USES.test(fs.readFileSync(path.join(__dirname, f), 'utf8')));
const bad = launch.filter((f) => !EXCEPT.has(f) && !REQUIRES.test(fs.readFileSync(path.join(__dirname, f), 'utf8')));
const stale = [...EXCEPT].filter((f) => !launch.includes(f));
// The scan itself must still find the scripts.
if (launch.length < 50) bad.push(`(only ${launch.length} scripts found that launch a browser: the scan is broken)`);
if (bad.length || stale.length) {
  if (bad.length) console.error("example_start: add require('./helpers/example-start'); to: " + bad.join(', '));
  if (stale.length) console.error('example_start: on EXCEPT but launches no browser: ' + stale.join(', '));
  process.exit(1);
}
console.log(`example_start OK (${launch.length} browser scripts)`);
