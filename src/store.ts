export interface Saved { id: number; name: string; group: boolean }
const demo = new URLSearchParams(location.search).has('demo')
const K = demo ? 'gabble-demo:' : 'gabble:'
export const isDemo = demo
export function get<T>(k: string, d: T): T { try { const v = localStorage.getItem(K + k); return v ? JSON.parse(v) : d } catch { return d } }
export function set(k: string, v: unknown) { try { localStorage.setItem(K + k, JSON.stringify(v)) } catch { /* Speicher voll */ } }
export function clear() { Object.keys(localStorage).filter((k) => k.startsWith(K)).forEach((k) => localStorage.removeItem(k)) }

/** Der Service Worker kann localStorage nicht lesen: freigegebene Chats zusätzlich in IndexedDB. */
export function shareWithWorker(ids: number[]) {
  const o = indexedDB.open('gabble-sw', 1)
  o.onupgradeneeded = () => o.result.createObjectStore('kv')
  o.onsuccess = () => { const t = o.result.transaction('kv', 'readwrite'); t.objectStore('kv').put(ids, 'chats'); t.oncomplete = () => o.result.close() }
}
