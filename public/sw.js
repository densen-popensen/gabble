const CACHE = 'gabble-v3'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
// Feste Dateien aus dem Speicher, die Startseite immer frisch (mit Speicher als Reserve ohne Internet)
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('version.json')) return
  const fixed = u.pathname.includes('/assets/')
  e.respondWith((async () => {
    const c = await caches.open(CACHE)
    const hit = await c.match(e.request, { ignoreSearch: e.request.mode === 'navigate' })
    if (fixed && hit) return hit
    try {
      const r = await fetch(e.request)
      if (r.ok) c.put(e.request, r.clone())
      return r
    } catch (err) { if (hit) return hit; throw err }
  })())
})
const approved = () => new Promise((ok) => {
  const o = indexedDB.open('gabble-sw', 1)
  o.onupgradeneeded = () => o.result.createObjectStore('kv')
  o.onerror = () => ok(null)
  o.onsuccess = () => { const r = o.result.transaction('kv').objectStore('kv').get('chats'); r.onsuccess = () => { ok(r.result || null); o.result.close() }; r.onerror = () => ok(null) }
})
const chatId = (c = {}) => c.channel_id ? -1000000000000 - Number(c.channel_id) : c.chat_id ? -Number(c.chat_id) : c.from_id ? Number(c.from_id) : 0
const KIND = { PHOTO: 'hat ein Foto geschickt', PHOTOS: 'hat Fotos geschickt', AUDIO: 'hat eine Sprachnachricht geschickt', VIDEO: 'hat ein Video geschickt', ROUND: 'hat ein Video geschickt', STICKER: 'hat einen Sticker geschickt' }
/** Titel und Text aus Telegrams Kürzeln bilden, z. B. MESSAGE_TEXT [Name, Text] oder CHAT_MESSAGE_TEXT [Name, Gruppe, Text] */
function words(d) {
  if (d.description) return [d.title || 'Gabble', d.description]
  const [, chat, kind] = /^(CHAT_)?MESSAGE_(\w+)$/.exec(d.loc_key || '') || [], a = d.loc_args
  if (!kind || !a[0]) return ['Gabble', 'Du hast eine neue Nachricht.']
  const what = kind === 'TEXT' ? a[chat ? 2 : 1] : KIND[kind]
  return chat ? [a[1] || 'Gabble', a[0] + ': ' + (what || 'Neue Nachricht')] : [a[0], what || 'Neue Nachricht']
}
const QUIET = /^(READ_|MESSAGE_DELETED|DC_UPDATE|SESSION_REVOKE|GEO_LIVE|MESSAGE_MUTED|LOCKED_MESSAGE|STORY)/
self.addEventListener('push', (e) => e.waitUntil((async () => {
  let d = {}
  try { d = e.data.json() } catch { /* leer */ }
  // Firebase verpackt den Inhalt in „data“ und liefert Unterfelder als Text
  if (d.data) d = d.data
  const sub = (v) => { try { return typeof v === 'string' ? JSON.parse(v) : v } catch { return undefined } }
  d.custom = sub(d.custom) || d
  d.loc_args = sub(d.loc_args) || []
  const id = chatId(d.custom), ok = await approved()
  const open = (await self.clients.matchAll({ type: 'window' })).some((c) => c.visibilityState === 'visible')
  const quiet = open || QUIET.test(d.loc_key || '') || (ok && id && !ok.includes(id)) || (!id && !d.description && !d.loc_key && !d.p)
  // iPadOS sperrt Mitteilungen, wenn eine Nachricht ohne Anzeige bleibt. Unwichtige daher zeigen und gleich schließen.
  if (quiet) {
    await self.registration.showNotification('Gabble', { body: 'Aktualisiert', tag: 'still', silent: true })
    for (const n of await self.registration.getNotifications({ tag: 'still' })) n.close()
    return
  }
  const t = words(d)
  await self.registration.showNotification(t[0], { body: t[1], tag: 'chat' + id, renotify: true, icon: 'icon-192.png', data: { id } })
  if (self.navigator.setAppBadge) await self.navigator.setAppBadge().catch(() => {})
})()))
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const id = e.notification.data && e.notification.data.id
  e.waitUntil((async () => {
    const [w] = await self.clients.matchAll({ type: 'window' })
    if (w) { w.postMessage({ open: id }); return w.focus() }
    return self.clients.openWindow('./' + (id ? '#chat' + id : ''))
  })())
})
