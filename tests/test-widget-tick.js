// Ticking on a widget (Android app round 8, 1 Dec). Each task row has a tick circle. Pressed, Android opens Butler's
// own page with no screen and able to edit (?widgets&tick=<ids>, HiddenTick); with the latest read and editing
// allowed it ticks each as done today with the app's own code (Series.tick: a repeating one's next copy), saves to
// OneDrive, says which it ticked, and only then hands over the new rows. A task that asks something when ticked
// (a bill, rent, a log entry, a new expiry: tickAsks) is marked ask on its row, and the widget opens Butler to tick it
// there (?tick= : "Mark done", then what it asks). Signed out, nothing changes and Android hears it couldn't.
// To Do is never touched by the hidden page.
const fs = require('fs');
const path = require('path');
const { loadApp, tick, check, done } = require('./helpers');

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/140.0 Mobile Safari/537.36 ButlerAndroid/8 ButlerHidden';
const p2 = (x) => String(x).padStart(2, '0');
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; })();

function fakeOneDrive(content) {
  const g = { calls: [], saved: [] };
  const reply = (status, j) => ({ ok: status < 300, status, json: async () => JSON.parse(JSON.stringify(j)) });
  g.fetch = async (url, opts = {}) => {
    const method = (opts.method || 'GET').toUpperCase();
    g.calls.push(`${method} ${url}`);
    if (url.startsWith('https://login.microsoftonline.com/')) return reply(400, { error: 'invalid_request' });
    const p = url.replace('https://graph.microsoft.com/v1.0', '').split('?')[0];
    if (p === '/me/drive/special/approot') return reply(200, { id: 'root', name: 'PA App' });
    if (p === '/me/drive/special/approot/children') return reply(200, { value: [{ id: 'F1', name: 'pa-app-data.json', eTag: '"v1"', file: {} }] });
    if (p === '/me/drive/items/F1/content' && method === 'GET') return reply(200, content);
    if (method === 'PUT') { if (p === '/me/drive/items/F1/content') g.saved.push(JSON.parse(opts.body)); return reply(200, { id: 'F1', eTag: '"v2"' }); }
    return reply(404, { error: { message: 'not here' } });
  };
  return g;
}
const file = () => ({
  app: 'PA App', version: 2, saveToken: 't0', savedAt: new Date().toISOString(), savedFrom: 'Laptop',
  data: {
    tasks: [
      { id: 'plain', title: 'Call the plumber', due: today, priority: 'low', done: false, updated: 5 },
      { id: 'weekly', title: 'Water the plants', due: today, priority: 'low', done: false, updated: 5, repeat: { freq: 'weekly', interval: 1 } },
      { id: 'gas', title: 'Flat', due: today, priority: 'low', done: false, updated: 5, utility: 'u1' },
    ],
    notes: [], events: [], utilities: [{ id: 'u1', type: 'Gas', name: 'Flat', updated: 5 }],
  },
});
const signedIn = () => ({ dev_odAuth: JSON.stringify({ access: 'od', exp: Date.now() + 3600e3, refresh: 'odr', native: true, got: 1 }) });
const bridge = (w, log) => {
  w.ButlerHidden = {
    update: (json) => log.order.push('rows') && log.sent.push(JSON.parse(json)),
    done: () => { log.done++; },
    ticked: (ids) => log.order.push(`ticked ${ids}`),
    failed: (lines) => log.order.push(`failed ${lines}`),
    post: () => {},
  };
};

(async () => {
  // --- Signed in: ticked, saved, then the rows ---
  const log = { sent: [], done: 0, order: [] };
  const g = fakeOneDrive(file());
  const app = loadApp({ fsa: false, ua: UA, fetch: g.fetch, storage: signedIn(), query: '?widgets&tick=plain,weekly,gas', before: (w) => bridge(w, log) });
  await tick(1500);
  const saved = g.saved.at(-1);
  const st = (id) => saved && saved.data.tasks.find((t) => t.id === id);
  check(log.done === 1 && saved, 'it saves to OneDrive and says done');
  check(st('plain')?.done && st('weekly')?.done, 'the tasks pressed are ticked in the saved file');
  const next = saved && saved.data.tasks.find((t) => !t.done && t.title === 'Water the plants');
  check(next && next.id !== 'weekly', 'a repeating one gets its next copy, as when ticked in the app');
  check(st('gas') && !st('gas').done, 'one that asks something when ticked (a bill) isn\'t ticked unseen');
  check(log.order[0] === 'ticked plain,weekly' && /^failed gas\tFlat/.test(log.order[1]) && log.order[2] === 'rows', `Android hears which were ticked and which weren't, then gets the rows (${log.order.join(' | ')})`);
  const rows = log.sent[0].myDay.filter((r) => !r.h);
  check(!rows.some((r) => r.id === 'plain') && rows.some((r) => r.id === 'gas'), 'the new rows no longer have the ticked one');
  check(!g.calls.some((c) => /todo/i.test(c)), 'To Do isn\'t touched by the hidden page');
  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  app.close();

  // --- The rows say which ask something ---
  check(rows.find((r) => r.id === 'gas')?.ask === true && log.sent[0].myDay.filter((r) => !r.h && r.id).every((r) => r.id === 'gas' || r.ask === false), 'a row says when ticking it asks something (ask), the rest don\'t');
  check(Object.values(log.sent[0].lists).every((l) => l.rows.every((r) => typeof r.ask === 'boolean')), 'One list\'s rows say so too');

  // --- Signed out: nothing changes, Android hears it couldn't ---
  const log2 = { sent: [], done: 0, order: [] };
  const g2 = fakeOneDrive(file());
  const app2 = loadApp({ fsa: false, ua: UA, fetch: g2.fetch, storage: {}, query: '?widgets&tick=plain', before: (w) => bridge(w, log2) });
  await tick(400);
  check(log2.done === 1 && !g2.saved.length && log2.order.length === 1 && /^failed plain/.test(log2.order[0]), 'signed out: nothing saved, and Android hears it couldn\'t tick it');
  app2.close();

  // --- The read-only refresh never ticks ---
  const log3 = { sent: [], done: 0, order: [] };
  const g3 = fakeOneDrive(file());
  const app3 = loadApp({ fsa: false, ua: UA, fetch: g3.fetch, storage: signedIn(), query: '?readonly&widgets&tick=plain', before: (w) => bridge(w, log3) });
  await tick(600);
  check(!g3.saved.length && /^failed plain/.test(log3.order[0]), '?readonly: nothing is ticked or saved');
  app3.close();

  // --- In the app: ?tick= asks "Mark done", then what it asks ---
  const g4 = fakeOneDrive(file());
  const app4 = loadApp({ fsa: false, fetch: g4.fetch, storage: signedIn() });
  await tick(600);
  const N = app4.win.eval('Native');
  N.openLink('app.butler.home://open?tick=gas');
  await tick(50);
  check(app4.doc.querySelector('#modal form[data-form="done-date"]'), 'the widget\'s tick on a bill task opens Butler at "Mark done"');
  app4.doc.querySelector('#modal [data-action="done-quick"][data-when="today"]').click();
  await tick(20);
  check(app4.doc.querySelector('#modal form[data-form="asset-bill"]'), 'and then asks what the bill came to, as ticking it in the app does');
  app4.close();

  // --- The Android side ---
  const dir = path.join(__dirname, '..', 'android-app');
  const rd = (...p) => fs.readFileSync(path.join(dir, ...p), 'utf8');
  const javaAll = ['TickActivity.java', 'HiddenTick.java', 'WidgetService.java', 'Widgets.java'].map((f) => rd('native', f).replace(/\/\/.*$/gm, '')).join('\n');
  check(!/\bsort|Comparator|compareTo|java\.util\.Calendar|\bCalendar\.|GregorianCalendar|getTime\(|overdue|isLate|todayPlan|done\s*=\s*true/.test(javaAll), 'the Java never decides anything about a task (no sorting, dates or ticking of its own)');
  check(/optBoolean\("ask"\)/.test(rd('native', 'WidgetService.java')) && /"ask"/.test(rd('native', 'TickActivity.java')) && /open\?tick=/.test(rd('native', 'TickActivity.java')), 'a row marked ask opens Butler to tick it there');
  check(/PA%20App\.html\?widgets"/.test(rd('native', 'HiddenTick.java')) && /"&tick="/.test(rd('native', 'HiddenTick.java')) && /extends HiddenRefresh/.test(rd('native', 'HiddenTick.java')), 'other ticks go to Butler\'s page able to edit (?widgets&tick=)');
  check(/public void ticked\(String ids\)/.test(rd('native', 'HiddenRefresh.java')) && /public void failed\(String lines\)/.test(rd('native', 'HiddenRefresh.java')), 'and it listens for ticked and failed');
  const man = rd('native', 'manifest-widgets.xml');
  check(/\.TickActivity"[^>]*exported="false"/.test(man) && /android:host="tick"/.test(man) && /\.HiddenTick"[^>]*BIND_JOB_SERVICE/.test(man), 'both are in the manifest (the tick step not open to other apps)');
  check(/@\+id\/row_tick/.test(rd('res', 'layout', 'widget_row.xml')) && fs.existsSync(path.join(dir, 'res', 'drawable', 'ic_widget_ticked.xml')), 'each row has its tick circle');
  check(Number((rd('capacitor.config.json').match(/ButlerAndroid\/(\d+)"/) || [])[1]) >= 8, 'the app says it\'s version 8');
  done();
})();
