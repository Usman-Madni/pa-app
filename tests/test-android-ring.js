// The Android app rings reminders itself (round 2; since 4 Dec the only way, To Do is gone): each reminder still to
// come on a task you're on is handed to Android (LocalNotifications), re-planned when something changes, and pressing
// one opens its task. Outside the app, nothing rings from Butler when it's closed.
const { loadApp, tick, check, done } = require('./helpers');

const fakeAndroid = () => {
  const n = { pending: [], scheduled: [], asked: 0, listeners: {}, channels: [] };
  n.plugin = {
    createChannel: async (c) => { n.channels.push(c); },
    deleteChannel: async ({ id }) => { n.deleted = [...(n.deleted || []), id]; n.channels = n.channels.filter((c) => c.id !== id); },
    getPending: async () => ({ notifications: n.pending.map((x) => ({ id: x.id })) }),
    cancel: async ({ notifications }) => { n.pending = n.pending.filter((p) => !notifications.some((c) => c.id === p.id)); },
    schedule: async ({ notifications }) => {
      if (notifications.some((x) => x.channelId && !n.channels.some((c) => c.id === x.channelId))) throw new Error('no such channel');
      n.scheduled.push(notifications); n.pending.push(...notifications);
    },
    requestPermissions: async () => { n.asked++; return { display: 'granted' }; },
    checkPermissions: async () => ({ display: 'granted' }),
    addListener: (ev, fn) => { n.listeners[ev] = fn; },
  };
  return n;
};
const local = (ms) => { const d = new Date(ms); const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

(async () => {
  const n = fakeAndroid();
  n.plugin.checkPermissions = async () => ({ display: 'prompt' }); // never asked yet
  const app = loadApp({ fsa: false, before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: n.plugin } }; w.localStorage.setItem('dev_ring', '"todo"'); } });
  const { win, doc } = app;
  const PA = win.PA;
  await tick(50);
  const Native = win.eval('Native');

  const soon = Math.ceil((Date.now() + 2 * 3600000) / 60000) * 60000; // two hours from now, on the minute
  const later = soon + 86400000;
  const t = PA.addTask({ title: 'Pay the bill' });
  PA.Reminders.add(t, { kind: 'at', at: local(later) });
  PA.Reminders.add(t, { kind: 'at', at: local(soon) });
  PA.Reminders.add(t, { kind: 'at', at: local(Date.now() - 3600000) }); // gone by
  t.reminders[2].fired = true;
  const gone = PA.addTask({ title: 'Already done' });
  PA.Reminders.add(gone, { kind: 'at', at: local(soon) });
  gone.done = true;
  PA.render();

  // --- Butler rings them: no choice any more (4 Dec) ---
  check(Native.ring() === 'app' && win.localStorage.getItem('dev_ring') === null, 'Butler rings them; the old choice (dev_ring, here To Do) is forgotten');
  check(n.asked === 1, 'on opening, Android is asked once to allow notifications (never asked before)');
  await tick(1700);
  win.eval('setView')('settings');
  check(!doc.querySelector('[data-input="ring"]') && !/Ring reminders from|To Do/.test(doc.querySelector('#main').textContent), 'Settings has no choice of who rings, and no To Do');
  const first = n.scheduled[n.scheduled.length - 1] || [];
  check(first.length === 2 && first[0].schedule.at.getTime() === soon && first[1].schedule.at.getTime() === later, 'Android gets the task\'s two coming reminders, soonest first (not the one gone off, not a done task\'s)');
  check(first[0].title === 'Pay the bill' && /^Due|^Reminder$/.test(first[0].body) && first[0].extra.task === t.id && first[0].schedule.allowWhileIdle, 'each with the task\'s title, when it\'s due, and which task it is');
  const ch = n.channels.find((c) => c.id === first[0].channelId);
  check(ch && ch.importance === 5 && first.every((x) => x.channelId === ch.id) && n.channels.length === 1, 'they ring on a channel of their own with sound and a pop-up (importance 5), made once');
  check(!ch.sound && !first[0].sound && !(n.deleted || []).length, 'the first app (no chime inside it) isn\'t asked for one, and keeps its channel');
  check(first.every((x) => Number.isInteger(x.id) && x.id > 0 && x.id <= 2147483647) && first[0].id !== first[1].id, 'each with its own whole-number id Android accepts');
  check(/Next: Pay the bill/.test(doc.querySelector('#main').textContent), 'Settings names the next one');

  // --- Something changes: re-planned, replacing what Android had ---
  const calls = n.scheduled.length;
  win.eval('TaskEdit').rename(t, 'Pay the electricity bill');
  win.eval('changed')('tasks');
  PA.render();
  await tick(1700);
  check(n.scheduled.length === calls + 1 && n.pending.length === 2 && n.pending.every((x) => x.title === 'Pay the electricity bill'), 'a change is re-planned a moment later, replacing the old ones (never doubled)');
  PA.render();
  await tick(1700);
  check(n.scheduled.length === calls + 1, 'and nothing is re-planned when nothing changed');

  // A change with no redraw (the task panel), then Butler put away at once: Android has the new time before it pauses.
  const r0 = t.reminders.find((r) => !r.fired && new Date(r.at).getTime() === soon);
  PA.Reminders.replace(t, r0.id, { kind: 'at', at: local(soon + 3600000) });
  win.eval('changed')('tasks');
  Object.defineProperty(doc, 'hidden', { configurable: true, get: () => true });
  doc.dispatchEvent(new win.Event('visibilitychange'));
  await tick(30);
  check(n.pending.some((x) => x.schedule.at.getTime() === soon + 3600000) && !n.pending.some((x) => x.schedule.at.getTime() === soon), 'a changed time reaches Android even when Butler is put away straight after (no redraw, no waiting)');
  check(n.pending.length === 2 && n.channels.length === 1, 'still two, still one channel');
  Object.defineProperty(doc, 'hidden', { configurable: true, get: () => false });

  // --- Pressing one opens its task ---
  n.listeners.localNotificationActionPerformed({ actionId: 'tap', notification: { id: first[0].id, extra: { task: t.id } } });
  await tick(20);
  check(PA.state.openTask === t.id, 'pressing a reminder opens its task');
  win.eval('closeTaskDrawer')();

  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  app.close();

  // --- The app from shell 2 carries its own chime: a channel of its own with that sound, the old silent one removed ---
  const n2 = fakeAndroid();
  const app2 = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile ButlerAndroid/2', before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: n2.plugin } }; w.localStorage.setItem('dev_ring', '"app"'); } });
  await tick(50);
  const t2 = app2.win.PA.addTask({ title: 'Ring with sound' });
  app2.win.PA.Reminders.add(t2, { kind: 'at', at: local(soon) });
  app2.win.eval('changed')('tasks');
  await tick(1700);
  const sent = n2.scheduled[n2.scheduled.length - 1] || [];
  const ch2 = n2.channels.find((c) => c.id === (sent[0] || {}).channelId);
  check(app2.win.eval('Native').shell === 2 && ch2 && ch2.id !== 'butler-reminders' && ch2.sound === 'butler_ring.wav' && ch2.importance === 5, 'the new app rings on a channel with Butler\'s own chime set on it');
  check(sent.length && sent.every((x) => x.sound === 'butler_ring.wav'), 'each reminder names the chime too');
  check((n2.deleted || []).includes('butler-reminders'), 'and the old silent channel is removed');
  check(app2.errors.length === 0, 'no script errors (shell 2)' + (app2.errors[0] ? ': ' + app2.errors[0] : ''));
  app2.close();

  // --- Is it ringing? (4 Dec): what Android holds, the background check's log, a test ring, the check run now ---
  const n3 = fakeAndroid();
  n3.plugin.getPending = async () => ({ notifications: n3.pending.map((x) => ({ id: x.id, title: x.title, schedule: x.schedule })) });
  const now3 = Date.now();
  const runs = [
    { at: now3 - 2 * 3600000, r: 'quiet' },
    { at: now3 - 90 * 60000, r: 'out' },
    { at: now3 - 80 * 60000, r: 'ok', n: 2, g: 1, next: soon },
    { at: now3 - 70 * 60000, r: 'err', e: 'Network is unreachable' },
  ];
  const fired = [];
  const BR = { dispatchEvent: async ({ event, details }) => { fired.push(event); return event === 'sync' ? { auth: null, gave: {}, log: runs } : undefined; } };
  const app3 = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile ButlerAndroid/9', before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: n3.plugin,  CapacitorBackgroundRunner: BR } }; w.localStorage.setItem('dev_ring', '"app"'); } });
  await tick(50);
  const N3 = app3.win.eval('Native');
  const t3 = app3.win.PA.addTask({ title: 'Ring me' });
  app3.win.PA.Reminders.add(t3, { kind: 'at', at: local(soon) });
  app3.win.eval('changed')('tasks');
  await tick(1700);
  app3.win.eval('setView')('settings');
  await N3.peek(true);
  await tick(20);
  const main3 = () => app3.doc.querySelector('#main');
  const held = main3().querySelector('[data-ring-held]');
  check(held && /Ring me/.test(held.textContent) && /\d:\d\d/.test(held.textContent), `the card lists what Android will ring, with its time (${held && held.textContent})`);
  const logEl = main3().querySelector('[data-ring-log]');
  const lines = logEl ? [...logEl.querySelectorAll('li')].map((li) => li.textContent) : [];
  check(lines.length === 4 && /Stopped: Network is unreachable/.test(lines[0]) && /2 coming, the next .*gave Android 1/.test(lines[1]) && /Not signed in/.test(lines[2]) && /Nothing for it to ring/.test(lines[3]), `and the background check's runs in words, newest first (${lines.join(' | ')})`);
  check(/hasn't run it since/.test(main3().querySelector('[data-ring-stale]')?.textContent || ''), 'over an hour since its last run: it says so, and what to check');
  main3().querySelector('[data-action="ring-test"]').click();
  await tick(50);
  const test = n3.pending.find((x) => x.id === N3.TEST_ID);
  check(test && Math.abs(test.schedule.at.getTime() - (Date.now() + 60000)) < 3000 && test.channelId === N3.CHANNEL && test.schedule.allowWhileIdle, 'Test ring in 1 minute: Android is given one a minute from now, on the reminders\' channel');
  check(/A test rings at/.test(app3.doc.body.textContent), 'and it says when, and to close Butler');
  app3.win.PA.Reminders.add(t3, { kind: 'at', at: local(later) });
  app3.win.eval('changed')('tasks');
  await tick(1700);
  check(n3.pending.some((x) => x.id === N3.TEST_ID) && n3.pending.filter((x) => x.title === 'Ring me').length === 2, 'a re-plan after a change leaves the test ring in place');
  fired.length = 0;
  main3().querySelector('[data-action="ring-check"]').click();
  await tick(50);
  check(fired[0] === 'check' && fired.includes('sync'), 'Run the check now runs the background check, then reads its log again');
  check(app3.errors.length === 0, 'no script errors (Ring card)' + (app3.errors[0] ? ': ' + app3.errors[0] : ''));
  app3.close();

  // An app from before the log (shell 8): it says the log needs the new app.
  const n4 = fakeAndroid();
  const app4 = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile ButlerAndroid/8', before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: n4.plugin,  CapacitorBackgroundRunner: { dispatchEvent: async () => ({ gave: {} }) } } }; w.localStorage.setItem('dev_ring', '"app"'); } });
  await tick(50);
  app4.win.eval('setView')('settings');
  check(/needs the latest Butler app \(version 9\)/.test(app4.doc.querySelector('[data-ring-log]')?.textContent || ''), 'an older app: the log needs version 9');
  await tick(50);
  check(app4.errors.length === 0, 'no script errors (older app)' + (app4.errors[0] ? ': ' + app4.errors[0] : ''));
  app4.close();

  // Butler can't reach the background check (4 Dec: the card showed no runs, and the button did nothing): it says why.
  const n5 = fakeAndroid();
  const app5 = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile ButlerAndroid/9', before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: n5.plugin } }; w.localStorage.setItem('dev_ring', '"app"'); } });
  await tick(50);
  app5.win.eval('setView')('settings');
  app5.doc.querySelector('[data-action="ring-check"]').click();
  await tick(50);
  check(/can't find the background check/.test(app5.doc.body.textContent) && /it sees: LocalNotifications/.test(app5.doc.querySelector('[data-ring-note]')?.textContent || ''), 'no background check in the app: the button and the card say so, with what Butler does see');
  app5.close();
  const n7 = fakeAndroid();
  const app7 = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile ButlerAndroid/9', before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: n7.plugin, CapacitorBackgroundRunner: { checkPermissions() {} } } }; w.localStorage.setItem('dev_ring', '"app"'); } });
  await tick(50);
  app7.win.eval('setView')('settings');
  app7.doc.querySelector('[data-action="ring-check"]').click();
  await tick(50);
  check(/found the background check but can't run it \(it offers: checkPermissions\)/.test(app7.doc.querySelector('[data-ring-note]')?.textContent || ''), 'found but with no way to run it: the card says what it offers');
  app7.close();
  const n6 = fakeAndroid();
  const app6 = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile ButlerAndroid/9', before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: n6.plugin,  CapacitorBackgroundRunner: { dispatchEvent: async () => { throw new Error('Runner not found: app.butler.home.check'); } } } }; w.localStorage.setItem('dev_ring', '"app"'); } });
  await tick(50);
  app6.win.eval('setView')('settings');
  await app6.win.eval('Native').peek(true);
  await tick(20);
  check(/couldn't talk to the background check: Runner not found/.test(app6.doc.querySelector('[data-ring-note]')?.textContent || ''), 'Android refusing the check: the card shows what it said');
  check(app6.errors.length === 0, 'no script errors (check unreachable)' + (app6.errors[0] ? ': ' + app6.errors[0] : ''));
  app6.close();


  // --- Version 10 (5 Dec): Butler's own Android code rings them, alarms too; tapping opens the task or event ---
  const n10 = fakeAndroid();
  const sent10 = [];
  const app10 = loadApp({ fsa: false, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile ButlerAndroid/10', before: (w) => { w.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: n10.plugin, ButlerWidgets: { update: async ({ data }) => { sent10.push(JSON.parse(data)); } } } }; } });
  await tick(50);
  const P10 = app10.win.PA;
  const N10 = app10.win.eval('Native');
  P10.state.readOnly = false; // as if signed in: it can edit
  const t10 = P10.addTask({ title: 'Take medicine' });
  P10.Reminders.add(t10, { kind: 'at', at: local(soon) });
  app10.win.eval('changed')('tasks');
  await tick(1700);
  const last10 = () => sent10[sent10.length - 1] || {};
  const r10 = (last10().ring || [])[0];
  check(n10.scheduled.length === 0 && r10 && r10.at === soon && r10.title === 'Take medicine' && r10.link === `task=${t10.id}` && !r10.alarm, 'the reminder goes to Butler\'s own Android code with the widgets\' rows (not the plugin), with a link to its task');
  // how it rings, from the Reminders panel (12 Dec: Notification, Full screen short or long, from a menu)
  app10.win.eval('openTaskDrawer')(t10.id);
  app10.doc.querySelector('#drawer [data-action="rem-panel"]').click();
  const ringBtn = () => app10.doc.querySelector(`#drawer [data-action="rem-alarm"][data-rem="${t10.reminders[0].id}"]`);
  const choose = (btn, k) => { btn.click(); app10.doc.querySelector(`.ring-menu [data-ring="${k}"]`).click(); };
  check(ringBtn() && ringBtn().classList.contains('ring-note') && /Notification/.test(ringBtn().title), 'each reminder set has a ring button in the Reminders panel, saying Notification');
  ringBtn().click();
  const menu = app10.doc.querySelector('.ring-menu');
  check(menu && [...menu.querySelectorAll('[data-ring]')].map((b) => b.dataset.ring).join() === 'note,short,long' && /Full screen: short sound/.test(menu.textContent) && /Full screen: long sound/.test(menu.textContent), 'it opens a menu: Notification, Full screen short sound, Full screen long sound');
  menu.querySelector('[data-ring="long"]').click();
  check(t10.reminders[0].alarm === true && ringBtn().classList.contains('ring-long') && !app10.doc.querySelector('.ring-menu'), 'long sound: stored as alarm true (as before), the button says so');
  await tick(1700);
  check((last10().ring || [])[0]?.alarm === true, 'and Android is told it rings full screen, long');
  await N10.peek(true);
  check((N10.held || []).some((h) => h.title === '⏰ Take medicine' && h.at === soon), '"Android will ring" lists it, marked as an alarm');
  choose(ringBtn(), 'short');
  check(t10.reminders[0].alarm === 'short' && ringBtn().classList.contains('ring-short'), 'short sound: stored as alarm short');
  await tick(1700);
  check((last10().ring || [])[0]?.alarm === 'short', 'and Android is told short');
  choose(ringBtn(), 'note');
  check(!('alarm' in t10.reminders[0]), 'Notification: a plain reminder again');
  app10.win.eval('closeTaskDrawer')();
  // an event's alerts: each with its own ring
  app10.win.eval('openAssetForm')('event', { date: local(soon).slice(0, 10) });
  const ef = app10.doc.querySelector('#modal form');
  ef.elements.time.value = local(soon).slice(11);
  ef.elements.end.value = local(soon).slice(0, 10); // (the end as the start, so the time of day the test runs never matters)
  ef.elements.endTime.value = '';
  check(!ef.elements.alarmOn && ef.elements['alm-10'] && ef.querySelector('[data-ev-panel="alerts"] .ev-pick-row [data-action="ring-pick"]'), 'each alert has its own ring button (like a task\'s reminders)');
  ef.elements['al-60'].checked = true; // a second alert, a plain one
  ef.elements['al-120'] && (ef.elements['al-120'].checked = false);
  const btn10 = ef.elements['alm-10'].parentElement.querySelector('[data-action="ring-pick"]');
  choose(btn10, 'long'); // 10 minutes before rings full screen, long
  check(ef.elements['alm-10'].value === 'long' && btn10.classList.contains('ring-long'), 'picked in the pop-up, the button says it');
  require('./helpers').submitForm(app10.win, 'asset-event', { title: 'Flight' });
  const flight = P10.DB.events.find((x) => x.title === 'Flight');
  check(flight && JSON.stringify(flight.alerts) === JSON.stringify([{ min: 10, alarm: true }, { min: 60 }]), 'only that alert rings full screen');
  app10.win.eval('openAssetForm')('event', { id: flight.id });
  const ef2 = app10.doc.querySelector('#modal form');
  check(ef2.elements['alm-10'].value === 'long' && ef2.elements['alm-60'].value === 'note', 'opened again, each alert keeps its ring');
  choose(ef2.elements['alm-60'].parentElement.querySelector('[data-action="ring-pick"]'), 'short');
  require('./helpers').submitForm(app10.win, 'asset-event', {});
  check(JSON.stringify(P10.DB.events.find((x) => x.id === flight.id).alerts) === JSON.stringify([{ min: 10, alarm: true }, { min: 60, alarm: 'short' }]), 'a short one is stored as alarm short');
  app10.win.eval('closeAssetForm')(true);
  await tick(1700);
  const frs = (last10().ring || []).filter((x) => x.title === 'Flight');
  check(frs.length === 2 && frs.some((x) => x.alarm === true) && frs.some((x) => x.alarm === 'short'), 'Android gets both alerts, long and short');
  const fr = frs.find((x) => x.alarm === true);
  check(fr && fr.alarm && fr.link === `ev=${flight.id}&on=${flight.date}`, 'its alert goes as an alarm, linked to the event and its day');
  N10.openLink(`app.butler.home://open?${fr.link}`);
  check(P10.state.view === 'calendar' && app10.doc.querySelector('#modal form') && P10.state.selectedDay === flight.date, 'tapping it opens the event on its day');
  check(app10.errors.length === 0, 'no script errors (version 10)' + (app10.errors[0] ? ': ' + app10.errors[0] : ''));
  app10.close();
  // --- Not in the app: no switch, desktop notifications as before ---
  const web = loadApp({ fsa: false });
  await tick(50);
  web.win.eval('setView')('settings');
  check(!web.doc.querySelector('[data-input="ring"]') && /Reminders here/.test(web.doc.querySelector('#main').textContent), 'outside the app there\'s no switch; Settings shows "Reminders here" as before');
  check(web.win.eval('Native').ring() === '', 'and nothing rings from Butler there');
  check(web.errors.length === 0, 'no script errors in a browser' + (web.errors[0] ? ': ' + web.errors[0] : ''));
  web.close();
  done();
})();
