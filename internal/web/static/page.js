// What the parts of the page share: the picked session, and how commands run.
import { client } from '/bittle/widgets/bittle.js';

export { client };
export const $ = (id) => document.getElementById(id);

// paced returns a function that runs `work` soon: never twice at once, never
// more often than every `ms`, and always once more after the last call.
export function paced(work, ms) {
  let running = false;
  let again = false;
  return async function ask() {
    again = true;
    if (running) return;
    running = true;
    while (again) {
      await new Promise((r) => setTimeout(r, ms));
      again = false;
      await work();
    }
    running = false;
  };
}

const ID = /^s\d+$/;

class Page extends EventTarget {
  // The picked session's id, such as 's12', or null. Kept in the address, so a
  // reload or a bookmark returns to it.
  session = null;
  // What the session list says about it: notify, context, hidden and more.
  // null until it is read.
  row = null;
  // The picked folder: new sessions go there and the table is limited to it.
  folder = '';
  // Asked before leaving a session; returning false stays.
  mayLeave = () => true;

  constructor() {
    super();
    addEventListener('hashchange', () => this.#fromAddress());
  }

  start() { this.#fromAddress(); }

  #fromAddress() {
    const id = location.hash.slice(1);
    this.select(ID.test(id) ? id : null);
  }

  select(id) {
    if (id === this.session) return true;
    if (!this.mayLeave()) {
      history.replaceState(null, '', this.session ? '#' + this.session : location.pathname);
      this.dispatchEvent(new Event('session')); // lists go back to showing the real pick
      return false;
    }
    this.session = id;
    this.row = null;
    if (location.hash.slice(1) !== (id || '')) history.pushState(null, '', id ? '#' + id : location.pathname);
    this.dispatchEvent(new Event('session'));
    return true;
  }

  setRow(cells) {
    this.row = cells;
    this.dispatchEvent(new Event('row'));
  }

  setFolder(path) {
    if (path === this.folder) return;
    this.folder = path;
    this.dispatchEvent(new Event('folder'));
  }

  fail(err) {
    $('failure').firstElementChild.textContent = err?.message || String(err);
    $('failure').hidden = false;
  }

  // run sends a command as the person. It shows a failure and returns null.
  async run(...args) {
    try {
      return await client.command(args);
    } catch (err) {
      this.fail(err);
      return null;
    }
  }
}
export const page = new Page();
