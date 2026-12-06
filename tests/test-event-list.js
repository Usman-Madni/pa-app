// The Calendar as a list (6 Dec): a Month | List switch kept on this device; every event, birthday and holiday once
// (a repeating one is one row) with its next date, soonest first, how it repeats and until when, its alerts;
// Butler's own Islamic days as holidays; filters and a search; ended repeats and past one-offs only with Show past;
// tapping opens the event; ticks delete several at once into the Bin, with Undo. Importing a Birthdays calendar joins
// a birthday Google split in pieces into one, every year with no end. Read-only: no ticks. All test data is made up.
const { loadApp, tick, check, done } = require('./helpers');

const at = (y, m, d, h = 0) => new Date(y, m - 1, d, h).getTime();

(async () => {
  const app = loadApp({ now: at(2027, 3, 10, 9) });
  const { win, doc, PA } = app;
  await PA.DF.createNew();
  const E = win.eval('Events');
  const add = (x) => E.add(x);
  add({ title: 'Dentist', date: '2027-03-20', time: '10:30', alerts: [{ min: 60 }, { min: 10, alarm: true }] });
  add({ title: 'Ali Example', kind: 'birthday', date: '1990-04-15', repeat: { freq: 'yearly', interval: 1, until: '' } });
  add({ title: 'Zara Example', kind: 'birthday', date: '1995-06-01', repeat: { freq: 'yearly', interval: 1, until: '2026-06-01' } });
  add({ title: 'Sam Example', kind: 'birthday', date: '1992-03-01', repeat: { freq: 'yearly', interval: 1, until: '2030-01-01' } });
  add({ title: 'Labour Day', kind: 'holiday', date: '2026-05-01', repeat: { freq: 'yearly', interval: 1, until: '' } });
  add({ title: 'Old trip', date: '2027-01-05', end: '2027-01-08' });
  add({ title: 'Book club', date: '2027-01-06', time: '19:00', repeat: { freq: 'weekly', interval: 2, until: '' } });
  win.eval('changed')('events');

  // --- The switch ---
  PA.state.view = 'calendar';
  PA.render();
  check(doc.querySelector('.cal-grid') && doc.querySelector('[data-action="cal-mode"][data-mode="month"]').classList.contains('active'), 'the Calendar opens on Month');
  doc.querySelector('[data-action="cal-mode"][data-mode="list"]').click();
  check(!doc.querySelector('.cal-grid') && doc.querySelector('.ev-list') && PA.device.get('calView') === 'list', 'List swaps the grid for the list, kept on this device');

  // --- The rows ---
  const rows = () => [...doc.querySelectorAll('.ev-list li[data-q]')].filter((l) => !l.hidden);
  const text = (l) => l.textContent.replace(/\s+/g, ' ').trim();
  const titles = () => rows().map((l) => l.querySelector('.tt').textContent);
  const shown = titles();
  check(shown.filter((t) => t === 'Book club').length === 1 && shown.filter((t) => t === 'Ali Example').length === 1, 'a repeating one is one row');
  const order = ['Book club', 'Dentist', 'Ali Example', 'Labour Day', 'Sam Example'].map((t) => shown.indexOf(t));
  check(order.every((x, i) => x >= 0 && (!i || x > order[i - 1])), `soonest next date first (${shown.join(', ')})`);
  const row = (t) => rows().find((l) => l.querySelector('.tt').textContent === t);
  check(/Wed, 17 Mar/.test(text(row('Book club'))) && /Every 2 weeks/.test(text(row('Book club'))), `its next date and how it repeats (${text(row('Book club'))})`);
  check(/until/.test(text(row('Sam Example'))) && /2030/.test(text(row('Sam Example'))), `a repeat with an end says until when (${text(row('Sam Example'))})`);
  check(/2 alerts/.test(text(row('Dentist'))) && row('Dentist').querySelector('use[href="#i-alarm"]'), 'its alerts, marked when one rings as an alarm');
  check(row('Ali Example').querySelector('use[href="#i-cake"]') && row('Labour Day').querySelector('use[href="#i-flag"]'), 'each kind with its mark');
  const islamic = rows().filter((l) => l.querySelector('use[href="#i-moon"]'));
  check(islamic.length >= 5 && islamic.every((l) => l.classList.contains('ev-holiday') && !l.querySelector('[data-ev-pick]')), `Butler's own Islamic days are listed as holidays, with no tick (${islamic.length})`);
  check(!shown.includes('Zara Example') && !shown.includes('Old trip'), 'an ended repeat and a past one-off are left out');

  // --- Show past ---
  const pastBtn = doc.querySelector('[data-action="cal-past"]');
  check(/Show past \(2\)/.test(pastBtn.textContent), 'Show past says how many');
  pastBtn.click();
  check(/Ended Mon, 1 Jun 2026/.test(text(row('Zara Example'))) && /Was on Tue, 5 Jan/.test(text(row('Old trip'))), `the past ones, saying when they ended (${text(row('Zara Example'))})`);
  doc.querySelector('[data-action="cal-past"]').click();
  check(!row('Zara Example'), 'Hide past');

  // --- Filters and search ---
  doc.querySelector('[data-action="cal-kind"][data-kind="birthday"]').click();
  check(titles().join() === 'Ali Example,Sam Example', `Birthdays only (${titles().join()})`);
  doc.querySelector('[data-action="cal-kind"][data-kind="holiday"]').click();
  check(titles().includes('Labour Day') && titles().length === 1 + islamic.length, 'Holidays: yours and the Islamic days');
  doc.querySelector('[data-action="cal-kind"][data-kind="all"]').click();
  const q = doc.querySelector('[data-cal-q]');
  q.value = 'example';
  q.dispatchEvent(new win.Event('input', { bubbles: true }));
  check(titles().join() === 'Ali Example,Sam Example', 'the search finds by name as you type');
  PA.render();
  check(doc.querySelector('[data-cal-q]').value === 'example' && titles().length === 2, 'and stays after a redraw');
  q.value = '';
  doc.querySelector('[data-cal-q]').value = '';
  doc.querySelector('[data-cal-q]').dispatchEvent(new win.Event('input', { bubbles: true }));

  // --- Opening ---
  row('Dentist').querySelector('.body').click();
  check(doc.querySelector('#modal') && /Dentist/.test(doc.querySelector('#modal').innerHTML), 'tapping a row opens the event');
  win.eval('closeAssetForm')(true);
  islamic[0] && rows().find((l) => l.querySelector('use[href="#i-moon"]')).querySelector('.body').click();
  check(doc.querySelector('.cal-grid') && PA.device.get('calView') === 'month' && PA.state.selectedDay > '2027-03-09', 'an Islamic day opens that day on the month');
  doc.querySelector('[data-action="cal-mode"][data-mode="list"]').click();

  // --- Ticks and Delete ---
  const del = () => doc.querySelector('[data-action="ev-delete-picked"]');
  check(del().disabled, 'Delete waits for a tick');
  for (const t of ['Book club', 'Dentist']) { const c = row(t).querySelector('[data-ev-pick]'); c.checked = true; c.dispatchEvent(new win.Event('change', { bubbles: true })); }
  check(!del().disabled && /Delete 2/.test(del().textContent), 'it counts the ticks');
  del().click();
  await tick(5);
  check(!PA.DB.events.some((e) => ['Book club', 'Dentist'].includes(e.title)) && PA.DB.trash.filter((x) => x.kind === 'events').length === 2, 'both go to the Bin');
  check(/Deleted 2 events/.test(doc.querySelector('#toasts').textContent), 'with an Undo message');
  doc.querySelector('#toasts [data-action="trash-undo"]').click();
  await tick(5);
  check(PA.DB.events.filter((e) => ['Book club', 'Dentist'].includes(e.title)).length === 2, 'Undo brings them back');

  // --- Importing a Birthdays calendar: pieces joined ---
  const ics = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Birthdays',
    'BEGIN:VEVENT', 'UID:p1-test', 'DTSTART;VALUE=DATE:20150709', 'SUMMARY:Noor Example', 'RRULE:FREQ=YEARLY;UNTIL=20220709', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:p2-test', 'DTSTART;VALUE=DATE:20230709', 'SUMMARY:Noor Example', 'RRULE:FREQ=YEARLY;UNTIL=20250709', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:p3-test', 'DTSTART;VALUE=DATE:20200310', 'SUMMARY:Hana Example', 'RRULE:FREQ=YEARLY;UNTIL=20240310', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const I = win.eval('Ics');
  const plan = I.plan(I.parse(ics), 'birthday');
  const noor = plan.find((g) => g.title === 'Noor Example');
  check(noor.events.length === 1 && noor.events[0].date === '2015-07-09' && noor.events[0].repeat.freq === 'yearly' && !noor.events[0].repeat.until, 'two pieces of one birthday join into one, every year with no end, from the first');
  const hana = plan.find((g) => g.title === 'Hana Example');
  check(hana.events.length === 1 && !hana.events[0].repeat.until && hana.events[0].uid === 'p3-test', 'a single piece with an end: every year with no end');
  I.add(plan);
  win.eval('changed')('events');
  check(I.plan(I.parse(ics), 'birthday').length === 0, 'the same file again: nothing twice');

  // --- (6 Dec) The Islamic days become real holiday events, once ---
  const ID = win.eval('IslamicDays');
  const before = PA.DB.events.length;
  check(PA.DF.status === 'ok' && ID.ensure() && ID.made(), 'with the data file there, Butler makes them');
  const isl = PA.DB.events.filter((e) => e.id.startsWith('isl-'));
  check(isl.length === 15 && PA.DB.events.length === before + 15 && isl.every((e) => e.kind === 'holiday' && e.hijri && e.repeat.freq === 'yearly'), `every Islamic day as a yearly holiday by the Islamic date (${isl.length})`);
  const miraj = isl.find((e) => e.hijri.month === 7 && e.hijri.day === 26);
  check(miraj.title === 'Shab-e-Miraj' && /evening/.test(miraj.notes), 'a night is named plainly, its evening in the notes');
  check(!ID.ensure() && PA.DB.events.filter((e) => e.id.startsWith('isl-')).length === 15, 'made once');
  check(ID.on('2027-03-10').length === 0 && EventList_rows().length === 15, 'the built-in ones aren\'t drawn any more: they\'re events');
  function EventList_rows() { return win.eval('EventList').rows('holiday').coming.filter((r) => r.e && r.e.id.startsWith('isl-')); }
  doc.querySelector('[data-action="cal-kind"][data-kind="holiday"]').click();
  const mr = rows().find((l) => l.querySelector('.tt').textContent === 'Shab-e-Miraj');
  check(mr && mr.querySelector('[data-ev-pick]') && /26 Rajab 1449 · ≈ /.test(text(mr)), `in the list with a tick and its Islamic date, ≈ or = the day (${mr && text(mr)})`);
  win.eval('Hijri').settle(1449, 7, win.eval('Hijri').toISO(1449, 7, 1));
  win.eval('changed')('hijriFix');
  PA.render();
  check(/26 Rajab 1449 · = /.test(text(rows().find((l) => l.querySelector('.tt').textContent === 'Shab-e-Miraj'))), 'a month settled by a moon answer: =');
  rows().find((l) => l.querySelector('.tt').textContent === 'Shab-e-Miraj').querySelector('.body').click();
  check(doc.querySelector('#modal form[data-form="asset-event"]')?.elements.title.value === 'Shab-e-Miraj', 'it opens like any event, to rename or give alerts');
  win.eval('closeAssetForm')(true);
  PA.DB.events = PA.DB.events.filter((e) => e !== miraj);
  win.eval('changed')('events');
  PA.DB.deleted = [];
  check(!ID.ensure() && !PA.DB.events.some((e) => e.id === miraj.id), 'one deleted never comes back, even once the deletion marks are gone');
  doc.querySelector('[data-action="cal-kind"][data-kind="all"]').click();

  // --- Read-only: no ticks ---
  app.close();
  const ro = loadApp({ now: at(2027, 3, 10, 9), query: '?readonly' });
  ro.PA.device.set('calView', 'list');
  ro.PA.state.view = 'calendar';
  ro.PA.render();
  check(!ro.win.eval('IslamicDays').ensure() && !ro.PA.DB.events.length, 'a read-only copy doesn\'t make the Islamic days');
  const fresh = loadApp({ now: at(2027, 3, 10, 9) });
  check(!fresh.win.eval('IslamicDays').ensure() && !fresh.PA.DB.events.length && fresh.win.eval('IslamicDays').on(fresh.win.eval('Hijri').toISO(1448, 10, 1)).includes('Eid ul-Fitr'), 'nor a fresh browser with no data file (it still draws them)');
  fresh.close();
  check(ro.doc.querySelector('.ev-list') && ro.win.getComputedStyle(ro.doc.querySelector('[data-action="ev-delete-picked"]')).display === 'none', 'read-only: the list shows, Delete doesn\'t');
  check(app.errors.length === 0 && ro.errors.length === 0, 'no script errors' + (app.errors[0] || ro.errors[0] ? ': ' + (app.errors[0] || ro.errors[0]) : ''));
  ro.close();
  done();
})();
