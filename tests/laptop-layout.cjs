const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {spawn} = require('node:child_process');
const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'keepfit-layout-'));
const chrome = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
// Resolve root-relative story images and avatar sheets against the fixture's public directory.
const script = path.join(temp,'app.js');
fs.writeFileSync(script, fs.readFileSync('public/assets/app.js','utf8')
  .replace("const basePath = pulseMode ? '/keepfit/' : '/';", "const basePath = document.baseURI;"));
const html = fs.readFileSync('public/app.html','utf8')
  .replace('src="assets/app.js"', 'src="'+pathToFileURL(script).href+'"')
  .replace('<head>', '<head><base href="'+pathToFileURL(path.resolve('public')).href+'/">')
  .replace('<!-- habit-route-catalog -->','<script type="application/json" id="habit-route-catalog">'+fs.readFileSync('public/assets/habit-catalog.json')+'</script>');
fs.writeFileSync(path.join(temp,'test.html'), html);
const cp = spawn(chrome, ['--headless','--disable-gpu','--no-first-run','--disable-background-networking',
  '--user-data-dir='+path.join(temp,'profile'),'--remote-debugging-pipe'], {stdio:['ignore','ignore','ignore','pipe','pipe']});
let id=0, buf='', sessionId;
const waiting = new Map();
cp.stdio[4].setEncoding('utf8').on('data', data => {
  const parts=(buf+data).split('\0');
  buf=parts.pop();
  for (const part of parts) {
    const message=JSON.parse(part);
    if (!message.id) continue;
    waiting.get(message.id)(message.result);
    waiting.delete(message.id);
  }
});
function call(method, params={}) {
  return new Promise(resolve => {
    waiting.set(++id, resolve);
    cp.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
async function evaluate(expression) {
  const response=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
}

function fixture(screen, pattern) {
  const [page,variant,selection]=screen.split(':');
  screen=page;
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  const fill=n=>pattern.repeat(n).slice(0,n-1)+'Ж';
  const name=fill(120), team=fill(40);
  const answers={nutrition_flow:'garage',garage_scenes:true,habit_route:{},achievement_description:fill(1000)};
  qKeys.forEach((key,i)=>{
    const goal=answers[key+'_intent']=page.startsWith('habits-') && variant ? qGarageChoices[key][variant][0] : ['healthier','movement-training','recovery-stress'][i];
    const options=qHabitOptions(answers,key).filter(o=>o.id!=='custom');
    const chosen=selection==='last'?options.slice(-2):options.slice(0,2);
    const ids=selection==='empty' ? [] : chosen.map(o=>o.id).concat('custom');
    answers.habit_route[key]={goal,ids,primary:screen==='extras'||selection==='last'?ids[0]:'custom',custom:fill(250)};
  });
  const me={name,id:'1',team:'Север',role:'member',chances:7,
    achievements:[1,7,10,14,21].map(days=>({days,emoji:'🏆',unlocked:days<=7}))};
  state={me,users:Array.from({length:25},(_,i)=>({...me,id:String(i+1),login:fill(40),progress:i})),
    teams:Array.from({length:10},(_,i)=>({name:i?'Команда '+i:me.team,display_name:team,progress:99-i})),
    team_display_name:team,team_calendar:qKeys.map(key=>({key,days:[],marks:{}})),
    questionnaire:{completed:true,can_edit:true,edit_deadline:'2027-01-01'},distribution:{status:'approved'},
    today:'2026-12-16',habits:[1,2,3].map(id=>({id,name:fill(250)})),checks:[],season_key:'nutrition',
    habit_check_start:'2026-12-01',season_day:3,successful_days:2,season:'Питание',metrics:[],draw:{},notices:[{text:fill(500),date:'01.01.2027'}],
    experts:Array.from({length:12},(_,i)=>({id:String(i),name,help:fill(600),competencies:fill(600),
      category:qStages[i%3],user_id:String(i)}))};
  api=async()=>({answers,completed:true,messages:state.users.map(u=>({name:u.name,date:'2026-12-01',text:fill(1000)}))});
  const step=qRoute(answers).find(s=>s.id===(screen==='extras'?'review':screen));
  if(screen==='banner'){
    renderWelcomeBanners();
    return;
  }
  if(screen==='intro'||screen==='service'){
    renderProductIntro();
    if(screen==='service'||variant){
      $('.product-intro__skip').click();
      const position=screen==='service'?10:Number(variant)+1;
      for(let i=10;i>position;i--)$('.product-intro__back').click();
      if(!$('.product-intro__progress').textContent.startsWith(position+' /'))throw Error('Incorrect intro frame');
    }
    return;
  }
  if(screen==='workshop'){
    playHabitWorkshop(null,()=>{});
    return;
  }
  if(screen==='login'){state=null;render();return;}
  if(screen==='pit'){
    state.distribution.team_id=1;
    state.pit_stop_teams=state.teams.map((t,i)=>({...t,id:i+1,color:'#88ccaa'}));
    renderPitStop();
    return;
  }
  if(screen==='welcome'||screen==='diagnostics'){
    $('#app').innerHTML=screen==='welcome'?qGaragePage({key:'nutrition',stage:0},{answers}):qDiagnosticsPage({answers});
    if(screen==='diagnostics')bindQDiagnostics({answers,diagnosticStep:Number(variant||0)});
    return;
  }
  if(screen==='legacy'||screen==='description'||screen==='experience'||screen==='nutrition'){
    answers.nutrition_flow='';
    answers.goals={}; answers.details={}; answers.achievement_categories=['nutrition'];
    if(screen==='legacy'){
      const [key,goal]=variant.split('-');
      answers.goals={nutrition:[1],movement:[1],recovery:[1]};
      if(goal)answers.goals[key]=[Number(goal)];
      answers.details.recovery=['','',qOtherMinutes];
    }
    questionnaire={owner:me.id,answers,position:screen==='legacy'?variant:screen};
    $('#app').innerHTML=questionnairePage();
    addTextPreviews($('#questionnaire-form'));
    questionnaire=null;
    return;
  }
  if(step) {
    const flow={answers,status:'Черновик сохранен'};
    $('#app').innerHTML=step.type==='garage'?qGaragePage(step,flow):qHabitPage(flow,step);
    addTextPreviews($('#app'));
    if(screen==='garage')document.querySelectorAll('[data-garage-scene]').forEach(x=>x.hidden=!x.hidden);
    if(screen==='extras')document.querySelectorAll('details').forEach(x=>x.open=true);
    return;
  }
  if(screen==='preparation'){
    tab='home';
    if(variant==='ready'){
      state.season_day=0;
      render();
      if(!document.querySelector('.home-day-badge')?.textContent.includes('3 из 3'))
        throw Error('Missing completed preparation');
      return;
    }
    me.team='';
    state.distribution={status:({closed:'draft',unassigned:'approved'})[variant] || 'not_started'};
    if(variant==='closed'){
      state.questionnaire.can_edit=false;
      state.questionnaire.answers={
        nutrition_intent:'satisfied',
        habit_route:{nutrition:{goal:'satisfied',ids:['no-tracker'],primary:null}},
        goals:{movement:[1],recovery:[2]},
        personal_habit_labels:{movement:['Ходить пешком','Делать разминку']},
        daily_actions:{recovery:'Ложиться в 23:00'}
      };
      render();
      const route=document.querySelector('.prep-route').textContent;
      if(!document.querySelector('.prep-status').textContent.includes('проверяют составы'))
        throw Error('Missing team review status');
      if(document.querySelector('a.prep-tile') ||
         !['Без трекера',questionnaireGoals.movement[0],'Ходить пешком','Делать разминку','Ложиться в 23:00'].every(s=>route.includes(s)))
        throw Error('Incorrect read-only route');
      document.querySelector('#prep-start + .prep-grid .prep-tile').click();
      const goals = document.querySelector('dialog[open]');
      if (!goals?.textContent.includes(questionnaireGoals.movement[0]))
        throw Error('Missing saved goal');
      goals.close();
      return;
    }
    state.questionnaire.answers=answers;
    render();
    const stops=document.querySelectorAll('.prep-route li');
    const waiting=document.querySelector('.prep-waiting[role="status"]');
    if(variant==='unassigned' ? waiting : waiting?.textContent.trim() !== 'Пока мы формируем твою команду, подготовься к старту полумарафона.')
      throw Error('Incorrect team formation status');
    if(variant==='unassigned' && !document.querySelector('.prep-status').textContent.includes('Свяжись'))
      throw Error('Missing instructions for unassigned participant');
    if(document.querySelectorAll('.prep-steps li').length!==3 ||
       !document.querySelector('.prep-steps li:last-child[aria-current="step"]') ||
       !document.querySelector('.prep-summary').textContent.includes('2 из 3'))
      throw Error('Expected team assignment as the last preparation step');
    if(stops.length!==3) throw Error('Expected three seasons');
    const groups = [...document.querySelectorAll('.prep-groups section')].map(section =>
      [...section.querySelectorAll('h2, .prep-tile strong')].map(el => el.textContent).join('|'));
    if(groups.length!==2 || groups[0]!=='Подготовься к старту|Моя личная цель|Стать экспертом' ||
       groups[1]!=='О полумарафоне|Правила игры|Главный приз')
      throw Error('Incorrect preparation groups');
    stops.forEach((stop,i)=>{
      const key=qKeys[i];
      if(!stop.textContent.includes(qHabitGoal(answers,key)) ||
         !qHabitLabels(answers,key).every(h=>stop.textContent.includes(h.label)))
        throw Error('Missing personal route for '+key);
    });
    if(document.querySelector('a.prep-tile')?.getAttribute('href')!==questionnaireEditPath)
      throw Error('Missing questionnaire edit link');
    return;
  }
  expertSelected=screen==='expert'?'1':null;
  tab=({calendar:'team',rename:'team',photo:'team',question:'experts',expert:'experts',people:'rating',avatars:'rating',answers:'admin'})[screen]||screen;
  ratingView=screen==='people'||screen==='avatars'?'people':'teams';
  if(tab.startsWith('admin')){
    me.role='admin';
    state.team_names=state.teams.map(t=>t.display_name);
    state.distribution={status:'draft',teams:state.teams.map((t,i)=>({team_id:i+1,member_ids:['1','2','3'],popular_goals:[]}))};
    state.questionnaire_statuses=state.users.map((u,i)=>i%2
      ? {...u,completed:true,visit:{last:'review',screens:{garage:true,'habits-nutrition':true,review:true}}}
      : {...u,draft:true,visit:{last:'habits-nutrition',interrupted:true,screens:{garage:true,'habits-nutrition':false}}});
    state.questionnaire_config={};
    adminSection=tab==='admin'?1:Number(tab.slice(5));
    tab='admin';
  }
  render();
  if(screen==='rename')$('.team-edit').click();
  if(screen==='avatars')openRaceAvatarPicker();
  if(screen==='photo'){
    openTeamPhoto();
    $('.team-photo-preview').hidden=false;
  }
  if(screen==='question') expertQuestion('1');
  if(screen==='question'||screen==='team-chat'){
    const field=$('.expert-question textarea, .team-chat input');
    field.value=fill(field.maxLength);
    field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  if(screen==='calendar')$('.calendar-open').click();
  if(screen==='answers')return showAnswers('1');
}

function check() {
  const errors=[];
  const header=document.querySelector(':is(.questionnaire-shell-fluid,.q-garage-shell) > .top');
  if(header){
    const bar=header.getBoundingClientRect();
    const icon=header.querySelector('.icon-btn').getBoundingClientRect();
    const logo=header.querySelector('.logo').getBoundingClientRect();
    const inset=innerHeight*.008;
    if(Math.abs(icon.top-inset)>1 || Math.abs(logo.top+logo.height/2-icon.top-icon.height/2)>1 ||
       Math.abs(bar.bottom-icon.bottom-inset-1)>1) errors.push('Misaligned questionnaire header');
  }
  const group=document.querySelector('.q-focus-layout');
  if(group){
    if(group.querySelector(".q-habit-coach,.q-focus h1,.q-focus p") || !group.querySelector(".q-habit-line h1#q-title"))errors.push("Unexpected habit heading");
    const line=group.querySelector('.q-habit-line').getBoundingClientRect();
    const grid=group.querySelector('.q-habit-grid').getBoundingClientRect();
    const cards=group.querySelectorAll('.q-habit-card');
    const custom=group.querySelector('.q-habit-custom-actions');
    if(custom && CSS.supports('top: anchor(center)') && innerWidth>=1000 && innerHeight>=580){
      const row=custom.getBoundingClientRect();
      const next=group.querySelector('[type=submit]');
      next.getAnimations().forEach(animation=>animation.finish());
      const rect=next.getBoundingClientRect();
      if(next.matches('.q-preview-route')){
        const label=document.createRange();
        label.selectNodeContents(next);
        if(label.getClientRects().length!==1 || next.scrollWidth>next.clientWidth)
          errors.push('Route preview label wraps or overflows');
      }
      const center=rect.top+rect.height/2;
      const lastCheck=cards[cards.length-1].querySelector('.q-habit-check').getBoundingClientRect();
      const gap=(grid.bottom+row.top)/2;
      const clearance=lastCheck.bottom+rect.height/2;
      if(center<gap-2 || center>Math.max(gap,clearance+rect.height*.2)+2 || next.offsetWidth<row.width*.27)
        errors.push('Misaligned habit continue button');
      if(rect.top<lastCheck.bottom)
        errors.push('Covered last checkbox');
      const add=custom.querySelector('.q-habit-add').getBoundingClientRect();
      if(add.right>row.right-next.offsetWidth+1)errors.push('Covered custom habit button');
    }
    for(const card of cards){
      const box=card.getBoundingClientRect();
      const tick=card.querySelector('.q-habit-check').getBoundingClientRect();
      if(Math.abs(box.width-grid.width)>1)errors.push('Expected full-width habit row');
      if(Math.abs(tick.y+tick.height/2-box.y-box.height/2)>1)errors.push('Uncentered habit checkbox');
      if(tick.left<box.left+box.width*.75)errors.push('Habit checkbox not on right');
      const pick=card.querySelector('.q-habit-pick');
      for(const [x,y] of [[box.left+10,box.top+box.height/2],[box.right-12,box.bottom-12],[tick.x+tick.width/2,tick.y+tick.height/2]]){
        const hit=document.elementFromPoint(x,y)?.closest('button');
        if(y===box.bottom-12 && card===cards[cards.length-1] && hit?.matches('.q-controls [type=submit]'))continue;
        if(hit!==pick)errors.push('Inactive habit card area');
      }
      for(const action of card.querySelectorAll('.q-habit-card-actions button')){
        const r=action.getBoundingClientRect();
        if(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')!==action)errors.push('Blocked habit action');
      }
    }
    if(innerWidth>=1000 && innerHeight>=580 && innerWidth/innerHeight>.8){
      const goal=group.querySelector('.q-focus-card').getBoundingClientRect();
      if(goal.width>group.clientWidth*.25)errors.push('Oversized habit goal');
      if(Math.abs(goal.top-cards[0].getBoundingClientRect().top)>1 ||
         Math.abs(goal.bottom-cards[cards.length-1].getBoundingClientRect().bottom)>1)errors.push('Misaligned habit goal');
      if(document.querySelector('.q-habit-picker-shell .top').getBoundingClientRect().top>innerHeight*.03)errors.push('Excess habit header space');
    }
    if(grid.top-line.bottom>Math.max(20,innerHeight*.015))errors.push('Detached habit heading');
  }
  for(const tile of document.querySelectorAll('.q-diagnostic-tile')){
    if(!tile.offsetHeight)continue;
    const board=tile.closest('.q-diagnostic-board').getBoundingClientRect();
    const box=tile.getBoundingClientRect();
    if(box.top<board.top-1 || box.bottom>board.bottom+1)errors.push('Clipped diagnostic tile');
  }
  const root=document.documentElement;
  if(window.devicePixelRatio!==1 || visualViewport.scale!==1)errors.push('Unexpected scale');
  const banners=document.querySelector('.welcome-banners');
  if(banners){
    const panels=[...banners.querySelectorAll(':scope > :not(.welcome-banners__scroll)')];
    const benefits=banners.querySelector('.welcome-banners__benefits');
    const tiles=benefits.querySelectorAll('.welcome-banners__tile');
    if(tiles.length!==6 || benefits.offsetHeight>innerHeight ||
       [...tiles].some(tile=>tile.scrollHeight>tile.clientHeight || tile.scrollWidth>tile.clientWidth))
      errors.push('Benefits do not fit: '+benefits.offsetHeight);
    const arrows=banners.querySelectorAll('.welcome-banners__scroll');
    if(arrows.length!==panels.length-1)errors.push('Banner arrow count');
    arrows.forEach((arrow,i)=>{
      const rect=arrow.getBoundingClientRect();
      const seam=(panels[i].getBoundingClientRect().bottom+panels[i+1].getBoundingClientRect().top)/2;
      if(arrow.nextElementSibling!==panels[i+1] || Math.abs(rect.top+rect.height/2-seam)>1)
        errors.push('Banner arrow position '+i);
    });
    if(panels.length!==6 || banners.querySelector('.page-controls') ||
       panels.some((el,i)=>!el.offsetHeight || (i && el.offsetTop<=panels[i-1].offsetTop)))errors.push('Banner order');
    if(root.scrollHeight<=innerHeight)errors.push('Missing banner scroll');
  }
  for(const image of document.querySelectorAll('.product-intro__image,.q-habit-film-frames img,.welcome-banners img')){
    if(!image.naturalWidth)errors.push('Missing '+image.src);
    if(image.matches('.product-intro__image')){
      const bounds=image.getBoundingClientRect();
      if(bounds.left>1 || bounds.right<innerWidth-1)errors.push('Intro side margins');
      if(getComputedStyle(image).objectFit!=='cover')errors.push('Intro image proportions');
    }
  }
  if(group && group.offsetWidth<innerWidth*.91)errors.push('Habit layout too narrow');
  if(innerWidth>=1800 && innerWidth/innerHeight<2.4){
    for(const panel of document.querySelectorAll('.q-garage-cards,.q-focus-layout,.home-dashboard,.q-habit-film-stage')){
      if(panel.offsetWidth && panel.offsetWidth<innerWidth*.7)errors.push('Narrow '+panel.className);
    }
  }
  if((!banners && root.scrollHeight>innerHeight)||root.scrollWidth>innerWidth)errors.push([root.scrollWidth,root.scrollHeight]);
  for(const el of document.querySelectorAll('dialog[open],.team-messages,.team-calendar-scroll,.scroll,.q-habit-card,.team-member')){
    if(el.offsetHeight&&(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1))errors.push(el.classList[0]);
  }
  const active = document.querySelector('dialog[open]') || document;
  for(const button of active.querySelectorAll('button,a,select')){
    if(!button.offsetHeight||button.closest('.team-track'))continue;
    if(banners?.contains(button))button.scrollIntoView({block:'center',behavior:'instant'});
    const r=button.getBoundingClientRect();
    if(r.bottom>innerHeight+1||r.top< -1||r.right>innerWidth+1||r.left< -1)errors.push(button.className||button.tagName);
    if(!button.disabled && button.matches('.q-controls button,.page-controls button,.btn-primary,.team-chat-btn,.calendar-open,.text-entry button,.text-reader button,.nav button')){
      const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      if(!button.contains(hit))errors.push('Covered '+(button.id||button.className||button.title));
    }
  }
  const preview=[...active.querySelectorAll('.text-entry > button:not([hidden]),.read-text')].find(el=>el.offsetHeight);
  if(preview && preview.offsetHeight){
    const input=preview.previousElementSibling;
    const expected=preview.matches('.read-text') ? preview.querySelector('span').textContent : input.value;
    preview.click();
    const dialog=document.querySelector('.text-reader[open]');
    if(!dialog)errors.push('Reader unavailable');
    else {
      const page=dialog.querySelector('.reader-page');
      const next=dialog.querySelector('nav button:last-child');
      let all='';
      for(let i=0;i<200;i++){
        all+=page.textContent;
        if(page.scrollHeight>page.clientHeight||page.scrollWidth>page.clientWidth||dialog.scrollHeight>dialog.clientHeight)errors.push('Reader overflow');
        if(next.disabled)break;
        next.click();
      }
      if(all!==expected)errors.push('Text mismatch');
      const back=dialog.querySelector('nav button');
      if(!back.disabled){
        back.click();
        if(!expected.includes(page.textContent))errors.push('Back navigation');
      }
      dialog.close();
    }
  }
  return [...new Set(errors)];
}
async function run(){
  const {targetId}=await call('Target.createTarget',{url:'about:blank'});
  sessionId=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await call('Page.navigate',{url:pathToFileURL(path.join(temp,'test.html')).href});
  await new Promise(resolve=>setTimeout(resolve,500));
  await evaluate('window.fixture='+fixture.toString()+';window.checkLayout='+check.toString()+';true');
  const screens='login banner intro service welcome diagnostics garage movement recovery habits-nutrition habits-movement habits-recovery nutrition experience description review extras workshop pit home team rename photo calendar team-chat experts expert question rating people avatars draw achievements admin1 admin2 admin3 admin4 admin5 admin7 admin8 answers'.split(' ');
  for(const key of ['nutrition','movement','recovery']){
    for(let i=0;i<4;i++)screens.push('habits-'+key+':'+i);
  }
  for(let i=1;i<=6;i++)screens.push('diagnostics:'+i);
  screens.push('admin6','admin9','preparation','preparation:closed','preparation:unassigned','preparation:ready');
  const desktopScreens=[...screens,'admin0','legacy:movement','legacy:recovery','legacy:expert','legacy:review'];
  for(let i=1;i<9;i++)desktopScreens.push('intro:'+i);
  for(const key of ['nutrition','movement','recovery']){
    for(let i=0;i<4;i++){
      desktopScreens.push('habits-'+key+':'+i+':empty');
      if(i<3)desktopScreens.push('habits-'+key+':'+i+':last');
    }
  }
  desktopScreens.push(...await evaluate("Object.entries(questionnaireQuestions).flatMap(([key,goals])=>goals.flatMap((questions,i)=>questions.map((_,j)=>'legacy:'+key+'-'+(i+1)+'-'+j)))"));
  let count=0;
  const sizes=[[1000,580],[1024,768],[1024,1366],[1280,1024],[2880,1530],[2560,1440],[3840,2160],[3440,1440],[1920,1200],[1600,1200],[1920,1080],[1920,940],[1920,880],[1920,810],[1600,900],[1600,850],[1536,761],[1536,710],[1366,681],[1366,650],[1280,610],[1200,580]];
  for(const [width,height] of sizes){
    await call('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
    for(const pattern of process.env.LAYOUT_QUICK ? ['Ответ на вопрос '] : ['Ж','Ответ на вопрос ','Я\n']){
      for(const screen of height>=1080 ? desktopScreens : screens){
        await evaluate('fixture('+JSON.stringify(screen)+','+JSON.stringify(pattern)+')');
        await evaluate(`Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll('.product-intro__image,.q-habit-film-frames img,.welcome-banners img'),img=>img.decode())]).then(()=>new Promise(r=>requestAnimationFrame(()=>r(true))))`);
        const errors=await evaluate('checkLayout()');
        count++;
        if(errors.length){console.log(width,height,pattern[0],screen,errors);process.exitCode=1;}
      }
    }
  }
  console.log('Checked',count);
}
cp.on('exit',()=>{
  if(waiting.size)process.exitCode=1;
  if(path.dirname(temp)===path.resolve(require('node:os').tmpdir()) && path.basename(temp).startsWith('keepfit-layout-'))
    fs.rmSync(temp,{recursive:true,force:true,maxRetries:4});
});
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>call('Browser.close'));
