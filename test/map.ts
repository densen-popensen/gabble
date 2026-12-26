import { Telegram } from '../src/telegram.ts'
import { Message, PeersIndex, Long } from '@mtcute/core'
const px = new PeersIndex()
px.users.set(5, { _: 'user', id: 5, firstName: 'Anna', accessHash: Long.ZERO } as any)
const doc = (mime: string, attributes: any[]) => ({ _: 'messageMediaDocument', document: { _: 'document', id: Long.ONE, accessHash: Long.ONE, fileReference: new Uint8Array(), date: 1, mimeType: mime, size: 10, dcId: 2, attributes } })
const t = (media?: any, message = '') => { const r = Telegram.prototype.msg.call({ c: {} } as any, new Message({ _: 'message', id: 7, peerId: { _: 'peerUser', userId: 5 }, fromId: { _: 'peerUser', userId: 5 }, date: 1700000000, message, media } as any, px)); return `${r.kind}|${r.who}|${r.text}|${r.dur ?? ''}|${!!r.load}` }
console.log(t(undefined, 'Hallo'), t(doc('audio/ogg', [{ _: 'documentAttributeAudio', voice: true, duration: 4 }])), t(doc('video/mp4', [{ _: 'documentAttributeVideo', w: 1, h: 1, duration: 9 }])),
 t({ _: 'messageMediaPhoto', photo: { _: 'photo', id: Long.ONE, accessHash: Long.ONE, fileReference: new Uint8Array(), date: 1, dcId: 2, sizes: [{ _: 'photoSize', type: 'y', w: 1280, h: 960, size: 9 }] } }, 'Garten'),
 t({ _: 'messageMediaGeo', geo: { _: 'geoPoint', lat: 1, long: 1, accessHash: Long.ONE } }), t(doc('application/pdf', [{ _: 'documentAttributeFilename', fileName: 'a.pdf' }])), t(doc('image/webp', [{ _: 'documentAttributeImageSize', w: 512, h: 512 }, { _: 'documentAttributeSticker', alt: '😀', stickerset: { _: 'inputStickerSetEmpty' } }])))
