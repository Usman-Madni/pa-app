// Ticks pressed outside Butler (24 Dec, app version 15): Complete on an alarm (its pop-up or full screen) or a widget's
// circle. Android writes the tick down at once. The open Butler takes the waiting ones and ticks them with its own code;
// while the hidden page is at them they're only shown as done, until what it saved has been read; never both, so a
// repeating task gets one next copy. With no connection the hidden page doesn't call it failed (Android tries again).
// A tick in Butler's first seconds waits for the reading instead of being refused. And the Java that does its part.
const fs = require('fs');
const path = require('path');
const { loadApp, tick, check, done } = require('./helpers');

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/140.0 Mobile Safari/537.36 ButlerAndroid/15';
const d = new Date();
const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const data = () => ({ app: 'PA App', version: 2, saveToken: 't', savedAt: new Date().toISOString(), savedFrom: 'Laptop', data: {
  tasks: [
    { id: 'plain', title: 'Call the plumber', due: today, priority: 'low', done: false, updated: 5 },
    { id: 'weekly', title: 'Water the plants', due: today, priority: 'low', done: false, updated: 5, repeat: { freq: 'weekly', interval: 1 } },
    { id: 'gas', title: 'Flat', due: today, priority: 'low', done: false, updated: 5, utility: 'u1' },
  ], notes: [], events: [], utilities: [{ id: 'u1', type: 'Gas', name: 'Flat', updated: 5 }] } });
function drive(content, slow = 0) {
  const g = { content, saved: [], reads: 0, down: false };
  const reply = (status, j) => ({ ok: status < 300, status, json: async () => JSON.parse(JSON.stringify(j)) });
  g.fetch = async (url, o = {}) => {
    const m = (o.method || 'GET').toUpperCase();
    if (g.down) throw new TypeError('no connection');
    if (slow) await tick(slow);
    const p = String(url).replace('https://graph.microsoft.com/v1.0', '').split('?')[0];
    if (p === '/me/drive/special/approot') return reply(200, { id: 'root', name: 'PA App' });
    if (p.endsWith('/children')) return reply(200, { value: [{ id: 'F1', name: 'pa-app-data.json', eTag: '"v1"', file: {} }] });
    if (p === '/me/drive/items/F1/content' && m === 'GET') { g.reads++; return reply(200, g.content); }
    if (m === 'PUT') { if (p === '/me/drive/items/F1/content') { g.content = JSON.parse(o.body); g.saved.push(g.content); } return reply(200, { id: 'F1', eTag: '"v2"' }); }
    return reply(404, { error: { message: 'no' } });
  };
  return g;
}
const signedIn = (w) => w.localStorage.setItem('dev_odAuth', JSON.stringify({ access: 'od', exp: Date.now() + 3600e3, refresh: 'odr', native: true, got: 1 }));
// Android's side: what's written down, whether the hidden page is at it, and the last ones it ticked.
const android = (ids = []) => {
  const a = { ids: [...ids], running: false, done: [], doneAt: 0, taken: [], news: null };
  a.plug = {
    update: async () => {}, fullScreen: async () => ({ allowed: true }), overlay: async () => ({ allowed: true }),
    addListener: (n, f) => { if (n === 'ticks') a.news = f; },
    ticks: async () => ({ ids: [...a.ids], running: a.running, done: a.done, doneAt: a.doneAt }),
    takeTicks: async () => { const got = a.running ? [] : a.ids.splice(0); a.taken.push(...got); return { ids: got }; },
  };
  return a;
};
const phone = (g, a) => loadApp({ fsa: false, ua: UA, fetch: g.fetch, before: (w) => {
  signedIn(w);
  const none = { addListener: () => {}, checkPermissions: async () => ({ display: 'granted' }), getPending: async () => ({ notifications: [] }), schedule: async () => {}, cancel: async () => {}, createChannel: async () => {}, getLaunchUrl: async () => null };
  w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: none, App: none, CapacitorShareTarget: none, ButlerWidgets: a.plug } };
} });

(async () => {
  // --- Butler opens with ticks waiting ---
  const g = drive(data());
  const a = android(['plain', 'weekly']);
  const app = phone(g, a);
  await tick(400);
  const T = (id) => app.PA.DB.tasks.find((t) => t.id === id);
  const copies = () => app.PA.DB.tasks.filter((t) => t.title === 'Water the plants' && !t.done).length;
  check(T('plain').done && T('weekly').done && copies() === 1 && a.taken.join() === 'plain,weekly', 'opening Butler: it takes the waiting ticks and ticks them, a repeating one getting one next copy');
  check(/Ticked: Call the plumber, Water the plants/.test(app.doc.querySelector('#toasts').textContent), 'and says which');
  await tick(2400);
  check(g.saved.length && g.saved.at(-1).data.tasks.find((t) => t.id === 'plain').done, 'saved to OneDrive');

  // --- Pressed while Butler is open ---
  const id = app.PA.addTask({ title: 'Buy milk', due: today }).id;
  app.win.eval('changed')('tasks');
  a.ids.push(id);
  a.news();
  await tick(30);
  check(T(id).done && !a.ids.length, 'pressed on an alarm over the open Butler: ticked at once');
  a.ids.push('gas');
  a.news();
  await tick(30);
  check(!T('gas').done && app.doc.querySelector('#modal form[data-form="done-date"]'), 'one that asks something (a bill) opens "Mark done" instead');
  app.win.eval('closeDonePrompt')();

  // --- The hidden page is at it: shown as done, not ticked twice, then read ---
  const id2 = app.PA.addTask({ title: 'Post the letter', due: today, repeat: { freq: 'daily', interval: 1 } }).id;
  app.win.eval('changed')('tasks');
  await tick(2300);
  app.win.eval('setView')('tasks');
  check(/Post the letter/.test(app.doc.querySelector('#main').textContent), '(a task on the list)');
  a.ids = [id2];
  a.running = true;
  a.news();
  await tick(30);
  check(!T(id2).done && !/Post the letter/.test(app.doc.querySelector('#main').textContent) && a.taken.indexOf(id2) < 0, 'the hidden page is ticking it: off the list at once, and Butler doesn\'t tick it too');
  const file = JSON.parse(JSON.stringify(g.content));
  Object.assign(file.data.tasks.find((t) => t.id === id2), { done: true, updated: Date.now() + 1000 });
  g.content = file;
  const reads = g.reads;
  Object.assign(a, { ids: [], running: false, done: [id2], doneAt: Date.now() });
  a.news();
  await tick(10);
  check(!/Post the letter/.test(app.doc.querySelector('#main').textContent), 'saved by the hidden page: it doesn\'t come back while Butler reads');
  await tick(150);
  check(g.reads === reads + 1 && T(id2).done && !app.win.eval('Native').waiting.size, 'Butler reads the latest by itself, however lately it last did, and has it done');
  check(!app.errors.length, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  app.close();

  // --- Shown as done before the latest is even read ---
  const g2 = drive(data(), 120);
  const a2 = android(['plain']);
  const app2 = loadApp({ fsa: false, ua: UA, fetch: g2.fetch, storage: { dev_roData: JSON.stringify(data().data), dev_view: '"tasks"' }, before: (w) => { signedIn(w); w.Capacitor = { isNativePlatform: () => true, Plugins: { ButlerWidgets: a2.plug } }; } });
  await tick(60);
  check(app2.PA.state.readOnly && !/Call the plumber/.test(app2.doc.querySelector('#main').textContent) && !a2.taken.length, 'Butler just opened, still reading: already off the list, nothing taken yet');
  const box = app2.doc.querySelector('#main [data-action="toggle-task"][data-id="weekly"]');
  box.click();
  check(/Reading the latest first/.test(app2.doc.querySelector('#toasts').textContent) && !/Read-only on this device/.test(app2.doc.querySelector('#toasts').textContent), 'a tick pressed in Butler then isn\'t refused');
  await tick(1400);
  check(app2.PA.DB.tasks.find((t) => t.id === 'plain').done && app2.doc.querySelector('#modal form[data-form="done-date"]'), 'read: the waiting tick is done, and the pressed one asks when');
  app2.close();

  // --- The hidden page with no connection: not failed, so Android tries again ---
  const log = [];
  const g3 = drive(data());
  g3.down = true;
  const hid = loadApp({ fsa: false, ua: `${UA} ButlerHidden`, fetch: g3.fetch, query: '?widgets&tick=plain', before: (w) => { signedIn(w); w.ButlerHidden = { update: () => {}, done: () => log.push('done'), ticked: (x) => log.push(`ticked ${x}`), failed: (x) => log.push(`failed ${x}`), post: () => {} }; } });
  await tick(500);
  check(log.join() === 'done', `no connection: neither ticked nor failed (${log.join()})`);
  hid.close();

  // --- An older app: nothing of this is asked ---
  const a4 = android(['plain']);
  const old = loadApp({ fsa: false, ua: UA.replace('/15', '/14'), fetch: drive(data()).fetch, before: (w) => { signedIn(w); w.Capacitor = { isNativePlatform: () => true, Plugins: { ButlerWidgets: a4.plug } }; } });
  await tick(300);
  check(!a4.taken.length && !old.PA.DB.tasks.find((t) => t.id === 'plain').done, 'an older app keeps its own way');
  old.close();

  // --- The Android side ---
  const J = (f) => fs.readFileSync(path.join(__dirname, '..', 'android-app', 'native', f), 'utf8').replace(/\/\/.*$/gm, '');
  const svc = J('AlarmService.java');
  check(/TickActivity\.note\(this, ringing\.optString\("task"/.test(svc) && !/startActivity\((t|new)/.test(svc) && (svc.match(/startActivity\(/g) || []).length === 1, 'Complete writes the tick down in the alarm itself, with no screen in between');
  check(/if \(x == null \|\| !x\.optBoolean\("ask"\)\) return null;/.test(svc) && /t == null \? action\(c, COMPLETE, code\) : PendingIntent\.getActivity\(c, code, t/.test(svc) && /completeButton\(this, 7304\)/.test(svc) && /AlarmService\.askScreen\(this\)[\s\S]*startActivity\(ask\)/.test(J('AlarmActivity.java')), 'one that asks something opens Butler straight from the button, on the pop-up and the full screen');
  const act = J('TickActivity.java');
  check(/getBooleanExtra\(ALARM, false\)[\s\S]*AlarmService\.STOP/.test(act) && act.indexOf('Widgets.addTick(c, id, title)') < act.indexOf('HiddenTick.schedule(c)') && /static void note[\s\S]*Widgets\.refreshAll\(c\)/.test(act), 'written down first, then shown, then handed over; the alarm stops');
  const hidden = J('HiddenTick.java');
  check(/SDK_INT >= 31\) b\.setExpedited\(true\)/.test(hidden) && !/setExpedited[\s\S]{0,80}setMinimumLatency/.test(hidden), 'asked for straight away');
  check((hidden.match(/synchronized \(HiddenTick\.class\)/g) || []).length === 2 && /if \(running\) return got;/.test(hidden) && /s\.cancel\(TICK\)/.test(hidden), 'taken by Butler or by the hidden page, never both');
  check(/tries >= TRIES[\s\S]*couldNot/.test(hidden) && /later\(this, tries \* 20000L\)/.test(hidden), 'no answer: kept and tried again before saying it couldn\'t');
  check(/public void ticks\(/.test(J('WidgetsPlugin.java')) && /public void takeTicks\(/.test(J('WidgetsPlugin.java')) && /notifyListeners\("ticks"/.test(J('WidgetsPlugin.java')), 'the open Butler is told, and can ask and take');
  done();
})();
