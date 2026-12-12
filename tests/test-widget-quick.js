// The My Day widget's quick add (Android app round 11, 10 Dec). Its top row has +, note, event and 🎤; each opens a
// small window over the home screen holding Butler's own page (?widgets&quick=<kind>, QuickAddActivity) that shows
// only the quick-add box. It reads the latest, and on Add makes the thing with the app's own code (quickAdd,
// QuickKind: a task as on My Day, a note, an event, a reminder or an alarm), saves to OneDrive, hands the widgets their
// new rows and closes with Butler's own words. Cancel closes it with nothing added; signed out it says so. The 🎤 asks
// Android to listen and reads the words it hands back. The app's own boxes have the 🎤 only where it can listen.
const fs = require('fs');
const path = require('path');
const { loadApp, tick, check, done } = require('./helpers');

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/140.0 Mobile Safari/537.36 ButlerAndroid/11 ButlerHidden';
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
  data: { tasks: [{ id: 'old', title: 'Call the plumber', due: '', priority: 'low', done: false, updated: 5 }], notes: [], events: [], buckets: [{ id: 'bh', name: 'Home', order: 1 }] },
});
const signedIn = () => ({ dev_odAuth: JSON.stringify({ access: 'od', exp: Date.now() + 3600e3, refresh: 'odr', native: true, got: 1 }), dev_view: JSON.stringify('tasks'), dev_taskBucket: JSON.stringify('bh') });
const bridge = (w, log) => {
  w.ButlerHidden = {
    update: (json) => log.rows.push(JSON.parse(json)),
    done: () => { log.done++; },
    added: (said) => log.added.push(said),
    listen: () => { log.listened++; },
    post: () => {},
  };
};
const open = async (query, storage = signedIn()) => {
  const log = { rows: [], done: 0, added: [], listened: 0 };
  const g = fakeOneDrive(file());
  const app = loadApp({ fsa: false, ua: UA, fetch: g.fetch, storage, query, before: (w) => bridge(w, log) });
  await tick(600);
  return { app, g, log, box: () => app.doc.querySelector('#quickpop form') };
};
const type = (app, form, text) => {
  form.elements.title.value = text;
  form.elements.title.dispatchEvent(new app.win.Event('input', { bubbles: true }));
};
const submit = (app, form) => form.dispatchEvent(new app.win.Event('submit', { bubbles: true, cancelable: true }));

(async () => {
  // --- A reminder, typed ---
  let { app, g, log, box } = await open('?widgets&quick=task');
  check(box() && app.doc.body.classList.contains('quickpop'), 'the page shows only the quick-add box');
  check(box().querySelector('[data-qp-kind="task"]').classList.contains('active'), 'on the Task tab');
  check(box().querySelector('[data-qp="mic"]'), 'with a 🎤 (Android can listen)');
  check(box().querySelector('.qp-status').hidden, 'nothing in the way once the latest is read');
  type(app, box(), 'remind me to call Ali tomorrow at 6 pm');
  check(/Rings .*6:00/.test(box().querySelector('.qa-preview').textContent), 'the preview says when it rings before Add');
  submit(app, box());
  await tick(800);
  let saved = g.saved.at(-1);
  let t = saved && saved.data.tasks.find((x) => x.title === 'Call Ali');
  check(t && t.due.endsWith('T18:00') && t.reminders.length === 1 && t.reminders[0].minutes === 0, 'Add: the task with its reminder is saved to OneDrive');
  const p2 = (x) => String(x).padStart(2, '0');
  const d = new Date();
  check(t && t.myDay === `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` && !t.bucket, 'added as on My Day: in My Day, in no bucket');
  check(saved && saved.data.tasks.some((x) => x.id === 'old'), 'with everything already there');
  check(log.rows.length === 1 && log.rows[0].myDay, 'the widgets get their new rows');
  check(log.added.length === 1 && /^Added “Call Ali”.*a reminder at 6:00/.test(log.added[0]) && log.done === 0, `and it closes with Butler's own words (${log.added[0]})`);
  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  app.close();

  // --- The note button, and switching kinds ---
  ({ app, g, log, box } = await open('?widgets&quick=note'));
  check(box().dataset.kind === 'note' && box().querySelector('[data-qp-kind="note"]').classList.contains('active'), 'the note button opens it on Note');
  type(app, box(), 'gate code is 4471');
  submit(app, box());
  await tick(800);
  saved = g.saved.at(-1);
  check(saved && saved.data.notes.some((n) => n.title === 'Gate code is 4471') && !saved.data.tasks.some((x) => /gate/i.test(x.title)), 'with no first words it makes what the tab says: a note');
  app.close();

  ({ app, g, log, box } = await open('?widgets&quick=task'));
  box().querySelector('[data-qp-kind="event"]').click();
  check(box().dataset.kind === 'event', 'a tab switches what it makes');
  type(app, box(), 'dentist on 3 March at 4 pm');
  submit(app, box());
  await tick(800);
  saved = g.saved.at(-1);
  check(saved && saved.data.events.some((e) => e.title === 'Dentist' && e.time === '16:00'), 'an event');
  app.close();

  // --- The 🎤: Android listens, the words go in the box ---
  ({ app, g, log, box } = await open('?widgets&quick=voice'));
  check(log.listened === 1, 'the 🎤 button opens it listening at once');
  app.win.Voice.heard('add Ahmed\'s birthday on 5 March');
  await tick(50);
  check(box().elements.title.value === 'add Ahmed\'s birthday on 5 March' && /Birthday/.test(box().querySelector('.qa-preview').textContent), 'what was said goes in the box, and the preview shows how it was read');
  check(!g.saved.length && !log.added.length, 'nothing is added until Add');
  submit(app, box());
  await tick(800);
  saved = g.saved.at(-1);
  check(saved && saved.data.events.some((e) => e.title === 'Ahmed\'s birthday' && e.kind === 'birthday'), 'then the birthday is saved');
  app.close();

  // --- Cancel ---
  ({ app, g, log, box } = await open('?widgets&quick=task'));
  type(app, box(), 'buy milk');
  app.doc.querySelector('#quickpop .qp-foot [data-qp="cancel"]').click();
  await tick(50);
  check(log.done === 1 && !log.added.length && !g.saved.length, 'Cancel closes it with nothing added');
  app.close();

  // --- Signed out ---
  ({ app, g, log, box } = await open('?widgets&quick=task', {}));
  check(/Sign in/.test(box().querySelector('.qp-status').textContent), 'signed out: it says to sign in first');
  type(app, box(), 'buy milk');
  submit(app, box());
  await tick(300);
  check(!g.saved.length && !log.added.length && log.done === 0, 'and adds nothing (the window stays to say so)');
  app.close();

  // --- The 🎤 in the app's own boxes ---
  const laptop = loadApp();
  await tick(300);
  laptop.doc.querySelector('[data-view="tasks"]').click();
  check(!laptop.doc.querySelector('#main form.quick-add [data-action="qa-mic"]'), 'no 🎤 where the browser can\'t listen');
  laptop.close();
  const chrome = loadApp({ before: (w) => { w.webkitSpeechRecognition = function R() { const r = this; r.start = () => setTimeout(() => { r.onresult({ results: [[{ transcript: 'remind me to water plants at 7 pm' }]] }); r.onend(); }, 5); }; } });
  await tick(300);
  chrome.doc.querySelector('[data-view="tasks"]').click();
  const mic = chrome.doc.querySelector('#main form.quick-add [data-action="qa-mic"]');
  check(mic, 'Chrome can listen: the box has a 🎤');
  mic.click();
  await tick(60);
  const f = chrome.doc.querySelector('#main form.quick-add');
  check(f.elements.title.value === 'remind me to water plants at 7 pm' && /Rings/.test(f.querySelector('.qa-preview').textContent), 'what was said goes in the box with its preview');
  check(!chrome.PA.DB.tasks.some((x) => x.title === 'Water plants'), 'and nothing is added until Enter');
  await tick(300);
  chrome.close();

  // --- The Android side ---
  const dir = path.join(__dirname, '..', 'android-app');
  const rd = (...p) => fs.readFileSync(path.join(dir, ...p), 'utf8');
  const java = ['QuickAddActivity.java', 'Voice.java'].map((x) => rd('native', x).replace(/\/\/.*$/gm, '')).join('\n');
  check(!/\bsort|Comparator|java\.util\.Calendar|\bCalendar\.|getTime\(|SimpleDateFormat|optString\(|optJSON|getString\("(?:title|due)/.test(java),'the Java never reads or decides anything about what\'s added');
  check(/"&quick="/.test(rd('native', 'QuickAddActivity.java')) && /HiddenTick\.EDIT_PAGE/.test(rd('native', 'QuickAddActivity.java')), 'the window holds Butler\'s own page, able to edit (?widgets&quick=)');
  check(/public void added\(String said\)/.test(rd('native', 'QuickAddActivity.java')) && /public void listen\(\)/.test(rd('native', 'QuickAddActivity.java')), 'it listens when asked and closes with the page\'s words');
  check(/ACTION_RECOGNIZE_SPEECH/.test(rd('native', 'Voice.java')) && /public void listen\(PluginCall call\)/.test(rd('native', 'WidgetsPlugin.java')), 'the phone\'s own voice typing, in the pop-up and in the app');
  const layout = rd('res', 'layout', 'widget_list.xml');
  check(['quick_task', 'quick_note', 'quick_event', 'quick_voice'].every((id) => layout.includes(`@+id/${id}`)), 'My Day\'s top row has +, note, event and 🎤');
  const w = rd('native', 'Widgets.java');
  check(/setViewVisibility\(R\.id\.widget_quick, myDay \?/.test(w) && /QuickAddActivity\.open\(c, "voice"/.test(w), 'only on My Day, each opening the window');
  check(/OPTION_APPWIDGET_MIN_WIDTH/.test(w) && /onAppWidgetOptionsChanged/.test(rd('native', 'MyDayWidget.java')), 'a narrow widget keeps only + and 🎤, redrawn when resized');
  check(/\.QuickAddActivity"[^>]*exported="false"/.test(rd('native', 'manifest-widgets.xml')), 'the window is in the manifest, not open to other apps');
  check(Number((rd('capacitor.config.json').match(/ButlerAndroid\/(\d+)"/) || [])[1]) >= 11 && /ButlerAndroid\/1[1-9] ButlerHidden/.test(rd('native', 'HiddenRefresh.java')), 'the app says it\'s version 11');
  done();
})();
