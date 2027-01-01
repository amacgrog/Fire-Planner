// The dates a visitor sees (scripts/lib/build-info.js, scripts/lib/help/register.js): "Last updated" is the commit's date and nothing
// else, and the register of checks refuses a row without a date, a heading that names another day, and a to-do that is not there.
const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { longDate, updatedOn } = require('../scripts/lib/build-info');
const register = require('../scripts/lib/help/register');

const root = path.join(__dirname, '..');
assert.strictEqual(longDate('2027-01-01'), 'January 1, 2027');
assert.strictEqual(longDate('2026-12-31'), 'December 31, 2026');
if (fs.existsSync(path.join(root, '.git'))) {
  assert.strictEqual(updatedOn(), longDate(execFileSync('git', ['log', '-1', '--format=%cs'], { cwd: root, encoding: 'utf8' }).trim()));
}
// A copy without its own git, here inside another repository, has no date.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'build-info-'));
try {
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: tmp, stdio: 'ignore' });
  git('init');
  git('commit', '--allow-empty', '-m', 'x');
  const lib = path.join(tmp, 'copy', 'scripts', 'lib');
  fs.mkdirSync(lib, { recursive: true });
  fs.copyFileSync(path.join(root, 'scripts', 'lib', 'build-info.js'), path.join(lib, 'build-info.js'));
  assert.strictEqual(require(path.join(lib, 'build-info.js')).updatedOn(), null);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

const text = fs.readFileSync(path.join(root, 'docs', 'validation', 'README.md'), 'utf8').replace(/\r\n/g, '\n');
const plain = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'help', 'register.json'), 'utf8'));
const problems = (t, p = plain) => register.read(t, p).problems.join('\n');
const swap = (from, to) => { assert.ok(from.test(text), String(from)); return text.replace(from, to); };
assert.strictEqual(problems(text), '');
const flows = /^(\| Main page flows .*\|) 2026-12-25 \|$/m;
assert.match(problems(swap(flows, '$1')), /"Main page flows" has no date/);
assert.match(problems(swap(flows, '$1 2999-01-01 |')), /"Main page flows" has no date, or one in the future/);
assert.match(problems(swap(/\(\d{4}-\d\d-\d\d, US V/, '(2026-12-01, US V')), /the heading says 2026-12-01/);
assert.match(problems(text, { ...plain, todo: { ...plain.todo, 99: 'x' } }), /describes the to-do 99/);
const reg = { ...register.read(text, plain), problems: [] };
const some = register.todoSome(reg, '14,99', { escapeHtml: (s) => s });
assert.strictEqual(some.split('<li>').length, 2);
assert.ok(!some.includes('Who could do it'));
assert.deepStrictEqual(reg.problems, ['register-todo: the register has no to-do 99']);
console.log('build_info OK');
