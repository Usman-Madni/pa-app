// Times and alarms (12 Dec). Every time in Butler is picked on the time wheel, 12-hour, every minute (a phone's own
// picker can show 24 hours): no native time box is left. The wheel: hour, minutes, am/pm; a click, the arrow keys,
// Save, Cancel, Esc, No time where a time may be left out; the form hears the change (a task's due time moves).
// Alarms: this phone's settings (snooze minutes and times, vibration, sound, full screen allowed) in Settings in the
// Butler app version 12, sent with the widgets' rows; a task's alarm goes with its task and whether ticking it asks.
// The Android side: short or long, Snooze until the phone's snoozes are used up, Complete through TickActivity,
// Details, the phone's own list of sounds, and Android's full-screen page.
const fs = require('fs');
const path = require('path');
const { loadApp, tick, check, done } = require('./helpers');

const local = (ms) => { const d = new Date(ms); const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

(async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'PA App.html'), 'utf8');
  check(!/type="time"|type="datetime-local"/.test(html), 'no native time box is left anywhere in Butler');

  // --- The wheel, on a task's due time ---
  const app = loadApp();
  const { win, doc, PA } = app;
  const t = PA.addTask({ title: 'Call the bank', due: '2030-03-04T09:00' });
  win.eval('changed')('tasks');
  win.eval('openTaskDrawer')(t.id);
  const dueBtn = () => doc.querySelector('#drawer [data-field="dueTime"]').parentElement.querySelector('.tpick-btn');
  check(dueBtn() && dueBtn().textContent.trim() === win.eval('fmtTime')('09:00'), 'the due time is a button saying the time, 12-hour');
  dueBtn().click();
  const wheel = () => doc.querySelector('#timewheel');
  check(wheel() && wheel().querySelectorAll('[data-col="m"] .tw-item').length === 60 && wheel().querySelector('[data-col="h"]').dataset.val === '9' && wheel().querySelector('[data-col="m"]').dataset.val === '0' && wheel().querySelector('[data-col="ap"]').dataset.val === 'am', 'it opens the wheel on 9:00 am, every minute offered');
  wheel().querySelector('[data-col="h"] [data-v="6"]').click();
  const mcol = wheel().querySelector('[data-col="m"]');
  for (let i = 0; i < 3; i++) mcol.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  wheel().querySelector('[data-col="ap"] [data-v="pm"]').click();
  check(mcol.dataset.val === '3' && mcol.querySelector('.tw-item.sel').dataset.v === '3', 'the arrow keys turn a wheel a step at a time');
  wheel().querySelector('[data-tw="save"]').click();
  check(!wheel() && t.due === '2030-03-04T18:03', 'Save: 6:03 pm, and the task\'s due time moves (the form hears it)');
  check(/6:03/.test(dueBtn().textContent), 'the button says the new time');
  dueBtn().click();
  wheel().querySelector('[data-col="h"] [data-v="7"]').click();
  wheel().dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  check(!wheel() && t.due === '2030-03-04T18:03', 'Esc closes it with nothing changed');
  dueBtn().click();
  wheel().querySelector('[data-tw="clear"]').click();
  check(!wheel() && t.due === '2030-03-04T23:59', 'No time (where a time may be left out): due any time that day');
  win.eval('closeTaskDrawer')();

  // --- The reminder on a date and time, and the day panel ---
  win.eval('openTaskDrawer')(t.id);
  doc.querySelector('#drawer [data-action="rem-panel"]').click();
  const at = doc.querySelector('#drawer form[data-form="rem-at"]');
  check(at && at.elements.atDate && at.querySelector('[data-time12="atTime"] .tpick-btn'), 'a reminder on a date and time: a date box and the time button');
  at.elements.atDate.value = '2030-03-03';
  at.querySelector('.tpick-btn').click();
  wheel().querySelector('[data-col="h"] [data-v="8"]').click();
  wheel().querySelector('[data-col="m"] [data-v="15"]').click();
  wheel().querySelector('[data-tw="save"]').click();
  at.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  check(t.reminders.some((r) => r.kind === 'at' && r.at === '2030-03-03T08:15'), 'saved for 8:15 am that day');
  win.eval('closeTaskDrawer')();
  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  await tick(300);
  app.close();

  // --- This phone's alarm settings (Butler app version 12) ---
  const sent = [];
  const calls = [];
  const plug = {
    update: async ({ data }) => { sent.push(JSON.parse(data)); },
    fullScreen: async () => { calls.push('fullScreen'); return { allowed: false }; },
    openFullScreen: async () => { calls.push('openFullScreen'); },
    pickSound: async () => { calls.push('pickSound'); return { uri: 'content://media/alarm/7', title: 'Morning Glory' }; },
  };
  const ln = { createChannel: async () => {}, getPending: async () => ({ notifications: [] }), cancel: async () => {}, schedule: async () => {}, checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }), addListener: () => {} };
  const ph = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile ButlerAndroid/12', before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: ln, ButlerWidgets: plug } }; } });
  await tick(50);
  const P = ph.win.PA;
  P.state.readOnly = false;
  ph.win.eval('setView')('settings');
  await tick(30);
  ph.win.eval('render')();
  const box = () => ph.doc.querySelector('[data-alarm-prefs]');
  check(box() && ph.doc.querySelector('[data-input="alarm-snooze-min"]').value === '5' && ph.doc.querySelector('[data-input="alarm-snooze-times"]').value === '3' && ph.doc.querySelector('[data-input="alarm-vibrate"]').checked && /Butler's chime/.test(box().textContent), 'Settings: alarms on this phone, snooze 5 minutes 3 times, vibrate, Butler\'s chime');
  check(calls.includes('fullScreen') && /Full screen alarms are off/.test(box().textContent) && box().querySelector('[data-action="alarm-fullscreen"]'), 'Android is asked about full screen; off, it says so with Turn on');
  box().querySelector('[data-action="alarm-fullscreen"]').click();
  check(calls.includes('openFullScreen'), 'Turn on opens Android\'s page for it');
  const sel = ph.doc.querySelector('[data-input="alarm-snooze-min"]');
  sel.value = '10';
  sel.dispatchEvent(new ph.win.Event('change', { bubbles: true }));
  const times = ph.doc.querySelector('[data-input="alarm-snooze-times"]');
  times.value = '0';
  times.dispatchEvent(new ph.win.Event('change', { bubbles: true }));
  const vib = ph.doc.querySelector('[data-input="alarm-vibrate"]');
  vib.checked = false;
  vib.dispatchEvent(new ph.win.Event('change', { bubbles: true }));
  ph.doc.querySelector('[data-action="alarm-sound"]').click();
  await tick(20);
  check(calls.includes('pickSound') && /Morning Glory/.test(box().textContent), 'Choose a sound opens the phone\'s own list; the one picked is shown');
  const soon = Math.ceil((Date.now() + 2 * 3600000) / 60000) * 60000;
  const bill = P.addTask({ title: 'Pay rent' });
  P.Reminders.add(bill, { kind: 'at', at: local(soon) });
  bill.reminders[0].alarm = 'short';
  ph.win.eval('changed')('tasks');
  await tick(1700);
  const last = sent[sent.length - 1] || {};
  check(last.alarm && last.alarm.snoozeMin === 10 && last.alarm.snoozeTimes === 0 && last.alarm.vibrate === false && last.alarm.sound && last.alarm.sound.title === 'Morning Glory', 'the settings go to the app with the rows (this phone only)');
  const r = (last.ring || []).find((x) => x.title === 'Pay rent');
  check(r && r.alarm === 'short' && r.task === bill.id && r.ask === false, 'a task\'s alarm goes with its task (for Complete) and whether ticking it asks something');
  check(Object.keys(JSON.parse(JSON.stringify(P.DB.exportAll ? P.DB.exportAll() : {}))).every((k) => !/alarm/i.test(k)), 'nothing of these goes in the data file');
  await tick(300);
  ph.close();

  // An older app: told to update
  const old = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile ButlerAndroid/11', before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: ln, ButlerWidgets: { update: async () => {} } } }; } });
  await tick(50);
  old.win.eval('setView')('settings');
  old.win.eval('render')();
  check(!old.doc.querySelector('[data-alarm-prefs]') && /version 12/.test(old.doc.querySelector('#main').textContent), 'an older app is told to install version 12 for these');
  await tick(300);
  old.close();

  // --- The Android side ---
  const dir = path.join(__dirname, '..', 'android-app');
  const rd = (...p) => fs.readFileSync(path.join(dir, ...p), 'utf8');
  const ring = rd('native', 'Ring.java');
  check(/static String kindOf/.test(ring) && /"short"\.equals\(a\)/.test(ring) && /!kindOf\(x\)\.isEmpty\(\)/.test(ring), 'Ring knows short and long (alarm true is long, as before)');
  check(/snoozeMin\(c\) \* 60 \* 1000L/.test(ring) && /"snoozes", x\.optInt\("snoozes", 0\) \+ 1/.test(ring) && /static boolean canSnooze/.test(ring) && /0x5000000 \+ y\.optInt\("snoozes"\)/.test(ring), 'snooze uses this phone\'s minutes, counts the snoozes, a number of its own each time');
  const svc = rd('native', 'AlarmService.java');
  check(/setLooping\(!once\)/.test(svc) && /"short"\.equals\(Ring\.kindOf\(ringing\)\)/.test(svc) && /optBoolean\("vibrate", true\)/.test(svc) && /optJSONObject\("sound"\)/.test(svc), 'a short one plays once, a long one loops; the phone\'s sound and vibration');
  check(/if \(canSnooze\(this\)\)/.test(svc) && /setClass\(c, TickActivity\.class\)/.test(svc) && /"&ask=1"/.test(svc), 'Snooze only while snoozes are left; Complete goes through TickActivity, as a widget tick does');
  const act = rd('native', 'AlarmActivity.java');
  check(/AlarmService\.canSnooze\(this\)/.test(act) && /"Complete"/.test(act) && /"Details"/.test(act) && /"Dismiss"/.test(act), 'the full screen: Snooze, Complete, Dismiss and Details');
  const plugin = rd('native', 'WidgetsPlugin.java');
  check(/canUseFullScreenIntent/.test(plugin) && /ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT/.test(plugin) && /ACTION_RINGTONE_PICKER/.test(plugin) && /TYPE_ALARM/.test(plugin), 'the plugin asks about full screen, opens Android\'s page, and opens the phone\'s alarm sounds');
  const javaAll = ['Ring.java', 'AlarmService.java', 'AlarmActivity.java'].map((f) => rd('native', f).replace(/\/\/.*$/gm, '')).join('\n');
  check(!/\bsort|Comparator|java\.util\.Calendar|\bCalendar\.|tickAsks|done\s*=\s*true/.test(javaAll), 'the Java never decides anything about a task');
  check(Number((rd('capacitor.config.json').match(/ButlerAndroid\/(\d+)"/) || [])[1]) === 12 && /ButlerAndroid\/12 ButlerHidden/.test(rd('native', 'HiddenRefresh.java')), 'the app says it\'s version 12');
  done();
})();
