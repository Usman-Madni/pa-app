// Attachments: folder, smart names, never overwriting, only names in the data file, open, 📌 kept-on-every-repeat
// vs this-one-only, renaming (and its real file), deleting only unused files, series history, reconnect, phone.
const { loadApp, fakeFile, fakeFolder, answer, tick, check, done } = require('./helpers');

(async () => {
  const folder = fakeFolder('PA Attachments');
  const dataFile = fakeFile();
  const app = loadApp({ pickFolder: folder, pickFile: dataFile, storage: { dev_taskLayout: '"list"' } });
  const { win, doc, PA } = app;
  await PA.DF.createNew();
  PA.AT.SETTLE_MS = 600000; // files following their task to its folder: test-file-folders (not mid-way through this one)
  const opened = [];
  win.open = (url) => { opened.push(url); };
  win.URL.createObjectURL = (f) => { opened.push(f); return 'blob:fake'; };
  win.URL.revokeObjectURL = () => {};
  const drawer = () => doc.querySelector('#drawer');
  const click = (sel) => doc.querySelector(sel).click();

  const t = PA.addTask({ title: 'Aug elec bill', due: '2026-09-05T23:59' });
  doc.querySelector('[data-view="tasks"]').click();
  click(`[data-action="open-task"][data-id="${t.id}"]`);
  check(drawer().textContent.includes('Choose attachments folder'), 'before a folder is chosen, the drawer asks for one');
  click('#drawer [data-action="at-folder"]');
  await tick(10);
  check(PA.AT.status === 'ok' && drawer().querySelector('[data-input="rec-attach"]'), 'after choosing a folder, "Attach files" appears');

  // Smart names, never overwriting; in your Tasks folder (test-file-folders has the rest)
  const T = () => folder.dirs.Me.dirs.Tasks;
  await (await (await folder.getDirectoryHandle('Me', { create: true })).getDirectoryHandle('Tasks', { create: true })).getFileHandle('Aug elec bill 2026.pdf', { create: true }); // already there
  const pdf = new win.File(['%PDF-1.4 fake'], 'scan0003.PDF', { type: 'application/pdf' });
  const photo = new win.File(['jpgdata'], 'IMG_2041.jpg', { type: 'image/jpeg' });
  await PA.AT.add(t, [pdf, photo]);
  const [a1, a2] = t.attachments;
  check(a1.name === 'Aug elec bill 2026 (2).pdf' && a1.file === `Me/Tasks/${a1.name}`, 'named from the task (+ year), and never overwrites a file already there');
  check(a2.name === 'Aug elec bill 2026.jpg' && a2.original === 'IMG_2041.jpg', 'photo named too; the original name is remembered');
  check(folder.at(a1.file) && folder.at(a1.file).parts[0] === pdf, 'the file itself is copied into the folder');
  check(a1.keep === false && a2.keep === false, 'new attachments belong to this one only');
  check(doc.querySelector('#main [title="Attachments"] use[href="#i-paperclip"]') && doc.querySelector('#main [title="Attachments"]').textContent.trim() === '2', 'list shows a paperclip and 2');

  // Data file holds only names, never contents
  await PA.DF.save();
  const saved = dataFile.json().data.tasks.find((x) => x.id === t.id).attachments;
  check(saved.length === 2 && saved[0].file === a1.file && saved[0].size > 0 && !JSON.stringify(saved).includes('PDF-1.4'), 'data file stores names and sizes only');

  // Open / missing file
  click(`#drawer [data-action="rec-file-open"][data-att="${a2.id}"]`);
  await tick(10);
  check(doc.querySelector('#viewer .viewer-img')?.getAttribute('src') === 'blob:fake' && !opened.includes('blob:fake'), 'a photo opens large in Butler\'s viewer');
  click('#viewer [data-action="viewer-open"]');
  await tick(10);
  check(opened.includes('blob:fake'), 'its Open shows the file itself');
  click('#viewer [data-action="viewer-close"]');
  check(!doc.querySelector('#viewer'), 'and it closes');
  click(`#drawer [data-action="rec-file-open"][data-att="${a1.id}"]`);
  await tick(10);
  check(!doc.querySelector('#viewer') && opened.filter((x) => x === 'blob:fake').length === 2, 'other files open as before');
  const keepCopy = T().files[a2.name];
  delete T().files[a2.name];
  win.eval('Viewer').open([a2]);
  click('#viewer [data-action="viewer-open"]');
  await tick(10);
  check(doc.querySelector('#toasts').textContent.includes('not in the attachments folder'), 'a missing file gives a clear message');
  win.eval('Viewer').close();
  T().files[a2.name] = keepCopy;

  // Make it repeat; 📌 shows; keep the photo (say, the meter location) on every repeat
  t.repeat = { freq: 'monthly', interval: 1, days: [], monthMode: 'date', unit: 'days', until: '', anchorDay: 5 };
  t.title = 'Elec bill'; t.period = 'Aug'; // the date as its own moving part
  PA.renderDrawer();
  check(drawer().querySelectorAll('[data-action="toggle-keep"]').length === 2, 'a repeating task shows the 📌 switch on each file');
  click(`#drawer [data-action="toggle-keep"][data-att="${a2.id}"]`);
  check(a2.keep === true && a1.keep === false, '📌 marks one file to keep on every repeat');

  const next = PA.Series.tick(t).next;
  check(PA.fullTitle(next) === 'Elec bill (Sep)', 'next copy is "Elec bill (Sep)"');
  check(next.attachments.length === 1 && next.attachments[0].file === a2.file && next.attachments[0].keep === true, 'only the 📌 file carries over');
  check(t.attachments.length === 2, "the bill stays with August's (done) copy");

  // Rename a 📌 kept file → every copy and the real file
  PA.state.openTask = next.id;
  PA.renderDrawer();
  click(`#drawer [data-action="rec-file-rename"][data-att="${next.attachments[0].id}"]`);
  await answer(win, true, 'Meter photo');
  await tick(20);
  check(next.attachments[0].name === 'Meter photo.jpg' && t.attachments[1].name === 'Meter photo.jpg', 'renaming a 📌 file renames it in every copy');
  check(T().files['Meter photo.jpg'] && !T().files['Aug elec bill 2026.jpg'] && next.attachments[0].file === 'Me/Tasks/Meter photo.jpg', 'and renames the real file, in its folder');

  // Rename a this-one-only file → just this task, and the real file
  PA.state.openTask = t.id;
  PA.renderDrawer();
  click(`#drawer [data-action="rec-file-rename"][data-att="${a1.id}"]`);
  await answer(win, true, 'August electricity bill');
  await tick(20);
  check(a1.name === 'August electricity bill.pdf' && T().files['August electricity bill.pdf'] && !T().files['Aug elec bill 2026 (2).pdf'], 'renaming a this-one-only file renames it and its real file');
  check(T().files['Aug elec bill 2026.pdf'], "someone else's file in the folder is untouched");

  // An older shared (not 📌) file: renaming gives this task its own copy, the other keeps the old one
  const legacyA = PA.addTask({ title: 'Old A' });
  const legacyB = PA.addTask({ title: 'Old B' });
  await folder.getFileHandle('shared.pdf', { create: true });
  legacyA.attachments.push({ id: 'la', name: 'shared.pdf', file: 'shared.pdf', size: 1, type: 'application/pdf' });
  legacyB.attachments.push({ id: 'lb', name: 'shared.pdf', file: 'shared.pdf', size: 1, type: 'application/pdf' });
  await PA.AT.rename(legacyA, 'la', 'A only');
  check(legacyA.attachments[0].file === 'A only.pdf' && legacyB.attachments[0].file === 'shared.pdf' && folder.files['shared.pdf'] && folder.files['A only.pdf'], 'a shared this-one-only file: this task gets its own renamed copy');

  // Remove: file deleted only when no task uses it
  let removing = PA.AT.remove(next, next.attachments[0].id);
  check(/Remove "Meter photo\.jpg" from this task\?/.test(await answer(win, true)), 'removing asks first');
  await removing;
  check(T().files['Meter photo.jpg'], 'removing from one copy keeps the file while another copy uses it');
  removing = PA.AT.remove(t, t.attachments[1].id);
  await answer(win, true);
  await removing;
  check(!T().files['Meter photo.jpg'], 'removing it from the last task deletes the file');
  removing = PA.AT.remove(t, t.attachments[0].id);
  await answer(win, false);
  await removing;
  check(t.attachments.length === 1, 'saying No keeps the attachment');

  // Series history on the new copy: August with its bill
  PA.state.openTask = next.id;
  PA.renderDrawer();
  const hist = drawer().querySelector('.history');
  check(hist && hist.textContent.includes('Elec bill (Aug)') && hist.textContent.includes('August electricity bill.pdf') && hist.textContent.includes('done'), "history shows August's copy, done, with its bill");
  opened.length = 0;
  drawer().querySelector(`.history [data-action="rec-file-open"][data-rec="${t.id}"]`).click();
  await tick(10);
  check(opened.includes('blob:fake'), "August's bill opens from the history");
  drawer().querySelector(`.history [data-action="open-history"][data-id="${t.id}"]`).click();
  check(PA.state.openTask === t.id, 'clicking a history entry opens that copy');
  check(!drawer().querySelector('.history') && drawer().textContent.includes('Current copy: Elec bill (Sep)'), "August's history doesn't list the current September copy, but links to it");
  drawer().querySelector(`[data-action="open-history"][data-id="${next.id}"]`).click();
  check(PA.state.openTask === next.id, 'the link opens the current copy');
  // A third copy: September's done, October is current → October's history: Sep then Aug; Sep's history: only Aug
  const oct = PA.Series.tick(next).next;
  PA.state.openTask = oct.id;
  PA.renderDrawer();
  const titles = [...drawer().querySelectorAll('.history-item .link-btn')].map((b) => b.textContent);
  check(titles.join(',') === 'Elec bill (Sep),Elec bill (Aug)', `history is newest first and only past copies (got ${titles.join(',')})`);
  PA.state.openTask = next.id;
  PA.renderDrawer();
  const sepTitles = [...drawer().querySelectorAll('.history-item .link-btn')].map((b) => b.textContent);
  check(sepTitles.join(',') === 'Elec bill (Aug)', "September's history has only August — not the later October copy");

  // Restart: permission needs a click again
  const storage = {};
  for (let i = 0; i < win.localStorage.length; i++) { const k = win.localStorage.key(i); storage[k] = win.localStorage.getItem(k); }
  // --- A file shared with something in the Bin stays, so restoring it brings the file back too (24 Dec) ---
  const paper = { id: 'paper', type: 'Agreement', name: 'Flat papers', people: ['me'], attachments: [], created: 1 };
  PA.DB.docs.push(paper);
  await PA.AT.add(paper, [new win.File(['scan'], 'scan.pdf', { type: 'application/pdf' })], 'docs');
  const scan = paper.attachments[0].file;
  const t2 = PA.addTask({ title: 'Sign the papers' });
  PA.AT.link(t2, 'tasks', paper.attachments[0]);
  const Trash = win.eval('Trash');
  Trash.discard([['docs', paper]], 'Flat papers');
  const unshare = PA.AT.remove(t2, t2.attachments[0].id);
  await answer(win, true);
  await unshare;
  check(!t2.attachments.length && folder.at(scan), 'removed from a task while its document is in the Bin: the file stays');
  Trash.restore(PA.DB.trash.find((e) => e.item.id === 'paper').id);
  const back = PA.DB.docs.find((d) => d.id === 'paper');
  check(back && back.attachments[0].file === scan && folder.at(scan), 'restored: the document has its file');
  const last = PA.AT.remove(back, back.attachments[0].id, 'docs');
  await answer(win, true);
  await last;
  check(!folder.at(scan), 'removed from the last thing using it: the file goes');

  app.close();
  folder.permission = 'prompt';
  const again = loadApp({ storage, pickFolder: folder });
  again.PA.AT.dir = folder; // jsdom has no IndexedDB, so put the remembered folder back by hand
  await again.PA.AT.init();
  check(again.PA.AT.status === 'reconnect', 'after a restart the folder needs reconnecting');
  again.PA.state.openTask = t.id;
  again.PA.renderDrawer();
  folder.permission = 'granted';
  again.doc.querySelector('#drawer [data-action="at-reconnect"]').click();
  await tick(10);
  check(again.PA.AT.status === 'ok', 'one click reconnects');
  again.close();

  // Phone, signed out: names visible, nothing can be changed, and it says how to open them (test-phone-files)
  const ro = loadApp({ fsa: false });
  await ro.PA.RO.open({ name: 'd.json', text: async () => JSON.stringify({ app: 'PA App', version: 2, saveToken: 't', data: {
    tasks: [{ id: 'p', title: 'Passport renewal', attachments: [{ id: 'a1', name: 'passport.jpg', file: 'passport.jpg', size: 2048, type: 'image/jpeg' }] }],
    notes: [], events: [], buckets: [], labels: [],
  } }) });
  ro.PA.state.openTask = 'p';
  ro.PA.renderDrawer();
  const rd = ro.doc.querySelector('#drawer');
  check(rd.textContent.includes('passport.jpg') && rd.textContent.includes('Sign in to OneDrive to open these'), 'signed-out phone shows attachment names and says to sign in to open them');
  check(!rd.querySelector('[data-input="rec-attach"]') && rd.querySelector('fieldset').disabled, 'phone cannot attach, rename or remove files');
  await ro.PA.AT.add(ro.PA.DB.tasks[0], [new ro.win.File(['x'], 'x.txt')]);
  check(ro.PA.DB.tasks[0].attachments.length === 1, 'phone cannot add attachments even if asked');
  ro.close();
  done();
})();
