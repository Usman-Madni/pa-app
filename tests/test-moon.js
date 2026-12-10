// The moon question (1 Dec). From 6 pm on the 29th of an Islamic month Butler asks whether the next month's moon was
// sighted that evening, by opening the moon sightings (11 Dec) with that month on top and marked: sighted, it begins
// the next day; not sighted, the 30th first and it begins the day after; closed without a pick it asks again in an
// hour, on this device. The answer is kept as that month's correction in
// hijriFix (even when it's as calculated), so it's asked once across devices, and every Islamic date follows it. Asked
// until two days after the 29th; never on a read-only device or for a month corrected by hand. A month after a known
// one is 29 or 30 days long whatever the calculation says. The Android app gets the evening as a notification time.
const fs = require('fs');
const path = require('path');
const { loadApp, tick, check, done } = require('./helpers');

// The 29th of Sha'ban 1448 by Umm al-Qura, found the way the app's calculation does it.
const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const uq = (d) => Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
let eve = null;
for (let d = Date.UTC(2026, 11, 1, 12); !eve; d += 864e5) { const p = uq(new Date(d)); if (parseInt(p.year, 10) === 1448 && Number(p.month) === 8 && Number(p.day) === 29) eve = new Date(d).toISOString().slice(0, 10); }
const local = (iso, h, m = 0) => { const [y, mo, da] = iso.split('-').map(Number); return new Date(y, mo - 1, da, h, m).getTime(); };
const plus = (iso, n) => { const [y, mo, da] = iso.split('-').map(Number); const d = new Date(y, mo - 1, da + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

(async () => {
  // --- The laptop, on the 29th ---
  const app = loadApp({ moon: true, now: local(eve, 17) });
  const { win, doc, PA } = app;
  await PA.DF.createNew();
  await tick(20);
  const M = win.eval('Moon');
  const H = win.eval('Hijri');
  check(H.parts(eve).day === 29 && H.parts(eve).month === 8, `the 29th of Sha'ban is ${eve}`);
  check(M.pending(new Date(local(eve, 17))) === null, 'before 6 pm on the 29th: not yet');
  const q = M.pending(new Date(local(eve, 18, 30)));
  check(q && q.next.month === 9 && q.next.year === 1448 && q.yes === plus(eve, 1) && q.no === plus(eve, 2), 'from 6 pm: whether Ramadan begins tomorrow or the day after');
  const list = () => doc.querySelector('#modal form[data-form="asset-hijri"]');
  const choose = (d, w = win) => {
    const i = w.document.querySelector(`#modal .moon-row.asked input[value="${d}"]`);
    i.checked = true;
    i.dispatchEvent(new w.Event('change', { bubbles: true }));
  };
  M.check(new Date(local(eve, 18, 30)));
  await tick(0);
  const row = list()?.querySelector('.moon-row.asked');
  check(list() && /Was the moon of Ramadan sighted/.test(list().textContent) && row && /Ramadan 1448/.test(row.textContent) && list().querySelector('.moon-row') === row, 'it opens the moon sightings with Ramadan on top, marked');
  check(row.querySelector(`input[value="${q.yes}"]`)?.closest('label').textContent.includes('Seen on the 29th') && row.querySelector(`input[value="${q.no}"]`)?.closest('label').textContent.includes('Not seen: the 30th first'), 'its evenings say which is sighted on the 29th and which has the 30th first');
  doc.querySelector('#modal [data-action="asset-cancel"]').click();
  check(!H.known(1448, 9) && win.localStorage.getItem('dev_moonLater') > Date.now() + 50 * 60000, 'closed without a pick: nothing kept, asked again in an hour on this device');
  M.check(new Date(local(eve, 18, 40)));
  await tick(0);
  check(!list(), 'not before then');
  win.localStorage.removeItem('dev_moonLater');
  M.check(new Date(local(eve, 19)));
  await tick(0);
  choose(q.no); // not sighted
  check(H.known(1448, 9) && PA.DB.hijriFix.some((f) => f.id === 'hf-1448-9'), 'not sighted: kept as Ramadan\'s correction (in the data, for both devices)');
  check(H.parts(plus(eve, 1)).day === 30 && H.parts(plus(eve, 1)).month === 8 && H.parts(plus(eve, 2)).day === 1 && H.parts(plus(eve, 2)).month === 9, 'the next day is the 30th of Sha\'ban, and Ramadan begins the day after');
  check(/Ramadan 1448 began/.test(doc.querySelector('#toasts').textContent), 'it says when Ramadan begins');
  check(M.pending(new Date(local(eve, 20))) === null && M.pending(new Date(local(plus(eve, 1), 10))) === null, 'answered: not asked again');
  const sh = H.start(1448, 10);
  const rs = H.start(1448, 9);
  const len = Math.round((new Date(sh) - new Date(rs)) / 864e5);
  check(len === 29 || len === 30, `the month after one known is 29 or 30 days (Ramadan: ${len})`);
  app.close();

  // --- Yes, the next morning ---
  const app2 = loadApp({ moon: true, now: local(plus(eve, 1), 9) });
  await app2.PA.DF.createNew();
  await tick(20);
  const M2 = app2.win.eval('Moon');
  const H2 = app2.win.eval('Hijri');
  const q2 = M2.pending(new Date(local(plus(eve, 1), 9)));
  check(q2 && q2.eve === eve, 'missed on the evening: asked the next day about the same evening');
  M2.check(new Date(local(plus(eve, 1), 9)));
  await tick(0);
  choose(q2.yes, app2.win);
  check(H2.known(1448, 9) && H2.parts(plus(eve, 1)).day === 1 && H2.parts(plus(eve, 1)).month === 9, 'sighted: Ramadan began the day after the 29th');
  check(M2.pending(new Date(local(plus(eve, 3), 9))) === null, 'and three days on it\'s never asked (too late to matter)');
  app2.close();

  // --- Closing the box is never No; a month corrected by hand isn't asked; read-only never asks ---
  const app3 = loadApp({ moon: true, now: local(eve, 19) });
  await app3.PA.DF.createNew();
  await tick(20);
  const M3 = app3.win.eval('Moon');
  M3.check(new Date(local(eve, 19)));
  await tick(0);
  app3.doc.querySelector('#modal .modal-back').click();
  check(!app3.win.eval('Hijri').known(1448, 9), 'clicking outside the box: not known yet, nothing kept');
  app3.win.eval('Hijri').setShift(1448, 9, 1);
  check(M3.pending(new Date(local(eve, 19))) === null, 'a month already corrected by hand isn\'t asked');
  app3.close();
  const ro = loadApp({ moon: true, fsa: false, now: local(eve, 19) });
  await tick(20);
  await ro.win.eval('Moon').check(new Date(local(eve, 19)));
  await tick(0);
  check(ro.PA.state.readOnly && !ro.doc.querySelector('#modal form[data-form="asset-hijri"]'), 'a read-only device never asks');
  ro.close();

  // --- The Android app gets the evening ---
  const app4 = loadApp({ moon: true, now: local(plus(eve, -3), 9) });
  await tick(20);
  const f = app4.win.eval('Digest').forApp(new Date(local(plus(eve, -3), 9)));
  const mt = f.times.find((x) => x.which === 'moon');
  check(mt && mt.at === local(eve, 18) && /Sha'?ban|29/.test(f.moon.title) && /Ramadan/.test(f.moon.body) && f.on, 'the app gets 6 pm on the 29th as a time, with its words');
  app4.win.localStorage.setItem('dev_digestOn', 'false');
  const off = app4.win.eval('Digest').forApp(new Date(local(plus(eve, -3), 9)));
  check(off.on && off.times.length === 1 && off.times[0].which === 'moon', 'even with the morning and evening summary off');
  app4.close();
  const java = fs.readFileSync(path.join(__dirname, '..', 'android-app', 'native', 'Digest.java'), 'utf8');
  check(/"moon"\.equals\(which\)/.test(java) && /optJSONObject\("moon"\)/.test(java), 'Digest.java shows the moon question\'s words at that time');
  done();
})();
