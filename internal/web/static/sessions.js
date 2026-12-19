// The left pane: Bittle's session tree and session table, and the folder that
// limits the table and takes new sessions.
import { $, client, page, paced } from './page.js';
import { tabs } from './layout.js';

// read gets the picked session's row. Session s12 is the 12th in the list of
// all sessions, so this stays one small request however many there are.
let round = 0;
async function read() {
  const mine = ++round;
  const id = page.session;
  if (!id) return;
  try {
    const { rows } = await client.get('view/sessions', { 'p.all': 1, from: Number(id.slice(1)), n: 1 });
    if (mine !== round || page.session !== id) return;
    page.setRow(rows.length && rows[0].key === id ? rows[0].cells : null);
  } catch (err) {
    // A lost connection has its own sign, and this runs again after it.
    if (mine === round && client.state === 'live') page.fail(err);
  }
}

export function startSessions() {
  tabs($('lists'), 'left.tab');

  $('tree').addEventListener('select', (e) => page.select(e.detail.id));
  $('table').addEventListener('select', (e) => { if (e.detail?.key) page.select(e.detail.key); });
  $('tree').addEventListener('folder', (e) => page.setFolder(e.detail.path || ''));
  $('scope-clear').addEventListener('click', () => page.setFolder(''));
  page.addEventListener('folder', () => {
    $('scope').textContent = page.folder || 'All folders';
    $('scope-clear').classList.toggle('away', !page.folder);
    $('tree').folder = page.folder;
    if (page.folder) $('table').setAttribute('p-under', page.folder);
    else $('table').removeAttribute('p-under');
  });
  page.addEventListener('session', () => {
    $('tree').selected = page.session;
    $('table').selected = page.session;
    read();
  });

  // A burst of turns leads to one request at a time, at a steady pace.
  const soon = paced(read, 300);
  client.addEventListener('append', (e) => {
    const s = page.session && 'sessions.' + page.session.slice(1);
    if (s && client.v === null && e.detail.paths.some((p) => p === s || p.startsWith(s + '.'))) soon();
  });
  client.addEventListener('hello', read); // first connection and every reconnection
  client.addEventListener('warp', read);
}
