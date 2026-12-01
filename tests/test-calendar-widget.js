// The calendar widget (Android app round 8, 1 Dec), like the phone's own: this month from Monday and today's things
// beside it, with + to add an event. Butler works out every day (today, Sundays, holidays and Islamic days, something
// on, something due, Ramadan) and today's rows (Islamic days, late and today's tasks, events with their kind) and sends
// them with the widgets' rows; Android only draws them. Tapping a day opens it in the Calendar; + opens a new event.
const fs = require('fs');
const path = require('path');
const { loadApp, tick, check, done } = require('./helpers');

(async () => {
  const H0 = loadApp({});
  await tick(20); // started up
  const eidFitr = H0.win.eval('Hijri').toISO(1448, 10, 1);
  H0.close();
  const now = new Date(`${eidFitr}T09:00`);
  const app = loadApp({ now: now.getTime() });
  const { win, doc, PA } = app;
  await PA.DF.createNew();
  const E = win.eval('Events');
  E.add({ title: 'Lunch', date: eidFitr, time: '13:00' });
  E.add({ title: 'Sam birthday', kind: 'birthday', date: eidFitr });
  const later = PA.toISO(new Date(now.getFullYear(), now.getMonth(), 20));
  E.add({ title: 'A holiday', kind: 'holiday', date: later });
  PA.addTask({ title: 'Pay bill', due: `${eidFitr}T23:59` });
  win.eval('changed')('events');
  const N = win.eval('Native');
  const cal = N.calendarData(now);

  // --- The month ---
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  check(cal.days.length === 42 && new Date(`${cal.days[0].iso}T12:00`).getDay() === 1 && cal.days[0].iso <= PA.toISO(first) && cal.days.every((d, i) => d.sun === (i % 7 === 6)), '42 days from the Monday on or before the 1st; Sundays marked');
  const td = cal.days.find((d) => d.today);
  check(td && td.iso === eidFitr && td.hol && td.ev && td.task, 'today: Eid (a holiday), an event and a task due');
  check(cal.days.find((d) => d.iso === later).hol && cal.days.filter((d) => d.other).every((d) => d.iso.slice(0, 7) !== eidFitr.slice(0, 7)), 'an imported holiday marked; days of other months say so');
  check(cal.month === first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) && /Shawwal 1448/.test(cal.hijri), `named for the month, with today's Islamic date (${cal.hijri})`);
  const ramDay = cal.days.find((d) => d.ram);
  check(!ramDay || win.eval('Hijri').parts(ramDay.iso).month === 9, 'Ramadan days are Ramadan\'s');

  // --- Today's things ---
  const rows = cal.rows;
  check(rows[0].t === 'Eid ul-Fitr' && rows[0].k === 'holiday', 'first: today\'s Islamic day, as a holiday');
  check(rows.some((r) => r.t === 'Lunch' && r.s === win.eval('fmtTime')('13:00') && r.k === 'event') && rows.some((r) => r.t === 'Sam birthday' && r.k === 'birthday' && r.s === 'All day'), 'events with their time (or All day) and kind');
  check(rows.some((r) => r.t === 'Pay bill' && r.id && r.ask === false), 'today\'s tasks, with their tick');
  const sent = JSON.parse(N.widgetData());
  check(sent.calendar && sent.calendar.days.length === 42, 'it goes with the widgets\' rows');

  // --- Opening Butler from it ---
  N.openLink(`app.butler.home://open?day=${later}`);
  await tick(10);
  check(PA.state.view === 'calendar' && PA.state.selectedDay === later && doc.querySelector('.day-panel.open'), 'a day opens it in the Calendar');
  N.openLink('app.butler.home://open?event=new');
  await tick(10);
  check(doc.querySelector('#modal form[data-form="asset-event"]') && doc.querySelector('#modal form').elements.date.value === eidFitr, '+ opens a new event for today');
  win.eval('closeAssetForm')(true);
  N.openLink('app.butler.home://open?view=calendar');
  check(PA.state.view === 'calendar', 'its name opens the Calendar');
  app.close();

  // --- The Android side ---
  const dir = path.join(__dirname, '..', 'android-app');
  const rd = (...p) => fs.readFileSync(path.join(dir, ...p), 'utf8');
  const layout = rd('res', 'layout', 'widget_calendar.xml');
  check(Array.from({ length: 42 }, (_, i) => `@+id/cal_${i}"`).every((x) => layout.includes(x)) && /@\+id\/cal_add/.test(layout) && /@\+id\/widget_list/.test(layout), 'its layout: 42 days, +, and the list');
  check(/\.CalendarWidget"[\s\S]*calendar_widget_info/.test(rd('native', 'manifest-widgets.xml')) && fs.existsSync(path.join(dir, 'res', 'xml', 'calendar_widget_info.xml')), 'it\'s in the widget picker');
  const java = rd('native', 'Widgets.java').replace(/\/\/.*$/gm, '');
  check(/optJSONObject\("calendar"\)/.test(java) && /"day=" \+ x\.optString\("iso"\)/.test(java) && /"event=new"/.test(java), 'Android draws Butler\'s days, a day opens it, + adds an event');
  check(/cal_holiday/.test(rd('res', 'values', 'widget_colors.xml')) && /cal_holiday/.test(rd('res', 'values-night', 'widget_colors.xml')), 'its colours, light and dark');
  done();
})();
