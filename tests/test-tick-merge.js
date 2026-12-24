// A tick is never lost (24 Dec). A Butler still showing an older copy (in the phone's background, or open on the laptop)
// marks a due reminder as gone off; that mark used to make its copy the newer one and undo a tick made elsewhere. Now
// only your changes count as newer, whether a task is done comes from the side that ticked or unticked it last (tickAt),
// Butler's own changes never beat yours, ticks are looked for before reminders, and Settings shows what became of each.
const { loadApp, fakeFile, tick, check, done } = require('./helpers');

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/140.0 Mobile Safari/537.36 ButlerAndroid/15';
const p2 = (n) => String(n).padStart(2, '0');
const stamp = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const copy = (x) => JSON.parse(JSON.stringify(x));
const MIN = 60000;
const now = Date.now();
const rung = stamp(now - MIN); // a reminder whose time has just come
const task = (o = {}) => ({ id: 'a', title: 'Call the plumber', due: rung, priority: 'low', done: false, updated: 5, people: ['me'], reminders: [{ id: 'r', kind: 'at', at: rung, fired: false, alarm: true }], ...o });
const file = (tasks) => ({ app: 'PA App', version: 2, saveToken: `t${Math.random()}`, savedAt: new Date().toISOString(), savedFrom: 'x', data: { tasks: copy(tasks), notes: [], events: [] } });

// OneDrive with versions: a save onto an older one is refused (412), as the real one does.
function drive(tasks) {
  const g = { c: file(tasks), n: 1, down: false, noSave: false, reads: 0 };
  const R = (status, j) => ({ ok: status < 300, status, json: async () => copy(j) });
  g.set = (list) => { g.c = file(list); g.n++; };
  g.task = (id = 'a') => g.c.data.tasks.find((t) => t.id === id);
  g.fetch = async (u, o = {}) => {
    const m = (o.method || 'GET').toUpperCase();
    if (g.down || (g.noSave && m === 'PUT')) throw new TypeError('no connection');
    const p = String(u).replace('https://graph.microsoft.com/v1.0', '').split('?')[0];
    if (p.endsWith('approot')) return R(200, { id: 'root', name: 'PA App' });
    if (p.endsWith('/children')) return R(200, { value: [{ id: 'F1', name: 'pa-app-data.json', eTag: `v${g.n}`, file: {} }] });
    if (p.endsWith('F1/content') && m === 'GET') { g.reads++; return R(200, g.c); }
    if (p.endsWith('F1')) return R(200, { id: 'F1', eTag: `v${g.n}` });
    if (p.endsWith('F1/content')) {
      if (o.headers['If-Match'] !== `v${g.n}`) return R(412, { error: { message: 'changed' } });
      g.c = JSON.parse(o.body); g.n++;
      return R(200, { id: 'F1', eTag: `v${g.n}` });
    }
    if (m === 'PUT') return g.noBackup ? R(404, { error: { message: 'no' } }) : R(200, { id: 'B1' }); // the daily backup
    return R(404, { error: { message: 'no' } });
  };
  return g;
}
const signedIn = (w) => { w.localStorage.setItem('dev_odAuth', JSON.stringify({ access: 'x', exp: Date.now() + 9e6, refresh: 'r', native: true, got: 1 })); w.setInterval = () => 0; };
const inApp = (g, plug, opts = {}) => loadApp({ fsa: false, ua: UA, fetch: g.fetch, ...opts, before: (w) => { signedIn(w); w.Capacitor = { isNativePlatform: () => true, Plugins: { ButlerWidgets: plug } }; } });
const noTicks = { update: async () => {}, fullScreen: async () => ({ allowed: true }), overlay: async () => ({ allowed: true }), addListener: () => {}, ticks: async () => ({ ids: [], done: [], doneAt: 0 }), takeTicks: async () => ({ ids: [] }) };

async function phoneInBackground() {
  const g = drive([task({ reminders: [] })]);
  const app = loadApp({ fsa: false, fetch: g.fetch, before: signedIn });
  await tick(150);
  const T = () => app.PA.DB.tasks.find((t) => t.id === 'a');
  T().reminders = task().reminders; // read before the alarm: nothing gone off yet
  app.win.eval('Stamps').reset();
  g.set([task({ done: true, completedAt: Date.now(), tickAt: Date.now(), updated: Date.now() })]); // Complete: ticked and saved by the hidden page
  await tick(5);
  app.PA.checkReminders(); // Butler looks at reminders before it has heard
  check(T().reminders[0].fired && T().updated === 5, 'a reminder going off doesn\'t make its task newer');
  await app.PA.OD.open();
  await tick(2300);
  check(T().done && g.task().done && g.task().reminders[0].fired, 'the phone, back from the background: the tick stays, here and in OneDrive, and the reminder has gone off');
  check(!app.errors.length, 'no script errors');
  app.close();
}

async function laptopOpen() {
  const h = fakeFile('pa-app-data.json', JSON.stringify(file([task()])));
  const app = loadApp({ pickFile: h });
  await tick(20);
  await app.PA.DF.openExisting();
  const T = () => app.PA.DB.tasks.find((t) => t.id === 'a');
  h.text = JSON.stringify(file([task({ done: true, completedAt: Date.now(), tickAt: Date.now(), updated: Date.now() })])); // the phone ticks it
  await tick(5);
  T().notes = 'Ask about the tap'; // and the laptop, not having heard, changes the same task after that
  app.win.eval('changed')('tasks');
  app.PA.checkReminders();
  await app.PA.DF.save();
  const saved = h.json().data.tasks.find((t) => t.id === 'a');
  check(saved.done && saved.completedAt && saved.notes === 'Ask about the tap' && T().done, 'the laptop, changing the same task before it hears of the tick: both are kept');
  app.close();
}

async function rules() {
  const app = loadApp();
  await tick(20);
  const { win, PA } = app;
  const [merge, Stamps, Undo, Reminders] = ['mergeData', 'Stamps', 'Undo', 'Reminders'].map((x) => win.eval(x));
  const both = (a, b) => [merge({ tasks: [a] }, { tasks: [b] }, now).tasks[0], merge({ tasks: [b] }, { tasks: [a] }, now).tasks[0]];
  const T = (o) => task({ reminders: [], ...o });
  let m = both(T({ done: true, tickAt: 10, completedAt: 10, updated: 10 }), T({ updated: 20, tickAt: 15, title: 'New name' }));
  check(m.every((t) => !t.done && t.title === 'New name'), 'unticked after the tick: it stays unticked');
  m = both(T({ done: true, tickAt: 10, completedAt: 10, updated: 30, title: 'Newer' }), T({ updated: 20, tickAt: 15 }));
  check(m.every((t) => !t.done && !t.completedAt && t.title === 'Newer' && t.tickAt === 15), 'also when the ticked copy was changed later still');
  m = both(T({ done: true, completedAt: 10, updated: 10 }), T({ updated: 20 }));
  check(m.every((t) => !t.done), 'data from before (no tick times): the newer change wins, as it did');
  m = both(T({ done: true, tickAt: 10, completedAt: 10, updated: 10, spawnedNext: 'b', seriesId: 'a' }), T({ updated: 20 }));
  check(m.every((t) => t.done && t.spawnedNext === 'b' && t.seriesId === 'a'), 'a repeating one keeps its link to the next copy, so it never gets two');
  m = both(task({ updated: 10, reminders: [{ id: 'r', kind: 'dayof', time: '08:00', fired: true }] }), task({ updated: 20, due: stamp(now + 3 * 864e5), reminders: [{ id: 'r', kind: 'dayof', time: '08:00', fired: false }] }));
  check(m.every((t) => !t.reminders[0].fired), 'moved to a new date after it rang: it rings again');

  // Ticking and unticking note the time, however it's done; a new copy doesn't inherit it
  const a = PA.addTask({ title: 'Water the plants', due: stamp(now) });
  a.repeat = { freq: 'daily', interval: 1 };
  win.eval('changed')('tasks');
  check(!('tickAt' in a), '(a new task has none)');
  const { next } = PA.Series.tick(a);
  win.eval('changed')('tasks');
  const first = a.tickAt;
  check(first >= now && !('tickAt' in next) && PA.Series.untouched(next), 'ticked: the time is noted, not on the next copy');
  check(!('tickAt' in PA.Series.duplicate(a)), 'nor on a duplicate');
  PA.DB.tasks.splice(PA.DB.tasks.indexOf(a) + 1, 1);
  PA.Series.tick(next);
  win.eval('changed')('tasks');
  PA.Series.removeNext(next);
  PA.Series.untick(next);
  win.eval('changed')('tasks');
  check(next.tickAt && PA.Series.untouched(next), 'a next copy ticked and unticked again still counts as untouched');
  Undo.steps = [];
  a.done = false;
  win.eval('changed')('tasks');
  Undo.cut();
  a.done = true;
  win.eval('changed')('tasks');
  const second = a.tickAt;
  Undo.cut();
  a.notes = 'x';
  win.eval('changed')('tasks');
  check(a.tickAt === second, 'another change leaves it');
  await tick(5);
  await Undo.undo();
  await Undo.undo();
  const back = PA.DB.tasks.find((t) => t.id === a.id);
  check(!back.done && back.tickAt > first, 'Ctrl+Z on a tick counts as unticking now');

  // A reminder going off isn't a step to undo, and undoing something else doesn't ring it again
  const c = PA.addTask({ title: 'Ring', due: rung, reminders: [{ id: 'q', kind: 'at', at: rung, fired: false }] });
  win.eval('changed')('tasks');
  Undo.cut();
  c.title = 'Ring me';
  win.eval('changed')('tasks');
  const steps = Undo.steps.length;
  PA.checkReminders();
  check(c.reminders[0].fired && Undo.steps.length === steps, 'a reminder going off isn\'t a step');
  await Undo.undo();
  const c2 = PA.DB.tasks.find((t) => t.id === c.id);
  check(c2.title === 'Ring' && c2.reminders[0].fired, 'undoing the rename: the reminder stays gone off');
  c2.reminders[0].fired = false;
  const u = c2.updated = 7;
  win.eval('changed')('tasks');
  check(c2.updated > u, 'setting one to go again is your change');

  // Butler's own changes
  c2.updated = 7;
  Stamps.reset();
  Stamps.byButler(() => { c2.due = stamp(now + 864e5); PA.DB.tasks.push(PA.normalizeTask({ id: 'own', title: 'Made by Butler' })); win.eval('changed')('tasks'); });
  const own = PA.DB.tasks.find((t) => t.id === 'own');
  check(c2.updated === 7 && !own.updated, 'what Butler works out by itself doesn\'t count as newer');
  const mm = merge({ tasks: [copy(own)] }, { tasks: [], deleted: [{ key: 'tasks', id: 'own', at: now - MIN }] }, now);
  check(!mm.tasks.length, 'so one deleted on the other device stays deleted');
  PA.DB.tasks = PA.DB.tasks.filter((t) => t.id !== 'own');
  win.eval('changed')('tasks');
  Stamps.byButler(() => { PA.DB.tasks.push(PA.normalizeTask({ id: 'own', title: 'Again' })); win.eval('changed')('tasks'); });
  check(PA.DB.tasks.find((t) => t.id === 'own').updated >= now, 'made again here after a delete here: it stays');
  c2.title = 'Typed, not stamped yet';
  Stamps.byButler(() => win.eval('changed')('tasks'));
  check(c2.updated > 7, 'an edit of yours caught up in it still counts');
  check(!Stamps.quiet, '(and it ends)');
  check(Reminders.keepRung(task(), task({ reminders: [{ id: 'r', kind: 'at', at: rung, fired: true }] }))[0].fired, 'gone off on one side is gone off');
  check(!app.doc.querySelector('[data-tick-log]'), '(no tick record on the laptop)');
  win.eval('setView')('settings');
  check(app.doc.querySelector('[data-version]').textContent === `Butler version ${win.eval('VERSION')}`, 'Settings says which Butler this is');
  app.close();
}

async function ticksFirst() {
  const g = drive([task({ reminders: [] })]);
  const app = inApp(g, noTicks);
  await tick(150);
  const T = () => app.PA.DB.tasks.find((t) => t.id === 'a');
  const said = () => (app.PA.DB.notices || []).some((n) => /Call the plumber/.test(n.text)) || /Call the plumber/.test(app.doc.querySelector('#toasts').textContent);
  T().reminders = task().reminders;
  app.win.eval('Stamps').reset();
  g.set([task({ done: true, completedAt: Date.now(), tickAt: Date.now(), updated: Date.now() })]);
  app.PA.OD.lastRead = Date.now() - 5 * MIN; // away five minutes
  const reads = g.reads;
  app.PA.checkReminders();
  check(!T().reminders[0].fired && !said(), 'back after a while: reminders wait for the latest');
  await tick(1300);
  check(g.reads === reads + 1 && T().done && !said(), 'read first: the task is already ticked, so its reminder isn\'t shown');
  // One being ticked isn't reminded about; a connection that never answers doesn't hold them for ever
  g.set([task({ id: 'b', title: 'Late one' })]);
  await app.PA.OD.open();
  const B = () => app.PA.DB.tasks.find((t) => t.id === 'b');
  await tick(50);
  app.win.eval('Native').waiting = new app.win.Set(['b']);
  app.PA.checkReminders();
  check(!B().reminders[0].fired, 'nor one being ticked just now');
  app.win.eval('Native').waiting = new app.win.Set();
  app.PA.OD.reading = true;
  const hold = app.win.eval('RemindHold');
  hold.HOLD_MS = 50;
  app.PA.checkReminders();
  const held = !B().reminders[0].fired;
  await tick(80);
  app.PA.checkReminders();
  check(held && B().reminders[0].fired, 'a reading that never ends doesn\'t hold reminders for ever');
  app.PA.OD.reading = false;
  app.close();
}

async function record() {
  // The hidden page: saved, then a save that doesn't get through
  const run = async (g) => {
    const log = [];
    const h = loadApp({ fsa: false, ua: `${UA} ButlerHidden`, fetch: g.fetch, query: '?widgets&tick=a', before: (w) => { signedIn(w); w.ButlerHidden = { update: () => {}, done: () => log.push('done'), ticked: (x) => log.push(`ticked ${x}`), failed: (x) => log.push(`failed ${x}`), post: () => {} }; } });
    await tick(500);
    const steps = JSON.parse(h.win.localStorage.getItem('dev_tickLog') || '[]').flatMap((e) => e.steps.map((s) => s[1])).join();
    const kept = h.win.localStorage.getItem('dev_odUnsaved');
    h.close();
    return { log: log.join(), steps, kept };
  };
  const good = await run(drive([task()]));
  check(good.log === 'ticked a,done' && good.steps === 'hidden,ticked,saved', `the hidden page notes each step (${good.log}; ${good.steps})`);
  const nb = drive([task()]);
  nb.noBackup = true; // its notice is a change of its own, waiting to be saved
  check((await run(nb)).log === 'ticked a,done', 'the tick saved but the daily backup not: still ticked');
  const g = drive([task()]);
  g.noSave = true;
  const bad = await run(g);
  check(bad.log === 'done' && bad.steps === 'hidden,ticked,unsaved' && bad.kept === 'true', `a save that didn't get through: Android isn't told it's ticked, so it tries again (${bad.log}; ${bad.steps})`);
  const off = drive([task()]);
  off.down = true;
  check((await run(off)).steps === 'hidden,offline', 'and with no connection, it says so');

  // The open Butler
  const g2 = drive([task({ reminders: [] })]);
  const waiting = ['a'];
  const app = inApp(g2, { ...noTicks, ticks: async () => ({ ids: [...waiting], running: false, done: [], doneAt: 0 }), takeTicks: async () => ({ ids: waiting.splice(0) }) });
  await tick(2600);
  const L = app.win.eval('TickLog');
  const words = () => L.all().map((e) => e.steps.map((s) => s[1]).join()).join(' | ');
  check(/taken,ticked,saved$/.test(words()), `taken by the open Butler, ticked and saved (${words()})`);
  app.win.eval('setView')('settings');
  const box = app.doc.querySelector('[data-tick-log]');
  check(/Call the plumber/.test(box.textContent) && /Saved to OneDrive/.test(box.textContent) && !box.querySelector('.overdue') && /Butler version .*Android app version 15/.test(app.doc.querySelector('[data-version]').textContent), 'Settings shows it, and both versions');
  g2.set([task({ reminders: [], updated: Date.now() + 5 })]); // something writes over it
  await app.PA.OD.open();
  app.win.eval('setView')('settings');
  check(/saved,lost$/.test(words()) && app.doc.querySelector('[data-tick-log] .overdue'), 'gone from the data file later: it says so, in red');
  L.add(['a'], 'ticked');
  L.after('saved');
  check(!/saved$/.test(words()), 'a save without the tick in it isn\'t called saved');
  app.PA.DB.tasks.find((t) => t.id === 'a').done = true;
  L.after('saved');
  g2.set([task({ reminders: [], updated: Date.now() + 9, tickAt: Date.now() + 1000 })]);
  await app.PA.OD.open();
  check(/saved,unticked$/.test(words()), 'unticked by you: said as that, not as lost');
  for (let i = 0; i < 40; i++) L.add([`x${i}`], 'waiting');
  check(L.all().length === L.MAX, 'only the last ones are kept');
  check(!app.errors.length, 'no script errors' + (app.errors[0] ? `: ${app.errors[0]}` : ''));
  app.close();
}

(async () => {
  await Promise.all([phoneInBackground(), laptopOpen(), ticksFirst(), record()]);
  await rules();
  done();
})();
