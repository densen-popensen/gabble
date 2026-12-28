import type { Backend, Chat, Ev, Msg } from './types'
/** Übungsmodus (?demo): echte Kamera und echtes Mikrofon, aber es wird nichts verschickt. */
const file = (p: string) => async () => (await fetch(p)).blob()
export class Demo implements Backend {
  private cb: (e: Ev) => void = () => {}
  private n = 100
  private d: { c: Chat; m: Msg[] }[] = []
  constructor() {
    const h = 3600e3, t = Date.now()
    const add = (id: number, name: string, group: boolean, m: Partial<Msg>[]) => {
      const msgs = m.map((x) => ({ id: this.n++, me: false, who: 'Anna', whoId: 2, at: t - h, kind: 'text', text: '', ...x }) as Msg)
      this.d.push({ c: { id, name, group, lastId: msgs.at(-1)!.id }, m: msgs })
    }
    add(-1, 'Familie', true, [
      { who: 'Peter', whoId: 3, text: 'Da sind die Bienen schon fleißig.', at: t - 30 * h },
      { who: 'Peter', whoId: 3, kind: 'photo', ratio: 0.81, load: file('demo/foto.jpg'), at: t - 30 * h },
      { text: 'Oh, wie schön! 😊' }])
    add(2, 'Anna', false, [{ kind: 'voice', dur: 3, load: file('demo/sprache.ogg') }])
    add(3, 'Peter', false, [{ who: 'Peter', whoId: 3, kind: 'photo', ratio: 1.33, text: 'Der Garten im Frühling', load: file('demo/foto2.jpg'), at: t - 5 * h }, { who: 'Peter', whoId: 3, text: 'Ich bringe dir morgen die Einkäufe vorbei.' }])
  }
  private at(id: number) { return this.d.find((x) => x.c.id === id)! }
  on(cb: (e: Ev) => void) { this.cb = cb }
  async start() {}
  async allChats() { return this.d.map((x) => ({ ...x.c })) }
  async chats(ids: number[]) { return this.d.filter((x) => ids.includes(x.c.id)).map((x) => ({ ...x.c })) }
  async history(id: number, before?: Msg) { return { msgs: before ? [] : [...this.at(id).m], more: false } }
  async photos(id: number, before?: number) {
    return { msgs: this.at(id).m.filter((m) => m.kind === 'photo' && (!before || m.id < before)).reverse(), more: false }
  }
  async avatar(id: number) { return id === 2 ? null : (await fetch('demo/foto2.jpg')).blob() }
  async read() {}
  private push(id: number, m: Partial<Msg>) {
    const x = this.at(id)
    const msg = { id: this.n++, me: false, who: 'Anna', whoId: 2, at: Date.now(), kind: 'text', text: '', ...m } as Msg
    x.m.push(msg); x.c.lastId = msg.id
    return msg.id
  }
  private answer(id: number, text: string) {
    setTimeout(() => { this.push(id, id === 3 ? { text, who: 'Peter', whoId: 3 } : { text }); this.cb({ type: 'chat', chat: id, incoming: true }) }, 5000)
  }
  async sendPhoto(id: number, b: Uint8Array) {
    await new Promise((r) => setTimeout(r, 600)); this.answer(id, 'Was für ein schönes Foto, Oma!')
    return this.push(id, { me: true, kind: 'photo', load: async () => new Blob([b as BlobPart], { type: 'image/jpeg' }) })
  }
  async sendVoice(id: number, b: Uint8Array, dur: number) {
    await new Promise((r) => setTimeout(r, 600)); this.answer(id, 'Schön, deine Stimme zu hören!')
    return this.push(id, { me: true, kind: 'voice', dur, load: async () => new Blob([b as BlobPart], { type: 'audio/ogg' }) })
  }
  async ping() {}
  async registerPush() {}
  async logout() {}
}
