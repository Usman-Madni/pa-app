// Calendar events catch up (1 Dec): a kind (event, birthday, holiday), all day or a time, an end (later day and/or
// time), a place, notes, files, a repeat (every N days / weeks / months / years, until a date) and as many alerts as
// wanted. Repeats are worked out, not stored; a monthly or yearly one on a day a month lacks falls on its last day;
// one over several days shows on each. Alerts ring on the laptop while open (once, this device) and go in the ring
// list the Android app and its background check use (even when To Do rings reminders). Events from before (title,
// date, time only) still work. Deleting sends it to the Bin.
const fs = require('fs');
const path = require('path');
const { loadApp, submitForm, tick, check, done } = require('./helpers');

const at = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

(async () => {
  const app = loadApp({ now: at(2027, 3, 10, 8) });
  const { win, doc, PA } = app;
  await PA.DF.createNew();
  const E = win.eval('Events');
  const add = (x) => { const e = E.add(x); win.eval('changed')('events'); return e; };
  const days = (from, to, e) => E.occurrences(from, to, [e]).map((o) => o.date);

  // --- Repeats and spans ---
  const fort = add({ title: 'Book club', date: '2027-03-03', time: '19:00', repeat: { freq: 'weekly', interval: 2, until: '2027-04-30' } });
  check(JSON.stringify(days('2027-03-01', '2027-05-31', fort)) === JSON.stringify(['2027-03-03', '2027-03-17', '2027-03-31', '2027-04-14', '2027-04-28']), 'every 2 weeks, until its last date');
  const rent = add({ title: 'Month end', date: '2027-01-31', repeat: { freq: 'monthly', interval: 1 } });
  check(JSON.stringify(days('2027-02-01', '2027-04-30', rent)) === JSON.stringify(['2027-02-28', '2027-03-31', '2027-04-30']), 'monthly on the 31st: the last day of a shorter month');
  const leap = add({ title: 'Leap birthday', kind: 'birthday', date: '2024-02-29', repeat: { freq: 'yearly', interval: 1 } });
  check(JSON.stringify(days('2027-01-01', '2028-12-31', leap)) === JSON.stringify(['2027-02-28', '2028-02-29']), 'yearly on 29 Feb: the 28th in other years');
  const trip = add({ title: 'Trip', date: '2027-03-09', end: '2027-03-12' });
  check(E.on('2027-03-11').some((o) => o.e === trip) && !E.on('2027-03-13').some((o) => o.e === trip), 'one over several days shows on each of them');
  const old = add({ title: 'Old style', date: '2027-03-10', time: '15:00' });
  check(E.on('2027-03-10').some((o) => o.e === old && o.time === '15:00'), 'an event from before (title, date, time) still shows');
  const daily = add({ title: 'Walk', date: '2001-01-01', time: '06:00', repeat: { freq: 'daily', interval: 1 } });
  const t0 = Date.now();
  check(E.on('2040-06-15').some((o) => o.e === daily) && Date.now() - t0 < 200, 'a daily one from years back is found quickly');

  // --- My Day and the calendar ---
  const items = win.eval('itemsForDay')('2027-03-17');
  check(items.some((i) => i.kind === 'event' && i.title === 'Book club' && i.time === '19:00'), 'a repeat\'s showing is on the calendar');
  const p = win.eval('todayPlan')(new Date(at(2027, 3, 10, 8)));
  const ids = [...p.timed, ...p.anyTime].filter((x) => x.kind === 'event').map((x) => x.e.title);
  check(ids.includes('Trip') && ids.includes('Old style') && ids.includes('Walk'), `My Day has today's events, repeats and ones over several days (${ids.join(', ')})`);
  check(p.coming.some((x) => x.kind === 'event' && x.e.title === 'Walk' && x.date === '2027-03-11'), 'and Coming up has the next ones');

  // --- The pop-up ---
  PA.state.view = 'calendar';
  PA.state.selectedDay = '2027-03-20';
  PA.render();
  doc.querySelector('#main [data-form-type="event"]').click();
  const form = doc.querySelector('#modal form[data-form="asset-event"]');
  check(form && form.elements.date.value === '2027-03-20', 'With details… opens the event pop-up on the day picked');
  form.elements.allDay.checked = false;
  form.elements['al-1440'].checked = true;
  form.elements['al-10'].checked = true;
  form.elements['al-0'].checked = false;
  submitForm(win, 'asset-event', { title: 'Dentist', time: '16:30', endTime: '17:15', place: 'Clinic', freq: 'monthly', interval: '6', alN: '3', alUnit: '60', notes: 'Bring the card' });
  const den = PA.DB.events.find((x) => x.title === 'Dentist');
  check(den && den.time === '16:30' && den.endTime === '17:15' && den.place === 'Clinic' && den.notes === 'Bring the card' && den.repeat.freq === 'monthly' && den.repeat.interval === 6, 'saved with its time, end, place, notes and repeat');
  check(JSON.stringify(den.alerts) === JSON.stringify([{ min: 10 }, { min: 180 }, { min: 1440 }]), 'several alerts: 10 min, the one typed (3 hours) and a day before');
  check(!('kind' in den) && !('end' in den) && !('uid' in den), 'nothing kept for what wasn\'t filled in');
  check(doc.querySelector('#modal form[data-form="asset-event"]') && /Photos and files/.test(doc.querySelector('#modal').textContent), 'a new one stays open, ready for its files');
  win.eval('closeAssetForm')(true);
  win.eval('openAssetForm')('event', { date: '2027-03-21' });
  submitForm(win, 'asset-event', { title: 'Ammi birthday', kind: 'birthday', freq: 'yearly' });
  const bd = PA.DB.events.find((x) => x.title === 'Ammi birthday');
  check(bd.kind === 'birthday' && !bd.time && bd.repeat.freq === 'yearly', 'a birthday: all day, every year');
  win.eval('closeAssetForm')(true);
  win.eval('openAssetForm')('event', {});
  submitForm(win, 'asset-event', { title: '' });
  check(/title/.test(doc.querySelector('#modal .form-error').textContent), 'no title: it says so');
  win.eval('closeAssetForm')(true);

  // --- Alerts ---
  const ring = win.eval('Reminders').ringAll(at(2027, 3, 10, 8));
  const dk = ring.filter((n) => n.event === den.id).map((n) => new Date(n.at).toString().slice(0, 21));
  check(dk.length === 3 && ring.every((n) => n.event ? n.key.startsWith(`ev:${n.event}:`) : true), `the ring list has the event's alerts (${dk.join(' | ')})`);
  const bday = ring.filter((n) => n.event === bd.id);
  check(bday.length === 1 && new Date(bday[0].at).getHours() === 9, 'a new all-day one alerts at 9 am on the day');
  const soon = add({ title: 'Call', date: '2027-03-10', time: '08:05', alerts: [{ min: 0 }] });
  const popped = [];
  win.notify = (t, b) => popped.push(`${t}|${b}`);
  PA.DB.events = PA.DB.events.filter((x) => x !== soon);
  PA.DB.events.push(soon);
  win.eval('checkEventAlerts')();
  check(!popped.length, 'before its time: nothing');
  const realNow = win.Date.now;
  win.Date.now = () => at(2027, 3, 10, 8, 6);
  win.eval('checkEventAlerts')();
  win.eval('checkEventAlerts')();
  win.Date.now = realNow;
  check(popped.length === 1 && /^Call\|/.test(popped[0]), 'at its time it goes off on the laptop, once');

  // --- Delete: to the Bin ---
  win.eval('openAssetForm')('event', { id: den.id });
  doc.querySelector('#modal [data-action="delete-event"]').click();
  check(!PA.DB.events.some((x) => x.id === den.id) && PA.DB.trash.some((t) => t.kind === 'events' && t.item.id === den.id), 'Delete sends it (every showing) to the Bin');
  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  app.close();

  // --- The Android side rings event alerts even when To Do rings reminders ---
  const html = fs.readFileSync(path.join(__dirname, '..', 'PA App.html'), 'utf8');
  const runner = fs.readFileSync(path.join(__dirname, '..', 'android-app', 'www', 'runners', 'check.js'), 'utf8');
  check(/this\.plan\(\)\.filter\(\(n\) => this\.ring\(\) === 'app' \|\| n\.event\)/.test(html) && /mode === 'app' \|\| e\.event/.test(runner), 'the app and its background check ring event alerts either way');
  check(/eventAlerts: Events\.ringList\(/.test(html) && /mode !== 'app' && !kvGet\('eventAlerts'\)\) return resolve\(\)/.test(runner), 'with To Do ringing reminders, the check goes online only when events have alerts coming');
  check((html.match(/ring: Reminders\.ringAll\(\)/g) || []).length === 2, 'both kinds of save write tasks\' reminders and events\' alerts in the ring list');
  done();
})();
