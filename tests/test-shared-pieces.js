// The pieces shared across the app (24 Dec), so pages can't drift apart. Files: the same row (open, rename, remove) and
// adding buttons on every kind of record; picked before the first save they wait and go with Save; a rename moves the
// real file and everything that uses it follows, a plain file in the Vault taking the new name. The laptop's camera: a
// window with Take, Retake, Use, off once closed, its photo going in like a picked file. The one suggestion list, the
// one Whose, the one renew list. Undo for a rent payment, a term and a plan job. Lists a newer Butler added are kept.
const fs = require('fs');
const path = require('path');
const { loadApp, fakeFolder, answer, submitForm, tick, check, done } = require('./helpers');

(async () => {
  let tracks = 0;
  const live = () => ({ getTracks: () => [{ stop() { tracks--; } }], getVideoTracks: () => [{ getSettings: () => ({ deviceId: 'b' }) }] });
  const cam = { fail: '', asked: [] };
  const app = loadApp({
    before(win) {
      Object.defineProperty(win.navigator, 'mediaDevices', { value: {
        async getUserMedia(c) { cam.asked.push(c); if (cam.fail) { const e = new Error('x'); e.name = cam.fail; throw e; } tracks++; return live(); },
        async enumerateDevices() { return [{ kind: 'videoinput', deviceId: 'a', label: 'Front' }, { kind: 'videoinput', deviceId: 'b', label: 'Desk' }, { kind: 'audioinput', deviceId: 'm' }]; },
      } });
      Object.defineProperty(win.HTMLMediaElement.prototype, 'srcObject', { set() {}, configurable: true });
      Object.defineProperty(win.HTMLVideoElement.prototype, 'videoWidth', { get: () => 640 });
      Object.defineProperty(win.HTMLVideoElement.prototype, 'videoHeight', { get: () => 480 });
      win.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
      win.HTMLCanvasElement.prototype.toBlob = function toBlob(cb) { cb(new win.Blob(['jpg'], { type: 'image/jpeg' })); };
      win.URL.createObjectURL = () => 'blob:pic';
      win.URL.revokeObjectURL = () => {};
    },
  });
  const { win, doc, PA } = app;
  const [A, Vault, Rentals, Upkeep, Utilities, Camera, Undo, changed, open] = ['Assets', 'Vault', 'Rentals', 'Upkeep', 'Utilities', 'Camera', 'Undo', 'changed', 'openAssetForm'].map((x) => win.eval(x));
  const folder = fakeFolder('Attachments');
  PA.AT.dir = folder;
  PA.AT.SETTLE_MS = 1e6;
  const $ = (q) => doc.querySelector(q);
  const file = (name, type = 'image/jpeg') => new win.File(['x'], name, { type });
  const pick = async (el, files) => { Object.defineProperty(el, 'files', { value: files, configurable: true }); el.dispatchEvent(new win.Event('change', { bubbles: true })); delete el.files; await tick(30); };
  const close = () => win.eval('closeAssetForm')(true);
  const buttons = (root) => ['rec-file-open', 'rec-file-rename'].every((x) => root.querySelector(`[data-action="${x}"]`)) && !!root.querySelector('[data-action="rec-file-remove"], [data-action="plain-remove"]');

  // --- No folder yet: the way to sort it out, in place ---
  open('doc', {});
  check(!$('#modal [data-pending-files]') && $('#modal [data-action="at-folder"]'), 'no attachments folder yet: the button to choose one, right there');
  $('#modal [name="name"]').value = 'Half typed';
  PA.AT.status = 'ok';
  win.eval('FilesUI').refresh();
  check($('#modal [data-pending-files]') && $('#modal [name="name"]').value === 'Half typed', 'once chosen, Add file appears and what was typed stays');

  // --- Before the first save ---
  await pick($('#modal [data-pending-files]'), [file('one.jpg'), file('two.pdf', 'application/pdf')]);
  await pick($('#modal [data-pending-files]'), [file('three.jpg')]);
  check(doc.querySelectorAll('#modal [data-pending-list] .file-row').length === 3 && $('#modal [name="name"]').value === 'Half typed', 'files picked before saving are listed; a second pick adds to the first');
  $('#modal [data-action="pending-off"][data-i="1"]').click();
  submitForm(win, 'asset-doc', { name: 'My lease', type: 'Lease' });
  await tick(40);
  const d = PA.DB.docs.find((x) => x.name === 'My lease');
  check(d.attachments.length === 2 && d.attachments.map((a) => a.original).join() === 'one.jpg,three.jpg' && d.attachments.every((a) => folder.at(a.file)), 'a document: the ones kept go with Save');
  check(buttons($('#modal .value-history .file-row')), 'its files: open, rename, remove');
  close();
  open('asset', { kind: 'cash' });
  await pick($('#modal [data-pending-files]'), [file('card.jpg')]);
  $('#modal [data-asset-kind]').value = 'gold';
  $('#modal [data-asset-kind]').dispatchEvent(new win.Event('change', { bubbles: true }));
  submitForm(win, 'asset-asset', { name: 'Bangles', weight: '10' });
  await tick(40);
  const gold = PA.DB.assets.find((x) => x.name === 'Bangles');
  check(gold.attachments?.length === 1, 'an asset: kept through a change of kind, and with Save');
  close();
  open('rental', {});
  await pick($('#modal [data-pending-files]'), [file('lease.pdf', 'application/pdf')]);
  submitForm(win, 'asset-rental', { name: 'Shop', start: '2026-01-01', months: '11', rent: '50000' });
  await tick(40);
  const r = PA.DB.rentals[0];
  const rd = PA.DB.docs.find((x) => x.rental === r.id);
  check(rd && rd.term === r.terms[0].id, 'a rental agreement: its scan goes on its first term');
  close();

  // --- Rename, everywhere ---
  const car = A.add({ kind: 'vehicle', name: 'Civic' });
  const e = Upkeep.add({ asset: car.id, date: '2026-06-01', type: 'service', item: 'Oil', cost: 100 });
  const ev = win.eval('Events').add({ title: 'Dentist', date: '2026-07-01' });
  changed('assets', 'upkeep', 'events');
  for (const [rec, key] of [[car, 'assets'], [e, 'upkeep'], [ev, 'events']]) await PA.AT.add(rec, [file('a.jpg')], key, true);
  const u = win.eval('Utilities').add ? Utilities.add({ type: 'Phone', name: 'Mobile' }) : null;
  const rename = async (sel, to) => { $(sel).click(); await answer(win, true, to); await tick(30); };
  for (const [type, rec, key] of [['doc', d, 'docs'], ['asset', car, 'assets'], ['upkeep', e, 'upkeep'], ['event', ev, 'events']]) {
    open(type, { id: rec.id });
    const box = $('#modal [name="name"], #modal [name="title"], #modal [name="what"]');
    box.value = 'Typed but not saved';
    const old = rec.attachments[0].file;
    await rename('#modal [data-action="rec-file-rename"]', `New ${key}`);
    check(rec.attachments[0].name === `New ${key}.jpg` && folder.at(rec.attachments[0].file) && !folder.at(old) && $('#modal .file-row').textContent.includes(`New ${key}.jpg`) && box.isConnected && box.value === 'Typed but not saved', `${key}: Rename renames the real file, and what's typed on the pop-up stays`);
    close();
  }
  open('rent-term', { id: r.id, term: r.terms[0].id });
  check(buttons($('#modal .file-row')), "a rental term's agreement: the same buttons");
  await rename('#modal [data-action="rec-file-rename"]', 'Signed copy');
  check(rd.attachments[0].name === 'Signed copy.pdf' && rd.name === 'Signed copy', 'renamed; as a thing of its own in the Vault it goes by the new name');
  close();
  if (u) {
    const b = Utilities.addBill({ utility: u.id, month: '2026-05', amount: 10 });
    changed('utilities', 'bills');
    await Utilities.addBillFiles(b, [file('b.jpg')]);
    open('bill', { id: b.id });
    check(buttons($('#modal .file-row')) && $('#modal [data-input="bill-files"]'), 'a bill: the same buttons');
    close();
  }
  // a Vault file on two tasks: one file, so both follow
  const t1 = PA.addTask({ title: 'One' });
  const t2 = PA.addTask({ title: 'Two' });
  PA.AT.link(t1, 'tasks', d.attachments[0]);
  PA.AT.link(t2, 'tasks', d.attachments[0]);
  await PA.AT.rename(t1, t1.attachments[0].id, 'Shared', 'tasks');
  check([t1, t2, d].every((x) => x.attachments[0].name === 'Shared.jpg' && x.attachments[0].file === d.attachments[0].file), 'a Vault file renamed on a task: the Vault and the other task follow');
  // the Folders tab
  PA.device.set('vaultTab', 'folders');
  PA.device.set('vaultAt', { top: 'me', path: 'Rentals/Shop' });
  win.eval('setView')('vault');
  check(buttons($('#main .item')) && $('#main [data-input="vault-files"]'), 'the Vault\'s folders: the same buttons');
  // Musings
  const m = win.eval('Musings').add();
  m.title = 'Rain';
  changed('musings');
  PA.state.musing = m.id;
  win.eval('setView')('musings');
  $('[data-action="musing-edit"]').click();
  await pick($('[data-input="musing-pics"]'), [file('a.jpg'), file('b.jpg')]);
  await rename('#main .mg-row [data-action="rec-file-rename"]', 'Garden');
  $('[data-musing-field="title"]').value = 'Storm';
  $('[data-action="musing-done"]').click();
  await tick(40);
  check(m.attachments[0].name === 'Garden.jpg' && /^Storm/.test(m.attachments[1].name), 'a piece: a picture you renamed keeps its name on Done; the others follow the title');

  // --- One place only: no page draws its own ---
  const src = fs.readFileSync(path.join(__dirname, '..', 'PA App.html'), 'utf8');
  check((src.match(/capture="environment"/g) || []).length === 1 && (src.match(/data-action="rec-file-rename"|data-action=\\"rec-file-rename/g) || []).length === 1, 'Take photo and Rename are drawn in one place (FilesUI)');
  check(!/<datalist/.test(src) && (src.match(/<legend>Whose<\/legend>/g) || []).length === 1 && (src.match(/'6 months before'/g) || []).length === 1, 'no browser suggestion lists; one Whose; one renew list');

  // --- The laptop's camera ---
  open('asset', { id: car.id });
  const n = car.attachments.length;
  const btn = () => $('#modal [data-action="camera"]');
  btn().click();
  await tick(10);
  check($('#camera') && tracks === 1 && cam.asked[0].audio === false && win.getComputedStyle($('#camera video')).display === 'block', 'Take photo opens the camera, its picture showing (no sound)');
  check(!$('#camera [data-camera-pick]').hidden && $('#camera [data-camera-pick]').value === 'b' && $('#camera [data-camera-pick]').options.length === 2, 'two cameras: a choice, on the one in use');
  $('#camera [data-camera-pick]').value = 'a';
  $('#camera [data-camera-pick]').dispatchEvent(new win.Event('change', { bubbles: true }));
  await tick(10);
  check(tracks === 1 && cam.asked[1].video.deviceId.exact === 'a', 'the other one: the first is turned off');
  $('#camera [data-action="camera-take"]').click();
  await tick(10);
  check($('#camera [data-action="camera-use"]') && $('#camera video').hidden, 'Take shows the photo, with Retake and Use');
  $('#camera [data-action="camera-retake"]').click();
  check(!$('#camera video').hidden && $('#camera [data-action="camera-take"]'), 'Retake goes back to the camera');
  $('#camera [data-action="camera-take"]').click();
  await tick(10);
  $('#camera [data-action="camera-use"]').click();
  await tick(40);
  check(!$('#camera') && tracks === 0 && car.attachments.length === n + 1 && /^Photo /.test(car.attachments[n].original), 'Use: the photo is on the asset, the camera off');
  btn().click();
  await tick(10);
  doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  check(!$('#camera') && tracks === 0 && $('#modal form'), 'Esc closes the camera only, and turns it off');
  btn().click();
  Camera.close(); // before the browser has answered
  await tick(10);
  check(tracks === 0 && !$('#camera'), 'closed while it was still starting: the camera doesn\'t stay on');
  cam.fail = 'NotAllowedError';
  btn().click();
  await tick(10);
  check(/isn't allowed to use the camera/.test($('#camera').textContent) && !$('#camera [data-action="camera-take"]'), 'not allowed: it says so, and how');
  Camera.close();
  close();

  // --- The suggestion list ---
  open('upkeep', { asset: car.id });
  const what = $('#modal [name="what"]');
  const menu = what.parentElement.querySelector('.type-menu');
  check(menu.hidden, 'a pop-up that starts in the box doesn\'t open its list by itself');
  what.click();
  check(!menu.hidden && menu.textContent.includes('Oil'), 'a tap shows the list');
  what.value = 'oi';
  what.dispatchEvent(new win.Event('input', { bubbles: true }));
  menu.querySelector('.type-opt').dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  what.click();
  check(/oil/i.test(what.value) && menu.hidden, 'picking one fills it, and the same tap doesn\'t open it again');
  close();
  Object.assign(m, { collections: ['Poems', 'Travel'] });
  changed('musings');
  $('[data-action="musing-edit"]').click();
  const col = $('[data-musing-field="collections"]');
  col.value = 'Poems, tr';
  col.dispatchEvent(new win.Event('input', { bubbles: true }));
  const opts = [...col.parentElement.querySelectorAll('.type-opt')].map((o) => o.textContent);
  col.parentElement.querySelector('.type-opt').dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  check(opts.join() === 'Travel' && col.value === 'Poems, Travel', 'collections: each after a comma, the first kept');

  // --- Undo for parts of a record ---
  Rentals.pay(r, { month: '2026-01', amount: 50000, date: '2026-01-05' });
  Rentals.pay(r, { month: '2026-01', amount: 700, date: '2026-01-06' });
  changed('rentals');
  const undo = () => [...doc.querySelectorAll('#toasts [data-action="undo-offer"]')].pop();
  open('rent-pay', { id: r.id, month: '2026-01' });
  const pays = () => PA.DB.rentals[0].payments.map((p) => p.amount).sort().join();
  $(`#modal [data-action="rent-pay-remove"][data-pay="${r.payments[0].id}"]`).click();
  const first = undo();
  $(`#modal [data-action="rent-pay-remove"][data-pay="${PA.DB.rentals[0].payments[0].id}"]`).click();
  check(pays() === '' && /Rs 700/.test($('#toasts').textContent), 'two rent payments deleted, each with its own Undo');
  undo().click();
  check(pays() === '700', 'Undo on the second brings back only the second');
  first.click();
  check(pays() === '50000,700', 'and on the first, the first');
  close();
  Rentals.renew ? Rentals.renew(PA.DB.rentals[0], { start: '2026-12-01', months: 11, rent: 60000 }) : PA.DB.rentals[0].terms.push({ id: 't2', start: '2026-12-01', months: 11, rent: 60000, note: '' });
  changed('rentals');
  win.eval('rentalTasks')();
  const openRenew = () => PA.DB.tasks.filter((t) => t.id.startsWith('rent-renew-') && !t.done).map((t) => t.id).sort().join();
  const had = [PA.DB.rentals[0].terms.length, openRenew()].join('|');
  open('rent-term', { id: r.id, term: PA.DB.rentals[0].terms[0].id });
  $('#modal [data-action="rent-term-delete"]').click();
  check(PA.DB.rentals[0].terms.length === 1, 'a term deleted');
  undo().click();
  check([PA.DB.rentals[0].terms.length, openRenew()].join('|') === had, 'Undo brings back the term and its tasks as they were');
  const house = A.add({ kind: 'property', name: 'House', amount: 1, date: '2026-01-01' });
  house.plan = [{ id: 'p1', item: 'AC service', months: 1, since: '2026-01-01' }];
  changed('assets');
  win.eval('upkeepTasks')();
  const job = () => PA.DB.tasks.filter((t) => t.id.startsWith(`up-${house.id}-`) && !t.done).length;
  check(job() === 1, '(a plan job with its task)');
  open('plan', { asset: house.id, id: 'p1' });
  $('#modal [data-action="plan-delete"]').click();
  check(!A.list('all').find((a) => a.id === house.id).plan.length && job() === 0, 'taken off the plan, its task with it');
  undo().click();
  check(PA.DB.assets.find((a) => a.id === house.id).plan.length === 1 && job() === 1 && !PA.DB.trash.some((x) => x.kind === 'tasks' && x.item.id.startsWith('up-')), 'Undo brings back the job and its task, and nothing stays in the Bin');

  // --- Renew choices, and a newer Butler's lists ---
  open('rental', { id: r.id });
  check([...$('#modal [name="renewMonths"]').options].map((o) => o.value).join() === '0,1,2,3,6,12', 'a rental can remind up to a year before, like a document');
  close();
  const data = PA.DB.exportAll();
  PA.DB.importAll({ ...data, wishes: [{ id: 'w1', text: 'later', updated: 1 }] });
  check(PA.DB.exportAll().wishes?.length === 1, 'a list from a newer Butler is carried along when this one saves');
  const merged = win.eval('mergeData')(PA.DB.exportAll(), { ...data, wishes: [{ id: 'w2', updated: 2 }] });
  check(merged.wishes.map((w) => w.id).join() === 'w1,w2', 'and merged, record by record');
  PA.DB.load();
  check(PA.DB.exportAll().wishes?.length === 1, 'and still there after a restart');
  PA.DB.importAll(data);
  check(!app.errors.length, 'no script errors' + (app.errors[0] ? ': ' + app.errors[0] : ''));
  app.close();

  // --- Read-only: files only open ---
  const ro = loadApp({ query: '?readonly' });
  ro.PA.DB.docs.push({ id: 'd1', cat: 'id', name: 'X', people: ['me'], assets: [], attachments: [{ id: 'a1', name: 'x.pdf', file: 'x.pdf', type: 'application/pdf', size: 1 }] });
  ro.win.eval('openAssetForm')('doc', { id: 'd1' });
  check(ro.doc.querySelector('#modal [data-action="rec-file-open"]') && !ro.doc.querySelector('#modal [data-file-add]') && ['rec-file-rename', 'camera', 'undo-offer'].every((x) => ro.win.eval('EDIT_ACTIONS').has(x)), 'read-only: nothing to add with; renaming, the camera and Undo are edit-only');
  ro.close();
  done();
})();
