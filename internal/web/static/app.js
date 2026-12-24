// Sophie's page: the sessions table on the left; the picked session's status,
// chat and compose box on the right; the model connections on demand. Every
// part is a Bittle widget; this file only connects them. The picked session
// is in the address, as #N.
import { post, subscribe, connection } from '/widgets/client.js';
import '/widgets/table.js';
import '/widgets/status.js';
import '/widgets/chat.js';
import '/widgets/compose.js';
import '/widgets/connections.js';

const $ = (id) => document.getElementById(id);
const table = $('sessions');

function show() {
  const n = Number(location.hash.slice(1)) || 0;
  for (const id of ['status', 'chat', 'compose']) $(id).session = n;
  table.selected = n ? String(n) : null;
  $('session').hidden = !n;
}
addEventListener('hashchange', show);
show();

table.addEventListener('select', (e) => { location.hash = String(e.detail.row.cells.n); });
$('start').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = e.target.elements.name;
  try {
    const s = await post('sessions', { name: name.value });
    name.value = '';
    $('error').textContent = '';
    table.refresh();
    location.hash = String(s.n);
    $('compose').querySelector('textarea')?.focus();
  } catch (err) {
    $('error').textContent = err.message;
  }
});

$('show-connections').addEventListener('click', (e) => {
  const open = $('connections').hidden;
  $('connections').hidden = !open;
  e.target.setAttribute('aria-expanded', String(open));
});

// The table follows the sessions' states and names, a few times a second.
let soon = 0;
subscribe((e) => {
  if (!['state', 'reset', 'name', 'web_name'].includes(e.kind) || soon) return;
  soon = setTimeout(() => { soon = 0; table.changed(); }, 150);
});
connection(({ state, error }) => {
  $('link').dataset.state = state;
  $('link').textContent = state === 'open' ? 'Connected' : state === 'connecting' ? 'Connecting' : 'Offline' + (error ? ': ' + error : '');
});
