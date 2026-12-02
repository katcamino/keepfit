const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const wait=t=>new Promise(r=>setTimeout(r,t));
(async()=>{
const temp=path.resolve('.keepfit-php-api-test/garage-capture-mcxueo'),out=path.resolve('chat-preview/garage-live');
const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
const base='http://127.0.0.1:'+port, profile=path.join(temp,'chrome-shot');
const php=spawn(path.resolve('.keepfit-php-api-test/php/php.exe'),['-d','session.save_path='+temp,'-S','127.0.0.1:'+port,'-t','public','router.php'],{cwd:temp,windowsHide:true});
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true});
browser.stderr.on('data',d=>{if(/DevTools listening|FATAL|Access is denied/i.test(String(d)))console.log(String(d).trim())});
const until=async(fn,label)=>{for(let i=0;i<180;i++){if(await fn())return;await wait(50)}throw Error(label)};
let ws;
try{
const portFile=path.join(profile,'DevToolsActivePort');await until(()=>fs.existsSync(portFile),'Chrome startup');
const debug=fs.readFileSync(portFile,'utf8').trim().split(/\s/)[0],tabs=await(await fetch('http://127.0.0.1:'+debug+'/json/list')).json();
ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let seq=0;const calls=new Map();
ws.onmessage=event=>{const m=JSON.parse(event.data),cb=calls.get(m.id);if(cb){calls.delete(m.id);m.error?cb.reject(Error(m.error.message)):cb.resolve(m.result)}};
const c=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;calls.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
const e=async expression=>{const r=await c('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||expression);return r.result.value};
const sel=s=>'document.querySelector('+JSON.stringify(s)+')',click=s=>e(sel(s)+'.click()'),visible=s=>until(()=>e('!!'+sel(s)+'?.getClientRects().length'),s);
const shot=async(name)=>{await e('document.fonts.ready.then(()=>true)');const {data}=await c('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));console.log(name)};
await c('Emulation.setDeviceMetricsOverride',{width:1120,height:800,deviceScaleFactor:1,mobile:false});
await c('Network.enable');await c('Network.setBypassServiceWorker',{bypass:true});await c('Page.navigate',{url:base+'/anketa'});
await visible('#login');
await e("(()=>{const f=document.querySelector('#login');f.elements.login.value='demo';f.elements.password.value='Demo2026!';f.requestSubmit()})()");
await visible('.product-intro__next');
for(let i=0;i<15&&!(await e('!document.querySelector(".product-intro__join").hidden'));i++){await click('.product-intro__next');await wait(300)}
await visible('.product-intro__join');await wait(450);await shot('01-oznakomitsya');
await click('.product-intro__join');await visible('#q-garage-fuel');await wait(1150);await shot('02-garage');
await click('#q-garage-fuel');await visible('.q-garage-title');await wait(850);await shot('03-fuel-title');
await visible('#q-garage-choices');await wait(450);await shot('04-nutrition-question');
await click('#q-garage-choices');await visible('[data-intent="healthier"]');await wait(700);
assert.equal(await e('[...document.querySelectorAll(".q-garage-cards img")].every(i=>i.complete&&i.naturalWidth>0)'),true);
await shot('05-comic-options');
await click('[data-intent="healthier"]');await wait(360);await shot('06-selected');
await click('[data-intent="healthier"]');await visible('[aria-disabled="true"][data-intent]');await shot('07-confirmed');
await visible('[data-garage-scene="reaction"]');await wait(500);await shot('08-reaction');
await visible('#questionnaire-form');assert.match(await e('document.querySelector(".q-top").textContent'),/3 из 6/);await shot('09-movement');
}finally{ws?.close();browser.kill();php.kill()}
})().catch(err=>{console.error(err);process.exitCode=1});
