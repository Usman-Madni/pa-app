// The cursor (24 Dec): one function (putCursor) puts it anywhere; on a phone a form opens with no box chosen, so the
// keyboard stays away, except where typing is the whole point; on a laptop it goes in the first box as before.
// PDF previews: a PDF's first page beside it like a picture (OneDrive's own on the phone, else drawn with pdf.js, loaded
// only then), a photo coming first, a PDF opening on a tap, the icon kept when it can't be drawn.
const fs = require('fs');
const path = require('path');
const { loadApp, tick, check, done } = require('./helpers');
const ROOT = path.join(__dirname, '..');
const BOX = 'input:not([type="checkbox"]):not([type="radio"]), textarea, select';

(async () => {
  const src = fs.readFileSync(path.join(ROOT, 'PA App.html'), 'utf8');
  check(!/\.focus\(\)/.test(src), 'nothing puts the cursor somewhere by itself but putCursor');

  const forms = [['doc', {}], ['asset', { kind: 'cash' }], ['event', {}], ['rental', {}], ['utility', {}], ['transfer', {}], ['rates', {}], ['balances', {}]];
  const run = (phone) => {
    const app = loadApp(phone ? { fsa: false } : {});
    const { win, doc, PA } = app;
    if (phone) { PA.state.readOnly = false; doc.body.classList.remove('readonly'); }
    const A = win.eval('Assets');
    const car = A.add({ kind: 'vehicle', name: 'Civic', amount: 1, date: '2026-01-01' });
    PA.DB.utilities.push({ id: 'u1', type: 'Gas', name: 'Flat', people: ['me'] });
    const inBox = () => doc.activeElement.matches(BOX);
    const got = {};
    for (const [t, o] of [...forms, ['upkeep', { asset: car.id }], ['plan', { asset: car.id }], ['reading', { asset: car.id }], ['bill', { utility: 'u1' }]]) {
      win.eval('openAssetForm')(t, o);
      got[t] = inBox();
      if (phone && !doc.activeElement.matches('.modal')) got[`${t} (not on the pop-up)`] = true;
      win.eval('closeAssetForm')(true);
    }
    return { app, win, doc, PA, inBox, got };
  };
  const p = run(true);
  const wrong = Object.keys(p.got).filter((k) => p.got[k]);
  check(!wrong.length, `on a phone every form opens with no box chosen${wrong.length ? `: not ${wrong}` : ''}`);
  p.win.eval('askText')('Rename file', 'x');
  check(p.inBox(), 'a question that asks for words: the cursor is in it');
  p.win.eval('answerAsk')(false);
  p.win.eval('ask')('Sure?', {});
  check(p.doc.activeElement.matches('[data-ask-yes]'), 'a yes or no: on its button');
  p.win.eval('answerAsk')(false);
  p.win.eval('newTaskInPanel')();
  check(p.doc.activeElement.matches('.drawer-title'), 'a new task: in its name');
  p.win.eval('closeTaskDrawer')();
  p.app.close();
  const l = run(false);
  check(['asset', 'event', 'rental', 'upkeep', 'bill', 'reading'].every((k) => l.got[k]) && l.doc.querySelectorAll('.type-menu:not([hidden])').length === 0, 'on the laptop the cursor is in the first box, as before');

  // --- PDFs ---
  const { win, doc, PA } = l;
  const pdf = (id, size = 10) => ({ id, name: `${id}.pdf`, file: `${id}.pdf`, type: 'application/pdf', size });
  const V = win.eval('Vault');
  const d1 = V.add({ cat: 'id', type: 'Will', name: 'Will' });
  d1.attachments = [pdf('will')];
  const d2 = V.add({ cat: 'id', type: 'Deed', name: 'Deed' });
  d2.attachments = [pdf('deed'), { id: 'ph', name: 'deed.jpg', file: 'deed.jpg', type: 'image/jpeg', size: 1 }];
  const P = win.eval('PdfThumb');
  let drawn = [];
  P.draw = async (a) => { drawn.push(a.file); if (/bad/.test(a.file)) throw new Error('broken'); return `blob:${a.file}`; };
  PA.AT.status = 'ok';
  PA.AT.thumbUrl = async (a) => `blob:${a.file}`;
  PA.device.set('vaultTab', 'docs');
  win.eval('setView')('vault');
  await tick(30);
  const row = (d) => [...doc.querySelectorAll('#main .item')].find((x) => x.querySelector(`[data-id="${d.id}"], [data-rec="${d.id}"]`));
  check(row(d1).querySelector('.pdf-first img.pdf-thumb')?.getAttribute('src') === 'blob:will.pdf' && row(d1).querySelector('.pdf-first').dataset.action === 'rec-file-open', 'a document with only a PDF shows its first page; a tap opens the PDF');
  check(row(d2).querySelector('.thumb-btn img')?.getAttribute('src') === 'blob:deed.jpg' && !row(d2).querySelector('.pdf-first'), 'with a photo too: the photo');
  win.eval('render')();
  await tick(20);
  check(drawn.join() === 'will.pdf', 'drawn once, then kept');
  win.eval('openAssetForm')('doc', { id: d2.id });
  await tick(20);
  check(doc.querySelectorAll('#modal .file-row img.file-thumb[src]').length === 2, 'in the Files part: PDFs and pictures alike');
  win.eval('closeAssetForm')(true);
  d1.attachments = [pdf('bad')];
  win.eval('render')();
  await tick(20);
  check(!row(d1).querySelector('img') && row(d1).querySelector('.pdf-under svg'), 'one that can\'t be drawn keeps its icon');
  check((await P.url(pdf('next'))) === 'blob:next.pdf', 'and doesn\'t hold up the next');
  const was = P.draw;
  P.LIMIT_MS = 30;
  P.draw = () => new Promise(() => {});
  const stuck = P.url(pdf('stuck'));
  await tick(5);
  P.draw = was;
  check((await stuck) === null && (await P.url(pdf('after'))) === 'blob:after.pdf', 'one that never finishes is given up on, and the next still drawn');
  check(!doc.querySelector('script[src]') && !/lib\/pdfjs/.test(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').match(/const CORE = .*/)[0]), 'the PDF reader isn\'t loaded until one is drawn');
  l.app.close();

  // On the phone: OneDrive's own preview, drawn only when it has none, and never a big one
  const ph = loadApp({ fsa: false });
  const O = ph.win.eval('OD');
  const Q = ph.win.eval('PdfThumb');
  O.canRead = () => true;
  const asked = [];
  O.graph = async (m, u) => { asked.push(u); return /one\.pdf/.test(u) ? { value: [{ large: { url: 'https://pic' } }] } : { value: [] }; };
  drawn = [];
  Q.draw = async (a) => { drawn.push(a.file); return 'blob:x'; };
  check((await Q.url(pdf('one'))) === 'https://pic' && !drawn.length && /one\.pdf:\/thumbnails$/.test(asked[0]), 'the phone: OneDrive\'s own preview, nothing fetched or drawn');
  check((await Q.url(pdf('two'))) === 'blob:x' && (await Q.url(pdf('big', 9e6))) === null && drawn.join() === 'two.pdf', 'none there: drawn, unless it\'s big');
  ph.close();

  const lic = fs.readFileSync(path.join(ROOT, 'lib', 'pdfjs', 'LICENSE'), 'utf8');
  const main = fs.readFileSync(path.join(ROOT, 'lib', 'pdfjs', 'pdf.min.mjs'), 'utf8');
  const worker = fs.readFileSync(path.join(ROOT, 'lib', 'pdfjs', 'pdf.worker.min.mjs'), 'utf8');
  check(/Apache License/.test(lic) && /4\.10\.38/.test(main) && /4\.10\.38/.test(worker), 'the reader\'s two files are the same version, with its licence');
  check(/isEvalSupported: false/.test(src), 'a PDF can\'t run code of its own');
  done();
})();
