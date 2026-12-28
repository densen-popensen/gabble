import './style.css'
import qrcode from 'qrcode-generator'
import { ic } from './icons'
import { Demo } from './demo'
import { player, playable, unlock, ding, record, type Rec } from './audio'
import { enablePush, renewPush, pushPossible, pushActive, notice } from './push'
import { get, set, clear, isDemo, shareWithWorker, type Saved } from './store'
import type { Backend, Chat, Msg } from './types'
declare const __V__: string

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const V = $('#view'), O = $('#over'), NET = $('#net')
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const COLORS = ['#a65300', '#00736a', '#7b2d8e', '#a3214f', '#22559c', '#4b6614']

let B: Backend
let saved = get<Saved[]>('chats', [])
let seen = get<Record<number, number>>('seen', {})
let last: Record<number, number> = {}
let cur: Saved | null = null
let screen = ''
let cleanup: (() => void) | null = null // beendet Kamera/Aufnahme beim Verlassen eines Bildschirms

type Acts = Record<string, (b: HTMLButtonElement) => void>
function show(name: string, html: string, acts: Acts) {
  cleanup?.(); cleanup = null; hush(); screen = name
  V.innerHTML = html
  V.onclick = (e) => { const b = (e.target as Element).closest<HTMLButtonElement>('[data-a]'); if (b && !b.disabled) acts[b.dataset.a!]?.(b) }
}
const top = (t: string) => `<button class="top" data-a="back">${ic('back')}Zurück</button><div class="who">${esc(t)}</div>`

// ---------- Übersicht ----------
const isNew = (c: Saved) => (last[c.id] ?? 0) > (seen[c.id] ?? 0)
function home() {
  cur = null
  show('home', `<div class="top" id="title">Übersicht</div><div class="main" id="list"></div>`, {
    open: (b) => openChat(Number(b.dataset.i)),
  })
  drawList()
  // Einrichtung für Angehörige: Überschrift drei Sekunden gedrückt halten
  let t = 0
  const h = $('#title')
  h.onpointerdown = () => { t = window.setTimeout(settings, 3000) }
  h.onpointerup = h.onpointerleave = h.onpointercancel = () => clearTimeout(t)
}
function drawList() {
  if (screen !== 'home') return
  $('#list').innerHTML = saved.map((c) => `<button class="row ${isNew(c) ? 'un' : ''}" data-a="open" data-i="${c.id}"><span class="av">${ic(c.group ? 'many' : 'one')}</span><b>${esc(c.name)}</b>${isNew(c) ? `<span class="new">${ic('mail')}Neu</span>` : ''}</button>`).join('')
}
let refreshing: Promise<void> | null = null
function refresh() {
  return refreshing ??= (async () => {
    try {
      for (const c of await B.chats(saved.map((x) => x.id))) last[c.id] = c.lastId
      drawList(); drawRest(); badge()
      if (screen === 'chat' && cur) await loadChat(cur)
    } finally { refreshing = null }
  })()
}
function badge() {
  const n = saved.filter(isNew).length
  const nav = navigator as Navigator & { setAppBadge?(n: number): Promise<void> }
  nav.setAppBadge?.(n).catch(() => {})
}
function markSeen(id: number, msg: number) {
  last[id] = Math.max(last[id] ?? 0, msg)
  if (msg > (seen[id] ?? 0)) { seen[id] = msg; set('seen', seen); badge(); return true }
}

// ---------- Unterhaltung ----------
let msgs: Msg[] = [], more = false
const blobs = new Map<string, Promise<string>>()
const url = (m: Msg, conv?: (b: Blob) => Promise<Blob>) => {
  const k = `${cur!.id}:${m.id}`
  let p = blobs.get(k)
  if (!p) {
    p = m.load!().then((b) => conv ? conv(b) : b).then((b) => URL.createObjectURL(b))
    p.catch(() => blobs.delete(k)); blobs.set(k, p)
    if (blobs.size > 120) { const [k0, p0] = blobs.entries().next().value!; blobs.delete(k0); p0.then(URL.revokeObjectURL, () => {}) }
  }
  return p
}
function openChat(id: number) {
  const c = saved.find((x) => x.id === id)
  if (!c) return home()
  cur = c; msgs = []; more = false
  show('chat', `${top(c.name)}<div class="main chat" id="ch"><div class="day">Wird geladen …</div></div><div class="bar"><button data-a="cam">${ic('cam')}Foto</button><button data-a="mic">${ic('mic')}Sprechen</button></div>`, {
    back: home, cam: camera, mic: voice, older,
    say: (b) => speak(b, byId(b).text),
    play: (b) => playMsg(b, byId(b)),
    pic: (b) => fullPhoto(byId(b)),
    vid: (b) => fullVideo(b, byId(b)),
  })
  loadChat(c).catch(() => { if (cur === c && !msgs.length && screen === 'chat') $('#ch').innerHTML = '<div class="day">Die Nachrichten konnten nicht geladen werden.</div>' })
}
const byId = (b: HTMLElement) => msgs.find((m) => m.id === Number(b.closest<HTMLElement>('.m')!.dataset.id))!
async function loadChat(c: Saved) {
  const r = await B.history(c.id)
  if (cur !== c || screen !== 'chat') return
  const first = r.msgs[0]?.id ?? 0
  const old = msgs.filter((m) => m.id < first)
  if (!old.length) more = r.more
  msgs = [...old, ...r.msgs]
  drawChat()
  const newest = r.msgs.at(-1)?.id ?? 0
  if (document.visibilityState === 'visible' && newest && markSeen(c.id, Math.max(newest, last[c.id] ?? 0))) B.read(c.id, newest).catch(() => {})
}
async function older(b: HTMLButtonElement) {
  b.disabled = true; b.textContent = 'Wird geladen …'
  const c = cur!
  try {
    const r = await B.history(c.id, msgs[0])
    if (cur !== c || screen !== 'chat') return
    const e = $('#ch'), h = e.scrollHeight - e.scrollTop
    more = r.more; msgs = [...r.msgs, ...msgs]; drawChat(true)
    e.scrollTop = e.scrollHeight - h
  } catch { b.disabled = false; b.textContent = 'Ältere Nachrichten' }
}
const dayName = (t: number) => {
  const d = new Date(t), n = new Date(), y = new Date(); y.setDate(n.getDate() - 1)
  return d.toDateString() === n.toDateString() ? 'Heute' : d.toDateString() === y.toDateString() ? 'Gestern'
    : d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
}
function body(m: Msg) {
  const text = m.text ? `<p>${esc(m.text)}</p>` : ''
  const read = m.text && !m.me && /\p{L}/u.test(m.text) ? `<button class="pill" data-a="say">${ic('ear')}<span>Vorlesen</span></button>` : ''
  const pic = `<button class="pic" data-a="pic" aria-label="Foto groß ansehen" style="aspect-ratio:${m.ratio || 1}"></button>`
  switch (m.kind) {
    case 'photo': return pic + text + read
    case 'sticker': return pic.replace('class="pic"', 'class="pic" disabled').replace('style="', 'style="background:none;width:12rem;')
    case 'voice': return `<button class="pill" data-a="play">${ic('play')}<span>Anhören ${mmss(m.dur ?? 0)}</span></button>` + text + read
    case 'video': return `<button class="pill" data-a="vid">${ic('play')}<span>Video ansehen</span></button>` + text + read
    case 'other': return '<p>Diese Nachricht kann hier nicht angezeigt werden.</p>' + text + read
  }
  return text + read
}
/** Nur Geändertes neu zeichnen, damit Vorlesen, Abspielen und Lesestelle erhalten bleiben. */
function drawChat(keep = false) {
  const e = $('#ch'), atEnd = !e.dataset.ready || e.scrollHeight - e.scrollTop - e.clientHeight < 120
  const have = new Map([...e.children].map((n) => [(n as HTMLElement).dataset.k, n as HTMLElement]))
  const want: [string, string, () => HTMLElement][] = []
  if (more) want.push(['older', '', () => { const b = document.createElement('button'); b.className = 'pill'; b.dataset.a = 'older'; b.style.cssText = 'align-self:center;margin-bottom:1rem'; b.textContent = 'Ältere Nachrichten'; return b }])
  let day = ''
  for (const m of msgs) {
    const d = dayName(m.at)
    if (d !== day) { day = d; want.push(['d' + d, '', () => { const n = document.createElement('div'); n.className = 'day'; n.textContent = d; return n }]) }
    want.push(['m' + m.id, m.kind + m.text, () => {
      const n = document.createElement('div')
      n.className = 'm' + (m.me ? ' me' : ''); n.dataset.id = String(m.id)
      n.innerHTML = (m.me ? '' : `<b style="color:${COLORS[Math.abs(m.whoId) % COLORS.length]}">${esc(m.who)}</b>`) + body(m) + `<time>${new Date(m.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</time>`
      const p = n.querySelector('.pic')
      if (p) url(m).then((u) => { const i = new Image(); i.alt = 'Foto'; i.src = u; p.replaceChildren(i) }, () => { p.textContent = 'Foto konnte nicht geladen werden' })
      return n
    }])
  }
  if (!want.length) want.push(['leer', '', () => { const n = document.createElement('div'); n.className = 'day'; n.textContent = 'Noch keine Nachrichten'; return n }])
  const nodes = want.map(([k, sig, make]) => {
    const o = have.get(k)
    if (o && o.dataset.sig === sig && !(o as HTMLButtonElement).disabled) return o
    const n = make(); n.dataset.k = k; n.dataset.sig = sig; return n
  })
  const keepSet = new Set(nodes)
  for (const n of [...e.children]) if (!keepSet.has(n as HTMLElement)) n.remove()
  nodes.forEach((n, i) => { if (e.children[i] !== n) e.insertBefore(n, e.children[i] ?? null) })
  e.dataset.ready = '1'
  if (atEnd && !keep) e.scrollTop = e.scrollHeight
}

// ---------- Ton ----------
let active: { b: HTMLElement; html: string } | null = null
function hush() {
  player.pause(); player.onended = player.ontimeupdate = player.onerror = null
  try { speechSynthesis.cancel() } catch { /* nicht vorhanden */ }
  if (active) { active.b.innerHTML = active.html; active.b.classList.remove('on'); active = null }
}
/** true, wenn der Knopf jetzt aktiv ist; ein zweites Tippen stoppt. */
function begin(b: HTMLElement, label: string) {
  const same = active?.b === b
  hush()
  if (same) return false
  active = { b, html: b.innerHTML }; b.classList.add('on'); b.innerHTML = ic('stop') + `<span>${label}</span>`
  if (!b.classList.contains('pill')) b.textContent = label
  return true
}
function speak(b: HTMLElement, text: string) {
  if (!begin(b, 'Stopp')) return
  const u = new SpeechSynthesisUtterance(text.replace(/https?:\/\/\S+/g, ' Link ').replace(/\p{Extended_Pictographic}/gu, ' '))
  u.lang = 'de-DE'; u.rate = 0.88
  const v = speechSynthesis.getVoices().filter((x) => x.lang.startsWith('de'))
  if (v.length) u.voice = v.find((x) => x.localService) ?? v[0]
  const me = active
  u.onend = u.onerror = () => { if (active === me) hush() }
  speechSynthesis.speak(u)
}
async function playUrl(b: HTMLElement, src: () => Promise<string>) {
  if (!begin(b, 'Wird geladen …')) return
  const me = active
  unlock()
  try {
    const u = await src()
    if (active !== me) return
    const label = (t: string) => { const s = b.querySelector('span'); if (s) s.textContent = t; else b.textContent = t }
    player.ontimeupdate = () => label('Stopp ' + mmss(player.currentTime))
    player.onended = hush
    player.src = u
    await player.play()
  } catch { if (active === me) { hush(); fail('Der Ton konnte nicht abgespielt werden.') } }
}
const playMsg = (b: HTMLElement, m: Msg) => playUrl(b, () => url(m, playable))

// ---------- Großansicht ----------
function over(cls: string, html: string) { O.className = cls; O.innerHTML = html; O.hidden = false }
function closeOver() { O.hidden = true; O.innerHTML = '' }
O.onclick = (e) => { if ((e.target as Element).closest('[data-close]')) closeOver() }
const CLOSE = '<button class="big" data-close>Schließen</button>'
function fail(t: string) { over('bad', `<p>${esc(t)}</p>${CLOSE}`) }
async function fullPhoto(m: Msg) { hush(); const u = await url(m).catch(() => ''); if (u) over('full', `<img src="${u}" alt="Foto">${CLOSE}`) }
async function fullVideo(b: HTMLButtonElement, m: Msg) {
  hush(); const s = b.querySelector('span')!; s.textContent = 'Wird geladen …'; b.disabled = true
  try { const u = await url(m); if (screen === 'chat') over('full', `<video src="${u}" controls playsinline autoplay></video>${CLOSE}`) }
  catch { fail('Das Video konnte nicht geladen werden.') }
  finally { s.textContent = 'Video ansehen'; b.disabled = false }
}

// ---------- Verschicken ----------
async function send(c: Saved, what: string, job: () => Promise<number>, again: () => void) {
  over('', '<p>Wird verschickt …</p>')
  const slow = window.setTimeout(() => { if (O.textContent === 'Wird verschickt …') { over('', `<p>Es dauert noch etwas. Gabble verschickt im Hintergrund weiter.</p>${CLOSE}`); openChat(c.id) } }, 20000)
  try {
    const id = await job()
    markSeen(c.id, id)
    if (cur === c) openChat(c.id)
    over('good', ic('ok') + `<p>${what} verschickt</p>`)
    setTimeout(() => { if (O.className === 'good') closeOver() }, 1800)
  } catch (e) {
    console.error(e)
    over('bad', `<p>Das hat leider nicht geklappt.</p><button class="big" id="again">Nochmal versuchen</button><button class="big soft" data-close>Zurück</button>`)
    $('#again').onclick = again
  } finally { clearTimeout(slow) }
}

// ---------- Foto ----------
const denied = (what: string) => `Gabble darf ${what} gerade nicht benutzen. Bitte „Erlauben“ antippen oder jemanden aus der Familie um Hilfe bitten.`
async function camera() {
  const c = cur!
  show('camera', `${top(c.name)}<div class="main cam"><video playsinline muted autoplay></video></div><div class="stack"><button class="big" data-a="shot" disabled>Foto machen</button></div>`, { back: () => openChat(c.id), shot })
  let stream: MediaStream | null = null, gone = false
  cleanup = () => { gone = true; stream?.getTracks().forEach((t) => t.stop()) }
  const v = $<HTMLVideoElement>('video')
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } } })
    if (gone) return stream.getTracks().forEach((t) => t.stop())
    v.srcObject = stream
    v.onplaying = () => { const b = V.querySelector<HTMLButtonElement>('[data-a=shot]'); if (b) b.disabled = false }
    await v.play()
  } catch (e) { if (!gone) { console.error(e); openChat(c.id); fail(denied('die Kamera')) } }
  function shot() {
    const k = Math.min(1, 1920 / Math.max(v.videoWidth, v.videoHeight)), cv = document.createElement('canvas')
    cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k)
    cv.getContext('2d')!.drawImage(v, 0, 0, cv.width, cv.height)
    cv.toBlob((b) => { if (b && !gone) preview(c, b) }, 'image/jpeg', 0.88)
  }
}
function preview(c: Saved, b: Blob) {
  const u = URL.createObjectURL(b)
  show('preview', `${top(c.name)}<div class="main cam"><img src="${u}" alt="Dein Foto"></div><div class="stack"><button class="big soft" data-a="again">Neues Foto</button><button class="big" data-a="send">Foto verschicken</button></div>`, { back: () => openChat(c.id), again: camera, send: go })
  cleanup = () => URL.revokeObjectURL(u)
  function go() { send(c, 'Foto', async () => B.sendPhoto(c.id, new Uint8Array(await b.arrayBuffer())), go) }
}

// ---------- Sprachnachricht ----------
const waveHtml = (w: number[], s: number) => `<div>${w.slice(-60).map((x) => `<i style="height:${5 + x * 40}px"></i>`).join('')}</div><span>${mmss(s)}</span>`
function voice() {
  const c = cur!
  show('voice', `${top(c.name)}<div class="main mid"><button class="disc" data-a="rec">Start${ic('mic')}</button><p>Zum Sprechen auf den blauen Kreis tippen</p></div>`, {
    back: () => openChat(c.id),
    rec: (b) => { b.disabled = true; recording(c) },
  })
}
async function recording(c: Saved) {
  let r: Rec
  try { r = await record() } catch (e) { console.error(e); if (screen === 'voice') { openChat(c.id); fail(denied('das Mikrofon')) } return }
  if (screen !== 'voice' || cur !== c) { r.stop(); return }
  const w: number[] = [], t0 = performance.now(), secs = () => (performance.now() - t0) / 1000
  let done = false
  show('rec', `${top(c.name)}<div class="main mid"><button class="disc rec" data-a="stop">Stopp${ic('mic')}</button><p>Sprich jetzt. Zum Beenden auf den roten Kreis tippen</p></div><div class="wave"></div>`, { back: () => openChat(c.id), stop })
  const box = $('.wave')
  const t = setInterval(() => { w.push(r.level()); box.innerHTML = waveHtml(w, secs()); if (secs() > 600) stop() }, 120)
  const hide = () => { if (document.hidden) stop() }
  document.addEventListener('visibilitychange', hide)
  const end = () => { clearInterval(t); document.removeEventListener('visibilitychange', hide) }
  cleanup = () => { end(); if (!done) { done = true; r.stop().catch(() => {}) } }
  async function stop() {
    if (done) return
    done = true; end()
    const s = Math.max(1, secs())
    try { review(c, await r.stop(), s, w) } catch (e) { console.error(e); openChat(c.id); fail('Die Aufnahme hat leider nicht geklappt.') }
  }
}
function review(c: Saved, ogg: Uint8Array, s: number, w: number[]) {
  show('review', `${top(c.name)}<div class="main mid"><p>Was möchtest du mit deiner Sprachnachricht tun?</p><button class="big del" data-a="del">Löschen</button><button class="big play" data-a="play">Anhören</button><button class="big" data-a="send">Verschicken</button></div><div class="wave">${waveHtml(w, s)}</div>`, {
    back: () => openChat(c.id), del: voice, send: go,
    play: (b) => playUrl(b, async () => { const u = URL.createObjectURL(await playable(new Blob([ogg as BlobPart]))); old && URL.revokeObjectURL(old); return old = u }),
  })
  let old = ''
  function go() {
    hush()
    const wave = Array.from({ length: Math.min(60, w.length) }, (_, i) => Math.round((w[Math.floor(i * w.length / Math.min(60, w.length))] ?? 0) * 31))
    send(c, 'Sprachnachricht', () => B.sendVoice(c.id, ogg, Math.round(s), wave), go)
  }
}

// ---------- Einrichtung (für Angehörige) ----------
const setup = (name: string, html: string, acts: Acts) => show(name, `<div class="top">Einrichtung</div><div class="main set">${html}</div>`, acts)
const isIos = /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true

function installHint() {
  setup('install', `<h2>Zuerst auf den Startbildschirm</h2><ol><li>In Safari auf das Teilen-Symbol tippen.</li><li>„Zum Home-Bildschirm“ wählen und „Hinzufügen“ tippen.</li><li>Gabble dort öffnen und weitermachen.</li></ol><p>Nur so funktionieren Vollbild und Mitteilungen. Die Anmeldung gilt jeweils nur an dem Ort, an dem sie gemacht wurde.</p><button class="big soft" data-a="go">Trotzdem hier weiter</button>`, { go: () => askKeys() })
}
function askKeys(err = '') {
  setup('keys', `<h2>Telegram-Zugang für Gabble</h2><p>Einmalig nötig: Auf <b>my.telegram.org</b> anmelden, „API development tools“ öffnen und eine App anlegen. Von dort zwei Werte eintragen. Sie bleiben auf diesem Gerät.</p><label>api_id<input id="aid" inputmode="numeric" autocomplete="off"></label><label>api_hash<input id="ahash" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="err">${esc(err)}</p><button class="big" data-a="go">Weiter</button>`, {
    go: () => {
      const id = Number($<HTMLInputElement>('#aid').value.trim()), hash = $<HTMLInputElement>('#ahash').value.trim()
      if (!id || !/^[0-9a-f]{32}$/i.test(hash)) { $('.err').textContent = 'Bitte prüfen: api_id ist eine Zahl, api_hash hat 32 Zeichen.'; return }
      set('keys', { id, hash }); location.reload()
    },
  })
}
const loginUi = {
  qr(u: string) {
    const q = qrcode(0, 'M'); q.addData(u); q.make()
    setup('qr', `<h2>Anmelden</h2><p>Auf einem Handy, auf dem das Konto schon in Telegram angemeldet ist:</p><ol><li>In Telegram zum <b>richtigen Konto</b> wechseln.</li><li>Einstellungen > Geräte > Desktop-Gerät verknüpfen.</li><li>Diesen Code scannen.</li></ol><div class="qr">${q.createSvgTag({ scalable: true })}</div>`, {})
  },
  password: (wrong: boolean) => new Promise<string>((ok) => {
    setup('pw', `<h2>Passwort</h2><p>Dieses Konto ist mit einem zusätzlichen Telegram-Passwort geschützt.</p><label>Telegram-Passwort<input id="pw" type="password" autocomplete="current-password"></label><p class="err">${wrong ? 'Das Passwort war falsch.' : ''}</p><button class="big" data-a="go">Weiter</button>`, {
      go: (b) => { b.disabled = true; ok($<HTMLInputElement>('#pw').value) },
    })
  }),
}
async function pick() {
  setup('pick', '<p>Unterhaltungen werden geladen …</p>', {})
  let all: Chat[]
  try { all = await B.allChats() } catch (e) { console.error(e); return setup('pick', '<p class="err">Die Unterhaltungen konnten nicht geladen werden.</p><button class="big" data-a="go">Nochmal</button>', { go: pick }) }
  const on = new Set(saved.map((c) => c.id))
  all.sort((a, b) => Number(on.has(b.id)) - Number(on.has(a.id)))
  setup('pick', `<h2>Wer soll erscheinen?</h2><p>Nur angehakte Unterhaltungen sind sichtbar. Die Reihenfolge des Antippens ist die Reihenfolge in der Übersicht und bleibt immer gleich.</p>${all.map((c) => `<label class="pick"><input type="checkbox" value="${c.id}" ${on.has(c.id) ? 'checked' : ''}>${esc(c.name)}${c.group ? ' (Gruppe)' : ''}</label>`).join('') || '<p>Dieses Konto hat noch keine Unterhaltungen.</p>'}<p></p><button class="big" data-a="go">Fertig</button>`, {
    go: () => {
      if (!order.length) return fail('Bitte mindestens eine Unterhaltung anhaken.')
      const before = new Set(saved.map((c) => c.id))
      saved = order.map((id) => { const c = all.find((x) => x.id === id)!; if (!before.has(id)) seen[id] = c.lastId; last[id] = c.lastId; return { id, name: c.name, group: c.group } })
      set('chats', saved); set('seen', seen); shareWithWorker(order)
      settings()
    },
  })
  let order = saved.map((c) => c.id).filter((id) => all.some((c) => c.id === id))
  V.onchange = (e) => { const i = e.target as HTMLInputElement; if (i.type !== 'checkbox') return; const id = Number(i.value); order = order.filter((x) => x !== id); if (i.checked) order.push(id) }
}
function settings(note = '') {
  const p = !pushPossible() ? 'hier nicht möglich' : pushActive() ? 'eingeschaltet' : 'ausgeschaltet'
  setup('settings', `<h2>Fast fertig</h2><p>Hierher zurück: in der Übersicht drei Sekunden auf das Wort „Übersicht“ drücken.</p><p class="err">${esc(note)}</p>
<button class="big" data-a="home">Zur Übersicht</button><button class="big soft" data-a="pick">Unterhaltungen auswählen</button><p>Mitteilungen: <b>${p}</b></p>${pushPossible() ? '<button class="big soft" data-a="push">Mitteilungen einschalten</button><button class="big soft" data-a="test">Probe-Mitteilung</button>' : ''}<p>Dauerbetrieb: <b>${kiosk() ? 'ein' : 'aus'}</b>. Für ein Tablet, das am Ladekabel steht und nur Gabble zeigt.</p><button class="big soft" data-a="kiosk">Dauerbetrieb ${kiosk() ? 'ausschalten' : 'einschalten'}</button><button class="big soft" data-a="out">Abmelden</button><p>Stand: ${__V__.slice(0, 16).replace('T', ' ')}</p>`, {
    home, pick,
    kiosk: () => { set('kiosk', !kiosk()); stayAwake(); settings() },
    push: () => { enablePush(B).then(() => settings('Mitteilungen sind eingeschaltet.'), (e) => { console.error(e); settings('Nicht geklappt: ' + (e?.message ?? e)) }) },
    test: () => { notice('Gabble', 'So sieht eine Mitteilung aus.').catch((e) => settings('Nicht geklappt: ' + (e?.message ?? e))) },
    out: (b) => {
      if (b.dataset.sure) { B.logout().catch(() => {}).finally(() => { clear(); location.reload() }) }
      else { b.dataset.sure = '1'; b.textContent = 'Wirklich abmelden?'; b.className = 'big del' }
    },
  })
}

// ---------- Schutz vor Vertippen ----------
function protect() {
  // Zurück-Taste und Wischgeste: wie „Zurück“ in Gabble, statt die App zu verlassen
  // Zehn Schritte Vorrat, weil Chrome nur Einträge zählt, die beim Tippen entstanden sind. Jedes Tippen füllt auf.
  let depth = 0
  addEventListener('popstate', (e) => {
    depth = (e.state as { g?: number } | null)?.g ?? 0
    if (!O.hidden) O.querySelector<HTMLElement>('[data-close]')?.click()
    else V.querySelector<HTMLElement>('[data-a=back]')?.click()
  })
  addEventListener('click', (e) => {
    if (e.isTrusted) while (depth < 10) history.pushState({ g: ++depth }, '')
    // Android: Leisten ausblenden, auch wieder nach versehentlichem Hereinwischen. Das iPad zeigt die App schon ohne Leisten.
    if (standalone && !isIos && !document.fullscreenElement && !matchMedia('(display-mode: fullscreen)').matches)
      document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {})
  }, true)
  // Kein Kontextmenü, kein Zoomen mit zwei Fingern
  addEventListener('contextmenu', (e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault() })
  addEventListener('gesturestart', (e) => e.preventDefault())
}

// ---------- Dauerbetrieb: Bildschirm bleibt an, Ruhebild mit Uhr, große Anzeige bei neuer Nachricht ----------
const REST = $('#rest')
const kiosk = () => get('kiosk', false)
const night = (h = new Date().getHours()) => h >= 21 || h < 8
let touched = Date.now(), rung = 0, rungAt = 0, versionAt = Date.now()
let lock: WakeLockSentinel | null = null
async function stayAwake() {
  if (kiosk() && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen').catch(() => null) ?? null
  if (!kiosk() && lock) { lock.release().catch(() => {}); lock = null }
}
function drawRest() {
  if (REST.hidden) return
  const n = saved.filter(isNew), d = new Date()
  const cls = n.length ? 'fresh' : night() ? 'night' : ''
  const html = n.length
    ? `${ic('mail')}<p>Neue Nachricht von</p><strong>${n.map((c) => esc(c.name)).join('<br>')}</strong><span class="big">Ansehen</span>`
    : `<time>${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</time><p>${d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</p>`
  if (REST.className !== cls) REST.className = cls
  if (REST.dataset.h !== html) { REST.dataset.h = html; REST.innerHTML = html }
}
function rest() {
  if (screen !== 'home') home()
  closeOver(); rung = 0; rungAt = Date.now(); REST.hidden = false; drawRest()
}
REST.onclick = () => {
  REST.hidden = true
  const n = saved.filter(isNew)
  if (n.length === 1) openChat(n[0].id)
}
function kioskTick() {
  stayAwake()
  if (!kiosk() || document.hidden) return
  const busy = active || O.querySelector('video') || O.className === '' && !O.hidden
  if (REST.hidden && !busy && ['home', 'chat', 'camera', 'preview', 'voice', 'review'].includes(screen) && Date.now() - touched > 180000) rest()
  if (REST.hidden) return
  drawRest()
  if (!saved.some(isNew)) rung = 0
  // Tagsüber alle zwei Minuten erinnern, höchstens fünfmal
  else if (!night() && rung < 5 && Date.now() - rungAt > 120000) { rung++; rungAt = Date.now(); ding() }
  if (Date.now() - versionAt > 3600e3) {
    versionAt = Date.now()
    fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => { if (v.v !== __V__ && !REST.hidden) location.reload() }).catch(() => {})
  }
}
addEventListener('pointerdown', () => { touched = Date.now() }, true)

// ---------- Frisch bleiben ----------
const loaded = Date.now()
let hiddenAt = 0
const within = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('Zeit abgelaufen')), ms))])
async function wake() {
  if (document.hidden) { hiddenAt = Date.now(); return }
  const idle = screen === 'home' || screen === 'chat'
  if (!idle) return
  // Nach längerer Pause kappt das iPad die Verbindung still. Antwortet Telegram nicht, einmal sauber neu laden.
  try { await within(B.ping(), 8000); await refresh() } catch {
    if (navigator.onLine && (screen === 'home' || screen === 'chat') && Date.now() - get('reload', 0) > 60000) { set('reload', Date.now()); reload() }
    return
  }
  if (hiddenAt && Date.now() - loaded > 3600e3 && screen === 'home') {
    const v = await fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => null)
    if (v && v.v !== __V__ && screen === 'home') reload()
  }
}
function reload() { if (cur) location.hash = 'chat' + cur.id; location.reload() }
function fromHash() {
  const id = Number(/^#chat(-?\d+)$/.exec(location.hash)?.[1] ?? 0)
  history.replaceState(null, '', location.pathname + location.search)
  if (id && saved.some((c) => c.id === id)) openChat(id); else home()
}

async function boot() {
  protect()
  navigator.storage?.persist?.().catch(() => {})
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register('sw.js').catch(console.error)
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.open && (screen === 'home' || screen === 'chat')) openChat(e.data.open) })
  }
  if (isDemo) B = new Demo()
  else {
    let k = get<{ id: number; hash: string } | null>('keys', null)
    if (!k) { const f = await fetch('config.json').then((r) => r.json()).catch(() => null); if (f?.apiId) k = { id: f.apiId, hash: f.apiHash } }
    if (isIos && !standalone && !get('in', false) && !k) return installHint()
    if (!k) return askKeys()
    const { Telegram } = await import('./telegram')
    B = new Telegram(k.id, k.hash)
  }
  let netTimer = 0
  B.on((e) => {
    if (e.type === 'net') { clearTimeout(netTimer); if (e.ok) NET.hidden = true; else netTimer = window.setTimeout(() => { NET.hidden = false }, 5000); return }
    if (e.type === 'chat' && !saved.some((c) => c.id === e.chat)) return
    if (e.type === 'chat' && e.incoming && !(kiosk() && night()) && !['rec', 'voice', 'review'].includes(screen)) ding()
    // App läuft, liegt aber im Hintergrund: Mitteilung direkt anzeigen
    if (e.type === 'chat' && e.incoming && document.hidden && pushPossible() && Notification.permission === 'granted') {
      const c = saved.find((x) => x.id === e.chat)!, m = e.msg
      const what = m?.text || { photo: 'hat ein Foto geschickt', voice: 'hat eine Sprachnachricht geschickt', video: 'hat ein Video geschickt', sticker: 'hat einen Sticker geschickt', text: '', other: '' }[m?.kind ?? 'other'] || 'Neue Nachricht'
      notice(c.name, c.group && m ? `${m.who}: ${what}` : what, c.id).catch(() => {})
    }
    refresh().catch(() => {})
  })
  const was = get('in', false)
  const ui = was ? {
    // Anmeldung wurde aufgehoben: Oma nicht mit einem QR-Code allein lassen
    qr(u: string) { if (screen !== 'qr') setup('lost', '<h2>Gabble muss neu verbunden werden</h2><p>Bitte sag jemandem aus der Familie Bescheid.</p><button class="big soft" data-a="go">Neu verbinden</button>', { go: () => loginUi.qr(u) }); else loginUi.qr(u) },
    password: loginUi.password,
  } : loginUi
  if (was && saved.length) fromHash() // sofort bedienbar, Nachrichten laden nach
  else setup('wait', '<p>Verbindung wird aufgebaut …</p>', {})
  setTimeout(() => { if (screen === 'wait') setup('wait', '<p>Telegram ist noch nicht erreichbar. Bitte WLAN prüfen. Gabble versucht es weiter …</p><button class="big soft" data-a="go">Neu starten</button>', { go: () => location.reload() }) }, 15000)
  try { await B.start(ui) } catch (e) {
    console.error(e)
    const m = String((e as Error)?.message ?? e)
    if (/API_ID/.test(m)) { set('keys', null); return askKeys('Telegram kennt diese api_id oder diesen api_hash nicht.') }
    return setup('error', `<h2>Anmeldung nicht möglich</h2><p class="err">${esc(m)}</p><button class="big" data-a="go">Nochmal versuchen</button>`, { go: () => location.reload() })
  }
  set('in', true)
  if (!saved.length) await pick()
  else {
    if (screen === 'wait' || screen === 'qr' || screen === 'lost' || screen === 'pw') home()
    shareWithWorker(saved.map((c) => c.id))
    await refresh().catch(() => {})
  }
  renewPush(B).catch(console.error)
  document.addEventListener('visibilitychange', wake)
  document.addEventListener('visibilitychange', stayAwake)
  stayAwake(); setInterval(kioskTick, 5000)
  addEventListener('online', wake)
  setInterval(() => { if (!document.hidden && (screen === 'home' || screen === 'chat')) refresh().catch(() => {}) }, 30000)
}
boot()
