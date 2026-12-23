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

async function fixture(screen, pattern) {
  collapsedRouteSeason=null;
  const [page,variant,selection]=screen.split(':');
  screen=page;
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  // Match go() when moving on from a scrolled page or dialog.
  window.scrollTo({top:0,left:0,behavior:'instant'});
  const fill=n=>pattern.repeat(n).slice(0,n-1)+'Ж';
  const name=fill(120), team=fill(40);
  const answers={nutrition_flow:'garage',garage_scenes:true,habit_route:{},achievement_description:fill(1000)};
  qKeys.forEach((key,i)=>{
    const goal=answers[key+'_intent']=page.startsWith('habits-') && variant ? qGarageChoices[key][variant][0] : ['healthier','movement-training','recovery-stress'][i];
    const options=qHabitOptions(answers,key).filter(o=>o.id!=='custom');
    const chosen=selection==='last'?options.slice(-2):options.slice(0,2);
    const ids=selection==='empty' ? [] : chosen.map(o=>o.id).concat('custom');
    answers.habit_route[key]={goal,ids,primary:!ids.length?null:screen==='extras'||selection==='last'?ids[0]:'custom',custom:ids.length?fill(250):''};
  });
  const me={name,id:'1',team:'Север',role:'member',chances:7,
    achievements:[1,7,10,14,21].map(days=>({days,emoji:'🏆',unlocked:days<=7}))};
  state={me,users:Array.from({length:25},(_,i)=>({...me,id:String(i+1),login:fill(40),progress:i})),
    teams:Array.from({length:10},(_,i)=>({name:i?'Команда '+i:me.team,display_name:team,progress:99-i,place:i+1,tracking_count:4})),
    team_display_name:team,team_calendar:qKeys.map(key=>({key,days:[],marks:{}})),
    questionnaire:{completed:true,can_edit:true,edit_deadline:null},distribution:{status:'approved'},
    today:'2026-12-16',habits:[1,2,3].map(id=>({id,name:fill(250)})),checks:[],season_key:'nutrition',
    habit_check_start:'2026-12-01',season_day:3,successful_days:2,season:'Питание',metrics:[],draw:{},notices:[{text:fill(500),date:'01.01.2027'}],
    experts:Array.from({length:12},(_,i)=>({id:String(i),name,help:fill(600),competencies:fill(600),
      portrait:String(i%9+1),city:'Санкт-Петербург',department:'Недвижимость',
      category:qStages[i%3],user_id:String(i)}))};
  api=async()=>({answers,completed:true,messages:state.users.map(u=>({name:u.name,date:'2026-12-01',text:fill(1000)}))});
  const step=qRoute(answers).find(s=>s.id===(screen==='extras'?'review':screen));
  if(screen==='registration'){
    if(variant==='closed' || variant==='started'){
      if(variant==='started'){
        me.id='registration-test';
        state.distribution.status='draft';
        state.questionnaire={completed:false,can_edit:true,draft:true,draft_position:'nutrition',
          answers:{},seconds_to_close:0.01};
        api=async action=>action==='questionnaire_status'
          ? {owner:me.id,completed:false,globally_closed:true}
          : {questionnaire:state.questionnaire};
        render();
        if(!$('#questionnaire-form'))throw Error('Missing open questionnaire');
        await new Promise(resolve=>setTimeout(resolve,60));
        localStorage.removeItem(qDraftKey(me.id));
        if(questionnaire || registrationWatch)throw Error('Active questionnaire after deadline');
      }else{
        state.questionnaire={completed:false,globally_closed:true,can_edit:false};
        render();
      }
      if(!$('#app').textContent.includes('Регистрация завершена') || $('.home-cell,.nav,#questionnaire-form'))
        throw Error('Closed registration leaked dashboard or form');
    }else if(variant==='assign'){
      state.questionnaire_statuses=[{id:me.id,completed:true}];
      state.team_names=['Север'];
      $('#app').innerHTML=pendingTeamAssignments([{team_id:1,member_ids:[]}],[{...me,team:''}]);
      const form=$('form[data-api="questionnaire_add_member"]');
      if(!form || form.checkValidity())throw Error('Missing team selection');
      form.elements.team_id.value='1';
      if(!form.checkValidity() || new FormData(form).get('id')!==me.id)throw Error('Incorrect assignment');
    }else{
      const locked=variant==='finished' ? qKeys : ['nutrition'];
      state.questionnaire={...state.questionnaire,answers,locked_seasons:locked,
        draft_position:'garage',draft_answers:{...answers,nutrition_intent:'weight'}};
      questionnaire=null;
      $('#app').innerHTML=questionnairePage();
      bindQuestionnaire();
      if(questionnaire.position!=='review' || questionnaire.answers.nutrition_intent!==answers.nutrition_intent ||
         $('[data-q-edit="nutrition"]') || Boolean($('[data-q-edit="movement"]'))!==(locked.length===1) ||
         Boolean($('#q-reselect'))!==(locked.length===1))throw Error('Locked plan or future seasons incorrect');
      questionnaire=null;
    }
    return;
  }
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
  if(screen==='pit'||(screen==='preparation' && variant==='assigned')){
    tab='home';
    state.questionnaire.answers=answers;
    state.distribution={status:'approved',team_id:1,revision:'test',reveal_seen:false};
    state.pit_stop_teams=state.teams.map((t,i)=>({...t,id:i+1,color:'#88ccaa'}));
    if(screen==='pit')state.questionnaire.plan_habits={nutrition:[{id:'fruit',name:'Есть фрукты'}]};
    api=async(action,data)=>{
      if(action==='preparation_confirm' && data.task==='goal' && data.plan.nutrition.fruit.action)
        return {...state,questionnaire:{...state.questionnaire,preparation:{goal:true}}};
      if(action==='distribution_reveal_seen')return {distribution:{...state.distribution,reveal_seen:true}};
      throw Error('Unexpected team reveal request');
    };
    render();
    const reveal=document.querySelector('.prep-team .prep-reveal');
    if(!reveal || document.querySelector('.prep-team a, .prep-status, .pit-scene, .side'))
      throw Error('Expected team reveal button on preparation page');
    if(screen==='preparation')return;
    reveal.click();
    const warning=document.querySelector('dialog[open]');
    if(!warning?.textContent.includes('сначала настрой') || document.querySelector('.pit-scene'))
      throw Error('Expected plan reminder before team reveal');
    warning.querySelector('[data-open-plan]').click();
    const plan=document.querySelector('dialog[open].plan-dialog');
    if(!plan)throw Error('Missing plan editor from team reminder');
    plan.querySelector('.habit-plan .btn-primary').click();
    await Promise.resolve();
    if(plan.open || !state.questionnaire.preparation?.goal)throw Error('Plan was not saved');
    document.querySelector('.prep-reveal').click();
    if(!document.querySelector('.pit-scene') || document.querySelector('[data-start]'))
      throw Error('Expected one-click team reveal');
    if(variant==='result'){
      document.querySelector('[data-skip]').click();
      await Promise.resolve();
      if(!state.distribution.reveal_seen || document.querySelector('.pit-result').hidden)
        throw Error('Expected saved team result');
    }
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
    if(screen==='extras'||screen==='review'){
      const stops=document.querySelectorAll('.q-stop');
      if(stops.length!==3)throw Error('Missing season cards');
      stops.forEach((stop,i)=>{
        const current=stop.querySelectorAll('.q-season-plan:not(.is-kept) .q-route-habit');
        const kept=stop.querySelectorAll('.is-kept .q-route-habit');
        if(current.length!==3 || !current[0].matches('.is-main') || stop.querySelector('details,.q-route-habit svg,.q-route-habit b') ||
           kept.length!==i || [...kept].some((row,j)=>row.dataset.origin!==qKeys[i-j-1]))
          throw Error('Incorrect season plan for '+qKeys[i]);
      });
    }
    if(selection==='empty')return {flow,step};
    return;
  }
  if(screen==='preparation'){
    tab='home';
    if(variant==='ready'){
      state.season_day=0;
      state.questionnaire.answers=answers;
      state.questionnaire.preparation={goal:true,rules:true};
      render();
      if(!document.querySelector('.prep-summary')?.textContent.includes('3 из 3'))
        throw Error('Missing completed preparation');
      return;
    }
    me.team='';
    state.season_start_date=variant==='closed' ? null : variant==='unassigned' ? state.today : '2027-01-06';
    if(!variant) state.marathon={items:{nutrition:{title:'Питание',status:'planned',start:state.season_start_date}}};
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
      if(document.querySelector('.prep-start-date'))throw Error('Unexpected pending start date');
      if(document.querySelector('a.prep-tile, .prep-survey a') ||
         !document.querySelector('.prep-survey')?.textContent.includes('истек') ||
         route.includes(questionnaireGoals.movement[0]) || route.includes('Цель не выбрана') ||
         !['Без трекера','Ходить пешком','Делать разминку','Ложиться в 23:00'].every(s=>route.includes(s)))
        throw Error('Incorrect read-only route');
      document.querySelector('.prep-action').click();
      const goals = document.querySelector('dialog[open]');
      if (!goals?.textContent.includes(questionnaireGoals.movement[0]))
        throw Error('Missing saved goal');
      goals.close();
      state.questionnaire.preparation={goal:true};
      render();
      if(document.querySelector('.prep-action') || !document.querySelector('.prep-next').textContent.includes('Ты завершил все обязательные шаги'))
        throw Error('Optional rules must not block readiness');
      document.querySelector('.prep-tile-expert').click();
      if(!document.querySelector('dialog[open] .prep-expert'))throw Error('Expert application locked');
      document.querySelector('dialog[open]').close();
      return;
    }
    state.questionnaire.answers=answers;
    render();
    if(document.querySelector('.side, .burger-btn, #mobile-nav') ||
       document.querySelector('.top .top-exit')?.textContent !== 'Выйти' ||
       document.querySelector('.main').offsetWidth !== document.querySelector('.layout').clientWidth)
      throw Error('Expected full-width preparation with logout in header');
    if(!variant){
      for(const index of [0,1,2,0]){
        state.season_key=qKeys[index];
        render();
        const others=['2 и 3','1 и 3','1 и 2'][index];
        const collapse=document.querySelector('.prep-seasons-toggle');
        if(collapse.getClientRects().length) throw Error('Season toggle should be hidden');
        if(document.querySelectorAll('.prep-season').length!==3 || collapse.ariaExpanded!=='true' ||
           collapse.textContent.trim()!=='Скрыть '+others+' сезоны')
          throw Error('Expected all seasons by default: '+state.season_key);
        collapse.click();
        render();
        const table=document.querySelector('.prep-route');
        const toggle=table.querySelector('.prep-seasons-toggle');
        if(table.tBodies.length!==1 || table.querySelector('.prep-season small').textContent!=='Сезон '+(index+1) ||
           table.querySelector('[data-origin]').dataset.origin!==state.season_key ||
           !table.querySelector('.prep-learn') || toggle.ariaExpanded!=='false' ||
           toggle.textContent.trim()!=='Показать '+others+' сезоны')
          throw Error('Expected only the current season after collapsing: '+state.season_key);
      }
    }
    document.querySelector('.prep-seasons-toggle[aria-expanded="false"]')?.click();
    const stops=document.querySelectorAll('.prep-season');
    if(document.querySelector('.prep-start-date, .prep .home-tracker-help'))
      throw Error('Unexpected season start details');
    const [start,route,team,info]=document.querySelectorAll('.prep > section');
    if(start.querySelector('h1')?.textContent!=='Остался 1 шаг до готовности!' ||
       route.querySelector('thead th:first-child h2')?.textContent!=='Мой маршрут регулярных действий' ||
       route.textContent.includes('Мои привычки') ||
       stops.length!==3 || !team.matches('.prep-team') || !info.matches('.prep-info') ||
       info.querySelectorAll('.prep-tile').length!==2 || info.querySelector('.prep-tile-prize'))
      throw Error('Incorrect preparation structure');
    const contact=team.querySelector('a[href^="mailto:ekaterina.solovyeva@bgplaw.com"]');
    if(variant==='unassigned' ? !contact : contact || !team.textContent.includes('формируются'))
      throw Error('Incorrect team formation status');
    if(document.querySelector('.prep-summary b').textContent!=='2 из 3' ||
       !start.querySelector('.prep-summary progress')?.offsetWidth ||
       !start.querySelector('.prep-next').textContent.includes('каждый день') ||
       start.querySelector('.prep-action[onclick="showPreparationGoals()"]')?.textContent!=='Настроить ежедневные действия →')
      throw Error('Expected completed route and pending plan');
    const edit = route.querySelector(':scope > .prep-scroll:first-child + .prep-survey a');
    if(edit?.getAttribute('href') !== questionnaireEditPath || edit.textContent !== 'Изменить маршрут' ||
       route.querySelector('.prep-survey small') || edit.hasAttribute('aria-describedby') ||
       [...route.querySelectorAll('.read-text i')].some(icon=>icon.offsetWidth))
      throw Error('Incorrect route editing controls');
    stops.forEach((stop,i)=>{
      const key=qKeys[i];
      const rows=[...route.querySelectorAll('tr[data-origin="'+key+'"]')];
      const labels=rows.map(row=>row.cells[0].textContent).join(' ');
      const group=route.querySelector('table').tBodies[i];
      if(group?.querySelector('[scope="rowgroup"] span')?.textContent!==(i+1)+' сезон · '+stop.querySelector('strong').textContent ||
         rows.some(row=>row.parentElement!==group) || route.querySelector('.prep-legend') ||
         rows.some(row=>[...row.cells].slice(1).some((cell,j)=>cell.textContent!==(j<i?'–':j===i?'Освоение':'Поддержание'))) ||
         labels.includes(qHabitGoal(answers,key)) ||
         !qHabitLabels(answers,key).every(h=>labels.includes(h.label.trimEnd().replace(/\.$/, ''))))
        throw Error('Missing personal route for '+key);
    });
    if(!variant){
      route.querySelector('.prep-seasons-toggle').click();
      const compact=route.querySelector('table');
      if(compact.tBodies.length!==1 || compact.querySelectorAll('.prep-season').length!==1 ||
         [...compact.querySelectorAll('tr:not(.prep-group)')].some(row=>row.cells.length!==2) ||
         compact.querySelector('.prep-seasons-toggle').ariaExpanded!=='false')
        throw Error('Expected only season one in the compact route');
      compact.querySelector('.prep-seasons-toggle').click();
      if(route.querySelectorAll('tbody').length!==3 || route.querySelectorAll('.prep-season').length!==3)
        throw Error('Expected all seasons after expanding the route');
      state.questionnaire.preparation={};
      api=async(action,data)=>{
        if(action==='preparation_confirm' && data.task==='maintenance'){
          state.questionnaire.excluded_maintenance={[data.origin]:{[data.habit]:{[data.season]:!data.enabled}}};
        }
        else if(action==='preparation_confirm' && data.single){
          Object.assign(state.questionnaire.plan.movement,data.plan.movement);
        }
        else if(action==='preparation_confirm')state.questionnaire.preparation[data.task]=true;
        else if(action==='questionnaire_expert_draft')return {expert_draft:data};
        else if(action==='questionnaire_expert'){
          state.expert_application=data;
          state.expert_draft=null;
        }
        else throw Error('Unexpected request '+action);
        return state;
      };
      const openTask=index=>{
        const action=['Goals','Rules','Expert'][index];
        const selector=index===0 && state.questionnaire.preparation.goal
          ? '.prep-route .prep-pick' : '.prep [onclick="showPreparation'+action+'()"]';
        document.querySelector(selector).click();
        return document.querySelector('dialog[open]');
      };
      const movement=[{id:'personal-movement-training-2',name:'Развивать гибкость и подвижность'}];
      state.questionnaire.plan_habits={nutrition:[{id:'plate',name:'Собрать тарелку'}],movement:[...movement,{id:'walk',name:'Гулять',scored:false}]};
      render();
      const keep=()=>document.querySelector('button.prep-keep[data-habit="plate"]');
      const total=()=>Number(document.querySelectorAll('.prep-route tfoot strong')[1].textContent);
      const beforeToggle=total();
      await toggleMaintenance(keep());
      if(total()!==beforeToggle-1 || !keep().classList.contains('is-off')) throw Error('Maintenance exclusion failed');
      await toggleMaintenance(keep());
      if(total()!==beforeToggle || keep().classList.contains('is-off')) throw Error('Maintenance restore failed');
      const picks=document.querySelectorAll('.prep-pick');
      if(picks.length!==3 || [...picks].some(p=>p.textContent!=='Действие не выбрано'))
        throw Error('Expected a separate pending status for each habit');
      picks[2].click();
      if(document.activeElement.closest('fieldset')?.dataset.id!=='walk')
        throw Error('Season action did not focus the selected plan');
      const focusedPlan=document.querySelector('dialog[open]');
      await new Promise(resolve=>{
        focusedPlan.addEventListener('close',resolve,{once:true});
        focusedPlan.close();
      });
      state.questionnaire.plan_habits.recovery=[
        {id:'sleep',name:'Соблюдать режим сна'},{id:'rest',name:'Отдыхать',scored:false}
      ];
      const mixed=openTask(0);
      const checkStep=(dialog,key,count)=>{
        const cards=[...dialog.querySelectorAll('fieldset')];
        if(cards.length!==count || cards.some(card=>card.dataset.season!==key) || dialog.scrollWidth>dialog.clientWidth)
          throw Error('Incorrect plan step '+key);
        return cards[0];
      };
      checkStep(mixed,'nutrition',1);
      mixed.querySelector('[value=next]').click();
      await new Promise(resolve=>setTimeout(resolve,0));
      const secondStep=document.querySelector('dialog[open]');
      const firstCard=checkStep(secondStep,'movement',2);
      const own=firstCard.querySelector('label + textarea');
      if(own.offsetHeight)throw Error('Unused custom field takes space');
      firstCard.querySelector('label').click();
      if(!own.offsetHeight)throw Error('Custom field did not open');
      firstCard.querySelector('input').click();
      secondStep.querySelector('[value=next]').click();
      await new Promise(resolve=>setTimeout(resolve,0));
      const lastStep=document.querySelector('dialog[open]');
      checkStep(lastStep,'recovery',2);
      if(lastStep.querySelector('[value=next]'))throw Error('Extra season');
      lastStep.close();
      state.questionnaire.preparation={};
      render();
      state.questionnaire.plan_habits={movement:[...movement,
        {id:'walk',name:'Гулять',scored:false},{id:'run',name:'Бегать',scored:false}]};
      state.questionnaire.plan={movement:{walk:{action:'Гулять после обеда'}}};
      state.questionnaire.plan.movement[movement[0].id]={action:'Сделать растяжку',frequency:'По вечерам'};
      state.marathon.items.movement={status:'planned',title:'Движение',start:'2027-01-27'};
      state.marathon.timezone='Europe/Moscow';
      render();
      const step=document.querySelector('.prep-route');
      const rows=step.querySelectorAll('tr[data-origin="movement"]');
      const totals=[...step.querySelectorAll('tfoot strong')].map(el=>Number(el.textContent));
      if(totals[1]!==totals[0]+3 || !step.querySelectorAll('.prep-season')[1].textContent.includes('27 янв'))
        throw Error('Incorrect cumulative count or season dates');
      if(rows.length!==3 || rows[0].querySelector('.prep-pick > span')?.textContent!=='Сделать растяжку' ||
         rows[0].querySelector('.prep-role')?.textContent!=='идет в зачет' ||
         rows[1].querySelector('.prep-role') || rows[2].querySelector('.prep-role') ||
         rows[1].querySelector('.prep-saved')?.textContent.trim()!=='Гулять после обеда' ||
         step.querySelectorAll('.prep-saved svg').length!==2 ||
         step.querySelector('tfoot tr:last-child td:nth-child(3) time')?.title!=='До конца дня 27 января (мск)' ||
         step.querySelector('tfoot tr:last-child td:nth-child(3)')?.textContent!=='27 января' ||
         getComputedStyle(rows[0].querySelector('.prep-saved')).fontWeight!=='600' ||
         getComputedStyle(rows[1].querySelector('.prep-saved')).fontWeight!=='600' ||
         getComputedStyle(rows[1].querySelector('.prep-saved')).textDecorationLine!=='none' ||
         step.textContent.includes('Гулять ·') || step.textContent.includes('Действие выбрано') ||
         !step.textContent.includes('Бегать ·'))
        throw Error('Expected only pending habits to show their directions');
      rows[1].querySelector('.prep-saved svg').dispatchEvent(new MouseEvent('click',{bubbles:true}));
      const editor=document.querySelector('dialog[open]');
      if(document.activeElement.value!=='Гулять после обеда')throw Error('Route pencil should focus the chosen action');
      const cards=[...editor.querySelectorAll('.plan-season fieldset')];
      if(cards.length!==3 || (innerWidth>=1051 && cards.some(card=>card.offsetTop!==cards[0].offsetTop)))
        throw Error('Expected three daily action cards in one row');
      if(cards[0].querySelector('.plan-choice:has(:checked) textarea').value!=='Сделать растяжку · По вечерам')
        throw Error('Missing previously saved frequency');
      cards[1].querySelector('.plan-edit').click();
      if(document.activeElement.value!=='Гулять после обеда')
        throw Error('Pencil should focus the saved action');
      const field=document.activeElement, save=cards[1].querySelector('.plan-save button');
      const status=cards[1].querySelector('[role=status]');
      if(!save.hidden)throw Error('Saved action shown as pending');
      field.value='Гулять после ужина';
      if(editor.querySelector('.plan-frequency') || editor.textContent.includes('Как часто?'))throw Error('Unexpected frequency field');
      field.dispatchEvent(new Event('input',{bubbles:true}));
      if(save.hidden || !status.textContent.includes('не сохранен'))throw Error('Missing pending status');
      save.click();
      await new Promise(resolve=>setTimeout(resolve,0));
      if(!editor.open || !save.hidden || !status.textContent.includes('Ответ сохранен') ||
         state.questionnaire.plan.movement.walk.action!==field.value || 'frequency' in state.questionnaire.plan.movement.walk || state.questionnaire.plan.movement.run)
        throw Error('Expected only the edited action to be saved in place');
      editor.querySelector('.plan-tip summary').click();
      if(!editor.querySelector('.plan-tip').open)throw Error('Missing daily action help');
      editor.querySelector('.plan-tip summary').click();
      editor.querySelector('.plan-tips > button').click();
      const schedule=editor.querySelector('.plan-schedule');
      const illustration=schedule.querySelector('img');
      await illustration.decode();
      if(!schedule.open || !illustration.clientWidth || schedule.scrollWidth>schedule.clientWidth)
        throw Error('Schedule illustration should fit the dialog');
      schedule.querySelector('button').click();
      if(schedule.open || !editor.open || field.value!=='Гулять после ужина')
        throw Error('Closing schedule help should preserve the editor');
      editor.close();
      state.questionnaire.locked_action_seasons=['movement'];
      render();
      if(document.querySelector('.prep-saved svg') || !document.querySelector('.prep-route tfoot').textContent.includes('Срок истек') || !document.querySelector('.prep-saved'))
        throw Error('Locked actions should only allow viewing');
      state.questionnaire.locked_action_seasons=[];
      delete state.marathon.items.movement;
      delete state.questionnaire.plan;
      state.questionnaire.plan_habits={movement};
      const goals=openTask(0);
      if(goals.querySelector(`a[href="${questionnaireEditPath}"]`))
        throw Error('Unexpected questionnaire edit link in daily actions');
      goals.querySelector('form[method="dialog"] button').click();
      await Promise.resolve();
      const order=pattern==='Ж' ? [0,1,2] : [2,0,1];
      for(let n=0;n<=order.length;n++){
        const done=order.slice(0,n);
        const value=2+Number(done.includes(0));
        const progress=document.querySelector('.prep-summary progress');
        const next=!done.includes(0)?'Goals':null;
        const action=document.querySelector('.prep-action');
        if(progress.value!==value || progress.max!==3 ||
           document.querySelector('.prep-summary b').textContent!==value+' из 3' ||
           (next ? action?.getAttribute('onclick')!=='showPreparation'+next+'()' : action))
          throw Error('Incorrect preparation progress or next step at '+n);
        for(const [i,key] of ['rules','expert'].entries()){
          if(document.querySelector('.prep-tile-'+key).classList.contains('is-done')!==done.includes(i+1))
            throw Error('Incorrect status for '+key);
        }
        if(n===order.length)break;
        let dialog=openTask(order[n]);
        if(order[n]===1){
          const items=dialog.querySelectorAll('.game-rules ul li');
          if(!items.length || [...items].some(item=>getComputedStyle(item).listStyleType!=='square'))
            throw Error('Expected square list markers');
          const sections=dialog.querySelectorAll('.game-rules details');
          if(sections.length!==16 || !sections[0].open || dialog.scrollTop>0)
            throw Error('Incorrect rules overview');
          for(const section of sections){
            const question=section.querySelector('summary');
            if(!question.textContent.trim().endsWith('?') || !question.nextElementSibling)
              throw Error('Expected a question and an answer');
            if(!section.open)question.click();
            if(!section.open || dialog.scrollWidth>dialog.clientWidth)
              throw Error('Rules section inaccessible or too wide');
          }
          if(dialog.querySelectorAll('.rules-example span:not(.missed)').length!==16 ||
             dialog.querySelectorAll('.rules-example .missed').length!==5)
            throw Error('Incorrect 21-day example');
          if(!dialog.querySelector('.prize-score').textContent.includes(state.me.chances+' из 7') ||
             !dialog.querySelector('.game-rules').textContent.includes('авиабилеты'))
            throw Error('Missing prize or personal chances');
          if([...dialog.querySelectorAll('details[open] meter')].map(m=>m.value).join()!=='1,3,5,7' ||
             dialog.scrollWidth>dialog.clientWidth)
            throw Error('Incorrect prize example');
        }
        if(order[n]===2){
          let form=dialog.querySelector('.prep-expert');
          const advance=()=>form.querySelector('button.btn-primary').click();
          advance();
          if(!form.querySelector('[role=alert]').textContent)throw Error('Missing topic validation');
          form.querySelector('[name=topics]').click();
          advance();
          form.elements.experience.value='Бег';
          form.elements.experience.dispatchEvent(new Event('input',{bubbles:true}));
          dialog.close();
          const owner=state.me.id;
          state.me.id='another-member';
          const other=openTask(2);
          if(other.querySelector('textarea').value || other.querySelector('input:checked'))
            throw Error('Expert draft leaked to another account');
          other.close();
          state.me.id=owner;
          dialog=openTask(2);
          form=dialog.querySelector('.prep-expert');
          if(form.querySelector('progress').value!==2 || form.elements.experience.value!=='Бег' ||
             !form.querySelector('[name=topics]:checked'))throw Error('Missing unfinished expert draft');
          advance();
          form.querySelector('[name=formats]').click();
          if(dialog.scrollWidth>dialog.clientWidth)throw Error('Expert formats too wide');
          advance();
          form.elements.recommendations.value='Иван';
          const onlineApi=api;
          api=async()=>{throw new TypeError('Failed to fetch')};
          advance();
          await new Promise(resolve=>setTimeout(resolve,0));
          api=onlineApi;
          if(!dialog.open || !form.querySelector('[role=alert]').textContent)throw Error('Missing offline error');
          dialog.close();
          window.dispatchEvent(new Event('online'));
          await new Promise(resolve=>setTimeout(resolve,0));
          if(state.expert_draft?.experience!=='Бег' || state.expert_application)
            throw Error('Expected only a draft after reconnecting');
          localStorage.removeItem(expertDraftContext().key);
          dialog=openTask(2);
          form=dialog.querySelector('.prep-expert');
          if(form.querySelector('progress').value!==4 || form.elements.recommendations.value!=='Иван' ||
             !form.querySelector('[name=formats]:checked'))throw Error('Lost offline expert application');
          advance();
        }else if(order[n]===0){
          const form=dialog.querySelector('.habit-plan');
          const [first,second,custom]=form.querySelectorAll('textarea');
          const preview=form.querySelector('output');
          if(!form.checkValidity() || preview.textContent!=='Каждый вечер делать растяжку не менее 10 минут')
            throw Error('Incorrect default action');
          const change=(field,value)=>{
            field.value=value;
            field.dispatchEvent(new Event('input',{bubbles:true}));
            if(preview.textContent!==value.trim() || !field.closest('.plan-choice').querySelector(':checked'))
              throw Error('Incorrect action preview or selection');
          };
          change(second,'Делать 3 упражнения');
          change(first,'Растягиваться 5 минут');
          change(custom,'   ');
          if(form.checkValidity())throw Error('Accepted blank custom action');
          change(custom,'Ходить пешком 20 минут');
          if(!form.checkValidity() || dialog.scrollWidth>dialog.clientWidth)throw Error('Incorrect plan layout');
          form.querySelector('.btn-primary').click();
        }else dialog.querySelector('.prep-confirm').click();
        await new Promise(resolve=>setTimeout(resolve,0));
        if(dialog.open)throw Error('Task dialog still open '+n+' '+dialog.querySelector('[role=alert]')?.textContent);
        if(order[n]===2){
          const thanks=document.querySelector('dialog[open]');
          if(!thanks?.textContent.includes('Спасибо, что готов'))throw Error('Missing expert confirmation');
          thanks.close();
          state.expert_application.updated_at='2026-12-16T10:00:00Z';
          const submitted=openTask(2);
          if(submitted.querySelector('progress').value!==1 || submitted.querySelector('[name=recommendations]').value!=='Иван')
            throw Error('Expected submitted application without draft');
          submitted.querySelector('.prep-expert .btn-primary').click();
          const edit=submitted.querySelector('[name=experience]');
          edit.value='Бег и плавание';
          edit.dispatchEvent(new Event('input',{bubbles:true}));
          submitted.close();
          const resumed=openTask(2);
          if(resumed.querySelector('[name=experience]').value!==edit.value || state.expert_application.experience!=='Бег')
            throw Error('Expected separate draft for edited expert application');
          resumed.close();
          const loginState=state;
          state=null;
          openDashboard(loginState);
          await new Promise(resolve=>setTimeout(resolve,0));
          if(state.expert_draft?.experience!==edit.value)throw Error('Missing expert sync at login');
          state.expert_draft=null;
          state.expert_application.updated_at='2026-12-16T11:00:00Z';
          const latest=openTask(2);
          if(latest.querySelector('[name=experience]').value!=='Бег')throw Error('Stale expert draft');
          latest.close();
        }
        if(n<3){
          const review=openTask(order[n]);
          if(review.querySelector('.prep-confirm'))throw Error('Duplicate confirmation');
          review.close();
        }
      }
      if(document.querySelector('.prep-action') ||
         !document.querySelector('.prep-next').textContent.includes('Все готово к старту'))
        throw Error('Expected team assignment after preparation');
    }
    return;
  }
  if(screen==='home'){
    habitWeek=null;
    tab='home';
    state.season_start_date=state.habit_check_start;
    state.questionnaire.preparation={goal:true};
    state.habit_edit_start='2026-12-14';
    if(variant==='disabled') state.habits=[];
    else state.habits.forEach((habit,i)=>habit.scored=i===0);
    state.me.progress=variant==='disabled'?0:67;
    state.users[0].tracking=variant!=='disabled';
    if(variant==='launch'){
      Object.assign(state,{today:'2026-12-16',season_start_date:'2026-12-16',
        habit_check_start:'2026-12-16',habit_edit_start:'2026-12-16',season_day:1});
      const card=document.createElement('div');
      card.innerHTML=homeWeekCard(state.today,new Map(),state.habits[0],true);
      if([...card.querySelectorAll('.home-primary .home-cell:enabled')].map(b=>b.dataset.day).join()!==
         state.today)throw Error('Only today should be editable on launch day');
      return;
    }
    render();
    if(!$('.prep-dashboard .prep-progress') || !$('.prep-ranking') ||
       $('.prep-ranking .prep-stat b').textContent!==(variant==='disabled'?'—':'25 из 25') ||
       $('.prep-ranking .prep-stat:last-child b').textContent!=='1 из 10' ||
       document.documentElement.scrollWidth>innerWidth)
      throw Error('Incorrect home summary or overflow at '+innerWidth);
    const [today,route,progress,team,ranking,info]=[...document.querySelectorAll('.prep-dashboard > section, .prep-sidebar > section')].map(el=>el.getBoundingClientRect());
    if(innerWidth>860
        ? today.right>progress.left || today.top!==progress.top || route.right>team.left ||
          today.bottom>route.top || progress.bottom>team.top || team.bottom>ranking.top ||
          info.top<ranking.bottom || info.left!==progress.left || progress.width>=today.width
        : today.bottom>progress.top || progress.bottom>route.top || route.bottom>team.top ||
          team.bottom>ranking.top || ranking.bottom>info.top)
      throw Error('Unexpected dashboard layout at '+innerWidth);
    if(innerWidth>860){
      const checkColumns=()=>{
        const left=$('.prep-dashboard > section[aria-labelledby="prep-route-title"]').getBoundingClientRect();
        const right=$('.prep-sidebar .prep-info').getBoundingClientRect();
        const main=$('.main:has(> .prep-dashboard)');
        const bottom=main.getBoundingClientRect().bottom-parseFloat(getComputedStyle(main).paddingBottom);
        const scroll=$('.prep-dashboard .prep-scroll');
        if(scroll.scrollHeight>scroll.clientHeight+1 || Math.abs(left.bottom-right.bottom)>1 ||
           Math.abs(left.bottom-bottom)>1 || left.bottom<innerHeight*.95-1 ||
           Math.abs(main.closest('.shell').getBoundingClientRect().bottom-left.bottom-innerHeight*.05)>1)
          throw Error('Dashboard columns do not fill the available height at '+innerWidth+'x'+innerHeight);
      };
      checkColumns();
      if($('.prep-seasons-toggle')){
        $('.prep-seasons-toggle').click();
        checkColumns();
        $('.prep-seasons-toggle').click();
      }
    }
    if(variant==='disabled'){
      if($('.home-cell,.prep-percent'))throw Error('Unexpected home marks without tracking');
    }else{
      const [first,second]=[...document.querySelectorAll('.prep-daily')].map(el=>el.getBoundingClientRect());
      const ring=$('.prep-percent').getBoundingClientRect();
      const stat=$('.prep-progress .prep-stat').getBoundingClientRect();
      if((innerWidth>860 ? first.right>second.left || first.top!==second.top : first.bottom>second.top) ||
         (innerWidth>=390 && (ring.right>stat.left || ring.bottom<=stat.top)))
        throw Error('Unexpected habits or progress layout at '+innerWidth);
      const current='.prep .home-cell[aria-current="date"]';
      const originalState = {...state};
      Object.assign(state,{today:'2026-12-14',season_start_date:'2026-12-12',season_day:3,
        habit_check_start:'2026-12-12',habit_edit_start:'2026-12-12'});
      render();
      if([...document.querySelectorAll('.prep .home-primary .home-cell:enabled')].map(b=>b.dataset.day).join()!==
         '2026-12-12,2026-12-13,2026-12-14')throw Error('Missing weekend marks on Monday');
      state=originalState;
      render();
      if($('.prep-summary,.prep-next .prep-link') || document.querySelectorAll('.prep .home-primary .home-cell').length!==7 ||
         document.querySelectorAll('.prep-daily .home-cell[aria-current="date"]:enabled').length!==2 ||
         $(current)?.dataset.habit!=='1' || $('.prep .home-count')?.textContent!=='0/3')
        throw Error('Expected primary week and additional daily habits on home');
      const request=api;
      api=async(action,data)=>{
        if(action!=='bot_check'||data.date!==state.today||data.habit!=='1'||!data.done)
          throw Error('Wrong home mark');
        return {...state,checks:[data]};
      };
      $(current).click();
      await new Promise(resolve=>setTimeout(resolve,0));
      api=request;
      if($(current).getAttribute('aria-pressed')!=='true'||$('.home-count').textContent!=='1/3')
        throw Error('Home mark did not update');
      api=async(action,data)=>{
        if(action!=='bot_check'||data.date!==state.today||data.habit!=='2'||!data.done)
          throw Error('Wrong daily mark');
        return {...state,checks:[...state.checks,data]};
      };
      $('.prep-daily button.home-cell').click();
      await new Promise(resolve=>setTimeout(resolve,0));
      api=request;
      if($('.prep-daily button.home-cell').ariaPressed!=='true' || $('.home-count').textContent!=='1/3' ||
         $('.prep-percent strong').textContent!=='67%')throw Error('Additional mark changed the primary result');
    }
    if(!$('.prep-route') || $('.home-dashboard,.prep-team') ||
       document.querySelectorAll('.prep-badges .earned').length!==2 ||
       document.querySelectorAll('.prep-badges .locked').length!==3 ||
       !$('.prep-awards [onclick="go(\'achievements\')"]'))
      throw Error('Expected route and personal achievements on home');
    const progressButton = ".nav [onclick=\"go('progress')\"]";
    const buttons=[...document.querySelectorAll('.section-bar .nav button')];
    const columns = innerWidth <= 480 ? 3 : 6;
    if(buttons.length!==6 || !buttons[5].textContent.includes('Лототрон') || buttons.some((button,i)=>button.offsetTop!==buttons[i-i%columns].offsetTop ||
       button.getBoundingClientRect().bottom>today.top || !button.offsetWidth))
      throw Error('Expected horizontal top navigation at '+innerWidth);
    buttons[5].click();
    if(tab!=='draw' || !$('.lottery') || $('.lottery .btn-primary'))throw Error('Expected member lottery');
    $('.section-bar '+progressButton).click();
    if(tab!=='progress' || !$('.section-bar '+progressButton).matches('[aria-current="page"]') ||
       !$('.home-tracker') || $('.prep'))throw Error('Expected tracker in progress');
    if(variant==='disabled') state.season_day=1;
    if(variant==='closed') state.season_day=21;
    if(!variant)state.checks=[{date:'2026-12-13',habit:1,done:true,season:'nutrition'}];
    if(variant==='closed'){
      state.habit_check_start='2026-11-18';
      state.season_start_date=state.habit_check_start;
      state.habit_check_end='2026-12-08';
      state.checks=[{date:state.habit_check_end,habit:1,done:true}];
    }
  }
  if(screen==='rating'){
    for (const team of state.teams) {
      team.member_count=8;
      team.portraits=Array.from({length:6},(_,rating_avatar)=>({rating_avatar}));
      team.portraits[0].avatar='assets/rating-avatars.jpg';
    }
  }
  if(screen==='rating' && variant==='tie'){
    Object.assign(state.teams[1],{progress:99,place:1});
    state.teams[9].tracking_count=0;
  }
  if(screen==='people' && variant==='disabled'){
    state.users[0].tracking=false;
  }
  expertSelected=screen==='expert'?'1':null;
  if(screen==='calendar' && variant==='four'){
    state.users=state.users.slice(0,4);
    state.team_display_name='Желтая';
    state.team_calendar.forEach((s,index)=>s.days=Array.from({length:21},(_,i)=>({
      date:`2027-0${index+1}-${String(i+1).padStart(2,'0')}`,weekday:i%7+1,future:true
    })));
  }
  tab=({home:'progress',calendar:'team',rename:'team',photo:'team',question:'experts',expert:'experts',people:'rating',avatars:'rating',answers:'admin'})[screen]||screen;
  ratingView=screen==='people'||screen==='avatars'?'people':'teams';
  ratingSeason=null;
  if(screen==='draw') [state.users[0],state.users[1]]=[state.users[1],state.users[0]];
  if(screen==='rating' && variant==='history'){
    state.season='Движение';
    state.rating_history={nutrition:{title:'Питание',my_team:'Синяя',
      teams:[{name:'Синяя',progress:57,place:1},{name:'Бирюзовая',progress:43,place:2}],
      users:[{id:me.id,progress:86},{id:null,progress:71}]}};
  }
  if(screen==='achievements' && variant==='history'){
    state.season_history=[...qStages.slice(0,3),'Весь марафон'].map((title,i)=>({
      title,days:12,progress:57,tracking_count:i===3?3:1,place:2
    }));
  }
  if(tab==='admin'){
    me.role='admin';
    adminSection='overview';adminDrafts.clear();adminFilters.clear();
    state.expert_applications={'1':{topics:['movement'],formats:['mic','activity'],experience:fill(2000),
      recommendations:'<Иван>',updated_at:'2026-12-01T10:00:00Z'}};
    const finished=variant==='report';
    state.marathon={scheduled:finished,phase:finished?'finished':'manual',timezone:'Europe/Moscow',
      items:Object.fromEntries(qKeys.map((key,i)=>[key,{title:qStages[i],
        start:finished?'2026-09-01':null,end:finished?'2026-09-21':null,status:finished?'finished':'unset'}]))};
    state.season_reports=finished?[...qKeys,'overall']:[];
    state.team_names=state.teams.map(t=>t.display_name);
    state.distribution={status:'draft',teams:state.teams.map((t,i)=>({team_id:i+1,member_ids:['1','2','3'],compatibility:.11}))};
    state.questionnaire_statuses=state.users.map((u,i)=>i%2
      ? {...u,completed:true,visit:{last:'review',screens:{garage:true,'habits-nutrition':true,review:true}}}
      : {...u,draft:true,visit:{last:'habits-nutrition',interrupted:true,screens:{garage:true,'habits-nutrition':false}}});
    state.questionnaire_config={};
  }
  render();
  if(screen==='rating'){
    const row=$('.race-portraits');
    if(!row?.querySelector('img') || row.querySelector('.race-extra')?.textContent!=='+2' || row.children.length!==7)
      throw Error('Incorrect team portraits');
  }
  if(screen==='rating' && variant==='history'){
    const live=$('.race-score').textContent;
    $('.race-seasons button').click();
    if([...document.querySelectorAll('.race-score')].map(el=>el.textContent).join()!=='57%,43%')
      throw Error('Missing archived team standings');
    $('.race-switch button:last-child').click();
    if(!$('.race-person-total')?.textContent.includes('86%') || $('.race-person-chances'))
      throw Error('Incorrect archived participant standings');
    $('.race-seasons button:last-child').click();
    if(!$('.race-person-chances'))throw Error('Missing current chances');
    $('.race-switch button').click();
    if($('.race-score').textContent!==live)throw Error('Incorrect current team standings');
    $('.race-seasons button').click();
  }
  if(screen==='rating' && variant==='tie'){
    const places=[...document.querySelectorAll('.race-place')].map(el=>el.textContent);
    if(places.length!==9 || places.slice(0,3).join()!=='P01,P01,P03') throw Error('Incorrect team places');
  }
  if(screen==='draw' && ($('.race-person-progress') || !$('.race-person-chances .race-my-team .race-avatar') ||
      document.querySelectorAll('.race-my-team .race-chance-cells .is-filled').length!==7 ||
      [...document.querySelectorAll('.race-place')].some(place=>place.textContent!=='P01')))
    throw Error('Expected only the chances board with shared first place');
  if((screen==='people' || screen==='draw') && !variant){
    const boards=screen==='draw'?[$('.race-person-chances')]:[$('.race-person-progress'),$('.race-person-chances')];
    const visible=board=>[...board.querySelectorAll('.race-position')].filter(row=>row.offsetHeight);
    const initial=boards.map(board=>visible(board).length);
    if(screen==='draw' && innerWidth>950 &&
       Math.abs($('.lottery').getBoundingClientRect().bottom - boards[0].querySelector('.race-standings-toggle').getBoundingClientRect().bottom)>1)
      throw Error('Lottery and chances rating must end at the same height');
    for(const board of boards)board.querySelector('.race-standings-toggle').click();
    boards.forEach((board,i)=>{
      if(board.querySelector('.page-controls') || visible(board).length!==board.querySelectorAll('.race-position').length)
        throw Error('Expanded rating must show every participant');
      board.querySelector('.race-standings-toggle').click();
      if(visible(board).length!==initial[i])throw Error('Rating did not collapse');
    });
  }
  if(screen==='people' && variant==='disabled'){
    if($('.race-person-progress .race-my-team') || !$('.race-person-chances .race-my-team'))
      throw Error('Opt-out should affect only the progress board');
  }
  if(screen==='home'){
    const track=$('.home-season-track');
    if(track?.children.length!==21 || track.querySelectorAll('.past').length!==state.season_day-1 ||
       track.querySelectorAll('.current').length!==1 || !track.children[state.season_day-1].matches('.current') ||
       $('.home-season-progress strong').textContent!== 'День '+state.season_day+' из 21' ||
       !$('.home-season-name svg'))
      throw Error('Incorrect season progress');
    if(variant!=='disabled'){
      const left=variant==='closed'?0:3;
      if(+$('.skip-count strong').textContent!==left ||
         +$('.score-ring').getAttribute('aria-valuenow')!==state.successful_days ||
         document.querySelectorAll('.rhythm-bars i').length!==7)
        throw Error('Incorrect progress summary');
    }
    if(!variant){
      $('.home-week-nav [data-direction="previous"]').click();
      if(!$('.home-cell[data-day="2026-12-13"]:disabled[aria-pressed=true]') ||
         $('.home-cell:enabled') || $('.home-count').textContent!=='1/7')
        throw Error('Incorrect edit window or historical count');
      $('.home-week-nav [data-direction="next"]').click();
      if(!$('.home-cell[data-day="2026-12-14"]:enabled') || !$('.home-cell[data-day="2026-12-15"]:enabled') ||
         !$('.home-cell[data-day="2026-12-16"]:enabled') || !$('.home-cell[data-day="2026-12-17"]:disabled'))
        throw Error('Incorrect three-day edit window or future date');
    }
    if(variant==='closed' && ($('.home-cell:enabled') || !$('.home-cell[aria-pressed=true]')))
      throw Error('Expected read-only marks in the final week');
    if(variant==='disabled'){
      if($('.home-cell,.home-result,.personal-calendar') || !$('.home-tracker').textContent.includes('без трекера'))
        throw Error('Unexpected tracker or result for an opted-out season');
    }else{
      if(document.querySelectorAll('.home-primary .home-habit').length!==1 ||
         document.querySelectorAll('.home-habit-group[aria-label="Дополнительные"] .home-habit').length!==2)
        throw Error('Incorrect tracker groups');
      const current=document.querySelectorAll('.home-cell[aria-current="date"]');
      if(current.length!==(variant==='closed'?0:3)) throw Error('Incorrect current day column');
      for(const cell of current){
        const header=$('.home-week-labels time[aria-current="date"]');
        if(Math.abs(cell.getBoundingClientRect().left-header.getBoundingClientRect().left)>1 ||
           getComputedStyle(cell).backgroundColor===getComputedStyle($('.home-cell')).backgroundColor)
          throw Error('Current day must be aligned and highlighted');
      }
    }
  }
  if(screen==='admin'){
    if(variant==='participant')return;
    if(document.querySelectorAll('.side .admin-sections button').length!==Object.keys(adminSections).length+2 || !$('.admin-summary'))throw Error('Missing admin overview');
    const original=state;
    const sample=[{}, {draft:true}, {draft:true,visit:{interrupted:true}},
      {completed:true,ready:true,directions:{nutrition:'weight'},habit_labels:{nutrition:['A','A','B']}},
      {completed:true,directions:{nutrition:'weight'},habit_labels:{nutrition:['B']}},
      {completed:true,ready:true}];
    state={...state,users:sample.map((_,id)=>({id,role:id===5?'admin':'member'})),
      questionnaire_statuses:sample.map((s,id)=>({...s,id}))};
    const overview=document.createElement('div');
    overview.innerHTML=adminOverview();
    state=original;
    if([...overview.querySelectorAll('.survey-breakdown dd')].map(el=>el.textContent).join()!=='1,1,1,1'
      || [...overview.querySelectorAll('.survey-rank strong')].map(el=>el.textContent).join()!=='2 · 100%,2 · 100%,1 · 50%')
      throw Error('Incorrect overview status counts or popularity');
    openAdmin('notices');
    const notice=$('[name=text]');
    notice.value='Черновик';
    notice.dispatchEvent(new Event('input',{bubbles:true}));
    state.questionnaire_statuses[0].directions={nutrition:'weight',movement:'movement-daily',recovery:1};
    state.questionnaire_statuses[1].directions={nutrition:'weight',movement:'movement-sport',recovery:2};
    const originalNames=state.users.slice(0,2).map(u=>u.name);
    state.users[0].name='Анна';
    state.users[1].name='Иван';
    state.questionnaire_statuses[0].roster_habits={nutrition:['Планировать питание'],movement:['Разминка','Ходьба']};
    state.questionnaire_statuses[1].roster_habits={nutrition:['Есть овощи'],movement:['Ходьба']};
    openAdmin('teams');
    const roster=$('.roster');
    const totals = () => [...document.querySelectorAll('.distribution-totals dd')].map(el=>el.textContent).join(',');
    const bars = document.querySelectorAll('.distribution-bars li');
    if(totals()!=='25,10,3,22' || bars.length!==10 || bars[0].querySelector('strong').textContent!=='3 чел.' ||
       !bars[0].closest('section').nextElementSibling.contains(roster))
      throw Error('Wrong distribution summary');
    if(roster.querySelector('strong').textContent.replace(/\s/g,'')!=='11%' || roster.querySelectorAll('.roster-common .roster-chip').length!==1)
      throw Error('Incorrect direction matches');
    const directions=roster.querySelector('td .roster-seasons');
    const rosterSeasons=[...directions.querySelectorAll('.roster-season')];
    if(rosterSeasons.length!==3 || rosterSeasons.some((el,i)=>!el.offsetHeight || !el.innerText.includes((i+1)+' сезон · '+qStages[i])) ||
       !rosterSeasons[0].innerText.includes('Планировать питание') || !rosterSeasons[1].innerText.includes('Разминка') ||
       !rosterSeasons[2].innerText.includes('Нет данных') || directions.innerText.includes(questionnaireGoals.recovery[0]))
      throw Error('Roster should show each season and its direction immediately');
    const shared=roster.querySelector('tbody tr td:nth-child(7)').innerText;
    if(!shared.includes('Ходьба') || !shared.includes('Иван') || shared.includes('Анна') || shared.includes('Питание') || roster.innerText.includes('Хочу изменить вес'))
      throw Error('Expected only shared habits and teammates');
    roster.querySelector('.roster-directions summary').click();
    const common=roster.querySelector('.roster-common').innerText;
    if(!common.includes('Ходьба') || !common.includes(state.users[0].name) || !common.includes(state.users[1].name) || common.includes('Разминка'))
      throw Error('Expected team habit summary with both names');
    roster.querySelector('.roster-name').click();
    if(!roster.querySelector('.scroll').hidden)throw Error('Roster should collapse');
    roster.querySelector('.roster-edit').click();
    if(!roster.querySelector('select').offsetWidth)throw Error('Missing team selector');
    state.questionnaire_statuses.slice(0,2).forEach((s,i)=>{
      delete s.directions;
      delete s.roster_habits;
      state.users[i].name=originalNames[i];
    });
    if($('#bgp-team-count').value!=='10')throw Error('Wrong draft size');
    state.distribution.teams[1].member_ids=['4'];
    state.distribution.teams[2].member_ids=[];
    state.distribution.status='approved';
    openAdmin('teams');
    const widths=[...document.querySelectorAll('.distribution-bars li > div > div')].map(el=>parseFloat(el.style.width));
    if(totals()!=='25,10,4,21' || widths[0]!==100 || Math.round(widths[1])!==33 || widths[2]!==0)
      throw Error('Distribution summary did not update');
    if($('.roster-edit, .roster-move'))throw Error('Approved roster editable');
    if(!$('#bgp-team-count').disabled || $('#bgp-team-count').value!=='10')throw Error('Wrong approved size');
    openAdmin('notices');
    if($('[name=text]').value!=='Черновик')throw Error('Lost notice draft');
    Object.assign(state.users[0],{city:'Казань',department:'Продажи'});
    Object.assign(state.questionnaire_statuses[0],{last_advanced:'garage',habit_counts:{nutrition:[1,2]}});
    openAdmin('people','');
    const firstRow=$('.people-list tbody tr:not([hidden])');
    if(firstRow.cells[1].textContent!=='Казань' || firstRow.cells[2].textContent!=='Продажи' ||
      firstRow.cells[6].textContent!=='Питание · диагностика' || firstRow.cells[7].textContent!=='1 / 2' ||
      firstRow.cells[11].textContent!=='Да' || firstRow.cells[13].textContent!=='Нет')throw Error('Incorrect participant details');
    if(document.documentElement.scrollHeight>innerHeight || $('.side').scrollHeight>$('.side').clientHeight+1)
      throw Error('Participants height '+[innerWidth,innerHeight,document.documentElement.scrollHeight,$('.side').scrollHeight,$('.side').clientHeight]);
    openAdmin('people','completed');
    const visible = [...document.querySelectorAll('.people-list tbody tr:not([hidden])')];
    if(!visible.length || visible.some(row=>row.dataset.questionnaireStatus!=='completed') ||
      (visible.length!==12 && !$('.admin-paging span').textContent.endsWith('из 12')))throw Error('Incorrect status filter');
    const root=document.documentElement;
    if(root.scrollHeight>innerHeight || root.scrollWidth>innerWidth || $('.people-list .scroll').scrollWidth>$('.people-list .scroll').clientWidth+1)
      throw Error('Participants overflow '+[innerWidth,innerHeight,root.scrollWidth,root.scrollHeight,visible.length,$('.people-list').getBoundingClientRect().bottom]);
    if(innerWidth===1000){
      const save=downloadBlob;
      let file;
      downloadBlob=(blob,name)=>{file={blob,name}};
      try {
        await $('#export-participants').onclick();
        if(file?.name!=='bgp_participants_2026-12-16.xlsx' || await file.blob.slice(0,2).text()!=='PK')
          throw Error('Missing participants XLSX');
      } finally {downloadBlob=save}
    }
    const search=$('[data-filter=query]');
    search.value='NoMatchingLogin';search.oninput();
    if($('.admin-participants-empty').hidden)throw Error('Search failed');
    if(!$('#export-participants').disabled)throw Error('Empty export enabled');
    state.questionnaire_statuses[0].directions={nutrition:'weight',recovery:'recovery-satisfied'};
    openAdmin('survey');
    if(innerWidth===1000){
      const main={id:'a',name:'Обед',scored:true};
      const record={id:'1',name:'Анна',city:'Казань',department:'Продажи',rules:true,updated_at:'2026-12-01T22:00:00Z',
        answers:{expert_willingness:'yes'},expert:{topics:['movement'],experience:'Бег',formats:['workshop']},
        habits:{nutrition:[main,{id:'personal-custom-123',name:'Вода',scored:false}],
          movement:[{id:'m',name:'Бег'},{origin:'nutrition',source_id:'a'}],recovery:[]},
        plan:{nutrition:{a:{action:'Готовить'},'personal-custom-123':{action:'Пить воду'}}}};
      const [users,habits,experts]=questionnaireSheets([record]);
      if(users.data.length!==3 || users.data[0][12].value!==2 || users.data[0][13].value!=='Настроен' ||
        users.data[1][14].value!=='Частично' || users.data[2][12].value!==0 ||
        habits.data.length!==3 || habits.data[0][10].value!=='Вкл' || habits.data[1][10].value!=='Выкл' ||
        habits.data[1][5].value!=='Да' || habits.data[1][6].value!=='Пить воду' ||
        experts.data.length!==1 || experts.data[0][5].value!=='Провести мастер-класс')throw Error('Incorrect survey sheets');
      const save=downloadBlob,request=api;
      let file;
      try {
        api=async path=>{if(path!=='questionnaire_export')throw Error(path);return [record]};
        downloadBlob=(blob,name)=>{file={blob,name}};
        await $('button[onclick*="exportAnswers"]').onclick();
        if(file?.name!=='bgp_ankety_2026-12-16.xlsx' || !(await file.blob.text()).includes('xl/worksheets/sheet3.xml'))
          throw Error('Missing survey workbook');
      } finally {downloadBlob=save;api=request}
    }
    const seasons = [...$('.admin-table tbody tr').cells].slice(2,5).map(cell=>cell.textContent);
    if(!seasons[0].includes('Хочу изменить вес') || !seasons[0].includes('Действий · 3') ||
       seasons[1]!=='—' || !seasons[2].includes('Действий · 0'))throw Error('Incorrect survey seasons '+seasons);
    if(!$('.admin-table button[data-id]') || $('.btn-danger'))throw Error('Incorrect questionnaire actions');
    openAdmin('settings');
    if(!$('.main .btn-danger'))throw Error('Missing reset');
    openAdmin('draw');
    if(!$('.chance-entry'))throw Error('Missing chance editor');
    const originalUsers=state.users;
    const extraCount=innerWidth===1000?275:1;
    state.users=originalUsers.concat(Array.from({length:extraCount},(_,i)=>({...originalUsers[0],id:'extra'+i,login:'extra'+i})));
    if(innerWidth===1000){
      adminFilters.delete('people');
      openAdmin('people');
      const sort=$('[data-filter=sort]');
      sort.value='progress';sort.oninput();
      const save=downloadExcel;
      let data;
      downloadExcel=(sheet,name,headers,widths,rows)=>{data=rows};
      try {
        await $('#export-participants').onclick();
        if(data.length!==300 || data[0].length!==7 || data[0][3].value!==0.24 || data.at(-1)[1].value!=='extra274')
          throw Error('Incorrect participants export order or pagination');
        $('.admin-questionnaire-toggle').checked=false;
        const query=$('[data-filter=query]');
        query.value='extra274';query.oninput();
        await $('#export-participants').onclick();
        if(data.length!==1 || data[0].length!==5)throw Error('Incorrect export filters or columns');
      } finally {downloadExcel=save}
    }
    openAdmin('draw');
    $('[data-next]').click();
    const editor=$('tr:not([hidden]) .chance-entry');
    if(editor.elements.namedItem('id').value!=='extra0')throw Error('Incorrect page');
    const value=editor.elements.namedItem('value');
    value.value='4';
    value.dispatchEvent(new Event('input',{bubbles:true}));
    openAdmin('overview');
    openAdmin('draw');
    const restored=$('tr:not([hidden]) .chance-entry');
    if(restored.elements.namedItem('value').value!=='4')throw Error('Lost chance draft');
    const oldApi=api;
    api=async(action,body)=>{
      if(action!=='chances'||body.id!=='extra0'||body.value!=='4')throw Error('Incorrect chance request');
      state.users[25].chances=4;
      return state;
    };
    await restored.onsubmit({preventDefault(){}});
    if($('.chance-entry[data-edited]')||state.users[25].chances!==4)throw Error('Chance was not saved');
    api=oldApi;
    state.users=originalUsers;
    state.draw.finalized=true;
    openAdmin('draw');
    if($('.chance-entry'))throw Error('Finalized chances editable');
    openAdmin('analytics');
    const beforeAnalytics=state.questionnaire_statuses;
    const reportMembers=adminMembers();
    state.questionnaire_statuses=[
      {id:reportMembers[0].id,completed:true,screen_ms:{garage:20000,review:55000},returns:2,last_activity:'2026-10-10T09:00:00Z'},
      {id:reportMembers[1].id,draft:true,visit:{interrupted:true},screen_ms:{garage:40000}}
    ];
    openAdmin('analytics');
    const metrics=[...document.querySelectorAll('.survey-stats dd')].map(el=>el.textContent);
    if(metrics[0]!=='1 мин 15 с'||metrics[1]!=='50%'||metrics[2]==='—'||metrics[3]!=='2'||$('.survey-times dd').textContent!=='30 с')throw Error('Survey metrics '+metrics);
    state.questionnaire_statuses=beforeAnalytics;
    openAdmin('experts');
    if($('.expert-admin details[open]'))throw Error('Expert editors should start collapsed');
    const category=$('.expert-admin-filters select');
    category.value='Движение';
    category.onchange();
    if(document.querySelectorAll('.expert-admin-row:not([hidden])').length!==4)throw Error('Expert category filter');
    const expertQuery=$('.expert-admin-filters input');
    expertQuery.value='нет такого эксперта';
    expertQuery.oninput();
    if($('.expert-admin-empty').hidden)throw Error('Expert search');
    expertQuery.value='';
    expertQuery.oninput();
    $('.expert-admin-row:not([hidden]) summary').click();
    const help=$('.expert-admin-row[open] textarea[name=help]');
    help.value='Черновик';
    help.dispatchEvent(new Event('input',{bubbles:true}));
    openAdmin('overview');
    openAdmin('experts');
    if($('.expert-admin-row[open] textarea[name=help]')?.value!=='Черновик')throw Error('Lost expert draft');
    $('.expert-admin-row[open] button[type=reset]').click();
    if($('.expert-admin-row[open]'))throw Error('Expert cancel');
    state.experts=[];
    openAdmin('experts');
    $('.expert-response button[data-id]').click();
    const creation=$('form[data-api="expert_admin"]');
    if(!creation.closest('details').open || !creation.offsetWidth)throw Error('Hidden assignment form');
    if(creation.elements.user_id.value!=='1')throw Error('Incorrect applicant account');
    if(creation.elements.category.value!=='Движение')throw Error('Incorrect applicant category');
    // Single-line inputs strip line breaks, including those in the multiline stress fixture.
    if(creation.elements.namedItem('name').value!==name.replace(/[\r\n]/g,''))throw Error('Incorrect applicant name');
    const response=$('.expert-response');
    response.open=true;
    if(!['Движение','открытого микрофона','совместную активность','<Иван>',fill(2000)].every(s=>response.textContent.includes(s)))
      throw Error('Missing expert application fields');
    openAdmin('seasons');
    if(variant==='report'){
      if($('#season-schedule input:enabled')) throw Error('Finished schedule must be locked');
      const unlock = $('#season-schedule [data-unlock]');
      unlock.click();
      if ($('#season-schedule input:disabled') || $('#season-schedule [type=submit]').hidden)
        throw Error('Season dates did not unlock');
      $('#start-nutrition').value='2026-08-01';
      unlock.click();
      if ($('#season-schedule input:enabled') || $('#start-nutrition').value!=='2026-09-01')
        throw Error('Lock did not restore saved dates');
      api=async()=>({title:'Весь марафон',start:'2026-09-01',end:'2026-11-02',
        members:[{id:'member-1',name,place:1,days:63,tracking_count:3,progress:100}],teams:state.teams});
      await $('[data-report="overall"]').onclick();
      if(!$('#season-report').textContent.includes('63 из 63')) throw Error('Missing archived scores');
      const originalDownload=HTMLAnchorElement.prototype.click;
      let blob;
      try {
        HTMLAnchorElement.prototype.click=function(){
          if(this.download!=='bgp_experts_2026-12-16.xlsx')throw Error('Incorrect export filename');
          blob=fetch(this.href).then(r=>r.arrayBuffer());
        };
        openAdmin('experts');
        await $('#export-experts').onclick();
        const bytes=new Uint8Array(await blob);
        if(bytes[0]!==80 || bytes[1]!==75 || bytes.length<1000 || $('#export-experts').disabled)
          throw Error('Missing expert XLSX download');
        HTMLAnchorElement.prototype.click=function(){blob=fetch(this.href).then(r=>r.text());};
        openAdmin('analytics');
        await $('[data-report="overall"]').onclick();
        $('#season-report button').click();
        const csv=await blob;
        if(!csv.includes('"Команда"') || !csv.includes('"member-1"') || !csv.includes('"63 из 63"'))
          throw Error('Incomplete season export');
      }finally{HTMLAnchorElement.prototype.click=originalDownload;}
    }else{
      const input=$('#start-nutrition');
      input.value='2027-01-01';
      input.dispatchEvent(new Event('change',{bubbles:true}));
      if($('#start-movement').value!=='2027-01-22'||$('#start-recovery').value!=='2027-02-12')
        throw Error('Incorrect season dates');
      const form=$('#season-schedule');
      if(!form.checkValidity())throw Error('Valid season dates rejected');
      api=async(action,body)=>{
        if(action!=='season_schedule'||body.starts.nutrition!=='2027-01-01'||body.starts.recovery!=='2027-02-12')
          throw Error('Schedule request mismatch');
        return state;
      };
      await form.onsubmit({preventDefault(){}});
      if($('#season-schedule [role=status]').textContent!=='Расписание сохранено')throw Error('Schedule was not saved');
    }
  }
  if(screen==='team'){
    if($('.team-shared,.team-chat-btn'))throw Error('Unexpected team controls');
    const cards=document.querySelectorAll('.team-directions');
    for(const [index,common,expected,direction] of [
      [0,{nutrition:'healthier'},'У тебя все получится!','Пить воду'],
      [0,null,'У тебя все получится!'],
      [1,{movement:'movement-daily'},'Хочу больше двигаться'],
      [2,{recovery:1},'Спать свою норму часов'],
      [3,[],'нет совпадений'],
      [3,{nutrition:'satisfied'},'нет совпадений'],
      [4,null,'нет данных'],
      [1,{movement:'movement-daily'},'Больше ходить','Больше ходить']
    ]){
      state.users[index].team_profile={common_goals:common,common_direction:direction};
      cards[index].click();
      const match=cards[index].textContent;
      if($('dialog[open]') || !match.includes(expected) || (index===1 && !match.includes(direction?'Браво! У вас общая цель!':'Кажется, что вы движетесь в одном направлении')))
        throw Error('Missing team match '+expected);
      cards[index].click();
      if(cards[index].textContent || cards[index].ariaExpanded!=='false')throw Error('Photo not restored');
    }
  }
  if(screen==='rename')$('.team-edit').click();
  if(screen==='avatars')openRaceAvatarPicker();
  if(screen==='photo'){
    const edit=$('.team-member .team-photo-edit');
    const box=edit.getBoundingClientRect();
    if(document.querySelectorAll('.team-photo-edit').length!==1 || !edit.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)))throw Error('Missing photo overlay');
    edit.click();
    $('.team-photo-preview').hidden=false;
  }
  if(screen==='expert') $('.colleague-story summary')?.click();
  if(screen==='question') expertQuestion('1');
  if(screen==='question'||screen==='team-chat'){
    const field=$('.expert-question textarea, .team-chat input');
    field.value=fill(field.maxLength);
    field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  if(screen==='calendar'){
    const calendar=$('.team-roster + .team-stats + .team-calendar');
    if(!calendar?.offsetHeight || !$('.team-roster').offsetHeight || $('.calendar-open,.calendar-back'))throw Error('Missing inline telemetry');
    const filter=$('.team-calendar-filter');
    filter.selectedIndex=filter.selectedIndex===1?2:1;
    filter.dispatchEvent(new Event('change'));
    if($('.calendar-season') || calendar.querySelectorAll('thead th').length!==22)throw Error('Expected one row of dates');
    const firstDay=state.team_calendar.find(s=>s.key===filter.value).days[0];
    if(calendar.querySelector('thead th[title]').title!==(firstDay?.date || ''))throw Error('Incorrect calendar season');
    const roster=$('.team-roster').getBoundingClientRect();
    const stats=$('.team-stats').getBoundingClientRect();
    if(stats.top<roster.bottom || stats.bottom>calendar.getBoundingClientRect().top)throw Error('Expected stats between portraits and telemetry');
  }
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
  const routeTitle=document.querySelector('.q-map-heading #q-title');
  if(routeTitle && routeTitle.getBoundingClientRect().top-header.getBoundingClientRect().bottom>innerHeight*.04)
    errors.push('Excess space above route title');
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
  const admin=document.querySelector(".admin-shell");
  const scene=document.querySelector('.pit-scene');
  if(scene){
    if(document.querySelector('.pit-logo').getBoundingClientRect().top>innerHeight*.02)errors.push('Low pit logo');
    for(const item of document.querySelectorAll('.pit-card > :not(.pit-scene)')){
      if(item.offsetHeight && item.getBoundingClientRect().top<scene.getBoundingClientRect().bottom)errors.push('Content beside pit scene');
    }
  }
  const routeScroll=document.querySelector('.prep-scroll');
  if(routeScroll && (routeScroll.scrollHeight>routeScroll.clientHeight ||
     getComputedStyle(routeScroll).overflowY!=='hidden'))errors.push('Vertical scroll in preparation route');
  const directory = document.querySelector('.community');
  if (directory?.querySelector('#expert-results') && (directory.querySelectorAll('.colleague').length!==12 ||
      directory.querySelector('.page-controls'))) errors.push('Incomplete expert directory');
  if((!directory && !banners && !admin && !routeScroll && root.scrollHeight>innerHeight)||root.scrollWidth>innerWidth)errors.push([root.scrollWidth,root.scrollHeight]);
  const track=document.querySelector('.team-track');
  if(track?.children.length===4 && Math.abs(track.lastElementChild.getBoundingClientRect().right-track.getBoundingClientRect().right)>1)errors.push('Uneven team roster');
  for(const el of document.querySelectorAll('dialog[open],.team-messages,.team-calendar-scroll,.scroll,.q-habit-card,.team-member')){
    if(el.offsetHeight&&(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1))errors.push(el.classList[0]);
  }
  const active = document.querySelector('dialog[open]') || document;
  for(const button of active.querySelectorAll('button,a,select')){
    if(!button.offsetHeight||button.closest('.team-track'))continue;
    if(routeScroll && active===document)button.scrollIntoView({block:'nearest',behavior:'instant'});
    if(banners?.contains(button) || ((admin || directory) && active===document))button.scrollIntoView({block:'center',behavior:'instant'});
    const r=button.getBoundingClientRect();
    if(r.bottom>innerHeight+1||r.top< -1||r.right>innerWidth+1||r.left< -1)errors.push(button.className||button.tagName);
    if(!button.disabled && button.matches('.q-controls button,.page-controls button,.btn-primary,.team-chat-btn,.text-entry button,.text-reader button,.nav button')){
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
  await call('Page.bringToFront');
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await call('Page.navigate',{url:pathToFileURL(path.join(temp,'test.html')).href});
  await new Promise(resolve=>setTimeout(resolve,500));
  await evaluate('window.fixture='+fixture.toString()+';window.checkLayout='+check.toString()+';true');
  let count=0;
  if(!process.env.LAYOUT_SCREEN || process.env.LAYOUT_SCREEN==='plan'){
    for(const [width,height] of [[960,580],[960,640],[1000,580],[1120,660],[1280,610],[1024,768],[1280,720],[1366,650],[1440,754],[1920,1080],[2878,1530]]){
      await call('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
      await evaluate("fixture('preparation:unassigned','Ответ ')");
      count+=await evaluate(`(async()=>{
        let checks=0;
        for(const goal of ['variety','healthier']){
          const habits=qHabitCatalog.nutrition[goal].slice(0,3)
            .map((h,i)=>({id:'personal-'+h.id,name:h.label,scored:i===0}));
          if(habits.length!==3)throw Error('Missing plan examples');
          for(let count=1;count<=3;count++){
            state.questionnaire.plan_habits={nutrition:habits.slice(0,count),movement:[{id:'walk',name:'Гулять'}]};
            showPreparationGoals('nutrition');
            const dialog=document.querySelector('dialog[open].plan-dialog');
            await document.fonts.ready;
            for(const custom of [false,true]){
              if(custom)dialog.querySelector('.plan-choice input[value="-1"]').click();
              const bottom=dialog.querySelector('.plan-footer').getBoundingClientRect().bottom;
              if(dialog.scrollWidth>dialog.clientWidth || dialog.scrollHeight>dialog.clientHeight || bottom>innerHeight)
                throw Error(['Plan overflow',innerWidth,innerHeight,goal,count,custom,dialog.scrollHeight,bottom].join(' '));
              checks++;
            }
            dialog.close();
          }
        }
        return checks;
      })()`);
    }
  }
  if(!process.env.LAYOUT_SCREEN || process.env.LAYOUT_SCREEN==='home'){
    for(const width of [320,390,768]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:844,mobile:false,deviceScaleFactor:1});
      await evaluate(`(async()=>{
        await fixture('home','Ж');
        await document.fonts.ready;
        state.checks=[
          {habit:1,date:state.today,done:true,season:'nutrition'},
          {habit:2,date:state.today,done:false,season:'nutrition'},
          {habit:3,date:state.today,done:true,season:'movement'}
        ];
        render();
        const calendar=()=>document.querySelector('.personal-calendar');
        const rows=calendar().querySelectorAll('tbody tr');
        if(rows.length!==3 || rows[0].cells.length!==8 ||
          !rows[0].cells[2].querySelector('.calendar-done') ||
          !rows[1].cells[2].querySelector('.calendar-missed') ||
          !rows[2].cells[2].querySelector('.calendar-unmarked') ||
          !rows[0].cells[3].querySelector('.calendar-future') ||
          calendar().querySelector('.calendar-partial') || document.documentElement.scrollWidth>innerWidth)
          throw Error('Incorrect personal telemetry at '+width);
        for(const week of [0,1,2]){
          calendar().querySelectorAll('.personal-weeks button')[week].click();
          if(calendar().querySelector('thead th:nth-child(2)').firstChild.textContent!==String(week*7+1))
            throw Error('Incorrect telemetry week');
        }
        for(const el of document.querySelectorAll('.home-heading,.home-result,.home-season-progress')){
          if(el.scrollWidth>el.clientWidth+1)throw Error('Home overflow '+el.className+' '+innerWidth);
        }
        const sample={...state,season_day:1,checks:[]};
        const expect=left=>{
          const actual=remainingSkips(sample,homeChecks(sample));
          if(actual!==left)throw Error('Expected '+left+' skips, got '+actual);
        };
        expect(5);
        sample.checks.push({date:sample.today,habit:2,done:false});
        expect(5);
        sample.checks.push({date:sample.today,habit:1,done:false});
        expect(4);
        sample.checks.push({date:sample.today,habit:1,done:true});
        expect(5);
        sample.season_day=7;
        expect(0);
        sample.season_day=21;
        sample.checks=Array.from({length:20},(_,i)=>({date:homeDay(homeDate(sample.today,-i-1)),habit:1,done:true}));
        expect(1);
        sample.checks.push({date:sample.today,habit:1,done:true});
        expect(0);
        return true;
      })()`);
    }
    await call('Emulation.setDeviceMetricsOverride',{width:1366,height:850,mobile:false,deviceScaleFactor:1});
    await evaluate(`(async()=>{
      await fixture('home','Ж');
      state.me.role='admin';
      state.draw={finalized:true};
      state.users=[{id:'2',role:'member',chances:3}];
      go('draw');
      const request=api, confirmDraw=window.confirm;
      try {
        window.confirm=()=>true;
        api=async action=>{
          if(action!=='draw_winner')throw Error(action);
          return {...state,draw:{finalized:true,winner:{name:'Тест',login:'test',ticket:2,total:3,date:new Date()}}};
        };
        await runLottery($('.lottery .btn-primary'));
        if($('.lottery strong')?.textContent!=='Тест' || $('.lottery button'))throw Error('Missing lottery result');
      } finally { api=request; window.confirm=confirmDraw; }
      return true;
    })()`);
  }
  if(!process.env.LAYOUT_SCREEN || process.env.LAYOUT_SCREEN==='expert'){
    for(const width of [390,1366]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:800,mobile:false,deviceScaleFactor:1});
      await evaluate(`(async()=>{
        await fixture('experts','Тест');
        state.experts=[
          {id:'a',name:'Анна',category:'Питание',tags:'Обеды',help:'Готовлю дома'},
          {id:'b',name:'Иван',category:'Движение',secondary:'Восстановление',tags:'Бег, Сон',help:'Бегаю по утрам',competencies:'Первый марафон'},
          {id:'c',name:'Петр',category:'Движение',tags:'Сон',active:false}
        ];
        state.questionnaire.answers={habit_route:{recovery:{goal:'recovery-sleep'}}};
        render();
        if(document.documentElement.scrollWidth>innerWidth || $('.story-link').dataset.id!=='b' ||
          !$('.goal-match') || document.querySelectorAll('.colleague').length!==2)throw Error('Expert ranking');
        $('.community-tools button:last-child').click();
        const field=$('#expert-search');
        field.value='БЕГ';
        field.oninput();
        if(document.querySelectorAll('.colleague').length!==1)throw Error('Topic filter');
        const image=$('.colleague-id');
        image.scrollIntoView({block:'center'});
        const rect=image.getBoundingClientRect();
        document.elementFromPoint(rect.left+10,rect.top+10).click();
        if(!$('.colleague-story')?.textContent.includes('Первый марафон'))throw Error('Expert story');
        $('.community > button').click();
        if($('#expert-search').value!=='БЕГ' || !$('.community-tools button:last-child[aria-pressed=true]'))throw Error('Filters lost');
        $('.community-count button').click();
        if(document.querySelectorAll('.colleague').length!==2)throw Error('Reset filters');
      })()`);
    }
  }
  if(!process.env.LAYOUT_SCREEN || process.env.LAYOUT_SCREEN.startsWith('habits')){
    await evaluate(`(async()=>{
      const {flow,step}=await fixture('habits-nutrition:0:empty','Ж');
      const form=$('#questionnaire-form'), next=form.querySelector('[type=submit]');
      const cache=qCacheDraft, save=qSaveDraft;
      try {
        qCacheDraft=qSaveDraft=()=>{};
        bindQHabitChoices(flow,step,form,error=>{if(error)throw Error(error)});
        const type=value=>{
          $('[data-custom-edit]').click();
          const field=$('[data-habit-custom]');
          field.value=value;
          field.dispatchEvent(new Event('input',{bubbles:true}));
          if(!next.disabled || field.closest('.text-entry'))throw Error('Unexpected custom editor state');
        };
        const labels=()=>qHabitLabels(flow.answers,step.key);
        type('  Сервировать стол  ');
        if(labels().length)throw Error('Premature selection');
        $('[data-custom-save]').click();
        if(next.disabled || !$('.q-own-card .q-habit-check') || labels()[0].label!=='Сервировать стол')throw Error('Missing custom habit');
        type('Отменить');
        $('[data-custom-cancel]').click();
        if(labels()[0].label!=='Сервировать стол')throw Error('Cancel changed habit');
        type('Готовить дома');
        $('[data-custom-save]').click();
        if(labels().length!==1 || labels()[0].label!=='Готовить дома')throw Error('Edit failed');
        $('[data-habit-pick="custom"]').click();
        if(labels().length || !next.disabled || $('.q-own-card'))throw Error('Delete failed');
      } finally {qCacheDraft=cache;qSaveDraft=save}
    })()`);
  }
  const screens='login banner intro service welcome diagnostics garage movement recovery habits-nutrition habits-movement habits-recovery nutrition experience description review extras workshop pit preparation:assigned home team rename photo calendar team-chat experts expert question rating people avatars draw achievements admin answers'.split(' ');
  for(const key of ['nutrition','movement','recovery']){
    for(let i=0;i<4;i++)screens.push('habits-'+key+':'+i);
  }
  for(let i=1;i<=6;i++)screens.push('diagnostics:'+i);
  screens.push('registration:closed','registration:started','registration:assign','registration:active','registration:finished');
  screens.push('admin:report','achievements:history','home:disabled','home:closed','rating:tie','people:disabled','pit:result','preparation','preparation:closed','preparation:unassigned','preparation:ready');
  screens.push('rating:history','home:launch');
  screens.push('calendar:four');
  const desktopScreens=[...screens,'legacy:movement','legacy:recovery','legacy:expert','legacy:review'];
  for(let i=1;i<9;i++)desktopScreens.push('intro:'+i);
  for(const key of ['nutrition','movement','recovery']){
    for(let i=0;i<4;i++){
      desktopScreens.push('habits-'+key+':'+i+':empty');
      if(i<3)desktopScreens.push('habits-'+key+':'+i+':last');
    }
  }
  desktopScreens.push(...await evaluate("Object.entries(questionnaireQuestions).flatMap(([key,goals])=>goals.flatMap((questions,i)=>questions.map((_,j)=>'legacy:'+key+'-'+(i+1)+'-'+j)))"));
  const sizes=[[1000,580],[1024,768],[1024,1366],[1280,1024],[2880,1530],[2560,1440],[3840,2160],[3440,1440],[1920,1200],[1600,1200],[1920,1080],[1920,940],[1920,880],[1920,810],[1600,900],[1600,850],[1536,761],[1536,710],[1366,681],[1366,650],[1280,610],[1200,580]];
  for(const [width,height] of sizes){
    await call('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
    for(const pattern of process.env.LAYOUT_QUICK ? ['Ответ на вопрос '] : ['Ж','Ответ на вопрос ','Я\n']){
      for(const screen of height>=1080 ? desktopScreens : screens){
        if(process.env.LAYOUT_SCREEN && !screen.startsWith(process.env.LAYOUT_SCREEN))continue;
        await evaluate('fixture('+JSON.stringify(screen)+','+JSON.stringify(pattern)+')');
        await evaluate(`Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll('.product-intro__image,.q-habit-film-frames img,.welcome-banners img'),img=>img.decode())]).then(()=>new Promise(r=>requestAnimationFrame(()=>r(true))))`);
        const errors=await evaluate('checkLayout()');
        count++;
        if(errors.length){console.log(width,height,pattern[0],screen,errors);process.exitCode=1;}
      }
    }
  }
  if(!process.env.LAYOUT_SCREEN || 'registration:closed'.startsWith(process.env.LAYOUT_SCREEN)){
    await evaluate(`(async()=>{
      await fixture('registration:closed','Ответ ');
      const contact='.registration-actions a[href^="mailto:ekaterina.solovyeva@bgplaw.com"]';
      if(!$(contact))throw Error('Missing organizer contact');
      $('#watch-intro').click();
      $('.welcome-banners__cta').click();
      for(let i=0;i<100 && !$('.product-intro');i++)await new Promise(r=>setTimeout(r,50));
      $('.product-intro__skip').click();
      $('.product-intro__join').click();
      if(!$(contact) || $('.login h1')?.textContent!=='Спасибо!' || $('#questionnaire-form'))
        throw Error('Expected organizer contact after intro');
      history.replaceState(null,'',location.href.split('#')[0]);
    })()`);
  }
  if(!process.env.LAYOUT_SCREEN || 'admin:participant'.startsWith(process.env.LAYOUT_SCREEN)){
    await evaluate(`(async()=>{
      await fixture('banner','Ж');
      state.journey_generation='initial';
      state.questionnaire.completed=false;
      const events=new Set();
      api=async(action,body)=>{
        if(action==='journey' && body.owner===state.me.id)body.steps.forEach(e=>events.add(e));
        return {};
      };
      renderWelcomeBanners();
      for(const panel of document.querySelectorAll('.welcome-banners > :not(button),.welcome-banners__cta')){
        panel.scrollIntoView({block:'center',behavior:'instant'});
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      }
      renderProductIntro();
      $('.product-intro__skip').click();
      flushJourney();
      for(const key of ['banner1','banner2','banner3','banner4','banner5','banner6','cta','scene1','skip1','card']){
        if(!events.has(key))throw Error('Missing event '+key+' in '+[...events]);
      }
    })()`);
    for(const [width,height] of [[320,568],[320,844],[390,844],[1280,800]]){
      await call('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:1});
      await evaluate(`(async()=>{
        await fixture('admin:participant','Ж');
        openAdmin('funnel');
        if(!$('.jf') || $('.jf').scrollWidth>$('.jf').clientWidth+1)throw Error('Funnel layout');
        const savedStatuses=state.questionnaire_statuses;
        const participants=state.users.filter(u=>u.role!=='admin').slice(0,4);
        state.questionnaire_statuses=participants.map((u,i)=>({id:u.id,
          journey:{inactive:i!==2,events:[['banner1','start','scene1','skip1','card'],['banner1'],['banner1'],[]][i]}}));
        const path=journeyReport();
        const first=path.groups[0].rows[0];
        if(first.passed!==1 || first.lost!==1 || first.wait!==1 || path.unknown!==1 ||
          path.groups[1].rows[0].skips!==1 || path.groups[1].rows[0].lost!==0 ||
          path.groups[1].rows[9].lost!==1)throw Error('Funnel attribution');
        state.questionnaire_statuses=savedStatuses;
        state.experts=[{id:'mobile',name:'Ж'.repeat(120),category:'Восстановление',help:'Тест',active:false,
          portrait:'9',city:'Москва',department:'Споры'}];
        openAdmin('experts');
        $('.expert-admin-row summary').click();
        const panel=$('.expert-admin');
        if(panel.scrollWidth>panel.clientWidth+1)throw Error('Expert editor overflow');
        let expertForm=$('.expert-admin-row form');
        const uploadPhoto = async form => {
          const canvas=document.createElement('canvas');
          const blob=await new Promise(resolve=>canvas.toBlob(resolve));
          const files=new DataTransfer();
          files.items.add(new File([blob],'expert.png',{type:'image/png'}));
          const input=form.querySelector('input[type=file]');
          input.files=files.files;
          await selectExpertPhoto(input);
          const preview=form.querySelector('.expert-photo-field img');
          await preview.decode();
          if(preview.naturalWidth!==512||preview.naturalHeight!==512||form.elements.portrait.value!=='upload')
            throw Error('Expert photo preview');
        };
        const createForm=$('.expert-create form');
        if(createForm.elements.portrait.value!=='')throw Error('Incorrect default expert portrait');
        await uploadPhoto(createForm);
        createForm.elements.namedItem('name').value='Анна';
        createForm.elements.help.value='Бег';
        let created;
        api=async(action,body)=>{if(action==='expert_admin')created=body;return state};
        await createForm.onsubmit({preventDefault(){}});
        if(created?.operation!=='create'||created.portrait!=='upload'||!created.photo_data.startsWith('data:image/jpeg;base64,'))
          throw Error('Missing photo in expert creation request');
        $('.expert-admin-row summary').click();
        expertForm=$('.expert-admin-row form');
        await uploadPhoto(expertForm);
        expertForm.reset();
        await Promise.resolve();
        if(expertForm.elements.photo_data.value||expertForm.elements.portrait.value!=='9')throw Error('Expert photo reset');
        $('.expert-admin-row summary').click();
        await uploadPhoto(expertForm);
        openAdmin('overview');
        openAdmin('experts');
        expertForm=$('.expert-admin-row[open] form');
        if(!expertForm.querySelector('.expert-photo-field img')||!expertForm.elements.photo_data.value.startsWith('data:image/jpeg;base64,'))
          throw Error('Lost expert photo draft');
        if(!panel.querySelector('.expert-identity .expert-portrait') ||
           !panel.querySelector('.expert-location').textContent.includes('Москва · Споры'))throw Error('Missing expert metadata');
        expertForm.elements.portrait.value='4';
        expertForm.elements.portrait.onchange();
        expertForm.elements.city.value='Пермь';
        expertForm.elements.competencies.value='Бег';
        let payload;
        api=async(action,body)=>{if(action==='expert_admin')payload=body;return state};
        await expertForm.onsubmit({preventDefault(){}});
        if(payload?.id!=='mobile'||payload.operation!=='update'||payload.active!=='0'||payload.competencies!=='Бег')
          throw Error('Incorrect expert update');
        if(payload.portrait!=='4'||payload.photo_data||payload.city!=='Пермь'||payload.department!=='Споры')throw Error('Expert metadata update');
        const originalConfirm = window.confirm;
        try {
          $('.expert-admin-row summary').click();
          const remove = $('.expert-admin-row button[value=delete]');
          remove.form.elements.namedItem('name').value = '';
          window.confirm = () => false;
          remove.click();
          if(payload.operation!=='update' || remove.disabled) throw Error('Expert deletion cancelled');
          window.confirm = message => message.includes(state.experts[0].name);
          api = async (action,body) => {
            if(action==='expert_admin') payload=body;
            return {...state,experts:[]};
          };
          remove.click();
          await new Promise(resolve=>setTimeout(resolve,0));
          if(payload.operation!=='delete'||payload.id!=='mobile'||$('.expert-admin-row')||$('.expert-create button[value=delete]'))
            throw Error('Incorrect expert deletion');
        } finally {
          window.confirm = originalConfirm;
        }
        if(innerWidth<861)for(const section of Object.keys(adminSections)){
          openAdmin(section);
          if(document.documentElement.scrollWidth>innerWidth)throw Error('Mobile admin overflow '+section);
          const list=$('.admin-participants .scroll');
          if(list&&list.scrollWidth>list.clientWidth+1)throw Error('Mobile list overflow '+section);
          $('.burger-btn').click();
          if(!$('#mobile-nav').open)throw Error('Admin drawer unavailable');
          $('#mobile-nav').close();
        }
        openAdmin('people');
        const habit={id:'a',name:'Обед',scored:true};
        api=async(action,body)=>{
          if(action!=='questionnaire_answers'||!body.details)throw Error('Missing card request');
          return {answers:{goals:{nutrition:[1]},details:{nutrition:['Да, знаю','3–5 кг',70]}},completed:true,
            habits:{nutrition:[habit,{name:'Вода',id:'b',scored:false}],movement:[{...habit,origin:'nutrition',source_id:'a'}],recovery:[]},
            plan:{nutrition:{a:{action:'<обед>',frequency:'По будням'}}},expert:state.expert_applications['1'],
            history:[{at:'2026-12-01T10:00:00Z',changes:[{season:'nutrition',from:null,to:habit}]}]};
        };
        $('.admin-name').click();
        await new Promise(resolve=>setTimeout(resolve,0));
        const dialog=$('.participant-dialog');
        dialog.querySelectorAll('details').forEach(item=>item.open=true);
        for(const label of ['3–5 кг','Дополнительная','Поддержание','<обед>','По будням','Без настроенного действия · 1','<Иван>','Добавлено']){
          if(!dialog.textContent.includes(label))throw Error('Missing participant detail '+label);
        }
        if(dialog.scrollWidth>dialog.clientWidth+1)throw Error('Participant dialog overflow');
        dialog.querySelector('.person-reader').click();
        const report=$('.answer-report');
        if(report.querySelectorAll('.ar-season').length!==3 || !report.innerText.includes('Вода'))
          throw Error('Missing route');
        for(const [i, label] of ['Обед','3–5 кг','<Иван>','Добавлено'].entries()){
          report.querySelectorAll('.ar-tabs button')[i].click();
          if(!report.innerText.includes(label))throw Error('Missing tab content '+label);
          for(const el of report.querySelectorAll('.ar-scroll,.ar-footer,.ar-season')){
            if(el.scrollWidth>el.clientWidth+1)throw Error('Overflow '+el.className+' at '+innerWidth);
          }
        }
        report.close();
        dialog.close();
        const sample = await api('questionnaire_answers',{details:true});
        sample.answers.goals={nutrition:[1],movement:[1],recovery:[1]};
        sample.answers.habit_route={nutrition:{intensity:3},movement:{intensity:1},recovery:{intensity:2}};
        sample.habits.nutrition.push({name:'Выделять время на прием пищи без спешки и отвлекающих факторов',scored:false});
        sample.habits.movement.push({name:'Развивать силу'});
        sample.habits.recovery=[{name:'Уделять время любимому хобби и развиваться в нем'},{name:'Проводить время на природе',scored:false}];
        state.users=[{id:'a',name:'Анна Смирнова',city:'Москва',department:'Практика разрешения споров',rating_avatar:2},{id:'b',name:'Второй участник'}];
        state.questionnaire_statuses=state.users.map(u=>({id:u.id,completed:true,ready:true,configured_actions:3}));
        openAdmin('survey');
        api=async(_,body)=>body.id==='a'?sample:{...sample,completed:false,answers:{}};
        $('.survey-reader').click();
        await new Promise(resolve=>setTimeout(resolve,0));
        const view=$('.answer-report[open]');
        if(view.querySelector('.ar-counts strong').textContent!=='6')throw Error('Incorrect habit count');
        for(const el of view.querySelectorAll('.ar-scroll,.ar-season,.ar-title')){
          if(el.scrollWidth>el.clientWidth+1)throw Error('Route overflow '+el.className+' at '+innerWidth);
        }
        view.querySelector('[data-step="1"]').click();
        await new Promise(resolve=>setTimeout(resolve,0));
        if(!view.innerText.includes('Второй участник') || !view.querySelector('[data-step="1"]').disabled)
          throw Error('Participant navigation');
        view.querySelector('[data-step="-1"]').click();
        await new Promise(resolve=>setTimeout(resolve,0));
        if(!view.innerText.includes('Анна Смирнова'))throw Error('Previous participant');
        view.close();
      })()`);
      count++;
    }
  }
  if(!process.env.LAYOUT_SCREEN || 'rating:history'.startsWith(process.env.LAYOUT_SCREEN)){
    for(const width of [320,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:844,mobile:true,deviceScaleFactor:1});
      await evaluate(`(async()=>{
        await fixture('rating:history','Ж');
        for(const button of document.querySelectorAll('.race-seasons button')){
          const box=button.getBoundingClientRect();
          if(!box.width || box.left<0 || box.right>innerWidth)throw Error('Season control overflow at '+innerWidth);
        }
        return true;
      })()`);
      count++;
    }
  }
  if(!process.env.LAYOUT_SCREEN || process.env.LAYOUT_SCREEN==='pit'){
    await evaluate("fixture('pit','Ответ ')");
    await evaluate(`(async()=>{
      const deadline=performance.now()+4000;
      while(!state.distribution.reveal_seen && performance.now()<deadline)
        await new Promise(resolve=>requestAnimationFrame(resolve));
      if(!state.distribution.reveal_seen)throw Error('Animation did not finish automatically');
      await document.querySelector('[data-team]').onclick();
      if(!document.querySelector('.team-shell'))throw Error('Expected team page');
      go('home');
      if(!document.querySelector('.section-bar .nav') || document.querySelector('.prep-reveal, .pit-scene'))
        throw Error('Repeated reveal after viewing');
      return true;
    })()`);
    count++;
  }
  if(!process.env.LAYOUT_SCREEN || ['preparation','expanded'].includes(process.env.LAYOUT_SCREEN)){
    for(const [width,height] of [[1440,754],[2880,1507],[2871,1509],[1280,720],[1366,711],[1536,741],...sizes]){
      await call('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
      await evaluate("fixture('preparation:unassigned','Ответ ')");
      await evaluate(`(async()=>{
        state.season_start_date='2027-01-06';
        state.distribution.status='not_started';
        const q=state.questionnaire;
        q.plan_habits={
          nutrition:[{id:'meal',name:'Соблюдать комфортный режим питания без поздних приемов пищи'}],
          movement:[{id:'walk',name:'Пробовать новые виды физической активности'}],
          recovery:[{id:'rest',name:'Делать осознанные перерывы на отдых в течение дня'}]
        };
        q.answers={daily_actions:Object.fromEntries(Object.entries(q.plan_habits).map(([key,[item]])=>[key,item.name]))};
        delete q.plan;
        for(const ready of [false,true]){
          q.preparation={goal:ready,rules:true};
          if(ready)q.plan={nutrition:{meal:{action:'Утром собирать 1 ланч-бокс по принципу гарвардской тарелки'}},
            movement:{walk:{action:'Делить свою норму шагов на 2 прогулки утром и вечером'}},
            recovery:{rest:{action:'После обеда проходить 1 новый маршрут на прогулке'}}};
          render();
          document.querySelector('.prep-seasons-toggle[aria-expanded="false"]')?.click();
          await document.fonts.ready;
          const root=document.documentElement;
          const gap=innerHeight-Math.max(...[...document.querySelectorAll('.prep > section')].map(el=>el.getBoundingClientRect().bottom))-scrollY;
          if(document.querySelectorAll('.prep-season').length!==3 || root.scrollHeight>innerHeight ||
             root.scrollWidth>innerWidth || gap<innerHeight*.03-1)
            throw Error('Expanded preparation overflow '+[innerWidth,innerHeight,ready,root.scrollHeight,gap]);
          document.querySelector('.prep-seasons-toggle').click();
          const table=document.querySelector('.prep-route.is-compact');
          const footer=document.querySelector('.prep-survey');
          if(!table.querySelector('td .prep-role') || !table.querySelector('button.prep-learn') ||
             footer.querySelector('strong')?.textContent!=='1' || footer.querySelectorAll('svg').length!==2)
            throw Error('Missing single-season controls or summary');
          const space=footer.getBoundingClientRect().top-table.getBoundingClientRect().bottom;
          if(root.scrollHeight>innerHeight || root.scrollWidth>innerWidth ||
             table.parentElement.scrollWidth>table.parentElement.clientWidth ||
             table.parentElement.scrollHeight>table.parentElement.clientHeight)
            throw Error('Single season overflow '+[innerWidth,innerHeight,ready,root.scrollHeight,table.offsetHeight]);
          if(innerWidth>=1440 && innerHeight>=750 && innerWidth/innerHeight>=1.6 &&
             parseFloat(getComputedStyle(table).fontSize)<parseFloat(getComputedStyle(table.parentElement).fontSize)*1.2)
            throw Error('Single season text too small '+[innerWidth,innerHeight]);
          if(space < -1 || space > parseFloat(getComputedStyle(table.parentElement).paddingBottom)+1)
            throw Error('Unused space below single season '+[innerWidth,innerHeight,ready,space]);
        }
        state.me.team='Север';
        state.distribution={status:'approved',reveal_seen:true};
        state.habits=[{id:1,name:q.plan.nutrition.meal.action,scored:true}];
        render();
        document.querySelector('.prep-seasons-toggle[aria-expanded="false"]')?.click();
        const page=document.documentElement;
        if(!document.querySelector('.prep-dashboard .prep-summary') || !document.querySelector('.home-primary') ||
           document.querySelectorAll('.prep-season').length!==3 || page.scrollHeight>innerHeight || page.scrollWidth>innerWidth)
          throw Error('Pre-start dashboard overflow '+[innerWidth,innerHeight,page.scrollHeight]);
        state.season_start_date=state.habit_check_start=state.today;
        state.habit_check_end='2027-01-05';
        state.season_day=state.successful_days=1;
        state.me.name='Екатерина';
        state.checks=[{habit:1,date:state.today,done:true,season:'nutrition'}];
        render();
        document.querySelector('.prep-seasons-toggle[aria-expanded="false"]')?.click();
        await document.fonts.ready;
        const route=document.querySelector('.prep-scroll');
        if(!document.querySelector('.prep-dashboard .prep-today') || !document.querySelector('.home-primary .home-cell[aria-pressed=true]') ||
           document.querySelectorAll('.prep-season').length!==3 || route.scrollHeight>route.clientHeight+1 ||
           page.scrollHeight>innerHeight || page.scrollWidth>innerWidth)
          throw Error('Active dashboard overflow '+[innerWidth,innerHeight,page.scrollHeight,document.querySelector('#prep-title')?.textContent]);
        return true;
      })()`);
      count++;
    }
  }
  if(!process.env.LAYOUT_SCREEN || process.env.LAYOUT_SCREEN==='preparation'){
    await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
    for(const width of [320,390,768]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:844,mobile:false,deviceScaleFactor:1});
      await evaluate("fixture('preparation:assigned','Ответ ')");
      await evaluate(`(()=>{
        const button=document.querySelector('.prep-reveal');
        if(button.getBoundingClientRect().right>innerWidth || !button.offsetWidth)
          throw Error('Missing or overflowing team button at '+innerWidth);
        const action=document.querySelector('.prep-action')?.getBoundingClientRect();
        if(!action || action.bottom>innerHeight || action.right>innerWidth ||
           document.documentElement.scrollWidth>innerWidth)
          throw Error('Preparation action or route outside mobile viewport at '+innerWidth);
        const stops=[...document.querySelectorAll('.prep-season .route-icon')].map(el=>el.getBoundingClientRect());
        if(stops.some((stop,i)=>i && stop.left<=stops[i-1].left))
          throw Error('Mobile seasons should be columns at '+innerWidth);
        return true;
      })()`);
      count++;
      await evaluate("fixture('preparation:closed','Ответ ')");
      await evaluate(`(()=>{
        state.season_key='movement';
        state.questionnaire.plan_habits={movement:[{id:'walk',name:'Ш'.repeat(250)}]};
        render();
        document.querySelector('.prep-seasons-toggle[aria-expanded="true"]')?.click();
        document.querySelector('.prep-route button.prep-learn').click();
        const dialog=document.querySelector('dialog[open]');
        if(dialog.scrollWidth>dialog.clientWidth || document.documentElement.scrollWidth>innerWidth)
          throw Error('Mobile plan overflow at '+innerWidth);
        dialog.close();
        state.questionnaire.plan={movement:{walk:{action:'Ш'.repeat(250)}}};
        render();
        if(!document.querySelector('.prep-saved svg') ||
           !document.querySelector('.prep-route-summary').textContent.includes('Первый день сезона') ||
           document.documentElement.scrollWidth>innerWidth)
          throw Error('Incorrect unscheduled action or mobile overflow at '+innerWidth);
        delete state.questionnaire.plan;
        state.questionnaire.plan_habits={nutrition:[],movement:[],recovery:[]};
        state.questionnaire.preparation={rules:true};
        render();
        if(document.querySelector('.prep-summary b').textContent!=='2 из 3' ||
           !document.querySelector('.prep-next').textContent.includes('без трекера') ||
           document.documentElement.scrollWidth>innerWidth)
          throw Error('Incorrect preparation without trackers at '+innerWidth);
        Object.assign(state.questionnaire,{
          globally_closed:true,can_edit:false,locked_seasons:['nutrition'],locked_action_seasons:['nutrition'],
          plan_habits:{nutrition:[{id:'meal',name:'Ужин'}],movement:[{id:'walk',name:'Прогулка'}]},
          plan:{nutrition:{meal:{action:'Ужинать без телефона'}}}
        });
        render();
        showPreparationGoals('nutrition');
        const view=document.querySelector('dialog[open].plan-dialog');
        if(document.querySelector('.prep-survey a') || !view.querySelector('.plan-intro').textContent.includes('Срок изменения действий') ||
           view.textContent.includes('План доступен только для просмотра') ||
           !view.textContent.includes('Ужинать без телефона') || view.querySelector('textarea,.plan-edit,.plan-save') ||
           !view.querySelector('button[value=next]'))
          throw Error('Expired action deadline must keep season one read-only and preserve navigation');
        view.close();
        return true;
      })()`);
      count++;
    }
  }
  if(!process.env.LAYOUT_SCREEN || process.env.LAYOUT_SCREEN==='reader'){
    for(const [width,height] of [[1427,768],[1310,435],[390,844],[320,568]]){
      await call('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
      await evaluate(`(()=>{
        document.documentElement.style.overflow='auto';
        document.body.style.height='2000px';
        scrollTo(0,320);
        if(!scrollY)throw Error('Reader fixture did not scroll');
        readPages('Ответы участника · Заполнена','Ответы '.repeat(800),'Все ответы');
        const dialog=document.querySelector('.text-reader[open]');
        const box=dialog.getBoundingClientRect();
        if(Math.abs(box.top+box.bottom-innerHeight)>1 || Math.abs(box.left+box.right-document.documentElement.clientWidth)>1 ||
           dialog.scrollHeight>dialog.clientHeight+1 || dialog.scrollWidth>dialog.clientWidth+1)
          throw Error('Reader layout at '+innerWidth+' '+JSON.stringify(box)+' '+dialog.scrollHeight+'/'+dialog.clientHeight);
        dialog.querySelector('nav button:last-child').click();
        if(dialog.querySelector('.reader-page').textContent!=='Все ответы')throw Error('Missing answers');
        dialog.close();
        return true;
      })()`);
      count++;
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
