import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path'
const r=createRequire('/opt/node-tools/');let pw;try{pw=r('playwright')}catch{pw=r('playwright-core')}
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.png':'image/png','.jpg':'image/jpeg','.ogg':'audio/ogg','.json':'application/json','.webmanifest':'application/manifest+json'}
const srv=http.createServer((q,s)=>{let p=new URL(q.url,'http://x').pathname.replace(/^\/gabble/,'');if(p=='/')p='/index.html';const f='dist'+p;if(!fs.existsSync(f)){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});s.end(fs.readFileSync(f))}).listen(8123)
const b=await pw.chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']})
const cx=await b.newContext({viewport:{width:820,height:1180},permissions:['camera','microphone']});const p=await cx.newPage();const err=[];p.on('pageerror',e=>err.push('PE '+e.message));p.on('console',m=>m.type()=='error'&&err.push('C '+m.text()))
let n=0;const s=()=>p.screenshot({path:`test/s${n++}.png`});const c=t=>p.locator('button',{hasText:t}).first().click();const ok=(l,v)=>console.log(v?'OK  ':'FEHLER',l)
const U='http://localhost:8123/gabble/'
await p.goto(U+'?demo');await p.waitForSelector('.pick');await s()
for(const x of ['Anna','Familie','Peter'])await p.locator('label.pick',{hasText:x}).first().click()
await c('Fertig');await p.waitForSelector('text=Zur Übersicht');await s();await c('Zur Übersicht');
ok('Reihenfolge bleibt wie angetippt',(await p.locator('.row b').allTextContents()).join()=='Anna,Familie,Peter')
await c('Familie');await p.waitForSelector('.pic img');await p.waitForTimeout(400);await s()
await p.locator('.pic').click();ok('Foto groß',await p.locator('#over.full img').isVisible());await c('Schließen')
await c('Foto');await p.waitForSelector('[data-a=shot]:not([disabled])');await s();await c('Foto machen');await p.waitForSelector('[data-a=send]');await s();await c('Foto verschicken')
await p.waitForSelector('#over.good');await s();await p.waitForTimeout(2200);ok('Foto im Verlauf',await p.locator('.m.me .pic img').count()==1)
await c('Zurück');await p.waitForTimeout(4000);ok('Antwort erscheint live als Neu',await p.locator('.row.un',{hasText:'Familie'}).count()==1);await s()
await c('Anna');await p.waitForSelector('[data-a=play]');await p.locator('[data-a=play]').click();await p.waitForFunction(()=>/Stopp 00:0[1-3]/.test(document.body.textContent),null,{timeout:8000});ok('Opus-Sprachnachricht wird abgespielt',true)
await c('Sprechen');await c('Start');await p.waitForSelector('.disc.rec');await p.waitForTimeout(3000);await s();await c('Stopp');await p.waitForSelector('[data-a=del]');await s()
await c('Anhören');await p.waitForFunction(()=>/Stopp 00:0[1-3]/.test(document.body.textContent),null,{timeout:8000});ok('Eigene Aufnahme anhören',true)
await c('Verschicken');await p.waitForSelector('#over.good');await p.waitForTimeout(6500);ok('Aufnahme im Verlauf, Antwort live im offenen Chat',await p.locator('.m.me [data-a=play]').count()==1&&await p.locator('.m',{hasText:'deine Stimme'}).count()==1);await s()
await p.reload();await p.waitForSelector('.row');ok('Nach Neustart direkt Übersicht',true)
for(let i=0;i<5;i++)await p.locator('#title').click();ok('Fünfmal reicht nicht',await p.locator('.row').count()>0);await p.locator('#title').click();ok('Einrichtung über sechsmal Tippen',await p.locator('text=Unterhaltungen auswählen').count()==1)
ok('Service Worker aktiv',await p.evaluate(async()=>!!(await navigator.serviceWorker.ready).active))
await p.waitForTimeout(500);await cx.setOffline(true);await p.reload();await p.waitForSelector('.row');ok('Startet ohne Internet',true);await cx.setOffline(false)
await cx.clearPermissions();await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(new Error('NotAllowedError'))});await c('Peter');await c('Foto');await p.waitForSelector('#over.bad');ok('Verständliche Meldung ohne Kamerafreigabe',true)
const e1=[...err];err.length=0
const cx2=await b.newContext({viewport:{width:820,height:1180}});const q=await cx2.newPage();q.on('pageerror',e=>err.push('PE '+e.message));q.on('console',m=>m.type()=='error'&&err.push('C '+m.text()));await q.goto(U);await q.waitForSelector('#aid');await q.fill('#aid','12345');await q.fill('#ahash','a'.repeat(32));await q.locator('button',{hasText:'Weiter'}).click();await q.waitForTimeout(6000);await q.screenshot({path:'test/tg.png'});console.log('Telegram-Modus:',(await q.locator('#app').innerText()).replace(/\n/g,' | '))
console.log('Fehler Demo:',e1);console.log('Fehler Telegram:',[...new Set(err)].slice(0,6));await b.close();srv.close()
