/** Alles, was die Oberfläche von einem Nachrichtendienst braucht. Neue Dienste implementieren nur Backend. */
export interface Chat { id: number; name: string; group: boolean; lastId: number }
export interface Msg {
  id: number; me: boolean; who: string; whoId: number; at: number
  kind: 'text' | 'photo' | 'voice' | 'video' | 'sticker' | 'other'
  chat?: number
  text: string; dur?: number; ratio?: number
  load?: () => Promise<Blob>
}
export type Ev = { type: 'chat'; chat: number; incoming: boolean; msg?: Msg } | { type: 'refresh' } | { type: 'net'; ok: boolean }
export interface LoginUi {
  qr(url: string): void
  password(wrong: boolean): Promise<string>
}
export interface Backend {
  start(ui: LoginUi): Promise<void>
  allChats(): Promise<Chat[]>
  chats(ids: number[]): Promise<Chat[]>
  history(chat: number, before?: Msg): Promise<{ msgs: Msg[]; more: boolean }>
  /** Nur Fotos einer Unterhaltung, neueste zuerst */
  photos(chat: number, beforeId?: number): Promise<{ msgs: Msg[]; more: boolean }>
  /** Profilbild oder null */
  avatar(chat: number): Promise<Blob | null>
  read(chat: number, maxId: number): Promise<void>
  sendPhoto(chat: number, jpg: Uint8Array): Promise<number>
  sendVoice(chat: number, ogg: Uint8Array, dur: number, wave: number[]): Promise<number>
  ping(): Promise<void>
  registerPush(token: string): Promise<void>
  logout(): Promise<void>
  on(cb: (e: Ev) => void): void
}
