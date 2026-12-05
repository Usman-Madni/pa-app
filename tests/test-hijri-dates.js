// Tasks and events set by their Islamic date (5 Dec): the switch in the task panel and the event pop-up keeps the
// Islamic date (`hijri`) and works the normal date out from it; ≈ until the month's moon is known; a moon answer moves
// them; a monthly or yearly repeat steps by Islamic months; a 30th in a month of 29 days is its 29th.
const { loadApp, submitForm, tick, check, done } = require('./helpers');

(async () => {
  const app = loadApp();
  const { win, doc, PA } = app;
  await tick(20);
  const H = win.eval('Hijri');
  const HD = win.eval('HijriDates');
  const drawer = () => doc.querySelector('#drawer');
  const today = PA.toISO(new Date());
  const now = H.parts(today);
  const later = H.step(now.year, now.month, 3); // a month well ahead: its moon isn't known yet

  // --- A task: the switch under Due ---
  const t = PA.addTask({ title: 'Fast', due: `${today}T23:59` });
  PA.render();
  win.eval('openTaskDrawer')(t.id);
  const sw = drawer().querySelector('[data-task-hijri]');
  check(sw && !sw.checked && drawer().querySelector('[data-hijri-row]').textContent.includes(H.textOf(today).split(' ')[1]), 'under Due: the Islamic date it falls on, and a switch (off)');
  sw.checked = true;
  sw.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(t.hijri && t.hijri.day === now.day && t.hijri.month === now.month && t.hijri.year === now.year, 'switched on: it keeps today\'s Islamic date');
  const pickIn = (name, v) => { const el = drawer().querySelector(`[data-hijri="${name}"]`); el.value = String(v); el.dispatchEvent(new win.Event('change', { bubbles: true })); };
  pickIn('year', later.year);
  pickIn('month', later.month);
  pickIn('day', 15);
  check(t.hijri.month === later.month && t.hijri.day === 15 && t.due.slice(0, 10) === H.toISO(later.year, later.month, 15), 'picking 15 of a month: the due date is that day');
  check(drawer().querySelector('[data-hijri-approx]') && PA.render() === undefined && /≈/.test(doc.querySelector('#main').textContent + win.eval('taskSummary')(t)), '≈ while that month\'s moon isn\'t known');

  // --- The moon is answered a day later: it moves ---
  const start = H.start(later.year, later.month);
  const was = t.due.slice(0, 10);
  H.settle(later.year, later.month, PA.toISO(new Date(new Date(`${start}T12:00`).getTime() + 864e5)));
  win.eval('changed')('hijriFix');
  await tick(10);
  const moved = PA.toISO(new Date(new Date(`${was}T12:00`).getTime() + 864e5));
  check(t.due.slice(0, 10) === moved && t.hijri.day === 15, 'a moon answer (a day later) moves its date, keeping the Islamic day');
  check(!/≈/.test(win.eval('taskSummary')(t)), 'and the ≈ goes');

  // --- Repeats by the Islamic calendar ---
  win.eval('TaskEdit').setRepeat(t, { freq: 'monthly', interval: 1 });
  check(win.eval('repeatText')(t.repeat, t) === 'Monthly (Islamic)', 'monthly reads "Monthly (Islamic)"');
  const next = win.eval('Series').tick(t).next;
  const m2 = H.step(later.year, later.month, 1);
  check(next && next.hijri.month === m2.month && next.hijri.day === 15 && next.due.slice(0, 10) === HD.iso({ year: m2.year, month: m2.month, day: 15 }), 'its next copy: the 15th of the next Islamic month');
  const y = PA.addTask({ title: 'Birthday', due: `${HD.iso({ year: later.year, month: later.month, day: 3 })}T23:59` });
  y.hijri = { year: later.year, month: later.month, day: 3 };
  win.eval('TaskEdit').setRepeat(y, { freq: 'yearly', interval: 1 });
  const ny = win.eval('Series').tick(y).next;
  check(ny.hijri.year === later.year + 1 && ny.hijri.month === later.month && ny.due.slice(0, 10) === H.toISO(later.year + 1, later.month, 3), 'yearly: the same Islamic day a year on');

  // --- A 30th in a month of 29 days ---
  let short = null;
  for (let i = 1; i < 14 && !short; i++) { const m = H.step(now.year, now.month, i); if (H.parts(H.toISO(m.year, m.month, 30)).month !== m.month) short = m; }
  check(short && HD.iso({ year: short.year, month: short.month, day: 30 }) === H.toISO(short.year, short.month, 29), 'a 30th in a month of 29 days falls on its 29th');

  // --- Switched off: an ordinary date again ---
  win.eval('openTaskDrawer')(next.id);
  const off = drawer().querySelector('[data-task-hijri]');
  off.checked = false;
  off.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(!('hijri' in next) && next.due, 'switched off: no Islamic date kept, the date stays');
  win.eval('closeTaskDrawer')();

  // --- An event ---
  win.eval('openAssetForm')('event', {});
  const form = doc.querySelector('#modal form');
  const evSw = form.elements.hijriOn;
  check(evSw && doc.querySelector('[data-ev-hijri-pick]').hidden, 'the event pop-up has "By the Islamic date", off');
  evSw.checked = true;
  evSw.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(!doc.querySelector('[data-ev-hijri-pick]').hidden && Number(form.elements.hd.value) === H.parts(form.elements.date.value).day, 'on: its Islamic day, from the date');
  form.elements.hy.value = String(later.year);
  form.elements.hm.value = String(later.month);
  form.elements.hd.value = '20';
  form.elements.hd.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(form.elements.date.value === HD.iso({ year: later.year, month: later.month, day: 20 }), 'picking the 20th moves the start to that day');
  form.querySelector('input[name="freq"][value="yearly"]').checked = true;
  submitForm(win, 'asset-event', { title: 'Anniversary' });
  const ev = PA.DB.events.find((x) => x.title === 'Anniversary');
  check(ev && ev.hijri && ev.hijri.day === 20 && ev.hijri.month === later.month && ev.date === HD.iso(ev.hijri), 'saved with its Islamic date');
  const nextYear = HD.iso({ year: later.year + 1, month: later.month, day: 20 });
  const shows = win.eval('Events').occurrences(nextYear, nextYear, [ev]);
  check(shows.length === 1, 'a yearly repeat shows on the same Islamic day the next year');

  // --- Read-only: nothing moves ---
  PA.state.readOnly = true;
  H.setShift(later.year, later.month, 2);
  const before = ev.date;
  check(HD.follow() === false && ev.date === before, 'a read-only device never moves them');
  PA.state.readOnly = false;

  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  app.close();
  done();
})();
