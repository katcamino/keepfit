const pulseMode = location.pathname.startsWith('/keepfit/');
const basePath = pulseMode ? '/keepfit/' : '/';
const questionnairePath = basePath + 'anketa';
const questionnaireEditPath = `${questionnairePath}?edit=1`;
const dashboardPath = pulseMode ? basePath + 'app' : basePath;
const storyFrameUrl = file => `${basePath}assets/intro/story/${file}.jpg`;
const courtFrameFiles = ['1-pose-1-hd', '1-pose-2-hd'];
const launchUrl = new URL(location.href);
const pulseToken = pulseMode ? launchUrl.searchParams.get('sso') : null;
if (pulseToken !== null) {
  launchUrl.searchParams.delete('sso');
  history.replaceState(null, '', launchUrl.pathname + launchUrl.search + launchUrl.hash);
}

let ratingView = 'teams';
let ratingSeason = null;
let showParticipantQuestionnaireStatus = true;

let state=null,tab='home',err='',expertCategory='Все',expertSearch='',expertSelected=null;const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));async function api(path,data,options={}){let r=await fetch(basePath+'api/'+path,{...options,method:data?'POST':'GET',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});let j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'Ошибка'),{status:r.status});if(j.seconds_to_midnight)scheduleRollover(j.seconds_to_midnight);return j}async function act(path,data){try{state=await api(path,data);err='';render()}catch(e){err=e.message;render()}}function bgpSectionsLocked(){return state?.me?.role!=='admin'&&state?.questionnaire?.completed&&(state?.distribution?.status!=='approved'||!state?.me?.team)}function go(t){if(bgpSectionsLocked()&&['rating','team','team-chat','experts'].includes(t))return;tab=t;render();scrollTo(0,0)}const nav=[['home','⌂','Главная'],['rating','▥','Рейтинг'],['team','♧','Команда'],['experts','✦','Эксперт']];
const card = (title, body) => `<section class="adm-card adm-card-accent"><h2>${title}</h2>${body}</section>`;
const statCard = (title, icon, body) => `<section class="adm-card adm-card-accent stat-card"><span class="stat-icon" aria-hidden="true">${icon}</span><h2>${title}</h2>${body}</section>`;

const questionnaireStatuses = {
  not_started: { label: 'Не начата', badgeClass: 'muted' },
  in_progress: { label: 'В процессе заполнения', badgeClass: 'act-badge-warning' },
  completed: { label: 'Завершена', badgeClass: 'act-badge-ok' },
};

function questionnaireStatusKey(status) {
  if (status?.completed) return 'completed';
  return status?.draft ? 'in_progress' : 'not_started';
}

function questionnaireBadge(status) {
  const { label, badgeClass } = questionnaireStatuses[questionnaireStatusKey(status)];
  return `<span class="${badgeClass}">${label}</span>`;
}

let rolloverTimer;
function scheduleRollover(seconds) {
  clearTimeout(rolloverTimer);
  const retry = () => { rolloverTimer = setTimeout(refresh, 30000); };
  async function refresh() {
    if (!state) return;
    if (savingHabit || !['home','team','rating','achievements','admin'].includes(tab)
        || document.querySelector('dialog[open], #questionnaire-form, .main form:focus-within, .main form[data-edited]')
        || !document.querySelector('.shell')) return retry();
    const previous = state;
    try {
      const updated = await api('state');
      if (state !== previous || document.querySelector('dialog[open], .main form[data-edited]')) return retry();
      state = updated;
      habitWeek = null;
      render();
    } catch { retry(); }
  }
  rolloverTimer = setTimeout(refresh, (seconds + 1) * 1000);
}
document.addEventListener('input', event => {
  const form = event.target.closest('.main form');
  if (form) form.dataset.edited = 'true';
});

function seasonDate(iso) {
  return iso ? iso.split('-').reverse().join('.') : '—';
}

function seasonStatus() {
  const plan = state.marathon;
  if (!plan?.scheduled) return '';
  if (plan.phase === 'finished') return 'Марафон завершен';
  if (plan.phase === 'planned') return 'Старт ' + seasonDate(plan.items.nutrition.start);
  if (plan.phase === 'break') {
    const next = plan.items[plan.next];
    return `Перерыв. ${next.title} с ${seasonDate(next.start)}`;
  }
  return '';
}

function seasonReports() {
  const plan = state.marathon;
  const reports = (state.season_reports || []).map(key =>
    `<button type="button" class="btn-secondary" data-report="${key}" aria-pressed="false">${esc(plan.items[key]?.title || 'Весь марафон')}</button>`).join('');
  return reports ? `<div class="season-actions">${reports}</div><div id="season-report" aria-live="polite"></div>` :
    '<p class="muted">После завершения сезона здесь появятся личные и командные результаты.</p>';
}

function seasonAdmin() {
  const plan = state.marathon;
  if (!plan) return '';
  const status = {unset:'Дата не задана',planned:'Запланирован',active:'Идет сейчас',finished:'Завершен'};
  const fields = Object.entries(plan.items).map(([key,item], i) => {
    const locked = plan.scheduled && item.start <= state.today;
    return `<div class="season-field">
      <strong>0${i+1} / ${esc(item.title)}</strong>
      <span class="small muted">${status[item.status]}</span>
      <label>Начало<input class="field-input" type="date" id="start-${key}" name="${key}" aria-label="Начало сезона ${esc(item.title)}"
        value="${esc(item.start || '')}" required ${locked ? 'disabled' : ''}></label>
      <span>Финиш <output for="start-${key}">${seasonDate(item.end)}</output></span>
    </div>`;
  }).join('');
  return card('Сезоны марафона', `<form id="season-schedule">
    <p>${plan.scheduled ? seasonStatus() || esc(state.season)+' — день '+state.season_day+' из 21' : 'Автоматическое расписание еще не настроено.'}</p>
    <p class="small muted">Каждый сезон длится 21 день. Можно оставить перерыв между сезонами. Часовой пояс — ${esc(plan.timezone)}.</p>
    <div class="season-grid">${fields}</div>
    ${plan.scheduled ? '<p class="small muted">Даты начавшихся сезонов зафиксированы.</p>' : ''}
    <div class="season-actions">
      ${plan.scheduled && plan.items.recovery.start <= state.today ? '' : '<button type="submit" class="btn-primary">Сохранить расписание</button>'}
      <span role="status" class="small"></span>
    </div>
  </form>
  <h3>Итоги</h3>
  ${seasonReports()}`);
}

function bindSeasonAdmin() {
  const form = $('#season-schedule');
  bindSeasonReports();
  if (!form) return;
  const {marathon:plan, today} = state;
  const inputs = [...form.querySelectorAll('input')];
  const message = form.querySelector('[role=status]');
  function preview(fill) {
    let previous = '';
    message.textContent = '';
    for (const input of inputs) {
      const min = previous || (plan.scheduled ? today : '');
      input.min = input.disabled ? '' : min;
      if (fill && !input.value && previous) input.value = previous;
      const start = input.value;
      const end = start && homeDay(homeDate(start,20));
      input.closest('.season-field').querySelector('output').textContent = seasonDate(end);
      previous = start && homeDay(homeDate(start,21));
    }
  }
  preview(false);
  form.oninput = () => preview(false);
  form.onchange = event => preview(event.target === inputs[0] && !plan.scheduled);
  form.onsubmit = async event => {
    event.preventDefault();
    const starts = Object.fromEntries(inputs.map(input => [input.name,input.value]));
    if (!plan.scheduled && starts.nutrition <= today &&
        !confirm('1-й сезон уже начинается или прошел. В зачет попадут имеющиеся отметки за выбранные даты. Даты начавшихся сезонов нельзя будет изменить. Сохранить?')) return;
    if (plan.scheduled && inputs.some(input => !input.disabled && input.value === today) &&
        !confirm('Сезон начнется сегодня. Изменить дату после сохранения нельзя. Продолжить?')) return;
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const updated = await api('season_schedule',{starts, revision:plan.revision});
      if (!form.isConnected) return;
      delete form.dataset.edited;
      adminDrafts.delete(draftKey(form));
      state = updated;
      habitWeek = null;
      err = '';
      render();
      $('#season-schedule [role=status]').textContent = 'Расписание сохранено';
    } catch (error) {
      button.disabled = false;
      message.textContent = error.message;
    }
  };
}

function bindSeasonReports() {
  const report = $('#season-report');
  for (const button of document.querySelectorAll('[data-report]')) {
    button.onclick = async () => {
      for (const other of document.querySelectorAll('[data-report]')) other.setAttribute('aria-pressed',String(other === button));
      const key = button.dataset.report;
      report.dataset.key = key;
      report.textContent = 'Загрузка…';
      try {
        const data = await api('season_report?season='+encodeURIComponent(key));
        if (report.dataset.key === key) displaySeasonReport(report,key,data);
      } catch (error) {
        if (report.dataset.key === key) report.textContent = error.message;
      }
    };
  }
}

function displaySeasonReport(target,key,data) {
  const overall = key === 'overall';
  const score = row => row.tracking_count ? row.progress+'%' : 'Без трекера';
  const teams = [['Место','Команда',overall ? 'Сезонов' : 'С трекером','Результат'],
    ...data.teams.map(t => [t.place ?? '—',t.display_name,t.tracking_count,score(t)])];
  const members = [['Место','Участник',overall ? 'Сезонов' : 'Команда','Успешных дней','Результат'],
    ...data.members.map(m => [m.place ?? '—',m.name,overall ? m.tracking_count : m.team_name || '—',
      m.tracking_count ? m.days+' из '+(21*m.tracking_count) : '—',score(m)])];
  const table = rows => `<div class="season-table"><table class="admin-table"><thead><tr>${rows[0].map(t=>`<th>${esc(t)}</th>`).join('')}</tr></thead>
    <tbody>${rows.slice(1).map(row=>`<tr>${row.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  target.innerHTML = `<h3>${esc(data.title)} / ${seasonDate(data.start)} – ${seasonDate(data.end)}</h3>
    ${overall ? '<p class="muted">Средний результат за сезоны с трекером. Каждый сезон имеет одинаковый вес.</p>' : ''}
    <button class="btn-secondary" type="button">Скачать итоги для Excel (CSV)</button>
    <h3>Команды</h3>${table(teams)}<h3>Участники</h3>${table(members)}`;
  target.querySelector('button').onclick = () => {
    const participants = members.map((row,i) => [i ? data.members[i-1].id : 'ID участника', ...row]);
    downloadCsv([[data.title,data.start,data.end],...teams,[],...participants], 'keepfit_'+key+'_'+data.end+'.csv');
  };
}

function seasonHistory() {
  const history = Object.values(state.season_history || {});
  if (!history.length) return '';
  return card('Итоги марафона', `<div class="season-history">${history.map(row => `<div>
    <strong>${esc(row.title)}</strong>
    ${row.tracking_count ? `<div>${row.days} из ${21*row.tracking_count} дней</div>
      <span>${row.progress}%, ${row.place}-е место</span>` : '<div>Без трекера</div>'}
  </div>`).join('')}</div>`);
}

const adminSections = {
  overview: ['Обзор','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
  people: ['Участники','M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2'],
  survey: ['Анкетирование','M9 5H5v16h14V5h-4M9 3h6v4H9zM8 12h8M8 16h5'],
  teams: ['Команды','M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4'],
  experts: ['Эксперты','m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'],
  analytics: ['Аналитика','M3 3v18h18M8 16v-4m5 4V5m5 11V9'],
  draw: ['Розыгрыш','M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C1 8 5-3 12 8c7-11 11 0 0 0'],
  notices: ['Уведомления','M5 16v-6a7 7 0 0 1 14 0v6l2 2H3zM10 21h4'],
  seasons: ['Сезоны','M3 5h18v16H3zM7 3v4m10-4v4M3 10h18'],
  settings: ['Настройки','M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z']
};
let adminSection = 'overview';
const adminDrafts = new Map();
const adminFilters = new Map();

function adminNavigation() {
  return `<nav class="nav admin-sections" aria-label="Админ-панель">
    <button onclick="go('home')"><span class="nav-icon">←</span>В приложение</button>
    ${Object.entries(adminSections).map(([key,[title,path]]) =>
      `<button ${key===adminSection?'class="active" aria-current="page"':''} onclick="openAdmin('${key}')">
        <span class="nav-icon">${teamIcon(path)}</span>${title}</button>`).join('')}
    <button class="nav-exit" onclick="logout()">Выйти</button>
  </nav>`;
}

function openAdmin(section, status) {
  adminSection = section;
  if (status !== undefined) adminFilters.set(section,{status});
  err = '';
  render();
  scrollTo(0,0);
}

function adminMembers() {
  return state.users.filter(user => user.role !== 'admin');
}

function adminOverview() {
  const members = adminMembers();
  const statuses = new Map(state.questionnaire_statuses.map(row => [row.id,row]));
  const done = members.filter(u => statuses.get(u.id)?.completed);
  const started = members.filter(u => questionnaireStatusKey(statuses.get(u.id)) === 'in_progress').length;
  const teams = state.distribution || {};
  const missing = done.filter(u => !u.team).length;
  const assigned = new Set(state.experts.map(x => String(x.user_id)));
  const applications = expertApplicationRows().filter(x => !assigned.has(x.id)).length;
  const rate = members.length ? Math.round(done.length / members.length * 100) : 0;
  const tasks = [];
  if (!state.marathon?.scheduled) tasks.push(['seasons','Настроить расписание сезонов']);
  if (teams.stale) tasks.push(['teams','Анкеты изменились. Пересчитать составы']);
  else if (teams.status === 'draft') tasks.push(['teams','Проверить черновик распределения']);
  else if (teams.status === 'approved' && missing) tasks.push(['teams',`Сдали анкету, но без команды · ${missing}`]);
  else if ((!teams.status || teams.status === 'not_started') && done.length >= 2) tasks.push(['teams','Подготовить распределение по командам']);
  if (applications) tasks.push(['experts',`Заявки без назначения · ${applications}`]);
  if (started) tasks.push(['people',`Незавершенные анкеты · ${started}`,'in_progress']);
  const untouched = members.length - done.length - started;
  if (untouched) tasks.push(['people',`Не начинали анкету · ${untouched}`,'not_started']);
  return `<div class="cards admin-metrics">${[
    ['people','Участники',members.length],['survey','Анкеты',done.length],
    ['teams','Команды',teams.teams?.length || 0],['experts','Заявки экспертов',expertApplicationRows().length]
  ].map(([key,label,count])=>`<button class="adm-card adm-card-accent" onclick="openAdmin('${key}')">
    ${teamIcon(adminSections[key][1])}${label}<strong>${count}</strong></button>`).join('')}</div>
  <div class="admin-summary">
    ${card('Требуют внимания',tasks.map(([key,label,status='']) =>
      `<button class="admin-task" onclick="openAdmin('${key}','${status}')">${label}<span>→</span></button>`).join('') || '<p class="muted">Нет открытых задач</p>')}
    ${card('Сбор анкет',`<strong class="admin-rate">${members.length ? rate+'%' : '—'}</strong>
      <progress value="${rate}" max="100" aria-label="Доля заполненных анкет"></progress>
      <p>Завершили ${done.length} из ${members.length}</p>
      <button class="btn-secondary" onclick="openAdmin('survey')">Открыть анкеты</button>`)}
  </div>`;
}

function adminActivity() {
  const members = adminMembers().filter(u=>u.tracking !== false);
  const active = members.filter(u=>u.progress > 0).length;
  const mean = members.length ? Math.round(members.reduce((n,u)=>n+u.progress,0)/members.length)+'%' : '—';
  return card('Активность в сезоне',`<p>С трекером · ${members.length} &nbsp; / &nbsp; С прогрессом выше нуля · ${active} &nbsp; / &nbsp; Средний прогресс · ${mean}</p>
    <button class="btn-secondary" onclick="openAdmin('people','')">Посмотреть участников</button>`);
}

function adminPage() {
  const pages = {
    overview: adminOverview,
    people: () => adminCreateUser() + adminParticipants(),
    survey: questionnaireAdmin,
    teams: distributionAdmin,
    experts: () => expertApplicationsAdmin() + card('Управление экспертами',adminExperts()),
    analytics: () => adminActivity() + questionnaireFunnel() + card('Итоги сезонов',seasonReports()),
    draw: () => adminDraw() + adminParticipants(),
    notices: adminNotices,
    seasons: seasonAdmin,
    settings: () => card('Сброс анкетирования',`<p>Удаляет ответы, черновики анкет и распределение по командам. Учетные записи сохраняются.</p>
      <button class="btn-secondary btn-danger" onclick="resetQuestionnaires()">Сбросить результаты анкетирования</button>`)
  };
  const season = seasonStatus() || (state.season_day ? `${esc(state.season)} · День ${state.season_day} из 21` : 'Расписание не задано');
  return `<div class="hero"><p class="muted small">Админ-панель · ${season}</p>
    <h1>${adminSection==='overview'?'Обзор марафона':adminSections[adminSection][0]}</h1></div>
    <div id="admin-feedback" role="status"></div>${pages[adminSection]()}`;
}

function participantCard(id) {
  const user = state.users.find(u => String(u.id) === id);
  const status = state.questionnaire_statuses.find(s => s.id === user.id);
  showModal(esc(user.name),`<p>Логин · ${esc(user.login)}</p><p>Команда · ${esc(user.team || 'Без команды')}</p>
    <p>Прогресс · ${user.tracking===false?'Без трекера':user.progress+'%'}</p>
    <p>Шансы · ${user.chances} из 7</p><p>Анкета · ${questionnaireBadge(status)}</p>
    ${status?.completed || status?.draft ? `<button class="btn-secondary" data-id="${esc(id)}" onclick="showAnswers(this.dataset.id)">Посмотреть ответы</button>` : ''}`);
}

function adminParticipants() {
  const statuses = new Map(state.questionnaire_statuses.map(status => [status.id,status]));
  const members = adminMembers();
  const draw = adminSection === 'draw';
  const survey = adminSection === 'survey';
  const counts = {not_started:0,in_progress:0,completed:0};
  const rows = members.map(user => {
    const status = statuses.get(user.id);
    const key = questionnaireStatusKey(status);
    counts[key]++;
    const name = `<button class="admin-name" data-id="${esc(user.id)}" onclick="participantCard(this.dataset.id)">${esc(user.name)}</button>`;
    const chances = draw && !state.draw.finalized ? `<form class="chance-entry" data-api="chances">
      <input type="hidden" name="id" value="${esc(user.id)}">
      <input class="field-input" type="number" name="value" min="0" max="7" required value="${user.chances}" aria-label="Шансы · ${esc(user.name)}">
      <button class="btn-secondary">Сохранить</button><button type="reset" class="icon-btn" aria-label="Отменить изменения">↶</button></form>` : user.chances;
    return `<tr data-questionnaire-status="${key}" data-team="${esc(user.team)}" data-progress="${user.progress}" data-chances="${user.chances}">
      <td>${name}<div class="small muted">${esc(user.login)}</div></td>
      ${survey?'':`<td data-label="Команда">${esc(user.team || '—')}</td><td data-label="Прогресс">${user.tracking===false?'Без трекера':user.progress+'%'}</td><td data-label="Шансы">${chances}</td>`}
      ${draw?'':`<td class="admin-questionnaire-status">${questionnaireBadge(status)}
        ${status?.visit?.last ? `<div class="small">Последний экран · ${esc(qScreenNames.get(status.visit.last) || status.visit.last)}${status.visit.interrupted?' · Прервано':''}</div>` : ''}</td>`}
      ${survey?`<td>${status?.completed||status?.draft?`<button class="btn-secondary" data-id="${esc(user.id)}" onclick="showAnswers(this.dataset.id)">Посмотреть ответы</button>`:'—'}</td>`:''}
    </tr>`;
  });
  const options = Object.entries(questionnaireStatuses);
  return card(survey?'Ответы участников':draw?'Шансы участников':'Список участников',`<div class="admin-participants">
    <div class="admin-filters">
      <label>Имя или логин<input class="field-input" type="search" data-filter="query" placeholder="Поиск"></label>
      <label>Команда<select class="field-input" data-filter="team"><option value="">Все команды</option><option value="-">Без команды</option>
        ${[...new Set(members.map(u=>u.team).filter(Boolean))].sort().map(t=>`<option value="t${esc(t)}">${esc(t)}</option>`).join('')}</select></label>
      <label>Статус анкеты<select class="field-input" id="participant-questionnaire-filter" data-filter="status"><option value="">Все статусы</option>
        ${options.map(([key,x])=>`<option value="${key}">${x.label}</option>`).join('')}</select></label>
      <label>Сортировка<select class="field-input" data-filter="sort"><option value="">По умолчанию</option><option value="name">Имя А–Я</option>
        ${survey?'':'<option value="progress">Прогресс ↓</option><option value="chances">Шансы ↓</option>'}</select></label>
    </div>
    ${draw?'':`<ul class="admin-questionnaire-counts">${options.map(([key,x])=>`<li class="${x.badgeClass}">${x.label} <strong>${counts[key]}</strong></li>`).join('')}</ul>`}
    ${draw||survey?'':`<label><input type="checkbox" class="admin-questionnaire-toggle" ${showParticipantQuestionnaireStatus?'checked':''} onchange="showParticipantQuestionnaireStatus=this.checked"> Показывать статус анкеты</label>`}
    <div class="scroll"><table class="admin-table"><thead><tr><th>Имя и логин</th>
      ${survey?'':'<th>Команда</th><th>Прогресс</th><th>Шансы</th>'}
      ${draw?'':'<th class="admin-questionnaire-status">Статус анкеты</th>'}${survey?'<th>Ответы</th>':''}
    </tr></thead><tbody>${rows.join('')}</tbody></table></div>
    <div class="admin-paging" hidden><button class="btn-secondary" data-prev>Назад</button>
      <span role="status"></span><button class="btn-secondary" data-next>Далее</button></div>
    <p class="muted admin-participants-empty" hidden>Участники не найдены.</p>
  </div>`);
}

function bindParticipantFilters() {
  const list = $('.admin-participants');
  if (!list) return;
  const tbody = list.querySelector('tbody');
  const rows = [...tbody.rows];
  const fields = [...list.querySelectorAll('[data-filter]')];
  const filters = adminFilters.get(adminSection) || {};
  const pager = list.querySelector('.admin-paging');
  const size = 25;
  function apply(sort, page = 0) {
    for (const field of fields) filters[field.dataset.filter] = field.value;
    adminFilters.set(adminSection, filters);
    const {query,team,status} = filters;
    if (sort) {
      const ordered = [...rows];
      if (filters.sort === 'name') ordered.sort((a,b)=>a.cells[0].textContent.localeCompare(b.cells[0].textContent,'ru'));
      else if (filters.sort) ordered.sort((a,b)=>b.dataset[filters.sort]-a.dataset[filters.sort]);
      tbody.append(...ordered);
    }
    for (const row of rows) {
      row.hidden = Boolean((status && row.dataset.questionnaireStatus !== status) ||
        (team && (row.dataset.team?'t'+row.dataset.team:'-') !== team) ||
        !row.cells[0].textContent.toLowerCase().includes(query.trim().toLowerCase()));
    }
    const matches = [...tbody.rows].filter(row=>!row.hidden);
    filters.page = Math.min(page,Math.max(0,Math.ceil(matches.length/size)-1));
    const first = filters.page * size;
    matches.forEach((row,i)=>row.hidden = i < first || i >= first+size);
    pager.hidden = matches.length <= size;
    pager.querySelector('[data-prev]').disabled = !first;
    pager.querySelector('[data-next]').disabled = first+size >= matches.length;
    pager.querySelector('span').textContent = `${first+1}–${Math.min(first+size,matches.length)} из ${matches.length}`;
    list.querySelector('.admin-participants-empty').hidden = matches.length > 0;
  }
  for (const field of fields) {
    field.value = filters[field.dataset.filter] || '';
    field.oninput = () => apply(field.dataset.filter === 'sort');
  }
  pager.onclick = event => {
    if (!event.target.matches('button')) return;
    apply(false,filters.page + (event.target.hasAttribute('data-next')?1:-1));
    list.scrollIntoView({block:'start'});
  };
  apply(true, filters.page);
}

function adminCreateUser() {
  return pulseMode?'':`<details class="admin-create"><summary>Создать пользователя</summary><form data-api="user_create" class="form"><input class="field-input" name="name" placeholder="Имя" required><input class="field-input" name="login" placeholder="Логин" required><input class="field-input" type="password" name="password" minlength="8" placeholder="Пароль (от 8 символов)" required><input class="field-input" name="goal" placeholder="Цель"><button class="btn-primary">Создать</button></form></details>`;
}

function adminNotices() {
  return card('Уведомления',`<form class="form" data-api="notice"><input class="field-input" name="text" placeholder="Текст уведомления" required><button class="btn-primary">Опубликовать</button></form>${state.notices.map(x=>`<div class="item">${readable(x.text,'Уведомление',120)} <span class="muted small">${x.date}</span>${x.photo?` <a target="_blank" rel="noopener" href="${basePath}api/metric_photo?id=${encodeURIComponent(x.photo)}">Посмотреть фото</a>`:''}</div>`).join('')}`);
}

function adminDraw() {
  const locked = state.draw.finalized;
  return card(locked?'Шансы зафиксированы':'Проверка шансов',locked ?
    `<button class="btn-secondary btn-danger" onclick="if(confirm('Снова разрешить изменение шансов?')) act('draw_cancel',{})">Отменить финализацию шансов</button>` :
    `<p>Укажите от 0 до 7 шансов и сохраните каждую измененную строку.</p>
    <button class="btn-primary" onclick="finalizeDraw()">Финализировать шансы</button>`);
}

function finalizeDraw() {
  if ($('.chance-entry[data-edited]')) {
    const dirty = $('.chance-entry[data-edited]');
    const id = dirty.elements.namedItem('id').value;
    const user = state.users.find(u=>String(u.id)===id);
    alert('Сохраните или отмените изменения для участника «'+user.name+'».');
    adminFilters.set('draw',{query:user.login || user.name});
    render();
    return;
  }
  if (confirm('Зафиксировать шансы всех участников? Редактирование будет заблокировано.')) act('draw',{});
}

function questionnaireAdmin() {
  return card('Прием анкет',`<p><a href="${questionnairePath}">Ссылка на анкету</a></p>
    <form data-api="questionnaire_settings" class="form">
      <label class="field-wrap"><span class="field-label">Закрыть анкеты с даты (МСК)</span>
      <input class="field-input" name="closes_at" type="datetime-local" value="${esc(state.questionnaire_config.closes_at||'')}"></label>
      <button class="btn-secondary">Сохранить</button>
    </form><p><button class="btn-secondary" onclick="exportAnswers()">Выгрузить ответы в Excel (CSV)</button></p>`) + adminParticipants();
}

function assignTeams() {
  const count = Number($('#bgp-team-count').value);
  if (count === 2 && !confirm('Создать 2 тестовые команды вместо 10?')) return;
  if (state.distribution?.status === 'draft' && !confirm('Заменить черновик? Ручные перестановки будут потеряны.')) return;
  act('questionnaire_assign',{team_count:count});
}

function prepareExpert(id) {
  const form = $('form[data-api="expert_admin"]');
  const entry = expertApplicationRows().find(x=>x.id===id);
  if (!entry || (form.dataset.edited && !confirm('Заменить введенные данные данными из заявки?'))) return;
  const fields = form.elements;
  fields.namedItem('name').value = entry.name;
  fields.user_id.value = id;
  fields.category.value = entry.topics.split(', ')[0] || qStages[0];
  fields.help.value = entry.topics;
  for (const field of [fields.help,fields.namedItem('name')]) field.dispatchEvent(new Event('input',{bubbles:true}));
  fields.basis.value = '';
  form.dataset.edited = 'true';
  form.scrollIntoView({block:'center'});
  fields.help.focus({preventScroll:true});
}

function draftKey(form) {
  return (form.dataset.api || form.id) + ':' + (form.elements.namedItem('id')?.value || '');
}

function rememberAdminForms() {
  for (const form of document.querySelectorAll('.admin-shell .main form[data-edited]')) {
    const values = {};
    for (const field of form.elements) {
      if (field.name && (!field.disabled || form.dataset.api) && field.type !== 'hidden') values[field.name] = field.value;
    }
    adminDrafts.set(draftKey(form),values);
  }
}

function bindAdmin() {
  for (const form of document.querySelectorAll('.admin-shell .main form')) {
    const draft = adminDrafts.get(draftKey(form));
    if (draft) {
      for (const [name,value] of Object.entries(draft)) {
        const field = form.elements.namedItem(name);
        if (field && !field.disabled) field.value = value;
      }
      form.dataset.edited = 'true';
      if (form.closest('details')) form.closest('details').open = true;
    }
    form.onreset = () => {
      adminDrafts.delete(draftKey(form));
      delete form.dataset.edited;
    };
    if (!form.dataset.api) continue;
    form.onsubmit = async event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      const key = draftKey(form);
      const button = form.querySelector('button:not([type]),button[type=submit]');
      if (button.disabled) return;
      button.disabled = true;
      const owner = state.me.id;
      const fields = [...form.elements].filter(field=>!field.disabled);
      fields.forEach(field=>field.disabled=true);
      try {
        const updated = await api(form.dataset.api,data);
        if (state?.me.id !== owner) return;
        adminDrafts.delete(key);
        delete form.dataset.edited;
        state = updated;
        err = '';
        render();
        const feedback = $('#admin-feedback');
        if (feedback) feedback.textContent = form.dataset.api === 'notice' ? 'Опубликовано' : 'Сохранено';
      } catch (error) {
        fields.forEach(field=>field.disabled=false);
        button.disabled = false;
        let message = form.querySelector('[role=alert]');
        if (!message) {
          message = document.createElement('span');
          message.className = 'error';
          message.setAttribute('role','alert');
          form.append(message);
        }
        message.textContent = error.message;
      }
    };
  }
  bindSeasonAdmin();
  bindParticipantFilters();
}


function toggleTheme(button) {
  const light = document.documentElement.dataset.theme !== 'light';
  if (light) document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  try { localStorage.setItem('bgp_theme', light ? 'light' : 'dark'); } catch {}
  $('meta[name="theme-color"]').content = light ? '#dedad6' : '#0c0d0c';
  button.setAttribute('aria-pressed', String(light));
}

function header(user, exitOnly = false) {
  return `<header class="top">
    ${user && !exitOnly ? `<button class="burger-btn icon-btn" type="button" aria-label="Открыть меню" aria-haspopup="dialog" aria-controls="mobile-nav" onclick="$('#mobile-nav').showModal()">☰</button>` : ''}
    <div class="logo"><span class="logo-mark">BGP</span> Будь в форме</div>
    ${exitOnly ? '<button class="top-exit btn-secondary" type="button" onclick="logout()">Выйти</button>' : ''}
    <button class="icon-btn" type="button" title="Светлая тема" aria-label="Светлая тема" aria-pressed="${document.documentElement.dataset.theme === 'light'}" onclick="toggleTheme(this)">☼</button>
  </header>`;
}

function navigation(user) {
  if (tab === 'admin' && user.role === 'admin') return adminNavigation();
  const useSectionIcons = tab.startsWith('team') || tab === 'rating';
  const entries = user.role === 'admin' ? [...nav, ['admin', '⚙', 'Админка']] : nav;
  const icons = {
    home:'m3 11 9-8 9 8m-3-2v12h-4v-6h-4v6H6V9',
    chat:teamChatIcon,
    rating:'M4 20v-6h4v6H4Zm6 0V4h4v16h-4Zm6 0V9h4v11h-4Z',
    team:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm8 4a4 4 0 0 1 3 4v2m-5-17a4 4 0 0 1 0 7',
    experts:'M12 2c0 6 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-4 10-10Z'
  };
  return `<nav class="nav" aria-label="Разделы приложения">${entries.map(([id, icon, title]) =>
    `<button class="${(tab === id || (tab === 'team-chat' && id === 'team')) ? 'active' : ''}" ${(tab === id || (tab === 'team-chat' && id === 'team')) ? 'aria-current="page"' : ''}
      onclick="go('${id}')"><span class="nav-icon" aria-hidden="true">${useSectionIcons && icons[id] ? teamIcon(icons[id]) : icon}</span>${title}</button>`
  ).join('')}<button class="nav-exit" onclick="logout()">Выйти</button></nav>`;
}

function showModal(title, body, closeLabel = 'Закрыть', extraClass = '') {
  const dialog = document.createElement('dialog');
  dialog.className = `adm-card adm-card-accent modal-card modal-backdrop ${extraClass}`;
  const heading = 'modal-title-' + document.querySelectorAll('dialog').length;
  dialog.setAttribute('aria-labelledby', heading);
  dialog.innerHTML = `<h2 id="${heading}">${title}</h2>${body}<form method="dialog"><button class="btn-primary">${closeLabel}</button></form>`;
  addTextPreviews(dialog);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), {once: true});
  dialog.showModal();
  return dialog;
}

matchMedia('(max-width: 860px)').addEventListener('change', event => {
  if (!event.matches) $('#mobile-nav[open]')?.close();
});

const laptop = matchMedia('(min-width: 1000px) and (min-height: 580px)');

// Keep the full value in the DOM. Only the compact layout limits the preview.
function readable(value, title, threshold = 60) {
  const text = String(value ?? '');
  if (text.length <= threshold && !text.includes('\n')) return esc(text);
  return `<button type="button" class="read-text" data-heading="${esc(title)}" title="Открыть текст целиком">
    <span>${esc(text)}</span><i aria-hidden="true">↗</i></button>`;
}

function addTextPreviews(root) {
  for (const field of root.querySelectorAll('textarea.field-input, input.field-input:not([type]), input.field-input[type=text]')) {
    if (field.closest('.text-entry, .plan-choice, [data-habit-custom]')) continue;
    const wrapper = document.createElement('span');
    wrapper.className = 'text-entry';
    const open = document.createElement('button');
    open.type = 'button';
    open.title = 'Прочитать текст целиком';
    open.setAttribute('aria-label', open.title);
    open.textContent = '↗';
    field.before(wrapper);
    wrapper.append(field, open);
    const update = () => { open.hidden = field.value.length < 12 && !field.value.includes('\n'); };
    field.addEventListener('input', update);
    open.onclick = () => readPages(field.labels?.[0]?.querySelector('.field-label')?.textContent ||
      field.getAttribute('aria-label') || field.placeholder || 'Полный текст', field.value);
    update();
  }
}

document.addEventListener('reset', event => {
  queueMicrotask(() => event.target.querySelectorAll('.text-entry > button').forEach(button => {
    button.hidden = !button.previousElementSibling.value;
  }));
});

document.addEventListener('click', event => {
  const button = event.target.closest('.read-text');
  if (button) readPages(button.dataset.heading, button.querySelector('span').textContent);
});

function readPages(title, text, source) {
  const dialog = showModal(esc(title), `<div class="reader-page" aria-live="polite"></div>
    <nav aria-label="Страницы текста">
      <button type="button" class="btn-secondary">← Назад</button>
      <span></span>
      <button type="button" class="btn-secondary">Далее →</button>
      ${source ? '<button type="button" class="btn-secondary">Все ответы анкеты</button>' : ''}
    </nav>`, 'Закрыть', 'text-reader');
  const page = dialog.querySelector('.reader-page');
  const [back, status, next, toggle] = dialog.querySelector('nav').children;
  const segmenter = new Intl.Segmenter('ru');
  let raw = false, start = 0, end = 0, history = [];
  function display() {
    const value = raw ? source : text;
    // Measure against the real line wraps, including explicit newlines and emoji.
    const tail = value.slice(start);
    const offsets = Array.from(segmenter.segment(tail), part => part.index);
    offsets.push(tail.length);
    let low = 0, high = offsets.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      page.textContent = tail.slice(0, offsets[middle]);
      if (page.scrollHeight <= page.clientHeight) low = middle;
      else high = middle - 1;
    }
    end = start + (offsets[low] || offsets[1] || 0);
    page.textContent = value.slice(start, end);
    back.disabled = !history.length;
    next.disabled = end >= value.length;
    status.textContent = 'Страница ' + (history.length + 1);
  }
  back.onclick = () => { start = history.pop(); display(); };
  next.onclick = () => { history.push(start); start = end; display(); };
  function reset() {
    start = 0;
    history = [];
    display();
  }
  if (toggle) toggle.onclick = () => {
    raw = !raw;
    toggle.textContent = raw ? 'К сводке' : 'Все ответы анкеты';
    reset();
  };
  const observer = new ResizeObserver(reset);
  observer.observe(page);
  dialog.addEventListener('close', () => observer.disconnect(), {once:true});
  display();
}

// Keep the original DOM and form values when changing pages or resizing.
function paginate(container, items, size, label, initial = 0) {
  const rows = Array.from(items);
  const count = Math.ceil(rows.length / size);
  const controls = document.createElement('nav');
  controls.className = 'page-controls';
  controls.setAttribute('aria-label', label);
  controls.innerHTML = '<button type="button" class="btn-secondary">← Назад</button><span aria-live="polite"></span><button type="button" class="btn-secondary">Далее →</button>';
  const [back, status, next] = controls.children;
  let current = initial;
  function select(index) {
    current = Math.max(0, Math.min(count - 1, index));
    rows.forEach((row, i) => row.classList.toggle('off-page', Math.floor(i / size) !== current));
    status.textContent = `${current + 1} / ${count}`;
    back.disabled = current === 0;
    next.disabled = current === count - 1;
    controls.dataset.page = current;
  }
  back.onclick = () => select(current - 1);
  next.onclick = () => select(current + 1);
  if (count > 1) container.append(controls);
  select(initial);
  return select;
}

function registrationClosed() {
  return state.me.role !== 'admin' && !state.questionnaire.completed && state.questionnaire.globally_closed;
}

function renderClosedRegistration() {
  if (location.hash === '#intro') return renderWelcomeBanners(esc(new URL('#cartoon', location.href).href));
  if (location.hash === '#cartoon') return renderProductIntro();
  const finished = location.hash === '#thanks';
  const status = state.distribution?.status === 'approved' ? 'Команды уже сформированы.' : 'Срок подачи анкет истёк.';
  $('#app').innerHTML = `<main class="login-shell mx-auto">${header(state.me,true)}
    <section class="login adm-card adm-card-accent">
      <h1>${finished ? 'Спасибо!' : 'Регистрация завершена'}</h1>
      ${finished ? '<p>Для заполнения анкеты свяжись с организатором.</p>' : `
        <p>${status} Если хочешь присоединиться к марафону, свяжись с организатором.</p>
        <p>А пока предлагаем посмотреть интро — баннеры и анимацию о программе.</p>`}
      <div class="registration-actions">
        <button class="btn-${finished ? 'secondary' : 'primary'}" type="button" id="watch-intro">${finished ? 'Посмотреть ещё раз' : 'Посмотреть интро'}</button>
        <a class="btn-${finished ? 'primary' : 'secondary'}" href="mailto:ekaterina.solovyeva@bgplaw.com?subject=Будь%20в%20форме%20—%20участие%20в%20марафоне">Связаться с организатором</a>
      </div>
    </section></main>`;
  $('#watch-intro').onclick = () => {
    history.pushState(null, '', new URL('#intro', location.href));
    render();
    scrollTo(0, 0);
  };
}

function renderWelcomeBanners(startPath = questionnairePath) {
  const benefits = [
    ['Знакомства по интересам', 'Найдешь среди коллег тех, с кем вас объединяет больше, чем профессия.'],
    ['Поддержка команды', 'Сможешь делиться успехами и трудностями.'],
    ['Обмен опытом', 'Узнаешь вдохновляющие истории коллег, их достижения и интересы. Поделишься своей экспертизой.'],
    ['Индивидуальный набор целей', 'Проверишь, что можно изменить за 21 день.'],
    ['Привычки под свой график', 'Начнешь с 1 шага в день.'],
    ['Шанс выиграть авиабилеты', 'Главный приз программы.'],
  ];
  $('#app').innerHTML = `<main class="welcome-banners" aria-label="Знакомство с программой «Будь в форме BGP»">
    <div class="welcome-banners__artwork welcome-banners__hero">
      <img src="assets/intro/1.webp?v=2" width="1789" height="879" alt="63 дня заботы о себе. 3 полумарафона — повод заняться здоровьем и пообщаться за рамками рабочих задач.">
      <svg class="welcome-banners__caption" viewBox="0 0 1789 879" aria-hidden="true">
        <rect x="76" y="528" width="718" height="177" rx="26" fill="#101415" style="filter:blur(8px)"/>
        <g fill="white" font-family="TT Hoves Pro Expanded, sans-serif" font-weight="300" font-size="38">
          <text x="104" y="582" textLength="545" lengthAdjust="spacingAndGlyphs">3 полумарафона — повод</text>
          <text x="104" y="625" textLength="707" lengthAdjust="spacingAndGlyphs">заняться здоровьем и пообщаться</text>
          <text x="104" y="668" textLength="578" lengthAdjust="spacingAndGlyphs">за рамками рабочих задач</text>
        </g>
      </svg>
      <!-- Match the source artwork so the caption covers the baked-in pill at every size. -->
      <svg class="welcome-banners__caption" viewBox="0 0 1789 879" role="img" aria-label="Пройти путь вместе">
        <defs>
          <linearGradient id="caption-backdrop" x2="0" y2="100%">
            <stop stop-color="#0c0c0c" stop-opacity="0"/>
            <stop offset="16%" stop-color="#0c0c0c"/>
            <stop offset="82%" stop-color="#0b0b0b"/>
            <stop offset="100%" stop-color="#0b0b0b" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path fill="url(#caption-backdrop)" d="M872 540H1236V638L1200 658H872Z"/>
        <text x="1054" y="607" text-anchor="middle" fill="#adf8fa" font-family="Arial, sans-serif" font-size="30" font-style="italic">Пройти путь вместе</text>
      </svg>
      <div class="welcome-banners__phone-light welcome-banners__phone-light--left" aria-hidden="true"></div>
      <div class="welcome-banners__phone-light welcome-banners__phone-light--right" aria-hidden="true"></div>
    </div>
    <div class="welcome-banners__artwork welcome-banners__program">
      <img src="assets/intro/2.webp?v=2" width="1678" height="937" alt="3 полумарафона по 21 дню. На каждый полумарафон ты сам выбираешь 1 цель по его теме. Темы — питание, движение и восстановление.">
      <svg class="welcome-banners__caption" viewBox="0 0 1678 937" aria-hidden="true">
        <path d="M54 156H575V226H832V370H54Z" fill="#0a1318" style="filter:blur(6px)"/>
        <g fill="white" font-family="Hoves Welcome, sans-serif" font-weight="600">
          <text x="94" y="218" font-size="36">3 полумарафона по 21 дню</text>
          <text x="94" y="291" font-size="30">На каждый полумарафон ты сам</text>
          <text x="94" y="335" font-size="30">выбираешь 1 цель по его теме.</text>
        </g>
      </svg>
      <div class="welcome-banners__track-light" aria-hidden="true"></div>
      <div class="welcome-banners__goal-light" aria-hidden="true"></div>
    </div>
    <div class="welcome-banners__race">
      <img src="assets/intro/3.webp" width="1572" height="885" alt="Как проходит программа: выбираешь цели, находишь команду, ежедневно отмечаешь прогресс и участвуешь в жизни сообщества.">
      <svg class="welcome-banners__caption" viewBox="0 0 1572 885" aria-hidden="true">
        <rect x="26" y="57" width="887" height="157" rx="35" fill="#0d181e" style="filter:blur(12px)"/>
        <text x="80" y="171" fill="white" font-family="Hoves Welcome, sans-serif" font-size="55" font-weight="600" textLength="732" lengthAdjust="spacingAndGlyphs">Как проходит программа</text>
      </svg>
      <span class="welcome-banners__car-cover" aria-hidden="true"></span>
      <span class="welcome-banners__car" aria-hidden="true"></span>
    </div>
    <div class="welcome-banners__artwork welcome-banners__experts">
      <img src="assets/intro/experts.jpg" width="2857" height="1373" alt="Эксперты среди нас. Наши коллеги поделятся личным опытом формирования здоровых привычек. А каким опытом можешь поделиться ты?">
      <div class="welcome-banners__expert-glint" aria-hidden="true"></div>
    </div>
    <section class="welcome-banners__benefits" aria-labelledby="welcome-benefits-title">
      <h2 id="welcome-benefits-title">Вступив в наше сообщество, ты получишь</h2>
      <ul class="welcome-banners__tiles">
        ${benefits.map(([title, description], index) => `<li class="welcome-banners__tile">
          <div class="welcome-banners__tile-art" aria-hidden="true"></div>
          <div class="welcome-banners__tile-copy">
            ${index === benefits.length - 1 ? '<strong class="welcome-banners__prize">100 000 ₽</strong>' : ''}
            <h3>${title}</h3>
            <p>${description}</p>
          </div>
        </li>`).join('')}
      </ul>
    </section>
    <div class="welcome-banners__finish">
      <img src="assets/intro/6.webp" width="1573" height="781" alt="Что поможет тебе чувствовать себя лучше?">
      <div class="welcome-banners__finish-light" aria-hidden="true"></div>
      <div class="welcome-banners__join-slot">
        <a class="welcome-banners__cta" href="${startPath}">Начать</a>
      </div>
    </div>
  </main>`;
  const panels = [...$('.welcome-banners').children];
  panels.slice(1).forEach(panel => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'welcome-banners__scroll';
    button.setAttribute('aria-label', 'Перейти к следующему баннеру');
    button.innerHTML = `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor"
        stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 6l12 10L28 6M4 16l12 10 12-10"/>
    </svg>`;
    button.addEventListener('click', () => panel.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    }));
    panel.before(button);
  });
  const finish = $('.welcome-banners__finish');
  if (registrationClosed() || (startPath === questionnairePath && state.me.role !== 'admin' &&
      state.questionnaire.can_edit && !state.questionnaire.completed && !state.questionnaire.draft)) {
    bindStoryStart(finish);
  }

  if (!('IntersectionObserver' in window)) return;
  const carCover = $('.welcome-banners__car-cover');
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting, intersectionRatio} of entries) {
      if (!isIntersecting || intersectionRatio < 0.15) continue;
      if (target === carCover) target.parentElement.classList.add('welcome-banners__race--started');
      else target.classList.add('welcome-banners__revealed');
      observer.unobserve(target);
    }
  }, {threshold: 0.15});
  panels.slice(0, -1).forEach(panel => observer.observe(panel));
  document.querySelectorAll('.welcome-banners__tile').forEach(tile => observer.observe(tile));
  observer.observe(carCover);

  const pulseObserver = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      target.classList.toggle('welcome-banners__pulse-visible', isIntersecting);
    }
  });
  pulseObserver.observe(finish);
  pulseObserver.observe($('.welcome-banners__prize').closest('.welcome-banners__tile'));
}

function bindStoryStart(finish) {
  const promo = finish.closest('.welcome-banners');
  const start = finish.querySelector('.welcome-banners__cta');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const courtImages = courtFrameFiles.map(file => {
    const image = new Image();
    image.src = storyFrameUrl(file);
    return image;
  });
  const courtReady = Promise.all(courtImages.map(image => image.decode().then(() => image, () => null)));
  let starting = false;

  start.addEventListener('click', async event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (starting) return;
    starting = true;
    start.setAttribute('aria-disabled', 'true');

    const images = await courtReady;
    if (!promo.isConnected) return;
    if (!images.at(-1)) {
      location.assign(start.href);
      return;
    }

    const animate = motion.matches;
    const blackout = document.createElement('div');
    blackout.className = 'story-blackout';
    blackout.innerHTML = `<p class="story-blackout__title" hidden>
      <span>Даже тем, кто привык побеждать,</span>
      <strong>нужен пит-стоп</strong>
    </p>`;
    const title = blackout.querySelector('p');
    document.body.append(blackout);

    if (animate) {
      finish.animate({opacity: [1, 0]}, {duration: 300, easing: 'ease-in', fill: 'forwards'});
      const dim = blackout.animate({opacity: [0, 1]}, {duration: 350, easing: 'ease-in-out'});
      await dim.finished;
      title.hidden = false;
      const [lead, emphasis] = title.children;
      const fadeIn = {duration: 280, easing: 'ease-out', fill: 'both'};
      lead.animate({opacity: [0, 1]}, fadeIn);
      await emphasis.animate({opacity: [0, 1]}, {...fadeIn, delay: 420}).finished;
      await title.animate({opacity: [1, 0]}, {
        delay: 1350, duration: 300, easing: 'ease-in', fill: 'forwards',
      }).finished;
      title.remove();
    } else {
      title.hidden = false;
      await new Promise(resolve => setTimeout(resolve, 2050));
    }

    if (!promo.isConnected) {
      blackout.remove();
      return;
    }
    history.pushState({fromWelcome: true}, '', start.href);
    if (!animate) {
      blackout.remove();
      renderProductIntro(images);
      return;
    }
    const reveal = {delay: 250, duration: 700, easing: 'ease-out', fill: 'both'};
    const next = renderProductIntro(images, reveal);
    await blackout.animate({opacity: [1, 0]}, reveal).finished;
    blackout.remove();
    next.disabled = false;
    if (next.isConnected && !next.hidden && document.activeElement === document.body) {
      next.focus({preventScroll: true});
    }
  });
}

window.addEventListener('popstate', () => {
  if (state) render();
});

let stopIntroSound;
function renderProductIntro(courtImages, reveal) {
  const scenes = [
    [1, 'Юрист завершает речь за трибуной и протягивает руку к слушателям. Коллега показывает большой палец.'],
    [2, 'Вечером юрист закрывает папку с делом.'],
    [3, 'Дома он кладет ключи на тумбочку.'],
    [4, 'Он садится в кресло. Пуговица отлетает, вырастает на переднем плане и ухмыляется. Герой смотрит на рубашку, затем закатывает глаза от досады.'],
    [6, 'Он открывает холодильник и закатывает глаза. В мыслях сменяются тарелки, но на каждой снова яичница, сосиски и хлеб.'],
    [7, 'Герой откусывает чипс, затем морщится и хватается за живот.'],
    [8, 'Он в ужасе смотрит на шкалу «Здоровье». Осталась 1 красная отметка.'],
    [9, 'Механик 2 раза стучит в дверь: «Тук-тук!»'],
    [10, 'Герой стоит у открытой двери, держась за живот. Механик говорит: «Мы вам поможем».'],
    [11, 'Сервисная карта: питание, движение, восстановление.'],
  ];
  const mealFiles = ['6-meal-1-hd', '6-meal-2-hd', '6-meal-3-hd'];
  const details = [
    '<span class="intro-detail intro-verdict">Дело выиграно!</span>',
    '',
    '<span class="intro-detail intro-keys">дзынь!</span>',
    '<span class="intro-detail intro-pop">щелк!</span><span class="intro-button"><i></i></span>',
    `<div class="intro-meals">${mealFiles.map(file =>
      `<img src="${storyFrameUrl(file)}" alt="">`).join('')}</div>`,
    '',
    '<div class="intro-health"><div class="intro-gauge"><i></i><i></i><i></i><i></i><i></i></div><span>Здоровье</span></div>',
    '<span class="intro-knocks"><span>Тук</span><span>-тук!</span></span><span class="intro-knock-impact"></span>',
    '<span class="intro-speech">Мы вам поможем</span>',
    `<div class="service-title">Сервисная карта</div>
    <div class="service-list">
      <div><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M29 7 22 14Q20 16 17 13T16 8L23 1M26 4 20 10M17 14 3 28" transform="translate(0 1)"/>
        <path fill="currentColor" stroke="none" d="M3 2Q0 5 5 12L10 16 12 14 14 16 16 14 6 3Q4 1 3 2M19 17 29 27Q31 29 28 31L16 20Z"/>
      </svg>Питание</div>
      <div><svg viewBox="0 0 32 32" fill="currentColor">
        <circle cx="23" cy="5" r="3.3"/>
        <path d="m8 12 5-4 6 1 5 6 5-4M18 11l-6 9-4 5-6 3m12-10 7 5-5 7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="m16 8 6 3-7 10-5-2Z"/>
      </svg>Движение</div>
      <div><svg viewBox="0 0 32 32" fill="currentColor">
        <path d="M16 3Q7 16 16 22Q25 16 16 3M5 7Q5 20 14 22Q9 17 11 11Q9 8 5 7M27 7Q27 20 18 22Q23 17 21 11Q23 8 27 7M0 16Q4 25 14 23Q7 21 5 16ZM32 16Q28 25 18 23Q25 21 27 16ZM3 25Q10 30 15 24ZM29 25Q22 30 17 24ZM16 24Q12 29 16 29Q20 29 16 24"/>
      </svg>Восстановление</div>
    </div>`,
  ];
  $('#app').innerHTML = `<main class="product-intro" aria-label="Знакомство с программой «Будь в форме BGP»">
    <div class="product-intro__progress" aria-hidden="true"><span></span>
      ${scenes.map(() => '<i></i>').join('')}
    </div>
    <div class="product-intro__scene">
      <div class="product-intro__art"></div>
      <p class="product-intro__description sr-only" role="status"></p>
    </div>
    <button class="product-intro__next" type="button" aria-label="Следующий кадр" ${reveal ? 'disabled' : ''}>
      <span>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 9a5 5 0 1 1 9-1M8 14V6a1.5 1.5 0 0 1 3 0v5l7 1.5a3 3 0 0 1 2 3L19 21H9l-5-7a1.6 1.6 0 0 1 2.4-2Z"/>
        </svg>
        Нажмите для продолжения в любом месте
      </span>
    </button>
    <button class="product-intro__sound" type="button" aria-label="Звук">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M11 4 5 9H2v6h3l6 5Z"/>
        <path class="sound-waves" d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>
        <path class="sound-cross" d="m16 9 6 6m0-6-6 6"/>
      </svg>
    </button>
    <button class="product-intro__skip" type="button" title="Пропустить историю">
      <span>Пропустить историю</span>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m4 6 6 6-6 6m7-12 6 6-6 6M20 5v14"/>
      </svg>
    </button>
    <button class="product-intro__back" type="button" aria-label="Вернуться к баннерам">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M20 12H4m7-7-7 7 7 7"/>
      </svg>
      <span>Назад</span>
    </button>
    <button class="product-intro__join" type="button" hidden>
      <svg viewBox="0 0 36 40" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" aria-hidden="true">
        <path d="M8 3H5Q2 3 3 9C5 26 21 26 23 9Q24 3 21 3H18M8 2v3M18 2v3M13 21v6a8.5 8.5 0 0 0 17 0v-3"/>
        <circle cx="30" cy="19" r="4.3"/><circle cx="30" cy="19" r=".9" fill="currentColor" stroke="none"/>
      </svg>
      <span class="product-intro__join-label">${registrationClosed() ? 'Завершить просмотр' : 'Запустить диагностику'}</span>
      <svg viewBox="0 0 26 20" fill="currentColor" aria-hidden="true">
        <path d="M0 1h6l9 9-9 9H0l9-9Zm11 0h6l9 9-9 9h-6l9-9Z"/>
      </svg>
      <span class="product-intro__ignition" aria-hidden="true"></span>
    </button>
  </main>`;

  const art = $('.product-intro__art');
  const intro = art.closest('.product-intro');
  const description = $('.product-intro__description');
  const progress = $('.product-intro__progress');
  const next = $('.product-intro__next');
  const back = $('.product-intro__back');
  const join = $('.product-intro__join');
  const artwork = {
    1: courtFrameFiles,
    2: ['2-hd'],
    3: ['3-hd'],
    4: ['4-pose-1-hd', '4-pose-2-hd', '4-annoyed-hd', '4-eye-roll-hd'],
    6: ['6-pose-1-hd', '6-pose-2-hd', '6-reaction-hd'],
    7: ['7-bite-hd', '7-stomach-hd'],
    8: ['8-health-hd'],
    9: ['9-knock-ready-hd', '9-door-knock-hd'],
    10: ['10-mechanic-door-hd'],
    11: ['10-service-hd'],
  };
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const frameFiles = frame => artwork[frame] ?? [String(frame)];
  // Beethoven's Fifth, I, bars 1–2 (brass adaptation), then a cash register.
  const verdict = new Audio(basePath+'assets/intro/story/verdict.wav');
  const keys = new Audio(basePath+'assets/intro/story/keys.wav');
  const buttonPop = new Audio(basePath+'assets/intro/story/button-pop.wav');
  const crunch = new Audio(basePath+'assets/intro/story/chip-crunch.wav?v=2');
  const lowHealth = new Audio(basePath+'assets/intro/story/low-health.wav?v=2');
  const doorOpen = new Audio(basePath+'assets/intro/story/door-open.wav');
  // Grieg, Peer Gynt Suite No. 1, IV (1888), opening theme.
  const nervous = new Audio(basePath+'assets/intro/story/nervous.wav');
  // Beethoven, Piano Sonata Op. 27 No. 2, I, bars 1–2, transposed to B minor.
  const tension = new Audio(basePath+'assets/intro/story/tension.wav');
  // Satie's Gymnopédie No. 1 (1888) continues while the extra texture fades.
  const mystery = new Audio(basePath+'assets/intro/story/mystery-layer.wav');
  mystery.loop = true;
  const calm = new Audio(basePath+'assets/intro/story/calm.wav');
  const ignition = new Audio(basePath+'assets/intro/story/engine-start.wav?v=2');
  const tracks = [nervous, tension, calm];
  for (const track of tracks) track.loop = true;
  // Artwork IDs skip 5. Scene 4 starts Grieg only after the pop.
  const musicAfterPop = {6: nervous, 7: tension, 8: tension, 9: calm, 10: calm, 11: calm};
  let textureFade;
  function stopTexture() {
    cancelAnimationFrame(textureFade);
    mystery.pause();
    mystery.currentTime = 0;
  }
  function fadeTexture() {
    const start = performance.now();
    function fade(now) {
      mystery.volume = Math.max(0, Math.min(1, 1 - (now - start) / 950));
      if (mystery.volume > 0) textureFade = requestAnimationFrame(fade);
      else stopTexture();
    }
    textureFade = requestAnimationFrame(fade);
  }
  let fadeRequest, fadingTo;
  function stopMusic() {
    cancelAnimationFrame(fadeRequest);
    fadingTo = undefined;
    for (const music of tracks) {
      music.pause();
      music.currentTime = 0;
      music.volume = 1;
    }
  }

  function fadeOutMusic(duration) {
    cancelAnimationFrame(fadeRequest);
    fadingTo = undefined;
    const start = performance.now();
    const levels = tracks.map(track => track.volume);
    function fade(now) {
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      const gain = (1 + Math.cos(Math.PI * progress)) / 2;
      tracks.forEach((track, i) => { track.volume = levels[i] * gain; });
      if (gain > 0) fadeRequest = requestAnimationFrame(fade);
      else stopMusic();
    }
    fadeRequest = requestAnimationFrame(fade);
  }

  function playCrunch(image) {
    // Fade the previous score under the bite. The clip ends with a silent beat.
    fadeOutMusic(300);
    function resume() {
      if (image.isConnected && art.contains(image)) changeMusic(tension);
    }
    crunch.onended = resume;
    crunch.play().catch(resume);
  }

  function changeMusic(incoming, duration = 950, initialVolume = 0) {
    const outgoing = tracks.filter(track => track !== incoming && !track.paused);
    if (fadingTo === incoming) return;
    cancelAnimationFrame(fadeRequest);
    if (!incoming.paused && !outgoing.length && incoming.volume === 1) {
      fadingTo = undefined;
      return;
    }
    fadingTo = incoming;
    const from = incoming.paused ? initialVolume : incoming.volume;
    const levels = outgoing.map(track => track.volume);
    incoming.volume = from;
    if (incoming.paused) incoming.play().catch(() => {});
    const start = performance.now();
    function fade(now) {
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      const angle = progress * Math.PI / 2;
      incoming.volume = Math.min(1, Math.hypot(from * Math.cos(angle), Math.sin(angle)));
      outgoing.forEach((track, i) => { track.volume = levels[i] * Math.cos(angle); });
      if (progress < 1) {
        fadeRequest = requestAnimationFrame(fade);
      } else {
        fadingTo = undefined;
        for (const track of outgoing) {
          track.pause();
          track.currentTime = 0;
          track.volume = 1;
        }
      }
    }
    fadeRequest = requestAnimationFrame(fade);
  }
  buttonPop.addEventListener('ended', () => {
    if (buttonPop.ended && art.isConnected && art.dataset.frame === '4') {
      nervous.play().catch(() => {});
    }
  });
  art.addEventListener('animationstart', event => {
    if (event.target.matches('.intro-verdict')) verdict.play().catch(() => {});
    if (event.animationName === 'intro-drop') keys.play().catch(() => {});
    if (event.animationName === 'intro-fly') popButton();
  });
  art.addEventListener('animationend', event => {
    if (event.animationName === 'intro-drain' && event.target.matches('.intro-gauge i:nth-child(2)')) {
      lowHealth.play().catch(() => {});
    }
  });
  const knock = new Audio(basePath+'assets/intro/story/door-knock.wav');
  // Scott Joplin, The Entertainer (John Stark, 1902), opening strain in swing time.
  const jazz = new Audio(basePath+'assets/intro/story/office-jazz.wav');
  jazz.preload = 'none';
  jazz.loop = true;
  const frameSounds = {1: verdict, 3: keys, 4: buttonPop, 7: crunch, 8: lowHealth, 9: knock, 10: doorOpen};
  const jazzFrames = new Set([2, 3, 4]);
  const soundButton = $('.product-intro__sound');
  const sounds = [jazz, ignition, mystery, ...tracks, ...Object.values(frameSounds)];
  function setMuted(muted) {
    for (const sound of sounds) sound.muted = muted;
    soundButton.setAttribute('aria-pressed', String(!muted));
    soundButton.title = muted ? 'Включить звук' : 'Выключить звук';
  }
  let initiallyMuted = false;
  try { initiallyMuted = localStorage.getItem('keepfit_intro_muted') === 'true'; } catch {}
  setMuted(initiallyMuted);
  soundButton.addEventListener('click', () => {
    setMuted(!jazz.muted);
    try { localStorage.setItem('keepfit_intro_muted', String(jazz.muted)); } catch {}
  });

  function stopJazz() {
    jazz.pause();
    jazz.currentTime = 0;
  }

  function popButton() {
    stopJazz();
    buttonPop.play().catch(() => {});
  }

  // These are the two impact onsets in door-knock.wav, in seconds.
  const knockOnsets = [0.08, 0.33];
  const openingZoom = reveal && art.animate({transform: ['scale(1)', 'scale(1.035)']}, reveal);
  let knockTimer;
  let index = history.state?.serviceCard ? scenes.length - 1 : 0;
  let upcoming = [];

  function playKnocks(image) {
    changeMusic(calm, 800, 0.4);
    cancelAnimationFrame(textureFade);
    mystery.volume = 1;
    if (mystery.paused) {
      mystery.currentTime = calm.currentTime;
      mystery.play().catch(() => {});
    }
    // Keep the door interactive even if audio loading stalls.
    let stalled = false;
    knockTimer = setTimeout(() => {
      if (!image.isConnected || !art.contains(image)) return;
      stalled = true;
      knock.pause();
      art.dataset.knockCount = String(knockOnsets.length);
      art.style.removeProperty('--knock-contact');
    }, 1500);
    function syncKnocks(readTime) {
      function update() {
        if (stalled || !image.isConnected || !art.contains(image)) return;
        const time = readTime();
        const visibleHits = knockOnsets.filter(onset => time >= onset).length;
        const contact = Math.max(...knockOnsets.map(onset => {
          const offset = time - onset;
          if (offset < 0) return Math.max(0, 1 + offset / 0.035);
          return Math.max(0, 1 - offset / 0.085);
        }));
        art.dataset.knockCount = String(visibleHits);
        art.style.setProperty('--knock-contact', String(contact));
        if (time < 0.55) requestAnimationFrame(update);
        else clearTimeout(knockTimer);
      }
      update();
    }

    knock.play().then(() => syncKnocks(() => knock.currentTime)).catch(() => {
      const start = performance.now();
      syncKnocks(() => (performance.now() - start) / 1000);
    });
  }

  function showFrame() {
    const [frame, caption] = scenes[index];
    const position = index + 1;
    const files = frameFiles(frame);
    art.dataset.frame = String(frame);
    art.dataset.knockCount = '0';
    art.style.removeProperty('--knock-contact');
    art.classList.remove('is-playing');
    art.classList.toggle('portrait-art', frame !== 2 && frame !== 3);
    art.innerHTML = `<div class="product-intro__effects" aria-hidden="true">${details[index]}</div>`;
    const prepared = index === 0 ? courtImages : null;
    const image = prepared?.at(-1) ?? new Image();
    image.className = 'product-intro__image';
    image.alt = caption;
    if (!prepared) image.src = storyFrameUrl(files.at(-1));
    intro.style.setProperty('--intro-backdrop', `url("${image.src}")`);
    art.prepend(image);

    const poses = motion.matches ? files.slice(0, -1) : [];
    const posesReady = poses.map((file, poseIndex) => {
      const pose = prepared ? prepared[poseIndex] : new Image();
      if (!pose) return;
      pose.className = 'product-intro__opening';
      pose.dataset.pose = String(poseIndex + 1);
      pose.alt = '';
      if (!prepared) pose.src = storyFrameUrl(file);
      image.after(pose);
      return pose.decode().catch(() => pose.remove());
    });
    Promise.allSettled([image.decode(), ...posesReady]).then(() => {
      if (!image.isConnected || !art.contains(image)) return;
      art.classList.add('is-playing');
      if (frame === 1 && !motion.matches) verdict.play().catch(() => {});
      if (frame === 4 && !motion.matches) popButton();
      else if (jazzFrames.has(frame) && jazz.paused) jazz.play().catch(() => {});
      const music = musicAfterPop[frame];
      if (frame === 7) playCrunch(image);
      else if (music && frame !== 9) changeMusic(music);
      if (frame === 8 && !motion.matches) lowHealth.play().catch(() => {});
      if (frame === 3 && !motion.matches) keys.play().catch(() => {});
      if (frame === 9) playKnocks(image);
      if (frame === 10) doorOpen.play().catch(() => {});
    });
    progress.firstElementChild.textContent = `${position} / ${scenes.length}`;
    progress.querySelectorAll('i').forEach((segment, i) => {
      segment.classList.toggle('is-filled', i <= index);
    });
    description.textContent = `Кадр ${position} из ${scenes.length}. ${caption}`;

    back.title = index === 0 ? 'Вернуться к баннерам' : 'Предыдущий кадр';
    back.setAttribute('aria-label', 'Назад: ' + back.title);
    const last = index === scenes.length - 1;
    next.hidden = last;
    skip.hidden = last;
    join.hidden = !last;
    if (last) {
      art.append(join);
      join.focus({preventScroll: true});
      upcoming = [];
      return;
    }
    const nextFrame = scenes[position][0];
    const nextFiles = frameFiles(nextFrame);
    const preloadFiles = motion.matches ? [...nextFiles] : nextFiles.slice(-1);
    if (nextFrame === 6) preloadFiles.push(...mealFiles);
    upcoming = preloadFiles.map(file => {
      const preload = new Image();
      preload.src = storyFrameUrl(file);
      return preload;
    });
  }

  function launchDiagnostics() {
    clearTimeout(knockTimer);
    knock.pause();
    history.replaceState({...history.state, serviceCard: true}, '', questionnairePath);
    history.pushState({launchDiagnostics: true, fromServiceCard: true}, '', `${questionnairePath}?start=1`);
    render();
  }

  const skip = $('.product-intro__skip');
  skip.addEventListener('click', () => moveFrame(scenes.length - 1 - index));
  join.addEventListener('click', async () => {
    if (registrationClosed()) {
      history.pushState(null, '', new URL('#thanks', location.href));
      render();
      return;
    }
    if (join.getAttribute('aria-disabled') === 'true') return;
    ignition.play().catch(() => {});
    skip.disabled = true;
    back.disabled = true;
    join.setAttribute('aria-disabled', 'true');
    join.querySelector('.product-intro__join-label').textContent = 'Запуск диагностики…';
    description.textContent = 'Запуск диагностики. 1-я система — питание.';

    if (!motion.matches) return launchDiagnostics();

    fadeOutMusic(700);
    join.querySelector('.product-intro__ignition').animate(
      {transform: ['scaleX(0)', 'scaleX(1)']},
      {duration: 700, easing: 'ease-out', fill: 'forwards'},
    );
    const curtain = document.createElement('div');
    curtain.className = 'diagnostics-curtain';
    document.body.append(curtain);
    try {
      await curtain.animate({opacity: [0, 1]}, {
        delay: 320, duration: 480, easing: 'ease-in-out', fill: 'both',
      }).finished;
      if (!join.isConnected) return;
      launchDiagnostics();
      $('.q-garage-title')?.closest('.q-garage-scene')?.classList.add('q-launch');
      await curtain.animate({opacity: [1, 0]}, {
        duration: 600, easing: 'ease-in-out', fill: 'forwards',
      }).finished;
    } finally {
      curtain.remove();
    }
  });

  stopIntroSound = nextFrame => {
    clearTimeout(knockTimer);
    if (!jazzFrames.has(nextFrame) && !jazz.paused) stopJazz();
    const sound = frameSounds[scenes[index][0]];
    if (sound === knock && musicAfterPop[nextFrame] === calm) fadeTexture();
    else if (musicAfterPop[nextFrame] !== calm) stopTexture();
    if (!musicAfterPop[nextFrame]) stopMusic();
    if (sound === crunch) crunch.onended = null;
    if (sound) {
      sound.pause();
      sound.currentTime = 0;
    }
  };

  function moveFrame(direction) {
    stopIntroSound(scenes[index + direction][0]);
    next.querySelector('span').hidden = true;
    if (index === 0) openingZoom?.cancel();
    index += direction;
    showFrame();
  }

  back.addEventListener('click', () => {
    if (next.disabled || back.disabled) return;
    if (index > 0) return moveFrame(-1);
    stopIntroSound();
    stopIntroSound = undefined;
    if (history.state?.fromWelcome) {
      history.back();
    } else {
      history.replaceState(null, '', registrationClosed() ? new URL('#intro', location.href) : basePath);
      if (registrationClosed()) render();
      else renderWelcomeBanners();
    }
  });
  next.addEventListener('click', () => {
    if (!next.disabled && !next.hidden) moveFrame(1);
  });
  showFrame();
  scrollTo({top: 0, left: 0, behavior: 'instant'});
  return next;
}
function teamRevealPending() {
  const d = state.distribution;
  return d?.status === 'approved' && d.revision && d.team_id && !d.reveal_seen;
}

function render() {
  watchRegistration();
  if (state?.me.role === 'admin') rememberAdminForms();
  else {
    adminSection = 'overview';
    adminDrafts.clear();
    adminFilters.clear();
  }
  stopIntroSound?.();
  stopIntroSound = undefined;
  teamCleanup?.();
  teamCleanup = undefined;
  if (!state && pulseMode) {
    $('#app').innerHTML = `<main class="login-shell mx-auto"><section class="login adm-card adm-card-accent">
      <h1>Будь в форме</h1>
      <p role="status">${esc(err || 'Для доступа нужна учетная запись Pulse.')}</p>
      <a class="btn-primary" href="/services">Открыть через Pulse</a>
    </section></main>`;
    return;
  }
  if (!state) {
    $('#app').innerHTML = `<main class="login-shell mx-auto">${header()}
      <section class="login adm-card adm-card-accent">
        <h1>Войти в приложение</h1>
        <form id="login">
          <label class="field-wrap"><span class="field-label">Логин</span><input class="field-input" name="login" required autocomplete="username"></label>
          <label class="field-wrap"><span class="field-label">Пароль</span><input class="field-input" name="password" type="password" required autocomplete="current-password"></label>
          <button class="btn-primary">Войти</button>
        </form>
        ${err ? `<p class="error" role="alert">${esc(err)}</p>` : ''}
        <p class="muted small">Демо: admin / Admin2026! или demo / Demo2026!</p>
      </section></main>`;
    $('#login').onsubmit = async e => {
      e.preventDefault();
      try { openDashboard(await api('login', Object.fromEntries(new FormData(e.target)))); err = ''; }
      catch (error) { err = error.message; }
      render();
    };
    return;
  }
  const user = state.me;
  const questionnaire = state.questionnaire;
  if (registrationClosed()) return renderClosedRegistration();
  const localDraft = user.role !== 'admin' && qReadLocalDraft(user.id, questionnaire);
  const hasDraft = questionnaire.draft || localDraft;
  if (pulseMode && location.pathname === basePath && hasDraft && !questionnaire.completed && questionnaire.can_edit) {
    history.replaceState(null, '', questionnairePath);
  } else if (pulseMode && location.pathname === basePath && state.distribution?.revision) {
    history.replaceState(null, '', dashboardPath);
  }
  if (pulseMode && location.pathname === basePath) {
    const needsQuestionnaire = user.role !== 'admin' && !questionnaire.completed && questionnaire.can_edit;
    renderWelcomeBanners(needsQuestionnaire ? questionnairePath : dashboardPath);
    return;
  }
  if (bgpSectionsLocked() && ['rating', 'team', 'team-chat', 'experts'].includes(tab)) tab = 'home';
  const questionnaireParams = new URLSearchParams(location.search);
  const isQuestionnairePath = location.pathname === questionnairePath;
  const editing = isQuestionnairePath && questionnaireParams.get('edit') === '1';
  if (user.role !== 'admin' && (!questionnaire.completed || editing) && questionnaire.can_edit) {
    const started = hasDraft || (isQuestionnairePath && questionnaireParams.get('start') === '1');
    if (!state.questionnaire.completed && (!started || (isQuestionnairePath && history.state?.serviceCard))) {
      if (pulseMode || location.pathname === questionnairePath) renderProductIntro();
      else renderWelcomeBanners();
      return;
    }
    $('#app').innerHTML = questionnairePage();
    bindQuestionnaire();
    return;
  }
  if (isQuestionnairePath && questionnaire.completed) history.replaceState(null, '', dashboardPath);
  if (teamRevealPending() && ['pit-stop', 'team', 'team-chat'].includes(tab)) {
    const {ready, hasActions} = preparationProgress();
    if (!ready) {
      tab = 'home';
      const message = hasActions
        ? 'Чтобы узнать, в какой ты команде, сначала настрой и сохрани ежедневные действия.'
        : 'Чтобы узнать, в какой ты команде, открой план без трекера и нажми «Готово».';
      const dialog = showModal('Моя команда', `<p>${message}</p>
        <button type="button" class="btn-primary mt-4" data-open-plan>${hasActions ? 'Настроить ежедневные действия' : 'Открыть план'}</button>`);
      dialog.querySelector('[data-open-plan]').onclick = () => {
        dialog.close();
        showPreparationGoals();
      };
    } else if (tab === 'pit-stop') {
      renderPitStop();
      return;
    }
  }
  const exitOnly = bgpSectionsLocked() || (tab === 'home' && teamRevealPending());
  $('#app').innerHTML = `<div class="shell ${tab === 'admin' ? 'admin-shell' : ''} ${tab.startsWith('team') ? 'team-shell' : ''} ${tab === 'rating' ? 'rating-shell' : ''}">${header(user, exitOnly)}
    <div class="layout">
      ${exitOnly ? '' : `<aside class="side">${navigation(user)}${tab.startsWith('team') ? `<button class="team-theme-toggle icon-btn" type="button" aria-label="Светлая тема" aria-pressed="${document.documentElement.dataset.theme === 'light'}" onclick="toggleTheme(this)">☼</button>` : ''}</aside>`}
      <main class="main">${err ? `<p class="error" role="alert">${esc(err)}</p>` : ''}${page()}</main>
    </div>
    ${exitOnly ? '' : `<dialog id="mobile-nav" class="mobile-nav adm-card modal-card modal-backdrop" aria-labelledby="drawer-title">
      <div class="flex items-center justify-between gap-2 mb-4"><span id="drawer-title" class="logo">Будь в форме</span>
        <form method="dialog"><button class="icon-btn" aria-label="Закрыть меню">×</button></form>
      </div>${navigation(user)}
    </dialog>`}
  </div>`;
  if (tab === 'admin') bindAdmin();
  else bindForms();
  addTextPreviews($('.shell .main'));
  if (tab === 'experts') pageExperts();
  if (tab === 'rating') pageStandings();
  if (tab === 'draw') {
    const standings = $('.shell .main > .adm-card:last-child');
    const rows = [...standings.querySelectorAll('.item')];
    paginate(standings, rows, 8, 'Рейтинг шансов', Math.floor(rows.findIndex(row => row.matches('.my-rank')) / 8));
  }
  if (tab === 'team') bindTeam();
  if (tab === 'team-chat' && user.team) bindTeamChat();
}

function openDashboard(data) {
  habitWeek = null;
  state = data;
  syncExpertDraft();
  ratingView = 'teams';
  ratingSeason = null;
  tab = 'home';
}

function showRatingView(view) {
  if (ratingView === view) return;
  ratingView = view;
  $('.race-rating').outerHTML = ratingPage();
  pageStandings();
  $('.race-switch [aria-pressed="true"]').focus({preventScroll: true});
}

function showRatingSeason(key) {
  ratingSeason = key || null;
  $('.race-rating').outerHTML = ratingPage();
  pageStandings();
  $('.race-seasons [aria-pressed="true"]').focus({preventScroll: true});
}

function ratingPage() {
  const teamsView = ratingView === 'teams';
  const history = Object.entries(state.rating_history || {});
  const past = state.rating_history?.[ratingSeason];
  const day = past ? 21 : state.season_day || 0;
  return `<section class="race-rating" aria-labelledby="race-title">
    <header class="race-heading">
      <h1 id="race-title">Рейтинг</h1>
      ${history.length ? `<div class="race-season race-seasons" role="group" aria-label="Сезон рейтинга">
        ${history.map(([key, item]) => `<button type="button" aria-pressed="${ratingSeason === key}" onclick="showRatingSeason('${key}')">Итоги · ${esc(item.title)}</button>`).join('')}
        <button type="button" aria-pressed="${!past}" onclick="showRatingSeason(null)">${esc(state.season)}</button>
      </div>` : `<p class="race-season">Полумарафон / ${esc(state.season)}</p>`}
      <div class="race-day">
        ${past ? 'Сезон завершен' : seasonStatus() || (day ? `День <strong>${day}</strong> из 21` : 'Полумарафон еще не начался')}
        <div class="race-segments" aria-hidden="true">${Array.from({length: 9}, (_, index) =>
          `<i style="--filled:${Math.max(0, Math.min(1, day * 9 / 21 - index)) * 100}%"></i>`).join('')}</div>
      </div>
    </header>
    <div class="race-switch" role="group" aria-label="Вид рейтинга">
      <button type="button" aria-pressed="${teamsView}" onclick="showRatingView('teams')"><span aria-hidden="true">🏁</span> Команды</button>
      <button type="button" aria-pressed="${!teamsView}" onclick="showRatingView('people')">${teamIcon('M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm8 4a4 4 0 0 1 0 7')} Участники</button>
    </div>
    ${teamsView ? teamRating(past) : `
      <svg class="race-avatar-source" aria-hidden="true"><defs><image id="race-avatar-sheet" href="${raceAvatarSheet}" width="1536" height="1024"/></defs></svg>
      ${state.me.role !== 'admin' ? '<div class="race-avatar-actions"><button type="button" class="race-avatar-choose" onclick="openRaceAvatarPicker()">Выбрать аватар</button></div>' : ''}
      ${participantRatings(past)}`}
  </section>`;
}

function teamRating(past) {
  const entries = past?.teams ?? state.teams;
  const teams = entries.filter(team => team.tracking_count !== 0);
  const [leader] = teams;
  if (!leader && entries.length) return '<p class="race-empty">В этом сезоне нет команд с трекером.</p>';
  const tied = teams.filter(team => team.progress === leader.progress).length;
  if (!leader) return '<p class="race-empty">Команды еще не сформированы</p>';
  const legacyNames = ['Красная', 'Синяя', 'Бирюзовая', 'Фиолетовая', 'Оранжевая', 'Желтая', 'Розовая', 'Белая', 'Серая', 'Черная'];
  const liveries = {
    Красная: ['#ff474d', 0, .9, 1.24], Синяя: ['#488cff', 220, 1.1, 1.4],
    Бирюзовая: ['#40eee0', 170, 1, 1.45], Фиолетовая: ['#bd79ff', 280, .93, 1.45],
    Оранжевая: ['#ff9345', 37, 1.12, 1.5], Желтая: ['#ffda54', 62, 1.1, 1.55],
    Розовая: ['#ff89bf', 334, .76, 1.5], Белая: ['#eef3f8', 0, 0, 2.15],
    Серая: ['#adb6c0', 0, 0, 1.65], Черная: ['#727d8a', 0, 0, 1.05],
    Зеленая: ['#73df7e', 110, 1, 1.5], Бордовая: ['#dd617b', 349, .95, 1.16]
  };
  const colorName = team => {
    const name = team.name.replace(/\u0451/g, 'е').replace(/\u0401/g, 'Е');
    const number = /^Команда\s+(\d+)$/i.exec(name);
    return number ? legacyNames[Number(number[1]) - 1] : name;
  };
  const teamLabel = team => {
    const name = colorName(team);
    return Object.hasOwn(liveries, name) ? `${name} команда` : team.display_name || team.name;
  };
  const liveryStyle = team => {
    const name = colorName(team);
    const [color, hue, saturation, brightness] = Object.hasOwn(liveries, name) ? liveries[name] : ['#a4b3bd', 0, 0, 1.35];
    return `--team-color:${color};--car-hue:${hue}deg;--car-saturation:${saturation};--car-brightness:${brightness}`;
  };
  return `<div class="race-leader" style="${liveryStyle(leader)}">
    <svg class="race-trophy" width="100" height="82" viewBox="0 0 100 82" aria-hidden="true">
      <defs>
        <linearGradient id="race-gold">
          <stop stop-color="#9d5a22"/><stop offset=".35" stop-color="#ffe4a0"/><stop offset=".55" stop-color="#c88a37"/><stop offset=".78" stop-color="#fff3bb"/><stop offset="1" stop-color="#a76420"/>
        </linearGradient>
        <path id="race-laurel" d="M37 73C17 67 8 45 12 23m2 32C7 54 4 48 4 43c6 2 9 6 10 12Zm-3-13C5 39 5 31 6 27c4 4 6 9 5 15Zm1-12c-2-8 0-13 5-18 1 7-1 13-5 18Zm7 36c-7 0-12-5-14-10 7 0 11 4 14 10Zm9 6c-7 3-13 0-17-4 7-2 12 0 17 4Z"/>
      </defs>
      <g fill="#e9b65e" stroke="#f9d695" stroke-width=".7">
        <use href="#race-laurel"/><use href="#race-laurel" transform="translate(100) scale(-1 1)"/>
      </g>
      <path d="M29 20H22v8c0 11 6 17 16 17m33-25h7v8c0 11-6 17-16 17" fill="none" stroke="#f9d994" stroke-width="2.8"/>
      <path d="M29 15h42v11c0 14-7 24-17 29v11l9 5 3 6H34l3-6 9-5V55c-10-5-17-15-17-29Z" fill="url(#race-gold)" stroke="#ffdc8a"/>
      <path d="M32 17h36M39 71h22" stroke="#fff1bc" stroke-width="2"/>
    </svg>
    <div class="race-leader-name"><p>P01 <span>${tied > 1 ? '1-е место' : 'Лидер гонки'}</span></p><h2>${tied > 1 ? 'Команд на 1-м месте — ' + tied : readable(teamLabel(leader),'Лидер гонки',22)}</h2></div>
    <strong>${Number(leader.progress) || 0}<small>%</small></strong>
  </div>
  <ol class="race-positions" aria-label="Рейтинг команд" role="list">
    ${teams.map((team, index) => {
      const mine = team.name === (past?.my_team ?? state.me.team);
      const progress = Math.max(0, Math.min(100, Number(team.progress) || 0));
      return `<li class="race-position ${mine ? 'race-my-team' : ''}" style="${liveryStyle(team)};--team-progress:${progress}%">
        <strong class="race-place">P${String(team.place ?? index + 1).padStart(2, '0')}</strong>
        <div class="race-team-name"><span>${readable(teamLabel(team),'Команда',19)}</span>${mine ? '<small>Ваша команда</small>' : ''}</div>
        <div class="race-lane" aria-hidden="true"><div class="race-trail"><span class="race-car"></span></div></div>
        <strong class="race-score">${progress}%</strong>
      </li>`;
    }).join('')}
  </ol>`;
}

const raceAvatarSheet = basePath + 'assets/rating-avatars.jpg';
const raceAvatars = [
  'Дзен на пит-стопе', 'Брокколи на штанге', 'Догнать дедлайн', 'Сонный чемпион',
  'Арбузный жонглер', 'Пончик на подиуме', 'Скакалка на турбо', 'Шпагат на старте',
  'Трехколесный болид', 'Тост за воду', 'Мисс Черника', 'Сельдерейный фехтовальщик'
];
const raceAvatarColumns = [[8, 370], [388, 377], [774, 374], [1157, 372]];
const raceAvatarRows = [[9, 330], [348, 326], [683, 332]];

function raceAvatarImage(index, square = true) {
  const [x, width] = raceAvatarColumns[index % 4];
  const [y, height] = raceAvatarRows[Math.floor(index / 4)];
  return `<svg viewBox="${x} ${y} ${width} ${height}" preserveAspectRatio="xMidYMid ${square ? 'slice' : 'meet'}" aria-hidden="true" focusable="false"><use href="#race-avatar-sheet"/></svg>`;
}

function openRaceAvatarPicker() {
  const current = state.me.rating_avatar;
  showModal('Выберите аватар', `
    <div class="race-avatar-options">${raceAvatars.map((name, index) => `
      <button type="button" class="race-avatar-option" aria-pressed="${index === current}" onclick="saveRaceAvatar(${index}, this)">
        ${raceAvatarImage(index, false)}<span>${name}</span>
      </button>`).join('')}</div>
    <p class="race-avatar-error error" role="alert" hidden></p>`, 'Закрыть', 'race-avatar-picker');
  $('.race-avatar-picker').addEventListener('cancel', event => {
    if ($('.race-avatar-option:disabled')) event.preventDefault();
  });
}

async function saveRaceAvatar(index, button) {
  const dialog = button.closest('dialog');
  const buttons = dialog.querySelectorAll('button');
  const error = dialog.querySelector('.race-avatar-error');
  buttons.forEach(option => { option.disabled = true; });
  error.hidden = true;
  try {
    state = await api('rating_avatar', {avatar: index});
    const board = $('.race-people');
    const expanded = [...board.querySelectorAll('[aria-expanded="true"]')].map(toggle => toggle.getAttribute('aria-controls'));
    board.outerHTML = participantRatings();
    expanded.forEach(id => toggleRaceStandings(document.querySelector('[aria-controls="' + id + '"]')));
    dialog.close();
    $('.race-avatar-choose').focus({preventScroll: true});
  } catch (failure) {
    error.textContent = failure.message;
    error.hidden = false;
    buttons.forEach(option => { option.disabled = false; });
    button.focus();
  }
}

function participantRatings(past) {
  const people = (past?.users ?? state.users).filter(user => user.role !== 'admin').map((user, position) => {
    let index = user.id == null ? position % raceAvatars.length : 0;
    for (const character of String(user.id ?? '')) index = (index * 31 + character.codePointAt(0)) % raceAvatars.length;
    const saved = user.id === state.me.id ? state.me.rating_avatar : user.rating_avatar;
    const avatar = Number.isInteger(saved) && saved >= 0 && saved < raceAvatars.length ? saved : index;
    return {...user, avatar};
  });
  const boards = [
    {key: 'progress', title: 'Общий рейтинг', max: 100, suffix: '%', emptyLabel: 'Выполнение привычек'},
    {key: 'chances', title: 'Рейтинг шансов', max: 7, suffix: '', emptyLabel: 'Шансы на главный приз'}
  ];
  // Prize chances are live and are not part of a season snapshot.
  if (past) boards.pop();
  return `<div class="race-people">${boards.map(({key, title, max, suffix, emptyLabel}) => {
    let previous = null;
    let place = 0;
    const eligible = key === 'progress' ? people.filter(user => user.tracking !== false) : people;
    const standings = eligible.map(user => ({user, score: Number(user[key]) || 0})).sort((a, b) => b.score - a.score).map(({user, score}, index) => {
      if (score !== previous) place = index + 1;
      previous = score;
      return {score, place, mine: user.id === state.me.id, avatar: user.avatar};
    });
    const myIndex = standings.findIndex(entry => entry.mine);
    const mine = standings[myIndex];
    const ahead = mine && standings[mine.place - 2];
    const tied = mine && (standings[myIndex - 1]?.score === mine.score || standings[myIndex + 1]?.score === mine.score);
    const nearby = index => index < 3 || (mine && Math.abs(myIndex - index) <= 2);
    const hasHiddenRows = standings.some((_, index) => !nearby(index));
    const gap = ahead ? ahead.score - mine.score : 0;
    const chanceUnits = {one: 'шанс', few: 'шанса', many: 'шансов', other: 'шанса'};
    const gapUnit = key === 'progress' ? 'п. п.' : chanceUnits[new Intl.PluralRules('ru').select(gap)];
    return `<section class="race-person-board race-person-${key}" aria-labelledby="race-person-${key}">
      <header class="race-person-header">
        <div>
          <h2 id="race-person-${key}">${title}</h2>
          <p>${mine ? (tied ? `Делите <strong>${mine.place}-е место</strong>` : `Ваше место <strong>${mine.place}</strong>`) : emptyLabel}</p>
          ${mine ? `<p class="race-person-gap">${ahead ? `До ${ahead.place}-го места <strong>${gap} ${gapUnit}</strong>` : (tied ? 'Вы среди лидеров' : 'Вы лидируете')}</p>` : ''}
        </div>
        ${mine ? `<strong class="race-person-total">${mine.score}${suffix || '<small> из 7</small>'}</strong>` : ''}
      </header>
      ${standings.length ? `<ol class="race-positions" id="race-standings-${key}" role="list">
        ${standings.map((entry, index) => {
          const {score, place, mine, avatar} = entry;
          const visible = nearby(index);
          const skipped = visible && index > 0 && !nearby(index - 1);
          return `${skipped ? '<li class="race-standings-gap"><span aria-hidden="true">···</span><span class="race-sr-only">Пропущенные позиции</span></li>' : ''}
        <li class="race-position ${mine ? 'race-my-team' : ''} ${place === 1 ? 'race-person-leader' : ''}" ${visible ? '' : 'data-extra-standing hidden'} style="--team-progress:${Math.max(0, Math.min(100, score / max * 100))}%">
          <strong class="race-place" aria-label="Место ${place}">P${String(place).padStart(2, '0')}</strong>
          <div class="race-person-name">
            <span class="race-avatar-frame">
              <span class="race-avatar">${raceAvatarImage(avatar)}</span>
              ${place === 1 ? `<svg class="race-avatar-crown" viewBox="0 0 64 66" aria-hidden="true" focusable="false">
                <path d="M22 16C11 20 5 31 6 42c0 11 8 19 18 21h20l8-6v-8l5-3v-9c0-11-6-18-15-21" fill="none" stroke="#ffd274" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M11 45h6m-2 10h7m22 3 3-3v-8l5-3" fill="none" stroke="#ffe7a9" stroke-width="1.5" stroke-linecap="round"/>
                <path d="m19 7 7 4 6-8 6 8 7-4-3 11H22z" fill="#e9a23e" stroke="#fff1ba" stroke-width="1.7" stroke-linejoin="round"/>
                <path d="M24 15h16" stroke="#fff1ba" stroke-width="1.25" stroke-linecap="round"/>
              </svg>` : ''}
            </span>
            <span class="race-person-label"><span>${raceAvatars[avatar]}</span>${mine ? '<small>Вы</small>' : ''}</span>
          </div>
          ${key === 'chances'
            ? `<div class="race-chance-cells" aria-hidden="true">${Array.from({length: max}, (_, cell) => `<i class="${cell < score ? 'is-filled' : ''}"></i>`).join('')}</div>`
            : '<div class="race-lane" aria-hidden="true"><div class="race-trail"><span class="race-car"></span></div></div>'}
          <strong class="race-score">${score}${suffix}</strong>
        </li>`;
        }).join('')}
      </ol>${hasHiddenRows ? `<button class="race-standings-toggle" type="button" aria-controls="race-standings-${key}" aria-expanded="false" onclick="toggleRaceStandings(this)">Показать весь рейтинг <span>(${standings.length})</span></button>` : ''}` : '<p class="race-empty">Участников пока нет</p>'}
    </section>`;
  }).join('')}</div>`;
}

function pageStandings() {
  document.querySelectorAll('.race-person-board').forEach(board => {
    board.querySelector('.page-controls')?.remove();
    const rows = [...board.querySelectorAll('.race-positions > li:not([hidden])')];
    const mine = rows.findIndex(row => row.matches('.race-my-team'));
    paginate(board, rows, 5, board.querySelector('h2').textContent, Math.floor(mine / 5));
  });
}

function toggleRaceStandings(button) {
  const expanded = button.getAttribute('aria-expanded') === 'true';
  const list = document.getElementById(button.getAttribute('aria-controls'));
  list.querySelectorAll('[data-extra-standing]').forEach(row => { row.hidden = expanded; });
  list.querySelectorAll('.race-standings-gap').forEach(row => { row.hidden = !expanded; });
  button.setAttribute('aria-expanded', String(!expanded));
  button.textContent = expanded ? `Показать весь рейтинг (${list.querySelectorAll('.race-position').length})` : 'Свернуть рейтинг';
  pageStandings();
  if (expanded && !laptop.matches) button.scrollIntoView({block: 'nearest'});
}

function renderPitStop() {
  const {revision, team_id} = state.distribution;
  const userId = state.me.id;
  const host = $('#app');
  host.innerHTML = `<main class="pit-shell"><div class="pit-logo">Будь <em>в форме</em></div><div id="pit-stop"></div></main>`;
  const target = $('#pit-stop');
  const enterTeam = () => {
    if (!target.isConnected) return;
    tab = 'team';
    render();
    scrollTo(0, 0);
  };
  const saveView = async outcome => {
    try {
      const updated = await api('distribution_reveal_seen', {revision, team_id, outcome});
      if (state?.me.id === userId && state.distribution.revision === revision) state.distribution = updated.distribution;
    } catch (error) {
      // Refresh an assignment changed while the animation was playing.
      const current = await api('state').catch(() => null);
      if (current && state?.me.id === userId && (current.distribution.revision !== revision || current.distribution.team_id !== team_id)) {
        openDashboard(current);
        render();
      }
      throw error;
    }
  };
  if (!window.PitStop) {
    target.innerHTML = '<section class="pit-card"><h1>Твой пит-стоп</h1><p role="status">Не удалось загрузить анимацию.</p><button class="btn-primary">Познакомиться с командой</button></section>';
    const button = target.querySelector('button');
    button.onclick = async () => {
      button.disabled = true;
      try { await saveView('skipped'); enterTeam(); }
      catch { enterTeam(); }
    };
    return;
  }
  window.PitStop.mount(target, state.pit_stop_teams, team_id, saveView, enterTeam);
}

const teamThemes = {
  movement: ['Больше двигаться', 'M3 16c3 0 6-2 8-7l2 1 1-3 3 2 3 6c1 2-1 4-4 4H5c-3 0-4-2-2-3Zm7-4 3 2m-5 0 3 2'],
  nutrition: ['Сбалансировать питание', 'M12 8c-5-4-10 0-8 7 2 7 5 7 8 5 3 2 6 2 8-5 2-7-3-11-8-7Zm0 0c0-4 2-6 5-6-1 3-3 4-5 4-1-2-2-3-4-3'],
  recovery: ['Наладить режим сна', 'M21 15A9 9 0 0 1 9 3a9 9 0 1 0 12 12Z']
};
function teamIcon(path) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
}
const teamChatIcon = 'M21 11a9 9 0 0 1-13 8l-5 2 1-5a9 9 0 1 1 17-5Z';

function teamPortrait(profile = {}) {
  if (profile.photo) return `${basePath}api/team_photo?id=${encodeURIComponent(profile.photo)}`;
  return /^(https:\/\/|\/(?!\/)|assets\/)/i.test(profile.avatar || '') ? profile.avatar : '';
}

const teamCalendarSeasons = {nutrition:'Питание', movement:'Движение', recovery:'Восстановление'};
const teamCalendarWeekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const teamCalendarStatuses = {
  done:'Выполнено', partial:'Выполнено частично', missed:'Не выполнено',
  unmarked:'Нет отметки', future:'Предстоит', undated:'Дата старта не задана'
};

function teamCalendarTable(members, seasons) {
  const groups = seasons.map(season => ({
    ...season,
    columns: Array.from({length:21}, (_, index) => {
      const day = season.days[index];
      const classes = [
        index === 0 ? 'calendar-season-edge' : day?.weekday === 1 ? 'calendar-week-edge' : '',
        day?.weekday >= 6 ? 'calendar-weekend' : ''
      ].join(' ');
      return {day, number:index + 1, classes};
    })
  }));
  return `<table class="team-calendar-table">
    <colgroup><col></colgroup>
    ${groups.map(() => '<colgroup span="21"></colgroup>').join('')}
    <thead><tr><th class="calendar-member" rowspan="2" scope="col">Участник</th>
      ${groups.map(group => `<th class="calendar-season-edge calendar-season" scope="colgroup" colspan="21">${teamCalendarSeasons[group.key]}${group.days.length ? '' : '<small>Дата старта не задана</small>'}</th>`).join('')}
    </tr><tr>${groups.flatMap(group => group.columns.map(({day, number, classes}) =>
      `<th scope="col" class="${classes}" title="${esc(day?.date || '')}">${number}<small>${teamCalendarWeekdays[(day?.weekday ?? 0) - 1] || '—'}</small></th>`
    )).join('')}</tr></thead>
    <tbody>${members.map(member => `<tr><th class="calendar-member" scope="row">${readable(member.name,'Участник',14)}</th>
      ${groups.flatMap(group => group.columns.map(({day, classes}) => {
        const status = !day ? 'undated' : day.future ? 'future' : group.marks[member.id]?.[day.date] || 'unmarked';
        const label = teamCalendarStatuses[status];
        return `<td class="${classes}" aria-label="${label}" title="${day ? `${esc(day.date)} · ` : ''}${label}"><span class="calendar-mark calendar-${status}" aria-hidden="true"></span></td>`;
      })).join('')}</tr>`).join('')}</tbody>
  </table>`;
}

function teamCalendarSection(members) {
  const seasons = state.team_calendar || [];
  if (!members.length || !seasons.length) return '';
  return `<section class="team-calendar" aria-labelledby="team-calendar-heading">
    <header><div><h2 id="team-calendar-heading">Командная телеметрия</h2><p>Привычки в командном зачете</p></div>
      <button type="button" class="btn-secondary calendar-back">← К команде</button>
      <label>Сезон <select class="field-input team-calendar-filter"><option value="">Все сезоны</option>
        ${seasons.map(season => `<option value="${season.key}">${teamCalendarSeasons[season.key]}</option>`).join('')}
      </select></label>
    </header>
    <div class="team-calendar-scroll" role="region" aria-label="Календарь команды" tabindex="0">${teamCalendarTable(members, seasons)}</div>
    <ul class="team-calendar-legend">${Object.entries(teamCalendarStatuses).filter(([status]) => status !== 'undated').map(([status, label]) =>
      `<li><span class="calendar-mark calendar-${status}" aria-hidden="true"></span>${label}</li>`
    ).join('')}</ul>
  </section>`;
}

function teamPage() {
  const {me, teams, users} = state;
  if (!me.team) return '<div class="hero"><h1>Твоя команда</h1><p class="muted">Команда пока не назначена</p></div>';
  const members = users.filter(user => user.team === me.team && user.role !== 'admin');
  const myPortrait = teamPortrait(members.find(user => user.id === me.id)?.team_profile);
  const rank = teams.findIndex(team => team.name === me.team);
  const place = teams[rank]?.place;
  const progress = teams[rank]?.progress ?? 0;
  const noun = new Intl.PluralRules('ru').select(members.length);
  const roster = `${members.length} ${{one:'участник', few:'участника', many:'участников', other:'участника'}[noun]}`;
  return `<section class="team-page">
    <header class="team-heading"><h1>Твоя команда: <strong>${readable(state.team_display_name || me.team,'Команда',25)}</strong></h1>
      ${me.role !== 'admin' && state.distribution?.status === 'approved' ? `<button class="team-edit" type="button" aria-label="Изменить название команды">${teamIcon('m4 16-1 5 5-1L21 7l-4-4L4 16Zm11-11 4 4')}</button>` : ''}
      <div class="team-heading-meta"><p>${roster} · ${seasonStatus() || (state.season_day ? `Полумарафон: день ${state.season_day} из 21` : 'Полумарафон еще не начался')}</p>
        ${me.role !== 'admin' && state.distribution?.status === 'approved' ? `<button class="btn-secondary team-photo-edit" type="button">${teamIcon('M4 6h4l2-3h4l2 3h4a1 1 0 0 1 1 1v12H3V7a1 1 0 0 1 1-1Zm8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z')}${myPortrait ? 'Заменить свое фото' : 'Загрузить свое фото'}</button>` : ''}
      </div>
    </header>
    ${members.length ? `<section class="team-roster" aria-label="Участники команды">
      <button class="team-arrow team-prev" type="button" aria-label="Предыдущий участник" hidden>${teamIcon('m15 6-6 6 6 6')}</button>
      <div class="team-track">${members.map((user, index) => {
        const profile = user.team_profile || {};
        const initials = user.name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0] || '').join('');
        const avatar = teamPortrait(profile);
        const expert = state.experts.some(entry => entry.active !== false && entry.user_id === user.id);
        return `<div class="team-member">
          <span class="team-portrait" aria-hidden="true"><span>${esc(initials)}</span>${avatar ? `<img src="${esc(avatar)}" alt="" onerror="this.remove()">` : ''}</span>
          <span class="team-number">${String(index + 1).padStart(2, '0')}</span>
          <span class="team-member-name"><strong>${readable(user.name,'Участник',20)}</strong><small>${readable(profile.position || (expert ? 'Эксперт' : ''),'Должность',25)}</small></span>
        </div>`;
      }).join('')}</div>
      <button class="team-arrow team-next" type="button" aria-label="Следующий участник" hidden>${teamIcon('m9 6 6 6-6 6')}</button>
      <div class="team-dots" aria-label="Навигация по участникам" hidden></div>
    </section>` : '<p>Участники пока не распределены</p>'}
    <section class="team-shared"><h2>Что нас объединяет</h2>
      <div class="team-themes">${Object.values(teamThemes).map(([label, path]) => `<span>${teamIcon(path)}${label}</span>`).join('')}</div>
    </section>
    <div class="team-stats">
      <section class="team-stat team-rank"><h2>${teamIcon('M7 3h10v5a5 5 0 0 1-10 0V3ZM7 5H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 2v6m-4 2h8l-2-2h-4Z')}Место в рейтинге</h2>
        <p><strong>${place ?? '—'}</strong>${place ? ` из ${teams.filter(t => t.tracking_count !== 0).length}` : ''}</p>
      </section>
      <section class="team-stat"><h2>${teamIcon('M4 22V3m0 1c5-5 9 5 16 0v10c-7 5-11-5-16 0')}Общий прогресс</h2>
        <p><strong>${teams[rank]?.tracking_count === 0 ? 'Без трекера' : progress + '%'}</strong></p><progress aria-label="Общий прогресс команды" max="100" value="${progress}"></progress>
      </section>
    </div>
    <button class="team-chat-btn" type="button" onclick="go('team-chat')">${teamIcon(teamChatIcon)}Чат команды</button>
    ${members.length && state.team_calendar?.length ? '<button type="button" class="btn-secondary calendar-open">Командная телеметрия →</button>' : ''}
    ${teamCalendarSection(members)}
  </section>`;
}

function openTeamPhoto() {
  showModal('Фото участника', `<form id="team-photo-form">
    <label class="field-wrap"><span class="field-label">Выбери фото (JPG, PNG или WebP, до 20 МБ)</span>
      <input class="field-input" type="file" name="photo" accept="image/jpeg,image/png,image/webp" required>
    </label>
    <img class="team-photo-preview" alt="Как фото будет обрезано для карточки" hidden>
    <p class="error" role="alert" hidden></p>
    <button class="btn-primary" type="submit" disabled>Сохранить фото</button>
  </form>`, 'Отмена', 'team-photo-modal');
  const form = $('#team-photo-form');
  const dialog = form.closest('dialog');
  const fileInput = form.elements.photo;
  const preview = form.querySelector('img');
  const error = form.querySelector('.error');
  const submit = form.querySelector('button');
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    submit.disabled = true;
    preview.hidden = error.hidden = true;
    preview.removeAttribute('src');
    if (!file) return;
    if (file.size > 20000000) {
      error.textContent = 'Выбери фото размером до 20 МБ';
      error.hidden = false;
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw Error('Выбери фото в формате JPG, PNG или WebP');
      const source = new Image();
      source.src = url;
      await source.decode();
      if (!dialog.open || fileInput.files[0] !== file) return;
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1080;
      const ctx = canvas.getContext('2d', {alpha:false});
      const width = Math.min(source.naturalWidth, source.naturalHeight * 2 / 3);
      const height = width * 3 / 2;
      ctx.fillStyle = '#152021';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(source, (source.naturalWidth - width) / 2, (source.naturalHeight - height) * 0.35,
        width, height, 0, 0, canvas.width, canvas.height);
      preview.src = canvas.toDataURL('image/jpeg', 0.86);
      preview.hidden = false;
      submit.disabled = false;
    } catch (problem) {
      if (fileInput.files[0] !== file) return;
      error.textContent = problem.name === 'EncodingError' ? 'Не удалось прочитать фото' : problem.message;
      error.hidden = false;
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = fileInput.disabled = true;
    error.hidden = true;
    dialog.addEventListener('cancel', preventClose);
    const cancel = dialog.querySelector('form[method="dialog"] button');
    cancel.disabled = true;
    try {
      state = await api('team_photo', {image:preview.src});
      err = '';
      dialog.close();
      render();
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
      submit.disabled = fileInput.disabled = cancel.disabled = false;
    } finally {
      dialog.removeEventListener('cancel', preventClose);
    }
  };
  function preventClose(event) { event.preventDefault(); }
}

function bindTeam() {
  $('.team-photo-edit')?.addEventListener('click', openTeamPhoto);
  $('.team-edit')?.addEventListener('click', () => {
    showModal('Название команды', `<form data-api="team_name" class="form"><label>Название<input class="field-input" name="name" maxlength="40" required value="${esc(state.team_display_name || state.me.team)}"></label><button class="btn-primary">Сохранить</button></form>`, 'Отмена');
    const form = $('form[data-api="team_name"]');
    form.onsubmit = async event => {
      event.preventDefault();
      const submit = form.querySelector('.btn-primary');
      submit.disabled = true;
      try {
        state = await api('team_name', Object.fromEntries(new FormData(form)));
        err = '';
        form.closest('dialog').close();
        render();
      } catch (error) {
        const input = form.elements.name;
        input.setCustomValidity(error.message);
        input.reportValidity();
        input.addEventListener('input', () => input.setCustomValidity(''), {once: true});
        submit.disabled = false;
      }
    };
  });

  const track = $('.team-track');
  if (!track) return;
  const members = state.users.filter(user => user.team === state.me.team && user.role !== 'admin');
  const cards = [...track.children];
  const seasonFilter = $('.team-calendar-filter');
  function refreshCalendar() {
    const key = seasonFilter.value;
    const seasons = state.team_calendar.filter(season => !key || season.key === key);
    const calendar = $('.team-calendar-scroll');
    calendar.innerHTML = teamCalendarTable(members, seasons);
    calendar.scrollLeft = 0;
    const section = calendar.closest('.team-calendar');
    section.querySelector('.page-controls')?.remove();
    paginate(section, calendar.querySelectorAll('tbody tr'), 8, 'Участники команды');
  }
  if (seasonFilter) {
    seasonFilter.onchange = refreshCalendar;
    $('.calendar-open').onclick = () => {
      $('.team-page').classList.add('calendar-visible');
      seasonFilter.value = state.team_calendar.find(s => s.key === state.season_key)?.key || state.team_calendar[0].key;
      refreshCalendar();
      seasonFilter.focus();
    };
    $('.calendar-back').onclick = () => {
      $('.team-page').classList.remove('calendar-visible');
      $('.calendar-open').focus();
    };
  }

  const previous = $('.team-prev');
  const next = $('.team-next');
  const dots = $('.team-dots');
  const move = left => track.scrollTo({left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  let stops = [];
  let active = 0;
  function sync() {
    active = stops.reduce((nearest, stop, index) =>
      Math.abs(stop - track.scrollLeft) < Math.abs(stops[nearest] - track.scrollLeft) ? index : nearest, 0);
    previous.disabled = active === 0;
    next.disabled = active === stops.length - 1;
    [...dots.children].forEach((dot, index) => dot.setAttribute('aria-current', String(index === active)));
  }
  function size() {
    const limit = Math.max(0, track.scrollWidth - track.clientWidth);
    stops = [...new Set(cards.map(card => Math.min(limit, card.offsetLeft - cards[0].offsetLeft)))];
    previous.hidden = next.hidden = dots.hidden = stops.length <= 1;
    dots.innerHTML = stops.map((_, index) => `<button type="button" aria-label="Позиция ${index + 1}"></button>`).join('');
    [...dots.children].forEach((dot, index) => dot.onclick = () => move(stops[index]));
    sync();
  }
  previous.onclick = () => move(stops[active - 1]);
  next.onclick = () => move(stops[active + 1]);
  track.addEventListener('scroll', sync, {passive:true});
  const observer = new ResizeObserver(size);
  observer.observe(track);
  teamCleanup = () => observer.disconnect();
  size();
}

let teamCleanup;
function teamChatPage() {
  return `<section class="team-page team-chat"><header class="team-heading">
    <h1>Чат команды</h1><p>${esc(state.team_display_name || state.me.team)}</p>
    </header><button class="btn-secondary" onclick="go('team')">К команде</button>
    <div class="team-messages" role="log" aria-label="Сообщения команды"><p>Загрузка…</p></div>
    <p class="error" role="alert" hidden></p>
    <form class="form"><input class="field-input" name="text" aria-label="Сообщение" placeholder="Напиши сообщение" maxlength="1000" required><button class="btn-primary">Отправить</button></form>
  </section>`;
}

function bindTeamChat() {
  const log = $('.team-messages');
  const form = $('.team-chat form');
  const error = $('.team-chat .error');
  let latestRequest = 0;
  let sending = false;
  let previousMarkup;
  function showMessages(messages) {
    if (!log.isConnected) return;
    const markup = messages.map(message => `<article><b>${readable(message.name,'Автор сообщения',28)}</b> <time datetime="${esc(message.date)}">${esc(new Date(message.date).toLocaleString('ru', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}))}</time><p>${readable(message.text,'Сообщение команды',80)}</p></article>`).join('') || '<p>Сообщений пока нет</p>';
    if (markup === previousMarkup) return;
    previousMarkup = markup;
    const controls = form.querySelector('.page-controls');
    const page = controls && !controls.lastElementChild.disabled ? Number(controls.dataset.page) : Infinity;
    controls?.remove();
    const atBottom = log.scrollHeight - log.clientHeight - log.scrollTop < 24;
    log.innerHTML = markup;
    paginate(form, log.children, 3, 'История сообщений', page);
    if (atBottom) log.scrollTop = log.scrollHeight;
  }
  async function load(data) {
    if (sending && !data) return;
    const request = ++latestRequest;
    try {
      const {messages} = await api('team_chat', data);
      if (request !== latestRequest) return;
      showMessages(messages);
      error.hidden = true;
      if (data) form.reset();
    } catch (problem) {
      if (request !== latestRequest) return;
      error.textContent = problem.message;
      error.hidden = false;
    }
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (sending) return;
    sending = true;
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    await load(Object.fromEntries(new FormData(form)));
    sending = false;
    button.disabled = false;
  };
  load();
  const timer = setInterval(() => load(), 5000);
  teamCleanup = () => clearInterval(timer);
}

function editDeadline() {
  const {edit_deadline} = state.questionnaire;
  const deadline = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
    timeZone: 'Europe/Moscow'
  }).format(new Date(edit_deadline));
  return `<time datetime="${esc(edit_deadline)}">${esc(deadline)}</time> (мск)`;
}

function questionnaireConfirmation() {
  if (!state.questionnaire.can_edit) return card('Анкета', '<p>Анкета заполнена! Срок редактирования истек.</p>');
  const until = state.questionnaire.edit_deadline ? ` до ${editDeadline()}` : '';
  return card('Анкета', `<p>Анкета заполнена! Вы можете изменить свои ответы${until}.</p>
    <a href="${questionnaireEditPath}">Изменить ответы</a>`);
}

function page(){const u=state.me;if(tab==='home')return homePage();
if(tab==='rating')return ratingPage();
if(tab==='team')return teamPage();
if(tab==='team-chat'&&u.team)return teamChatPage();
if(tab==='achievements')return `<div class="hero"><h1>Мои достижения</h1></div>${seasonHistory()}${card('Ачивки',`<div class="ach">${u.achievements.map(a=>`<div class="achievement ${a.unlocked?'':'off'}"><div class="emoji">${a.emoji}</div>${a.days} дней<br><span class="small muted">${a.unlocked?'Получено':'Не получено'}</span></div>`).join('')}</div>`)}`;
if(tab==='draw')return `<div class="hero"><h1>Розыгрыш главного приза</h1></div>${card('Мои шансы',`<div class="stat-value">${u.chances} из 7</div><div class="days">${Array.from({length:7},(_,i)=>`<span class="day ${i<u.chances?'done':''}" style="display:grid;place-items:center">${i+1}</span>`).join('')}</div><p class="muted">${state.draw.finalized?'Шансы финализированы':'Шансы предварительные. Правила дополнительных начислений утверждаются организатором.'}</p>`)}${card('Рейтинг шансов',state.users.filter(x=>x.role!=='admin').sort((a,b)=>b.chances-a.chances).map((x,i)=>`<div class="item flex ${x.id===u.id?'my-rank':''}"><span>${i+1}. ${x.id===u.id?'Вы':'Участник'}</span><b>${x.chances}</b></div>`).join(''))}`;
if(tab==='experts')return expertsPage();
if(tab==='admin'&&u.role==='admin')return adminPage();return `<div class="hero"><h1>Будь в форме</h1></div>${card('Уведомления',state.notices.map(x=>`<div class="item">${readable(x.text,'Уведомление',120)}</div>`).join('')||'Нет уведомлений')}`}

function expertQuestion(id) {
  const expert = state.experts.find(item => item.id === id);
  if (!expert) return;
  const dialog = showModal('Вопрос эксперту', `<p>${readable(expert.name,'Эксперт',40)}</p>
    <form><label class="field-wrap"><span class="field-label">Ваш вопрос</span>
      <textarea name="question" class="field-input" rows="6" minlength="2" maxlength="2000" required></textarea>
    </label><button class="btn-primary">Отправить</button></form>`, 'Отмена', 'expert-question');
  const form = dialog.querySelector('form');
  form.onsubmit = event => {
    event.preventDefault();
    const question = form.elements.question.value.trim();
    if (question.length < 2) {
      form.elements.question.setCustomValidity('Введите не менее 2 символов');
      form.elements.question.reportValidity();
      form.elements.question.oninput = () => form.elements.question.setCustomValidity('');
      return;
    }
    dialog.close();
    act('expert_question', {id, question});
  };
}
function expertEdit(x){return `<form data-api="expert_self" class="form"><input type="hidden" name="id" value="${esc(x.id)}"><label class="field-wrap"><span class="field-label">Спроси меня про…</span><textarea class="field-input" name="help" required maxlength="600">${esc(x.help)}</textarea></label><label class="field-wrap"><span class="field-label">Компетенции</span><textarea class="field-input" name="competencies" maxlength="600">${esc(x.competencies||'')}</textarea></label><label class="field-wrap"><span class="field-label">Основание экспертности</span><select class="field-input" name="basis"><option value="professional" ${x.basis==='professional'?'selected':''}>Профессиональные знания</option><option value="personal" ${x.basis==='personal'?'selected':''}>Личный опыт</option></select></label><button class="btn-primary">Сохранить профиль</button></form>`}
function expertsPage(){const categories=['Питание','Движение','Восстановление'];const experts=(state.experts||[]).filter(x=>x.active!==false);if(expertSelected!==null){const x=experts.find(e=>e.id===expertSelected);if(!x){expertSelected=null;return expertsPage()}const own=x.user_id===state.me.id;return `<div class="expert-view"><button class="btn-secondary" onclick="expertSelected=null;render()">← Все эксперты</button><div class="expert-detail adm-card adm-card-accent"><div class="expert-avatar big">${esc((x.name||'?').slice(0,1))}</div><div><span class="act-badge-ok">${esc(x.category)}</span><h1>${readable(x.name,'Эксперт',32)}</h1><h2>Спроси меня про…</h2><p>${readable(x.help,'Спроси меня про…',80)}</p><h2>Основание экспертности</h2><p>${x.basis==='professional'?'Профессиональные знания':x.basis==='personal'?'Личный опыт':'Не указано'}</p>${x.competencies?`<h2>Компетенции</h2><p>${readable(x.competencies,'Компетенции',80)}</p>`:''}<h2>Тематические ачивки</h2><div class="ach">${(x.achievements||[]).filter(a=>a.category===x.category).map(a=>`<span class="act-badge-ok">${esc(a.emoji||'★')} ${esc(a.title)}</span>`).join('')||'<p class="muted">Пока нет тематических ачивок</p>'}</div><button class="btn-primary" onclick="expertQuestion('${x.id}')">Задать вопрос</button></div>${own?`<div class="expert-editor"><h2>Редактировать профиль</h2>${expertEdit(x)}</div>`:''}</div></div>`}
const visible=experts.filter(x=>(expertCategory==='Все'||x.category===expertCategory)&&x.name.toLocaleLowerCase('ru').includes(expertSearch.toLocaleLowerCase('ru')));return `<div class="expert-heading"><div><h1>Эксперты BGP</h1><p class="muted">Получай поддержку и советы от экспертов по теме марафона</p></div><input id="expert-search" class="field-input expert-search" type="search" placeholder="Поиск по имени..." value="${esc(expertSearch)}" oninput="expertSearch=this.value;updateExperts()" aria-label="Поиск по имени"></div><div class="expert-tabs">${categories.map((c,i)=>`<button class="expert-tab btn-secondary ${expertCategory===c?'chosen':''}" onclick="expertCategory=expertCategory==='${c}'?'Все':'${c}';render()"><span>${['♜','⚒','☾'][i]}</span>${c}</button>`).join('')}</div><div id="expert-results">${expertResults(visible,categories)}</div>`}
function expertResults(visible,categories){return categories.map(c=>{const items=visible.filter(x=>x.category===c);return items.length?`<section class="expert-section"><h2>${c}</h2><div class="expert-grid">${items.map(x=>`<article class="expert-tile adm-card adm-card-accent"><button class="expert-open icon-btn" onclick="expertSelected='${x.id}';render()" aria-label="Открыть профиль ${esc(x.name)}">›</button><div class="expert-avatar">${esc(x.name.slice(0,1))}</div><div class="expert-tile-body"><h3>${readable(x.name,'Эксперт',24)}</h3><p class="muted small">Спроси меня про… ${readable(x.help,'Спроси меня про…',80)}</p><button class="expert-link btn-secondary" onclick="expertQuestion('${x.id}')">Задать вопрос</button></div></article>`).join('')}</div></section>`:''}).join('')||'<p class="muted">По вашему запросу эксперты не найдены.</p>'}
function adminExperts(){return `<form data-api="expert_admin" class="form"><input type="hidden" name="operation" value="create"><input class="field-input" name="name" placeholder="Имя эксперта" required><select class="field-input" name="category"><option>Питание</option><option>Движение</option><option>Восстановление</option></select><select class="field-input" name="user_id"><option value="">Без привязки к аккаунту</option>${state.users.filter(u=>u.role!=='admin').map(u=>`<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('')}</select><input class="field-input" name="help" placeholder="Спроси меня про…" required><select class="field-input" name="basis"><option value="">Основание экспертности</option><option value="professional">Профессиональные знания</option><option value="personal">Личный опыт</option></select><button class="btn-primary">Назначить эксперта</button></form>${state.experts.map(x=>`<div class="item"><b>${esc(x.name)}</b> · ${esc(x.category)} · ${x.active===false?'Отключен':'Активен'}<form class="form" data-api="expert_admin"><input type="hidden" name="operation" value="update"><input type="hidden" name="id" value="${esc(x.id)}"><input class="field-input" name="name" value="${esc(x.name)}" required><select class="field-input" name="category">${['Питание','Движение','Восстановление'].map(c=>`<option ${x.category===c?'selected':''}>${c}</option>`).join('')}</select><select class="field-input" name="user_id"><option value="">Без привязки</option>${state.users.filter(u=>u.role!=='admin').map(u=>`<option value="${esc(u.id)}" ${x.user_id===u.id?'selected':''}>${esc(u.name)}</option>`).join('')}</select><input class="field-input" name="help" value="${esc(x.help)}" required><input class="field-input" name="competencies" value="${esc(x.competencies||'')}" placeholder="Компетенции"><select class="field-input" name="basis"><option value="">Не указано</option><option value="professional" ${x.basis==='professional'?'selected':''}>Профессиональные знания</option><option value="personal" ${x.basis==='personal'?'selected':''}>Личный опыт</option></select><select class="field-input" name="active"><option value="1" ${x.active!==false?'selected':''}>Включен</option><option value="0" ${x.active===false?'selected':''}>Отключен</option></select><button class="btn-secondary">Сохранить изменения</button></form></div>`).join('')}`}
function pageExperts() {
  const results = $('#expert-results');
  if (!results) return;
  const tiles = results.querySelectorAll('.expert-tile');
  paginate(results, tiles, 3, 'Эксперты');
}

function updateExperts(){const cats=['Питание','Движение','Восстановление'];const visible=(state.experts||[]).filter(x=>(expertCategory==='Все'||x.category===expertCategory)&&x.name.toLocaleLowerCase('ru').includes(expertSearch.toLocaleLowerCase('ru')));const target=document.getElementById('expert-results');if(target)target.innerHTML=expertResults(visible,cats);pageExperts()}

function bindForms(){document.querySelectorAll('form[data-api]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();let v=Object.fromEntries(new FormData(f));act(f.dataset.api,v)})}function person(id){if(id!==state.me.id)return; if(!id)return;let x=state.users.find(u=>u.id===id);if(x)alert(x.name+'\n'+x.achievements.filter(a=>a.unlocked).map(a=>a.emoji+' '+a.days+' дней').join('\n')||'Пока нет достижений')}async function logout(){await syncExpertDraft();await api('logout',{});questionnaire=null;state=null;tab='home';render()}(pulseToken ? api('pulse_login', {token: pulseToken}) : api('state')).then(x=>{openDashboard(x);render()}).catch(error=>{if(pulseMode) err=error.message;render()});
if('serviceWorker' in navigator) navigator.serviceWorker.register(basePath+'sw.js').catch(()=>{});


const questionnaireGoals={nutrition:['Снизить вес за счет дефицита калорий','Питаться сбалансировано','Регулярно пить воду','Разнообразить рацион','Наладить режим питания','Сократить количество нежелательных продуктов в рационе'],movement:['Увеличить количество шагов','Сократить время непрерывного сидения','Добавить разминку или танцевальную паузу','Придерживаться плана тренировок (силовые/кардио/гибкость)','Регулярно заниматься выбранным видом спорта'],recovery:['Спать свою норму часов','Выстроить режим сна','Убирать гаджеты минимум за час до сна','Гулять неспешно на свежем воздухе минимум 30 минут в день','Практиковать осознанный отдых (медитацию, дыхательные техники) для восстановления сил']};const questionnaireGoalEmoji={nutrition:['⚖️','🥗','💧','🌈','🕒','🚫'],movement:['👟','🪑','💃','🏋️','🏅'],recovery:['😴','🛏️','📵','🌳','🧘']}
const Q=(title,options,type='radio',optional=false)=>({title,options,type,optional});
const questionnaireQuestions={nutrition:[
[Q('Знаете ли вы свою индивидуальную суточную норму калорий?',['Да, знаю','Нет, не знаю']),Q('Сколько килограммов вы хотели бы сбросить?',['1–2 кг','3–5 кг','6–10 кг','Более 10 кг','Пока не определился(ась)']),Q('Какой у вас сейчас вес? (необязательно, кг)',[],'number',true)],
[Q('Знакомы ли вы с принципом сбалансированной тарелки?',['Да, знаю','Нет, не знаю']),Q('Как часто сейчас вам удается собирать сбалансированную тарелку?',['Каждый основной прием пищи','Хотя бы 1 раз в день','Несколько раз в неделю','Редко, не придерживаюсь','Не знаю, что считать сбалансированной тарелкой'])],
[Q('Знаете ли вы свою индивидуальную потребность в жидкости?',['Да, знаю','Нет, не знаю']),Q('Сколько стаканов воды вы выпиваете в среднем за день?',['Около 0–3 стаканов','Более 3 стаканов, но меньше своей индивидуальной нормы','Выпиваю норму','Не знаю'])],
[Q('Как вы хотите разнообразить свой рацион?',['Пробовать новые, непривычные для меня ингредиенты','Пробовать новые блюда','Чередовать привычные продукты и блюда','Использовать новые сочетания ингредиентов']),Q('Насколько разнообразны продукты и блюда в вашем рацион сейчас?',['Однообразный рацион – чаще всего ем одни и те же продукты и блюда','Умеренно разнообразный рацион – периодически чередую привычные продукты и блюда, но редко пробую что-то другое','Разнообразный рацион – регулярно включаю разные продукты и блюда'])],
[Q('Есть ли у вас представление о том, какой режим питания вам нужен и полезен для вас?',['Да, знаю','Нет, не знаю']),Q('Что в своем текущем режиме питания вы хотели бы изменить? Например: есть в одно время, сократить перекусы и пропуски основных приемов пищи, не есть на ночь.',[],'text')],
[Q('Какие продукты или напитки вы хотите употреблять реже?',['Сладости и продукты с добавленным сахаром','Ультрапереработанные продукты','Энергетические напитки','Кофеиносодержащие напитки'],'multi'),Q('Знаете ли вы, какое количество выбранных продуктов или напитков допустимо для вас?',['Да, знаю','Нет, не знаю']),Q('Как часто вы употребляете выбранные продукты или напитки больше, чем планировали?',['Ежедневно','Еженедельно','Ежемесячно','Не знаю свою норму'])]],
movement:[
[Q('Знаете ли вы свою желаемую норму шагов?',['Да','Нет']),Q('Сколько шагов вы проходите в среднем за день?',['Менее 3 000','3 000–7 000','7 000–10 000','Более 10 000','Не отслеживаю'])],
[Q('Знаете ли вы, через сколько времени лучше подвигаться после непрерывного сидения?',['Да','Нет']),Q('Как часто в течение рабочего дня вы встаете из-за стола, чтобы немного подвигаться?',['1 раз в час или чаще','Каждые 2–3 часа','Практически весь рабочий день провожу сидя'])],
[Q('Как часто сейчас вы делаете разминку или танцевальную паузу?',['Ежедневно','Еженедельно','Редко или никогда'])],
[Q('Есть ли у вас план тренировок?',['Да, есть, и я регулярно ему следую','Да, есть, но не всегда его придерживаюсь','Нет, пока нет плана тренировок']),Q('Как часто сейчас вы тренируетесь?',['3 раза в неделю или чаще','2 раза в неделю','1 раз в неделю','Реже 1 раза в неделю','Не занимаюсь'])],
[Q('Каким видом спорта вы хотите заниматься регулярно?',['Бег или велоспорт','Плавание','Командные виды спорта (футбол, волейбол, баскетбол)','Теннис, настольный теннис, бадминтон, падел','Танцы','Единоборства','Лыжи, сноуборд, коньки','Другой вид спорта']),Q('Есть ли у вас план тренировок?',['Да','Нет']),Q('Занимаетесь ли вы сейчас этим видом спорта?',['Да, регулярно','Редко','Пробовал(а), но пока не занимаюсь','Нет'])],[],[],[],[],[]],
recovery:[
[Q('Сколько часов вы обычно спите за ночь?',['Менее 4 часов','4–5 часов','6–7 часов','8–9 часов','Более 9 часов']),Q('Знаете ли вы, сколько часов сна вам необходимо для поддержания здоровья?',['Да, знаю','Нет, не знаю'])],
[Q('Насколько стабилен ваш режим сна сейчас?',['Ложусь и просыпаюсь примерно в одно время каждый день','Когда как','Ложусь и просыпаюсь в разное время']),Q('Определили ли вы для себя конкретное время, когда хотите ложиться спать и просыпаться?',['Да','Нет'])],
[Q('Определили ли вы для себя конкретное время, когда хотите откладывать устройство до отхода ко сну?',['Да','Нет']),Q('За какое время до сна вы сейчас откладываете устройства?',['Засыпаю с экраном в руках','За 30 минут','За 1 час','За 2 часа и больше'])],
[Q('Определили ли вы для себя, сколько времени хотите проводить на воздухе и/или на природе?',['Да','Нет']),Q('Сколько времени в обычный рабочий день вы проводите на воздухе и/или на природе?',['Менее 30 минут','30–60 минут','Более часа','2 часа и более']),Q('Сколько времени вы хотите ежедневно проводить на воздухе и/или на природе?',['15 минут','30 минут','45 минут','60 минут','Другое количество минут']),Q('Если выбрали другое количество, укажите минуты',[],'number',true)],
[Q('Какие способы расслабления вы хотели бы практиковать?',['Дыхательные упражнения','Медитация','Упражнения на расслабление мышц','Прослушивание спокойной музыки','Отдых в тишине без телефона и других отвлекающих факторов','Практики осознанности','Другое'],'multi'),Q('Как часто сейчас вы специально выделяете время, чтобы расслабиться и снять напряжение?',['Ежедневно','Несколько раз в неделю','Примерно 1 раз в неделю','Реже 1 раза в неделю','Практически никогда']),Q('Сколько времени вы готовы ежедневно уделять расслаблению?',['5 минут','10 минут','15 минут','20 минут и более'])]]};
const questionnaireActions={nutrition:['Придерживаться индивидуального плана питания с умеренным дефицитом калорий','Собирать хотя бы 1 основной прием пищи по принципу сбалансированной тарелки','Поддерживать достаточное потребление жидкости в течение дня с учетом индивидуальных потребностей','Чередовать привычные продукты и блюда','Придерживаться индивидуального режима питания','Соблюдать выбранное ограничение на сегодня'],movement:['Выполнять индивидуальную цель по количеству шагов или выбранной активности','Делать короткие двигательные перерывы в течение рабочего дня согласно индивидуальной норме','Выполнять выбранную разминку или танцевальную паузу в течение 5–10 минут','Выполнять запланированную тренировку или соблюдать день восстановления согласно индивидуальному плану','Выполнять запланированную тренировку или соблюдать день восстановления согласно индивидуальному плану'],recovery:['Выделять достаточно времени на ночной сон с учетом индивидуальной потребности','Придерживаться выбранного времени отхода ко сну и пробуждения','Откладывать телефон и другие экраны за выбранное время до сна','Проводить время на воздухе и/или на природе','Уделять время 1 из выбранных способов расслабления','Выполнять хотя бы 1 запланированное занятие для отдыха и восстановления']};
const qKeys = ['nutrition', 'movement', 'recovery'];
const qStages = ['Питание', 'Движение', 'Восстановление', 'Опыт и экспертность', 'Проверка плана'];
const qExperience = [['nutrition', 'Питание'], ['movement', 'Движение'], ['recovery', 'Сон и восстановление'], ['none', 'Пока нет такого опыта']];
const qExpert = [['yes', 'Да'], ['depends', 'Возможно, хочу узнать подробнее'], ['no', 'Пока нет']];
const qOtherMinutes = 'Другое количество минут';
const qNutritionChoices = [
  ['weight', 'Хочу изменить вес', 'Чувствовать себя комфортнее в своем теле.'],
  ['healthier', 'Хочу питаться полезнее', 'Улучшить самочувствие за счет питания.'],
  ['variety', 'Хочу получать больше удовольствия от\u00A0еды', 'Открывать новые вкусы и блюда.'],
  ['satisfied', 'Меня все устраивает', 'Мне нравится, как я питаюсь сейчас.']
];
const qGarageChoices = {
  nutrition: qNutritionChoices,
  movement: [
    ['movement-daily', 'Хочу больше двигаться в повседневной жизни', 'Больше активности в течение дня.'],
    ['movement-training', 'Хочу заниматься своим физическим развитием', 'Развивать силу, выносливость и гибкость.'],
    ['movement-sport', 'Хочу, чтобы спорт стал моим увлечением', 'Найти занятие по душе и освоить новые навыки.'],
    ['movement-satisfied', 'Меня все устраивает', 'Я доволен своей физической активностью.']
  ],
  recovery: [
    ['recovery-sleep', 'Хочу высыпаться и чувствовать себя бодрым', 'Спать дольше или улучшить качество сна.'],
    ['recovery-stress', 'Хочу меньше испытывать напряжение', 'Легче расслабляться и переключаться в течение рабочего дня.'],
    ['recovery-rest', 'Хочу получать больше от своего отдыха', 'Добавлять в жизнь разнообразие и удовольствие.'],
    ['recovery-satisfied', 'Меня все устраивает', 'Мне хватает сна, отдыха и энергии.']
  ]
};
const qGarageTitles = {nutrition: 'Топливная система', movement: 'Ходовая часть', recovery: 'Режим перезагрузки'};
const qDiagnosticPrompts = {
  weight: 'Что вам уже помогало менять вес?',
  healthier: 'Что вам уже помогало питаться полезнее?',
  variety: 'Какие новые блюда или продукты вам понравилось добавлять в меню?',
  'movement-daily': 'Что помогало вам больше двигаться в течение дня?',
  'movement-training': 'Какой опыт тренировок или развития физической формы у вас есть?',
  'movement-sport': 'Какие виды спорта вы пробовали и что вам понравилось?',
  'recovery-sleep': 'Что вам уже помогало лучше высыпаться?',
  'recovery-stress': 'Что помогает вам расслабиться и переключиться после работы?',
  'recovery-rest': 'Какие занятия помогают вам восстановить силы?'
};
let questionnaire = null;
let registrationWatch = null;

function watchRegistration() {
  const status = state?.questionnaire;
  const editing = location.pathname === questionnairePath &&
    new URLSearchParams(location.search).get('edit') === '1';
  const owner = status?.can_edit && state.me.role !== 'admin' && (!status.completed || editing)
    ? state.me.id : null;
  if (registrationWatch?.owner === owner) return;
  clearTimeout(registrationWatch?.timer);
  registrationWatch = null;
  if (owner === null) return;
  registrationWatch = {owner};
  scheduleRegistrationCheck(status.seconds_to_close);
}

function scheduleRegistrationCheck(seconds) {
  const watch = registrationWatch;
  if (!watch) return;
  clearTimeout(watch.timer);
  const delay = Math.min(10, seconds ?? 10) * 1000;
  watch.timer = setTimeout(checkRegistration, delay);
}

async function checkRegistration() {
  const watch = registrationWatch;
  if (!watch || watch.pending || document.hidden) return;
  watch.pending = true;
  let seconds;
  try {
    const status = await api('questionnaire_status', null, {cache:'no-store'});
    if (registrationWatch !== watch || state?.me.id !== watch.owner || questionnaire?.submitting) return;
    if (status.owner !== watch.owner || status.completed !== state.questionnaire.completed) {
      location.reload();
      return;
    }
    if (!status.globally_closed) {
      seconds = status.seconds_to_close;
      return;
    }
    if (status.completed) {
      location.reload();
      return;
    }
    clearTimeout(questionnaire?.timer);
    questionnaire = null;
    Object.assign(state.questionnaire, {globally_closed:true, can_edit:false});
    state.distribution = {...state.distribution, status:status.distribution_status};
    render();
  } catch {
    // A temporary connection failure must leave the participant's draft intact.
  } finally {
    watch.pending = false;
    if (registrationWatch === watch) scheduleRegistrationCheck(seconds);
  }
}

window.addEventListener('pageshow', event => {
  if (event.persisted) checkRegistration();
});

function qDraftKey(owner) {
  return `keepfit:questionnaire:${basePath}:${owner}`;
}

function qReadLocalDraft(owner, status) {
  try {
    const key = qDraftKey(owner);
    const draft = JSON.parse(localStorage.getItem(key));
    if (draft && draft.generation !== status.draft_generation) {
      localStorage.removeItem(key);
      return null;
    }
    if (status.can_edit && draft?.answers &&
        Number.isSafeInteger(draft.changed_at) && draft.changed_at > (status.draft_changed_at ?? 0)) return draft;
  } catch {}
  return null;
}

window.addEventListener('online', () => {
  if (questionnaire?.unsynced) qSaveDraft(questionnaire);
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkRegistration();
  if (document.visibilityState === 'hidden' && questionnaire?.timer) qSaveDraft(questionnaire);
  const flow = questionnaire;
  if (document.visibilityState === 'visible' && flow && !flow.submitting && !state.questionnaire.completed &&
      Date.now() - flow.changedAt >= 1800000 && $('#app').querySelector('.q-garage, #questionnaire-form')) {
    // Keep the version so returning to an old tab cannot overwrite a newer draft.
    flow.unsynced = true;
    qSaveDraft(flow);
  }
});

function qDiagnosticResults(answers) {
  return qKeys.map((key, index) => {
    const choice = qGarageChoices[key].find(([id]) => id === answers[`${key}_intent`]);
    const needsTuning = Boolean(choice && !choice[0].endsWith('satisfied'));
    return {key, index, choice, needsTuning, prompt: qDiagnosticPrompts[choice?.[0]]};
  });
}

function qAction(key, goal, details) {
  if (key === 'nutrition' && goal === 4) {
    const index = questionnaireQuestions.nutrition[3][0].options.indexOf(details[0]);
    const actions = ['Попробовать 1 новый для себя ингредиент', 'Попробовать 1 новое для себя блюдо', 'Чередовать привычные продукты и блюда', 'Использовать новое сочетание ингредиентов хотя бы в 1 приеме пищи'];
    if (index !== -1) return actions[index];
  }
  if (key === 'recovery' && goal === 4) {
    const minutes = details[2] === qOtherMinutes ? Number(details[3]) : parseInt(details[2], 10);
    if (minutes > 0 && minutes <= 1440) return `Проводить ${Math.trunc(minutes)} минут на воздухе и/или на природе`;
  }
  if (key === 'recovery' && goal === 5 && questionnaireQuestions.recovery[4][2].options.includes(details[2])) {
    return `Уделять ${details[2]} 1 из выбранных способов расслабления`;
  }
  return questionnaireActions[key][goal - 1];
}

function qRoute(answers) {
  const garage = answers.nutrition_flow === 'garage';
  const diagnosed = garage && answers.garage_scenes === true;
  const screens = [];
  qKeys.forEach((key, stage) => {
    if (diagnosed || (garage && key === 'nutrition')) {
      screens.push({id: key === 'nutrition' ? 'garage' : key, stage, key, title: qGarageTitles[key], type: 'garage'});
      if (diagnosed) screens.push({id: `habits-${key}`, key, stage, type: 'habits'});
      return;
    }
    const goal = answers.goals[key]?.[0];
    screens.push({id: key, stage, key, title: 'Какую цель вы хотите выбрать?', type: 'goal'});
    (questionnaireQuestions[key][goal - 1] || []).forEach((question, detail) => {
      const customMinutes = key === 'recovery' && goal === 4 && detail === 3;
      if (customMinutes && answers.details[key]?.[2] !== qOtherMinutes) return;
      screens.push({...question, id: `${key}-${goal}-${detail}`, stage, key, detail, customMinutes, optional: question.optional && !customMinutes});
    });
  });
  if (!diagnosed) {
    screens.push({id: 'experience', stage: 3, title: 'Есть ли у вас опыт, которым вы готовы поделиться?', type: 'experience', diagnosed});
    if (answers.achievement_categories.length) {
      screens.push({id: 'description', stage: 3, title: 'Кратко расскажите о своем опыте или достижениях', type: 'text', diagnosed});
    }
    screens.push({id: 'expert', stage: 3, title: 'Хотели бы вы помогать коллегам в качестве эксперта?', type: 'radio', options: qExpert});
  }
  screens.push({id: 'review', stage: 4, title: 'Ваши цели и ежедневные действия', type: 'review'});
  return screens.filter(screen => !state.questionnaire.locked_seasons?.includes(screen.key));
}

function qValue(flow, screen) {
  const a = flow.answers;
  if (screen.id === 'experience') return a.achievement_categories.length ? a.achievement_categories : flow.noExperience ? ['none'] : [];
  if (screen.id === 'expert') return a.expert_willingness;
  if (screen.id === 'description') return a.achievement_description;
  if (screen.type === 'goal') return a.goals[screen.key]?.[0];
  return a.details[screen.key]?.[screen.detail];
}

function qError(flow, screen) {
  const a = flow.answers;
  const value = qValue(flow, screen);
  if (screen.type === 'garage') return qGarageChoices[screen.key].some(([id]) => id === a[`${screen.key}_intent`]) ? '' : 'Выберите вариант ответа.';
  if (['review', 'diagnostics', 'habit-pit'].includes(screen.type)) return '';
  if (screen.type === 'habits') return qHabitError(a, screen.key);
  if (screen.type === 'goal') return questionnaireGoals[screen.key][value - 1] ? '' : 'Выберите 1 цель.';
  if (screen.type === 'experience' || screen.type === 'multi') return value?.length ? '' : 'Выберите хотя бы 1 вариант.';
  if (screen.type === 'number') {
    if (screen.optional && !value) return '';
    if (screen.customMinutes) return Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 1440 ? '' : 'Укажите целое число от 1 до 1440 минут.';
    return Number.isFinite(Number(value)) && Number(value) > 0 ? '' : 'Укажите вес в килограммах или пропустите вопрос.';
  }
  if (screen.type === 'radio') {
    const valid = screen.id === 'expert' ? qExpert.some(([id]) => id === value) : screen.options.includes(value);
    return valid ? '' : 'Выберите вариант ответа.';
  }
  return value?.trim() ? '' : 'Введите ответ, чтобы продолжить.';
}

function qFlow() {
  if (questionnaire?.owner === state.me.id) return questionnaire;
  const status = state.questionnaire;
  const local = qReadLocalDraft(state.me.id, status);
  const answers = structuredClone(local?.answers ?? status.draft_answers ?? status.answers ?? {});
  if (!status.completed && !status.draft && !local && location.pathname === questionnairePath && new URLSearchParams(location.search).get('start') === '1') {
    answers.nutrition_flow = 'garage';
  }
  if (!status.completed && answers.nutrition_flow === 'garage') answers.garage_scenes = true;
  // A draft started before the season must not replace the submitted plan.
  for (const key of status.locked_seasons || []) {
    const saved = status.answers;
    answers[key + '_intent'] = saved[key + '_intent'];
    for (const field of ['goals','details','habit_route','personal_habits','personal_habit_labels']) {
      if (!answers[field] && !saved[field]) continue;
      answers[field] = {...answers[field]};
      if (saved[field]?.[key] === undefined) delete answers[field][key];
      else answers[field][key] = structuredClone(saved[field][key]);
    }
  }
  // PHP serializes empty maps in a newly opened draft as JSON arrays.
  answers.goals = {...answers.goals};
  answers.details = {...answers.details};
  if (Array.isArray(answers.habit_route)) answers.habit_route = {...answers.habit_route};
  answers.achievement_categories ??= [];
  if (answers.details.recovery?.[2] !== qOtherMinutes && answers.goals.recovery?.[0] === 4) {
    answers.details.recovery = (answers.details.recovery || []).slice(0, 3);
  }
  const savedNoExperience = local ? local.no_experience : status.draft_no_experience;
  const savedSection = local ? local.edit : status.draft_edit;
  const flow = {
    owner: state.me.id,
    generation: status.draft_generation,
    screens: local?.screens ?? {},
    changedAt: local?.changed_at ?? status.draft_changed_at ?? 0,
    unsynced: Boolean(local),
    savedLocally: Boolean(local),
    answers,
    noExperience: savedNoExperience ?? (Boolean(status.completed || answers.expert_willingness) && !answers.achievement_categories.length),
    edit: null,
    status: 'Черновик сохраняется автоматически'
  };
  const route = qRoute(answers);
  const firstMissing = route.findIndex(screen => qError(flow, screen));
  const saved = route.findIndex(screen => screen.id === (local ? local.position : status.draft_position));
  const fallback = firstMissing < 0 ? route.length - 1 : firstMissing;
  const savedEdit = qKeys.includes(savedSection) && route[saved]?.key === savedSection;
  // Old drafts can have all three goals but no habits yet.
  const incomplete = firstMissing >= 0 && saved > firstMissing && (answers.garage_scenes || route[saved]?.id === 'review');
  flow.position = route[saved < 0 || incomplete ? fallback : saved].id;
  if (savedEdit && !incomplete) flow.edit = savedSection;
  if (status.completed && new URLSearchParams(location.search).get('section') === 'experience' &&
      route.some(screen => screen.id === 'experience')) {
    flow.position = 'experience';
    flow.edit = null;
  }
  questionnaire = flow;
  if (!status.completed) {
    flow.screens[flow.position] ??= false;
    qCacheDraft(flow);
  }
  if (flow.unsynced) qSaveDraft(flow);
  return flow;
}

function qChoices(items, value, multiple = false, name = 'answer') {
  return `<div class="goal-list">${items.map(([id, label]) => `<label class="goal-option"><input type="${multiple ? 'checkbox' : 'radio'}" name="${name}" value="${esc(id)}" ${(multiple ? value?.includes(id) : value === id) ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('')}</div>`;
}

function qSummary(answers) {
  return `<div class="q-plan">${qKeys.map((key, index) => {
    const isGarageAnswer = answers.nutrition_flow === 'garage' && (key === 'nutrition' || answers.garage_scenes === true);
    const editButton = `<button class="btn-secondary q-plan-edit" type="button" data-q-edit="${key}" aria-label="Изменить ${isGarageAnswer ? 'ответ' : 'цель'}. ${qStages[index]}">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M14 6l4 4M4 20l5-1 11-11a2.8 2.8 0 0 0-4-4L5 15z"/>
      </svg></button>`;
    if (isGarageAnswer) {
      const choice = qGarageChoices[key].find(([id]) => id === answers[`${key}_intent`]);
      const habits = answers.personal_habits?.[key] || [];
      return `<section class="q-plan-card"><p class="muted small">${qStages[index]}</p><h3>${esc(choice?.[1])}</h3>
        ${habits.length ? `<ol>${habits.map(id => `<li>${esc(questionnaireActions[key][id - 1])}</li>`).join('')}</ol>
          <button class="btn-secondary" type="button" data-q-habit-edit="${key}">Изменить привычки</button>` : ''}
        ${editButton}</section>`;
    }
    const goal = answers.goals[key]?.[0];
    return `<section class="q-plan-card"><p class="muted small">${qStages[index]} · 21 день</p>
      <h3>${esc(questionnaireGoals[key][goal - 1])}</h3>
      <p class="muted small">Ежедневное действие</p><p>${esc(qAction(key, goal, answers.details[key] || []))}</p>
      ${editButton}</section>`;
  }).join('')}</div>`;
}

function qBody(flow, screen) {
  const a = flow.answers;
  const value = qValue(flow, screen);
  if (screen.type === 'review') return qSummary(a);
  if (screen.type === 'goal') return qChoices(questionnaireGoals[screen.key].map((goal, i) => [i + 1, questionnaireGoalEmoji[screen.key][i] + ' ' + goal]), value);
  if (screen.type === 'experience') {
    const hints = screen.diagnosed ? qDiagnosticFollowups(a) : '';
    return hints + qChoices(qExperience, value, true);
  }
  if (screen.type === 'text' || screen.type === 'number') {
    const field = screen.type === 'text'
      ? `<textarea class="field-input" name="answer" maxlength="1000" rows="4">${esc(value)}</textarea>`
      : `<input class="field-input" name="answer" type="number" ${screen.customMinutes ? 'min="1" max="1440" step="1" inputmode="numeric"' : 'min="0" step="any" inputmode="decimal"'} value="${esc(value)}">`;
    const label = screen.type === 'text' ? 'Ваш ответ' : screen.customMinutes ? 'Минуты' : 'Вес, кг';
    const prompts = screen.diagnosed ? qDiagnosticFollowups(a, a.achievement_categories) : '';
    return prompts + `<label class="field-wrap"><span class="field-label">${label}</span>${field}</label>`;
  }
  return qChoices(screen.id === 'expert' ? qExpert : screen.options.map(option => [option, option]), value, screen.type === 'multi');
}

function qGarageCards(screen) {
  return `<div class="q-garage-cards">${qGarageChoices[screen.key].map(([id, title, description]) => `
    <button type="button" class="q-goal" data-intent="${id}" aria-pressed="false">
      <div class="q-garage-art q-${screen.key}-art q-arch-art" aria-hidden="true"></div>
      <strong>${esc(title)}</strong><span>${esc(description)}</span>
    </button>`).join('')}</div>`;
}

function qDiagnosticFollowups(answers, categories = qKeys) {
  const results = qDiagnosticResults(answers);
  const prompts = results.filter(({key, prompt}) => categories.includes(key) && prompt);
  if (prompts.length) return `<ul class="q-diagnostic-prompts">${prompts.map(({prompt}) => `<li>${esc(prompt)}</li>`).join('')}</ul>`;
  if (results.every(({choice, needsTuning}) => choice && !needsTuning)) return '<p class="muted">Какие привычки помогают вам сохранять результат?</p>';
  return '';
}

function qDiagnosticsPage(flow) {
  const results = qDiagnosticResults(flow.answers);
  return `<div class="q-garage-shell">${header()}<main class="q-garage q-diagnostics" aria-labelledby="q-title">
    <section class="q-diagnostic-scene" data-step="0">
      <div class="q-diagnostic-top">
        <button class="btn-secondary" type="button" id="q-diagnostic-back" aria-label="Назад к анкете">← Назад</button>
        <nav class="q-diagnostic-stages" aria-label="Этапы заезда">
          <span aria-current="step">Диагностика</span><span aria-hidden="true">→</span>
          <span>Настройка</span><span aria-hidden="true">→</span><span>Выезд на трассу</span>
        </nav>
      </div>
      <div class="q-diagnostic-heading">
        <h1 id="q-title" tabindex="-1">Результаты диагностики</h1>
        <p>Ваши цели на ближайший заезд</p>
        <p class="q-diagnostic-count" hidden>Зон настройки: ${results.filter(({needsTuning}) => needsTuning).length}</p>
      </div>
      <div class="q-diagnostic-board">
        <div class="q-diagnostic-car" role="img" aria-label="Гоночный автомобиль в гараже, вид сверху" hidden></div>
        ${results.map(({key, index, choice, needsTuning}) => choice ? `
          <div class="q-diagnostic-system q-diagnostic-${key}${needsTuning ? '' : ' is-satisfied'}" data-system hidden>
            <span class="q-diagnostic-line" aria-hidden="true"></span>
            <article class="q-diagnostic-tile q-goal" data-intent="${esc(choice[0])}">
              <div class="q-arch-art q-${key}-art" aria-hidden="true"></div>
              <div class="q-diagnostic-copy">
                <h2><span>0${index + 1}.</span> ${qGarageTitles[key]}</h2>
                <p class="q-diagnostic-category">${qStages[index]}</p>
                <p class="q-diagnostic-goal">${esc(choice[1])}</p>
                <p class="q-diagnostic-status">${needsTuning ? 'Требуется настройка' : 'Система в порядке'}</p>
              </div>
            </article>
          </div>` : '').join('')}
      </div>
      <div class="q-diagnostic-dialog">
        <img class="q-diagnostic-mechanic" src="assets/intro/garage/diagnostics-mechanic.png" alt="" width="600" height="600">
        <img class="q-diagnostic-mechanic q-diagnostic-smile" src="assets/intro/garage/diagnostics-mechanic-smile.png" alt="" width="600" height="600">
        <div class="q-diagnostic-speech">
          <b>Механик</b><p id="q-diagnostic-message" aria-live="polite"></p>
          <button class="btn-primary" type="button" id="q-diagnostic-finish" hidden>Подобрать решения</button>
        </div>
      </div>
      <p class="small q-diagnostic-save" role="status" id="q-save-status" ${flow.saveFailed ? '' : 'hidden'}>${esc(flow.status)}</p>
      <button class="btn-secondary" type="button" id="q-retry" ${flow.saveFailed ? '' : 'hidden'}>Повторить сохранение черновика</button>
    </section>
  </main></div>`;
}

function bindQDiagnostics(flow) {
  const scene = $('.q-diagnostic-scene');
  const car = scene.querySelector('.q-diagnostic-car');
  const systems = [...scene.querySelectorAll('[data-system]')];
  const finish = $('#q-diagnostic-finish');
  const message = $('#q-diagnostic-message');
  const lines = [
    'Так, первичную диагностику закончили. Посмотрим на результаты.',
    'Проверили все 3 системы.',
    'Начнем с топливной системы.',
    'Теперь посмотрим на ходовую часть.',
    'И, наконец, режим перезагрузки.',
    'Теперь понятно, над чем будем работать.',
    qDiagnosticResults(flow.answers).some(({needsTuning}) => needsTuning)
      ? 'Проблемы обнаружены. Сейчас подберем решения – и вперед!'
      : 'Отлично! Все системы в порядке. Давайте подумаем, как сохранить результат.'
  ];
  function showStep(step) {
    flow.diagnosticStep = step;
    scene.dataset.step = step;
    car.hidden = step === 0;
    systems.forEach((system, index) => { system.hidden = step < index + 2; });
    scene.querySelector('.q-diagnostic-count').hidden = step < 5;
    message.textContent = lines[step];
    finish.hidden = step !== lines.length - 1;
    if (step < lines.length - 1) {
      setTimeout(() => {
        if (scene.isConnected && flow.diagnosticStep === step) showStep(step + 1);
      }, step === 0 ? 4500 : 1500);
    }
  }
  $('#q-diagnostic-back').onclick = () => {
    const route = qRoute(flow.answers);
    const index = route.findIndex(item => item.id === flow.position);
    qNavigate(flow, route[index - 1].id);
  };
  finish.onclick = () => qNavigate(flow, 'habits-nutrition');
  $('#q-retry').onclick = () => qSaveDraft(flow);
  showStep(flow.diagnosticStep ?? 0);
}

function qGaragePage(screen, flow) {
  const nutrition = screen.key === 'nutrition';
  const questions = {
    nutrition: 'Как у вас обстоят дела с питанием?',
    movement: 'Как у вас обстоят дела с движением?',
    recovery: 'Как у вас обстоят дела с восстановлением?'
  };
  return `<div class="q-garage-shell">${header()}<main class="q-garage" aria-label="Диагностика">
    ${nutrition ? `
    <section class="q-garage-scene q-garage-welcome" data-garage-scene="welcome">
      <div class="q-garage-dialog"><b>Механик</b>
        <p>Добро пожаловать! Сейчас проведем небольшую диагностику. Посмотрим, как работает ваш организм и что можно улучшить.</p>
        <p>Проверим 3 системы. Начнем с топлива?</p>
      </div>
      <div class="q-garage-systems">
        <button type="button" class="btn-primary" id="q-garage-fuel"><strong>◈ Топливная система</strong><span>Питание</span></button>
        <div><strong>◉ Ходовая часть</strong><span>Движение</span></div>
        <div><strong>ϟ Режим перезагрузки</strong><span>Восстановление</span></div>
      </div>
    </section>` : ''}
    <section class="q-garage-scene q-garage-comic" ${nutrition ? 'data-garage-scene="question" hidden' : ''}>
      <button class="btn-secondary q-garage-back" type="button" id="${nutrition ? 'q-service-back' : 'q-garage-back'}">← ${flow.edit ? 'К маршруту' : 'Назад'}</button>
      <h1 id="q-title" class="q-garage-title" tabindex="-1">${questions[screen.key]}</h1>
      ${qGarageCards(screen)}
      ${nutrition ? '' : `
        <p class="muted small" role="status" id="q-save-status" ${flow.saveFailed ? '' : 'hidden'}></p>
        <button class="btn-secondary" type="button" id="q-retry" hidden>Повторить сохранение черновика</button>`}
    </section>
  </main></div>`;
}

function bindQGarage(flow, screen) {
  const nutrition = screen.key === 'nutrition';
  const garage = $('.q-garage');
  const scenes = [...garage.querySelectorAll('[data-garage-scene]')];
  const cards = [...garage.querySelectorAll('[data-intent]')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const answerKey = `${screen.key}_intent`;
  const selected = cards.find(card => card.dataset.intent === flow.answers[answerKey]);
  function showScene(id) {
    if (!garage.isConnected) return;
    scenes.forEach(scene => { scene.hidden = scene.dataset.garageScene !== id; });
    const active = scenes.find(scene => !scene.hidden);
    active.querySelector('[tabindex="-1"]')?.focus({preventScroll: true});
    scrollTo(0, 0);
  }
  const route = qRoute(flow.answers);
  const index = route.findIndex(item => item.id === screen.id);
  if (nutrition) {
    $('#q-garage-fuel').onclick = () => showScene('question');
    $('#q-service-back').onclick = () => {
      if (flow.edit) {
        flow.edit = null;
        return qNavigate(flow, 'review');
      }
      if (history.state?.fromServiceCard) return history.back();
      history.replaceState({serviceCard: true}, '', questionnairePath);
      render();
    };
    if (selected || flow.edit || history.state?.launchDiagnostics) showScene('question');
  } else {
    $('#q-garage-back').onclick = () => {
      const previous = flow.edit ? 'review' : route[index - 1]?.id ?? 'review';
      flow.edit = null;
      qNavigate(flow, previous);
    };
    $('#q-save-status').textContent = flow.status;
    $('#q-retry').hidden = !flow.saveFailed;
    $('#q-retry').onclick = () => qSaveDraft(flow);
  }
  cards.forEach(card => {
    const id = card.dataset.intent;
    card.setAttribute('aria-pressed', String(card === selected));
    card.onclick = () => selectGoal(card, id);
  });
  function selectGoal(card, id) {
    if (garage.inert) return;
    const changed = flow.answers[answerKey] !== id;
    if (changed && qHabitSelection(flow.answers, screen.key).ids.length &&
        !confirm('При смене цели выбранные привычки этого сезона будут сброшены. Изменить цель?')) return;
    if (changed && flow.answers.habit_route) delete flow.answers.habit_route[screen.key];
    garage.inert = true;
    flow.answers[answerKey] = id;
    const next = route[index + 1];
    if (!nutrition) {
      delete flow.answers.goals[screen.key];
      delete flow.answers.details[screen.key];
    }
    if (next.type !== 'habits') {
      const destination = flow.edit ? 'review' : next.id;
      flow.edit = null;
      return qNavigate(flow, destination);
    }
    if (reducedMotion || !document.startViewTransition) return qNavigate(flow, next.id);
    card.style.viewTransitionName = 'chosen-goal';
    document.startViewTransition(() => qNavigate(flow, next.id));
  }
}

function questionnairePage() {
  const flow = qFlow();
  const route = qRoute(flow.answers);
  const screenIndex = route.findIndex(item => item.id === flow.position);
  const screen = route[screenIndex];
  if (screen.type === 'garage') return qGaragePage(screen, flow);
  if (screen.type === 'diagnostics') return qDiagnosticsPage(flow);
  if (screen.type === 'habits' || screen.type === 'habit-pit' ||
      (screen.type === 'review' && flow.answers.garage_scenes)) return qHabitPage(flow, screen);
  const reviewing = screen.type === 'review';
  const progress = screen.stage + 1;
  const action = reviewing ? (state.questionnaire.completed ? 'Сохранить изменения' : 'Отправить анкету') : 'Продолжить';
  return `<div class="questionnaire-shell questionnaire-shell-fluid mx-auto">${header()}<main class="main">
    <div class="q-heading"><div class="q-top">${screenIndex > 0 || flow.edit ? '<button class="btn-secondary" type="button" id="q-back">← Назад</button>' : ''}
      <p class="muted">${qStages[screen.stage]} · ${progress} из ${qStages.length}</p></div>
      <div class="q-segments" role="progressbar" aria-label="Этап анкеты" aria-valuemin="0" aria-valuemax="${qStages.length}" aria-valuenow="${progress}" aria-valuetext="${qStages[screen.stage]}, этап ${progress} из ${qStages.length}">
        ${qStages.map((_, i) => `<span${i < progress ? ' class="q-segment-active"' : ''}></span>`).join('')}</div></div>
    <form id="questionnaire-form" novalidate aria-labelledby="q-title">
      <h1 id="q-title" tabindex="-1">${esc(screen.title)}</h1>
      <div class="q-body">${qBody(flow, screen)}</div>
      <p class="error" role="alert" id="q-error" ${flow.error ? '' : 'hidden'}>${esc(flow.error)}</p>
      <div class="q-controls"><button class="btn-primary" type="submit">${action}</button>
        ${screen.optional ? '<button class="btn-secondary" type="button" id="q-skip">Пропустить</button>' : ''}
        <p class="muted small" role="status" id="q-save-status">${esc(flow.status)}</p>
        <button class="btn-secondary" type="button" id="q-retry" ${flow.saveFailed ? '' : 'hidden'}>Повторить сохранение черновика</button></div>
    </form></main></div>`;
}

function qCollect(flow, screen, form) {
  if (screen.type === 'habits') return;
  const fields = new FormData(form);
  const answers = flow.answers;
  const value = String(fields.get('answer') ?? '');
  if (screen.type === 'goal') {
    const goal = Number(value);
    if (goal && goal !== answers.goals[screen.key]?.[0]) {
      answers.goals[screen.key] = [goal];
      answers.details[screen.key] = [];
    }
  } else if (screen.id === 'experience') {
    const selected = fields.getAll('answer');
    flow.noExperience = selected.includes('none');
    answers.achievement_categories = selected.filter(id => id !== 'none');
    if (!answers.achievement_categories.length) answers.achievement_description = '';
  } else if (screen.id === 'description') {
    answers.achievement_description = value;
  } else if (screen.id === 'expert') {
    answers.expert_willingness = value;
  } else if (screen.key) {
    const details = answers.details[screen.key] ??= [];
    details[screen.detail] = screen.type === 'multi' ? fields.getAll('answer') : value;
    if (screen.id === 'recovery-4-2' && value !== qOtherMinutes) details.length = Math.min(details.length, 3);
  }
}

function qSaveStatus(flow, message, failed = false) {
  flow.status = message;
  flow.saveFailed = failed;
  if (questionnaire !== flow) return;
  const status = $('#q-save-status');
  const retry = $('#q-retry');
  if (status) {
    status.textContent = message;
    if (status.matches('.q-diagnostic-save, .q-garage-comic #q-save-status')) status.hidden = !failed;
  }
  if (retry) retry.hidden = !failed;
}

function qCacheDraft(flow) {
  flow.changedAt = Math.max(Date.now(), flow.changedAt + 1,
    (qReadLocalDraft(flow.owner, state.questionnaire)?.changed_at ?? 0) + 1);
  flow.unsynced = true;
  const draft = qDraftPayload(flow);
  try {
    localStorage.setItem(qDraftKey(flow.owner), JSON.stringify(draft));
    flow.savedLocally = true;
  } catch {
    flow.savedLocally = false;
  }
}

function qDraftPayload(flow) {
  return {
    owner: flow.owner, generation: flow.generation, changed_at: flow.changedAt,
    screens: flow.screens,
    answers: flow.answers, position: flow.position, edit: flow.edit, no_experience: flow.noExperience
  };
}

function qSaveDraft(flow) {
  clearTimeout(flow.timer);
  flow.timer = null;
  if (!flow.unsynced || flow.submitting || questionnaire !== flow || state?.me.id !== flow.owner) return;
  const payload = structuredClone(qDraftPayload(flow));
  qSaveStatus(flow, 'Сохраняем черновик…');
  flow.pending = Promise.resolve(flow.pending).then(async () => {
    if (!flow.unsynced || payload.changed_at !== flow.changedAt || flow.submitting ||
        questionnaire !== flow || state?.me.id !== flow.owner) return;
    try {
      const result = await api('questionnaire_draft', payload);
      if (questionnaire !== flow || state?.me.id !== flow.owner) return;
      const previousLocks = state.questionnaire.locked_seasons || [];
      state.questionnaire = result.questionnaire;
      if (result.questionnaire.seconds_to_close != null && result.questionnaire.seconds_to_close < 10) {
        scheduleRegistrationCheck(result.questionnaire.seconds_to_close);
      }
      if (!flow.submitting && (result.questionnaire.locked_seasons || []).some(key => !previousLocks.includes(key))) {
        questionnaire = null;
        render();
        return;
      }
      if (payload.changed_at !== flow.changedAt) return;
      flow.unsynced = false;
      if (!flow.submitting) qSaveStatus(flow, 'Черновик сохранен');
    } catch (error) {
      if (error.status === 403 && questionnaire === flow) checkRegistration();
      if (payload.changed_at !== flow.changedAt || flow.submitting) return;
      const message = flow.savedLocally ? 'Черновик сохранен в браузере. ' : '';
      qSaveStatus(flow, message + 'Не удалось синхронизировать. ' + error.message, true);
    }
  });
}

function qNavigate(flow, position) {
  if (position === 'review' && flow.answers.garage_scenes) {
    const missing = qRoute(flow.answers).find(item => qError(flow, item));
    if (missing) position = missing.id;
  }
  const route = qRoute(flow.answers);
  const previous = route.findIndex(item => item.id === flow.position);
  if (previous >= 0 && route.findIndex(item => item.id === position) > previous) {
    flow.screens[flow.position] = true;
  }
  flow.screens[position] ??= false;
  flow.position = position;
  flow.error = '';
  qCacheDraft(flow);
  qSaveDraft(flow);
  render();
  scrollTo(0, 0);
  $('#q-title')?.focus({preventScroll: true});
}

function bindQuestionnaire() {
  const form = $('#questionnaire-form');
  if (form) addTextPreviews(form);
  const flow = qFlow();
  const screen = qRoute(flow.answers).find(item => item.id === flow.position);
  if (screen.type === 'diagnostics') {
    bindQDiagnostics(flow);
    return;
  }
  if (!form) {
    bindQGarage(flow, screen);
    return;
  }
  const error = $('#q-error');
  const hasHabitFilm = screen.type === 'review' && Boolean(flow.answers.habit_route);
  if (screen.type === 'review') {
    bindQRouteSound(form);
    const locked = state.questionnaire.locked_seasons || [];
    if (locked.length) {
      for (const button of form.querySelectorAll('[data-q-edit], [data-q-habit-edit]')) {
        if (locked.includes(button.dataset.qEdit || button.dataset.qHabitEdit)) button.remove();
      }
      const note = document.createElement('p');
      note.className = 'muted small';
      note.textContent = 'Цели и привычки зафиксированы с начала сезона (' +
        locked.map(key => qStages[qKeys.indexOf(key)]).join(', ') + ').';
      const status = form.querySelector('.q-map-status');
      if (status) status.textContent = 'С начала сезона цель и привычки зафиксированы';
      else form.querySelector('.q-controls')?.prepend(note);
      if (locked.length === qKeys.length) $('#q-reselect')?.remove();
    }
  }
  if (hasHabitFilm) preloadHabitPitStop();
  function showError(message) {
    flow.error = message;
    error.textContent = message;
    error.hidden = !message;
  }
  function collect(event) {
    if (flow.submitting) return;
    if (screen.id === 'experience' && event.target.checked) {
      form.querySelectorAll('input[name="answer"]').forEach(input => {
        if (input !== event.target && (input.value === 'none' || event.target.value === 'none')) input.checked = false;
      });
    }
    qCollect(flow, screen, form);
    showError('');
    qCacheDraft(flow);
    clearTimeout(flow.timer);
    qSaveStatus(flow, flow.savedLocally ? 'Черновик сохранен в браузере' : 'Ожидаем сохранения черновика');
    flow.timer = setTimeout(() => {
      flow.timer = null;
      qSaveDraft(flow);
    }, 400);
  }
  function advance() {
    const route = qRoute(flow.answers);
    const next = route[route.findIndex(item => item.id === screen.id) + 1];
    if (flow.edit && (screen.type === 'habits' || next.stage !== screen.stage)) {
      flow.edit = null;
      qNavigate(flow, 'review');
      return;
    }
    qNavigate(flow, next.id);
  }
  if (screen.type === 'habits') bindQHabitChoices(flow, screen, form, showError);
  else {
    form.addEventListener('change', collect);
    form.addEventListener('input', event => {
      if (event.target.matches('textarea, input:not([type="radio"], [type="checkbox"])')) collect(event);
    });
  }
  function goBack() {
    if (flow.submitting) return;
    qCollect(flow, screen, form);
    const route = qRoute(flow.answers);
    const previous = route[route.findIndex(item => item.id === screen.id) - 1];
    if (flow.edit && previous?.stage !== screen.stage) {
      const missing = route.find(item => item.key === flow.edit && qError(flow, item));
      if (missing) {
        qNavigate(flow, missing.id);
        showErrorOnScreen(flow, qError(flow, missing));
        return;
      }
      flow.edit = null;
      qNavigate(flow, 'review');
    } else if (previous) qNavigate(flow, previous.id);
  }
  $('#q-back')?.addEventListener('click', goBack);
  $('#q-back-top')?.addEventListener('click', goBack);
  $('#q-reselect')?.addEventListener('click', () => {
    if (!flow.submitting) qNavigate(flow, qRoute(flow.answers)[0].id);
  });
  $('#q-skip')?.addEventListener('click', () => {
    flow.answers.details[screen.key] ??= [];
    flow.answers.details[screen.key][screen.detail] = '';
    advance();
  });
  $('#q-retry').onclick = () => qSaveDraft(flow);
  form.querySelectorAll('[data-q-habit-edit]').forEach(button => {
    button.onclick = () => {
      if (flow.submitting) return;
      flow.edit = button.dataset.qHabitEdit;
      qNavigate(flow, `habits-${flow.edit}`);
    };
  });
  form.querySelectorAll('[data-q-edit]').forEach(button => {
    button.onclick = () => {
      if (flow.submitting) return;
      flow.edit = button.dataset.qEdit;
      qNavigate(flow, flow.edit === 'nutrition' && flow.answers.nutrition_flow === 'garage' ? 'garage' : flow.edit);
    };
  });
  form.onsubmit = async event => {
    event.preventDefault();
    if (flow.submitting) return;
    qCollect(flow, screen, form);
    showError('');
    const message = qError(flow, screen);
    if (message) {
      showError(message);
      return;
    }
    if (screen.type !== 'review') {
      advance();
      return;
    }
    const missing = qRoute(flow.answers).find(item => qError(flow, item));
    if (missing) {
      qNavigate(flow, missing.id);
      showErrorOnScreen(flow, qError(flow, missing));
      return;
    }
    clearTimeout(flow.timer);
    flow.timer = null;
    flow.submitting = true;
    const buttons = [...form.querySelectorAll('button'), $('#q-back')].filter(Boolean);
    buttons.forEach(button => { button.disabled = true; });
    qSaveStatus(flow, 'Отправляем анкету…');
    const audioReady = hasHabitFilm ? prepareHabitPitAudio() : null;
    try {
      await flow.pending;
      state = await api('questionnaire_save', {answers: flow.answers, owner: flow.owner, generation: flow.generation, screens: flow.screens});
      try {
        const key = qDraftKey(flow.owner);
        const local = JSON.parse(localStorage.getItem(key));
        if (local?.generation === flow.generation) localStorage.removeItem(key);
      } catch {}
    } catch (error) {
      flow.submitting = false;
      if (error.status === 403) checkRegistration();
      buttons.forEach(button => { button.disabled = false; });
      qSaveStatus(flow, '');
      if (flow.unsynced) qSaveDraft(flow);
      showError(error.message);
      return;
    }
    questionnaire = null;
    err = '';
    const showHome = () => {
      history.replaceState(null, '', dashboardPath);
      tab = 'home';
      render();
      scrollTo(0, 0);
      if (hasHabitFilm && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        $('#app').firstElementChild?.animate([{opacity: 0}, {opacity: 1}], {duration: 320});
      }
    };
    if (hasHabitFilm) playHabitWorkshop(audioReady, showHome);
    else showHome();
  };
}

function showErrorOnScreen(flow, message) {
  flow.error = message;
  const error = $('#q-error');
  error.textContent = message;
  error.hidden = false;
}


const qScreenNames = new Map();
qKeys.forEach((key, index) => {
  const stage = qStages[index];
  if (!index) qScreenNames.set('garage', 'Питание · диагностика');
  qScreenNames.set(key, stage + ' · выбор цели');
  qScreenNames.set('habits-' + key, stage + ' · привычки');
  questionnaireQuestions[key].forEach((questions, goal) => {
    questions.forEach((question, detail) => {
      qScreenNames.set(`${key}-${goal + 1}-${detail}`, `${stage} · ${questionnaireGoals[key][goal]} · ${question.title}`);
    });
  });
});
qScreenNames.set('experience', 'Опыт и достижения');
qScreenNames.set('description', 'Описание опыта');
qScreenNames.set('expert', 'Готовность быть экспертом');
qScreenNames.set('review', 'Проверка плана');

function questionnaireFunnel() {
  const members = new Set(state.users.filter(user => user.role !== 'admin').map(user => user.id));
  const rows = new Map([...qScreenNames].map(([id, name]) =>
    [id, {name, reached: 0, advanced: 0, stopped: 0}]));
  let started = 0, completed = 0;
  for (const {id, visit, completed: done, draft} of state.questionnaire_statuses) {
    if (!members.has(id) || !(draft || done)) continue;
    started++;
    if (done) completed++;
    for (const [screen, advanced] of Object.entries(visit?.screens || {})) {
      const row = rows.get(screen);
      if (!row) continue;
      row.reached++;
      if (visit.interrupted && visit.last === screen) row.stopped++;
      else if (advanced) row.advanced++;
    }
  }
  const mainRoute = new Set(qRoute({nutrition_flow: 'garage', garage_scenes: true}).map(screen => screen.id));
  const visible = [...rows].filter(([id, row]) => mainRoute.has(id) || row.reached).map(([, row]) => row);
  const peak = Math.max(...visible.map(row => row.stopped));
  const percent = (n, base) => base ? 100 * n / base : 0;
  const metric = (n, base) => `<strong>${n}</strong> <span class="muted">${percent(n, base).toLocaleString('ru-RU', {maximumFractionDigits: 1})}%</span>`;
  return card('Воронка анкеты', `<div class="q-funnel">
    <div class="q-funnel-head">
      <span>Начали <b>${started}</b> из ${members.size} · Отправили ${metric(completed, started)}</span>
      <button class="btn-secondary" type="button" onclick="act('state')">Обновить</button>
    </div>
    <p class="small muted">Дошли — доля от начавших. Переходы и прерывания — от открывших экран. На последнем шаге переход означает отправку анкеты.</p>
    <p class="small muted">Прерывание учитывается на последнем экране после 30 минут без активности. При возврате оно снимается. Для старых анкет известен только сохраненный экран.</p>
    <div class="q-funnel-scroll" tabindex="0" role="region" aria-label="Статистика по экранам">
      <table><thead><tr><th>Экран</th><th>Дошли</th><th>Перешли дальше</th><th>Прервали</th></tr></thead>
      <tbody>${visible.map(row => `<tr>
        <th scope="row">${esc(row.name)}<div class="q-funnel-bar"><i style="width:${percent(row.reached, started)}%"></i></div></th>
        <td>${metric(row.reached, started)}</td>
        <td>${metric(row.advanced, row.reached)}</td>
        <td>${metric(row.stopped, row.reached)}${peak && row.stopped === peak ? '<small>Макс. отток</small>' : ''}</td>
      </tr>`).join('')}</tbody></table>
    </div>
  </div>`);
}

async function resetQuestionnaires(){if(!confirm('Удалить все старые ответы и распределение? Учетные записи сохранятся.'))return;let c=prompt('Для подтверждения введите СБРОСИТЬ');if(c==='СБРОСИТЬ')await act('questionnaire_reset',{confirm:c})}
function pendingTeamAssignments(teams, users) {
  const submitted = new Set(state.questionnaire_statuses.filter(s => s.completed).map(s => s.id));
  const pending = users.filter(u => submitted.has(u.id) && !u.team);
  if (!pending.length) return '';
  return card('Анкеты без команды', pending.map(user => `
    <form class="form" data-api="questionnaire_add_member">
      <input type="hidden" name="id" value="${esc(user.id)}">
      <label>${esc(user.name)}
        <select class="field-input" name="team_id" required>
          <option value="">Выберите команду</option>
          ${teams.map(t => `<option value="${t.team_id}">${esc(state.team_names[t.team_id-1])} (${t.member_ids.length})</option>`).join('')}
        </select>
      </label>
      <button class="btn-primary">Добавить в команду</button>
    </form>`).join(''));
}

function distributionAdmin() {
  const d = state.distribution || {}, teams = d.teams || [], users = adminMembers();
  const ids = new Set(users.map(u=>u.id));
  const filled = state.questionnaire_statuses.filter(x=>ids.has(x.id) && x.completed).length;
  const bgpTeamCount = teams.length || 10;
  return (d.status==='approved'?pendingTeamAssignments(teams,users):'')+card('Распределение по командам',`<div class="cards">${[
  ['Участники','♧',users.length],
  ['Анкеты','▤',filled],
  ['Без анкеты','○',users.length-filled],
  ['Команды','▥',teams.length],
].map(([title,icon,value])=>statCard(title,icon,`<div class="stat-value">${value}</div>`)).join('')}</div><p>Статус: <b>${d.status==='approved'?'Утверждено':d.status==='draft'?'Черновик':'Не запускалось'}</b>${d.stale?' · Анкеты изменились, нужен пересчет':''}</p><p><label for="bgp-team-count">Количество команд: </label><select id="bgp-team-count" class="field-input" style="max-width:230px" ${d.status==='approved'?'disabled':''} ><option value="2" ${bgpTeamCount===2?'selected':''}>2 команды (тест)</option><option value="10" ${bgpTeamCount===10?'selected':''}>10 команд (марафон)</option></select></p><p><button class="btn-secondary" ${d.status==='approved'?'disabled':''} onclick="assignTeams()">Распределить участников</button> <button class="btn-primary" ${d.status!=='draft'||d.stale?'disabled':''} onclick="if(confirm('Утвердить составы команд и закрыть прием новых анкет?'))act('questionnaire_finalize',{})">Утвердить команды</button> ${['draft','approved'].includes(d.status)?`<button class="btn-secondary btn-danger" onclick="if(confirm('Отменить распределение? Все участники останутся без команды. Анкеты и личный прогресс сохранятся.'))act('questionnaire_cancel',{})">Отменить распределение</button>`:''}</p>`)+card('Составы команд',`${teams.map(t=>`<div class="item"><h3>${esc(state.team_names[t.team_id-1]||'Команда '+t.team_id)} · ${t.member_ids.length} участников</h3><p class="muted">Среднее сходство: ${Math.round(t.average_goal_similarity*100)}% · С достижениями: ${t.achievements_count}</p><p class="small">Популярные цели (номера по анкете): ${['Питание','Восстановление','Движение'].map((name,i)=>name+': '+Object.keys(t.popular_goals[i]||{}).join(', ')).join(' · ')}</p>${t.member_ids.map(id=>`<div class="item flex"><button class="btn-secondary" onclick="showAnswers('${id}')">${esc(users.find(u=>u.id===id)?.name||id)}</button><span class="small muted">${['nutrition','movement','recovery'].map(k=>({nutrition:'Питание',movement:'Движение',recovery:'Восстановление'}[k])+': '+(users.find(u=>u.id===id)?.goals?.[k]||[]).join(', ')).join(' · ')}</span>${d.status==='draft'?`<select class="field-input" style="max-width:160px" onchange="moveMember('${id}',this.value)">${Array.from({length:teams.length},(_,i)=>`<option value="${i+1}" ${i+1===t.team_id?'selected':''}>${esc(state.team_names[i]||'Команда '+(i+1))}</option>`).join('')}</select>`:''}</div>`).join('')}</div>`).join('')||'<p class="muted">Запустите распределение после заполнения анкет.</p>'}`)+card('Проверка качества',`<div class="scroll"><table class="admin-table"><tr><th>Команда</th><th>Участников</th><th>Сходство</th><th>С достижениями</th></tr>${teams.map(t=>`<tr><td>${esc(state.team_names[t.team_id-1]||t.team_id)}</td><td>${t.member_ids.length}</td><td>${Math.round(t.average_goal_similarity*100)}%</td><td>${t.achievements_count}</td></tr>`).join('')}</table></div>`)}

function qReportRows(answers) {
  return qKeys.map((season, index) => {
    const goalId = answers.goals?.[season]?.[0];
    const route = answers.habit_route?.[season];
    const legacy = answers.personal_habit_labels?.[season] || [];
    const labels = route ? qHabitLabels(answers, season) : [];
    const valid = route && !qHabitError(answers, season);
    const customRole = labels.find(habit => habit.id === 'custom');
    return {
      season: qStages[index],
      goal: qHabitGoal(answers, season) || questionnaireGoals[season]?.[goalId - 1] || String(goalId || ''),
      primary: route?.primary_habit?.label || labels.find(habit => habit.main)?.label || legacy[0] || '',
      additional: (route ? (route.additional_habits || labels.filter(habit => !habit.main && habit.id !== 'no-tracker')).map(habit => habit.label) : legacy.slice(1)).join(' · '),
      custom: customRole ? route.custom : '',
      customRole: customRole ? (customRole.main ? 'Основная' : 'Дополнительная') : '',
      intensity: valid && !route.goal.endsWith('satisfied') ? qHabitModes[route.ids.length][0] : '',
      tracker: valid ? (route.ids.includes('no-tracker') ? 'Нет' : 'Да') : '',
      level: answers.starting_levels?.[season],
    };
  });
}
async function showAnswers(id) {
  try {
    const result = await api('questionnaire_answers', {id});
    if (!result.answers) return alert('Анкета отсутствует');
    const rows = qReportRows(result.answers);
    const fields = [['Цель','goal'],['Основная привычка','primary'],['Дополнительные привычки','additional'],
      ['Собственная привычка','custom'],['Роль собственной привычки','customRole'],['Интенсивность','intensity'],
      ['Использование трекера','tracker']];
    const sections = rows.map(row => [row.season, ...fields.filter(([,key]) => row[key])
      .map(([label,key]) => label + ' — ' + row[key])].join('\n'));
    const willingness = qExpert.find(([id]) => id === result.answers.expert_willingness);
    if (willingness) {
      const topics = (result.answers.achievement_categories || []).map(key => qStages[qKeys.indexOf(key)]);
      sections.push(['Готовность быть экспертом', willingness[1], topics.join(', ')].filter(Boolean).join('\n'));
    }
    if (result.answers.achievement_description) sections.push('Опыт и достижения\n' + result.answers.achievement_description);
    const status = result.completed ? 'Завершено' : 'В процессе';
    readPages('Ответы участника · ' + status, sections.join('\n\n'), JSON.stringify(result.answers,null,2));
  } catch (error) {
    alert(error.message);
  }
}
async function exportAnswers() {
  const levels = {never:'Никогда',rarely:'Редко',sometimes:'Иногда',often:'Часто'};
  const expert = {yes:'Да',no:'Нет',depends:'Зависит от условий'};
  const rows = [['ID участника','Имя','Сезон','Выбранная цель','Исходный уровень','Достижения','Описание достижений','Готовность быть экспертом',
    'Статус заполнения','Основная привычка','Дополнительные привычки','Собственная привычка','Роль собственной привычки','Режим участия','Использование трекера']];
  try {
    for (const user of state.questionnaire_statuses.filter(item => item.completed && item.id !== 'admin')) {
      const {answers = {}} = await api('questionnaire_answers',{id:user.id});
      const achievements = (answers.achievement_categories || []).map(key => qStages[qKeys.indexOf(key)] || key).join(', ');
      for (const row of qReportRows(answers)) {
        rows.push([user.id,answers.name || '',row.season,row.goal,levels[row.level] || '',achievements,
          answers.achievement_description || '',expert[answers.expert_willingness] || '','Завершено',
          row.primary,row.additional,row.custom,row.customRole,row.intensity,row.tracker]);
      }
    }
    downloadCsv(rows, 'bgp_ankety.csv');
  } catch (error) {
    alert(error.message);
  }
}

function downloadCsv(rows, filename) {
    const csv = '\ufeff' + rows.map(row => row.map(value => {
      const cell = String(value);
      const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(cell) ? "'" + cell : cell;
      return '"' + safe.replace(/"/g,'""') + '"';
    }).join(';')).join('\r\n');
    downloadBlob(new Blob([csv],{type:'text/csv;charset=utf-8'}), filename);
}
function downloadBlob(blob, filename) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
}
function moveMember(id,team_id){if(!confirm('Переместить участника?')){render();return}act('questionnaire_move',{id,team_id:+team_id})}


let habitWeek = null;
let savingHabit = false;

const homeSeasonKeys = {nutrition: 1, movement: 2, recovery: 3};
const homeDateLabel = new Intl.DateTimeFormat('ru-RU', {day: 'numeric', month: 'short', timeZone: 'UTC'});
const homeWeekday = new Intl.DateTimeFormat('ru-RU', {weekday: 'short', timeZone: 'UTC'});

function homeDate(day, offset = 0) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
}

function homeDay(date) {
  return date.toISOString().slice(0, 10);
}

function showHabitWeek(day, direction) {
  if (savingHabit) return;
  habitWeek = day;
  render();
  const nav = $('.home-week-nav');
  const button = nav.querySelector(`[data-direction="${direction}"]:not(:disabled)`) ||
    nav.querySelector('button:not(:disabled)');
  button?.focus({preventScroll: true});
}

function preparationProgress() {
  // Submitting the questionnaire also saves the season route.
  const {completed, plan_habits} = state.questionnaire;
  const planned = preparationDone('goal');
  const hasActions = !plan_habits || Object.values(plan_habits).some(items => items.length);
  const steps = [
    {done: completed, title: 'Анкета заполнена'},
    {done: completed, title: 'Маршрут составлен'},
    {done: planned, title: hasActions
      ? (planned ? 'Ежедневные действия настроены' : 'Настроить ежедневные действия')
      : (planned ? 'План подтвержден' : 'Подтвердить план')}
  ];
  const count = steps.filter(step => step.done).length;
  return {steps, hasActions, label: count + ' из ' + steps.length, count, total: steps.length, ready: count === steps.length};
}

function preparationDone(key) {
  const {preparation} = state.questionnaire;
  return key === 'expert' ? Boolean(state.expert_application) : Boolean(preparation?.[key]);
}

function preparationStart() {
  const {season_start_date: start, today} = state;
  if (['break','finished'].includes(state.marathon?.phase)) return `<strong>${seasonStatus()}</strong>`;
  if (!start) return '<strong>Дата старта уточняется</strong>';
  const date = homeDate(start);
  const days = (date - homeDate(today)) / 86400000;
  const unit = {one: 'день', few: 'дня', many: 'дней'}[new Intl.PluralRules('ru').select(days)];
  const label = days < 0 ? 'Сезон стартовал' : days === 0 ? 'Старт сегодня'
    : days === 1 ? 'Старт завтра' : `До старта ${days} ${unit}`;
  const formatted = date.toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  });
  return `<strong>${label}</strong><time datetime="${esc(start)}">${formatted}</time>`;
}

const planPencil = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
  <path d="M4 20l1-5L17 3q2-2 4 2l-1 2L9 19zM14 6l4 4"/>
</svg>`;

function actionEditDeadline(key) {
  if (key === 'nutrition') return 'закрытия сбора анкет или начала сезона';
  const start = state.marathon?.items?.[key]?.start;
  if (!start) return 'начала сезона';
  const zone = state.marathon.timezone;
  const label = zone === 'Europe/Moscow' ? 'мск' : zone;
  const date = homeDate(start).toLocaleDateString('ru-RU', {day:'numeric', month:'long', timeZone:'UTC'});
  const deadline = '00:00 ' + date + (label ? ' (' + label + ')' : '');
  return `<time datetime="${esc(start)}T00:00" title="${esc(deadline)}" aria-label="${esc(deadline)}">${date}</time>`;
}

function routeIcon(key) {
  const paths = {
    nutrition: 'M2 12h20a10 10 0 0 1-20 0ZM5 12a4 4 0 0 1 5-6 4 4 0 0 1 5-2c3-4 9-1 6 3a4 4 0 0 1-2 5M9 10l1-4m4 6 3-4M7 22h10',
    movement: 'M5 8H2v8h3m14-8h3v8h-3M5 5h4v14H5zM15 5h4v14h-4zM9 10h6m-6 4h6',
    recovery: 'M12 2a10 10 0 1 0 10 14A11 11 0 0 1 12 2Z'
  };
  return `<svg class="route-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
}

async function toggleMaintenance(button) {
  const table = button.closest('.prep-route');
  const row = button.closest('tr');
  const cell = button.closest('td').cellIndex;
  const {me, questionnaire} = state;
  const controls = table.querySelectorAll('button');
  controls.forEach(control => control.disabled = true);
  try {
    const result = await api('preparation_confirm', {
      owner:me.id, generation:questionnaire.draft_generation, task:'maintenance',
      origin:row.dataset.origin, habit:button.dataset.habit, season:qKeys[cell - 1],
      enabled:button.classList.contains('is-off')
    });
    if (state.me?.id !== me.id) return;
    state = result;
    if (!table.isConnected) return;
    const index = row.rowIndex;
    const template = document.createElement('template');
    template.innerHTML = preparationRoute(state.questionnaire.answers);
    const updated = template.content.querySelector('.prep-route');
    table.replaceWith(updated);
    updated.rows[index]?.cells[cell]?.querySelector('button')?.focus({preventScroll:true});
  } catch (error) {
    controls.forEach(control => control.disabled = false);
    alert(error.message);
  }
}

function preparationRoute(answers) {
  const dates = new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'short', timeZone:'UTC'});
  const habitTitle = text => text.trimEnd().replace(/\.$/, '');
  const habits = [];
  const seasons = qReportRows(answers).map(({season, primary, additional, tracker}, index) => {
    const key = qKeys[index];
    const items = state.questionnaire.plan_habits?.[key] || [];
    const main = tracker === 'Нет' ? '' : primary || answers.daily_actions?.[key] || items[0]?.name;
    const habit = main ? readable(habitTitle(main), season + ' · Основная привычка', 38)
      : tracker === 'Нет' ? 'Без трекера' : 'Привычка не выбрана';
    const locked = state.questionnaire.locked_seasons?.includes(key);
    function addHabit(content, active = true, id, label, primary = false) {
      habits.push({key, index, content, active, id, label, primary});
    }
    items.forEach(({id, name, scored}, position) => {
      const action = state.questionnaire.plan?.[key]?.[id]?.action;
      const status = locked ? 'Посмотреть план' : action ? 'Изменить действие' : 'Действие не выбрано';
      const primary = scored ?? position === 0;
      const label = [season, action || name, status].join(' · ');
      const pick = `<button type="button" class="prep-link prep-pick${action ? ' prep-saved' : ''}"
        onclick="showPreparationGoals('${key}', ${position})"
        aria-label="${esc(label)}">${action ? `<span>${esc(action)}</span>${locked ? '' : planPencil}` : status}</button>`;
      const direction = position ? readable(habitTitle(name), season + ' · Привычка', 38) : habit;
      addHabit(action ? pick : `<span>${direction} · </span>${pick}`, true, id, action || name, primary);
    });
    if (!items.length) addHabit(habit, !!main, undefined, main, !!main);
    if (items.length < 2 && additional) {
      for (const name of additional.split(' · ')) {
        addHabit(readable(habitTitle(name), season + ' · Привычка', 38));
      }
    }
    const {start, end} = state.marathon?.items?.[key] || {};
    let range = `Дни ${index * 21 + 1}–${(index + 1) * 21}`;
    if (start) {
      const first = homeDate(start);
      const last = end ? homeDate(end) : homeDate(start, 20);
      range = first.getUTCMonth() === last.getUTCMonth() ? dates.formatRange(first, last)
        : `${dates.format(first)} – ${dates.format(last)}`;
    }
    return {key, season, range, locked, tracking:tracker !== 'Нет'};
  });
  function included(h, i) {
    return h.active && i >= h.index && seasons[i].tracking &&
      !state.questionnaire.excluded_maintenance?.[h.key]?.[h.id]?.[seasons[i].key];
  }
  function phase(h, i) {
    const {tracking, locked, season} = seasons[i];
    if (!h.active || i < h.index || !tracking) return '–';
    if (i === h.index) return '<span class="prep-learn">Освоение</span>';
    const on = included(h, i);
    if (locked || !h.id) return on ? '<span class="prep-keep">Поддержание</span>' : '–';
    const title = on ? 'Отключить поддержание' : 'Вернуть поддержание';
    return `<button type="button" class="prep-keep${on ? '' : ' is-off'}" data-habit="${esc(h.id)}"
      title="${title}" aria-label="${esc([title, h.label, season].join(' · '))}"
      onclick="toggleMaintenance(this)">${on ? 'Поддержание' : 'Вернуть'}<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M2 8h12M8 2v12"/></svg></button>`;
  }
  return `<div class="prep-scroll" role="region" aria-labelledby="prep-route-title" tabindex="0">
    <table class="prep-route" aria-label="Привычки по сезонам">
      <thead><tr><th scope="col" aria-label="Регулярные действия">
        <h2 id="prep-route-title">Мой маршрут регулярных действий</h2>
        <span>63 дня · 3 сезона</span>
      </th>
        ${seasons.map(({key, season, range}, i) => `<th scope="col" class="prep-season">
          ${routeIcon(key)}<small>Сезон ${i + 1}</small><strong>${season}</strong>${range}
        </th>`).join('')}
      </tr></thead>
      ${seasons.map(({key, season}, index) => `<tbody>
        <tr class="prep-group"><th scope="rowgroup" colspan="${seasons.length + 1}">
          <div><span>${routeIcon(key)}${index + 1} сезон · ${season}</span></div>
        </th></tr>
        ${habits.filter(h => h.key === key).map(h => `<tr data-origin="${key}">
          <th scope="row" class="prep-setting">
            <div class="prep-setting-line">
              <div>${h.content}</div>
              ${h.active && h.primary ? '<span class="prep-role">идет в зачет</span>' : ''}
            </div>
          </th>
          ${seasons.map((_, i) => `<td>${phase(h, i)}</td>`).join('')}
        </tr>`).join('')}
      </tbody>`).join('')}
      <tfoot>
        <tr><th scope="row">Всего привычек</th>${seasons.map((_, i) =>
          `<td><strong>${habits.filter(h => included(h, i)).length}</strong></td>`).join('')}</tr>
        <tr><th scope="row">Можно изменить до</th>${seasons.map(({key, locked}) =>
          `<td>${locked ? 'Срок истек' : actionEditDeadline(key)}</td>`).join('')}</tr>
      </tfoot>
    </table>
  </div>`;
}

function preparationPage() {
  const {answers = {}, can_edit: editable} = state.questionnaire;
  const {steps, hasActions, count, total, label, ready} = preparationProgress();
  const teamsApproved = state.distribution?.status === 'approved';
  const teamStatus = teamsApproved ? 'Распределение завершено. Если команда еще не появилась, организаторы помогут уточнить состав.'
    : `<span class="prep-team-step">
        <svg aria-hidden="true" viewBox="0 0 32 32">
          <circle cx="16" cy="11" r="4.5"/><path d="M8 24a8 8 0 0 1 16 0"/>
          <circle cx="6.5" cy="14" r="2.7"/><circle cx="25.5" cy="14" r="2.7"/>
          <path d="M1 24a6 6 0 0 1 8-5.7M31 24a6 6 0 0 0-8-5.7"/>
        </svg>
        <span>${state.distribution?.status === 'draft'
          ? '<strong>Организаторы проверяют</strong> составы команд.'
          : '<strong>Команды формируются</strong> с учётом целей и интересов участников.'}</span>
      </span>
      <span class="prep-team-step">
        <svg aria-hidden="true" viewBox="0 0 32 32">
          <rect x="5" y="6" width="22" height="21" rx="4"/>
          <path d="M11 4v4m10-4v4M5 12h22m-14 7 2.5 2.5 4-4.5"/>
        </svg>
        <span><strong>После распределения</strong> здесь появится твоя команда.</span>
      </span>`;
  const applied = preparationDone('expert');
  function tile(key, title, action, status) {
    return `<button type="button" class="prep-tile prep-tile-${key}${preparationDone(key) ? ' is-done' : ''}" onclick="${action}()">
      <strong>${title}</strong><span>${status}</span><b aria-hidden="true">→</b>
    </button>`;
  }
  const waiting = !state.season_start_date || state.season_start_date > state.today;
  const next = ready ? (waiting ? 'Все готово к старту!' : 'План сохранен')
    : hasActions ? 'Остался 1 шаг до готовности!' : 'Подтверди маршрут без трекера';
  const description = ready
    ? (waiting ? 'Ты завершил все обязательные шаги. В ожидании старта предлагаем ознакомиться с правилами участия или заполнить анкету эксперта.' : 'Подготовка завершена.')
    : hasActions ? 'Направления на 63 дня уже выбраны. Теперь определи, какие действия будешь выполнять и отмечать каждый день.'
    : 'Открой план и нажми «Готово». Ежедневные отметки не нужны.';
  return `<div class="prep">
  <section class="prep-heading" aria-labelledby="prep-title">
    <div class="prep-next">
      <div class="prep-summary" role="status">
        <span>Подготовка к старту</span><strong><b>${label}</b> шагов</strong>
        <progress aria-label="Выполнено шагов" aria-valuetext="${label}. ${steps.filter(step => step.done).map(step => step.title).join('. ')}" value="${count}" max="${total}"></progress>
      </div>
      <h1 id="prep-title">${next}</h1>
      <p>${description}</p>
      ${ready ? '<button class="prep-link" onclick="showPreparationGoals()">Открыть план действий →</button>' : `<button class="prep-action" onclick="showPreparationGoals()">${hasActions ? 'Настроить ежедневные действия' : 'Открыть план'} →</button>`}
      ${!ready && hasActions ? '<small>После этого твоя подготовка к программе будет завершена.</small>' : ''}
    </div>
    <div class="prep-start-date">${preparationStart()}</div>
  </section>
  <section aria-labelledby="prep-route-title">
    ${preparationRoute(answers)}
    <div class="prep-survey">
      ${editable ? `<a href="${questionnaireEditPath}">Изменить маршрут</a>` : 'Срок редактирования анкеты истек.'}
    </div>
  </section>
  <section class="prep-team" aria-labelledby="prep-team-title">
    <h2 id="prep-team-title">Моя команда</h2>
    ${teamRevealPending() ? `<button type="button" class="prep-link prep-reveal" onclick="go('pit-stop')">Узнать, в какой я команде</button>` : `
    <p class="prep-status" role="status">${teamStatus}</p>
    ${teamsApproved ? '<a class="prep-link" href="mailto:ekaterina.solovyeva@bgplaw.com?subject=Будь%20в%20форме%20—%20распределение%20по%20командам">Связаться с организаторами →</a>' : ''}
    `}
  </section>
  <section class="prep-info" aria-labelledby="prep-info-title">
    <h2 id="prep-info-title">Узнать больше</h2>
    <div class="prep-grid">
      ${tile('rules', 'Как всё устроено', 'showPreparationRules', preparationDone('rules') ? 'Изучено' : 'Подробнее')}
      ${tile('expert', 'Стать экспертом', 'showPreparationExpert', applied ? 'Заявка подана' : 'Подать заявку')}
    </div>
  </section>
  </div>`;
}

function preparationDialog(task, title, body, label) {
  if (preparationDone(task)) return showModal(title, body);
  const {draft_generation: generation} = state.questionnaire;
  const owner = state.me.id;
  const dialog = showModal(title, body + `<p role="alert"></p><button type="button" class="btn-primary prep-confirm">${label}</button>`, 'Назад');
  const button = dialog.querySelector('.prep-confirm');
  button.onclick = async () => {
    button.disabled = true;
    try {
      state = await api('preparation_confirm', {owner, generation, task});
      dialog.close();
      render();
    } catch (error) {
      dialog.querySelector('[role=alert]').textContent = error.message;
      button.disabled = false;
    }
  };
}

function planIcon(key, position) {
  const paths = {
    nutrition: [
      'M4 3v6a4 4 0 0 0 8 0V3M8 3v18M4 8h8M20 21V3c-4 0-5 5-5 11h5',
      'M2 11h20a10 9 0 0 1-20 0ZM8 21h8M8 8c2-2-2-3 0-5M12 8c2-2-2-3 0-5M16 8c2-2-2-3 0-5',
      'M5 18C0 6 11 5 21 3c-1 12-5 19-16 15ZM3 21Q8 13 16 9'
    ],
    movement: ['M2 12h5l3-9 4 18 3-9h5'],
    recovery: ['M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z']
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[key][position] || paths[key][0]}"/></svg>`;
}

function showPreparationGoals(seasonKey, position = 0) {
  const {answers, plan_habits, plan, locked_seasons = [], draft_generation: generation} = state.questionnaire;
  const owner = state.me.id;
  const seasons = qKeys.filter(key => plan_habits?.[key]?.length);
  const current = seasonKey || seasons[0];
  const next = seasons[seasons.indexOf(current) + 1];
  const sections = qReportRows(answers).map(({season, goal}, index) => {
    const key = qKeys[index];
    if (!current) return `<p class="plan-empty">${season} · ${esc(goal)} · Без трекера</p>`;
    if (key !== current) return '';
    const locked = locked_seasons.includes(key);
    const options = Object.values(qHabitCatalog[key] || {}).flat();
    const cards = (plan_habits?.[key] || []).map(({id, name, scored}, position) => {
      const saved = plan?.[key]?.[id];
      const previous = saved && [saved.action, saved.amount, saved.when].filter(Boolean).join(' · ');
      const suggestions = options.find(h => 'personal-' + h.id === id)?.actions || [];
      const group = 'choice-' + key + '-' + position;
      const selected = previous ? suggestions.indexOf(previous) : suggestions.length ? 0 : -1;
      const custom = selected < 0 ? previous || name : '';
      const choice = (value, text, isCustom) => `<div class="plan-choice">
        <input type="radio" name="${group}" id="${group}-${value}" value="${value}" ${value === selected ? 'checked' : ''}
          aria-label="${isCustom ? 'Свой вариант' : esc(text)}">
        <div>${isCustom ? `<label for="${group}-${value}">Свой вариант</label>` : ''}
          <textarea rows="1" maxlength="266" aria-label="${isCustom ? 'Свое действие' : 'Изменить вариант ' + (value + 1)}"
            ${isCustom ? `aria-describedby="${group}-hint"` : ''}
            placeholder="${isCustom ? 'Например, гулять 15 минут после обеда' : 'Напиши свое действие…'}">${esc(text)}</textarea>
          ${isCustom ? `<small id="${group}-hint">Укажи, как часто или в какой момент дня будешь это делать.</small>` : ''}
        </div></div>`;
      return `<fieldset data-season="${key}" data-id="${esc(id)}" ${locked ? 'disabled' : ''} aria-labelledby="${group}-title">
        <div class="plan-tab"><b>${season}</b> · Сезон ${index + 1}${plan_habits[key].length > 1 ? scored === false ? ' · Дополнительная' : ' · Основная' : ''}</div>
        <div class="plan-body">
          <h3 id="${group}-title">${planIcon(key, position)}${esc(name.replace(/\.$/, ''))}</h3>
          ${locked ? '' : `<button type="button" class="plan-edit" aria-label="Изменить выбранное действие">${planPencil}</button>`}
          <div class="plan-options">
            ${locked ? '' : `
              <strong>Что именно ты будешь делать каждый день?</strong>
              ${suggestions.map((text, i) => choice(i, text, false)).join('')}
              ${choice(-1, custom, true)}
              <div class="plan-save">
                <button type="button">Сохранить ответ</button>
                <span role="status"></span>
              </div>`}
            <output ${locked ? '' : 'class="race-sr-only"'}>${esc(previous || name)}</output>
          </div>
        </div>
      </fieldset>`;
    }).join('');
    return `<div class="plan-season">${cards}</div>`;
  }).join('');
  const readOnly = locked_seasons.includes(current);
  const dialog = showModal(readOnly ? 'Мои ежедневные <em>действия</em>' : 'Настрой свои ежедневные <em>действия</em>', `
    <p class="plan-intro">${readOnly
      ? (current === 'nutrition' && state.questionnaire.globally_closed
        ? 'Сбор анкет завершён. Действия первого сезона изменить нельзя.'
        : 'Сезон уже начался. Изменить действия нельзя.')
      : 'Для каждой привычки выбери действие на каждый день или напиши своё.'}</p>
    <div class="plan-tips">
      <details class="plan-tip">
        <summary>Как сформулировать действие?</summary>
        <p>Напиши, что и сколько будешь делать. Укажи, как часто или в какой момент дня. Например, «Гулять 15 минут после обеда».</p>
        <p>Менять действия можно до начала соответствующего сезона. Для первого сезона редактирование также закрывается при завершении сбора анкет.</p>
      </details>
      <button type="button" aria-haspopup="dialog">А если я хочу выполнять действие не каждый день?</button>
    </div>
    <dialog class="plan-schedule" aria-label="График действий и отдыха">
      <button type="button" aria-label="Закрыть подсказку">×</button>
      <img loading="lazy" src="${basePath}assets/plan-schedule.png"
        alt="Выбирай удобный график, даже раз в неделю. Например, выполняй действие в понедельник, среду и пятницу, а в остальные дни восстанавливайся. Отдых — тоже прогресс.">
    </dialog>
    <form class="habit-plan">
      <div class="plan-grid">${sections}</div>
      ${next && current === 'nutrition' && !locked_seasons.includes(current) ? `<div class="plan-note">
        <strong>Для старта достаточно настроить первый сезон</strong>
        <span>Действия для следующих сезонов можно выбрать позже в личном кабинете.</span>
      </div>` : ''}
      <p role="alert"></p>
      <div class="plan-footer">
        ${next ? `<button class="btn-primary" value="next">${current === 'nutrition' && seasons.length === 3 ? 'Настроить остальные сезоны' : 'Настроить сезон «' + qStages[qKeys.indexOf(next)] + '»'}</button>` : ''}
        <button class="${next ? 'plan-home' : 'btn-primary'}" value="home">${next ? 'Перейти на главную' : current ? 'Сохранить и перейти на главную' : 'Готово'}</button>
      </div>
    </form>`, '×', 'plan-dialog');
  dialog.querySelector(':scope > form[method="dialog"] button').setAttribute('aria-label', 'Закрыть');
  const schedule = dialog.querySelector('.plan-schedule');
  dialog.querySelector('.plan-tips > button').onclick = () => schedule.showModal();
  schedule.onclick = event => {
    if (event.target === schedule || event.target.matches('button')) schedule.close();
  };
  const form = dialog.querySelector('.habit-plan');
  const buttons = form.querySelectorAll('.plan-footer button');
  const cards = [...form.querySelectorAll('fieldset:not(:disabled)')];
  const saveButtons = form.querySelectorAll('.plan-save button, .plan-footer button');
  let saving = false;
  const read = card => ({action: card.querySelector('.plan-choice:has(:checked) textarea').value.trim()});
  for (const card of cards) {
    const {season, id} = card.dataset;
    const save = card.querySelector('.plan-save button');
    const status = card.querySelector('[role=status]');
    let saved = plan?.[season]?.[id] ? read(card).action : null;
    const update = event => {
      if (event?.target.matches('textarea')) {
        const radio = event.target.closest('.plan-choice').querySelector('input');
        radio.checked = true;
        if (radio.value !== '-1') radio.setAttribute('aria-label', event.target.value || 'Вариант действия');
      }
      for (const field of card.querySelectorAll('textarea')) {
        const active = field.closest('.plan-choice').querySelector('input').checked;
        field.setCustomValidity(active && !field.value.trim() ? 'Укажи действие для этой привычки.' : '');
        if (!CSS.supports('field-sizing', 'content') && field.getClientRects().length) {
          field.style.height = 'auto';
          field.style.height = field.scrollHeight + 2 + 'px';
        }
      }
      const {action} = read(card);
      card.querySelector('output').textContent = action;
      save.hidden = action === saved;
      status.textContent = save.hidden ? '✓ Ответ сохранён' : 'Ответ не сохранён';
    };
    save.onclick = async () => {
      if (saving || !card.querySelector('.plan-choice:has(:checked) textarea').reportValidity()) return;
      const entry = read(card);
      saving = true;
      saveButtons.forEach(button => button.disabled = true);
      card.disabled = true;
      status.textContent = 'Сохраняем…';
      try {
        state = await api('preparation_confirm', {owner, generation, task:'goal', single:true, plan:{[season]:{[id]:entry}}});
        saved = entry.action;
        update();
        render();
      } catch (error) {
        status.textContent = 'Не удалось сохранить ответ. ' + (error.status ? error.message : 'Попробуй ещё раз.');
      } finally {
        card.disabled = false;
        saving = false;
        saveButtons.forEach(button => button.disabled = false);
      }
    };
    card.querySelector('.plan-edit').onclick = () => {
      const field = card.querySelector('.plan-choice:has(:checked) textarea');
      field.focus();
      field.select();
    };
    card.onclick = event => {
      const row = event.target.closest('.plan-choice');
      if (row && !event.target.matches('input,label')) row.querySelector('input').click();
    };
    card.oninput = update;
    update();
  }
  if (seasonKey) {
    const target = [...form.querySelectorAll('fieldset')].filter(card => card.dataset.season === seasonKey)[position];
    target?.scrollIntoView({block: 'start'});
    if (target && plan?.[seasonKey]?.[target.dataset.id]?.action) target.querySelector('.plan-edit')?.click();
    else target?.querySelector('input:checked')?.focus({preventScroll: true});
  }
  if (current && !cards.length && !next) buttons[0].textContent = 'Перейти на главную';
  form.onsubmit = async event => {
    event.preventDefault();
    if (saving) return;
    const advance = event.submitter?.value === 'next';
    const updates = {};
    for (const card of cards) {
      const {season,id} = card.dataset;
      (updates[season] ??= {})[id] = read(card);
    }
    saveButtons.forEach(button => button.disabled = true);
    try {
      if (cards.length || !seasons.length || seasons.every(key => locked_seasons.includes(key))) {
        state = await api('preparation_confirm', {owner, generation, task:'goal', plan:updates});
      }
      const open = dialog.open;
      dialog.close();
      if (!open || advance) render();
      else go('home');
      if (open && advance) showPreparationGoals(next);
    } catch (error) {
      form.querySelector('[role=alert]').textContent = error.message;
      saveButtons.forEach(button => button.disabled = false);
    }
  };
}

function showPreparationRules() {
  const missed = [4, 9, 13, 18, 20];
  const days = Array.from({length: 21}, (_, i) =>
    `<span class="${missed.includes(i + 1) ? 'missed' : ''}">${i + 1}</span>`).join('');
  preparationDialog('rules', 'Как всё устроено', `<div class="game-rules">
    <p tabindex="-1" autofocus>«Будь в форме» — это <b>63 дня</b> работы над привычками вместе с коллегами. Ты выбираешь цели и темп, а каждый день отмечаешь результат.</p>
    <details open>
      <summary><span>01</span>Как устроена программа?</summary>
      <p>Программа состоит из <b>3 сезонов по 21 дню</b>. В каждом сезоне ты осваиваешь новые привычки и закрепляешь предыдущие.</p>
      <ol class="rules-seasons">
        <li><span>1–21</span><div><b>Питание</b>Выбери, что хочешь изменить в своем рационе.</div></li>
        <li><span>22–42</span><div><b>Движение</b>Сохраняй привычки в питании.</div></li>
        <li><span>43–63</span><div><b>Восстановление</b>Продолжай следить за питанием и двигаться.</div></li>
      </ol>
    </details>
    <details>
      <summary><span>02</span>Сколько привычек можно выбрать на сезон?</summary>
      <ul>
        <li>Легкий старт — 1 привычка.</li>
        <li>Уверенный темп — 2 привычки.</li>
        <li>Спортивный режим — 3 привычки.</li>
      </ul>
      <p>В зачет идет <b>1 основная привычка</b>. Дополнительные ты отслеживаешь для себя.</p>
    </details>
    <details>
      <summary><span>03</span>Как выбрать привычку под свою цель?</summary>
      <p>Перед стартом сезона выбери ежедневное действие из списка или придумай свое. Например, для цели «больше двигаться» подойдет прогулка по 30 минут в день.</p>
      <p>В конце сезона оцени, что получилось, и подстрой привычки и нагрузку под себя.</p>
    </details>
    <details>
      <summary><span>04</span>Как отмечать результат каждый день?</summary>
      <p>В личном кабинете выбери «Выполнено», если сделал то, что запланировал, или «Не получилось», если пропустил. Обе отметки входят в статистику.</p>
      <p>В <b>18:00</b> приложение напомнит о привычках, которые ты еще не отметил.</p>
    </details>
    <details>
      <summary><span>05</span>Что делать, если я забыл поставить отметку?</summary>
      <p>В личном кабинете можно менять отметки за <b>сегодня, вчера и позавчера</b>.</p>
    </details>
    <details>
      <summary><span>06</span>Сколько дней можно пропустить за сезон?</summary>
      <p>До <b>5 дней из 21</b>. Чтобы получить шанс в розыгрыше за сезон, нужно выполнить основную привычку хотя бы в <b>75% дней</b>.</p>
      <figure class="rules-example">
        <figcaption>Пример за сезон · <b>16 из 21</b> (76,2%)</figcaption>
        <div aria-hidden="true">${days}</div>
        <p>16 успешных дней и 5 пропусков. Порог достигнут!</p>
      </figure>
      <p>Если пропустил день, продолжай на следующий.</p>
    </details>
    <details>
      <summary><span>07</span>Где следить за своим прогрессом?</summary>
      <p>В личном кабинете ты увидишь календарь, число успешных дней, процент выполнения и свои достижения.</p>
      <p>По желанию записывай в трекерах вес и количество шагов, загружай фотоотчеты и следи за изменениями.</p>
    </details>
    <details>
      <summary><span>08</span>Как я попаду в команду?</summary>
      <p>Организаторы распределяют участников по <b>10 командам</b> с учетом целей и интересов.</p>
      <p>В разделе «Команда» познакомься с коллегами и их целями, следи за общим прогрессом, делись опытом и поддерживай других.</p>
    </details>
    <details>
      <summary><span>09</span>Влияет ли место команды на мои шансы выиграть?</summary>
      <p>Нет, место команды не влияет на твои шансы выиграть главный приз. Личные и командные результаты можно посмотреть в разделе «Рейтинг».</p>
    </details>
    <details>
      <summary><span>10</span>Как стать экспертом BGP?</summary>
      <p>Заполни анкету «Стать экспертом», если хочешь поделиться опытом или увлечением. В разделе «Эксперты BGP» можно познакомиться с коллегами, которые разбираются в питании, движении и восстановлении.</p>
    </details>
    <details>
      <summary><span>11</span>Какой главный приз и кто может его выиграть?</summary>
      <p>Главный приз — <b>авиабилеты</b>. Их может выиграть любой участник «Будь в форме» независимо от уровня подготовки, физических возможностей и выбранных привычек.</p>
    </details>
    <details>
      <summary><span>12</span>Как заработать шансы на выигрыш?</summary>
      <p>За 3 сезона можно заработать <b>до 7 шансов</b>.</p>
      <ul>
        <li>Выполняй основные привычки не менее чем в 75% дней каждого зачетного периода.</li>
        <li>Участвуй в проекте как эксперт и делись опытом с коллегами.</li>
        <li>В конце программы представь коллегам свои результаты.</li>
      </ul>
      ${state.draw.finalized ? '' : '<p class="small">Организаторы еще уточнят, сколько шансов и когда начислят за каждое достижение, как подтвердить свой вклад и в каком порядке пройдет розыгрыш.</p>'}
    </details>
    <details>
      <summary><span>13</span>Почему учитываются разные достижения?</summary>
      <p>У каждого свой уровень подготовки. Чтобы заработать шансы, не обязательно ставить спортивные рекорды. Важны и регулярная работа над привычками, и помощь коллегам.</p>
    </details>
    <details>
      <summary><span>14</span>Сколько шансов у меня сейчас?</summary>
      <p class="prize-score"><strong>Твои шансы — ${state.me.chances} из 7</strong><br>
        ${state.draw.finalized ? 'Организаторы подтвердили итоговое количество шансов.' : 'Пока это предварительное число.'}</p>
    </details>
    <details>
      <summary><span>15</span>Как проходит розыгрыш главного приза?</summary>
      <p>Каждый шанс дает <b>1 билет</b> в финальном розыгрыше. Все билеты имеют одинаковую вероятность выиграть. Победитель будет один.</p>
      <p>Например, у четырех участников разное количество билетов.</p>
      ${[1, 3, 5, 7].map((count, i) => `<div class="prize-example">
        <span>Участник ${'АБВГ'[i]}</span><meter aria-label="Шансы участника ${'АБВГ'[i]}" value="${count}" max="7"></meter>
        <b>${count} из 7</b></div>`).join('')}
      <p>Участник А может выиграть даже с 1 билетом. У участника Г 7 билетов, поэтому его вероятность победы в 7 раз выше.</p>
    </details>
    <details>
      <summary><span>16</span>Как подвести итоги программы?</summary>
      <p>Сравни результаты со своими целями и реши, какие привычки хочешь сохранить.</p>
      <p>На «Открытом микрофоне» расскажи коллегам, что ты попробовал за время программы, что открыл для себя и каких результатов достиг.</p>
    </details>
  </div>`, 'Правила понятны');
}

const expertTopics = qKeys.map((key, i) => [key, qStages[i]]);
const expertFormats = [
  ['questions', 'Отвечать на вопросы коллег'],
  ['materials', 'Делиться полезными материалами'],
  ['mic', 'Выступить в формате открытого микрофона TED'],
  ['workshop', 'Провести мастер-класс'],
  ['activity', 'Организовать совместную активность'],
  ['community', 'Создать сообщество по интересам'],
  ['discuss', 'Пока не определился, готов обсудить'],
];

function expertApplicationRows() {
  const people = new Map(state.users.map(person => [String(person.id), person]));
  const entries = Object.entries(state.expert_applications || {})
    .sort(([,a], [,b]) => b.updated_at.localeCompare(a.updated_at));
  const labels = (options, values) => options.filter(([key]) => values.includes(key)).map(([,label]) => label).join(', ');
  return entries.map(([id, entry]) => {
    const person = people.get(id);
    return {...entry, id, name: person?.name || '', login: person?.login || '',
      topics: labels(expertTopics, entry.topics), formats: labels(expertFormats, entry.formats)};
  });
}

async function exportExpertApplications(button) {
  const rows = expertApplicationRows();
  if (!rows.length) return;
  button.disabled = true;
  try {
    // Load the local write-excel-file 2.3.10 bundle only on demand.
    if (!window.writeXlsxFile) await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'assets/write-excel-file/write-excel-file.min.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    const headers = ['ID участника', 'Имя', 'Логин', 'Направления', 'Опыт и достижения',
      'Форматы участия', 'Рекомендации коллег', 'Дата обновления (МСК)'];
    const header = headers.map(value => ({value, type: String, fontWeight: 'bold', color: '#FFFFFF',
      backgroundColor: '#20564E', height: 24, alignVertical: 'center'}));
    const data = rows.map(row => {
      const cells = [row.id, row.name, row.login, row.topics, row.experience, row.formats, row.recommendations]
        .map(value => ({type: String, value: String(value ?? ''), wrap: true, alignVertical: 'top'}));
      const date = new Date(row.updated_at);
      // Excel stores local clock values without a time zone.
      const moscow = new Date(date.getTime() + 3 * 3600000);
      cells.push({type: Date, value: moscow, format: 'dd.mm.yyyy hh:mm', alignVertical: 'top'});
      return cells;
    });
    const blob = await window.writeXlsxFile([header, ...data], {
      sheet: 'Анкеты экспертов', stickyRowsCount: 1, fontSize: 10,
      columns: [22, 32, 28, 26, 60, 44, 48, 28].map(width => ({width}))
    });
    downloadBlob(blob, 'bgp_experts_' + state.today + '.xlsx');
  } catch (error) {
    showModal('Не удалось выгрузить анкеты', '<p>Обнови страницу и попробуй еще раз.</p>');
  } finally {
    button.disabled = false;
  }
}

function expertApplicationsAdmin() {
  const rows = expertApplicationRows();
  if (!rows.length) return card('Анкеты экспертов', '<p class="muted">Заявок пока нет.</p>');
  return card('Анкеты экспертов', `
    <button class="btn-secondary" type="button" id="export-experts" onclick="return exportExpertApplications(this)">Скачать в Excel (.xlsx)</button>
    ` + rows.map(entry => {
    return `<details class="item expert-response">
      <summary><strong>${esc(entry.name || entry.id)}</strong> · ${entry.topics} · ${new Date(entry.updated_at).toLocaleDateString('ru-RU')}</summary>
      <p>Участник · ${esc(entry.login || entry.id)}</p>
      <b>Опыт и достижения</b><p>${esc(entry.experience)}</p>
      <b>Форматы участия</b><p>${entry.formats}</p>
      ${state.experts.some(x=>String(x.user_id)===entry.id) ? '<span class="muted">Профиль эксперта создан</span>' :
        `<button class="btn-secondary" data-id="${esc(entry.id)}" onclick="prepareExpert(this.dataset.id)">Подготовить назначение</button>`}
      <b>Рекомендации коллег</b><p>${esc(entry.recommendations || 'Нет рекомендаций')}</p>
    </details>`;
  }).join(''));
}

let expertDraftTimer;
let unsavedExpertDraft;
window.addEventListener('online', syncExpertDraft);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) syncExpertDraft();
});

function expertDraftContext() {
  const owner = state.me.id;
  const generation = state.questionnaire.draft_generation;
  const key = `keepfit:expert:${basePath}:${owner}`;
  // Editing the main questionnaire changes its revision, but only a reset starts a new round.
  const round = generation?.split(':')[0];
  const submittedAt = state.expert_application?.updated_at;
  let draft;
  try {
    const item = JSON.parse(localStorage.getItem(key));
    if (item && item.round === round && item.submittedAt === submittedAt &&
        Array.isArray(item.topics) && Array.isArray(item.formats) &&
        typeof item.experience === 'string' && typeof item.recommendations === 'string' &&
        Number.isInteger(item.step) && item.step >= 0 && item.step < 4) {
      // Older local drafts predate server sync. Prefer a server copy when available.
      if (!item.changed_at && !state.expert_draft) {
        item.changed_at = Date.now();
        localStorage.setItem(key, JSON.stringify(item));
      }
      if (item.changed_at > (state.expert_draft?.changed_at ?? 0)) draft = item;
    } else if (item) localStorage.removeItem(key);
  } catch {}
  if (unsavedExpertDraft?.key === key && unsavedExpertDraft.round === round &&
      unsavedExpertDraft.submittedAt === submittedAt &&
      unsavedExpertDraft.changed_at > (draft?.changed_at ?? state.expert_draft?.changed_at ?? 0)) {
    draft = unsavedExpertDraft;
  }
  return {owner, generation, round, submittedAt, key, draft: draft || state.expert_draft};
}

async function syncExpertDraft() {
  clearTimeout(expertDraftTimer);
  if (!state?.me || !bgpSectionsLocked() || !navigator.onLine) return;
  const {owner, generation, submittedAt, draft} = expertDraftContext();
  if (!draft || draft === state.expert_draft) return;
  const current = () => state?.me?.id === owner && state.questionnaire.draft_generation === generation &&
    state.expert_application?.updated_at === submittedAt && draft.changed_at > (state.expert_draft?.changed_at ?? 0);
  const status = document.querySelector('.expert-survey[open] [role=status]');
  try {
    const result = await api('questionnaire_expert_draft', {...draft, owner, generation}, {
      keepalive: true, signal: AbortSignal.timeout?.(8000)
    });
    if (!current()) return;
    state.expert_draft = result.expert_draft;
    if (unsavedExpertDraft === draft) unsavedExpertDraft = null;
    if (status?.dataset.version === String(draft.changed_at)) {
      status.textContent = 'Черновик сохранен на сервере. Можно продолжить на другом устройстве.';
    }
  } catch (error) {
    if (!current() || expertDraftContext().draft?.changed_at !== draft.changed_at) return;
    const retry = !error.status || error.status >= 500;
    if (retry) expertDraftTimer = setTimeout(syncExpertDraft, 15000);
    if (status?.dataset.version === String(draft.changed_at)) {
      status.textContent = retry ? 'Пока нет связи с сервером. Повторим сохранение автоматически.' : error.message;
    }
  }
}

function showPreparationExpert() {
  const {owner, generation, key, round, submittedAt, draft} = expertDraftContext();
  const saved = draft || state.expert_application || {};
  const dialog = showModal('Анкета эксперта «Будь в форме»', `
    <form class="prep-expert">
      <progress max="4" value="1" aria-label="Прогресс анкеты"></progress>
      <fieldset>
        <legend>1. В каком направлении ты готов поделиться опытом?</legend>
        <p class="muted">Можно выбрать несколько направлений.</p>
        ${qChoices(expertTopics, saved.topics, true, 'topics')}
      </fieldset>
      <fieldset hidden>
        <legend>2. Расскажи о своем увлечении, опыте и достижениях.</legend>
        <label><span>Чем ты занимаешься, как давно, каких результатов удалось достичь?</span>
          <textarea class="field-input" name="experience" rows="6" maxlength="2000" aria-required="true"
            placeholder="Достаточно нескольких предложений. Подробнее о своем опыте ты сможешь рассказать при общении с организатором проекта.">${esc(saved.experience)}</textarea>
        </label>
      </fieldset>
      <fieldset hidden>
        <legend>3. В каком формате ты готов делиться опытом?</legend>
        <p class="muted">Можно выбрать несколько форматов.</p>
        ${qChoices(expertFormats, saved.formats, true, 'formats')}
      </fieldset>
      <fieldset hidden>
        <legend>4. Кого из коллег ты мог бы порекомендовать в качестве эксперта?</legend>
        <label><span>Возможно, ты знаешь коллег с интересными увлечениями, знаниями или достижениями в области питания, движения или восстановления.</span>
          <em class="muted">Необязательный вопрос.</em>
          <textarea class="field-input" name="recommendations" rows="4" maxlength="2000">${esc(saved.recommendations)}</textarea>
        </label>
      </fieldset>
      <p class="muted small" role="status"></p>
      <p role="alert"></p>
      <div class="expert-actions"><button type="button" class="btn-secondary">Назад</button>
        <button class="btn-primary">Далее →</button></div>
    </form>`, 'Закрыть', 'expert-survey');
  const form = dialog.querySelector('.prep-expert');
  const intro = document.createElement('p');
  intro.textContent = 'У тебя есть интересное увлечение, знания или достижения в области здорового образа жизни? Поделись своим опытом с коллегами!';
  form.before(intro);
  const cancel = dialog.querySelector('form[method="dialog"] button');
  cancel.className = 'btn-secondary';
  const steps = form.querySelectorAll('fieldset');
  const back = form.querySelector('.btn-secondary');
  const next = form.querySelector('.btn-primary');
  const error = form.querySelector('[role=alert]');
  const status = form.querySelector('[role=status]');
  let version = draft?.changed_at ?? 0;
  if (draft) {
    status.dataset.version = String(version);
    status.textContent = draft === state.expert_draft ? 'Черновик восстановлен с сервера.' : 'Черновик восстановлен на этом устройстве.';
  }
  let step = draft?.step ?? 0;
  function answers() {
    const data = new FormData(form);
    return {topics: data.getAll('topics'), experience: data.get('experience'),
      formats: data.getAll('formats'), recommendations: data.get('recommendations')};
  }
  function saveDraft(values = answers()) {
    version = Math.max(Date.now(), version + 1);
    const item = {round, submittedAt, step, changed_at: version, ...values};
    const snapshot = JSON.stringify(item);
    status.dataset.version = String(version);
    clearTimeout(expertDraftTimer);
    expertDraftTimer = setTimeout(syncExpertDraft, 600);
    try {
      localStorage.setItem(key, snapshot);
      unsavedExpertDraft = null;
      status.textContent = navigator.onLine ? 'Черновик на устройстве. Сохраняем на сервере…'
        : 'Черновик на устройстве. Сохраним на сервере при подключении.';
      return snapshot;
    } catch {
      unsavedExpertDraft = {...item, key};
      status.textContent = 'Хранилище браузера недоступно. Не закрывай страницу до сохранения на сервере.';
    }
  }
  form.oninput = () => saveDraft();
  function showStep(index) {
    const changed = step !== index;
    step = index;
    if (changed) saveDraft();
    steps.forEach((field, i) => field.hidden = i !== index);
    intro.hidden = index !== 0;
    form.querySelector('progress').value = index + 1;
    error.textContent = '';
    back.hidden = !index;
    next.textContent = index === steps.length - 1 ? 'Отправить анкету' : 'Далее →';
    const legend = steps[index].querySelector('legend');
    legend.tabIndex = -1;
    legend.focus();
    dialog.scrollTop = 0;
  }
  showStep(step);
  back.onclick = () => showStep(step - 1);
  dialog.oncancel = event => {
    if (next.disabled) event.preventDefault();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const values = answers();
    const {topics, formats} = values;
    const experience = values.experience.trim();
    if (!topics.length) return error.textContent = 'Выбери хотя бы 1 направление.';
    if (step === 1 && !experience) return error.textContent = 'Расскажи о своем опыте.';
    if (step === 2 && !formats.length) return error.textContent = 'Выбери хотя бы 1 формат.';
    if (step < steps.length - 1) return showStep(step + 1);
    const snapshot = saveDraft(values);
    clearTimeout(expertDraftTimer);
    next.disabled = back.disabled = cancel.disabled = true;
    steps[step].disabled = true;
    try {
      state = await api('questionnaire_expert', {owner, generation, submittedAt, changed_at: version, ...values, experience});
    } catch (e) {
      expertDraftTimer = setTimeout(syncExpertDraft, 600);
      error.textContent = e instanceof TypeError || !navigator.onLine
        ? 'Анкета не отправлена. Проверь подключение к интернету и попробуй еще раз.' : e.message;
      steps[step].disabled = false;
      next.disabled = back.disabled = cancel.disabled = false;
      return;
    }
    unsavedExpertDraft = null;
    try {
      if (localStorage.getItem(key) === snapshot) localStorage.removeItem(key);
    } catch {}
    dialog.close();
    render();
    showModal('Спасибо, что готов поделиться своим опытом!',
      '<p>Организаторы проекта свяжутся с тобой, чтобы обсудить комфортный для тебя формат участия.</p>');
  };
}

function homePage() {
  const {me, questionnaire, today, season, season_key, season_day, successful_days, teams, habits} = state;
  if (bgpSectionsLocked() || teamRevealPending()) return preparationPage();
  const progress = questionnaire.completed && !season_day ? preparationProgress() : null;
  const rank = me.team ? teams.findIndex(team => team.name === me.team) : -1;
  const teamName = state.team_display_name || teams[rank]?.display_name || me.team;
  const scored = habits.filter(habit => habit.scored !== false).length;
  return `<div class="home-dashboard">
    <header class="home-heading">
      <div><p>Сезон ${homeSeasonKeys[season_key] || ''} · ${esc(season)}</p><h1>Мои привычки</h1></div>
      ${questionnaire.completed && me.role !== 'admin' ? '<button class="home-link" onclick="showPreparationGoals()">Мой план действий →</button>' : ''}
      <span class="home-day-badge">${seasonStatus() || (season_day ? `День ${season_day} / 21` :
        season_key === 'nutrition' && me.role !== 'admin' && questionnaire.completed
          ? (progress?.ready ? 'К старту все готово · ' + progress.label : 'Команда сформирована') : 'Сезон еще не начался')}</span>
    </header>
    ${habits.length ? `${homeWeekCard(today)}
    <section class="home-panel home-result" aria-labelledby="home-result-title">
      <div class="home-row"><h2 id="home-result-title">Мой результат</h2><strong>${successful_days} из 21</strong></div>
      <progress aria-label="Успешные дни сезона" value="${successful_days}" max="21"></progress>
      <p>${scored > 1 ? 'В зачет идут дни с выполнением зачетных привычек.' : 'В зачет идет выполнение основной привычки.'}</p>
    </section>` : `<section class="home-panel home-tracker">
      <h2>Сезон без трекера</h2>
      <p>В анкете выбран режим без ежедневных отметок.</p>
    </section>`}
    <div class="home-quick-grid">
      <button type="button" class="home-panel home-quick" onclick="go('draw')">
        ${teamIcon('M3 8V5h18v3a4 4 0 0 0 0 8v3H3v-3a4 4 0 0 0 0-8Zm10-3v2m0 4v2m0 4v2')}
        <span>Мои шансы</span><strong>${me.chances} из 7</strong><span>На главный приз</span>
      </button>
      ${teamName ? '<button type="button" class="home-panel home-quick" onclick="go(\'team\')">' : '<div class="home-panel home-quick">'}
        ${teamIcon('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm4-4a4 4 0 0 1 0 8')}
        <span>Моя команда</span><strong>${esc(teamName || 'Не назначена')}</strong>
        ${teams[rank]?.place ? `<span>${teams[rank].place}-е место в рейтинге</span>` : ''}
      ${teamName ? '</button>' : '</div>'}
    </div>
    <button class="home-link" type="button" onclick="go('achievements')">Мои достижения</button>
    ${me.role !== 'admin' && questionnaire.completed && questionnaire.can_edit ? questionnaireConfirmation() : ''}
  </div>`;
}

function homeWeekCard(today) {
  const end = state.habit_check_end || today;
  const closed = today > end;
  const last = closed ? end : today;
  const inSeason = habitWeek && habitWeek <= last && homeDay(homeDate(habitWeek, 6)) >= state.habit_check_start;
  const anchor = homeDate(inSeason ? habitWeek : last);
  const monday = homeDate(homeDay(anchor), -(anchor.getUTCDay() + 6) % 7);
  const dates = Array.from({length: 7}, (_, index) => homeDate(homeDay(monday), index));
  const {habits, habit_check_start, season_key} = state;
  const checks = new Map();
  const route = state.questionnaire.answers?.habit_route?.[season_key];
  for (const check of state.checks) {
    if (check.season && check.season !== season_key) continue;
    if (route && (check.habit == null || !check.season)) continue;
    const habit = String(check.habit ?? habits[0]?.id);
    if (!checks.has(habit)) checks.set(habit, new Map());
    checks.get(habit).set(check.date, check.done === true);
  }
  const available = day => day >= habit_check_start && day <= last;
  const availableCount = dates.filter(date => available(homeDay(date))).length;
  const headings = dates.map((date, index) => {
    const current = homeDay(date) === today;
    return `<div class="${index >= 5 ? 'home-weekend' : ''}">
      <time datetime="${homeDay(date)}" ${current ? 'aria-current="date"' : ''}>
        <span>${homeWeekday.format(date)}</span><strong>${date.getUTCDate()}</strong>
      </time></div>`;
  }).join('');
  const rows = habits.map(habit => {
    let count = 0;
    const cells = dates.map(date => {
      const day = homeDay(date);
      const editable = available(day) && !closed && day >= state.habit_edit_start;
      const done = available(day) && checks.get(String(habit.id))?.get(day) === true;
      if (done) count++;
      return `<button type="button" class="home-cell" data-habit="${esc(habit.id)}" data-day="${day}"
        aria-label="${esc(habit.name + ' · ' + homeDateLabel.format(date))}" aria-pressed="${done}"
        ${day === today ? 'aria-current="date"' : ''} ${savingHabit || !editable ? 'disabled' : ''}
        onclick="botMark(this.dataset.habit,this.dataset.day,this.getAttribute('aria-pressed') === 'false')">${done ? '✓' : editable ? '+' : '·'}</button>`;
    }).join('');
    const role = habit.origin ? 'Поддержание' : habit.scored === false ? 'Дополнительная' : habit.scored === true || habits.length === 1 ? 'Основная' : 'Зачетная';
    return `<div class="home-habit"><div class="home-row">
      ${teamIcon('M9 11l2 2 4-4M5 5h14v14H5Z')}
      <div class="home-habit-name"><h3>${readable(habit.name,'Привычка',36)}</h3><span>${role}</span></div>
      <span class="home-count" aria-label="Отмечено ${count} из ${availableCount} доступных дней">${count}/${availableCount}</span>
    </div><div class="habit-week-days">${cells}</div></div>`;
  }).join('');
  const sunday = dates[6];
  const previous = homeDay(homeDate(homeDay(monday), -7));
  const next = homeDay(homeDate(homeDay(monday), 7));
  const weekLabel = monday.getUTCMonth() === sunday.getUTCMonth()
    ? `${monday.getUTCDate()}–${homeDateLabel.format(sunday)}`
    : `${homeDateLabel.format(monday)} – ${homeDateLabel.format(sunday)}`;
  return `<section class="home-panel home-tracker" aria-labelledby="home-tracker-title">
    <div class="home-row home-tracker-heading">
      <h2 id="home-tracker-title">Трекер привычек</h2>
      <div class="home-week-nav">
        <button type="button" data-direction="previous" aria-label="Предыдущая неделя" onclick="showHabitWeek('${previous}', this.dataset.direction)"
          ${savingHabit || homeDay(homeDate(homeDay(monday), -1)) < habit_check_start ? 'disabled' : ''}>‹</button>
        <span>${weekLabel}</span>
        <button type="button" data-direction="next" aria-label="Следующая неделя" onclick="showHabitWeek('${next}', this.dataset.direction)"
          ${savingHabit || next > last ? 'disabled' : ''}>›</button>
      </div>
    </div>
    ${rows ? `<div class="home-week-labels">${headings}</div>${rows}` : '<p>Пока нет привычек для этого сезона.</p>'}
    ${closed ? '<p class="home-tracker-help">Сезон завершен. Отметки доступны только для просмотра.</p>' :
      rows && availableCount ? '<p class="home-tracker-help">Можно менять отметки за сегодня и 2 предыдущих календарных дня.</p>' : ''}
  </section>`;
}

async function botMark(habit, day, done) {
  if (savingHabit) return;
  savingHabit = true;
  const previous = (state.me.achievements || []).filter(item => item.unlocked).map(item => item.days);
  let achievement;
  try {
    state = await api("bot_check", {date: day, habit, done, season:state.season_key});
    err = "";
    achievement = (state.me.achievements || []).find(item => item.unlocked && !previous.includes(item.days));
  } catch (error) {
    err = error.message;
  } finally {
    savingHabit = false;
    render();
    document.querySelector(`.habit-week-days button[data-habit="${CSS.escape(habit)}"][data-day="${day}"]`)?.focus({preventScroll:true});
  }
  if (achievement) showAchievement(achievement);
}

function showAchievement(a) {
  showModal('Новое достижение!', `<div class="emoji">${esc(a.emoji)}</div><p>${a.days} успешных дней</p>`, 'Отлично', 'achievement-popup');
}
