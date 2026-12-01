// The month, like the phone's own calendar (1 Dec): Monday first and Sunday in the late colour; each day's Islamic
// date (day/month) under its date; Butler's own Islamic days marked as holidays (Eid, Ashura, 12 Rabi ul-Awwal…),
// following the moon answers; Ramadan as a band across each week it covers, named where it starts in a week, its
// days tinted; events coloured by kind (event, birthday, holiday), a holiday's day tinted. The day panel and My Day
// say the Islamic date and day. Only palette colours.
const fs = require('fs');
const path = require('path');
const { loadApp, tick, check, done } = require('./helpers');

(async () => {
  const app = loadApp({ now: new Date(2027, 2, 10, 9).getTime() });
  const { win, doc, PA } = app;
  await PA.DF.createNew();
  const H = win.eval('Hijri');
  const view = (y, m) => { PA.state.calMonth = new Date(y, m - 1, 1); PA.state.view = 'calendar'; PA.render(); };
  view(2027, 2);
  const dows = [...doc.querySelectorAll('.cal-dow')].map((x) => x.textContent);
  check(dows.join(',') === 'Mon,Tue,Wed,Thu,Fri,Sat,Sun' && doc.querySelector('.cal-dow.sun').textContent === 'Sun', 'Monday first, Sunday last and marked');
  const first = doc.querySelector('.cal-day');
  check(first.dataset.day === '2027-02-01' && doc.querySelector('.cal-day[data-day="2027-02-07"]').classList.contains('sun'), '1 Feb 2027 (a Monday) opens the month; Sundays are marked');
  const p = H.parts('2027-02-01');
  check(first.querySelector('.hj').textContent === `${p.day}/${p.month}`, `each day has its Islamic date under it (${first.querySelector('.hj').textContent})`);

  // --- Ramadan ---
  const r1 = H.toISO(1448, 9, 1);
  const rd = doc.querySelector(`.cal-day[data-day="${r1}"]`);
  check(rd && rd.classList.contains('in-ramadan') && rd.querySelector('.ram-band.first')?.textContent === 'Ramadan', 'Ramadan\'s first day: tinted, the band starts with its name');
  const before = doc.querySelector(`.cal-day[data-day="${PA.toISO(new Date(new Date(r1).getTime() - 864e5))}"]`);
  check(before && !before.classList.contains('in-ramadan') && !before.querySelector('.ram-band'), 'the day before isn\'t in it');
  const mondays = [...doc.querySelectorAll('.cal-day.in-ramadan')].filter((c, i, a) => c.querySelector('.ram-band.first'));
  check(mondays.length >= 3 && mondays.slice(1).every((c) => new Date(`${c.dataset.day}T12:00`).getDay() === 1), 'its name again at the start of each week');
  check(!/Ramadan begins/.test(doc.querySelector('.cal-grid').textContent), 'no separate "Ramadan begins" label: the band says it');

  // --- Islamic days, following the moon answers ---
  view(2027, 5);
  const eid = H.toISO(1448, 12, 10);
  const ec = doc.querySelector(`.cal-day[data-day="${eid}"]`);
  check(ec && ec.classList.contains('holiday') && [...ec.querySelectorAll('.chip.ev-holiday')].some((c) => c.textContent === 'Eid ul-Adha'), `Eid ul-Adha on ${eid}, as a holiday`);
  H.setShift(1448, 12, 1);
  win.eval('changed')('hijriFix');
  view(2027, 5);
  const later = PA.toISO(new Date(new Date(`${eid}T12:00`).getTime() + 864e5));
  check([...doc.querySelectorAll(`.cal-day[data-day="${later}"] .chip.ev-holiday`)].some((c) => c.textContent === 'Eid ul-Adha'), 'a month that began a day later here moves it a day');
  H.setShift(1448, 12, 0);
  win.eval('changed')('hijriFix');

  // --- Events by kind ---
  const E = win.eval('Events');
  E.add({ title: 'Ammi birthday', kind: 'birthday', date: '2027-03-21', repeat: { freq: 'yearly', interval: 1 } });
  E.add({ title: 'National Day', kind: 'holiday', date: '2027-03-23' });
  E.add({ title: 'Meeting', date: '2027-03-24', time: '10:00' });
  win.eval('changed')('events');
  view(2027, 3);
  check(doc.querySelector('.cal-day[data-day="2027-03-21"] .chip.ev-birthday') && doc.querySelector('.cal-day[data-day="2027-03-24"] .chip.ev-event'), 'birthdays and events each have their colour');
  check(doc.querySelector('.cal-day[data-day="2027-03-23"]').classList.contains('holiday') && doc.querySelector('.cal-day[data-day="2027-03-23"] .chip.ev-holiday'), 'a holiday\'s day is tinted too');

  // --- The day panel and My Day ---
  PA.state.selectedDay = H.toISO(1448, 10, 1);
  PA.render();
  check(/Eid ul-Fitr/.test(doc.querySelector('.day-hijri').textContent) && /Shawwal 1448/.test(doc.querySelector('.day-hijri').textContent), 'a day says its Islamic date and day');
  app.close();
  const eidApp = loadApp({ now: new Date(`${H.toISO(1448, 10, 1)}T09:00`).getTime() });
  await tick(20);
  eidApp.PA.state.view = 'today';
  eidApp.PA.render();
  check(/Eid ul-Fitr/.test(eidApp.doc.querySelector('.page-head .sub').textContent), 'My Day says when today is Eid');
  eidApp.close();

  // --- Only palette colours ---
  const html = fs.readFileSync(path.join(__dirname, '..', 'PA App.html'), 'utf8');
  const css = html.slice(0, html.indexOf('</style>'));
  const rules = css.split('\n').filter((l) => /ev-(event|birthday|holiday)|ram-band|in-ramadan|cal-day\.holiday|--cal-/.test(l));
  check(rules.length > 5 && rules.every((l) => !/#[0-9a-f]{3,6}\b/i.test(l)), 'the new colours come from the palette (no colour written in)');
  done();
})();
