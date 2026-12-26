const CACHE = 'gabble-v1'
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
const QUIET = /^(READ_|MESSAGE_DELETED|DC_UPDATE|SESSION_REVOKE|GEO_LIVE|MESSAGE_MUTED|LOCKED_MESSAGE|STORY)/
self.addEventListener('push', (e) => e.waitUntil((async () => {
  let d = {}
  try { d = e.data.json() } catch { /* leer */ }
  const id = chatId(d.custom), ok = await approved()
  const open = (await self.clients.matchAll({ type: 'window' })).some((c) => c.visibilityState === 'visible')
  const quiet = open || QUIET.test(d.loc_key || '') || (ok && id && !ok.includes(id)) || (!id && !d.description)
  // iPadOS sperrt Mitteilungen, wenn eine Nachricht ohne Anzeige bleibt. Unwichtige daher zeigen und gleich schließen.
  if (quiet) {
    await self.registration.showNotification('Gabble', { body: 'Aktualisiert', tag: 'still', silent: true })
    for (const n of await self.registration.getNotifications({ tag: 'still' })) n.close()
    return
  }
  await self.registration.showNotification(d.title || 'Gabble', { body: d.description || 'Du hast eine neue Nachricht.', tag: 'chat' + id, renotify: true, icon: 'icon-192.png', data: { id } })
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
