const fs=require('fs'),path=require('path'), {pathToFileURL}=require('url')
const app=fs.readFileSync('public/assets/app.js','utf8')
const extract=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)))
const html=`<!doctype html><meta charset=utf-8><base href="${pathToFileURL(path.resolve('public')).href}/"><link rel=stylesheet href=assets/brand.css><link rel=stylesheet href=assets/style.css><body><div id=app></div><script type="application/json" id="habit-route-catalog">${fs.readFileSync('public/assets/habit-catalog.json')}</script><script src=assets/habit-route.js></script><script>
${extract('const qKeys =','const qGarageTitles')}
${extract('function header(user)', '\n}')} }
const esc=s=>String(s??'').replaceAll('<','&lt;')
function show(ids=['weight-1','movement-training-6','recovery-stress-2']){
const answers={habit_route:{}}
qKeys.forEach((k,i)=>{let id=ids[i],goal=id==='no-tracker'?(i?k+'-':'')+'satisfied':['weight','movement-training','recovery-stress'][i]; answers[k+'_intent']=goal; answers.habit_route[k]={goal,ids:[id],primary:id==='no-tracker'?null:id,custom:'Я'.repeat(250)}})
document.querySelector('#app').innerHTML=qHabitPage({answers},{type:'review'})
}
show()</script>`
fs.writeFileSync(__dirname+'/test.html',html)
const cp=require('child_process').spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+__dirname+'/profile2','--remote-debugging-pipe'],{stdio:['ignore','ignore','ignore','pipe','pipe']})
let id=0,waiting={},buf='',sessionId
cp.stdio[4].on('data',d=>{buf+=d;let ss=buf.split('\0');buf=ss.pop();for(let s of ss){let m=JSON.parse(s);if(m.id)waiting[m.id](m.result)}})
function call(method,params={}){return new Promise(r=>{waiting[++id]=r;cp.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')})}
const wait=t=>new Promise(r=>setTimeout(r,t))
async function run(){
let {targetId}=await call('Target.createTarget',{url:'about:blank'})
sessionId=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId
const ev=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value
const resize=(width,height)=>call('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1})
await resize(1366,768)
await call('Page.navigate',{url:pathToFileURL(__dirname+'/test.html').href})
await wait(450)
console.log(await ev("document.getAnimations().map(a=>[a.animationName,a.effect.getTiming().delay])"))
await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
for(let [w,h] of [[1366,768],[375,1700],[910,768],[320,1750],[1655,950]]){
await resize(w,h);await wait(250)
console.log(w,await ev("[document.body.scrollWidth,document.body.scrollHeight,document.querySelectorAll('.is-kept').length,document.getAnimations().length]"))
fs.writeFileSync(__dirname+'/new'+w+'.png',Buffer.from((await call('Page.captureScreenshot')).data,'base64'))
}
await ev("show(['custom','no-tracker','custom'])");await wait(100)
console.log(await ev("[document.body.scrollWidth,document.querySelectorAll('.is-kept').length,document.querySelectorAll('.q-map-arrow').length]"))
await call('Browser.close')
}
run().catch(console.error);setTimeout(()=>process.exit(1),13000).unref()

