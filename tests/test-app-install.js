// Butler as an installable app that opens offline: the app description (manifest) names Butler, opens PA App.html full
// screen and has its icons; the offline copy (sw.js) keeps files that exist and leaves outside services (OneDrive,
// Microsoft, the price services) and sign-in answers to the network; the page links the description and starts the
// copy only where browsers allow one.
const fs = require('fs');
const path = require('path');
const { loadApp, check, done } = require('./helpers');

const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

(async () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  check(m.name === 'Butler' && m.display === 'standalone' && fs.existsSync(path.join(ROOT, decodeURIComponent(m.start_url))), 'the app description names Butler and opens PA App.html full screen');
  check(m.icons.length >= 2 && m.icons.every((i) => fs.existsSync(path.join(ROOT, i.src)) && !/\.(png|jpe?g)$/i.test(i.src)) && m.icons.some((i) => i.purpose === 'maskable'), 'its icons exist (SVG: no photos in this repo), one for round home-screen icons');
  const sw = read('sw.js');
  const core = JSON.parse(sw.match(/const CORE = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  check(core.every((f) => fs.existsSync(path.join(ROOT, decodeURIComponent(f)))), 'the offline copy keeps files that exist');
  check(/if \(!own && !font\) return;/.test(sw) && /if \(own && url\.search && !hidden\) return;/.test(sw) && !/graph\.microsoft|login\.microsoft|gold-api|er-api/.test(sw), 'outside services and sign-in answers always go to the network (never from the copy)');
  // --- Opening from the copy (24 Dec): sw.js run against a pretend browser ---
  const vm = require('vm');
  const start = (host, search = '') => {
    const on = {};
    const store = new Map();
    const net = { page: 'v1', down: false, asked: 0, hold: null };
    const said = [];
    const key = (k) => (typeof k === 'string' ? k : k.url.split('/').pop());
    const cache = { async match(k) { const x = store.get(key(k)); return x && x.clone(); }, async put(k, r) { store.set(key(k), r); }, async addAll() {} };
    const self = { location: { hostname: host, origin: `https://${host}`, search }, addEventListener: (n, f) => { on[n] = f; }, skipWaiting() {}, clients: { claim() {}, async matchAll() { return [{ postMessage: (m) => said.push(m.butler) }]; } } };
    vm.runInNewContext(sw, { self, URL, Response, Request, Promise, console, caches: { open: async () => cache, keys: async () => [], match: (k) => cache.match(k) },
      fetch: async () => { net.asked++; if (net.hold) await net.hold; if (net.down) throw new TypeError('no connection'); return new Response(net.page); } });
    const get = async (p, wait = true) => {
      let answer; const later = [];
      on.fetch({ request: { method: 'GET', url: `https://${host}/pa-app/${p}`, mode: 'navigate' }, respondWith: (x) => { answer = x; }, waitUntil: (x) => later.push(x) });
      if (!answer) return null;
      const text = await (await answer).text();
      if (wait) await Promise.all(later);
      return text;
    };
    return { get, net, said, store };
  };
  const site = start('example.test');
  check((await site.get('PA%20App.html')) === 'v1' && !site.said.length, 'the first time: from the internet, and kept');
  site.net.page = 'v2';
  let let_go;
  site.net.hold = new Promise((ok) => { let_go = ok; });
  const soon = (p) => Promise.race([p, new Promise((ok) => { setTimeout(ok, 200, 'still waiting'); })]);
  check((await soon(site.get('PA%20App.html', false))) === 'v1', 'after that: opens from the copy, without waiting for the internet');
  let_go();
  site.net.hold = null;
  await new Promise((ok) => { setTimeout(ok, 20); });
  check(site.said.join() === 'new-version' && (await site.get('PA%20App.html')) === 'v2', 'the newer one is said ("New version ready") and is what opens next');
  check(site.said.length === 1, 'nothing newer: nothing said');
  site.net.page = 'hand-over';
  await site.get('');
  check((await site.get('index.html')) === 'hand-over' && site.said.length === 1, 'the folder\'s own page opens from the copy too, with no message');
  site.net.down = true;
  check((await site.get('PA%20App.html')) === 'v2', 'no connection: the copy');
  check((await site.get('index.html?code=x')) === null && (await site.get('PA%20App.html?code=x')) === null, 'a sign-in answer never comes from the copy');
  check((await site.get('PA%20App.html?widgets&tick=a')) === 'v2' && (await site.get('PA%20App.html?readonly&widgets')) === 'v2', 'Butler\'s page with no screen (a tick, the widgets) opens from the copy too');
  const here = start('localhost');
  await here.get('PA%20App.html');
  here.net.page = 'v2';
  check((await here.get('PA%20App.html')) === 'v2', 'this computer\'s test server: always the newest');
  const idx = read('index.html');
  check(/<title>Butler<\/title>/.test(idx) && /Opening…/.test(idx) && !/Open PA App/.test(idx) && /id="stuck" hidden/.test(idx), 'the page in between says Butler, opening; its link only if it gets stuck');
  const html = read('PA App.html');
  const live = loadApp();
  live.win.eval('newVersion')();
  live.win.eval('newVersion')();
  check(live.doc.querySelectorAll('#new-version').length === 1 && live.doc.querySelector('#new-version [data-action="app-refresh"]'), 'one "New version ready" line, with Refresh');
  live.doc.querySelector('[data-action="app-later"]').click();
  check(!live.doc.querySelector('#new-version'), 'and it can wait');
  live.close();
  check(/<link rel="manifest" href="manifest\.webmanifest">/.test(html), 'the page links its app description');
  const app = loadApp();
  check(!app.errors.length, 'no offline copy where the browser has none (tests, a file opened from disk): no error');
  app.close();
  done();
})();
