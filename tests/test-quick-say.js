// Quick add said out loud (10 Dec): spoken times and words ("5 p.m.", "half past 6", "two weeks", "high priority",
// "label bills", "in the Home bucket", "every month on the 5th"), and the first words saying what to make: a note, an
// event, a birthday, a holiday, a reminder that rings or an alarm. The app's box makes each of them.
const { loadApp, submitForm, check, done } = require('./helpers');

(async () => {
  const app = loadApp();
  const { win, doc, PA } = app;
  PA.DB.buckets.push({ id: 'bh', name: 'Home', order: 1 }, { id: 'bs', name: 'Shopping list', order: 2 });
  const NOW = new Date(2026, 9, 23, 14, 0); // Friday 23 Oct 2026, 2 pm
  const p = (text) => win.eval('parseQuickAdd')(text, NOW);
  const plan = (text) => win.eval('QuickKind').plan(text, NOW);
  const is = (text, title, date, time = '') => {
    const r = p(text);
    const ok = r.title === title && r.date === date && r.time === time;
    check(ok, `"${text}" → "${title}" ${date} ${time}`.trim() + (ok ? '' : `  (got "${r.title}" ${r.date} ${r.time})`));
    return r;
  };

  // Spoken times
  is('Call Ali at 5 p.m.', 'Call Ali', '2026-10-23', '17:00');
  is('Call Ali tomorrow at 9 a.m.', 'Call Ali', '2026-10-24', '09:00');
  is('Meet Sara at half past 6', 'Meet Sara', '2026-10-23', '18:30');
  is('Meet Sara at quarter to 7 pm', 'Meet Sara', '2026-10-23', '18:45');
  is('Meet Sara quarter past 11', 'Meet Sara', '2026-10-24', '11:15');
  is('Gym at 5 o\'clock', 'Gym', '2026-10-23', '17:00');
  is('Gym at 9 o\'clock', 'Gym', '2026-10-24', '09:00');
  is('Walk at 6 in the morning', 'Walk', '2026-10-24', '06:00');
  is('Dinner at 8 in the evening', 'Dinner', '2026-10-23', '20:00');
  is('Gym at five p.m.', 'Gym', '2026-10-23', '17:00');

  // Spoken repeats, days of the month, priority, labels, buckets
  let r = is('Water plants every two weeks', 'Water plants', '2026-10-23');
  check(r.repeat && r.repeat.freq === 'weekly' && r.repeat.interval === 2, '"every two weeks" = every 2 weeks');
  r = is('Pay electricity bill every month on the 5th', 'Pay electricity bill', '2026-11-05');
  check(r.repeat && r.repeat.freq === 'monthly', '"every month on the 5th" repeats monthly from the next 5th');
  r = is('Pay rent on the 28th of every month', 'Pay rent', '2026-10-28');
  check(r.repeat && r.repeat.freq === 'monthly', '"on the 28th of every month" (still to come this month)');
  is('Pay school fee on the 20th', 'Pay school fee', '2026-11-20');
  is('Pay school fee on the 23rd', 'Pay school fee', '2026-10-23'); // today counts
  is('Doctor on the 5th of November', 'Doctor', '2026-11-05');
  is('Buy 2nd hand phone', 'Buy 2nd hand phone', ''); // an ordinal on its own stays text
  r = p('Fix tap high priority label repairs in the Home bucket');
  check(r.title === 'Fix tap' && r.priority === 'high' && r.labels[0] === 'repairs' && r.bucket === 'bh', `said: high priority, label, the Home bucket (got "${r.title}" ${r.priority} ${r.labels} ${r.bucket})`);
  r = p('Eggs to my shopping list low priority');
  check(r.title === 'Eggs' && r.bucket === 'bs' && r.priority === 'low', `"to my shopping list" (a two-word bucket), low priority (got "${r.title}" ${r.bucket} ${r.priority})`);
  check(p('Label the jars').title === 'Label the jars' && p('Label the jars').labels.length === 0, '"Label …" as the first word stays a title');
  check(p('Meet in the garden bucket').bucket === '', 'a bucket that doesn\'t exist is left as words');

  // What the first words make
  const kinds = [
    ['add task to call carpenter tomorrow 10 am', 'task', '', 'Call carpenter'],
    ['call carpenter Friday', 'task', '', 'call carpenter'],
    ['add note gate code is 4471', 'note', '', 'Gate code is 4471'],
    ['new note: buy a bigger fridge', 'note', '', 'Buy a bigger fridge'],
    ['add event dentist Tuesday 4 pm', 'event', '', 'Dentist'],
    ['add an event for Ali\'s wedding on 12 December', 'event', '', 'Ali\'s wedding'],
    ['add Ahmed\'s birthday on 5 March', 'birthday', '', 'Ahmed\'s birthday'],
    ['add holiday Quaid day on 25 December', 'holiday', '', 'Quaid day'],
    ['remind me to call Ali at 6 pm', 'task', 'remind', 'Call Ali'],
    ['add a reminder to pay rent tomorrow', 'task', 'remind', 'Pay rent'],
    ['Reminder: take out the bins', 'task', 'remind', 'Take out the bins'],
    ['set an alarm to take medicine at 9 pm every day', 'task', 'alarm', 'Take medicine'],
    ['Alarm system service on Friday', 'task', '', 'Alarm system service'],
    ['Note down the meter reading', 'task', '', 'Note down the meter reading'],
  ];
  for (const [text, kind, ring, title] of kinds) {
    const x = plan(text);
    check(x && x.kind === kind && x.ring === ring && x.p.title === title, `"${text}" → ${kind}${ring ? ` (${ring})` : ''} "${title}"${x ? (x.kind === kind && x.ring === ring && x.p.title === title ? '' : `  (got ${x.kind} ${x.ring} "${x.p.title}")`) : ' (got nothing)'}`);
  }
  check(plan('add note') === null, '"add note" alone makes nothing');

  // When a reminder rings
  let x = plan('remind me to call Ali at 6 pm');
  check(x.p.date === '2026-10-23' && x.p.time === '18:00' && x.reminder.kind === 'before' && x.reminder.minutes === 0 && !x.reminder.alarm, 'with a time: due then, ringing at that time');
  x = plan('remind me to pay rent tomorrow');
  check(x.p.date === '2026-10-24' && !x.p.time && x.reminder.kind === 'dayof' && x.reminder.time === '09:00', 'with a day only: ringing at 9 am that day');
  x = plan('remind me to take out the bins');
  check(x.p.date === '2026-10-24' && x.reminder.time === '09:00', 'with neither, after 9 am: tomorrow at 9 am');
  x = win.eval('QuickKind').plan('remind me to take out the bins', new Date(2026, 9, 23, 7, 0));
  check(x.p.date === '2026-10-23', 'and before 9 am: today at 9 am');
  x = plan('set an alarm to take medicine at 9 pm every day');
  check(x.reminder.alarm === true && x.p.repeat && x.p.repeat.freq === 'daily' && x.parts[0].startsWith('⏰ Alarm'), 'an alarm: rings as one, and can repeat');
  x = plan('add Ahmed\'s birthday on 5 March');
  check(x.p.date === '2027-03-05' && x.p.repeat.freq === 'yearly' && !x.p.time, 'a birthday is all day, every year');
  x = plan('add event dentist');
  check(x.p.date === '2026-10-23', 'an event with no day is today');

  // --- In the app ---
  doc.querySelector('[data-view="tasks"]').click();
  const bar = () => doc.querySelector('#main form.quick-add');
  bar().elements.title.value = 'remind me to call Ali tomorrow at 6 pm';
  bar().elements.title.dispatchEvent(new win.Event('input', { bubbles: true }));
  const prev = bar().querySelector('.qa-preview').textContent;
  check(prev.includes('Call Ali') && /Rings .*6:00/.test(prev), `the preview says it rings (got ${prev})`);
  bar().dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  let t = PA.DB.tasks.find((y) => y.title === 'Call Ali');
  check(t && t.due.endsWith('T18:00') && t.reminders.length === 1 && t.reminders[0].kind === 'before' && t.reminders[0].minutes === 0 && t.reminders[0].id && !t.reminders[0].alarm, '"remind me to": a task with a reminder at its time');
  check(/a reminder at 6:00/.test(doc.querySelector('#toasts').textContent), 'and the message says so');

  submitForm(win, 'quick-add', { title: 'set an alarm to take medicine tomorrow at 9 pm' });
  t = PA.DB.tasks.find((y) => y.title === 'Take medicine');
  check(t && t.reminders[0] && t.reminders[0].alarm === true, '"set an alarm to": the reminder rings as an alarm');

  const notes = PA.DB.notes.length;
  submitForm(win, 'quick-add', { title: 'add note gate code is 4471' });
  const n = PA.DB.notes[PA.DB.notes.length - 1];
  check(PA.DB.notes.length === notes + 1 && n.title === 'Gate code is 4471' && n.id && Array.isArray(n.people), '"add note": a note');
  check(!PA.DB.tasks.some((y) => /gate code/i.test(y.title)), 'and no task');

  submitForm(win, 'quick-add', { title: 'add Ahmed\'s birthday on 5 March' });
  const b = PA.DB.events.find((e) => e.title === 'Ahmed\'s birthday');
  check(b && b.kind === 'birthday' && /-03-05$/.test(b.date) && b.repeat && b.repeat.freq === 'yearly' && b.time === '', '"add … birthday": a yearly birthday');
  submitForm(win, 'quick-add', { title: 'add event dentist on 3 March at 4 pm' });
  const e = PA.DB.events.find((y) => y.title === 'Dentist');
  check(e && (e.kind || 'event') === 'event' && /-03-03$/.test(e.date) && e.time === '16:00' && !e.repeat, '"add event": an event on its day and time');

  submitForm(win, 'quick-add', { title: 'remind me to water plants', remind: 'b60' });
  t = PA.DB.tasks.find((y) => y.title === 'Water plants');
  check(t && t.reminders.length === 1 && t.reminders[0].minutes === 60, 'a reminder picked in the box wins over the said one');
  app.close();
  done();
})();
