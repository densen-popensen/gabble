import type { Backend } from './types'
/** Öffentlicher Schlüssel, mit dem Telegrams Server Web-Mitteilungen unterschreiben (steht im Quelltext von Telegram Web). */
const SERVER_KEY = 'BHEbKOXt-GD8MCTTYiAYT3I5R4MB0epIE7Tbbymj1uR0xJRE_7m27eXTVAC_P19TeZnO9413lRz-0oZ87JRPKPM'
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), (c) => c.charCodeAt(0))
export const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export async function enablePush(b: Backend) {
  const p = await Notification.requestPermission()
  if (p === 'default') throw new Error('Die Frage des Browsers wurde nicht beantwortet. Bitte nochmal versuchen und „Zulassen“ wählen.')
  if (p !== 'granted') throw new Error(/iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    ? 'Mitteilungen sind gesperrt. Bitte in den iPad-Einstellungen unter Mitteilungen > Gabble einschalten.'
    : 'Der Browser blockiert Mitteilungen. Bitte links neben der Adresse auf das Symbol klicken, Benachrichtigungen zulassen und die Seite neu laden.')
  await renewPush(b)
}
/** Telegram verlangt, dass sich das Gerät regelmäßig neu meldet: bei jedem Start. */
export async function renewPush(b: Backend) {
  if (!pushPossible() || Notification.permission !== 'granted') return
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(SERVER_KEY) })
  await b.registerPush(sub.toJSON())
}
export async function testNotice() {
  const reg = await navigator.serviceWorker.ready
  await reg.showNotification('Gabble', { body: 'So sieht eine Mitteilung aus.', icon: 'icon-192.png' })
}
