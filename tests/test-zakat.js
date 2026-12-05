// Zakat: a person's zakat day (an Islamic date) worked out each year; a record made by a button for a day that has
// come, using that day's balances and rates (personal things unticked), checked as a draft and marked done (frozen);
// nisab 52.5 tola of silver, 2.5% above it, rounded up to the next 1,000 if chosen; due by the next zakat day.
// Payments count towards a record (by default the oldest with money left); extra is carried, kept as charity or split.
// Two tasks a year for that person only. The phone's More holds Zakat. Older files load; read-only only looks.
const { loadApp, check, done, answer, submitForm } = require('./helpers');

(async () => {
  const app = loadApp();
  const { win, doc, PA } = app;
  const A = win.eval('Assets');
  const Z = win.eval('Zakat');
  const H = win.eval('Hijri');
  const People = win.eval('People');
  const changed = win.eval('changed');
  const main = () => doc.querySelector('#main').textContent;
  const modal = () => doc.querySelector('#modal form');

  // --- Islamic dates ---
  check(H.toISO(1446, 8, 15) === '2025-02-14' && H.toISO(1447, 8, 15) === '2026-02-03' && H.toISO(1448, 8, 15) === '2027-01-23', '15th Sha\'ban each year, from the Umm al-Qura calendar');
  const p = H.parts('2026-02-03');
  check(p.year === 1447 && p.month === 8 && p.day === 15 && H.text(1447, 8, 15) === "15th Sha'ban 1447", 'and back again, with a readable name');

  // --- Your assets, as in the user's own sheet (the 1447 figures) ---
  People.setZakat('me', 15, 8);
  A.add({ kind: 'cash', name: 'Savings', currency: 'PKR', amount: 900000, date: '2026-01-10' });
  A.add({ kind: 'silver', name: 'Ring', grams: 5 });
  A.add({ kind: 'silver', name: 'Prayer silver', grams: 11.7 });
  A.add({ kind: 'vehicle', name: 'Car', amount: 3500000, date: '2026-01-01' });
  A.add({ kind: 'cash', name: 'Account opened later', amount: 50000, date: '2026-03-01' });
  A.setRates({ date: '2026-02-01', gold: { 22: 488722 }, silver: 13800, fx: {} });
  changed('people', 'assets', 'rates');

  const rec = Z.build('me', 1447, '2026-02-03');
  check(rec.items.length === 4 && !rec.items.find((i) => i.name === 'Car').counted && rec.items.filter((i) => i.counted).length === 3, 'a record takes what you had that day; personal things (the car) start unticked');
  check(Math.round(rec.total) === 919697 && rec.nisab === 724500 && Math.round(rec.raw) === 22992 && rec.due === 23000, 'total, nisab (52.5 tola of silver), 2.5%, rounded up to the next 1,000: the same as the sheet');
  rec.roundUp = false; Z.sum(rec);
  check(rec.due === 22992, 'without rounding up: the exact amount');
  rec.items.find((i) => i.name === 'Savings').counted = false; Z.sum(rec);
  check(rec.due === 0 && rec.total < rec.nisab, 'below the nisab: nothing due');
  const noRate = Z.build('me', 1447, '2025-12-01');
  check(Z.problems(noRate).some((x) => /silver rate/.test(x)), 'no silver rate that day: it can\'t be marked done');

  // --- Tasks for the zakat day ---
  // (6 Dec) one task, "Zakat 1447", with three steps; one from before (three tasks) is tidied away
  PA.DB.tasks.push(PA.normalizeTask({ id: 'zk-update-me-1447', title: 'Update balances and rates for 15th Sha\'ban 1447', due: '2026-02-03T23:59', people: ['me'] }));
  check(win.eval('zakatTasks')() === undefined && PA.DB.tasks.some((t) => t.id === 'zk-year-me-1447' && t.due.startsWith('2026-02-03')), 'a day that has come with no record gets a "Zakat 1447" task, due that day');
  const makeTask = PA.DB.tasks.find((t) => t.id === 'zk-year-me-1447');
  check(win.eval('People').mine(makeTask) && makeTask.title === 'Zakat 1447' && makeTask.checklist.map((c) => c.text).join('|') === 'Update balances|Add that day\'s rates|Make the record', 'it\'s yours, with three steps: balances, that day\'s rates, the record');
  check(makeTask.hijri && makeTask.hijri.day === 15 && makeTask.hijri.month === 8 && makeTask.hijri.year === 1447, 'it keeps its Islamic date (so it moves with the moon)');
  check(PA.DB.tasks.find((t) => t.id === 'zk-update-me-1447').done, 'the "Update balances and rates" task from before is ticked away');
  // A step ticked: what it needs opens on the zakat day, and the step ticks when saved
  win.eval('openTaskDrawer')(makeTask.id);
  doc.querySelector('#drawer [data-action="toggle-step"][data-step="zk-rates"]').click();
  check(modal() && modal().dataset.form === 'asset-rates' && modal().elements.date.value === '2026-02-03' && !makeTask.checklist[1].done, 'ticking "Add that day\'s rates" opens + Rates on the zakat day (the step not ticked yet)');
  win.eval('closeAssetForm')(true); // (saving rates here would change this year's figures, checked below)
  win.eval('zakatStepDone')({ zkStep: { task: makeTask.id, step: 'zk-rates' } }); // what saving the rates does
  check(makeTask.checklist[1].done, 'saved: the step is ticked');
  win.eval('openTaskDrawer')(makeTask.id);
  doc.querySelector('#drawer [data-action="toggle-step"][data-step="zk-bal"]').click();
  check(modal() && modal().dataset.form === 'asset-balances' && modal().elements.date.value === '2026-02-03', '"Update balances" opens Update balances on the zakat day');
  win.eval('closeAssetForm')(true); // (saving would change this year's figures, checked below)
  win.eval('zakatStepDone')({ zkStep: { task: makeTask.id, step: 'zk-bal' } });
  check(makeTask.checklist[0].done, 'saved: ticked');
  win.eval('openTaskDrawer')(makeTask.id);
  doc.querySelector('#drawer [data-action="toggle-step"][data-step="zk-rec"]').click();
  check(modal() && modal().dataset.form === 'asset-zakat-make' && modal().elements.hyear.value === '1447', '"Make the record" opens Make record for that year');
  win.eval('closeAssetForm')(true);
  check(win.eval('taskSource')(makeTask).label === 'Zakat: ' + win.eval('People').name('me'), 'its panel says where it\'s from: Zakat, and whose');
  check(win.eval('tickAsks')(makeTask)?.form === 'zakat-make', 'ticking it with no record yet opens Make record');

  // --- The page: make a record ---
  doc.querySelector('[data-view="zakat"]').click();
  check(/Your zakat day: 15th Sha'ban/.test(main()) && /has no record yet/.test(main()), 'the page says your zakat day and that 1447 has no record');
  doc.querySelector('#main .banner [data-form-type="zakat-make"]').click();
  check(modal().elements.date.value === '2026-02-03' && modal().elements.hyear.value === '1447', 'Make record suggests the year and its date');
  submitForm(win, 'asset-zakat-make', { date: '2026-02-04' }); // the moon was seen a day later
  const r = PA.DB.zakat[0];
  check(r && r.status === 'draft' && r.date === '2026-02-04' && modal().dataset.form === 'asset-zakat-record', 'it makes a draft on the date chosen and opens it');
  check(PA.DB.tasks.find((t) => t.id === 'zk-year-me-1447').done, 'the "Zakat 1447" task is ticked');

  // Changes in the draft are worked out and saved as they're made
  const form = () => modal();
  form().elements['zr-silver'].value = '14000';
  form().elements['zr-silver'].dispatchEvent(new win.Event('change', { bubbles: true }));
  check(r.nisab === 735000 && Math.round(r.items.find((i) => i.name === 'Ring').value) === 5983, 'a new silver rate changes the nisab and silver values');
  const carBox = form().elements[`zc-${r.items.find((i) => i.name === 'Car').asset}`];
  carBox.checked = true;
  carBox.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(r.items.find((i) => i.name === 'Car').counted && r.total > 4000000, 'ticking the car counts it');
  const car2 = form().elements[`zc-${r.items.find((i) => i.name === 'Car').asset}`];
  car2.checked = false;
  car2.dispatchEvent(new win.Event('change', { bubbles: true }));
  const sv = form().elements[`zv-${r.items.find((i) => i.name === 'Savings').asset}`];
  sv.value = '880000';
  sv.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(r.items.find((i) => i.name === 'Savings').manual && r.items.find((i) => i.name === 'Savings').value === 880000, 'a typed value replaces the worked-out one');
  check(JSON.parse(win.localStorage.getItem('pa_zakat'))[0].items.find((i) => i.name === 'Savings').value === 880000, 'and is saved straight away');
  const sv2 = form().elements[`zv-${r.items.find((i) => i.name === 'Savings').asset}`];
  sv2.value = '';
  sv2.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(!r.items.find((i) => i.name === 'Savings').manual && r.items.find((i) => i.name === 'Savings').value === 900000, 'emptying it goes back to the worked-out value');

  // Mark done: frozen
  submitForm(win, 'asset-zakat-record', {});
  check(r.status === 'done' && r.due === 23000 && !modal(), 'Mark done freezes it');
  A.setValue(PA.DB.assets[0], '2026-01-10', 5000000);
  A.setRates({ date: '2026-02-01', gold: {}, silver: 99999, fx: {} });
  changed('assets', 'rates');
  Z.revalue(r);
  check(r.due === 23000 && Math.round(r.total) === Math.round(900000 + (5 + 11.7) / 11.7 * 14000), 'later changes to assets or rates don\'t touch a done record');
  const payTask = PA.DB.tasks.find((t) => t.id === 'zk-pay-me-1447');
  check(payTask && !payTask.done && payTask.due.startsWith('2027-01-16') && payTask.hijri && payTask.hijri.day === 8 && payTask.hijri.month === 8, 'a "Pay zakat" task, due a week before the next zakat day: 8 Shaban, kept as an Islamic date');
  check(win.eval('tickAsks')(payTask)?.form === 'zakat-pay', 'ticking it opens a payment');
  win.eval('openTaskDrawer')(payTask.id);
  check(/Rs 23,000 left/.test(doc.querySelector('#drawer [data-zk-pay]')?.textContent || ''), 'its panel has Add payment, with what is left');
  win.eval('closeTaskDrawer')();
  check(Z.dueBy(r) === '2027-01-23', 'it\'s due by the next zakat day');

  // --- Payments ---
  doc.querySelector('[data-zakat-tab="records"]').click();
  check(/Rs 23,000 left/.test(main()), 'the record shows what\'s left');
  doc.querySelector('#main [data-form-type="zakat-pay"]').click();
  check(modal().elements.record.value === r.id, 'a payment goes to the oldest year with money left');
  submitForm(win, 'asset-zakat-pay', { amount: '10000', to: 'A neighbour', date: '2026-03-01' });
  check(Z.paid(r) === 10000 && Z.remaining(r) === 13000 && PA.DB.zakatPay[0].to === 'A neighbour', 'it counts towards it');
  doc.querySelector('#main [data-form-type="zakat-pay"]').click();
  submitForm(win, 'asset-zakat-pay', { amount: '15000', date: '2026-04-01' });
  check(/2,000 more than is left/.test(modal().textContent) && Z.paid(r) === 10000, 'paying more than is left asks what the extra is for first');
  submitForm(win, 'asset-zakat-pay', { excess: 'carry' });
  check(Z.paid(r) === 25000 && Z.extra(r) === 2000 && r.excess === 'carry', 'carried: the record is paid with 2,000 extra');
  check(PA.DB.tasks.find((t) => t.id === 'zk-pay-me-1447').done, 'nothing left: the "Pay zakat" task is ticked');

  // The next year: the extra counts towards it
  const next = Z.build('me', 1448, '2027-01-23');
  next.status = 'done'; next.due = 30000;
  PA.DB.zakat.push(next);
  check(Z.carriedIn(next) === 2000 && Z.remaining(next) === 28000, 'next year starts 2,000 down');
  r.excess = 'charity';
  check(Z.carriedIn(next) === 0 && Z.remaining(next) === 30000, 'kept as extra charity instead: nothing carried');
  r.excess = 'carry';

  // Split across years
  const older = { ...Z.build('me', 1446, '2025-02-14'), status: 'done', due: 5000 };
  PA.DB.zakat.push(older);
  check(Z.defaultRecord('me') === older, 'the oldest year with money left comes first');
  const made = Z.pay({ person: 'me', date: '2026-05-01', amount: 8000, record: older.id, excess: 'split' });
  check(made.length === 2 && Z.remaining(older) === 0 && made[1].record === next.id && made[1].amount === 3000, 'split: what\'s left there, the rest to the next year with money left');

  // --- Reopening, deleting ---
  changed('zakat', 'zakatPay');
  win.eval('render')();
  doc.querySelector(`#main [data-action="open-zakat"][data-id="${r.id}"]`).click();
  check(modal().querySelector('fieldset.plain') && !/Mark done/.test(modal().textContent) && /Reopen/.test(modal().textContent), 'a done record opens to look at, with Reopen');
  doc.querySelector('#modal [data-action="zakat-reopen"]').click();
  await answer(win, true);
  check(r.status === 'draft', 'Reopen (asks) makes it a draft again');
  submitForm(win, 'asset-zakat-record', {});
  check(r.status === 'done', 'and it can be marked done again');

  // --- The Overview: a card per person (6 Dec), like a connection's ---
  doc.querySelector('[data-zakat-tab="overview"]').click();
  const myCard = doc.querySelector('#main [data-zk-card="me"]');
  check(myCard && myCard.querySelector('.util-head [data-form-type="zakat-make"][data-person="me"]') && myCard.querySelector('.util-head [data-view="settings"]'), 'your card: + Record (and + Payment) beside a pencil that opens your zakat day');
  check(myCard.querySelector(`.zk-ledger [data-action="open-zakat"][data-id="${r.id}"]`) && /1447/.test(myCard.querySelector('.zk-ledger').textContent), 'its records as a table; a row opens the record');
  check(myCard.querySelector('[data-action="files-go"][data-key="tasks"]') && /Pay zakat 1448/.test(myCard.textContent), 'and its open zakat tasks, as links');
  check(/Below the nisab on .*1448.*zakat year ended/.test(myCard.querySelector('[data-zk-ended]')?.textContent || ''), 'the 1448 record was below the nisab: the card says the zakat year ended');

  // --- Other people: their own day, their own tasks, not yours ---
  const kim = People.add('Kim Lee');
  People.setZakat(kim.id, 1, 9);
  win.eval('zakatTasks')();
  const kimTask = PA.DB.tasks.find((t) => t.id === `zk-year-${kim.id}-1447`);
  check(kimTask && kimTask.title === 'Zakat 1447' && !People.mine(kimTask) && People.of(kimTask).join() === kim.id, 'someone else\'s task is only theirs, with no name in the title (their tag shows whose)');
  check(win.eval('whoseLine')(kimTask, 'Due today') === 'Kim Lee · Due today', 'where no tag shows (notifications, widgets) its line starts with their name');
  People.setRemind(kim.id, true);
  win.eval('zakatTasks')();
  check(People.of(kimTask).join() === `${kim.id},me` && People.mine(kimTask), '"Remind me about their zakat": their zakat tasks include you');
  People.setRemind(kim.id, false);
  win.eval('zakatTasks')();
  check(!People.mine(kimTask), 'unticked: theirs only again');
  PA.DB.tasks = PA.DB.tasks.filter((t) => t !== kimTask);
  changed('tasks');
  win.eval('zakatTasks')();
  check(!PA.DB.tasks.some((t) => t.id === kimTask.id), 'a zakat task you deleted isn\'t made again');

  // --- The phone's More ---
  doc.querySelector('[data-action="more"]').click();
  check([...doc.querySelectorAll('#more-sheet [data-view]')].map((b) => b.dataset.view).join() === 'musings,utilities,zakat,vault,data', 'More lists Musings, Utilities, Zakat, the Vault and Data (Notifications is the bell; Settings and Trash are in ⋮)');
  doc.querySelector('#more-sheet [data-view="vault"]').click();
  check(PA.state.view === 'vault' && !doc.querySelector('#more-sheet .more-panel') && doc.querySelector('.more-btn').classList.contains('active'), 'picking one opens it and closes the sheet; More stays lit');
  check(!/[—·]/.test(main()), 'no em dashes or middle dots');
  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));

  // --- Merging; an older file; read-only ---
  const now = Date.now();
  const m = win.eval('mergeData')({ zakat: [{ id: 'z1', updated: now }], zakatPay: [], tasks: [], notes: [], events: [] }, { zakat: [], zakatPay: [{ id: 'p1', updated: now }], tasks: [], notes: [], events: [] }, now);
  check(m.zakat.length === 1 && m.zakatPay.length === 1, 'records and payments merge like the rest');
  app.close();
  const ro = loadApp({ fsa: false });
  await ro.PA.RO.open({ name: 'd.json', text: async () => JSON.stringify({ app: 'PA App', version: 2, saveToken: 't', data: { tasks: [], notes: [], events: [] } }) });
  check(Array.isArray(ro.PA.DB.zakat) && Array.isArray(ro.PA.DB.zakatPay), 'a file from before Zakat loads');
  check(['zakat-delete', 'zakat-reopen', 'zpay-delete'].every((a) => ro.win.eval('EDIT_ACTIONS').has(a)) && ro.win.eval('Zakat').ensureTasks() === false, 'changing zakat is edit-only, and read-only makes no tasks');
  ro.close();
  done();
})();
