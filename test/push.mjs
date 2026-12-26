// Prüft die Logik des Service Workers mit nachgebildeter Umgebung
import fs from 'fs';import vm from 'vm'
const H={};let shown=0,open=[]
const req=(result)=>{const r={result};queueMicrotask(()=>r.onsuccess&&r.onsuccess());return r}
const db={close(){},transaction:()=>({objectStore:()=>({get:()=>req([2,-1000000000077])})})}
const self={addEventListener:(t,f)=>H[t]=f,navigator:{},clients:{matchAll:async()=>[]},registration:{
 showNotification:async(t,o)=>{shown++;const n={t,...o,close(){open=open.filter(x=>x!==n)}};open.push(n)},getNotifications:async f=>open.filter(n=>n.tag===f.tag)}}
vm.runInNewContext(fs.readFileSync('public/sw.js','utf8'),{self,indexedDB:{open:()=>req(db)},location:{origin:'x'},Number,URL})
const t=async(l,d,keep)=>{shown=0;open=[];let p;H.push({data:{json:()=>d},waitUntil:x=>p=x});await p;console.log(shown===1&&open.length===(keep?1:0)?'OK  ':'FEHLER',l,open.map(n=>n.t+': '+n.body).join())}
await t('Freigegebener Kontakt',{loc_key:'MESSAGE_TEXT',title:'Anna',description:'Hallo Oma',custom:{from_id:'2'}},1)
await t('Freigegebene Gruppe',{loc_key:'CHAT_MESSAGE_TEXT',title:'Familie',description:'Anna: Hallo',custom:{channel_id:'77',from_id:'5'}},1)
await t('Fremde bleiben still',{loc_key:'MESSAGE_TEXT',title:'X',description:'Gewinn!',custom:{from_id:'999'}},0)
await t('Lesebestätigung bleibt still',{loc_key:'READ_HISTORY',custom:{from_id:'2'}},0)
