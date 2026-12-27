import type { Backend } from './types'
import { get, set } from './store'
/**
 * Mitteilungen laufen über ein eigenes, kostenloses Firebase-Projekt: Telegram stellt sie für eigene Apps nur zu,
 * wenn auf my.telegram.org ein Firebase-Dienstkonto hinterlegt ist. Die Werte in config.json sind öffentlich,
 * die Dienstkonto-Datei ist geheim und gehört NICHT ins Repository.
 */
interface FirebaseConfig { apiKey: string; projectId: string; messagingSenderId: string; appId: string; vapidKey: string }
const config = async (): Promise<FirebaseConfig | null> => (await fetch('config.json').then((r) => r.json()).catch(() => null))?.firebase ?? null
const isIos = () => /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const b64 = (b: ArrayBuffer | null | undefined) => b ? btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : ''

export const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const pushActive = () => pushPossible() && Notification.permission === 'granted' && get('push', false)

export async function enablePush(b: Backend) {
  const p = await Notification.requestPermission()
  if (p === 'default') throw new Error('Die Frage des Browsers wurde nicht beantwortet. Bitte nochmal versuchen und „Zulassen“ wählen.')
  if (p !== 'granted') throw new Error(isIos()
    ? 'Mitteilungen sind gesperrt. Bitte in den iPad-Einstellungen unter Mitteilungen > Gabble einschalten.'
    : 'Der Browser blockiert Mitteilungen. Bitte links neben der Adresse auf das Symbol klicken, Benachrichtigungen zulassen und die Seite neu laden.')
  if (!await config()) throw new Error('Das Firebase-Projekt für Mitteilungen ist noch nicht eingetragen.')
  set('push', false)
  try { await register(b) } catch (e) {
    if (/APP_PUSH_APIKEY_MISSING/.test(String((e as Error)?.message))) throw new Error('Auf my.telegram.org fehlt noch das Firebase-Dienstkonto (Push credentials > FCM).')
    throw e
  }
}
async function register(b: Backend) {
  const c = await config()
  if (!c) return
  const reg = await navigator.serviceWorker.ready
  // Eine Anmeldung mit anderem Schlüssel würde Firebase sonst weiterverwenden
  const old = await reg.pushManager.getSubscription()
  if (old && b64(old.options.applicationServerKey) !== c.vapidKey) await old.unsubscribe()
  const [{ initializeApp, getApps }, { getMessaging, getToken }] = await Promise.all([import('firebase/app'), import('firebase/messaging')])
  const { vapidKey, ...opts } = c
  const app = getApps()[0] ?? initializeApp(opts)
  await b.registerPush(await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: reg }))
  set('push', true)
}
/** Telegram verlangt, dass sich das Gerät regelmäßig neu meldet: bei jedem Start. */
export async function renewPush(b: Backend) { if (pushActive()) await register(b) }

export async function notice(title: string, body: string, id?: number) {
  const reg = await navigator.serviceWorker.ready
  await reg.showNotification(title, { body, icon: 'icon-192.png', tag: id ? 'chat' + id : 'probe', data: { id } })
}
