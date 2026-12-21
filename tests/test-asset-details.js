// "Details to fill in" on an asset (22 Dec): a tick on any kind, with an optional note, kept (`incomplete`) until it's
// unticked; gold or silver with no weight needs details too. A mark on the Assets page, and a task when asked for
// (ticked off when the asset is unticked). Before a zakat record, the person's assets it would count that need details
// are named, with three choices: fill them in now (each asset's form, then the record), count them as they are, or
// leave them out this time.
const { loadApp, check, done, answer, submitForm, tick } = require('./helpers');

(async () => {
  const app = loadApp();
  const { win, doc, PA } = app;
  const A = win.eval('Assets');
  const People = win.eval('People');
  const changed = win.eval('changed');
  const form = () => doc.querySelector('#modal form');
  const el = (n) => form().elements[n];
  const fire = (x, t) => x.dispatchEvent(new win.Event(t, { bubbles: true }));
  const open = win.eval('openAssetForm');
  const close = () => win.eval('closeAssetForm')(true);

  // --- What needs details ---
  const ring = A.add({ kind: 'silver', name: 'Ring', grams: 0 });
  const chain = A.add({ kind: 'gold', name: 'Chain', grams: 11.7, karat: '22' });
  const savings = A.add({ kind: 'cash', name: 'Savings', amount: 900000, date: '2026-01-10' });
  changed('assets');
  check(A.needsDetails(ring) && !A.needsDetails(chain) && !A.needsDetails(savings), 'silver with no weight needs details; weighed gold and an account don\'t');
  A.setIncomplete(savings, true, 'check the bank statement');
  check(A.needsDetails(savings) && savings.incomplete.note === 'check the bank statement' && !savings.incomplete.task, 'any kind can be ticked, with a note; no task unless asked');

  // --- The form: a new gold asset, weight to come ---
  open('asset', { kind: 'gold' });
  check(el('weight').required && el('incomplete') && form().querySelector('[data-incomplete-more]').hidden, 'a new gold asset: its weight is needed, "Details to fill in" unticked');
  el('incomplete').checked = true;
  fire(el('incomplete'), 'change');
  check(!el('weight').required && !form().querySelector('[data-incomplete-more]').hidden, 'ticked: the weight can wait; a note and "Make a task" show');
  el('incompleteTask').checked = true;
  submitForm(win, 'asset-asset', { name: 'Bangles', weight: '', incompleteNote: 'weigh them at the jeweller' });
  const bangles = PA.DB.assets.find((a) => a.name === 'Bangles');
  const task = bangles && PA.DB.tasks.find((t) => t.id === bangles.incomplete?.task);
  check(bangles && bangles.incomplete.note === 'weigh them at the jeweller' && task && task.title === "Fill in Bangles' details" && !task.done, 'saved with its note, and the task "Fill in Bangles\' details"');
  check(People.of(task).join() === 'me' && /weigh them at the jeweller/.test(task.notes), 'the task is the owners\', with the note in it');
  close();

  // --- The Assets page ---
  PA.device.set('assetTab', 'gold');
  win.eval('setView')('assets');
  const row = [...doc.querySelectorAll('#main .asset-row')].find((li) => /Bangles/.test(li.textContent));
  check(row && row.querySelector('[data-needs-details]') && /To fill in: weigh them at the jeweller/.test(row.textContent), 'the Assets page marks it "Details to fill in", with what\'s missing');
  const chainRow = [...doc.querySelectorAll('#main .asset-row')].find((li) => /Chain/.test(li.textContent));
  check(chainRow && !chainRow.querySelector('[data-needs-details]'), 'one with nothing missing has no mark');

  // Opened again: the tick stays, the task is named rather than offered again
  open('asset', { id: bangles.id });
  check(el('incomplete').checked && el('incompleteNote').value === 'weigh them at the jeweller' && !el('incompleteTask') && /Fill in Bangles' details/.test(form().textContent), 'opened again: still ticked, its note, and the task named');
  close();

  // --- Before a zakat record ---
  People.setZakat('me', 15, 8);
  A.setRates({ date: '2026-02-01', gold: { 22: 488722 }, silver: 13800, fx: {} });
  changed('people', 'rates');
  const make = () => { open('zakat-make', { person: 'me', hyear: 1447 }); submitForm(win, 'asset-zakat-make', { date: '2026-02-03' }); };
  const drop = () => { PA.DB.zakat.length = 0; changed('zakat'); close(); };
  const item = (a) => PA.DB.zakat[0].items.find((i) => i.asset === a.id);

  make();
  const q = await answer(win, true, 'leave');
  check(/Ring/.test(q) && /Bangles/.test(q) && /Savings/.test(q) && /weigh them at the jeweller/.test(q) && !/Chain/.test(q), 'the question names what needs details, with the notes; not the weighed chain');
  check(PA.DB.zakat.length === 1 && !item(bangles).counted && !item(ring).counted && item(chain).counted && form().dataset.form === 'asset-zakat-record', 'Leave them out: the record is made without them');
  drop();

  make();
  await answer(win, true, 'count');
  check(PA.DB.zakat.length === 1 && item(bangles).counted && item(ring).counted && item(savings).counted, 'Count them as they are: all counted');
  drop();

  make();
  await answer(win, false);
  check(PA.DB.zakat.length === 0, 'Cancel: no record');
  close();

  make();
  await answer(win, true, 'fill');
  check(PA.DB.zakat.length === 0 && form().dataset.form === 'asset-asset' && form().querySelector('[data-zakat-fill]'), 'Fill in now: the first one\'s form opens, saying why');
  const firstId = win.eval('state').assetForm.id;
  const fillIn = (grams) => {
    if (el('incomplete')) { el('incomplete').checked = false; fire(el('incomplete'), 'change'); }
    submitForm(win, 'asset-asset', grams == null ? {} : { weight: grams });
  };
  fillIn(firstId === savings.id ? null : '10');
  fillIn(win.eval('state').assetForm.id === savings.id ? null : '10');
  check(form().dataset.form === 'asset-asset' && /The record is made after this/.test(form().textContent), 'then the next, until the last');
  fillIn(win.eval('state').assetForm.id === savings.id ? null : '10');
  check(PA.DB.zakat.length === 1 && form().dataset.form === 'asset-zakat-record' && item(bangles).counted && item(bangles).value > 0, 'after the last: the record, with them counted and valued');
  check(!bangles.incomplete && PA.DB.tasks.find((t) => t.id === task.id).done, 'unticked: the mark goes and its task is ticked off');
  drop();

  // Nothing needs details: no question
  make();
  check(PA.DB.zakat.length === 1 && !doc.querySelector('#modal form[data-form="ask"]'), 'nothing to fill in: the record straight away');
  drop();

  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  await tick(300);
  app.close();
  done();
})();
