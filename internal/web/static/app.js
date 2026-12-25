// Sophie's page: secret's questions above all; the tunnels, with the agent's
// requests and their framed pages; the sessions table on the left; the picked
// session's status, chat, approval and compose box on the right; the
// new-session form and the settings on demand. Every part is a Bittle widget; this file only connects
// them. The picked session is in the address, as #N.
import { subscribe, connection } from '/widgets/client.js';
import '/widgets/table.js';
import '/widgets/status.js';
import '/widgets/chat.js';
import '/widgets/compose.js';
import '/widgets/connections.js';
import '/widgets/settings.js';
import '/widgets/new-session.js';
import '/widgets/approve.js';
import '/widgets/frame.js';
import '/widgets/tunnels.js';

const $ = (id) => document.getElementById(id);
const table = $('sessions');

function show() {
  const n = Number(location.hash.slice(1)) || 0;
  for (const id of ['status', 'chat', 'approve', 'compose']) $(id).session = n;
  $('own-settings').setAttribute('session', String(n));
  table.selected = n ? String(n) : null;
  $('session').hidden = !n;
}
addEventListener('hashchange', show);
show();

table.addEventListener('select', (e) => { location.hash = String(e.detail.row.cells.n); });
$('new-form').addEventListener('started', (e) => {
  toggle(document.querySelector('[aria-controls=new]'), false);
  table.refresh();
  location.hash = String(e.detail.n);
  $('compose').querySelector('textarea')?.focus();
});

// A button with aria-controls shows and hides its panel.
function toggle(button, open) {
  $(button.getAttribute('aria-controls')).hidden = !open;
  button.setAttribute('aria-expanded', String(open));
}
for (const b of document.querySelectorAll('button[aria-controls]')) {
  b.addEventListener('click', () => toggle(b, b.getAttribute('aria-expanded') !== 'true'));
}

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
