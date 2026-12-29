import { resolveNotesFile, loadStore, saveStore } from './store.js';
import { formatNote, formatList } from './format.js';

export function runCli(argv, { env = process.env, cwd = process.cwd() } = {}) {
  const file = resolveNotesFile({ env, cwd });
  const [command, ...args] = argv;
  try {
    if (command === 'add') {
      const text = args.join(' ').trim();
      if (!text) {
        console.error('missing note text');
        return 1;
      }
      const store = loadStore(file);
      const note = { id: store.nextId, text, createdAt: new Date().toISOString() };
      store.nextId += 1;
      store.notes.push(note);
      saveStore(file, store);
      console.log(`Added ${formatNote(note)}`);
      return 0;
    }
    if (command === 'list') {
      const store = loadStore(file);
      console.log(formatList(store.notes));
      return 0;
    }
    if (command === 'remove') {
      const id = Number(args[0]);
      if (!Number.isInteger(id) || id <= 0) {
        console.error('invalid id');
        return 1;
      }
      const store = loadStore(file);
      const index = store.notes.findIndex((n) => n.id === id);
      if (index === -1) {
        console.error(`note #${id} not found`);
        return 1;
      }
      store.notes.splice(index, 1);
      saveStore(file, store);
      console.log(`Removed #${id}`);
      return 0;
    }
    console.error('usage: notes <add|list|remove> ...');
    return 1;
  } catch (err) {
    console.error(err.message);
    return 1;
  }
}
