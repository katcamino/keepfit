const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawn, execFileSync} = require('node:child_process');
const {once} = require('node:events');
const {setTimeout: delay} = require('node:timers/promises');

async function test() {
  const php = process.env.PHP || 'php';
  const password = execFileSync(php, ['-r', 'echo password_hash("test", PASSWORD_DEFAULT);']).toString();
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'keepfit-funnel-'));
  const store = path.join(root, 'data/store.json');
  fs.mkdirSync(path.join(root, 'data'));
  fs.mkdirSync(path.join(root, 'public/assets'), {recursive:true});
  for (const file of ['public/index.php', 'public/assets/habit-catalog.json', 'pulse.php', 'storage.php', 'habit-route.php', 'seasons.php', 'distribution.php', 'router.php']) {
    fs.copyFileSync(file, path.join(root, file));
  }
  const users = ['admin','member'].map(role => ({id:role, role, login:role, name:role, password, team:'', goal:''}));
  fs.writeFileSync(store, JSON.stringify({users, checks:[], teams:[], metrics:[], experts:[], notices:[],
    season:1, draw:{finalized:false}, questionnaires:{}, questionnaire_drafts:{}, questionnaire_config:{}}));
  const port = 20000 + Math.floor(Math.random()*20000);
  const server = spawn(php, ['-d','session.save_path=.','-S','127.0.0.1:'+port,'-t','public','router.php'],
    {cwd:root,env:{...process.env,KEEPFIT_PULSE:'0'},stdio:'ignore'});
  const cookies = {};
  async function api(role, action, body, expected=200) {
    const response = await fetch('http://127.0.0.1:'+port+'/api/'+action, {
      method:body?'POST':'GET', headers:{cookie:cookies[role]||'', 'content-type':'application/json'},
      body:JSON.stringify(body)
    });
    if (response.headers.has('set-cookie')) cookies[role] = response.headers.get('set-cookie').split(';')[0];
    if (action.startsWith('expert_photo?') && expected===200) {
      assert.equal(response.status,200);
      assert.equal(response.headers.get('content-type'),'image/jpeg');
      return Buffer.from(await response.arrayBuffer());
    }
    const raw = await response.text();
    assert.equal(response.status, expected, action+' '+raw.slice(0,200));
    return JSON.parse(raw);
  }
  try {
    for(let i=0;i<50;i++) {
      try { await api('member','health'); break; } catch { await delay(50); }
    }
    for (const {role} of users) await api(role,'login',{login:role,password:'test'});
    await api('member','questionnaire_expert',{owner:'member'},403);
    await api('admin','questionnaire_expert',{owner:'admin'},403);
    const visit = async () => (await api('admin','state')).questionnaire_statuses.find(s=>s.id==='member').visit;
    const draft = {owner:'member', generation:'initial:new', answers:{}, position:'nutrition', changed_at:1};
    const baseline = fs.readFileSync(store);
    const journey = async () => (await api('admin','state')).questionnaire_statuses.find(s=>s.id==='member').journey;
    const batch = {owner:'member',generation:'initial',steps:['banner1','banner1','start','scene1','skip1','card']};
    await api('admin','journey',batch,403);
    await api('member','journey',{...batch,owner:'admin'},409);
    await api('member','journey',{...batch,steps:['banner2','bad']},422);
    await api('member','journey',batch);
    await api('member','journey',batch);
    assert.deepEqual((await journey()).events,[...new Set(batch.steps)]);
    assert.equal((await journey()).inactive,false);
    assert.equal((await api('member','state')).questionnaire_statuses,undefined);
    const idle = JSON.parse(fs.readFileSync(store));
    idle.journeys.member.updated -= 1801;
    fs.writeFileSync(store,JSON.stringify(idle));
    assert.equal((await journey()).inactive,true);
    await api('member','journey',{...batch,steps:['launch']});
    assert.equal((await journey()).inactive,false);
    fs.writeFileSync(store,baseline);
    assert.equal((await api('member','state')).marathon.timezone, 'Europe/Moscow');
    const moscowMinute = offset => new Date(Date.now()+10800000+offset*60000).toISOString().slice(0,16);
    await api('admin','questionnaire_settings',{closes_at:moscowMinute(2)});
    const open = await api('member','questionnaire_status');
    assert.equal(open.globally_closed,false);
    assert.ok(open.seconds_to_close > 0 && open.seconds_to_close <= 120);
    await api('member','questionnaire_draft',draft);
    await api('admin','questionnaire_settings',{closes_at:moscowMinute(-1)});
    assert.equal((await api('member','questionnaire_status')).globally_closed,true);
    await api('member','questionnaire_save',draft,403);
    await api('member','questionnaire_draft',draft,403);
    const closed = JSON.parse(baseline);
    closed.season = 'Питание';
    closed.season_start_date = (await api('member','state')).today;
    closed.questionnaire_config.closes_at = '2020-01-01';
    for (const reason of ['deadline','approved']) {
      if (reason === 'approved') {
        delete closed.questionnaire_config.closes_at;
        closed.distribution = {status:'approved',teams:[]};
      }
      fs.writeFileSync(store,JSON.stringify(closed));
      const blocked = await api('member','state');
      assert.equal((await api('member','questionnaire_status')).globally_closed,true);
      assert.equal(blocked.questionnaire.can_edit,false);
      assert.equal(blocked.questionnaire.globally_closed,true);
      assert.deepEqual(blocked.habits,[]);
      assert.equal(blocked.bot_reminder,false);
      for (const action of ['check','bot_check']) await api('member',action,{habit:'legacy',done:true},403);
      for (const action of ['questionnaire_save','questionnaire_draft']) await api('member',action,draft,403);
    }
    fs.writeFileSync(store,baseline);
    const first = await api('member','questionnaire_draft',draft);
    assert.equal(first.questionnaire_statuses, undefined);
    assert.deepEqual((await visit()).screens,{nutrition:false});
    const next = {...draft, changed_at:2, position:'nutrition-1-0', screens:{nutrition:true}, last_advanced:'nutrition',
      screen_ms:{nutrition:12500, expert:98, 'nutrition-1-0':-5}};
    await api('member','questionnaire_draft',next);
    await api('member','questionnaire_draft',draft,409);
    const data = JSON.parse(fs.readFileSync(store));
    data.questionnaire_drafts.member.updated_at = new Date(Date.now()-1900000).toISOString();
    fs.writeFileSync(store,JSON.stringify(data));
    assert.equal((await api('admin','state')).questionnaire_statuses.find(s=>s.id==='member').last_advanced,'nutrition');
    assert.deepEqual(await visit(),{last:'nutrition-1-0', screens:{nutrition:true,'nutrition-1-0':false},interrupted:true});
    await api('member','questionnaire_draft',next);
    assert.equal((await visit()).interrupted,false);
    const summary = async () => (await api('admin','state')).questionnaire_statuses.find(s=>s.id==='member');
    assert.equal((await summary()).returns,1);
    assert.deepEqual((await api('member','state')).questionnaire.screen_ms,{nutrition:12500});
    await api('member','questionnaire_draft',{...draft,changed_at:3});
    assert.equal((await visit()).last,'nutrition');
    const description = 'Я🙂'.repeat(500);
    const answers = {goals:{nutrition:[1],movement:[1],recovery:[1]},expert_willingness:'no',achievement_description:description};
    await api('member','questionnaire_save',{...draft,answers:{...answers,achievement_description:description+'я'}},422);
    await api('member','questionnaire_save',{...draft,answers,screens:{expert:true},screen_ms:{nutrition:10000,review:5500}});
    assert.equal(JSON.parse(fs.readFileSync(store)).questionnaires.member.answers.achievement_description,description);
    const completed = await summary();
    assert.deepEqual(completed.screen_ms,{nutrition:12500,review:5500});
    assert.equal(completed.returns,1);
    assert.equal(completed.last_activity,completed.date);
    assert.deepEqual(await visit(),{last:'review',screens:{nutrition:true,'nutrition-1-0':false,expert:true,review:true},interrupted:false});
    const confirmation = {owner:'member', generation:(await api('member','state')).questionnaire.draft_generation, task:'rules'};
    await api('member','preparation_confirm',{...confirmation,task:'expert'},422);
    await api('member','preparation_confirm',{...confirmation,owner:'admin'},409);
    for (const task of ['rules','rules','prize']) await api('member','preparation_confirm',{...confirmation,task});
    assert.deepEqual((await api('member','state')).questionnaire.preparation,{rules:true,prize:true});
    const goalTask = {...confirmation,task:'goal'};
    await api('member','preparation_confirm',goalTask,422);
    const daily = {action:'Добавлять овощи',amount:'2 порции',when:'За обедом'};
    const plan = {nutrition:{1:daily},movement:{1:{action:'Гулять',amount:'15 минут'}},recovery:{1:{action:'Читать',amount:'10 минут'}}};
    const nutritionStep = await api('member','preparation_confirm',{...goalTask,plan:{nutrition:plan.nutrition}});
    assert.equal(nutritionStep.questionnaire.preparation.goal,true);
    assert.deepEqual(nutritionStep.questionnaire.plan,{nutrition:plan.nutrition});
    const resaved = await api('member','questionnaire_save',{...draft,generation:confirmation.generation,answers});
    assert.equal(resaved.questionnaire.preparation.goal,true);
    confirmation.generation = goalTask.generation = resaved.questionnaire.draft_generation;
    const movementStep = await api('member','preparation_confirm',{...goalTask,plan:{movement:plan.movement}});
    assert.deepEqual(movementStep.questionnaire.plan.nutrition,plan.nutrition);
    assert.equal(movementStep.questionnaire.plan.movement[1].action,'Гулять');
    assert.equal(movementStep.questionnaire.plan.recovery,undefined);
    await api('member','preparation_confirm',{...goalTask,plan});
    assert.equal((await api('member','state')).habits[0].name,'Добавлять овощи · 2 порции · За обедом');
    const action = 'Добавлять 2 порции овощей за обедом';
    for (const invalid of ['   ', 'я'.repeat(267)]) {
      await api('member','preparation_confirm',{...goalTask,plan:{...plan,nutrition:{1:{action:invalid}}}},422);
    }
    await api('member','preparation_confirm',{...goalTask,plan:{...plan,nutrition:{1:{action}}}});
    assert.equal((await api('member','state')).habits[0].name,action);
    await api('member','questionnaire_save',{...draft,generation:confirmation.generation,answers});
    assert.deepEqual((await api('member','state')).questionnaire.plan.nutrition[1],{action});
    assert.deepEqual((await api('member','state')).questionnaire.preparation,{rules:true,prize:true,goal:true});
    const saved = JSON.parse(fs.readFileSync(store));
    saved.questionnaires.member.answers.garage_scenes = true;
    fs.writeFileSync(store, JSON.stringify(saved));
    const generation = (await api('member','state')).questionnaire.draft_generation;
    const application = {owner:'member', generation, topics:['movement'], experience:'Бег', formats:['mic','activity']};
    const partial = {...application, step:1, formats:[], experience:'Бег ', changed_at:10};
    const saveExpert = data => api('member','questionnaire_expert_draft',data);
    await saveExpert(partial);
    await saveExpert(partial);
    const firstSession = cookies.member;
    delete cookies.member;
    const secondDevice = await api('member','login',{login:'member',password:'test'});
    assert.notEqual(cookies.member,firstSession);
    assert.equal(secondDevice.expert_application,null);
    assert.equal(secondDevice.expert_draft.step,1);
    assert.equal(secondDevice.expert_draft.experience,'Бег ');
    assert.deepEqual(secondDevice.expert_draft.formats,[]);
    assert.equal((await api('admin','state')).expert_draft,null);
    await saveExpert({...partial,changed_at:11,experience:'Бег и плавание'});
    cookies.member = firstSession;
    for (const invalid of [{step:4},{formats:['bad']},{experience:'я'.repeat(2001)}]) {
      await api('member','questionnaire_expert_draft',{...partial,changed_at:12,...invalid},422);
    }
    for (const invalid of [{},{changed_at:11},{owner:'admin'},{generation:'old'}]) {
      await api('member','questionnaire_expert_draft',{...partial,...invalid},409);
    }
    assert.equal((await api('member','state')).expert_draft.experience,'Бег и плавание');
    await api('member','questionnaire_expert',{...application,topics:[]},422);
    await api('member','questionnaire_expert',{...application,generation:'old'},409);
    for (const invalid of [{experience:'  '},{formats:[]},{formats:['invalid']},{topics:['movement','movement']}]) {
      await api('member','questionnaire_expert',{...application,...invalid},422);
    }
    const member = await api('member','questionnaire_expert',application);
    assert.equal(member.expert_draft,null);
    await api('member','questionnaire_expert_draft',{...partial,changed_at:12},409);
    await saveExpert({...partial,submittedAt:member.expert_application.updated_at});
    const expertCard = await api('admin','questionnaire_answers',{id:'member',details:true});
    assert.deepEqual(expertCard.expert,member.expert_application);
    assert.deepEqual(expertCard.expert_draft.topics,partial.topics);
    assert.equal(member.expert_applications,undefined);
    assert.equal(member.expert_application.recommendations,'');
    assert.deepEqual(member.expert_application.formats,application.formats);
    await api('member','questionnaire_expert',{...application,recommendations:'Иван'});
    const admin = await api('admin','state');
    assert.deepEqual(Object.keys(admin.expert_applications),['member']);
    assert.equal(admin.expert_applications.member.recommendations,'Иван');
    assert.deepEqual(JSON.parse(fs.readFileSync(store)).questionnaires.member,saved.questionnaires.member);
    const result = (await api('admin','questionnaire_answers',{id:'member'})).answers;
    assert.deepEqual(result.goals,answers.goals);
    assert.equal(result.expert_willingness,'no');
    await testDistribution(api, store);
    const expired = JSON.parse(fs.readFileSync(store));
    expired.questionnaires.member.submitted_at = '2020-01-01T00:00:00Z';
    fs.writeFileSync(store, JSON.stringify(expired));
    const expiredStatus = (await api('member','state')).questionnaire;
    assert.equal(expiredStatus.can_edit,true);
    assert.equal(expiredStatus.edit_deadline,null);
    goalTask.generation = expiredStatus.draft_generation;
    await api('admin','questionnaire_settings',{closes_at:'2020-01-02T00:00'});
    const edit = {...draft,answers,generation:expiredStatus.draft_generation};
    const closedStatus = (await api('member','state')).questionnaire;
    assert.equal(closedStatus.can_edit,false);
    assert.deepEqual(closedStatus.locked_seasons,['nutrition']);
    await api('member','questionnaire_draft',edit,403);
    await api('member','questionnaire_save',edit,403);
    const closedStore = fs.readFileSync(store);
    const today = (await api('member','state')).today;
    const setStart = start => fs.writeFileSync(store,JSON.stringify({...JSON.parse(closedStore),season_start_dates:{nutrition:start}}));
    setStart(today);
    const firstDay = await api('member','preparation_confirm',{...goalTask,single:true,plan:{nutrition:plan.nutrition}});
    assert.deepEqual(firstDay.questionnaire.locked_action_seasons,[]);
    assert.equal(firstDay.questionnaire.can_edit,false);
    setStart(new Date(Date.parse(today)-86400000).toISOString().slice(0,10));
    await api('member','preparation_confirm',{...goalTask,plan},409);
    await api('member','preparation_confirm',{...goalTask,single:true,plan:{nutrition:plan.nutrition}},409);
    fs.writeFileSync(store,closedStore);
    const later = await api('member','preparation_confirm',{...goalTask,plan:{
      movement:{1:{action:'Гулять вечером'}}, recovery:{1:{action:'Читать перед сном'}}
    }});
    assert.deepEqual(later.questionnaire.plan.nutrition,expiredStatus.plan.nutrition);
    assert.equal(later.questionnaire.plan.movement[1].action,'Гулять вечером');
    assert.equal(later.questionnaire.plan.recovery[1].action,'Читать перед сном');
    await api('admin','questionnaire_settings',{closes_at:''});
    await api('member','questionnaire_draft',edit);
    await api('member','questionnaire_save',edit);
    await testTracker(api, store);
    await testSeasons(api, store);
    // Team assignment keeps applications open, but resaving the questionnaire invalidates the old generation.
    const assigned = await api('member','state');
    assert.equal(assigned.distribution.status,'approved');
    assert.ok(assigned.me.team);
    assert.notEqual(assigned.questionnaire.draft_generation,application.generation);
    await api('member','questionnaire_expert',application,409);
    const updatedApplication = await api('member','questionnaire_expert',{
      ...application, generation:assigned.questionnaire.draft_generation,
      submittedAt:assigned.expert_application.updated_at, experience:'Бег и плавание'
    });
    assert.equal(updatedApplication.expert_application.experience,'Бег и плавание');
    const deletion = {id:'member', submittedAt:updatedApplication.expert_application.updated_at};
    await api('member','expert_application_delete',deletion,403);
    await api('admin','expert_application_delete',{...deletion,submittedAt:assigned.expert_application.updated_at},409);
    const afterDelete = await api('admin','expert_application_delete',deletion);
    assert.equal(afterDelete.expert_applications.member,undefined);
    await api('admin','expert_application_delete',deletion,404);
    const applicant = await api('member','state');
    assert.equal(applicant.expert_application,null);
    assert.equal(applicant.questionnaire.completed,true);
    assert.deepEqual(applicant.experts,updatedApplication.experts);
    const unassigned = JSON.parse(fs.readFileSync(store));
    unassigned.users.find(u=>u.id==='member').team='';
    fs.writeFileSync(store, JSON.stringify(unassigned));
    await api('member','questionnaire_expert',{...application,generation:(await api('member','state')).questionnaire.draft_generation});
    await api('member','journey',batch);
    await api('admin','questionnaire_reset',{confirm:'СБРОСИТЬ'});
    assert.deepEqual((await journey()).events,[]);
    await api('member','journey',batch,409);
    assert.deepEqual((await api('member','state')).questionnaire.preparation,[]);
    assert.equal((await visit()).last,null);
    await api('member','questionnaire_draft',draft,409);
    if (process.env.KEEPFIT_TEST_SNAPSHOT) {
      const before = JSON.parse(fs.readFileSync(process.env.KEEPFIT_TEST_SNAPSHOT));
      const member = before.users.find(u => u.role==='member' && u.team && before.questionnaires[u.id]
        && before.checks.some(c=>c.user===u.id && c.done));
      assert.ok(member && before.teams.length && before.distribution.status==='approved');
      member.password = password;
      fs.writeFileSync(store, JSON.stringify(before));
      const login = await api('member','login',{login:member.login,password:'test'});
      assert.equal(login.me.team, member.team);
      assert.equal(login.questionnaire.completed, true);
      await api('member','team_chat',{text:'Проверка обновления'});
      const state = await api('member','state');
      assert.deepEqual(state.teams,login.teams);
      assert.deepEqual(state.team_calendar,login.team_calendar);
      const after = JSON.parse(fs.readFileSync(store));
      for (const key of ['users','teams','distribution','questionnaires','checks','metrics','draw']) {
        assert.ok(require('node:util').isDeepStrictEqual(after[key],before[key]), key+' changed');
      }
      console.log('Snapshot upgrade passed');
    }
    console.log('Questionnaire funnel API passed');
  } finally {
    if (server.exitCode === null) { server.kill(); await once(server,'exit'); }
    fs.rmSync(root,{recursive:true,force:true,maxRetries:3});
  }
}
async function testDistribution(api, store) {
  const snapshot = fs.readFileSync(store);
  const data = JSON.parse(snapshot);
  const member = data.users.find(u => u.id === 'member');
  const solo = (await api('admin','questionnaire_assign',{team_count:1})).distribution;
  assert.deepEqual(solo.teams.map(t => t.member_ids), [['member']]);
  assert.equal(solo.teams[0].compatibility, null);
  assert.equal((await api('admin','questionnaire_finalize',{})).distribution.status, 'approved');
  assert.ok((await api('member','state')).me.team);
  await api('admin','questionnaire_cancel',{});
  for (const id of ['peer','late']) data.users.push({...member,id,login:id,name:id});
  data.questionnaires.peer = structuredClone(data.questionnaires.member);
  fs.writeFileSync(store,JSON.stringify(data));
  try {
    await api('late','login',{login:'late',password:'test'});
    await api('admin','questionnaire_assign',{team_count:1},422);
    const draft = {owner:'late',generation:'initial:new',changed_at:1,position:'nutrition',answers:{}};
    await api('late','questionnaire_draft',draft);
    const legacy = JSON.parse(fs.readFileSync(store));
    const mixed = structuredClone(legacy);
    // Round-robin and old goals both favour a+c and b+d. Directions favour a+b and c+d.
    for (const id of ['a','b','c','d']) {
      mixed.users.push({...member,id,login:id,name:id});
      const old = 'ac'.includes(id) ? 1 : 2;
      const first = 'ab'.includes(id);
      mixed.questionnaires[id] = structuredClone(mixed.questionnaires.member);
      Object.assign(mixed.questionnaires[id].answers, {
        goals:{nutrition:[old],movement:[old],recovery:[old]},
        nutrition_intent:first?'weight':'healthier',
        movement_intent:first?'movement-daily':'movement-training',
        recovery_intent:first?'recovery-sleep':'recovery-rest'
      });
    }
    delete mixed.questionnaires.member;
    delete mixed.questionnaires.peer;
    fs.writeFileSync(store,JSON.stringify(mixed));
    const assign = () => api('admin','questionnaire_assign',{team_count:2});
    const grouped = (await assign()).distribution;
    assert.deepEqual(grouped.teams.map(t=>t.member_ids.join('')).sort(),['ab','cd']);
    assert.ok(grouped.teams.every(t=>t.average_direction_similarity===1));
    const changed = JSON.parse(fs.readFileSync(store));
    changed.questionnaires.a.answers.goals.nutrition=[2];
    changed.questionnaires.a.updated_at='2026-01-01T10:00:00Z';
    fs.writeFileSync(store,JSON.stringify(changed));
    assert.equal((await api('admin','state')).distribution.stale,false);
    changed.questionnaires.a.answers.movement_intent='movement-sport';
    fs.writeFileSync(store,JSON.stringify(changed));
    const stale = (await api('admin','state')).distribution;
    assert.equal(stale.stale,true);
    assert.equal(stale.teams.find(t=>t.member_ids.includes('a')).average_direction_similarity,2/3);
    await api('admin','questionnaire_finalize',{},409);
    // Identical goals, different primary habits. Only the habits distinguish these groups.
    const habits = structuredClone(mixed);
    for (const id of ['a','b','c','d']) {
      const record = habits.questionnaires[id];
      record.answers = structuredClone(mixed.questionnaires.a.answers);
      record.plan = {};
      const primary = 'ad'.includes(id) ? 'weight-1' : 'weight-3';
      record.answers.habit_route = {};
      record.answers.habit_route.nutrition = {
        goal:'weight', primary, ids:[primary], use_tracker:true,
        primary_habit:{id:primary,label:primary}, additional_habits:[]
      };
    }
    fs.writeFileSync(store,JSON.stringify(habits));
    const byHabit = (await assign()).distribution;
    assert.deepEqual(byHabit.teams.map(t=>t.member_ids.join('')).sort(),['ad','bc']);
    assert.ok(byHabit.teams.every(t=>t.compatibility===1));
    const edited = JSON.parse(fs.readFileSync(store));
    edited.questionnaires.a.answers.habit_route.nutrition = habits.questionnaires.b.answers.habit_route.nutrition;
    fs.writeFileSync(store,JSON.stringify(edited));
    const refresh = (await api('admin','state')).distribution;
    assert.equal(refresh.stale,true);
    assert.ok(refresh.teams.find(t=>t.member_ids.includes('a')).compatibility < 1);
    await api('admin','questionnaire_finalize',{},409);
    const marathon = structuredClone(legacy);
    for (let i=0; i<19; i++) {
      const id = 'runner'+i;
      marathon.users.push({...member,id,login:id,name:id});
      marathon.questionnaires[id] = structuredClone(mixed.questionnaires[i%2?'a':'c']);
      marathon.questionnaires[id].answers.goals = {};
    }
    fs.writeFileSync(store,JSON.stringify(marathon));
    const seven = (await api('admin','questionnaire_assign',{team_count:7})).distribution.teams;
    assert.deepEqual(seven.map(t=>t.member_ids.length),Array(7).fill(3));
    assert.equal(new Set(seven.flatMap(t=>t.member_ids)).size,21);
    const teams = (await api('admin','questionnaire_assign',{team_count:10})).distribution.teams;
    assert.deepEqual(teams.map(t=>t.member_ids.length),[3,2,2,2,2,2,2,2,2,2]);
    assert.equal(new Set(teams.flatMap(t=>t.member_ids)).size,21);
    for (const team of teams.filter(t=>t.member_ids.some(id=>['member','peer'].includes(id)))) {
      assert.ok(team.average_direction_similarity<=1/3);
    }
    fs.writeFileSync(store,JSON.stringify(legacy));
    await assign();
    const approved = await api('admin','questionnaire_finalize',{});
    assert.equal(approved.distribution.status,'approved');
    const registered = await api('member','state');
    assert.ok(registered.me.team);
    assert.ok(registered.distribution.revision);
    await api('member','journey',{owner:'member',generation:registered.journey_generation,steps:['pit'],revision:registered.distribution.revision});
    const assigned = (await api('admin','state')).questionnaire_statuses.find(s=>s.id==='member').journey;
    assert.ok(assigned.assigned && assigned.pit && !assigned.seen);
    assert.equal(registered.questionnaire.can_edit,false);
    assert.deepEqual(registered.questionnaire.locked_seasons,['nutrition']);
    const late = await api('late','state');
    assert.equal(late.questionnaire.can_edit,false);
    assert.equal(late.questionnaire.draft,true);
    await api('late','questionnaire_save',{...draft,answers:data.questionnaires.peer.answers},403);
    await api('late','bot_check',{done:true},403);
    await api('admin','questionnaire_add_member',{id:'late',team_id:1},422);
    await api('admin','questionnaire_cancel',{});
    assert.equal((await api('member','state')).questionnaire.can_edit,true);
    assert.equal((await api('late','state')).questionnaire.can_edit,true);
    assert.equal((await api('member','state')).me.team,'');
  } finally { fs.writeFileSync(store,snapshot); }
}
async function testTracker(api, store) {
  const catalog = require('../public/assets/habit-catalog.json');
  const read = () => api('member', 'state');
  const initial = await read();
  assert.equal(initial.habits[0].id, '1'); // Older daily action
  const update = change => {
    const data = JSON.parse(fs.readFileSync(store));
    change(data);
    fs.writeFileSync(store, JSON.stringify(data));
  };
  update(data => {
    data.season = 'Питание';
    data.experts = [{id:'expert',name:'Тест',category:'Питание',active:true}];
    data.teams = ['test'];
    data.distribution = {status:'approved', teams:[{team_id:1,member_ids:[]}]};
    data.checks.push({user:'member', date:initial.today, done:true});
  });
  const addition = {id:'member',team_id:1};
  await api('member','bot_check',{habit:'1',done:true},403);
  await api('member','questionnaire_add_member',addition,403);
  await api('admin','questionnaire_add_member',{...addition,team_id:2},422);
  const added = await api('admin','questionnaire_add_member',addition);
  assert.deepEqual(added.distribution.teams[0].member_ids,['member']);
  await api('admin','questionnaire_add_member',addition,409);
  assert.equal((await read()).me.team,'test');
  await api('member','expert_question',{id:'expert',question:'Как выбрать привычку?'});
  assert.equal(JSON.parse(fs.readFileSync(store)).expert_questions.at(-1).from_user,'member');
  const message = (await api('admin','state')).expert_messages.at(-1);
  await api('member','expert_question',{id:'expert',reply:message.id,question:'Ответ'},403);
  await api('admin','expert_question',{id:'expert',reply:message.id,question:'Привет!'});
  assert.equal((await api('member','state')).expert_messages.at(-1).question,'Привет!');
  const removeExpert = {operation:'delete',id:'expert'};
  const photo = fs.readFileSync('public/assets/intro/garage/bay.jpg');
  const editProfile = {operation:'update',id:'expert',category:'Питание',name:'Тест',help:'Обеды',tags:'Рацион, Обеды',secondary:'Движение, Восстановление'};
  const upload = {...editProfile,portrait:'upload',photo_data:'data:image/jpeg;base64,'+photo.toString('base64')};
  await api('member','expert_admin',upload,403);
  await api('admin','expert_admin',{...upload,photo_data:'oops'},422);
  const photoPath = id=>'expert_photo?id='+id;
  const first = (await api('admin','expert_admin',upload)).experts[0].portrait;
  assert.deepEqual(await api('member',photoPath(first)),photo);
  await api('admin','expert_admin',{...editProfile,active:'0'});
  await api('member',photoPath(first),undefined,404);
  assert.deepEqual(await api('admin',photoPath(first)),photo);
  const second = (await api('admin','expert_admin',upload)).experts[0].portrait;
  assert.notEqual(first,second);
  const photoDir = path.join(path.dirname(store),'expert-photos');
  assert.deepEqual(fs.readdirSync(photoDir),[second]);
  await api('admin','expert_admin',{...editProfile,portrait:''});
  assert.deepEqual(fs.readdirSync(photoDir),[]);
  await api('admin','expert_admin',upload);
  await api('admin','expert_admin',{...editProfile,user_id:'member'});
  const limit = 'Я🙂'.repeat(300);
  const profile = {...upload,basis:'personal',help:limit,competencies:limit+'ю'};
  await api('member','expert_self',{...profile,help:limit+'ю'},422);
  const own = await api('member','expert_self',profile);
  const persisted = (await read()).experts[0];
  assert.equal(persisted.help,limit);
  assert.equal(persisted.competencies,limit);
  assert.equal(own.experts[0].secondary,editProfile.secondary);
  assert.equal(own.experts[0].tags,editProfile.tags);
  assert.deepEqual(await api('member',photoPath(own.experts[0].portrait)),photo);
  await api('member','expert_admin',removeExpert,403);
  await api('admin','expert_admin',{operation:'delete'},422);
  assert.deepEqual((await api('admin','expert_admin',removeExpert)).experts,[]);
  assert.deepEqual(fs.readdirSync(photoDir),[]);
  assert.deepEqual((await read()).experts,[]);
  await api('admin','expert_admin',removeExpert,404);
  await api('member','expert_question',{id:'expert',question:'Еще вопрос'},404);
  assert.equal(JSON.parse(fs.readFileSync(store)).expert_questions.at(-1).expert_id,'expert');
  await api('admin','chances',{id:'member',value:3});
  await api('admin','chances',{id:'member',value:2.5},422);
  await api('admin','draw',{});
  await api('admin','chances',{id:'member',value:1},409);
  assert.equal((await api('admin','state')).users.find(u=>u.id==='member').chances,3);
  await api('admin','draw_cancel',{});
  await api('admin','chances',{id:'member',value:'3'});
  assert.equal((await read()).me.chances,3);
  const beforeDraw = fs.readFileSync(store);
  try {
    await api('admin','draw_winner',{},409);
    update(data => data.users.forEach(u => u.chances = u.role === 'admin' ? 7 : 0));
    await api('admin','draw',{});
    await api('admin','draw_winner',{},422);
    await api('admin','draw_cancel',{});
    await api('admin','chances',{id:'member',value:3});
    await api('admin','draw',{});
    await api('member','draw_winner',{},403);
    const winner = (await api('admin','draw_winner',{})).draw.winner;
    assert.equal(winner.id,'member');
    assert.equal(winner.total,3);
    assert.ok(winner.ticket >= 1 && winner.ticket <= 3);
    await api('admin','draw_winner',{},409);
    await api('admin','draw_cancel',{},409);
    assert.deepEqual((await api('admin','state')).draw.winner,winner);
    assert.deepEqual((await read()).draw.winner,{ticket:winner.ticket,total:3,won:true});
  } finally { fs.writeFileSync(store,beforeDraw); }
  const renamed = await api('member','team_name',{name:'Команда теста'});
  assert.equal(renamed.team_display_name,'Команда теста');
  await api('member','team_chat',{text:'Привет!'});
  assert.equal((await api('member','team_chat')).messages.at(-1).text,'Привет!');
  assert.equal((await read()).successful_days, 1);
  // Exercise route changes before registration closes, with a test team.
  update(data => {data.distribution.status = 'draft';});
  const nutrition = {goal:'weight', ids:['weight-1','custom','weight-3'], primary:'custom', custom:'Готовить дома'};
  const answers = {
    goals:{}, nutrition_flow:'garage', garage_scenes:true,
    nutrition_intent:'weight', movement_intent:'movement-daily', recovery_intent:'recovery-satisfied',
    habit_route:{
      nutrition,
      movement:{goal:'movement-daily', ids:['movement-daily-2'], primary:'movement-daily-2'},
      recovery:{goal:'recovery-satisfied', ids:['no-tracker'], primary:null}
    }
  };
  const save = async () => api('member','questionnaire_save',{
    owner:'member', generation:(await read()).questionnaire.draft_generation, answers
  });
  const mark = async (habit, done=true, status=200, date) => {
    // Marks require approved teams. Reopen collection for the trial edits between marks.
    update(data => {data.distribution.status = 'approved';});
    try { return await api('member','bot_check',{habit,done,date},status); }
    finally { update(data => {data.distribution.status = 'draft';}); }
  };
  const saved = await save();
  assert.deepEqual(saved.habits.map(h => h.name), [nutrition.custom, ...['weight-1','weight-3'].map(
    id => catalog.nutrition.weight.find(h => h.id === id).label
  )]);
  assert.deepEqual(saved.habits.map(h => h.scored), [true,false,false]);
  assert.equal(saved.successful_days, 0);
  assert.deepEqual((await read()).habits, saved.habits);
  const [main,extra] = saved.habits;
  const setup = {owner:'member', generation:saved.questionnaire.draft_generation, task:'goal',
    plan:Object.fromEntries(Object.entries(saved.questionnaire.plan_habits)
      .filter(([,items])=>items.length)
      .map(([key,items])=>[key,Object.fromEntries(items.map(h=>[h.id,{action:h.name,amount:'1 раз'}]))]))};
  const single = {...setup,single:true,plan:{nutrition:{[extra.id]:{action:'Готовить обед дома',frequency:'По будням'}}}};
  const card = () => api('admin','questionnaire_answers',{id:'member',details:true});
  await api('member','questionnaire_answers',{id:'member',details:true},403);
  await api('member','preparation_confirm',{...single,plan:{nutrition:{[extra.id]:{action:'Обед',frequency:'a'.repeat(81)}}}},422);
  await api('member','preparation_confirm',single);
  const detail = await card();
  assert.equal(detail.plan.nutrition[extra.id].frequency,'По будням');
  assert.equal(detail.plan.nutrition[main.id],undefined);
  assert.ok(detail.habits.movement.some(h=>h.origin==='nutrition' && h.source_id===extra.id));
  assert.deepEqual(detail.habits.recovery,[]);
  const partial = (await api('member','state')).questionnaire;
  assert.deepEqual(partial.plan.nutrition,single.plan.nutrition);
  assert.ok(!partial.preparation.goal);
  const summary = async () => (await api('admin','state')).questionnaire_statuses.find(s=>s.id==='member');
  const pending = await summary();
  assert.deepEqual(pending.habit_counts.nutrition,[1,2]);
  assert.deepEqual(pending.habit_labels.nutrition,['Свое направление', ...detail.habits.nutrition.slice(1).map(h=>h.name)]);
  assert.equal(pending.habit_labels.recovery,undefined);
  assert.deepEqual(pending.roster_habits.nutrition,detail.habits.nutrition.map(h=>h.name));
  assert.equal(pending.roster_habits.recovery,undefined);
  assert.deepEqual(pending.directions,{nutrition:'weight',movement:'movement-daily',recovery:'recovery-satisfied'});
  assert.deepEqual(pending.habit_counts.movement,[1,0]);
  assert.deepEqual(pending.habit_counts.recovery,[0,0]);
  assert.equal(pending.completed,true);
  assert.equal(pending.configured_actions,1);
  assert.equal(pending.ready,false);
  await api('member','preparation_confirm',{...single,plan:{nutrition:{unknown:{action:'Ошибка'}}}},422);
  const configured = await api('member','preparation_confirm',setup);
  assert.equal((await summary()).ready,true);
  assert.deepEqual(configured.habits.map(h=>h.id),saved.habits.map(h=>h.id));
  assert.equal(configured.habits[1].name,extra.name+' · 1 раз');
  const maintenance = {owner:'member', generation:setup.generation, task:'maintenance',
    habit:extra.id, origin:'nutrition', season:'movement', enabled:false};
  await api('member','preparation_confirm',{...maintenance,season:'nutrition'},422);
  await api('member','preparation_confirm',maintenance);
  const excluded = await card();
  await api('member','questionnaire_export',undefined,403);
  const exported = await api('admin','questionnaire_export');
  assert.deepEqual(exported.map(row=>row.id),['member']);
  assert.deepEqual(exported[0].habits,excluded.habits);
  assert.deepEqual(exported[0].plan,excluded.plan);
  assert.equal(exported[0].rules,!!configured.questionnaire.preparation.rules);
  assert.equal(excluded.history.length,detail.history.length+1);
  assert.equal(excluded.history.at(-1).changes[0].from.source_id,extra.id);
  assert.equal(excluded.history.at(-1).changes[0].to,null);
  await api('member','preparation_confirm',maintenance);
  assert.deepEqual((await card()).history,excluded.history);
  await mark('legacy',true,422);
  const optional = await mark(extra.id);
  assert.equal(optional.successful_days, 0);
  assert.equal(optional.me.progress, 0);
  assert.equal(optional.me.achievements[0].unlocked, false);
  update(data => {data.season_start_date = initial.today;});
  const done = await mark(main.id);
  assert.equal(done.successful_days, 1);
  assert.equal(done.me.progress, 5);
  assert.equal(done.team_calendar[0].marks.member[initial.today], 'done');
  assert.equal(done.me.achievements[0].unlocked, true);
  assert.equal((await mark(main.id,false)).successful_days, 0);
  // Keep the editable trial mode distinct from the scheduled season.
  update(data => {delete data.season_start_date;});
  nutrition.primary = 'weight-1';
  const edited = await save();
  assert.ok((await card()).history.at(-1).changes.some(c=>c.from?.id===extra.id && !c.from.scored && c.to.scored));
  assert.equal(edited.habits[0].id, extra.id);
  assert.equal(edited.successful_days, 1);
  await mark(main.id);
  nutrition.custom = 'Планировать меню';
  const changed = await save();
  assert.notEqual(changed.habits[1].id, main.id);
  assert.equal(changed.habits[1].name,nutrition.custom);
  assert.equal(changed.habits[0].name,extra.name+' · 1 раз');
  assert.ok(!changed.questionnaire.preparation.goal);
  await mark(main.id,true,422);
  update(data => {data.season = 'Движение';});
  const movement = await read();
  const keptId = 'keep-nutrition-'+extra.id;
  assert.ok(!movement.habits.some(h=>h.id===keptId));
  await mark(keptId,true,422);
  const restore = {...maintenance,enabled:true,generation:movement.questionnaire.draft_generation};
  const restored = await api('member','preparation_confirm',restore);
  assert.equal(restored.habits.find(h=>h.id===keptId).name,extra.name+' · 1 раз');
  assert.equal((await mark(keptId)).successful_days,0);
  assert.equal(movement.habits[0].name, catalog.movement['movement-daily'][1].label+' · 1 раз');
  assert.equal(movement.successful_days, 0);
  update(data => {data.season = 'Восстановление';});
  const recovery = await read();
  assert.deepEqual(recovery.habits, []);
  assert.equal(recovery.bot_reminder, false);
  await mark('legacy',true,422);
  update(data => {data.season = 'Питание';});
  assert.equal((await read()).successful_days, 1);
  const beforeStart = (await read()).questionnaire;
  update(data => {data.season_start_date = initial.today;});
  const launch = await read();
  assert.equal(launch.habit_check_start,initial.today);
  assert.equal(launch.habit_edit_start,initial.today);
  for (const offset of [-2,-1]) {
    const date = new Date(Date.parse(initial.today)+offset*86400000).toISOString().slice(0,10);
    await mark(extra.id,true,422,date);
  }
  const edit = (answers,code) => api('member','questionnaire_save',{
    owner:'member',generation:beforeStart.draft_generation,answers
  },code);
  assert.deepEqual((await read()).questionnaire.locked_seasons,['nutrition']);
  const updated = await api('member','preparation_confirm',{...single,generation:beforeStart.draft_generation});
  assert.equal(updated.questionnaire.plan.nutrition[extra.id].action,'Готовить обед дома');
  for (const patch of [{primary:'custom'},{custom:'Другая привычка'}]) {
    const invalid = structuredClone(answers);
    Object.assign(invalid.habit_route.nutrition,patch);
    await edit(invalid,409);
  }
  await edit({goals:{nutrition:[1],movement:[1],recovery:[1]},expert_willingness:'no'},409);
  assert.equal((await read()).successful_days,1);
  const movementId = catalog.movement['movement-daily'][0].id;
  answers.habit_route.movement = {goal:'movement-daily',ids:[movementId],primary:movementId};
  const revised = await edit(answers,200);
  assert.equal(revised.questionnaire.answers.habit_route.movement.primary,movementId);
  assert.equal(revised.successful_days,1);
  update(data => {data.distribution.status = 'approved';});
  await testScores(api, update, initial.today, extra.id);
}

async function testScores(api, update, today, habit) {
  const read = () => api('member','state');
  const date = offset => new Date(Date.parse(today) + offset * 86400000).toISOString().slice(0,10);
  const check = (day, done=true, user='member') => ({user, date:date(day), habit, season:'nutrition', done});
  const marks = (count, user) => Array.from({length:count}, (_,i) => check(i-20,true,user));
  update(data => {
    data.season_start_date = date(-20);
    data.teams = ['test','equal','lower','empty'];
    data.users.find(u => u.role === 'admin').team = 'test';
    for (const [id,team] of [['zero','test'],['off','test'],['peer','equal'],['last','lower'],['off2','empty']]) {
      data.users.push({id,team,name:id,login:id,role:'member'});
      const q = data.questionnaires[id] = structuredClone(data.questionnaires.member);
      if (id.startsWith('off')) q.answers.habit_route.nutrition = {use_tracker:false};
    }
    data.checks = [
      ...marks(7,'member'), ...marks(7,'zero'), ...marks(7,'peer'), ...marks(1,'last'),
      check(-20), check(-21), check(1), {...check(0),season:'movement'},
      {...check(0),habit:'personal-weight-3'}, {...check(-3),date:'bad-date'}
    ];
  });
  let state = await read();
  assert.equal(state.season_day,21);
  assert.equal(state.successful_days,7);
  assert.equal(state.me.progress,33);
  assert.equal(state.me.progress,state.users.find(u=>u.id==='member').progress);
  assert.equal(state.bot_reminder,true);
  assert.deepEqual(state.me.achievements.filter(a=>a.unlocked).map(a=>a.days),[1,7]);
  assert.equal(Object.keys(state.team_calendar[0].marks.member).length,7);
  assert.deepEqual(state.teams.map(t=>[t.name,t.progress,t.tracking_count,t.place]),[
    ['test',33,2,1],['equal',33,1,1],['lower',5,1,3],['empty',0,0,null]
  ]);
  assert.deepEqual((await api('admin','state')).teams,state.teams);
  // A tracked zero counts. Round only once, after averaging 7/21 and 0/21.
  update(data => {data.checks = [...marks(6,'member'),check(-2)];});
  assert.equal((await read()).teams[0].progress,17);
  assert.equal(state.habit_edit_start,date(-2));
  for (const action of ['check','bot_check']) {
    await api('member',action,check(-20,false),422);
    await api('member',action,check(-3),422);
    await api('member',action,check(1),422);
    await api('member',action,check(-2));
    state = await api('member',action,check(-2,false));
  }
  assert.equal(state.successful_days,6);
  assert.equal(state.me.progress,29);
  assert.equal(state.teams[0].progress,14);
  assert.equal(state.me.achievements[1].unlocked,false);
  assert.equal(state.team_calendar[0].marks.member[date(-2)],'missed');
  assert.equal(state.team_calendar[0].marks.member[date(-20)],'done');
  await api('member','bot_check',check(-21),422);
  await api('member','bot_check',check(1),422);
  update(data => {data.checks = [...marks(21,'member'),check(0,false)];});
  assert.equal((await read()).successful_days,20);
  state = await api('member','bot_check',check(0));
  assert.equal(state.me.progress,100);
  assert.equal(state.teams[0].progress,50);
  assert.ok(state.me.achievements.every(a=>a.unlocked));
  update(data => {data.season_start_date = date(-21);});
  state = await read();
  assert.equal(state.habit_check_end,date(-1));
  assert.equal(state.successful_days,20);
  assert.equal(state.bot_reminder,false);
  for (const action of ['check','bot_check']) {
    await api('member',action,check(-1),422);
    await api('member',action,check(0),422);
  }
  update(data => {data.season_start_date = date(1);});
  state = await read();
  assert.equal(state.season_day,0);
  assert.equal(state.me.progress,0);
  assert.equal(state.bot_reminder,false);
  await api('member','check',check(0),422);
  update(data => {delete data.season_start_date; data.checks = [check(-21),check(0)];});
  assert.equal((await read()).successful_days,1);
}
async function testSeasons(api, store) {
  const baseline = fs.readFileSync(store);
  const get = () => api('admin','state');
  const read = () => JSON.parse(fs.readFileSync(store));
  const write = data => fs.writeFileSync(store,JSON.stringify(data));
  const today = (await get()).today;
  const day = offset => new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
  const plan = (n,m,r) => ({nutrition:day(n),movement:day(m),recovery:day(r)});
  const save = async (starts,code=200,unlock=false) => api('admin','season_schedule',{
    starts,unlock,revision:(await get()).marathon.revision
  },code);
  const report = key => api('admin','season_report?season='+key);
  try {
    const revision = (await get()).marathon.revision;
    await api('member','season_schedule',{revision,starts:plan(1,22,43)},403);
    await save({...plan(1,22,43),nutrition:'2026-02-29'},422);
    await save(plan(1,21,43),422);
    await save(plan(1,22,42),422);
    await save({nutrition:today},422);
    const scheduled = await save(plan(1,22,43));
    assert.equal(scheduled.marathon.phase,'planned');
    assert.equal(scheduled.marathon.items.nutrition.end,day(21));
    assert.equal(scheduled.season_day,0);
    await api('admin','season_schedule',{revision,starts:plan(2,23,44)},409);
    const launch = await save(plan(0,23,44));
    assert.equal(launch.season_day,1);
    assert.equal(launch.marathon.phase,'active');
    await save(plan(1,23,44),409);
    await save(plan(1,23,44),409,'true');
    await save(plan(3,23,44),422,true);
    assert.equal((await save(plan(-1,23,44),200,true)).season_day,2);
    await save(plan(0,23,44),409);
    assert.equal((await save(plan(1,23,44),200,true)).marathon.phase,'planned');
    await save(plan(0,24,46));
    await api('admin','season_report?season=nutrition',undefined,404);

    // Simulate reopening after day 21 without changing the computer clock.
    const data = read();
    data.season_start_dates = plan(-21,2,23);
    data.checks = [{user:'member',season:'nutrition',habit:'personal-weight-1',done:true,date:day(-1)}];
    write(data);
    const pause = await get();
    assert.equal(pause.marathon.phase,'break');
    assert.equal(pause.marathon.next,'movement');
    assert.deepEqual(pause.season_reports,['nutrition']);
    await api('member','bot_check',{date:today,habit:'personal-weight-1',done:true},422);
    await api('member','season_report?season=nutrition',undefined,403);
    const first = await report('nutrition');
    assert.equal(first.members.find(m=>m.name==='member').days,1);
    const member = await api('member','state');
    assert.equal(member.season_history.nutrition.days,1);
    assert.deepEqual(member.questionnaire.locked_seasons,['nutrition']);
    assert.equal(member.season_history.nutrition.members,undefined);
    assert.equal(member.season_reports,undefined);
    await save(plan(-22,2,23),409);
    const second = await save(plan(-21,0,23));
    assert.equal(second.season_key,'movement');
    assert.equal(second.season_day,1);
    assert.deepEqual((await api('member','state')).questionnaire.locked_action_seasons,['nutrition']);
    await api('member','bot_check',{season:'nutrition',date:today,done:true},409);
    assert.equal((await api('member','state')).successful_days,0);

    // Reopen a scheduled marathon after two missed transitions.
    const late = JSON.parse(baseline);
    late.season_start_dates = plan(-63,-42,-21);
    late.checks = [{user:'member',season:'nutrition',habit:'personal-weight-1',date:day(-63),done:true},
      {user:'member',season:'movement',habit:'personal-'+late.questionnaires.member.answers.habit_route.movement.primary,date:day(-22),done:true}];
    write(late);
    const finished = await get();
    assert.equal(finished.marathon.phase,'finished');
    assert.equal(finished.season_key,'recovery');
    assert.deepEqual((await api('member','state')).questionnaire.locked_seasons,['nutrition','movement','recovery']);
    assert.deepEqual(finished.season_reports,['nutrition','movement','recovery','overall']);
    const totals = await report('overall');
    const person = totals.members.find(m=>m.name==='member');
    assert.deepEqual([person.days,person.tracking_count,person.progress],[2,2,5]);
    assert.equal(totals.teams.find(t=>t.name==='test').progress,2);
    const archived = read();
    const originalMovement = await report('movement');
    await save(plan(-84,-42,-21),200,true);
    assert.equal((await report('nutrition')).members.find(m=>m.name==='member').days,0);
    assert.deepEqual(await report('movement'),originalMovement);
    assert.equal((await report('overall')).members.find(m=>m.name==='member').days,1);
    assert.deepEqual((await save(plan(-84,-42,0),200,true)).season_reports,['nutrition','movement']);
    write(archived);
    await api('admin','questionnaire_reset',{confirm:'СБРОСИТЬ'});
    assert.deepEqual(await report('overall'),totals);
    assert.equal((await report('nutrition')).members.find(m=>m.name==='member').days,1);
    console.log('Season schedule, transitions and archived results passed');
  } finally { fs.writeFileSync(store,baseline); }
}
test().catch(error=>{console.error(error);process.exitCode=1;});
