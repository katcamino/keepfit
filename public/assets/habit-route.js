const qHabitCatalog = JSON.parse(document.getElementById('habit-route-catalog')?.textContent || '{}');
const qHabitModes = [
  ['Выбери свой темп', 'Одной привычки достаточно, чтобы начать.'],
  ['Легкий старт', 'Одна привычка – полноценный старт. Сосредоточимся на одном действии.'],
  ['Уверенный темп', 'Одна основная привычка идет в зачет, вторая – для личного прогресса.'],
  ['Спортивный режим', 'Одна привычка идет в зачет, две – для себя. Убедись, что нагрузка тебе подходит. Начать с одной тоже хороший вариант.'],
];
const qHabitScenes = {
  nutrition: ['Настроим топливную систему', 'Подобрал для тебя несколько привычек, которые помогут достичь твоей цели. Выбери те, которые готов взять в работу.', 'bay.jpg'],
  movement: ['Настроим ходовую часть', 'Пора настроить ходовую часть. Выбери привычки, которые помогут тебе двигаться к своей цели.', 'diagnostics-car.jpg'],
  recovery: ['Настроим режим перезагрузки', 'Даже самому мощному болиду нужно восстановление. Выбери привычки, которые помогут тебе лучше отдыхать.', 'race-car.jpg'],
};

function qHabitOptions(answers, key) {
  return qHabitCatalog[key]?.[answers[key + '_intent']] || [];
}

function qHabitSelection(answers, key) {
  const goal = answers[key + '_intent'];
  const selection = answers.habit_route?.[key];
  return selection?.goal === goal && Array.isArray(selection.ids)
    ? selection : {goal, ids: [], primary: null, custom: ''};
}

function qHabitError(answers, key) {
  const {ids, primary, custom} = qHabitSelection(answers, key);
  const options = qHabitOptions(answers, key);
  if (!ids.length || ids.length > 3 || new Set(ids).size !== ids.length ||
      ids.some(id => !options.some(option => option.id === id))) return 'Выбери от одной до трёх привычек.';
  if (ids.includes('no-tracker')) return ids.length === 1 && primary === null ? '' : 'Проверь выбор трекера.';
  if (!ids.includes(primary)) return 'Выбери основную привычку.';
  if (ids.includes('custom') && (!custom?.trim() || [...custom.trim()].length > 250)) return 'Введите свою привычку (до 250 символов).';
  return '';
}

function qHabitStore(answers, key, selection) {
  answers.habit_route ??= {};
  const {goal, ids, primary, custom} = selection;
  answers.habit_route[key] = {goal, ids, primary, custom};
}

function qHabitChange(answers, key, id, action) {
  const choice = qHabitSelection(answers, key);
  let {ids, primary} = choice;
  if (action === 'promote') {
    if (ids.includes(id) && id !== 'no-tracker') primary = id;
  } else if (ids.includes(id)) {
    ids = ids.filter(value => value !== id);
  } else if (id === 'no-tracker') {
    ids = [id];
  } else if (ids.length >= 3) {
    return 'Ты уже выбрал три привычки. Чтобы добавить новую, сначала убери одну из выбранных.';
  } else {
    ids = [...ids.filter(value => value !== 'no-tracker'), id];
  }
  if (!ids.includes(primary)) primary = ids.find(value => value !== 'no-tracker') ?? null;
  qHabitStore(answers, key, {...choice, ids, primary});
  return '';
}

function qHabitGoal(answers, key) {
  return qGarageChoices[key].find(([id]) => id === answers[key + '_intent'])?.[1] || '';
}

function qHabitHero(title, label, photo, copy = '') {
  return `<div class="q-habit-hero" style="--habit-photo:url('assets/intro/garage/${photo}')">
    <span class="q-habit-kicker">${label}</span><h1 id="q-title" tabindex="-1">${title}</h1>
    ${copy ? `<p>${copy}</p>` : ''}</div>`;
}

function qHabitCoach(copy) {
  return `<div class="q-habit-coach"><img src="assets/intro/garage/diagnostics-mechanic-smile.png" alt="" width="50" height="50">
    <div><span class="q-habit-kicker">Механик</span><p>${copy}</p></div></div>`;
}

function qHabitChoices(answers, key) {
  const choice = qHabitSelection(answers, key);
  const options = qHabitOptions(answers, key);
  const satisfied = choice.goal?.endsWith('satisfied');
  const count = choice.ids.length;
  const [mode, advice] = qHabitModes[Math.min(count, 3)];
  return `<div class="q-habit-goal"><span class="q-habit-kicker">Твоя цель</span><strong>${esc(qHabitGoal(answers, key))}</strong></div>
    ${qHabitCoach(satisfied ? 'Если все работает отлично, менять настройки необязательно.' : qHabitScenes[key][1])}
    <div class="q-habit-line"><h2>${satisfied ? 'Как будем поддерживать результат?' : 'Выбери 1–3 привычки'}</h2>
      ${satisfied ? '' : `<span class="q-habit-count" aria-live="polite">${count}/3</span>`}</div>
    <div class="q-habit-grid">${options.map((option, index) => {
      const {id, label} = option;
      const selected = choice.ids.includes(id);
      const main = choice.primary === id;
      const role = selected && id !== 'no-tracker' ? (main ? 'Основная' : 'Дополнительная') : '';
      return `<article class="q-habit-card ${selected ? 'is-selected' : ''} ${main ? 'is-primary' : ''}">
        <button type="button" class="q-habit-pick" data-habit-pick="${esc(id)}" aria-pressed="${selected}">
          <span class="q-habit-card-art q-habit-art-${key}" style="--habit-art-position:${18 + index * 11}%" aria-hidden="true"></span>
          <span class="q-habit-card-title">${esc(label)} ${role ? `<small>${role}</small>` : ''}</span>
          <span class="q-habit-check" aria-hidden="true">${selected ? '✓' : ''}</span>
        </button>
        <button type="button" class="q-habit-info" data-habit-info="${esc(id)}" aria-label="Почему это важно? ${esc(label)}">ⓘ</button>
        ${role === 'Дополнительная' ? `<button class="btn-secondary q-habit-promote" type="button" data-habit-promote="${esc(id)}">Сделать основной</button>` : ''}
      </article>`;
    }).join('')}</div>
    ${choice.ids.includes('custom') ? `<label class="field-wrap q-habit-custom"><span class="field-label">Твоя привычка</span>
      <input class="field-input" data-habit-custom maxlength="250" value="${esc(choice.custom)}" placeholder="Какое конкретное действие ты хочешь выполнять?">
      <span class="muted small">Сформулируй привычку так, чтобы было понятно, выполнена она или нет.</span></label>` : ''}
    <div class="q-habit-mode" aria-live="polite">${satisfied ? 'Сохраняем текущий режим.' : `
      <svg viewBox="0 0 100 56" class="q-habit-dial" aria-hidden="true"><path d="M8 48 A42 42 0 0 1 92 48" fill="none" stroke="#675f54" stroke-width="6"/>
      <path d="M13 44l5 1 M29 17l3 5 M50 9v6 M71 17l-3 5 M87 44l-5 1" stroke="currentColor" stroke-width="2"/>
      <path class="q-habit-needle" d="M50 48V19" stroke="currentColor" stroke-width="3" style="--habit-angle:${-72 + count * 48}deg"/>
      <circle cx="50" cy="48" r="4" fill="currentColor"/></svg>
      <div><span class="q-habit-kicker">Твой режим</span><h3>${mode}</h3><p>${advice}</p></div>`}</div>`;
}

function qHabitLabels(answers, key) {
  const {ids, primary, custom} = qHabitSelection(answers, key);
  const options = qHabitOptions(answers, key);
  const order = primary ? [primary, ...ids.filter(id => id !== primary)] : ids;
  return order.flatMap(id => {
    const option = options.find(item => item.id === id);
    return option ? [{id, label: id === 'custom' ? custom : option.label, main: id === primary}] : [];
  });
}

function qHabitSummary(answers) {
  return `<div class="q-plan">${qKeys.map((key, index) => {
    const {goal, ids} = qHabitSelection(answers, key);
    const labels = qHabitLabels(answers, key);
    const optOut = ids.includes('no-tracker');
    return `<section class="q-plan-card">
      <div class="q-habit-line"><h2>${qStages[index]}</h2><button class="btn-secondary" type="button" data-q-habit-edit="${key}">Изменить привычки</button></div>
      <p class="muted">${esc(qHabitGoal(answers, key))}</p>
      ${optOut ? `<p>${esc(labels[0]?.label)}</p>` : `
        <ul>${labels.map(({label, main}) => `<li>${esc(label)} <small>${main ? 'Основная · идет в зачет' : 'Дополнительная · для себя'}</small></li>`).join('')}</ul>
        <p class="q-habit-kicker">${goal?.endsWith('satisfied') ? 'Сохраняем текущий режим' : qHabitModes[Math.min(ids.length, 3)][0]}</p>`}
      <button class="btn-secondary" data-q-edit="${key}" type="button">Изменить цель</button></section>`;
  }).join('')}</div>`;
}

function qHabitPage(flow, screen) {
  const {answers} = flow;
  const picking = screen.type === 'habits';
  const reviewing = screen.type === 'review';
  const stage = picking ? screen.stage : reviewing ? 3 : 1;
  const progress = `<ol class="q-habit-progress" aria-label="Сезоны">${qKeys.map((key, i) => {
    const done = !qHabitError(answers, key);
    return `<li ${picking && stage === i ? 'aria-current="step"' : ''} class="${done ? 'is-done' : ''}">${done ? '✓ ' : ''}${qStages[i]}</li>`;
  }).join('')}</ol>`;
  const heading = picking ? qHabitHero(qHabitScenes[screen.key][0], `Сезон ${screen.stage + 1} / 3`, qHabitScenes[screen.key][2])
    : reviewing ? qHabitHero('Твой болид готов к старту!', 'Твой персональный маршрут', 'race-car.jpg', 'Три сезона. Твои цели. Твой темп.')
    : qHabitHero('Еще чуть-чуть!', 'Промежуточный пит-стоп', 'bay.jpg', 'С питанием разобрались. Осталось настроить движение и восстановление.');
  const body = picking ? qHabitChoices(answers, screen.key) : reviewing ? qHabitSummary(answers)
    : qHabitCoach('«Ты пока выбираешь привычки, а я уже выбрал свою – пить кофе на каждом пит-стопе».');
  const label = reviewing ? 'Подтвердить мой маршрут' : !picking ? 'Продолжим настройку →'
    : flow.edit ? 'Вернуться к маршруту' : screen.key === 'recovery' ? 'Посмотреть мой маршрут' : 'Продолжить';
  return `<div class="questionnaire-shell mx-auto">${header()}<main class="main q-habit-route">
    ${progress}${heading}<form id="questionnaire-form" novalidate aria-labelledby="q-title">
    <div id="q-habit-body">${body}</div>
    <p class="error" role="alert" id="q-error" ${flow.error ? '' : 'hidden'}>${esc(flow.error)}</p>
    <div class="q-controls"><button class="btn-secondary" type="button" id="q-back">← Назад</button>
      <button class="btn-primary" type="submit" ${picking && qHabitError(answers, screen.key) ? 'disabled' : ''}>${label}</button>
      <p class="muted small" role="status" id="q-save-status">${esc(flow.status)}</p>
      <button class="btn-secondary" type="button" id="q-retry" ${flow.saveFailed ? '' : 'hidden'}>Повторить сохранение черновика</button></div>
    </form></main></div>`;
}

function bindQHabitChoices(flow, screen, form, showError) {
  const body = $('#q-habit-body');
  const next = form.querySelector('[type=submit]');
  const {key} = screen;
  const refresh = () => { next.disabled = Boolean(qHabitError(flow.answers, key)); };
  body.onclick = event => {
    if (flow.submitting) return;
    const button = event.target.closest('button');
    if (!button) return;
    const {habitInfo, habitPick, habitPromote} = button.dataset;
    if (habitInfo) {
      const option = qHabitOptions(flow.answers, key).find(item => item.id === habitInfo);
      const dialog = showModal('Почему это важно?', `<button class="btn-secondary q-habit-modal-close" type="button" aria-label="Закрыть">×</button>
        <p class="muted small">Совет эксперта</p><p><strong>${esc(option.label)}</strong></p><p>${esc(option.explanation)}</p>`, 'Понятно');
      dialog.querySelector('.q-habit-modal-close').onclick = () => dialog.close();
      dialog.onclick = event => {
        if (event.target !== dialog) return;
        const bounds = dialog.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
      };
      return;
    }
    const id = habitPick || habitPromote;
    if (!id) return;
    const error = qHabitChange(flow.answers, key, id, habitPromote ? 'promote' : 'pick');
    showError(error);
    if (error) return;
    const oldNeedle = body.querySelector('.q-habit-needle');
    const previousAngle = oldNeedle && getComputedStyle(oldNeedle).transform;
    body.innerHTML = qHabitChoices(flow.answers, key);
    const needle = body.querySelector('.q-habit-needle');
    if (previousAngle && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      needle.animate([{transform: previousAngle}, {transform: getComputedStyle(needle).transform}], {duration: 260, easing:'ease-out'});
    }
    body.querySelector(`[data-habit-pick="${id}"]`)?.focus({preventScroll: true});
    refresh();
    qCacheDraft(flow);
    qSaveDraft(flow);
  };
  body.oninput = event => {
    if (!event.target.matches('[data-habit-custom]') || flow.submitting) return;
    qHabitStore(flow.answers, key, {...qHabitSelection(flow.answers, key), custom: event.target.value});
    showError('');
    refresh();
    qCacheDraft(flow);
    clearTimeout(flow.timer);
    flow.timer = setTimeout(() => qSaveDraft(flow), 400);
  };
}

function playHabitWorkshop(answers, onComplete) {
  const phases = [
    ['Проверяем топливную систему', 52, 53],
    ['Настраиваем колёса и подвеску', 61, 73],
    ['Проводим финальную диагностику', 50, 34],
    ['Болид готов к старту', 50, 45],
  ];
  const systems = ['Топливная система', 'Ходовая часть', 'Система восстановления'];
  const app = $('#app');
  app.innerHTML = `<div class="questionnaire-shell mx-auto"><main class="main q-habit-route q-workshop">
    <div class="q-workshop-scene"><div class="q-workshop-angle q-workshop-mechanic" aria-hidden="true"></div>
      <div class="q-workshop-angle q-workshop-ready" aria-hidden="true"></div><div class="q-workshop-light" aria-hidden="true"></div>
      <div><span class="q-habit-kicker">Комплектация болида</span><h1 tabindex="-1">Работа в мастерской</h1></div>
      <p class="q-workshop-status" role="status"></p></div>
    <div class="q-workshop-systems" aria-label="Системы болида">${systems.map((name,i) =>
      `<button class="btn-secondary" type="button" aria-pressed="false" data-q-system="${i}">${name}</button>`).join('')}</div>
    <section class="q-habit-mode" id="q-workshop-detail" aria-live="polite"></section>
    <div class="q-controls"><button class="btn-primary" type="button" id="q-workshop-home">На главную →</button></div>
  </main></div>`;
  const workshop = app.querySelector('.q-workshop');
  const scene = workshop.querySelector('.q-workshop-scene');
  const light = workshop.querySelector('.q-workshop-light');
  const status = workshop.querySelector('.q-workshop-status');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timers = [];
  let finished = false;
  function show(index) {
    if (!workshop.isConnected) return;
    const [label, x, y] = phases[index];
    scene.dataset.phase = index;
    light.style.setProperty('--work-x', `${x}%`);
    light.style.setProperty('--work-y', `${y}%`);
    light.classList.remove('is-active');
    light.getBoundingClientRect();
    light.classList.add('is-active');
    status.textContent = label;
    if (index >= systems.length) return;
    workshop.querySelectorAll('[data-q-system]').forEach((button,i) => button.setAttribute('aria-pressed',String(i === index)));
    const labels = qHabitLabels(answers, qKeys[index]);
    $('#q-workshop-detail').innerHTML = `<div><h2>${systems[index]}</h2><ul>${labels.map(({label}) => `<li>${esc(label)}</li>`).join('')}</ul></div>`;
  }
  function finish() {
    if (finished || !workshop.isConnected) return;
    finished = true;
    timers.forEach(clearTimeout);
    workshop.classList.add('is-leaving');
    setTimeout(() => { if (workshop.isConnected) onComplete(); }, reduced ? 0 : 320);
  }
  workshop.querySelectorAll('[data-q-system]').forEach(button => button.onclick = () => {
    if (finished) return;
    timers.forEach(clearTimeout);
    show(Number(button.dataset.qSystem));
    timers = [setTimeout(() => show(3), 2000), setTimeout(finish, 9000)];
  });
  $('#q-workshop-home').onclick = finish;
  show(0);
  timers = [1,2,3].map(index => setTimeout(() => show(index), index * 2000));
  timers.push(setTimeout(finish, 9000));
  scrollTo(0,0);
  workshop.querySelector('h1').focus({preventScroll:true});
}
