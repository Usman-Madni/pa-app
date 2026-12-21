// The document form (21 Dec). Linked to: one line saying which assets, opened grouped by kind (the document's own
// kind first; cash, gold, silver and debts last), only assets owned by someone ticked under Whose (one already linked
// stays and says it isn't theirs). Type: Butler's own list, every type on a tap, fewer as you type. A CNIC, passport or
// driving licence has its own number shape and fields (`details`): a lifetime CNIC, the CNIC number in a passport,
// where a licence was issued and what it allows; numbers in the wrong shape are refused.
const { loadApp, check, done, submitForm, tick } = require('./helpers');

(async () => {
  const app = loadApp();
  const { win, doc, PA } = app;
  const A = win.eval('Assets');
  const People = win.eval('People');
  const changed = win.eval('changed');
  const robin = People.add ? People.add('Robin') : null;
  if (!robin) { PA.DB.people.push({ id: 'p-robin', name: 'Robin', zakat: null }); changed('people'); }
  const rid = robin ? robin.id : 'p-robin';
  const mine = A.add({ kind: 'vehicle', name: 'Corolla', owners: [{ id: 'me', share: 100 }] });
  const plot = A.add({ kind: 'property', name: 'Plot 12', owners: [{ id: 'me', share: 50 }, { id: rid, share: 50 }] });
  const gold = A.add({ kind: 'gold', name: 'Gold set', owners: [{ id: 'me', share: 100 }] });
  const bike = A.add({ kind: 'vehicle', name: 'Robin bike', owners: [{ id: rid, share: 100 }] });
  changed('assets');
  const form = () => doc.querySelector('#modal form');
  const el = (n) => form().elements[n];
  const fire = (x, t) => x.dispatchEvent(new win.Event(t, { bubbles: true }));
  const shown = (a) => { const l = el(`doc-a-${a.id}`).closest('label'); return !l.hidden && !l.closest('.dl-group').hidden; };

  // --- Linked to ---
  win.eval('openAssetForm')('doc', {});
  const box = () => form().querySelector('[data-doc-links]');
  check(box() && !box().open && box().querySelector('[data-dl-text]').textContent === 'None', 'Linked to: closed to start, saying None');
  check(shown(mine) && shown(plot) && shown(gold) && !shown(bike), 'only assets owned by whoever is ticked (you): not Robin\'s bike');
  const order = () => [...box().querySelectorAll('.dl-group:not([hidden])')].map((g) => g.dataset.dlKind);
  check(order().join() === 'property,vehicle,gold', `grouped by kind, gold at the bottom (${order()})`);
  el('type').value = 'Vehicle registration';
  fire(el('type'), 'input');
  check(order()[0] === 'vehicle', 'a vehicle\'s paper: Vehicles first');
  el(`doc-p-${rid}`).checked = true;
  fire(el(`doc-p-${rid}`), 'change');
  check(shown(bike), 'Robin ticked too: Robin\'s bike shows');
  el(`doc-a-${plot.id}`).checked = true;
  fire(el(`doc-a-${plot.id}`), 'change');
  el(`doc-a-${mine.id}`).checked = true;
  fire(el(`doc-a-${mine.id}`), 'change');
  check(box().querySelector('[data-dl-text]').textContent === 'Corolla, Plot 12', `the line names what's linked (${box().querySelector('[data-dl-text]').textContent})`);
  el('doc-p-me').checked = false;
  fire(el('doc-p-me'), 'change');
  check(shown(mine) && !shown(gold) && !el(`doc-a-${mine.id}`).closest('label').querySelector('.dl-not').hidden, 'you unticked: your gold goes; the Corolla stays, ticked, "not theirs"');
  submitForm(win, 'asset-doc', { name: 'Car papers', number: '' });
  const papers = PA.DB.docs.find((d) => d.name === 'Car papers');
  check(papers && papers.assets.includes(mine.id) && papers.assets.includes(plot.id) && papers.people.join() === rid, 'saved with both links');
  win.eval('closeAssetForm')(true);

  // --- The type list ---
  win.eval('openAssetForm')('doc', {});
  el('type').value = 'Passport';
  el('type').dispatchEvent(new win.FocusEvent('focusin', { bubbles: true }));
  const opts = () => [...form().querySelectorAll('.type-opt')].map((o) => o.dataset.typeOpt);
  check(opts().length === win.eval('DOC_TYPES').length && opts()[0] === 'CNIC', `a tap shows every type, even with one chosen (${opts().length})`);
  el('type').value = 'dri';
  fire(el('type'), 'input');
  check(opts().join() === 'Driving licence', 'typing narrows it');
  form().querySelector('[data-type-opt="Driving licence"]').dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  check(el('type').value === 'Driving licence' && form().querySelector('.type-menu').hidden, 'picking one fills it in and closes the list');

  // --- Driving licence ---
  check(el('id-issuedBy') && el('id-other') && el('id-class-0'), 'a licence: Issued by, its categories, and "A different number"');
  el('number').value = '3520212345671';
  fire(el('number'), 'input');
  check(el('number').value === '35202-1234567-1', `its number is the CNIC's, dashes put in (${el('number').value})`);
  el('id-issuedBy').value = 'Punjab';
  el('id-class-0').checked = true;
  el('id-class-1').checked = true;
  submitForm(win, 'asset-doc', { name: 'My licence', expires: '' });
  const lic = PA.DB.docs.find((d) => d.name === 'My licence');
  check(lic && lic.number === '35202-1234567-1' && lic.details.issuedBy === 'Punjab' && lic.details.categories.join() === 'Motorcycle,Car / Jeep' && !lic.details.otherNumber, 'saved: where it was issued and what it allows');
  win.eval('closeAssetForm')(true);

  // --- CNIC ---
  win.eval('openAssetForm')('doc', {});
  el('type').value = 'CNIC';
  fire(el('type'), 'input');
  el('number').value = '12345abc12345';
  fire(el('number'), 'input');
  check(el('number').value === '12345-12345', 'CNIC: digits only, dashes as you type');
  submitForm(win, 'asset-doc', { name: 'My CNIC' });
  check(/13 digits/.test(form().textContent) && !PA.DB.docs.some((d) => d.name === 'My CNIC'), 'a short CNIC number is refused');
  el('number').value = '12345-1234567-1';
  el('id-lifetime').checked = true;
  fire(el('id-lifetime'), 'change');
  check(form().querySelector('[data-id-expiry]').hidden, 'Lifetime: no expiry to fill in');
  submitForm(win, 'asset-doc', { expires: '2031-01-01' });
  const cnic = PA.DB.docs.find((d) => d.name === 'My CNIC');
  check(cnic && cnic.details.lifetime === true && cnic.expires === '' && cnic.renewMonths === 0 && !PA.DB.tasks.some((t) => String(t.id).includes(cnic.id)), 'saved for life: no expiry, no renew task');
  win.eval('closeAssetForm')(true);

  // --- Passport ---
  win.eval('openAssetForm')('doc', {});
  el('type').value = 'Passport';
  fire(el('type'), 'input');
  el('number').value = 'ab 1234567';
  fire(el('number'), 'input');
  check(el('number').value === 'AB1234567' && el('id-cnic'), 'passport: capitals, no spaces; and the CNIC number in it');
  el('id-cnic').value = '123451234567';
  fire(el('id-cnic'), 'input');
  submitForm(win, 'asset-doc', { name: 'My passport' });
  check(/CNIC number in the passport/.test(form().textContent), 'a short CNIC number in it is refused');
  el('id-cnic').value = '12345-1234567-1';
  el('number').value = 'A1234567';
  submitForm(win, 'asset-doc', {});
  check(/two letters and 7 digits/.test(form().textContent), 'a passport number in the wrong shape is refused');
  submitForm(win, 'asset-doc', { number: 'AB1234567' });
  const pass = PA.DB.docs.find((d) => d.name === 'My passport');
  check(pass && pass.number === 'AB1234567' && pass.details.cnic === '12345-1234567-1', 'saved with the CNIC number in it');
  win.eval('closeAssetForm')(true);

  // An older "National ID card" works as a CNIC; a plain type keeps no details
  win.eval('openAssetForm')('doc', {});
  el('type').value = 'National ID card';
  fire(el('type'), 'input');
  check(form().querySelector('[data-id-extra]').dataset.idExtra === 'cnic', 'an older "National ID card" is a CNIC');
  el('type').value = 'Will';
  fire(el('type'), 'input');
  submitForm(win, 'asset-doc', { name: 'Will', number: 'W-7' });
  const will = PA.DB.docs.find((d) => d.name === 'Will');
  check(will && will.number === 'W-7' && !('details' in will), 'any other type: its number as typed, no details');
  win.eval('closeAssetForm')(true);
  win.eval('openAssetForm')('doc', { id: lic.id });
  check(el('id-issuedBy').value === 'Punjab' && el('id-class-1').checked, 'opened again: its details are there');
  check(app.errors.length === 0, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  await tick(300);
  app.close();
  done();
})();
