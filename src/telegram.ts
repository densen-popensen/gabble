import { TelegramClient } from '@mtcute/web'
import { InputMedia, type Message, type Peer, type Dialog } from '@mtcute/core'
import type { Backend, Chat, Ev, LoginUi, Msg } from './types'

const asBlob = (b: Uint8Array, type: string) => new Blob([b as BlobPart], { type })

export class Telegram implements Backend {
  private c: TelegramClient
  private cb: (e: Ev) => void = () => {}

  constructor(apiId: number, apiHash: string) {
    this.c = new TelegramClient({
      apiId, apiHash, storage: 'gabble',
      updates: { catchUp: true },
      initConnectionOptions: { deviceModel: 'Gabble', appVersion: '2.0', systemLangCode: 'de', langCode: 'de' },
    })
    const upd = (incoming: boolean) => (m: Message) =>
      this.cb({ type: 'chat', chat: m.chat.id, incoming: incoming && !m.isOutgoing, msg: this.msg(m) })
    this.c.onNewMessage.add(upd(true))
    this.c.onEditMessage.add(upd(false))
    this.c.onDeleteMessage.add(() => this.cb({ type: 'refresh' }))
    this.c.onConnectionState.add((s) => this.cb({ type: 'net', ok: s !== 'offline' && s !== 'connecting' }))
  }

  on(cb: (e: Ev) => void) { this.cb = cb }

  async start(ui: LoginUi) {
    let wrong = false
    await this.c.start({
      qrCodeHandler: (url) => ui.qr(url),
      password: () => { const w = wrong; wrong = false; return ui.password(w) },
      invalidCodeCallback: () => { wrong = true },
    })
  }

  private peers = new Map<number, Peer>()

  private chat(d: Dialog): Chat {
    const p: Peer = d.peer
    this.peers.set(p.id, p)
    return { id: p.id, name: p.displayName, group: p.type === 'chat', lastId: d.lastMessage?.id ?? 0 }
  }

  async allChats() {
    const out: Chat[] = []
    for await (const d of this.c.iterDialogs({ limit: 100 })) {
      // 777000 ist Telegram selbst (Anmeldecodes), Kanäle sind Nachrichtenquellen
      if (d.peer.id === 777000) continue
      if (d.peer.type === 'chat' && d.peer.chatType === 'channel') continue
      out.push(this.chat(d))
    }
    return out
  }

  async chats(ids: number[]) {
    if (!ids.length) return []
    return (await this.c.getPeerDialogs(ids)).filter((d): d is Dialog => !!d).map((d) => this.chat(d))
  }

  async history(chat: number, before?: Msg) {
    const limit = 25
    const r = await this.c.getHistory(chat, { limit, offset: before && { id: before.id, date: Math.floor(before.at / 1000) } })
    return { msgs: [...r].filter((m) => !m.isService).map((m) => this.msg(m)).reverse(), more: r.length >= limit }
  }

  async photos(chat: number, beforeId?: number) {
    const limit = 20
    const r = await this.c.searchMessages({ chatId: chat, filter: { _: 'inputMessagesFilterPhotos' }, limit, offset: beforeId })
    return { msgs: [...r].map((m) => this.msg(m)).filter((m) => m.kind === 'photo' && (!beforeId || m.id < beforeId)), more: r.length >= limit }
  }

  async avatar(chat: number) {
    const p = this.peers.get(chat)?.photo
    return p ? asBlob(await this.c.downloadAsBuffer(p.big), 'image/jpeg') : null
  }

  /** Nachrichten in das einfache Format der Oberfläche übersetzen */
  msg(m: Message): Msg {
    const base = { id: m.id, me: m.isOutgoing, who: m.sender.displayName, whoId: m.sender.id, at: m.date.getTime(), text: m.text }
    const d = m.media
    const dl = (loc: Parameters<TelegramClient['downloadAsBuffer']>[0], type: string) =>
      async () => asBlob(await this.c.downloadAsBuffer(loc), type)
    switch (d?.type) {
      case undefined: return { ...base, kind: 'text' }
      case 'webpage': return { ...base, kind: 'text' }
      case 'photo': return { ...base, kind: 'photo', ratio: d.width / d.height, load: dl(d.getThumbnail('y') ?? d.getThumbnail('x') ?? d, 'image/jpeg') }
      case 'voice': return { ...base, kind: 'voice', dur: d.duration, load: dl(d, d.mimeType) }
      case 'audio': return { ...base, kind: 'voice', dur: d.duration, load: dl(d, d.mimeType) }
      case 'video': return { ...base, kind: 'video', dur: d.duration, load: dl(d, d.mimeType) }
      case 'sticker': return d.sourceType === 'static'
        ? { ...base, kind: 'sticker', text: '', ratio: d.width / d.height, load: dl(d, 'image/webp') }
        : { ...base, kind: 'text', text: d.emoji }
      case 'document': if (d.mimeType.startsWith('image/'))
        return { ...base, kind: 'photo', load: dl(d, d.mimeType) }
    }
    return { ...base, kind: 'other' }
  }

  read(chat: number, maxId: number) { return this.c.readHistory(chat, { maxId }) }

  async sendPhoto(chat: number, jpg: Uint8Array) {
    return (await this.c.sendMedia(chat, InputMedia.photo(jpg, { fileName: 'foto.jpg', fileMime: 'image/jpeg' }))).id
  }

  async sendVoice(chat: number, ogg: Uint8Array, dur: number, wave: number[]) {
    return (await this.c.sendMedia(chat, InputMedia.voice(ogg, { duration: dur, waveform: wave, fileName: 'sprache.ogg', fileMime: 'audio/ogg' }))).id
  }

  async ping() { await this.c.call({ _: 'updates.getState' }) }

  async registerPush(token: string) {
    // Typ 2 = Firebase
    await this.c.call({ _: 'account.registerDevice', noMuted: true, tokenType: 2, token, appSandbox: false, secret: new Uint8Array(0), otherUids: [] })
  }

  async logout() { await this.c.logOut() }
}
