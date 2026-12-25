const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {readFileSync} = require('node:fs');
const {setTimeout: delay} = require('node:timers/promises');
const {Script,createContext,runInContext} = require('node:vm');

const app = new Script(readFileSync('public/assets/app.js','utf8'), {filename:'app.js'});
for (const [path, endpoint, clean, local, session, token] of [
  ['/keepfit', '/keepfit/api/state'],
  ['/keepfit?x=1', '/keepfit/api/pulse_login', null, 'remembered', null, 'remembered'],
  ['/keepfit', '/keepfit/api/pulse_login', null, null, 'temporary', 'temporary'],
  ['/keepfit?sso=a%2Bb&x=1#intro', '/keepfit/api/pulse_login', '/keepfit?x=1#intro', 'old', null, 'a+b'],
  ['/keepfit/?sso=old&sso=a%2Bb&x=1#intro', '/keepfit/api/pulse_login', '/keepfit/?x=1#intro', null, 'old', 'a+b'],
  ['/keepfit/', '/keepfit/api/state'],
  ['/keepfit/anketa', '/keepfit/api/state'],
  ['/keepfit/app', '/keepfit/api/state'],
  ['/keepfitness', '/api/state'],
  ['/', '/api/state', null, 'ignored']
]) {
  const location = new URL(path,'https://example.test');
  const requests = [];
  const replacements = [];
  app.runInNewContext({
    URL, URLSearchParams, location, navigator:{}, matchMedia:()=>({addEventListener(){}}),
    history:{replaceState(_, title, url) { replacements.push(url); location.href = new URL(url,location).href; }},
    window:{addEventListener(){},
      localStorage:{getItem:key=>key==='bgp_token' ? local : null},
      sessionStorage:{getItem:key=>key==='bgp_token' ? session : null}
    }, document:{addEventListener(){}},
    fetch(url, options) {
      requests.push([url,options.body]);
      return new Promise(()=>{});
    }
  });
  assert.equal(location.href, new URL(clean || path,location.origin).href);
  assert.deepEqual(replacements, clean ? [clean] : []);
  assert.deepEqual(requests, [[endpoint,token ? JSON.stringify({token}) : undefined]]);
}

for (const [path,auth,local] of [['/keepfit','pulse',false],['/keepfit/','pulse',false],['/','pulse',false],['/',undefined,true]]) {
  const root = {}, form = {};
  const context = createContext({
    URL, URLSearchParams, location:new URL(path,'https://example.test'), navigator:{},
    matchMedia:()=>({addEventListener(){}}), window:{addEventListener(){}}, clearTimeout,
    document:{documentElement:{dataset:{auth}},addEventListener(){},querySelector:s=>s==='#app'?root:form},
    fetch:()=>new Promise(()=>{})
  });
  app.runInContext(context);
  runInContext('render()',context);
  assert.equal(root.innerHTML.includes('type="password"'),local);
  assert.equal(root.innerHTML.includes('href="/login?next='),!local);
  assert.doesNotMatch(root.innerHTML,/href="\/services"/);
  if (path === '/keepfit' || path === '/keepfit/') {
    runInContext(`
      state = {me:{role:'member'}, questionnaire:{can_edit:true}};
      renderWelcomeBanners = target => { document.welcomeTarget = target; };
      render();
    `,context);
    assert.equal(context.document.welcomeTarget,'/keepfit/anketa');
    assert.equal(context.location.pathname,path);
  }
}

async function checkLogin(path,status,expected) {
  const location = new URL(path,'https://example.test');
  const root = {}, redirects = [];
  location.replace = url => redirects.push(url);
  const context = createContext({
    URL, URLSearchParams, location, navigator:{}, clearTimeout,
    history:{replaceState(_,title,url){ location.href = new URL(url,location).href; }},
    matchMedia:()=>({addEventListener(){}}), window:{addEventListener(){}},
    document:{documentElement:{dataset:{}},addEventListener(){},querySelector:()=>root},
    fetch:async()=>({ok:status===200,status,json:async()=>({error:'test'})})
  });
  app.runInContext(context);
  if (status===200) runInContext('openDashboard = () => { document.opened = true }; render = () => {}',context);
  await delay(0);
  assert.deepEqual(redirects,expected ? [expected] : [],path);
  assert.equal(location.searchParams.has('sso'),false);
  if (status===200) assert.ok(context.document.opened);
  else if (!expected && path.startsWith('/keepfit')) {
    assert.match(root.innerHTML,/href="\/login\?next=%2Fkeepfit"/);
  }
}

async function checkRoutes() {
  for (const path of ['/keepfit','/keepfit/','/keepfit/app','/keepfit/anketa?edit=1&x=a%2Bb']) {
    await checkLogin(path,401,'/login?next='+encodeURIComponent(path));
  }
  await checkLogin('/keepfit?sso=expired&ref=mail',401,'/login?next=%2Fkeepfit%3Fref%3Dmail');
  await checkLogin('/keepfit',403);
  await checkLogin('/keepfit',503);
  await checkLogin('/keepfit',200);
  await checkLogin('/keepfit/anketa?edit=1&sso=valid',200);
  await checkLogin('/',401);
  const host = '127.0.0.1:' + (20000 + Math.floor(Math.random()*20000));
  const server = spawn(process.env.PHP || 'php', ['-S',host,'-t','public','router.php'],
    {env:{...process.env,KEEPFIT_PULSE:'1'},stdio:'ignore'});
  try {
    const get = path => fetch('http://'+host+path,{redirect:'manual'});
    for (let i=0;i<50;i++) {
      try { await get('/keepfit/'); break; } catch { await delay(50); }
    }
    for (const path of ['/keepfit', '/keepfit/', '/keepfit?sso=a%2Bb&x=1', '/keepfit/?sso=a%2Bb&x=1', '/keepfit/anketa', '/keepfit/app']) {
      const page = await get(path);
      assert.equal(page.headers.get('location'),null,path);
      assert.equal(page.status,200);
      const html = await page.text();
      assert.doesNotMatch(html,/(?:src|href)="(?:assets\/|manifest\.)/);
      assert.match(html,/data-auth="pulse"/);
      assert.match(html,/src="\/keepfit\/assets\/app.js\?v=\d+"/);
    }
    assert.equal((await get('/keepfitness')).status,404);
    assert.equal((await get('/keepfit/api/state')).status,401);
    for (const [action,status] of [['login',403],['user_create',403],['pulse_login',401]]) {
      const response = await fetch('http://'+host+'/keepfit/api/'+action, {
        method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'
      });
      assert.equal(response.status,status,action);
    }
    console.log('Pulse routing passed');
  } finally {
    if (server.exitCode === null) { server.kill(); await once(server,'exit'); }
  }
}
checkRoutes();
