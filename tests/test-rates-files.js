// Moon sightings (11 Dec): the Islamic date under Butler (or My Day's line on the phone) opens the last 12 months, each
// with three evenings to pick; changing a day's rates (and moving them to another day, which asks before replacing);
// file names cleaned of what Windows, OneDrive and the browser refuse and cut at a whole word; gold and silver's icons.
const { loadApp, fakeFolder, check, done, submitForm, answer, tick } = require('./helpers');

(async () => {
  const app = loadApp();
  const { win, doc, PA } = app;
  const H = win.eval('Hijri');
  const A = win.eval('Assets');
  const changed = win.eval('changed');
  const modal = () => doc.querySelector('#modal form');

  // --- Moon sightings (11 Dec), from the date under Butler ---
  const HM = win.eval('HIJRI_MONTHS');
  const rows = () => [...modal().querySelectorAll('.moon-row')];
  const pickIn = (row, re) => {
    const i = [...row.querySelectorAll('input[type="radio"]')].find((x) => re.test(x.closest('label').textContent));
    i.checked = true;
    i.dispatchEvent(new win.Event('change', { bubbles: true }));
    return i.value;
  };
  doc.querySelector('#today-date [data-action="hijri-today"]').click();
  check(modal() && /Moon sightings/.test(modal().textContent) && rows().length === 12, 'the Islamic date under Butler opens the moon sightings: the last 12 months');
  const today = PA.toISO(new Date());
  const tp = H.parts(today);
  check(rows()[0].classList.contains('current') && rows()[0].textContent.includes(`${HM[tp.month - 1]} ${tp.year}`), 'this month first');
  check(rows()[0].querySelectorAll('input[type="radio"]').length === 3 && /As calculateds*moon on the evening of/.test(rows()[0].textContent) && /1 day laters*moon on the evening of/.test(rows()[0].textContent) && /1 day earlier/.test(rows()[0].textContent), 'three evenings to pick: as calculated, a day later, a day earlier');
  check(/≈ Not set/.test(rows()[0].textContent) && !rows()[0].querySelector('input:checked'), 'not set yet: ≈, nothing picked');
  const calc = H.uqToISO(tp.year, tp.month, 1);
  const later = pickIn(rows()[0], /1 day later/);
  check(H.known(tp.year, tp.month) && H.start(tp.year, tp.month) === later && later > calc, '"1 day later": the month began a day later here, kept');
  check(doc.querySelector('#today-date').textContent.includes(H.textOf(today)) && !doc.querySelector('#today-date').textContent.includes('≈'), 'the date at the top left follows, without ≈');
  check(JSON.parse(win.localStorage.getItem('pa_hijriFix')).some((x) => x.id === `hf-${tp.year}-${tp.month}`), 'saved with the data, for both devices');
  check(modal() && /Set: began/.test(rows()[0].textContent) && rows()[0].querySelector('input:checked')?.value === later, 'the list stays open, showing it set');
  const pm = rows()[5].dataset.moonRow.split('-').map(Number);
  const earlier = pickIn(rows()[5], /1 day earlier/);
  check(H.known(pm[0], pm[1]) && H.start(pm[0], pm[1]) === earlier, 'a past month can be set too');
  const back = pickIn(rows()[0], /As calculated/);
  check(back === calc && H.known(tp.year, tp.month) && H.start(tp.year, tp.month) === calc, '"As calculated" is kept as set, not ≈');
  doc.querySelector('#modal [data-action="asset-cancel"]').click();
  check(doc.querySelector('#main [data-action="hijri-today"]'), 'My Day\'s line has it too (the phone\'s way in)');
  PA.DB.hijriFix = [];
  changed('hijriFix');

  // --- Changing rates ---
  A.setRates({ date: '2026-01-01', gold: { 22: 400000 }, silver: 5000, fx: {} });
  A.setRates({ date: '2026-02-01', gold: { 22: 410000 }, silver: 5100, fx: {} });
  changed('rates');
  doc.querySelector('[data-view="assets"]').click();
  doc.querySelector('[data-asset-tab="rates"]').click();
  check(win.getComputedStyle(doc.querySelector('#main .list .title .meta')).display === 'inline', 'the normal date stays on the line of the Islamic date');
  doc.querySelector('#main [data-form-type="rates"][data-id]').click();
  check(/^Rates of /.test(modal().querySelector('h3').textContent) && modal().elements['gold-22'].value === '4,10,000' && modal().elements.date.value === '2026-02-01', 'a day opens with its own rates');
  submitForm(win, 'asset-rates', { silver: '5,200' });
  check(PA.DB.rates.length === 2 && A.ratesOn('2026-02-01').silver === 5200, 'changing one saves it in place');
  doc.querySelector('#main [data-form-type="rates"][data-id]').click();
  submitForm(win, 'asset-rates', { date: '2026-01-01' });
  await tick(0);
  check(/already has rates/.test(doc.querySelector('#modal').textContent), 'moving it onto a day with rates asks first');
  await answer(win, true);
  check(PA.DB.rates.length === 1 && A.ratesOn('2026-01-01').silver === 5200, 'and replaces that day\'s');
  doc.querySelector('#main [data-form-type="rates"][data-id]').click();
  doc.querySelector('#modal [data-action="delete-rates"]').click();
  check(!PA.DB.rates.length && !modal() && PA.DB.trash.some((e) => e.kind === 'rates'), 'Delete in it closes it and puts them in the Trash');

  // --- File names ---
  const safe = win.eval('safeFileName');
  const long = '2 pairs of earrings, 1 pair small earrings, 3 rings(1 red, 1 plain gold, 1 green) 1 pair of studs,\n2 pendants (1 iron, 1 enamel) 2026.jpg';
  const n = safe(long);
  check(n.length <= 100 && n.endsWith('.jpg') && !/[\n\\/:*?"<>|]/.test(n) && !/[ ,(]\.jpg$/.test(n), 'a long name with a line break is cleaned and cut at a whole word, keeping .jpg');
  check(safe('Two rings\n(gold)\t set.jpg') === 'Two rings (gold) set.jpg', 'line breaks and tabs become single spaces');
  check(safe('a/b:c*d?.pdf') === 'abcd.pdf' && safe('Report. ') === 'Report' && safe('') === 'file', 'not-allowed characters are dropped, no dot or space at the end');
  const sug = win.eval('AT').suggestName({ name: long.replace(' 2026.jpg', '') }, 'cam-1.jpg');
  check(sug.length <= 100 && /\b20\d\d\.jpg$/.test(sug), 'a suggested name keeps its year when shortened');
  const folder = fakeFolder('Attachments');
  PA.AT.dir = folder;
  PA.AT.status = 'ok';
  const gold = A.add({ kind: 'gold', name: long.replace(' 2026.jpg', ''), karat: '22', grams: 10 });
  await win.eval('AT').add(gold, [new win.File(['x'], 'cam-1767194449213.jpg', { type: 'image/jpeg' })], 'assets');
  check(gold.attachments.length === 1 && folder.at(gold.attachments[0].file), 'a photo for an item with a long name is saved');

  // --- Icons ---
  check(doc.querySelector('#i-gold-bar') && doc.querySelector('#i-silver-coin') && /--metal-gold/.test(doc.querySelector('#i-gold-bar').innerHTML), 'gold is a bar and silver a coin, in their own colours');

  check(!app.errors.length, 'no script errors');
  done();
})();
