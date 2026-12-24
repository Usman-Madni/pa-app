// The version Settings shows (VERSION) changes with every push that changes the app, so "which Butler is this?" always has
// an answer: a PA App.html that differs from what's online needs a version of its own.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { APP_FILE, check, done } = require('./helpers');

const of = (html) => (html.match(/^const VERSION = '([^']+)';/m) || [])[1];
const here = fs.readFileSync(APP_FILE, 'utf8');
check(/^\d{1,2} [A-Z][a-z]{2} \d{4}( \(\d+\))?$/.test(of(here) || ''), `the version is a day, and which one that day (${of(here)})`);
let online = null;
try { online = execFileSync('git', ['show', 'origin/master:PA App.html'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* no git here, or nothing pushed yet */ }
if (online != null) check(online === here || of(online) !== of(here), 'changed since the last push: it has a version of its own');
done();
