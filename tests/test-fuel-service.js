// A servicing bill from the pump (11 Dec, kind 'service' agreed): a fuel connection's new bill can be the monthly one
// or a separate servicing bill. That one has only what it covers (logged jobs with no cost, jobs ticked but not
// logged, and any number typed in with + Another), its total against the bill, Paid on (today by default) and its
// scan. It isn't fuel (no litres, no split), all of it counts as Upkeep, it never stands for the month's bill, and the
// bills list marks it Servicing. The monthly bill gets + Another too.
const { loadApp, submitForm, check, done } = require('./helpers');

(async () => {
  const app = loadApp();
  const { win, doc, PA } = app;
  const U = win.eval('Utilities');
  const Upkeep = win.eval('Upkeep');
  const Assets = win.eval('Assets');
  const changed = win.eval('changed');
  const today = PA.toISO(new Date());
  const y = Number(today.slice(0, 4));

  const car = Assets.add({ kind: 'vehicle', name: 'Civic', date: '2024-01-01' });
  car.plan = [{ id: 'p-oil', item: 'Engine oil', km: 0, months: 6, since: '2024-01-01', sinceKm: 0 }];
  changed('assets');
  win.eval('upkeepTasks')();
  const task = PA.DB.tasks.find((t) => t.id.startsWith(Upkeep.taskPrefix(car, car.plan[0])) && !t.done);
  task.done = true; task.completedAt = Date.now(); // ticked, not logged
  const filter = Upkeep.add({ asset: car.id, item: 'Air filter', date: today, cost: 0 });
  changed('upkeep', 'tasks');
  const pump = U.add({ type: 'Fuel', name: 'The pump', provider: 'Pump Co', cars: [car.id] });
  const gas = U.add({ type: 'Gas', name: 'House gas' });
  changed('utilities');

  // --- Which bill ---
  win.eval('openAssetForm')('bill', { utility: pump.id });
  const tabs = () => [...doc.querySelectorAll('#modal [data-action="bill-kind"]')];
  check(tabs().length === 2 && /Monthly fuel bill/.test(tabs()[0].textContent) && tabs()[0].classList.contains('active') && /Servicing/.test(tabs()[1].textContent), 'a fuel connection\'s new bill asks: Monthly fuel bill (first) or Servicing');
  check(doc.querySelector('#modal [data-action="bu-add-row"]'), 'the monthly bill\'s upkeep has + Another too');
  tabs()[1].click();
  const form = () => doc.querySelector('#modal form');
  check(/servicing bill/i.test(form().textContent) && !form().elements.units && !form().elements.month && !doc.querySelector('#modal [data-fuel-split]'), 'Servicing: no litres, no month, no fuel split');
  check(form().elements.date.value === today, 'paid on today by default (paid at the pump)');
  check(form().elements[`bu-${filter.id}-cost`] && form().elements[`bu-t-${task.id}-cost`] && /What the bill covers/.test(form().textContent), 'what it covers: the logged job with no cost and the ticked one');
  doc.querySelector('#modal [data-action="bu-add-row"]').click();
  check(form().elements['bu-new-1-item'] && form().elements['bu-new-1-cost'], '+ Another adds a row to type a job in');
  const set = (n, v) => { form().elements[n].value = v; form().elements[n].dispatchEvent(new win.Event('input', { bubbles: true })); };
  set('amount', '12,000');
  set(`bu-t-${task.id}-cost`, '8,000');
  set('bu-new-item', 'Car wash');
  set('bu-new-cost', '1,000');
  set('bu-new-1-item', 'Air freshener');
  set('bu-new-1-cost', '500');
  const parts = doc.querySelector('#modal [data-bill-parts]').textContent;
  check(/2,500 not split/.test(parts.replace(/\s+/g, ' ')), `the total against the bill as you type (${parts.replace(/\s+/g, ' ').trim()})`);
  set(`bu-${filter.id}-cost`, '2,500');
  check(/matches the bill/.test(doc.querySelector('#modal [data-bill-parts]').textContent), 'and when it matches');

  // --- Saved ---
  submitForm(win, 'asset-bill', { amount: '12000', date: today, note: '', [`bu-${filter.id}-cost`]: '2500', [`bu-t-${task.id}-cost`]: '8000', 'bu-new-car': car.id, 'bu-new-item': 'Car wash', 'bu-new-cost': '1000', 'bu-new-1-car': car.id, 'bu-new-1-item': 'Air freshener', 'bu-new-1-cost': '500' });
  const bill = PA.DB.bills.find((b) => b.utility === pump.id);
  check(bill && bill.kind === 'service' && bill.amount === 12000 && !bill.units && !(bill.split || []).length && /^Servicing/.test(bill.period), 'saved as a servicing bill: kind service, no litres or split');
  check(filter.bill === bill.id && filter.cost === 2500, 'the logged job gets its cost, on this bill');
  const oil = PA.DB.upkeep.find((e) => e.item === 'Engine oil' && e.asset === car.id);
  check(oil && oil.cost === 8000 && oil.bill === bill.id && oil.vendor === 'Pump Co', 'the ticked job is logged with its cost');
  check(['Car wash', 'Air freshener'].every((i) => PA.DB.upkeep.some((e) => e.item === i && e.bill === bill.id)), 'both jobs typed in are logged on the bill');

  // --- It isn't fuel, and isn't the month's bill ---
  const fp = U.fuelParts(pump, y);
  check(fp.find((p) => p.label === 'Upkeep')?.amount === 12000 && !fp.find((p) => p.label === 'Not split'), 'This year: all of it is Upkeep, nothing Not split');
  check(U.status(pump).state !== 'paid', 'it doesn\'t count as this month\'s bill being paid');
  win.eval('openAssetForm')('utility', { id: pump.id });
  check(/Servicing/.test(doc.querySelector('#modal .ledger.bills')?.textContent || ''), 'the bills list marks it Servicing');
  win.eval('closeAssetForm')();
  win.eval('openAssetForm')('bill', { id: bill.id });
  check(/: Servicing/.test(form().querySelector('h3').textContent) && !form().elements.units && !tabs().length, 'opened again it\'s the servicing bill (no choice to switch)');
  win.eval('closeAssetForm')();

  // --- Not offered where it makes no sense ---
  win.eval('openAssetForm')('bill', { utility: gas.id });
  check(!tabs().length, 'a gas bill has no choice');
  win.eval('closeAssetForm')();
  check(win.eval('SCHEMA').bills.fields.some(([k]) => k === 'kind'), 'the new field is listed for the Data page');
  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  app.close();
  done();
})();
