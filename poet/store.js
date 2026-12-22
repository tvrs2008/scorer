// Everything the poet makes lives in this phone's own database. There is no server.
let db;
const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export async function open() {
  const r = indexedDB.open('stray-line', 1);
  r.onupgradeneeded = () => ['poems', 'lines', 'takes', 'calls', 'meta'].forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
  db = await wrap(r);
}
export const all = s => wrap(db.transaction(s).objectStore(s).getAll());
export const get = (s, id) => wrap(db.transaction(s).objectStore(s).get(id));
function write(s, fn) {
  return new Promise((ok, no) => {
    const t = db.transaction(s, 'readwrite');
    fn(t.objectStore(s));
    t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error);
  });
}
export const put = (s, v) => write(s, o => o.put(v));
export const del = (s, id) => write(s, o => o.delete(id));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const KEEP = ['poems', 'lines', 'takes', 'calls'];
export async function backup() {
  const out = { app: 'stray-line', version: 1, made: new Date().toISOString() };
  for (const s of KEEP) out[s] = await all(s);
  out.takes = out.takes.map(t => {
    const b = new Uint8Array(t.audio); let str = '';
    for (let i = 0; i < b.length; i += 32768) str += String.fromCharCode(...b.subarray(i, i + 32768));
    return { ...t, audio: btoa(str) };
  });
  return JSON.stringify(out);
}
// Adds what is missing and keeps whichever copy of a piece is newer. Never deletes.
export async function restore(text) {
  const d = JSON.parse(text);
  if (d.app !== 'stray-line' || KEEP.some(s => !Array.isArray(d[s]))) throw new Error('not a backup');
  let n = 0;
  for (const s of KEEP) for (const v of d[s]) {
    if (!v || typeof v.id !== 'string') continue;
    const have = await get(s, v.id);
    if (have && (have.edited || 0) >= (v.edited || 0)) continue;
    if (s === 'takes') v.audio = Uint8Array.from(atob(v.audio), c => c.charCodeAt(0)).buffer;
    await put(s, v); n++;
  }
  return n;
}
