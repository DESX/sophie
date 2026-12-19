// The dialogs: log in, global settings and connections, new session.
import { $, client, page } from './page.js';
import { tabs } from './layout.js';

const HOPS = [
  ['ssh', 'SSH', 'user@host or user@host:port'],
  ['docker', 'Container', 'container name'],
  ['wsl', 'Linux on Windows (WSL)', 'distribution'],
];

let groups; // the tabs of the settings dialog

// One login panel for each backend, kept in the page once made: a panel holds
// the key it logs in again with.
function openLogin(name) {
  let panel = [...$('logins').children].find((p) => p.getAttribute('backend') === name);
  if (!panel) {
    panel = document.createElement('bittle-login');
    panel.setAttribute('backend', name);
    $('logins').append(panel);
  }
  for (const p of $('logins').children) p.hidden = p !== panel;
  $('login-title').textContent = name;
  $('login-dialog').showModal();
}

function openGlobal(tab) {
  if (tab) groups.show(tab);
  $('global-dialog').showModal();
}

function addHop() {
  const row = document.createElement('div');
  row.className = 'hop';
  const kind = document.createElement('select');
  kind.setAttribute('aria-label', 'Kind of hop');
  for (const [value, label] of HOPS) kind.add(new Option(label, value));
  const where = document.createElement('input');
  where.setAttribute('aria-label', 'Where');
  const hint = () => { where.placeholder = HOPS.find(([v]) => v === kind.value)[2]; };
  kind.addEventListener('change', hint);
  hint();
  const drop = document.createElement('button');
  drop.type = 'button';
  drop.textContent = 'Remove';
  drop.addEventListener('click', () => row.remove());
  row.append(kind, where, drop);
  $('hops').append(row);
}

// context builds the run context setting from the form; '' keeps the default.
function context() {
  const pick = $('new-context').value;
  if (pick === 'default') return '';
  if (pick === 'local') return 'local';
  const hops = [...$('hops').children].map((row) => {
    const where = row.querySelector('input').value.trim();
    if (!where) throw new Error('Fill in or remove the empty hop.');
    return row.querySelector('select').value + ':' + where;
  });
  if (!hops.length) throw new Error('Add at least one hop.');
  return hops.join(' > ');
}

async function openNew() {
  $('new-form').reset();
  $('hops').replaceChildren();
  $('hops-field').hidden = true;
  $('new-error').hidden = true;
  $('new-path').value = page.folder;
  $('new-backend').replaceChildren(new Option('Default', ''));
  $('new-dialog').showModal();
  try {
    const [backends, defaults] = await Promise.all([client.get('backends'), client.get('settings', { scope: 'defaults' })]);
    for (const b of backends) $('new-backend').add(new Option(b.name, b.name));
    const v = defaults.values;
    $('new-backend').options[0].text = v.backend ? `Default (${v.backend})` : 'Default';
    $('new-context').options[0].text = v.context ? `Default (${v.context})` : 'Default';
    $('new-model').placeholder = v.model || '';
    $('new-workdir').placeholder = v.workdir || '';
  } catch (err) {
    newError(err);
  }
}

function newError(err) {
  $('new-error').textContent = err.message;
  $('new-error').hidden = false;
}

async function startNew() {
  $('new-error').hidden = true;
  try {
    const args = ['session', 'start'];
    const name = $('new-name').value.trim();
    const path = $('new-path').value.trim();
    if (name) args.push('--name', name);
    if (path) args.push('--path', path);
    const where = context();
    const sets = { backend: $('new-backend').value, model: $('new-model').value.trim(), context: where, workdir: $('new-workdir').value.trim() };
    for (const [k, v] of Object.entries(sets)) if (v) args.push('--set', `${k}=${v}`);
    const id = (await client.command(args)).trim();
    $('new-dialog').close();
    page.select(id);
    $('text').focus();
    // Connect now, so that a password is asked for before the first message.
    if (where && where !== 'local') page.run('session', 'connect', id);
  } catch (err) {
    newError(err);
  }
}

export function startDialogs() {
  groups = tabs($('global-tabs'), 'global.tab');
  for (const b of document.querySelectorAll('dialog [data-close]')) {
    b.addEventListener('click', () => b.closest('dialog').close());
  }
  $('backends').addEventListener('open', (e) => openLogin(e.detail.name));
  $('to-connections').addEventListener('click', () => { $('login-dialog').close(); openGlobal('connect-panel'); });
  $('global').addEventListener('click', () => openGlobal());

  $('new').addEventListener('click', openNew);
  $('new-context').addEventListener('change', () => {
    const on = $('new-context').value === 'hops';
    $('hops-field').hidden = !on;
    if (on && !$('hops').children.length) addHop();
  });
  $('hop-add').addEventListener('click', addHop);
  $('new-form').addEventListener('submit', (e) => { e.preventDefault(); startNew(); });
}
