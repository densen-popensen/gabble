import {createRequire} from 'module';import {preview} from 'vite'
const r=createRequire('/opt/node-tools/');let pw;try{pw=r('playwright')}catch{pw=r('playwright-core')}
const s=await preview({preview:{port:8125}});const b=await pw.chromium.launch();const p=await b.newPage();const err=[];p.on('pageerror',e=>err.push(e.message))
const ok=(l,v)=>console.log(v?'OK  ':'FEHLER',l);const back=async()=>{await p.evaluate(()=>history.back());await p.waitForTimeout(400)}
await p.goto('http://localhost:8125/?demo');await p.waitForSelector('.pick');await p.locator('label.pick',{hasText:'Familie'}).click();await p.locator('text=Fertig').click();await p.locator('text=Zur Übersicht').click()
await p.locator('.row').click();await p.waitForSelector('.pic img');await p.locator('.pic').click();await back();ok('Zurück schließt großes Foto',await p.locator('#over').isHidden()&&await p.locator('#ch').count()==1)
await back();ok('Zurück führt zur Übersicht',await p.locator('.row').count()==1)
await back();await back();ok('Zurück in der Übersicht verlässt Gabble nicht',await p.locator('.row').count()==1&&p.url().includes('8125'))
console.log(err);await b.close();await s.close();process.exit()
