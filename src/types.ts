/** Alles, was die Oberfläche von einem Nachrichtendienst braucht. Neue Dienste implementieren nur Backend. */
export interface Chat { id: number; name: string; group: boolean; lastId: number }
export interface Msg {
  id: number; me: boolean; who: string; whoId: number; at: number
  kind: 'text' | 'photo' | 'voice' | 'video' | 'sticker' | 'other'
  text: string; dur?: number; ratio?: number
  load?: () => Promise<Blob>
}
export type Ev = { type: 'chat'; chat: number; incoming: boolean } | { type: 'refresh' } | { type: 'net'; ok: boolean }
export interface LoginUi {
  qr(url: string): void
  password(wrong: boolean): Promise<string>
}
export interface Backend {
  start(ui: LoginUi): Promise<void>
  allChats(): Promise<Chat[]>
  chats(ids: number[]): Promise<Chat[]>
  history(chat: number, before?: Msg): Promise<{ msgs: Msg[]; more: boolean }>
  read(chat: number, maxId: number): Promise<void>
  sendPhoto(chat: number, jpg: Uint8Array): Promise<number>
  sendVoice(chat: number, ogg: Uint8Array, dur: number, wave: number[]): Promise<number>
  ping(): Promise<void>
  registerPush(sub: PushSubscriptionJSON): Promise<void>
  logout(): Promise<void>
  on(cb: (e: Ev) => void): void
}
