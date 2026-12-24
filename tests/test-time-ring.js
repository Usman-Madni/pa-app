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
  check(wheel() && wheel().querySelectorAll('[data-col="m"] [role="option"]').length === 60 && wheel().querySelector('[data-col="h"]').dataset.val === '9' && wheel().querySelector('[data-col="m"]').dataset.val === '0' && wheel().querySelector('[data-col="ap"]').dataset.val === 'am', 'it opens the wheel on 9:00 am, every minute offered');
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

  // (13 Dec) Endless hours and minutes; am/pm stays two rows
  const key = (el, k) => el.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true }));
  const col = (k) => wheel().querySelector(`[data-col="${k}"]`);
  dueBtn().click();
  col('h').querySelector('[data-v="12"]').click();
  key(col('h'), 'ArrowDown');
  col('m').querySelector('[data-v="58"]').click();
  key(col('m'), 'ArrowDown');
  key(col('m'), 'ArrowDown');
  key(col('ap'), 'ArrowDown');
  key(col('ap'), 'ArrowDown');
  check(col('h').dataset.val === '1' && col('m').dataset.val === '0' && col('ap').dataset.val === 'pm', 'hours go 12 → 1 and minutes 59 → 00; am/pm stops at pm');
  check(col('h').querySelectorAll('.tw-item').length > 12 && col('h').querySelectorAll('.tw-item.sel').length === 1 && col('h').querySelector('.tw-item.sel').dataset.v === '1', 'an endless wheel has its numbers many times over, one chosen');
  key(col('h'), 'ArrowUp');
  key(col('h'), 'ArrowUp');
  check(col('h').dataset.val === '11', 'and back: 1 → 12 → 11');
  wheel().querySelector('[data-tw="cancel"]').click();

  // Typing the time on the laptop: 7 4 5 p
  dueBtn().click();
  for (const k of ['7', '4', '5', 'p']) key(doc.activeElement && wheel().contains(doc.activeElement) ? doc.activeElement : wheel(), k);
  check(col('h').dataset.val === '7' && col('m').dataset.val === '45' && col('ap').dataset.val === 'pm', `typing 7 4 5 p: 7:45 pm (${col('h').dataset.val}:${col('m').dataset.val} ${col('ap').dataset.val})`);
  col('h').focus();
  key(col('h'), '1');
  key(col('h'), '0');
  check(col('h').dataset.val === '10' && doc.activeElement === col('m'), 'typing 1 0: 10, then on to the minutes');
  col('h').focus();
  key(col('h'), '1');
  key(col('h'), '3');
  check(col('h').dataset.val === '3', 'hour 13 isn\'t taken: the 3 starts again');
  wheel().querySelector('[data-tw="save"]').click();
  check(t.due === '2030-03-04T15:45', `saved as typed: 3:45 pm (${t.due})`);

  // Tapping the middle number: a box with the number keys
  dueBtn().click();
  const mid = (k) => col(k).querySelector('.tw-item.sel');
  mid('m').click();
  const tbox = () => col('m').querySelector('input.tw-type');
  check(tbox() && tbox().getAttribute('inputmode') === 'numeric', 'tapping the middle minutes opens a box with the number keys');
  tbox().value = '75';
  key(tbox(), 'Enter');
  check(!tbox() && col('m').dataset.val === '45', 'minute 75 isn\'t taken');
  mid('m').click();
  tbox().value = '20';
  key(tbox(), 'Enter');
  mid('h').click();
  col('h').querySelector('input.tw-type').value = '8';
  wheel().querySelector('[data-tw="save"]').click();
  check(t.due === '2030-03-04T20:20', `typed in the boxes, then Save straight away: 8:20 pm (${t.due})`);

  // The tick as each row passes the middle (a computer: a click made by the page)
  let clicks = 0;
  win.AudioContext = function () { return { state: 'running', currentTime: 0, destination: {}, resume() {}, createOscillator: () => { clicks++; return { type: '', frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }, createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }) }; };
  const WS = win.WheelSound;
  const TW = win.TimeWheel;
  dueBtn().click();
  const hc = col('h');
  const at0 = hc.twIdx;
  WS.last = 0;
  TW.paint(hc, (at0 + 2) * TW.ROW + 10);
  check(clicks === 1 && hc.dataset.val === '10' && hc.querySelector('.tw-item.sel').dataset.v === '10', `swiped two rows: it ticks and the middle row is chosen as it moves (${clicks}, ${hc.dataset.val})`);
  WS.last = 0;
  TW.paint(hc, (at0 + 2) * TW.ROW + 12);
  check(clicks === 1, 'no tick while the same row stays in the middle');
  WS.last = Date.now(); // a tick just now
  TW.paint(hc, (at0 + 3) * TW.ROW);
  check(clicks === 1, 'a fast flick ticks no faster than every ' + WS.GAP + ' ms');
  WS.set(false);
  WS.last = 0;
  TW.paint(hc, (at0 + 5) * TW.ROW);
  check(clicks === 1 && hc.dataset.val === '1', 'Wheel sound off: quiet');
  WS.set(true);
  wheel().querySelector('[data-tw="cancel"]').click();

  // (21 Dec) Am/pm follows the hour: turning 11 → 12 swaps it, 12 → 11 swaps it back; a click or typing doesn't
  dueBtn().click();
  col('h').querySelector('[data-v="11"]').click();
  col('ap').querySelector('[data-v="am"]').click();
  await tick(700);
  key(col('h'), 'ArrowDown');
  await tick(700);
  check(col('h').dataset.val === '12' && col('ap').dataset.val === 'pm', `11 am turned on to 12: 12 pm (${col('h').dataset.val} ${col('ap').dataset.val})`);
  key(col('h'), 'ArrowUp');
  await tick(700);
  check(col('h').dataset.val === '11' && col('ap').dataset.val === 'am', 'and back to 11: 11 am');
  key(col('h'), 'ArrowDown');
  key(col('h'), 'ArrowDown');
  await tick(700);
  check(col('h').dataset.val === '1' && col('ap').dataset.val === 'pm', '11 am, two turns on: 1 pm');
  col('h').querySelector('.tw-item:not(.sel)[data-v="10"]').click();
  await tick(700);
  check(col('h').dataset.val === '10' && col('ap').dataset.val === 'pm', 'clicking 10 keeps pm (only turning across 12 swaps it)');
  TW.paint(col('h'), col('h').twIdx * TW.ROW + 2 * TW.ROW);
  check(col('h').dataset.val === '12' && col('ap').dataset.val === 'am', `a swipe from 10 pm past 12: 12 am (${col('h').dataset.val} ${col('ap').dataset.val})`);
  wheel().querySelector('[data-tw="cancel"]').click();
  win.eval('closeTaskDrawer')();
  win.eval('setView')('settings');
  win.eval('render')();
  const ws = doc.querySelector('[data-input="wheel-sound"]');
  check(ws && ws.checked && !doc.querySelector('[data-wheel-quiet]'), 'Settings › This device: the tick, on to start with');
  ws.checked = false;
  ws.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(WS.on() === false, 'turned off in Settings (this device only)');
  WS.set(true);
  win.eval('setView')('today');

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
  check(old.win.WheelSound.how() === '' && /version 13/.test(old.doc.querySelector('[data-wheel-quiet]')?.textContent || ''), 'an older app: the wheel is quiet, and Settings says version 13 ticks');
  await tick(300);
  old.close();

  // (13 Dec) The Butler app version 13 ticks with the phone's own touch click; a phone's browser stays quiet
  let taps = 0;
  const sent14 = [];
  const over = [];
  const a13 = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile ButlerAndroid/14', before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: ln, ButlerWidgets: { update: async ({ data }) => { sent14.push(JSON.parse(data)); }, fullScreen: async () => ({ allowed: true }), overlay: async () => ({ allowed: false }), openOverlay: async () => { over.push(1); }, click: async () => { taps++; } } } }; } });
  await tick(50);
  a13.win.WheelSound.last = 0;
  a13.win.WheelSound.tick();
  check(a13.win.WheelSound.how() === 'phone' && taps === 1, 'the app: each tick is the phone\'s own click');
  // (21 Dec) While you're using the phone
  a13.win.PA.state.readOnly = false;
  a13.win.eval('setView')('settings');
  a13.win.eval('render')();
  await tick(30);
  a13.win.eval('render')();
  const inUse = () => a13.doc.querySelector('[data-input="alarm-in-use"]');
  check(inUse() && inUse().value === 'all' && inUse().options.length === 3, 'Settings: while you\'re using the phone, full screen for all alarms to start with (3 choices)');
  check(/Appear on top is off/.test(a13.doc.querySelector('[data-alarm-over]')?.textContent || ''), 'Appear on top off: it says alarms are a pop-up, with Turn on');
  a13.doc.querySelector('[data-action="alarm-over"]').click();
  check(over.length === 1, 'Turn on opens Android\'s Appear on top page');
  inUse().value = 'long';
  inUse().dispatchEvent(new a13.win.Event('change', { bubbles: true }));
  await tick(1700);
  check((sent14[sent14.length - 1] || {}).alarm?.inUse === 'long', 'the choice goes to the app with the rows (this phone only)');
  inUse().value = 'none';
  inUse().dispatchEvent(new a13.win.Event('change', { bubbles: true }));
  check(!a13.doc.querySelector('[data-action="alarm-over"]'), 'a pop-up only: no need to turn Appear on top on');
  await tick(300);
  a13.close();
  const br = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile Safari/537.36' });
  await tick(50);
  br.win.eval('setView')('settings');
  br.win.eval('render')();
  check(br.win.WheelSound.how() === '' && /quiet/.test(br.doc.querySelector('[data-wheel-quiet]')?.textContent || ''), 'a phone\'s browser: quiet (its sound would ignore silent mode), and Settings says so');
  await tick(300);
  br.close();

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
  check(/public void click\(PluginCall call\)/.test(plugin) && /playSoundEffect\(AudioManager\.FX_KEY_CLICK\)/.test(plugin), 'the plugin plays the phone\'s own touch click for the wheel');
  // (21 Dec) In use: the full screen over the app in use only with "Appear on top", and as this phone chose
  check(/static boolean opensFull/.test(svc) && /isKeyguardLocked\(\)/.test(svc) && /Settings\.canDrawOverlays\(c\)/.test(svc) && /optString\("inUse", "all"\)/.test(svc) && /"long"\.equals\(mode\) && "short"\.equals\(Ring\.kindOf\(x\)\)/.test(svc) && /if \(opensFull\(this, ringing\)\)/.test(svc), 'in use: all, long only or a pop-up, and only with Appear on top; locked or dark always full screen');
  check(/public void overlay\(/.test(plugin) && /ACTION_MANAGE_OVERLAY_PERMISSION/.test(plugin) && /SYSTEM_ALERT_WINDOW/.test(fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'android.yml'), 'utf8')), 'the plugin asks about Appear on top and opens its page; the app asks for it');
  check(Number((rd('capacitor.config.json').match(/ButlerAndroid\/(\d+)"/) || [])[1]) === 15 && /ButlerAndroid\/15 ButlerHidden/.test(rd('native', 'HiddenRefresh.java')), 'the app says it\'s version 15');
  done();
})();
