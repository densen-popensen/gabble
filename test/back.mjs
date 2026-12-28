import {createRequire} from 'module';import {preview} from 'vite'
const r=createRequire('/opt/node-tools/');let pw;try{pw=r('playwright')}catch{pw=r('playwright-core')}
const s=await preview({preview:{port:8125}});const b=await pw.chromium.launch();const p=await b.newPage();const err=[];p.on('pageerror',e=>err.push(e.message))
const ok=(l,v)=>console.log(v?'OK  ':'FEHLER',l);const back=async()=>{await p.evaluate(()=>history.back());await p.waitForTimeout(400)}
await p.goto('http://localhost:8125/?demo');await p.waitForSelector('.pick');await p.locator('label.pick',{hasText:'Familie'}).click();await p.locator('text=Fertig').click();await p.locator('text=Zur Übersicht').click()
await p.locator('.row').click();await p.waitForSelector('.pic img');await p.locator('.pic').click();await back();ok('Zurück schließt großes Foto',await p.locator('#over').isHidden()&&await p.locator('#ch').count()==1)
await back();ok('Zurück führt zur Übersicht',await p.locator('.row').count()==1)
for(let i=0;i<5;i++)await back();ok('Zurück in der Übersicht verlässt Gabble nicht',await p.locator('.row').count()==1&&p.url().includes('8125'))
const q=await b.newPage({viewport:{width:820,height:1180}});q.on('pageerror',e=>err.push(e.message));await q.clock.install({time:new Date('2026-12-28T10:00:00')})
await q.goto('http://localhost:8125/?demo');await q.waitForSelector('.pick');await q.locator('label.pick',{hasText:'Anna'}).click();await q.locator('text=Fertig').click()
await q.locator('text=Dauerbetrieb einschalten').click();ok('Dauerbetrieb schaltbar',await q.locator('text=Dauerbetrieb ausschalten').count()==1);await q.locator('text=Zur Übersicht').click()
await q.locator('.row').click();await q.waitForSelector('#ch .m');await q.clock.runFor(100000);ok('Nach 100 Sekunden noch kein Ruhebild',await q.locator('#rest').isHidden())
await q.clock.runFor(95000);ok('Ruhebild nach drei Minuten',await q.locator('#rest time').isVisible());await q.screenshot({path:'test/rest1.png'})
await q.locator('#rest').click();ok('Tippen führt zur Übersicht',await q.locator('#rest').isHidden()&&await q.locator('.row').isVisible())
await q.evaluate(()=>localStorage.setItem('gabble-demo:seen','{}'));await q.reload();await q.waitForSelector('.row.un');await q.clock.runFor(195000)
ok('Große Anzeige bei neuer Nachricht',await q.locator('#rest.fresh strong').textContent()=='Anna');await q.screenshot({path:'test/rest2.png'})
await q.locator('#rest').click();await q.waitForSelector('#ch .m');ok('Tippen öffnet die Unterhaltung',await q.locator('.who').textContent()=='Anna')
await q.clock.setSystemTime(new Date('2026-12-28T23:00:00'));await q.clock.runFor(10000);ok('Nachts dunkel',await q.locator('#rest.night').isVisible())
console.log(err);await b.close();await s.close();process.exit()
