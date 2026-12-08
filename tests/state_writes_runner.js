// The UI runner's state-writes rule, without a browser: a script that wrote state outside applyEdit fails even with exit code 0.
const assert = require('assert');
const { verdict } = require('./ui_scripts.js');

let n = 0;
const check = (got, want, name) => { assert.strictEqual(got, want, name); n++; };

check(verdict({ code: 0, writes: {} }).ok, true, 'clean pass');
const w = verdict({ code: 0, writes: { spending: 1 } });
check(w.ok, false, 'a write fails');
check(w.reason.includes('spending'), true, 'the reason names the key');
check(verdict({ code: 1, writes: {} }).ok, false, 'a failing exit code fails');
const k = verdict({ code: null, signal: 'SIGKILL', writes: {} });
check(k.ok, false, 'a killed run fails');
check(k.reason.includes('SIGKILL'), true, 'the reason names the signal');
check(verdict({ code: 0, writes: null }).ok, false, 'a missing report fails');
console.log(`state_writes_runner: ${n} checks passed`);
