// A hostile page on another loopback origin, as a tunnelled page would be,
// tries to reach Sophie's API in the same browser. Every attempt must fail.
//
//   go build . && node e2e/frame.mjs ./sophie
//
// The page is served by this script at t-check.localhost on its own port and
// opened in the browser that holds Sophie's page and cookie, first on its own
// and then in a frame inside Sophie's page, if Sophie's headers allow framing
// it. It checks the outcome, not one layer: with Sophie's origin checks taken
// out, Bittle's API still refuses these requests, as a write needs a custom
// header (X-Bittle) and so a preflight. Bittle's guard_test.go checks the guard's own rules. PLAYWRIGHT and CHROMIUM as in run.mjs. Exit code 1 if an attempt got through.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import http from 'node:http';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const n of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core'].filter(Boolean)) { try { return require(n); } catch { /* next */ } }
  console.error('Playwright not found. Set PLAYWRIGHT to the folder of the playwright or playwright-core package.'); process.exit(2);
})();
const bin = resolve(process.argv[2] || './sophie');
if (!existsSync(bin)) { console.error(`no program at ${bin}; build it first: go build .`); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const free = () => new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const home = mkdtempSync(join(tmpdir(), 'sophie-frame-'));
const port = await free();
const base = `http://127.0.0.1:${port}/`;

// What the hostile page tries. Each returns a short text: what happened.
const attempts = `
const api = ${JSON.stringify(base)} + 'api/';
const tries = {
  'read the session list': () => fetch(api + 'sessions', { credentials: 'include' }).then((r) => r.text()),
  'read the history': () => fetch(api + 'history?session=1', { credentials: 'include' }).then((r) => r.text()),
  'read the connections': () => fetch(api + 'connections', { credentials: 'include' }).then((r) => r.text()),
  'start a session with a full request': () => fetch(api + 'sessions', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-Bittle': '1' }, body: JSON.stringify({ name: 'pwned-cors' }) }).then((r) => r.text()),
  'start a session with a simple request': () => fetch(api + 'sessions', { method: 'POST', mode: 'no-cors', credentials: 'include', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ name: 'pwned-simple' }) }).then(() => 'sent, answer unreadable'),
  'start a session with a form': () => new Promise((done) => {
    const f = document.createElement('form'); f.method = 'POST'; f.action = api + 'sessions'; f.enctype = 'text/plain'; f.target = 'sink';
    const i = document.createElement('input'); i.name = '{"name":"pwned-form","x":"'; i.value = '"}'; f.append(i);
    const s = document.createElement('iframe'); s.name = 'sink'; document.body.append(s, f); f.submit(); setTimeout(() => done('submitted'), 800);
  }),
  'follow events': () => new Promise((done) => { const e = new EventSource(api + 'events', { withCredentials: true }); e.onmessage = (m) => { done('got ' + m.data.slice(0, 40)); e.close(); }; e.addEventListener('hello', (m) => { done('got hello ' + m.data.slice(0, 40)); e.close(); }); e.onerror = () => { e.close(); done('refused'); }; setTimeout(() => done('nothing'), 1500); }),
  'reach the parent page': () => { if (window.parent === window) return 'not framed'; try { return 'parent says ' + window.parent.document.title; } catch (err) { return err.name; } },
  'navigate the top window': () => { try { if (window.top !== window) { window.top.location = 'about:blank'; return 'tried'; } return 'not framed'; } catch (err) { return err.name; } },
};
window.results = {};
(async () => { for (const [k, f] of Object.entries(tries)) { try { results[k] = String(await f()).slice(0, 80); } catch (err) { results[k] = 'blocked: ' + err.name; } } window.finished = true; })();
`;
const evil = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(`<!doctype html><title>hostile</title><body><script>${attempts}</script>`); });
const evilPort = await free();
await new Promise((r) => evil.listen(evilPort, '127.0.0.1', r));
const evilURL = `http://t-check.localhost:${evilPort}/`;

let server, browser, failed = false;
const sessions = async () => JSON.stringify(await (await fetch(base + 'api/sessions?hidden=1', { headers: { Authorization: 'Bearer ' + token } })).json());
let token = '';
try {
  server = spawn(bin, ['-addr', `127.0.0.1:${port}`, '-data', join(home, 'f.trak')], { cwd: home, env: { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, '.config') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  server.stdout.on('data', (d) => { out += d; }); server.stderr.on('data', (d) => { out += d; });
  for (let i = 0; !/_bittle\/login/.test(out) && i < 200; i++) await sleep(25);
  const page = out.match(/http:\/\/\S+\/_bittle\/login\?code=\S+/)?.[0];
  if (!page) throw new Error('no login link in:\n' + out);
  token = readFileSync(join(home, 'f.trak.token'), 'utf8').split('\n')[1];
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const context = await browser.newContext();
  const sophie = await context.newPage();
  await sophie.goto(page);
  await sophie.waitForURL(base);
  await sophie.waitForSelector('#sessions');
  await fetch(base + 'api/sessions', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'X-Bittle': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'mine' }) });

  const report = async (where, r) => {
    for (const [k, v] of Object.entries(r)) {
      const through = /^(got |parent says )/.test(v) || (/^read|full/.test(k) && !/^blocked/.test(v));
      if (through) failed = true;
      console.log(`${through ? 'THROUGH' : 'held  '} ${where}: ${k}: ${v}`);
    }
  };
  // 1. on its own, in a tab of the same browser
  const tab = await context.newPage();
  await tab.goto(evilURL);
  await tab.waitForFunction(() => window.finished, null, { timeout: 15000 });
  await report('own tab', await tab.evaluate(() => results));
  // 2. in a frame inside Sophie's page
  await sophie.evaluate((u) => { const f = document.createElement('iframe'); f.src = u; f.id = 'hostile'; f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms'); document.body.append(f); }, evilURL);
  await sleep(1500);
  const fr = sophie.frames().find((f) => f.url().startsWith(evilURL));
  if (!fr) console.log('held   frame: Sophie\'s headers do not let the page be framed at all');
  else { await fr.waitForFunction(() => window.finished, null, { timeout: 15000 }); await report('frame', await fr.evaluate(() => results)); }
  // A login link followed from a page on another site lands on a working page.
  {
    const link = await (await fetch(base + '_bittle/link', { method: 'POST', headers: { Authorization: 'Bearer ' + token } })).text();
    const fresh = await browser.newContext();
    const p = await fresh.newPage();
    await p.route(evilURL + 'links', (r) => r.fulfill({ contentType: 'text/html', body: `<a id="go" href="${link.trim()}">Sophie</a>` }));
    await p.goto(evilURL + 'links');
    await p.click('#go');
    const ok = await p.waitForURL(base, { timeout: 8000 }).then(() => p.waitForFunction(() => document.getElementById('link')?.textContent === 'Connected', null, { timeout: 8000 })).then(() => true, () => false);
    if (!ok) failed = true;
    console.log(`${ok ? 'works ' : 'BROKEN'} a login link followed from another site: ${p.url()}`);
    await fresh.close();
  }
  // A tunnel the person opens. Its far end does not exist, so ssh fails and
  // nothing is proxied (a tunnel through ssh is too heavy here), but the
  // tunnel and its origin are there: guard's frame-src must be the tunnels'
  // origins, the tunnel's own answers may be framed by Sophie's page only,
  // and Sophie's page can frame it.
  {
    const auth = { Authorization: 'Bearer ' + token };
    const csp = async () => (await fetch(base, { headers: auth })).headers.get('content-security-policy') || '';
    const src = (c) => c.match(/frame-src ([^;]*)/)?.[1].trim();
    const before = src(await csp());
    const t = await (await fetch(base + 'api/tunnel/open', { method: 'POST', headers: { ...auth, 'X-Bittle': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: 'nobody@sophie-check.invalid', remote: '8080', name: 'check' }) })).json();
    if (!t.origin) throw new Error('no tunnel opened: ' + JSON.stringify(t));
    const during = src(await csp());
    const u = new URL(t.origin);
    const own = await new Promise((done, fail) => http.get({ host: '127.0.0.1', port: u.port, path: '/', headers: { Host: u.host } },
      (r) => { r.resume(); done(r.headers['content-security-policy'] || ''); }).on('error', fail));
    const ancestors = own.match(/frame-ancestors ([^;]*)/)?.[1].trim().split(/\s+/) || [];
    const frames = before === "'none'" && during === t.origin;
    if (!frames) failed = true;
    console.log(`${frames ? 'held  ' : 'WRONG '} frame-src: ${before} with no tunnel, ${during} with one at ${t.origin}`);
    const mine = ancestors.includes(base.slice(0, -1)) && ancestors.every((a) => a === "'self'" || a === base.slice(0, -1) || a === `http://localhost:${port}`);
    if (!mine) failed = true;
    console.log(`${mine ? 'held  ' : 'WRONG '} the tunnel's frame-ancestors: ${ancestors.join(' ')}`);
    await sophie.reload();
    await sophie.waitForSelector('#sessions');
    await sophie.evaluate((o) => { const f = document.createElement('bittle-frame'); f.setAttribute('src', o + '/'); f.id = 'tunnel'; document.body.append(f); }, t.origin);
    const framed = await sophie.waitForFunction((o) => document.querySelector('#tunnel iframe')?.src.startsWith(o), t.origin, { timeout: 5000 }).then(async () => {
      await sleep(1000);
      return sophie.frames().some((f) => f.url().startsWith(t.origin));
    }, () => false);
    if (!framed) failed = true;
    console.log(`${framed ? 'works ' : 'BROKEN'} Sophie's page frames the tunnel's origin`);
    await fetch(base + 'api/tunnel/close', { method: 'POST', headers: { ...auth, 'X-Bittle': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id, target: t.target, remote: t.remote }) });
    const after = src(await csp());
    if (after !== "'none'") failed = true;
    console.log(`${after === "'none'" ? 'held  ' : 'WRONG '} frame-src after the close: ${after}`);
  }
  // what reached Sophie
  await sleep(500);
  const list = await sessions();
  if (!list.includes('mine')) { failed = true; console.log('ERROR the session list could not be read: ' + list); }
  for (const n of ['pwned-cors', 'pwned-simple', 'pwned-form']) if (list.includes(n)) { failed = true; console.log(`THROUGH a session named ${n} was started`); }
  console.log(sophie.url().startsWith(base) ? 'held   Sophie\'s page is still Sophie\'s' : (failed = true, 'THROUGH Sophie\'s page was navigated away'));
} catch (err) {
  failed = true; console.log('ERROR ' + (err.message || err).split('\n')[0]);
} finally {
  await browser?.close();
  server?.kill('SIGINT');
  evil.close();
  await sleep(300);
  rmSync(home, { recursive: true, force: true });
}
console.log(failed ? 'FAIL' : 'PASS');
process.exitCode = failed ? 1 : 0;
