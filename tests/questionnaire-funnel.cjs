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
  fs.mkdirSync(path.join(root, 'public'));
  for (const file of ['public/index.php', 'pulse.php', 'storage.php', 'habit-route.php', 'router.php']) {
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
    const raw = await response.text();
    assert.equal(response.status, expected, action+' '+raw.slice(0,200));
    return JSON.parse(raw);
  }
  try {
    for(let i=0;i<50;i++) {
      try { await api('member','health'); break; } catch { await delay(50); }
    }
    for (const {role} of users) await api(role,'login',{login:role,password:'test'});
    const visit = async () => (await api('admin','state')).questionnaire_statuses.find(s=>s.id==='member').visit;
    const draft = {owner:'member', generation:'initial:new', answers:{}, position:'nutrition', changed_at:1};
    const first = await api('member','questionnaire_draft',draft);
    assert.equal(first.questionnaire_statuses, undefined);
    assert.deepEqual((await visit()).screens,{nutrition:false});
    const next = {...draft, changed_at:2, position:'nutrition-1-0', screens:{nutrition:true}};
    await api('member','questionnaire_draft',next);
    await api('member','questionnaire_draft',draft,409);
    const data = JSON.parse(fs.readFileSync(store));
    data.questionnaire_drafts.member.updated_at = new Date(Date.now()-1900000).toISOString();
    fs.writeFileSync(store,JSON.stringify(data));
    assert.deepEqual(await visit(),{last:'nutrition-1-0', screens:{nutrition:true,'nutrition-1-0':false},interrupted:true});
    await api('member','questionnaire_draft',next);
    assert.equal((await visit()).interrupted,false);
    await api('member','questionnaire_draft',{...draft,changed_at:3});
    assert.equal((await visit()).last,'nutrition');
    const answers = {goals:{nutrition:[1],movement:[1],recovery:[1]},expert_willingness:'no'};
    await api('member','questionnaire_save',{...draft,answers,screens:{expert:true}});
    assert.deepEqual(await visit(),{last:'review',screens:{nutrition:true,'nutrition-1-0':false,expert:true,review:true},interrupted:false});
    const confirmation = {owner:'member', generation:(await api('member','state')).questionnaire.draft_generation, task:'rules'};
    await api('member','preparation_confirm',{...confirmation,task:'expert'},422);
    await api('member','preparation_confirm',{...confirmation,owner:'admin'},409);
    for (const task of ['rules','rules','prize']) await api('member','preparation_confirm',{...confirmation,task});
    assert.deepEqual((await api('member','state')).questionnaire.preparation,{rules:true,prize:true});
    await api('member','questionnaire_save',{...draft,generation:confirmation.generation,answers});
    assert.deepEqual((await api('member','state')).questionnaire.preparation,{rules:true,prize:true,goal:true});
    const saved = JSON.parse(fs.readFileSync(store));
    saved.questionnaires.member.answers.garage_scenes = true;
    fs.writeFileSync(store, JSON.stringify(saved));
    const generation = (await api('member','state')).questionnaire.draft_generation;
    const application = {owner:'member', generation, topics:['movement'], experience:'Бег', willingness:'yes'};
    await api('member','questionnaire_expert',{...application,topics:[]},422);
    await api('member','questionnaire_expert',{...application,generation:'old'},409);
    await api('member','questionnaire_expert',application);
    const result = (await api('admin','questionnaire_answers',{id:'member'})).answers;
    assert.deepEqual(result.goals,answers.goals);
    assert.equal(result.expert_willingness,'yes');
    assert.deepEqual(result.achievement_categories,application.topics);
    assert.equal(result.achievement_description,application.experience);
    const expired = JSON.parse(fs.readFileSync(store));
    expired.questionnaires.member.submitted_at = '2020-01-01T00:00:00Z';
    fs.writeFileSync(store, JSON.stringify(expired));
    await api('member','questionnaire_expert',application,403);
    await api('admin','questionnaire_reset',{confirm:'СБРОСИТЬ'});
    assert.deepEqual((await api('member','state')).questionnaire.preparation,[]);
    assert.equal((await visit()).last,null);
    await api('member','questionnaire_draft',draft,409);
    console.log('Questionnaire funnel API passed');
  } finally {
    if (server.exitCode === null) { server.kill(); await once(server,'exit'); }
    fs.rmSync(root,{recursive:true,force:true,maxRetries:3});
  }
}
test().catch(error=>{console.error(error);process.exitCode=1;});
