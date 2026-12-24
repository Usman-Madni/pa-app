// Calendar events catch up (1 Dec): a kind (event, birthday, holiday), all day or a time, an end (later day and/or
// time), a place, notes, files, a repeat (every N days / weeks / months / years, until a date) and as many alerts as
// wanted. Repeats are worked out, not stored; a monthly or yearly one on a day a month lacks falls on its last day;
// one over several days shows on each. Alerts ring on the laptop while open (once, this device) and go in the ring
// list the Android app and its background check use. Events from before (title,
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

  // --- The pop-up (2 Dec: like the phone's calendar) ---
  PA.state.view = 'calendar';
  PA.state.selectedDay = '2027-03-20';
  PA.render();
  doc.querySelector('#main [data-form-type="event"]').click();
  let form = doc.querySelector('#modal form[data-form="asset-event"]');
  const shown = (p) => !form.querySelector(`[data-ev-panel="${p}"]`).hidden;
  check(form && form.elements.date.value === '2027-03-20' && form.elements.time.value === '08:00' && form.elements.endTime.value === '09:00' && form.elements.end.value === '2027-03-20', 'a new one on another day: 8:00 to 9:00, timed');
  check(!form.elements.allDay.checked && form.elements.allDay.classList.contains('switch') && form.elements['al-10'].checked && /^10 min before$/.test(form.querySelector('[data-ev-alerts-text]').textContent), 'All day is a switch, off; one alert, 10 min before, said on its row');
  check([...form.querySelectorAll('input[name="kind"]')].map((x) => x.value).join() === 'event,birthday,holiday' && form.querySelector('input[name="kind"]:checked').value === 'event', 'the kind is three icons by the title');
  check(shown('main') && !shown('alerts') && !shown('repeat'), 'Alerts and Repeat are closed panels');
  form.querySelector('[data-action="ev-panel"][data-panel="alerts"]').click();
  check(!shown('main') && shown('alerts') && form.querySelector('[data-ev-timed]') && !form.querySelector('[data-ev-timed]').hidden, 'tapping the alerts row opens its panel');
  form.elements['al-5'].checked = true;
  form.elements['al-60'].checked = true;
  form.elements['al-1440'].checked = true;
  // Several customs (4 Dec): Add turns the typed one into a ticked row, ready for another
  form.elements.alN.value = '2';
  form.elements.alUnit.value = '10080';
  form.querySelector('[data-action="ev-custom-add"][data-kind="timed"]').click();
  check(form.elements['al-20160'] && form.elements['al-20160'].checked && form.elements.alN.value === '', 'Add: "2 weeks before" becomes a ticked row, and Custom is empty again');
  form.elements.alN.value = '3';
  form.elements.alUnit.value = '60';
  form.querySelector('[data-ev-panel="alerts"] [data-action="ev-panel"]').click();
  check(shown('main') && form.querySelector('[data-ev-alerts-text]').textContent === '5 min, 10 min, 1 hour, 3 hours, 1 day, 2 weeks before', `back: the row says them all (${form.querySelector('[data-ev-alerts-text]').textContent})`);
  // (12 Dec) the times are picked on the time wheel: hour 1-12, every minute, am or pm
  const tw = form.querySelector('[data-time12="time"]');
  const wheel = (btn, h, m, ap) => {
    btn.click();
    const box = doc.querySelector('#timewheel');
    const item = (k, v) => box.querySelector(`[data-col="${k}"] [data-v="${v}"]`);
    item('h', h).click();
    item('m', m).click();
    item('ap', ap).click();
    box.querySelector('[data-tw="save"]').click();
  };
  tw.querySelector('.tpick-btn').click();
  const box = doc.querySelector('#timewheel');
  check(box && box.querySelectorAll('[data-col="h"] [role="option"]').length === 12 && box.querySelectorAll('[data-col="m"] [role="option"]').length === 60 && box.querySelectorAll('[data-col="ap"] [role="option"]').length === 2,'the start time opens the wheel: hour 1 to 12, every minute, am or pm');
  box.querySelector('[data-tw="cancel"]').click();
  check(!doc.querySelector('#timewheel'), 'Cancel closes it');
  wheel(tw.querySelector('.tpick-btn'), 4, 37, 'pm');
  check(form.elements.time.value === '16:37' && form.elements.endTime.value === '17:37', '4:37 pm is 16:37, and the end moves with it, keeping the hour');
  check(tw.querySelector('.tpick-btn').textContent.trim() === win.eval('fmtTime')('16:37') && /5:37/.test(form.querySelector('[data-time12="endTime"] .tpick-btn').textContent), 'the buttons say the times, 12-hour');
  wheel(tw.querySelector('.tpick-btn'), 12, 30, 'am');
  check(form.elements.time.value === '00:30', '12:30 am is just after midnight');
  wheel(tw.querySelector('.tpick-btn'), 4, 30, 'pm');
  form.elements.time.value = '16:30';
  form.elements.time.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(form.elements.endTime.value === '17:30', 'moving the start moves the end, keeping the hour');
  form.querySelector('[data-action="ev-panel"][data-panel="repeat"]').click();
  form.querySelector('input[name="freq"][value="monthly"]').checked = true;
  form.elements['interval-monthly'].value = '6';
  form.querySelector('input[name="freq"][value="monthly"]').dispatchEvent(new win.Event('change', { bubbles: true }));
  check(!form.querySelector('[data-ev-until]').hidden && form.querySelector('[data-ev-repeat-text]').textContent === 'Every 6 months', 'Repeat: every 6 months, and Until appears');
  form.querySelector('[data-ev-panel="repeat"] [data-action="ev-panel"]').click();
  PA.AT.status = 'ok'; win.eval('FilesUI').refresh(); // a folder chosen: the adding buttons come back in place
  const pick = form.querySelector('[data-pending-files]');
  check(!!pick, 'files can be picked before the first save');
  submitForm(win, 'asset-event', { title: 'Dentist', endTime: '17:15', place: 'Clinic', notes: 'Bring the card' });
  const den = PA.DB.events.find((x) => x.title === 'Dentist');
  check(den && den.time === '16:30' && den.endTime === '17:15' && den.place === 'Clinic' && den.notes === 'Bring the card' && den.repeat.freq === 'monthly' && den.repeat.interval === 6, 'saved with its time, end, place, notes and repeat');
  check(JSON.stringify(den.alerts) === JSON.stringify([{ min: 5 }, { min: 10 }, { min: 60 }, { min: 180 }, { min: 1440 }, { min: 20160 }]), 'several alerts: the ticked ones and both customs (2 weeks, 3 hours)');
  check(!('kind' in den) && !('end' in den) && !('uid' in den), 'nothing kept for what wasn\'t filled in (the same day is no end)');
  check(!doc.querySelector('#modal form[data-form="asset-event"]'), 'Save closes it');

  // --- All day: alerts are days at a time ---
  win.eval('openAssetForm')('event', { date: '2027-03-21' });
  form = doc.querySelector('#modal form[data-form="asset-event"]');
  form.querySelector('input[name="kind"][value="birthday"]').checked = true;
  form.elements.allDay.checked = true;
  form.elements.allDay.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(form.querySelector('[data-time12="time"]').hidden && form.querySelector('[data-ev-timed]').hidden && !form.querySelector('[data-ev-allday]').hidden && form.elements['ad-0'].checked && /^On the day at 9:00\s?am$/i.test(form.querySelector('[data-ev-alerts-text]').textContent), 'All day: no times, and its alerts become On the day at 9 am');
  form.querySelector('input[name="freq"][value="yearly"]').checked = true;
  check(form.elements['adt-0'].value === '09:00' && form.elements['adt-1'].value === '17:00' && form.elements['adt-2'].value === '23:50' && form.elements['adt-4'].value === '09:00' && /Day before/.test(form.elements['ad-2'].parentNode.textContent), 'each all-day row has its own time: on the day 9 am, the day before 5 pm and 11:50 pm, a week 9 am');
  // the day before at 5 pm and at 11:50 pm together, opened again on their own rows
  const two = E.dayRowsFor([E.allDayMin(1, '23:50'), E.allDayMin(1, '17:00'), E.allDayMin(1, '20:00')]);
  check(two.rows[1] === E.allDayMin(1, '17:00') && two.rows[2] === E.allDayMin(1, '23:50') && two.left.length === 1, 'two alerts the day before land on their own rows; a third is a Custom');
  form.elements['ad-1'].checked = true;
  submitForm(win, 'asset-event', { title: 'Ammi birthday', 'adt-1': '23:55' });
  const bd = PA.DB.events.find((x) => x.title === 'Ammi birthday');
  check(bd.kind === 'birthday' && !bd.time && bd.repeat.freq === 'yearly', 'a birthday: all day, every year');
  check(JSON.stringify(bd.alerts.map((a) => E.alertText(a, true))).replace(/\s/g, ' ') === JSON.stringify(['On the day at 11:55 pm', 'Day before at 11:55 pm']).replace(/\s/g, ' ') || /Day before at 11:55/i.test(bd.alerts.map((a) => E.alertText(a, true)).join()), `the day before at 11:55 pm, as the phone has it (${bd.alerts.map((a) => E.alertText(a, true)).join(' | ')})`);
  win.eval('openAssetForm')('event', { id: bd.id });
  form = doc.querySelector('#modal form[data-form="asset-event"]');
  check(form.elements.allDay.checked && form.elements['ad-1'].checked && form.elements['adt-1'].value === '23:55' && form.elements['ad-0'].checked && form.elements['adt-0'].value === '09:00', 'opened again: All day, each row with its own time');
  // two rows at different times, and a Custom with its own time
  form.elements['ad-0'].checked = true;
  submitForm(win, 'asset-event', { 'adt-0': '08:00', 'adt-1': '21:30', adN: '3', adT: '18:00' });
  check(JSON.stringify(bd.alerts.map((a) => E.alertText(a, true).replace(/\s/g, ' '))) === JSON.stringify(['On the day at 8:00 am', 'Day before at 9:30 pm', '3 days before at 6:00 pm']), `each alert keeps its own time (${bd.alerts.map((a) => E.alertText(a, true)).join(', ')})`);
  win.eval('openAssetForm')('event', { id: bd.id });
  form = doc.querySelector('#modal form[data-form="asset-event"]');
  check(form.elements['adt-0'].value === '08:00' && form.elements['adt-1'].value === '21:30' && form.elements['am-' + bd.alerts[2].min]?.checked, 'and shows them so when opened again');
  win.eval('closeAssetForm')(true);

  // --- Mistakes ---
  win.eval('openAssetForm')('event', {});
  submitForm(win, 'asset-event', { title: '' });
  check(/title/.test(doc.querySelector('#modal .form-error').textContent), 'no title: it says so');
  submitForm(win, 'asset-event', { title: 'Backwards', time: '10:00', endTime: '09:00' });
  check(/end before it starts/.test(doc.querySelector('#modal .form-error').textContent), 'an end before the start: it says so');
  win.eval('closeAssetForm')(true);
  win.eval('openAssetForm')('event', { date: '2027-03-10' }); // the app's clock: 8 am on 10 March 2027
  form = doc.querySelector('#modal form[data-form="asset-event"]');
  check(form.elements.time.value === '09:00' && form.elements.endTime.value === '10:00', 'a new one today starts at the next whole hour');
  win.eval('closeAssetForm')(true);
  PA.state.selectedDay = '2027-03-20';

  // --- Alerts ---
  const ring = win.eval('Reminders').ringAll(at(2027, 3, 10, 8));
  const dk = ring.filter((n) => n.event === den.id).map((n) => new Date(n.at).toString().slice(0, 21));
  check(dk.length === 5 && ring.every((n) => n.event ? n.key.startsWith(`ev:${n.event}:`) : true), `the ring list has the event's alerts (${dk.join(' | ')})`);
  const bday = ring.filter((n) => n.event === bd.id);
  check(bday.length >= 1 && bday.some((n) => new Date(n.at).getHours() === 21 && new Date(n.at).getMinutes() === 30), 'an all-day alert rings at its own time');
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

  // --- The Android side rings event alerts with reminders (since 4 Dec Butler always rings both) ---
  const html = fs.readFileSync(path.join(__dirname, '..', 'PA App.html'), 'utf8');
  const runner = fs.readFileSync(path.join(__dirname, '..', 'android-app', 'www', 'runners', 'check.js'), 'utf8');
  check(/const list = this\.plan\(\);/.test(html) && /mode === 'app' \|\| e\.event/.test(runner), 'the app and its background check ring event alerts');
  check(/ring\(\) \{ return this\.on \? 'app' : ''; \}/.test(html) && /ring: this\.ring\(\)/.test(html), 'the background check is always told Butler rings them');
  check((html.match(/ring: Reminders\.ringAll\(\)/g) || []).length === 2, 'both kinds of save write tasks\' reminders and events\' alerts in the ring list');
  done();
})();
