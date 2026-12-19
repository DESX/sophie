// The session tree. Folders are virtual: they exist only because some session
// has them in its path.
//
// <session-tree> takes `rows`, an array of {id, name, path, state, child},
// `selected` and `readOnly`, and fires:
//   select {id}         a session was picked
//   folder {path}       a folder was picked
//   edit   {id, name}   a session was renamed in place
//   move   {id, path}   a session was dropped on a folder
//   hide   {id}         the session's hide button was pressed
import { store } from './layout.js';

// cleanPath gives a path one spelling: no empty parts, no outer slashes.
export function cleanPath(p) {
  return String(p || '').split('/').map((s) => s.trim()).filter(Boolean).join('/');
}

class SessionTree extends HTMLElement {
  #rows = [];
  #selected = null;
  #folder = null;
  #readOnly = false;
  #shut = new Set(store.get('tree.shut', []));
  #editing = false;

  connectedCallback() {
    this.setAttribute('role', 'tree');
    this.addEventListener('click', (e) => this.#click(e));
    this.addEventListener('dblclick', (e) => {
      const s = e.target.closest('.session');
      if (s && !e.target.closest('button')) this.#rename(s);
    });
    this.addEventListener('keydown', (e) => this.#key(e));
    this.addEventListener('dragstart', (e) => {
      const s = e.target.closest?.('.session');
      if (!s || this.#readOnly) { e.preventDefault(); return; }
      e.dataTransfer.setData('text/x-session', s.dataset.id);
      e.dataTransfer.effectAllowed = 'move';
    });
    this.addEventListener('dragover', (e) => {
      if (this.#readOnly || !e.dataTransfer.types.includes('text/x-session')) return;
      e.preventDefault();
      this.#mark(e.target.closest('.folder'));
    });
    this.addEventListener('dragleave', (e) => {
      if (!this.contains(e.relatedTarget)) this.#mark(null);
    });
    this.addEventListener('drop', (e) => {
      const id = e.dataTransfer.getData('text/x-session');
      this.#mark(null);
      if (!id || this.#readOnly) return;
      e.preventDefault();
      // Dropped outside any folder means the top level.
      const path = e.target.closest('.folder')?.dataset.path || '';
      const row = this.#rows.find((r) => String(r.id) === id);
      if (row && cleanPath(row.path) !== path) this.#fire('move', { id: row.id, path });
    });
    this.#render();
  }

  set rows(v) {
    v = v || [];
    const same = JSON.stringify(v) === JSON.stringify(this.#rows);
    this.#rows = v;
    if (!same) this.#render();
  }
  get rows() { return this.#rows; }
  set selected(id) { if (id !== this.#selected) { this.#selected = id; this.#render(); } }
  get selected() { return this.#selected; }
  set readOnly(v) { v = !!v; if (v !== this.#readOnly) { this.#readOnly = v; this.#render(); } }
  set folder(p) { if (p !== this.#folder) { this.#folder = p; this.#render(); } }

  #fire(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  #mark(el) {
    for (const x of this.querySelectorAll('.drop')) if (x !== el) x.classList.remove('drop');
    el?.classList.add('drop');
  }

  #build() {
    const root = { path: '', folders: new Map(), sessions: [] };
    for (const r of this.#rows) {
      let at = root;
      for (const part of cleanPath(r.path).split('/').filter(Boolean)) {
        if (!at.folders.has(part)) {
          at.folders.set(part, { path: at.path ? at.path + '/' + part : part, folders: new Map(), sessions: [] });
        }
        at = at.folders.get(part);
      }
      at.sessions.push(r);
    }
    return root;
  }

  #render() {
    if (!this.isConnected) return;
    // Never pull a name out from under someone typing it; finish() renders.
    if (this.#editing) return;
    const focused = this.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const out = [];
    const walk = (node, depth) => {
      for (const [name, f] of [...node.folders].sort((a, b) => a[0].localeCompare(b[0]))) {
        const open = !this.#shut.has(f.path);
        out.push(this.#item('folder', depth, 'f:' + f.path, (el) => {
          el.dataset.path = f.path;
          el.setAttribute('aria-expanded', String(open));
          el.setAttribute('aria-selected', String(f.path === this.#folder));
          const b = document.createElement('span');
          b.className = 'twist';
          b.textContent = open ? '▾' : '▸';
          el.append(b, this.#text('label', name));
        }));
        if (open) walk(f, depth + 1);
      }
      for (const r of node.sessions) {
        out.push(this.#item('session', depth, 's:' + r.id, (el) => {
          el.dataset.id = r.id;
          el.draggable = !this.#readOnly;
          el.setAttribute('aria-selected', String(String(r.id) === String(this.#selected)));
          const dot = document.createElement('span');
          dot.className = 'dot';
          dot.dataset.state = r.state || 'idle';
          el.append(dot, this.#text('label', r.name || 'Session ' + r.id));
          if (r.child) el.append(this.#text('tag', 'child'));
          if (r.state && r.state !== 'idle') el.append(this.#text('tag', r.state));
          if (!this.#readOnly) {
            const hide = document.createElement('button');
            hide.className = 'hide';
            hide.textContent = 'Hide';
            hide.tabIndex = -1;
            el.append(hide);
          }
        }));
      }
    };
    walk(this.#build(), 0);
    if (!out.length) out.push(this.#text('empty', 'No sessions yet'));
    this.replaceChildren(...out);
    const items = [...this.querySelectorAll('[role=treeitem]')];
    const stop = items.find((i) => i.dataset.key === focused)
      || items.find((i) => i.getAttribute('aria-selected') === 'true') || items[0];
    if (stop) stop.tabIndex = 0;
    if (focused && stop?.dataset.key === focused) stop.focus({ preventScroll: true });
  }

  #item(cls, depth, key, fill) {
    const el = document.createElement('div');
    el.className = cls;
    el.setAttribute('role', 'treeitem');
    el.setAttribute('aria-level', String(depth + 1));
    el.style.paddingLeft = 8 + depth * 14 + 'px';
    el.tabIndex = -1;
    el.dataset.key = key;
    fill(el);
    return el;
  }

  #text(cls, s) {
    const el = document.createElement('span');
    el.className = cls;
    el.textContent = s;
    return el;
  }

  #toggle(path) {
    if (this.#shut.has(path)) this.#shut.delete(path); else this.#shut.add(path);
    store.set('tree.shut', [...this.#shut]);
    this.#render();
  }

  #click(e) {
    if (e.target.closest('input')) return;
    const s = e.target.closest('.session');
    if (s) {
      if (e.target.closest('.hide')) this.#fire('hide', { id: s.dataset.id });
      // The second click of a double-click belongs to renaming.
      else if (e.detail < 2) this.#fire('select', { id: s.dataset.id });
      return;
    }
    const f = e.target.closest('.folder');
    if (!f) return;
    if (e.target.closest('.twist')) this.#toggle(f.dataset.path);
    else this.#fire('folder', { path: f.dataset.path });
  }

  #key(e) {
    const el = e.target.closest('[role=treeitem]');
    if (!el || e.target.closest('input')) return;
    const items = [...this.querySelectorAll('[role=treeitem]')];
    const go = (i) => {
      const to = items[Math.max(0, Math.min(items.length - 1, i))];
      for (const x of items) x.tabIndex = x === to ? 0 : -1;
      to.focus();
    };
    const i = items.indexOf(el);
    const folder = el.classList.contains('folder');
    switch (e.key) {
      case 'ArrowDown': go(i + 1); break;
      case 'ArrowUp': go(i - 1); break;
      case 'Home': go(0); break;
      case 'End': go(items.length - 1); break;
      case 'ArrowRight': if (folder && this.#shut.has(el.dataset.path)) this.#toggle(el.dataset.path); break;
      case 'ArrowLeft': if (folder && !this.#shut.has(el.dataset.path)) this.#toggle(el.dataset.path); break;
      case 'Enter':
      case ' ': if (folder) this.#fire('folder', { path: el.dataset.path }); else this.#fire('select', { id: el.dataset.id }); break;
      case 'F2': if (!folder) this.#rename(el); break;
      case 'Delete': if (!folder && !this.#readOnly) this.#fire('hide', { id: el.dataset.id }); break;
      default: return;
    }
    e.preventDefault();
  }

  #rename(el) {
    if (this.#readOnly || this.#editing) return;
    const row = this.#rows.find((r) => String(r.id) === el.dataset.id);
    if (!row) return;
    const label = el.querySelector('.label');
    const input = document.createElement('input');
    input.value = row.name || '';
    input.setAttribute('aria-label', 'Session name');
    el.draggable = false;
    label.replaceWith(input);
    this.#editing = true;
    input.focus();
    input.select();
    let finished = false;
    const finish = (keep) => {
      if (finished) return;
      finished = true;
      this.#editing = false;
      const name = input.value.trim();
      if (keep && name && name !== row.name) this.#fire('edit', { id: row.id, name });
      this.#render();
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true));
  }
}
customElements.define('session-tree', SessionTree);
