// "+ New task" opens the side panel (and an unnamed one is thrown away), editing reminders,
// no "any time that day" subtext, and the panel keeps its scroll position after a change.
const { loadApp, submitForm, tick, check, done } = require('./helpers');

(async () => {
  const app = loadApp({ storage: { dev_taskLayout: '"list"' } });
  const { win, doc, PA } = app;
  const drawer = () => doc.querySelector('#drawer');

  // --- + New task ---
  doc.querySelector('[data-view="tasks"]').click();
  doc.querySelector('#main [data-action="new-task"]').click();
  check(PA.DB.tasks.length === 1 && doc.body.classList.contains('drawer-open'), '"+ New task" opens the side panel on a new task');
  check(doc.activeElement === drawer().querySelector('.drawer-title') && drawer().querySelector('.drawer-title').placeholder === 'Task name', 'the cursor is in the name box');
  // Leave without a name → thrown away
  drawer().querySelector('[data-action="close-task"]').click();
  check(PA.DB.tasks.length === 0, 'closing without a name throws the blank task away');
  // Give it a name and details
  doc.querySelector('#main [data-action="new-task"]').click();
  const title = drawer().querySelector('.drawer-title');
  title.value = 'Book car service';
  title.dispatchEvent(new win.Event('input', { bubbles: true }));
  const dd = drawer().querySelector('[data-field="dueDate"]');
  dd.value = '2030-03-01';
  dd.dispatchEvent(new win.Event('change', { bubbles: true }));
  doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape' }));
  const car = PA.DB.tasks.find((t) => t.title === 'Book car service');
  check(car && car.due === '2030-03-01T23:59', 'a named new task is kept with what you filled in');
  await tick(450);
  check(doc.querySelector('#main').textContent.includes('Book car service'), 'and shows in the list');
  // Switching to another task also drops an unnamed draft
  doc.querySelector('#main [data-action="new-task"]').click();
  const draftId = PA.state.openTask;
  doc.querySelector(`#main [data-action="open-task"][data-id="${car.id}"]`).click();
  check(!PA.DB.tasks.some((t) => t.id === draftId) && PA.state.openTask === car.id, 'opening another task drops an unnamed new one');
  // On My Day, it goes into My Day
  doc.querySelector('[data-view="today"]').click();
  doc.querySelector('#main [data-action="new-task"]').click();
  check(PA.DB.tasks.find((t) => t.id === PA.state.openTask).myDay === PA.toISO(new Date()), '"+ New task" on My Day puts it in My Day');
  drawer().querySelector('[data-action="close-task"]').click();

  // --- No "any time that day" subtext ---
  doc.querySelector('[data-view="tasks"]').click();
  doc.querySelector(`#main [data-action="open-task"][data-id="${car.id}"]`).click();
  check(!drawer().textContent.includes('any time that day'), 'no subtext under Due time when there is no time');

  // --- Reminders: the bell row slides the Reminders panel over the task panel (4 Dec) ---
  drawer().querySelector('[data-action="rem-panel"]').click();
  check(drawer().querySelector('.rem-panel [data-rem-preset="b60"]') && !drawer().querySelector('[data-field="progress"]'), 'the bell row opens the Reminders panel over the task');
  const preset = drawer().querySelector('[data-rem-preset="b60"]');
  preset.checked = true;
  preset.dispatchEvent(new win.Event('change', { bubbles: true }));
  check(car.reminders.length === 1 && car.reminders[0].minutes === 60, 'ticking "1 hour before" adds it');
  drawer().querySelector('[data-action="rem-panel-close"]').click();
  check(/1 hour before/.test(drawer().querySelector('[data-rem-row]').textContent) && drawer().querySelector('[data-field="progress"]'), 'the back link returns to the task, the bell row saying what is set');
  const pick = (v) => {
    drawer().querySelector('[data-action="rem-panel"]').click();
    const b = drawer().querySelector(`[data-rem-preset="${v}"]`);
    b.checked = true;
    b.dispatchEvent(new win.Event('change', { bubbles: true }));
    drawer().querySelector('[data-action="rem-panel-close"]').click();
  };

  // --- The panel keeps its scroll position after a change ---
  const body = drawer().querySelector('.drawer-body');
  body.scrollTop = 420;
  const prio = drawer().querySelector('[data-field="progress"]');
  prio.value = 'doing';
  prio.dispatchEvent(new win.Event('change', { bubbles: true }));
  pick('b10'); // rebuilds the panel
  await tick(0);
  check(drawer().querySelector('.drawer-body').scrollTop === 420, 'after picking an option the panel stays where you were');
  // A different task opens at the top
  const other = PA.addTask({ title: 'Other' });
  PA.render();
  doc.querySelector(`#main [data-action="open-task"][data-id="${other.id}"]`).click();
  await tick(0);
  check(drawer().querySelector('.drawer-body').scrollTop === 0, 'a different task opens at the top');

  // Phone: no "+ New task"
  app.close();
  const ro = loadApp({ fsa: false });
  ro.doc.querySelector('[data-view="tasks"]').click();
  const btn = ro.doc.querySelector('#main [data-action="new-task"]');
  btn.click();
  check(ro.PA.DB.tasks.length === 0, 'phone cannot add a task with "+ New task"');
  ro.close();
  done();
})();
