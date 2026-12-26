// @ts-expect-error Paket bringt keine Typen mit
import Recorder from 'opus-recorder'
import encoderPath from 'opus-recorder/dist/encoderWorker.min.js?url'

/** Ein einziges Audio-Element: iPadOS erlaubt spätere Wiedergabe nur, wenn es einmal beim Tippen gestartet wurde. */
export const player = new Audio()

export function wav(ch: Float32Array, rate: number): Blob {
  const b = new DataView(new ArrayBuffer(44 + ch.length * 2))
  const s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)) }
  s(0, 'RIFF'); b.setUint32(4, 36 + ch.length * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true)
  b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true)
  b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, ch.length * 2, true)
  for (let i = 0; i < ch.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, ch[i])) * 32767, true)
  return new Blob([b.buffer], { type: 'audio/wav' })
}
const silence = URL.createObjectURL(wav(new Float32Array(800), 8000))
export function unlock() { player.src = silence; player.play().catch(() => {}) }

const bell = (() => {
  const r = 22050, a = new Float32Array(r * 0.9)
  for (let i = 0; i < a.length; i++) { const t = i / r; a[i] = 0.35 * Math.exp(-5 * t) * (Math.sin(5529 * t) + (t > 0.16 ? Math.sin(4147 * t) : 0)) }
  return URL.createObjectURL(wav(a, r))
})()
export function ding() { if (player.paused) { player.src = bell; player.play().catch(() => {}) } }

/** Telegram-Sprachnachrichten sind Ogg/Opus; das spielen ältere iPads nicht ab, daher Umwandlung in WAV. */
export async function playable(blob: Blob): Promise<Blob> {
  const u8 = new Uint8Array(await blob.arrayBuffer())
  if (String.fromCharCode(...u8.subarray(0, 4)) !== 'OggS') return blob
  const { OggOpusDecoder } = await import('ogg-opus-decoder')
  const d = new OggOpusDecoder()
  await d.ready
  try {
    const { channelData, samplesDecoded, sampleRate } = await d.decodeFile(u8)
    return wav(channelData[0].subarray(0, samplesDecoded), sampleRate)
  } finally { d.free() }
}

export interface Rec { level(): number; stop(): Promise<Uint8Array> }
export async function record(): Promise<Rec> {
  const ctx = new AudioContext() // muss direkt beim Tippen entstehen
  let stream: MediaStream | undefined
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } })
    await ctx.resume()
    const src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser()
    an.fftSize = 1024; src.connect(an)
    const buf = new Uint8Array(an.fftSize)
    const r = new Recorder({ encoderPath, sourceNode: src, numberOfChannels: 1, encoderSampleRate: 48000, encoderApplication: 2048, encoderBitRate: 32000 })
    const data = new Promise<Uint8Array>((ok) => { r.ondataavailable = ok })
    await r.start()
    return {
      level() { an.getByteTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x - 128)); return Math.min(1, m / 90) },
      async stop() { await r.stop(); const d = await data; stream!.getTracks().forEach((t) => t.stop()); ctx.close(); return d },
    }
  } catch (e) { stream?.getTracks().forEach((t) => t.stop()); ctx.close(); throw e }
}
