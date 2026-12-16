const fs=require('fs'),path=require('path'), {pathToFileURL}=require('url')
let html=fs.readFileSync('public/app.html','utf8').replace('<head>','<head><base href="'+pathToFileURL(path.resolve('public')).href+'/">').replace('<!-- habit-route-catalog -->','<script type="application/json" id="habit-route-catalog">'+fs.readFileSync('public/assets/habit-catalog.json')+'</script>')
fs.writeFileSync(__dirname+'/test.html',html)
const cp=require('child_process').spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+__dirname+'/profile2','--remote-debugging-pipe'],{stdio:['ignore','ignore','inherit','pipe','pipe']})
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

await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
console.log(await ev(`
function show(k){
let answers={nutrition_flow:'garage',garage_scenes:true,habit_route:{}},flow={answers,status:'Черновик сохранён'}
qKeys.forEach((key,i)=>{let goal=answers[key+'_intent']=['healthier','movement-training','recovery-stress'][i],ids=qHabitOptions(answers,key).slice(0,2).map(o=>o.id).concat('custom'); answers.habit_route[key]={goal,ids,primary:ids[0],custom:'Своя привычка'}})
let s=qRoute(answers).find(v=>v.id===k)
if(k==='welcome')s=qRoute(answers)[0]
if(s){
$('#app').innerHTML=s.type==='garage'?qGaragePage(s,flow):qHabitPage(flow,s)
if(k==='garage')document.querySelectorAll('[data-garage-scene]').forEach(x=>x.hidden=!x.hidden)
}else{
let me={name:'Участник',id:'1',team:'Север',role:'member',achievements:[]}
state={me,users:[me],teams:[{name:'Север'}],questionnaire:{completed:true},distribution:{status:'approved'},today:'2026-12-16',habits:[1,2,3].map(id=>({id,label:'Привычка',title:'Привычка'})),checks:[],experts:[],season_key:'nutrition',season_day:3,season:'Питание',metrics:[],notices:[],draw:{}}
tab=k;render()
}
}
qKeys`))
for(let [w,h] of [[1920,900],[1536,730],[1280,610]]){
await resize(w,h)
for(let k of (process.argv.slice(2).length?process.argv.slice(2):'welcome garage habits-nutrition movement habits-movement recovery habits-recovery review home team rating experts'.split(' '))){
let e=await ev('try{show("'+k+'");""}catch(e){e.stack}')
if(e){console.log(k,e.slice(0,100));continue}
await wait(65)
console.log(w,k,await ev(`[document.documentElement.scrollWidth,document.documentElement.scrollHeight,...Array.from(document.querySelectorAll('.top,.q-focus-card,.q-habit-coach,.q-habit-grid,.q-habit-mode,.q-controls,.q-map,.q-garage-cards,.home-dashboard>*')).map(x=>x.classList[0]+':'+x.offsetHeight+'@'+x.offsetTop)] .join(" ")`))
if(w===1920 && process.env.SNAP)fs.writeFileSync(__dirname+'/'+k+'.png',Buffer.from((await call('Page.captureScreenshot',{clip:{x:0,y:0,width:w,height:h,scale:.45}})).data,'base64'))
}}
await call('Browser.close')
}
run().catch(console.error);setTimeout(()=>process.exit(1),45000).unref()

