// Calendar extras: a late task also shows (faded ✓) on the day it was actually done; "again after I finish it"
// repeats show estimated next dates (from the due date, or from today when overdue); the Done pop-up has
// no "(optional)" label.
const { loadApp, check, done } = require('./helpers');

(async () => {
  const app = loadApp({ storage: { dev_taskLayout: '"list"' } });
  const { win, doc, PA } = app;
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // Icons read as the symbols they replaced (check = ✓, repeat = ↻), so the chips' wording is checked as before.
const txt = (el) => { const c = el.cloneNode(true); c.querySelectorAll('svg').forEach((s) => s.replaceWith(({ '#i-check': '✓', '#i-repeat': '↻' })[s.querySelector('use')?.getAttribute('href')] || '')); return c.textContent; };
  const items = (key) => win.eval('itemsForDay')(key, win.eval('repeatPreviews')(key, key));

  // --- Late task: chip on its due date AND a faded ✓ on the day it was done ---
  const t = PA.addTask({ title: 'Pay water bill', due: '2026-10-01T23:59' });
  PA.Series.tick(t, new Date(2026, 9, 20, 18, 30), false);
  const onDue = items('2026-10-01').filter((i) => i.id === t.id);
  const onDone = items('2026-10-20').filter((i) => i.id === t.id);
  check(onDue.length === 1 && onDue[0].kind === 'task' && onDue[0].late, 'still on its due date (done late)');
  check(onDone.length === 1 && onDone[0].kind === 'doneon' && onDone[0].time === '18:30', 'and on the day it was done (20 Oct, 6:30 pm)');
  const onTime = PA.addTask({ title: 'Return book', due: '2026-10-05T23:59' });
  PA.Series.tick(onTime, new Date(2026, 9, 5, 12), true);
  const early = PA.addTask({ title: 'Renew licence', due: '2026-10-10T23:59' });
  PA.Series.tick(early, new Date(2026, 9, 3, 12), true);
  check(!items('2026-10-05').some((i) => i.kind === 'doneon') && !items('2026-10-03').some((i) => i.kind === 'doneon'), 'tasks done on time or early get no extra chip');

  PA.state.calMonth = new Date(2026, 9, 1);
  PA.state.selectedDay = '2026-10-20';
  doc.querySelector('[data-view="calendar"]').click();
  const chip = [...doc.querySelectorAll('.cal-day[data-day="2026-10-20"] .chip')].find((c) => c.textContent.includes('Pay water bill'));
  check(chip && chip.classList.contains('doneon') && txt(chip).startsWith('✓'), 'the done-day chip is a faded "✓ title"');
  const row = [...doc.querySelectorAll('#main .day-item')].find((li) => li.textContent.includes('Pay water bill'));
  check(row && /19 days late, was due Thu, (Oct 1|1 Oct)/.test(row.querySelector('.meta').textContent) && !row.querySelector('.pill'), `day list: the name, and under it "19 days late, was due Oct 1" (no pill)`);
  row.querySelector('[data-action="open-task"]').click();
  check(PA.state.openTask === t.id, 'clicking it opens the task');
  check(/A task done late shows twice/.test(doc.querySelector('.cal-legend').textContent) && /≈ an estimate/.test(doc.querySelector('.cal-legend').textContent), 'legend explains the late and estimate chips (in a sentence under the swatches)');
  // --- Late task: orange "missed" chip on the due day, done chip with orange outline on the done day ---
  const m = PA.addTask({ title: 'm', due: '2026-10-24T23:59' });
  PA.Series.tick(m, new Date(2026, 9, 25, 12), true);
  const longOne = PA.addTask({ title: 'Pay the quarterly electricity and water bill at the office', due: '2026-10-12T23:59' });
  PA.Series.tick(longOne, new Date(2026, 9, 14, 12), true);
  const ok = PA.addTask({ title: 'On time', due: '2026-10-16T23:59' });
  PA.Series.tick(ok, new Date(2026, 9, 16, 12), true);
  PA.render();
  check(!doc.querySelector('.late-seg') && !doc.querySelector('.legend-bar'), 'no late bars any more');
  const dueChip = doc.querySelector('.cal-day[data-day="2026-10-24"] .chip[data-late]');
  const doneChip = doc.querySelector('.cal-day[data-day="2026-10-25"] .chip[data-late]');
  check(dueChip.classList.contains('t-latedue') && !dueChip.classList.contains('t-done'), 'due day: an orange "missed" box (not the done look)');
  check(dueChip.querySelector('.chip-t').textContent === 'm' && !dueChip.querySelector('.chip-note') && /done 25th/.test(dueChip.title), 'due day shows just "m" (no ✓); "done 25th" is in its tooltip');
  check(doneChip.classList.contains('doneon') && txt(doneChip.querySelector('.chip-t')) === '✓ m' && !doneChip.querySelector('.chip-note') && /due 24th/.test(doneChip.title), 'done day: "✓ m" with the late outline; "due 24th" is in its tooltip');
  const okChip = doc.querySelector('.cal-day[data-day="2026-10-16"] .chip');
  check(okChip.classList.contains('t-done') && txt(okChip.querySelector('.chip-t')) === '✓ On time' && !okChip.querySelector('.chip-note'), 'a task done on time: green "✓ name", no note');
  const otherMonth = doc.querySelector('.cal-day[data-day="2026-10-20"] .chip.doneon');
  check(otherMonth && /due (1st|Oct 1)/.test(otherMonth.title), 'same month: "due 1st" (in the tooltip)');
  // Long names: the note is its own part, so only the name gets shortened
  const longChip = doc.querySelector('.cal-day[data-day="2026-10-14"] .chip.doneon');
  check(txt(longChip.querySelector('.chip-t')).startsWith('✓ Pay the quarterly') && !longChip.querySelector('.chip-note'), 'a long name has the square to itself (the note is in the tooltip)');
  const css = [...doc.querySelectorAll('style')].map((s) => s.textContent).join('');
  check(/\.chip-t\s*\{[^}]*text-overflow:\s*ellipsis/.test(css) && /\.chip-note\s*\{[^}]*flex:\s*0 0 auto/.test(css), 'the name shortens with … and the note never shrinks');
  check(/\n\.pill\s*\{[^}]*display:\s*inline-block[^}]*white-space:\s*nowrap/.test(css), 'a short pill like "Due today" moves to the next line whole, never split in two');
  const strikeRule = css.match(/([^{}]*\.chip\.t-done \.chip-t[^{]*)\{([^}]*)\}/);
  check(strikeRule && /linear-gradient/.test(strikeRule[2]) && /background-position:\s*0 6\d%/.test(strikeRule[2]) && /\.item\.done \.tt/.test(strikeRule[1]) && !/latedue/.test(strikeRule[1]),
    'done names get a strike line drawn a little below the middle (list, board and calendar); missed ones don\'t');

  // Click a task chip → its panel opens (and the day is shown); click empty space → just the day
  PA.state.selectedDay = '2026-10-01';
  PA.render();
  doc.querySelector('.cal-day[data-day="2026-10-25"] .chip[data-action="open-task"]').click();
  check(PA.state.openTask === m.id && PA.state.selectedDay === '2026-10-25', 'clicking a task on the calendar opens its panel (and shows that day)');
  win.document.querySelector('#drawer [data-action="close-task"]').click();
  doc.querySelector('.cal-day[data-day="2026-10-24"] .num').click();
  check(!PA.state.openTask && PA.state.selectedDay === '2026-10-24', 'clicking empty space in a day just opens the day');
  check(/\.chip\[data-action="open-task"\]:hover/.test(css), 'task chips light up when pointed at');

  // Tick a task straight from the day list
  const pending = PA.addTask({ title: 'Call plumber', due: '2026-10-24T10:00' });
  PA.DB.events.push({ id: 'ev1', title: 'Dinner out', date: '2026-10-24', time: '19:00' });
  PA.render();
  const box = [...doc.querySelectorAll('#main .day-item')].find((li) => li.textContent.includes('Call plumber')).querySelector('[data-action="toggle-task"]');
  check(box && !box.checked, 'tasks in the day list have a tick box');
  box.click();
  check(doc.querySelector('#modal form[data-form="done-date"]'), 'ticking it there asks "Done on…" as usual');
  doc.querySelector('#modal [data-when="due"]').click();
  check(pending.done && win.eval('lateDays')(pending) === 0, 'and it is ticked off without opening the panel');
  const evRow = [...doc.querySelectorAll('#main .day-item')].find((li) => li.textContent.includes('Dinner out'));
  check(evRow && !evRow.querySelector('[data-action="toggle-task"]') && evRow.querySelector('.day-kind use[href="#i-calendar-event"]') && evRow.classList.contains('dk-event'), 'events have no tick box: their kind\'s mark and colour instead (8 Dec)');
  PA.DB.events.push({ id: 'ev2', title: 'Sam Example', kind: 'birthday', date: '2026-10-24' }, { id: 'ev3', title: 'Founders Day', kind: 'holiday', date: '2026-10-24' });
  PA.render();
  const kindRow = (t) => [...doc.querySelectorAll('#main .day-item')].find((li) => li.textContent.includes(t));
  check(kindRow('Sam Example').classList.contains('dk-birthday') && kindRow('Sam Example').querySelector('use[href="#i-cake"]') && kindRow('Founders Day').classList.contains('dk-holiday') && kindRow('Founders Day').querySelector('use[href="#i-flag"]'), 'a birthday with the cake, a holiday with the flag, each in its colour');
  const H = win.eval('Hijri');
  const unsettled = !H.settled('2026-10-24');
  check(unsettled === /^≈ /.test(doc.querySelector('.day-hijri').textContent) && unsettled === doc.querySelector('.cal-day[data-day="2026-10-24"] .hj').classList.contains('hj-approx'), 'an Islamic date not settled by a moon answer: ≈ in the day panel, faded in the month');
  const hp = H.parts('2026-10-24');
  const fixBefore = JSON.parse(JSON.stringify(PA.DB.hijriFix || []));
  H.settle(hp.year, hp.month, H.toISO(hp.year, hp.month, 1));
  win.eval('changed')('hijriFix');
  PA.render();
  check(H.settled('2026-10-24') && !/≈/.test(doc.querySelector('.day-hijri').textContent) && !doc.querySelector('.cal-day[data-day="2026-10-24"] .hj').classList.contains('hj-approx'), 'settled by a moon answer: no ≈, not faded');
  check(H.settled(H.toISO(hp.year - 1, hp.month, 10)) && !H.settled(H.toISO(hp.year + 1, hp.month, 10)), 'a month over and gone counts as settled; one ahead doesn\'t');
  PA.DB.events = PA.DB.events.filter((e) => e.id !== 'ev2' && e.id !== 'ev3');
  PA.DB.hijriFix = fixBefore;
  win.eval('changed')('events', 'hijriFix');
  PA.render();
  doc.querySelector('.cal-day[data-day="2026-10-24"] .chip[data-late]').dispatchEvent(new win.MouseEvent('mouseover', { bubbles: true }));
  const lit = [...doc.querySelectorAll('.late-hl')];
  check(lit.length === 2 && lit.every((x) => x.dataset.late === m.id), 'pointing at one highlights both chips of that task');
  doc.querySelector('.cal-head').dispatchEvent(new win.MouseEvent('mouseover', { bubbles: true }));
  check(!doc.querySelector('.late-hl'), 'moving away clears the highlight');
  const legend = doc.querySelector('.cal-legend');
  check(legend.querySelector('.chip.t-overdue').textContent === 'Task' && txt(legend.querySelector('.chip.t-done')) === '✓ Task', 'legend swatches are sample chips');

  // The My Day "Events today" card only counts events
  PA.state.openTask = null;
  PA.renderDrawer();

  // --- "Again after I finish it": estimated previews ---
  const today = new Date();
  const plus = (n) => iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + n));
  const w = PA.addTask({ title: 'Water plants', due: `${plus(1)}T23:59` });
  w.repeat = { freq: 'after', interval: 3, unit: 'days', days: [], monthMode: 'date', until: '' };
  const est = (key) => items(key).filter((i) => i.id === w.id && i.kind === 'repeat');
  check(est(plus(4)).length === 1 && est(plus(4))[0].est && est(plus(7)).length === 1, 'estimates every 3 days from the due date (+4, +7 …)');
  check(est(plus(4))[0].time === '', 'no 23:59 on estimates');
  // Overdue: counted from today
  const late = PA.addTask({ title: 'Clean filter', due: `${plus(-10)}T09:00` });
  late.repeat = { freq: 'after', interval: 1, unit: 'weeks', days: [], monthMode: 'date', until: '' };
  const lest = (key) => items(key).filter((i) => i.id === late.id && i.kind === 'repeat');
  check(lest(plus(7)).length === 1 && lest(plus(-3)).length === 0, 'an overdue one is estimated from today (+7), not from its old due date');
  check(lest(plus(7))[0].time === '09:00', 'keeps its time');
  // Ends after N times also limits estimates
  const c = PA.addTask({ title: 'Course', due: `${plus(1)}T23:59` });
  c.repeat = { freq: 'after', interval: 1, unit: 'days', days: [], monthMode: 'date', until: '', endMode: 'count', count: 2 };
  check(items(plus(2)).some((i) => i.id === c.id) && !items(plus(3)).some((i) => i.id === c.id), 'estimates stop at the end (2 times)');
  // On the grid: dotted, ↻≈
  // Show the month the +4 estimate falls in (late in a month that's next month).
  const est4 = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 4);
  PA.state.calMonth = new Date(est4.getFullYear(), est4.getMonth(), 1);
  PA.state.selectedDay = plus(4);
  PA.render();
  const echip = [...doc.querySelectorAll('.chip.repeat.est')].find((x) => x.textContent.includes('Water plants'));
  check(echip && txt(echip).startsWith('↻≈'), 'estimates look different: "↻≈", dotted');
  const erow = [...doc.querySelectorAll('#main .day-item')].find((li) => li.textContent.includes('Water plants'));
  check(!erow || erow.textContent.includes('Estimated repeat'), 'day list calls it an estimated repeat');
  // The real copy follows the actual done day
  const copy = PA.Series.tick(w, new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2, 12), true).next;
  check(copy.due.startsWith(plus(5)), 'ticked off a day late → the real next one is 3 days after that (+5), not the estimate');

  // --- Done pop-up: no "(optional)" ---
  doc.querySelector('[data-view="tasks"]').click();
  const p = PA.addTask({ title: 'Popup check' });
  PA.render();
  doc.querySelector(`#main [data-action="toggle-task"][data-id="${p.id}"]`).click();
  const modal = doc.querySelector('#modal .modal');
  check(!modal.textContent.includes('(optional)') && modal.textContent.includes('Leave the time empty'), 'no "(optional)" next to Time; a hint underneath instead');
  const labels = [...modal.querySelectorAll('.field')].map((l) => l.firstChild.textContent.trim());
  check(labels.join(',') === 'Done on,Time', 'both labels are plain, so the boxes line up');
  app.close();
  done();
})();
