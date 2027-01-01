'use strict';
// The date a visitor sees as "Last updated": that of the commit the files are built from. Not the clock (a repeated deploy would look
// like an update, and two builds of one commit would differ), and not limited to src/: CI checks out one commit, where a path-limited
// `git log` answers with that commit whatever it changed. Null where there is no git (a downloaded ZIP): the sentence is then left out.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// '2027-01-01' -> 'January 1, 2027'
const longDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });

function updatedOn() {
  const root = fs.realpathSync(path.join(__dirname, '..', '..'));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    // A copy unpacked inside another repository has no date of its own: git would answer with that repository's.
    if (fs.realpathSync(git('rev-parse', '--show-toplevel')) !== root) return null;
    const iso = git('log', '-1', '--format=%cs');
    return /^\d{4}-\d\d-\d\d$/.test(iso) ? longDate(iso) : null;
  } catch {
    return null;
  }
}

module.exports = { longDate, updatedOn };
