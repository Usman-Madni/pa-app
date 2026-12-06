// Importing a calendar (1 Dec): Google Calendar's export (.ics) and its holiday calendar's iCal file. Each event keeps
// its time, end, place, notes, repeat and alerts; a UTC time moves to this device's; an all-day event's end is the
// day before Google's; changed or cancelled single showings are left out and counted; a repeat Butler can't hold is
// simplified and counted. Holidays: the same date every year becomes one yearly holiday; Google's Islamic days are
// offered unticked (Butler marks its own). Importing again adds nothing twice. All test data is made up.
const { loadApp, tick, check, done } = require('./helpers');

const mine = [
  'BEGIN:VCALENDAR', 'X-WR-CALNAME:me@example.com',
  'BEGIN:VEVENT', 'UID:a1-test', 'DTSTART:20270310T040000Z', 'DTEND:20270310T050000Z', 'SUMMARY:Standup\\, weekly', 'LOCATION:Office', 'DESCRIPTION:Line one\\nLine two',
  'RRULE:FREQ=WEEKLY;INTERVAL=1;UNTIL=20270630T000000Z', 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'END:VALARM', 'BEGIN:VALARM', 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a2-test', 'DTSTART;VALUE=DATE:20270318', 'DTEND;VALUE=DATE:20270321', 'SUMMARY:Family trip', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a3-test', 'DTSTART;VALUE=DATE:20200626', 'DTEND;VALUE=DATE:20200627', 'SUMMARY:Sam\'s birthday', 'RRULE:FREQ=YEARLY', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a1-test', 'RECURRENCE-ID:20270317T040000Z', 'DTSTART:20270317T050000Z', 'SUMMARY:Standup moved', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a4-test', 'DTSTART;TZID=Asia/Example:20270401T090000', 'SUMMARY:Gym', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=6', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a5-test', 'DTSTART;VALUE=DATE:20270401', 'SUMMARY:Cancelled thing', 'STATUS:CANCELLED', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a6-test', 'DTSTART;VALUE=DATE:20270402', 'SUMMARY:A very long', '  folded title', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');
const hol = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Holidays in Example Land'];
let n = 0;
const day = (date, title) => hol.push('BEGIN:VEVENT', `UID:h${++n}-test`, `DTSTART;VALUE=DATE:${date}`, `SUMMARY:${title}`, 'END:VEVENT');
for (const y of [2026, 2027, 2028]) { day(`${y}0906`, 'Defence Day'); day(`${y}0501`, 'Labour Day'); }
day('20270310', 'Eid ul-Fitr'); day('20280228', 'Eid ul-Fitr');
day('20260904', 'Janmashtami'); day('20270825', 'Janmashtami');
day('20260826', "Prophet Muhammad's Birthday");
hol.push('END:VCALENDAR');

(async () => {
  const app = loadApp({ now: new Date(2027, 2, 1, 9).getTime() });
  const { win, doc, PA } = app;
  await PA.DF.createNew();
  const I = win.eval('Ics');

  // --- Reading a file ---
  const p = I.parse(mine);
  const by = (t) => p.events.find((e) => e.title === t);
  check(p.name === 'me@example.com' && p.events.length === 5, `its events (${p.events.length}), a changed showing and a cancelled one left out`);
  check(p.skipped === 2, 'and counted');
  const su = by('Standup, weekly');
  const local = new Date(Date.UTC(2027, 2, 10, 4));
  check(su && su.date === PA.toISO(local) && su.time === `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`, 'a UTC time moves to this device\'s time');
  check(su.place === 'Office' && su.notes === 'Line one\nLine two' && su.repeat.freq === 'weekly' && su.repeat.until === '2027-06-30', 'its place, notes (with line breaks) and repeat until a date');
  check(JSON.stringify(su.alerts) === JSON.stringify([{ min: 10 }, { min: 1440 }]), 'both alerts');
  const trip = by('Family trip');
  check(trip.date === '2027-03-18' && trip.end === '2027-03-20' && !trip.time, 'an all-day one over three days ends the day before Google\'s end');
  check(by('Sam\'s birthday').repeat.freq === 'yearly', 'a yearly one');
  const gym = by('Gym');
  check(gym.time === '09:00' && gym.repeat.until && p.simplified === 1, 'a weekly on several days is simplified (and counted), its count turned into an end date');
  check(by('A very long folded title'), 'a folded line is joined');

  // --- The pop-up: a calendar of events ---
  PA.state.view = 'calendar';
  PA.render();
  doc.querySelector('#main [data-form-type="event-import"]').click();
  const input = doc.querySelector('#modal [data-input="ics-file"]');
  const pick = async (text, name) => {
    Object.defineProperty(input, 'files', { value: [new win.File([text], name, { type: 'text/calendar' })], configurable: true });
    input.dispatchEvent(new win.Event('change', { bubbles: true }));
    await tick(30);
  };
  await pick(mine, 'me.ics');
  check(/5 events to add/.test(doc.querySelector('#modal [data-ics-count]')?.textContent || '') && doc.querySelector('#modal [data-ics-kind]').value === '', 'it says what it will add');
  const evRows = [...doc.querySelectorAll('#modal .ics-list label')];
  check(evRows.length === 5 && evRows.every((l) => l.querySelector('input').checked), 'every event is listed, ticked');
  check(/repeats/.test(evRows.find((l) => /Standup/.test(l.textContent)).textContent) && /alerts/.test(evRows.find((l) => /Standup/.test(l.textContent)).textContent), 'with what repeats and has alerts');
  doc.querySelector('#modal [data-action="ics-none"]').click();
  check(evRows.every((l) => !l.querySelector('input').checked), 'Tick none unticks them all');
  doc.querySelector('#modal [data-action="ics-all"]').click();
  check(evRows.every((l) => l.querySelector('input').checked), 'Tick all ticks them again');
  evRows.find((l) => /Gym/.test(l.textContent)).querySelector('input').checked = false;
  doc.querySelector('#modal form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  await tick(10);
  const got = PA.DB.events.filter((e) => e.uid && e.uid.endsWith('-test'));
  check(got.length === 4 && got.every((e) => !e.kind) && !got.some((e) => e.title === 'Gym'), 'Import adds the ticked ones as events; the unticked one is left out');
  check(PA.DB.events.find((e) => e.title === 'Family trip').end === '2027-03-20', 'kept as read');

  // --- Again: nothing twice ---
  win.eval('openAssetForm')('event-import', {});
  const input2 = doc.querySelector('#modal [data-input="ics-file"]');
  Object.defineProperty(input2, 'files', { value: [new win.File([mine], 'me.ics')], configurable: true });
  input2.dispatchEvent(new win.Event('change', { bubbles: true }));
  await tick(30);
  const left = [...doc.querySelectorAll('#modal .ics-list label')].map((l) => l.textContent);
  check(left.length === 1 && /Gym/.test(left[0]), `the same file again: only the one left out is offered (${left.length})`);
  win.eval('closeAssetForm')(true);

  // --- Holidays ---
  win.eval('openAssetForm')('event-import', {});
  const input3 = doc.querySelector('#modal [data-input="ics-file"]');
  Object.defineProperty(input3, 'files', { value: [new win.File([hol.join('\r\n')], 'holidays.ics')], configurable: true });
  input3.dispatchEvent(new win.Event('change', { bubbles: true }));
  await tick(30);
  const rows = [...doc.querySelectorAll('#modal .ics-list label')].map((l) => ({ t: l.textContent.replace(/\s+/g, ' ').trim(), on: l.querySelector('input').checked }));
  check(doc.querySelector('#modal [data-ics-kind]').value === 'holiday', 'a holiday calendar is seen as holidays');
  check(rows.find((r) => /^Defence Day every year/.test(r.t))?.on && rows.find((r) => /^Labour Day every year/.test(r.t))?.on, `the same date every year: one yearly holiday, ticked (${rows.map((r) => r.t).join(' | ')})`);
  check(rows.filter((r) => /Eid ul-Fitr|Prophet Muhammad/.test(r.t)).every((r) => !r.on && /Butler marks this itself/.test(r.t)), 'Google\'s Islamic days: unticked, Butler marks its own');
  check(rows.find((r) => /^Janmashtami 2 times/.test(r.t))?.on, 'one on a different date each year comes as it is, ticked');
  doc.querySelector('#modal form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  await tick(10);
  const dd = PA.DB.events.filter((e) => e.title === 'Defence Day');
  check(dd.length === 1 && dd[0].kind === 'holiday' && dd[0].repeat.freq === 'yearly' && dd[0].date === '2026-09-06', 'Defence Day: one yearly holiday from its first year');
  check(win.eval('Events').on('2035-09-06').some((o) => o.e === dd[0]), 'so it never runs out');
  check(!PA.DB.events.some((e) => /Eid ul-Fitr/.test(e.title)) && PA.DB.events.filter((e) => e.title === 'Janmashtami' && e.kind === 'holiday').length === 2, 'the unticked aren\'t added; the rest are, as holidays');
  win.eval('openAssetForm')('event-import', {});
  const input4 = doc.querySelector('#modal [data-input="ics-file"]');
  Object.defineProperty(input4, 'files', { value: [new win.File([hol.join('\r\n')], 'holidays.ics')], configurable: true });
  input4.dispatchEvent(new win.Event('change', { bubbles: true }));
  await tick(30);
  const again = [...doc.querySelectorAll('#modal .ics-list label')].map((l) => l.textContent);
  check(!again.some((t) => /Defence Day|Labour Day|Janmashtami/.test(t)), 'the holiday file again: what came in isn\'t offered twice');
  win.eval('closeAssetForm')(true);

  // --- (6 Dec) Again after deleting one gone by: offered unticked; one still to come, ticked ---
  PA.DB.events = PA.DB.events.filter((e) => !(e.title === 'Janmashtami'));
  win.eval('changed')('events');
  win.eval('openAssetForm')('event-import', {});
  const input4b = doc.querySelector('#modal [data-input="ics-file"]');
  Object.defineProperty(input4b, 'files', { value: [new win.File([hol.join('\r\n')], 'holidays.ics')], configurable: true });
  input4b.dispatchEvent(new win.Event('change', { bubbles: true }));
  await tick(30);
  const jr = [...doc.querySelectorAll('#modal .ics-list label')].filter((l) => /Janmashtami/.test(l.textContent)).map((l) => ({ t: l.textContent.replace(/\s+/g, ' ').trim(), on: l.querySelector('input').checked }));
  check(jr.length === 2 && jr.some((r) => !r.on && /2026/.test(r.t) && /gone by/.test(r.t)) && jr.some((r) => r.on && /2027|Aug/.test(r.t) && !/gone by/.test(r.t)), `the one gone by unticked, the one to come ticked (${jr.map((r) => `${r.on ? '☑' : '☐'} ${r.t}`).join(' | ')})`);
  doc.querySelector('#modal form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  await tick(10);
  const jd = PA.DB.events.filter((e) => e.title === 'Janmashtami').map((e) => e.date);
  check(jd.join() === '2027-08-25', `only the one to come is brought back (${jd.join()})`);

  // --- (6 Dec) Import holidays from Google: a month before the moving ones run out ---
  const hiTasks = () => PA.DB.tasks.filter((t) => t.id.startsWith('hol-import-'));
  check(hiTasks().length === 1 && hiTasks()[0].id === 'hol-import-2027-08-25' && hiTasks()[0].due.startsWith('2027-07-26') && /Import holidays from Google/.test(hiTasks()[0].title), `a task a month before the last moving holiday (${hiTasks().map((t) => `${t.id} ${t.due}`).join()})`);
  check(!win.eval('HolidayImport').ensureTasks() && hiTasks().length === 1, 'made once');
  win.eval('Events').add({ title: 'Diwali', kind: 'holiday', date: '2028-10-17', uid: 'h99-test' });
  win.eval('changed')('events');
  check(win.eval('HolidayImport').ensureTasks() && hiTasks().length === 2 && hiTasks().find((t) => t.id === 'hol-import-2027-08-25').done && !hiTasks().find((t) => t.id === 'hol-import-2028-10-17').done, 'a newer file: the old task is done, a new one for the new last date');
  const yearlyOnly = PA.DB.events.filter((e) => e.kind === 'holiday' && !e.repeat);
  check(yearlyOnly.every((e) => e.uid), 'only imported moving holidays count');

  // --- Google's Birthdays calendar (6 Dec): birthdays, all day, every year ---
  const bd = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Birthdays',
    'BEGIN:VEVENT', 'UID:b1-test', 'DTSTART;VALUE=DATE:20270415', 'SUMMARY:Ali Example', 'RRULE:FREQ=YEARLY', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:b2-test', 'DTSTART;VALUE=DATE:20270520', 'SUMMARY:Zara Example', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  win.eval('openAssetForm')('event-import', {});
  const input5 = doc.querySelector('#modal [data-input="ics-file"]');
  Object.defineProperty(input5, 'files', { value: [new win.File([bd], 'addressbook-contacts.ics')], configurable: true });
  input5.dispatchEvent(new win.Event('change', { bubbles: true }));
  await tick(30);
  check(doc.querySelector('#modal [data-ics-kind]').value === 'birthday' && /2 birthdays to add/.test(doc.querySelector('#modal [data-ics-count]').textContent), 'Google\'s Birthdays calendar is seen as birthdays');
  doc.querySelector('#modal form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  await tick(10);
  const bds = PA.DB.events.filter((e) => /Example$/.test(e.title));
  check(bds.length === 2 && bds.every((e) => e.kind === 'birthday' && e.repeat?.freq === 'yearly' && !e.time), 'they come in as birthdays, all day, every year');

  // --- Picking the kind by hand ---
  win.eval('openAssetForm')('event-import', {});
  const input6 = doc.querySelector('#modal [data-input="ics-file"]');
  const other = bd.replace('X-WR-CALNAME:Birthdays', 'X-WR-CALNAME:Friends').replace(/b(\d)-test/g, 'c$1-test').replace(/Example/g, 'Sample');
  Object.defineProperty(input6, 'files', { value: [new win.File([other], 'friends.ics')], configurable: true });
  input6.dispatchEvent(new win.Event('change', { bubbles: true }));
  await tick(30);
  const sel = doc.querySelector('#modal [data-ics-kind]');
  check(sel.value === '', 'a calendar with no telling name: events');
  sel.value = 'birthday';
  sel.dispatchEvent(new win.Event('change', { bubbles: true }));
  await tick(10);
  check(doc.querySelector('#modal [data-ics-kind]').value === 'birthday' && /2 birthdays/.test(doc.querySelector('#modal [data-ics-count]').textContent), 'picked as birthdays by hand');
  win.eval('closeAssetForm')(true);
  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  app.close();
  done();
})();
