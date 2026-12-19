// The left pane: the session tree, the session table and the folder picked.
import { $, client, page } from './page.js';
import { cleanPath } from './tree.js';
import { tabs } from './layout.js';

const STEP = 1000;
const MOST = 5000; // rows in the tree; the table has no limit

let rows = [];   // every session loaded, hidden ones too
let round = 0;   // counts loads, so that a slow old answer is dropped
let timer = 0;

// isHidden tells whether a loaded session is hidden; false if not loaded.
export const isHidden = (id) => !!rows.find((r) => r.id === id)?.hidden;

async function load() {
  const mine = ++round;
  try {
    const page1 = await client.get('view/sessions', { 'p.all': 1, from: 0, n: STEP });
    let got = page1.rows;
    let from = got.length;
    if (page1.total > MOST) { // the newest are the last
      got = [];
      from = page1.total - MOST;
    }
    while (from < page1.total && mine === round) {
      const next = await client.get('view/sessions', { 'p.all': 1, from, n: STEP });
      if (!next.rows.length) break;
      got = got.concat(next.rows);
      from += next.rows.length;
    }
    if (mine !== round) return;
    rows = got.map(({ key, cells: c }) => ({
      id: key,
      name: c.name || '',
      path: c.path || '',
      state: c.state || 'idle',
      child: !!c.parent,
      hidden: truthy(c.hidden),
    }));
    const left = page1.total - rows.length;
    $('more').hidden = left <= 0;
    $('more').textContent = left > 0 ? `The tree shows the newest ${rows.length}. The table has all ${page1.total}.` : '';
    show();
    page.dispatchEvent(new Event('sessions'));
  } catch (err) {
    // A lost connection has its own sign, and loading happens again after it.
    if (mine === round && client.state === 'live') page.fail(err);
  }
}

const truthy = (v) => v === true || v === 1 || v === '1' || v === 'true' || v === 'yes' || v === 'on';

function show() {
  $('tree').rows = rows.filter((r) => !r.hidden).map(({ hidden, ...r }) => r);
}

function soon() {
  if (!timer) timer = setTimeout(async () => { await load(); timer = 0; }, 700);
}

function marks() {
  $('tree').selected = page.session;
  $('tree').folder = page.folder || null;
  $('table').selected = page.session;
}

export async function hide(id) {
  if (await page.run('session', 'hide', id) !== null && page.session === id) page.select(null);
  soon();
}

export function startSessions() {
  tabs($('lists'), 'left.tab');

  const tree = $('tree');
  tree.addEventListener('select', (e) => page.select(e.detail.id));
  tree.addEventListener('folder', (e) => page.setFolder(e.detail.path === page.folder ? '' : e.detail.path));
  tree.addEventListener('edit', async (e) => { await page.run('session', 'name', e.detail.id, e.detail.name); load(); });
  tree.addEventListener('move', async (e) => { await page.run('session', 'path', e.detail.id, cleanPath(e.detail.path)); load(); });
  tree.addEventListener('hide', (e) => hide(e.detail.id));
  $('table').addEventListener('select', (e) => { if (e.detail?.key) page.select(e.detail.key); });

  $('scope-clear').addEventListener('click', () => page.setFolder(''));
  page.addEventListener('folder', () => {
    $('scope').textContent = page.folder || 'All folders';
    $('scope-clear').classList.toggle('away', !page.folder);
    if (page.folder) $('table').setAttribute('p-under', page.folder);
    else $('table').removeAttribute('p-under');
    marks();
  });
  page.addEventListener('session', marks);

  client.addEventListener('append', (e) => {
    if (client.v === null && e.detail.paths.some((p) => p.startsWith('sessions'))) soon();
  });
  client.addEventListener('live', (e) => {
    if (client.v !== null) return;
    const r = rows.find((x) => x.id === e.detail.session);
    if (r && r.state !== e.detail.state) {
      r.state = e.detail.state;
      show();
    }
  });
  client.addEventListener('hello', load); // first connection and every reconnection
  client.addEventListener('warp', load);
  if (client.state === 'live') load();
}
