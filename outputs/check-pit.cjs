const fs=require('fs');
let src=fs.readFileSync('tests/laptop-layout.cjs','utf8');
let setup=src.slice(0,src.indexOf('// Resolve'))+src.slice(src.indexOf('const cp ='),src.indexOf('function check()')).replace("'--headless'","'--headless','--mute-audio','--autoplay-policy=no-user-gesture-required'");
async function run(){cp.on('exit',c=>{console.log('chrome exit',c);process.exit(c)});setTimeout(()=>{cp.kill();process.exit(2)},23000);
const server=require('http').createServer((req,res)=>{
 let name=req.url==='/'? 'app.html':req.url.slice(1);
 if(!/^(app\.html|assets\/[\w./-]+)$/.test(name)||name.includes('..')||!fs.existsSync('public/'+name))return res.writeHead(404).end();
 let data=fs.readFileSync('public/'+name);
 if(name==='app.html')data=data.toString().replace('<!-- habit-route-catalog -->','<script type="application/json" id="habit-route-catalog">'+fs.readFileSync('public/assets/habit-catalog.json')+'</script>');
 res.setHeader('content-type',({html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',jpg:'image/jpeg',wav:'audio/wav'})[name.split('.').pop()]||'application/octet-stream');res.end(data)
});
try{
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const {targetId}=await call('Target.createTarget',{url:'about:blank'});
sessionId=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId;
console.log('connected');let width=Number(process.argv[2]||1920);
await call('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:1080,deviceScaleFactor:width===390?3:1,mobile:width===390});
await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
await new Promise(r=>setTimeout(r,850));
await evaluate('window.fixture='+fixture.toString()+';fixture("home","А");preloadHabitPitStop();true');
await new Promise(r=>setTimeout(r,400));
let app=fs.readFileSync('public/assets/app.js','utf8');
let end=app.slice(app.indexOf('const showHome = () =>',app.indexOf('const audioReady = hasHabitFilm')),app.indexOf('else showHome();',app.indexOf('const audioReady = hasHabitFilm')));
await evaluate('window.errors=[];window.onerror=m=>errors.push(m);window.begin=performance.now();{const hasHabitFilm=true,audioReady=prepareHabitPitAudio();'+end+'}true');
for(let t of [450,1650,2850,3900,5000,6900,8250,8530,8850,9180,9400,9900]){
await new Promise(async r=>setTimeout(r,t-await evaluate('performance.now()-begin')));
console.log(await evaluate(`[Math.round(performance.now()-begin),document.querySelector('#q-habit-film-status')?.textContent||document.body.innerText.slice(0,32),getComputedStyle(document.querySelector('.q-habit-film')||document.body).opacity,...( ${t}===450?[habitPitAssets.frames.map(i=>i.currentSrc.split('/').pop()+' '+i.naturalHeight),habitPitScore?.duration,habitPitAudio?.state]:[]),errors]`));
if([450,6900,8850].includes(t))fs.writeFileSync('outputs/check-'+width+'-'+t+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:85,clip:{x:0,y:0,width,height:width===390?844:1080,scale:width===390?.33:.35}})).data,'base64'));
}
}finally{cp.kill();server.close()}
}
new Function('require',setup+';('+run.toString()+')().catch(console.error)')(require);


