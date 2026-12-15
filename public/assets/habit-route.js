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
const qHabitCardCopy = {
  'variety-1': ['Пробовать новые продукты и блюда', 'Открывать новые вкусы'],
  'variety-2': ['Есть без спешки и отвлекающих факторов', 'Наслаждаться процессом'],
  'variety-3': ['Разделять прием пищи с близкими или коллегами', 'Совмещать еду и общение'],
  'variety-4': ['Создавать приятную обстановку для еды', 'Превращать прием пищи в приятный ритуал'],
};

function qHabitOptions(answers, key) {
  return qHabitCatalog[key]?.[answers[key + '_intent']] || [];
}

function qHabitSelection(answers, key) {
  const goal = answers[key + '_intent'];
  const selection = answers.habit_route?.[key];
  return selection?.goal === goal && Array.isArray(selection?.ids)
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

function qHabitHero(title, label, photo, copy = '', goal = '') {
  return `<div class="q-habit-hero" style="--habit-photo:url('assets/intro/garage/${photo}')">
    <span class="q-habit-kicker">${label}</span><h1 id="q-title" tabindex="-1">${title}</h1>
    ${copy ? `<p>${copy}</p>` : ''}
    ${goal ? `<p class="q-habit-season-goal"><span class="q-habit-kicker">Твоя цель</span> ${esc(goal)}</p>` : ''}</div>`;
}

function qHabitCoach(copy) {
  return `<div class="q-habit-coach"><img src="assets/intro/garage/diagnostics-mechanic-smile.png" alt="" width="50" height="50">
    <div class="q-habit-speech"><span class="q-habit-kicker">Механик</span><p>${copy}</p></div></div>`;
}

function qHabitChoices(answers, key) {
  const choice = qHabitSelection(answers, key);
  const options = qHabitOptions(answers, key);
  const satisfied = choice.goal?.endsWith('satisfied');
  const count = choice.ids.length;
  const [mode, advice] = qHabitModes[Math.min(count, 3)];
  const customAvailable = options.some(({id}) => id === 'custom');
  const customSelected = choice.ids.includes('custom');
  return `${qHabitCoach(satisfied ? 'Если все работает отлично, менять настройки необязательно.' : qHabitScenes[key][1])}
    <div class="q-habit-line"><h2>${satisfied ? 'Как будем поддерживать результат?' : 'Выбери 1–3 привычки'}</h2>
      ${satisfied ? '' : `<span class="q-habit-count" aria-live="polite">Выбрано ${count} из 3</span>`}</div>
    <div class="q-habit-grid">${options.filter(({id}) => id !== 'custom').map(option => {
      const {id, label} = option;
      const selected = choice.ids.includes(id);
      const main = choice.primary === id;
      const role = selected && id !== 'no-tracker' ? (main ? 'Основная' : 'Дополнительная') : '';
      const [title, subtitle] = qHabitCardCopy[id] || [label];
      return `<article class="q-habit-card ${selected ? 'is-selected' : ''} ${main ? 'is-primary' : ''}">
        <button type="button" class="q-habit-pick" data-habit-pick="${esc(id)}" aria-pressed="${selected}">
          <img class="q-habit-card-art" src="assets/habit-photos/${key}/${esc(id)}.jpg" alt="" width="640" height="360" decoding="async">
          <span class="q-habit-card-copy">
            <span class="q-habit-card-meta">${role ? `${role} привычка` : 'Привычка'}<span class="q-habit-check" aria-hidden="true">${selected ? '✓' : ''}</span></span>
            <strong class="q-habit-card-title">${esc(title)}</strong>
            ${subtitle ? `<span class="q-habit-card-subtitle">${esc(subtitle)}</span>` : ''}
          </span>
        </button>
        <div class="q-habit-card-actions">
          <button type="button" class="q-habit-info" data-habit-info="${esc(id)}" aria-label="Почему это важно? ${esc(label)}"><span aria-hidden="true">ⓘ</span> Почему это важно?</button>
          ${role === 'Дополнительная' ? `<button class="q-habit-promote" type="button" data-habit-promote="${esc(id)}">Сделать основной</button>` : ''}
        </div>
      </article>`;
    }).join('')}</div>
    ${customAvailable ? `<div class="q-habit-custom-actions">
      <button class="btn-secondary q-habit-add" type="button" data-habit-pick="custom" aria-pressed="${customSelected}">${customSelected ? '− Убрать свою привычку' : '+ Добавить свою привычку'}</button>
      ${customSelected && choice.primary !== 'custom' ? '<button class="btn-secondary" type="button" data-habit-promote="custom">Сделать основной</button>' : ''}
      ${customSelected && choice.primary === 'custom' ? '<span class="q-habit-count">Основная</span>' : ''}
    </div>` : ''}
    ${customSelected ? `<label class="field-wrap q-habit-custom"><span class="field-label">Твоя привычка</span>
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
      <div class="q-habit-line">
        <h2>${qStages[index]}</h2>
        <button class="icon-btn" type="button" data-q-habit-edit="${key}" title="Изменить привычки" aria-label="Изменить привычки. ${qStages[index]}">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14 6l4 4M4 20l5-1 11-11a2.8 2.8 0 0 0-4-4L5 15z"/>
          </svg>
        </button>
      </div>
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
  const heading = picking ? qHabitHero(qHabitScenes[screen.key][0], `Сезон ${screen.stage + 1} / 3`, qHabitScenes[screen.key][2], '', qHabitGoal(answers, screen.key))
    : reviewing ? qHabitHero('Твой болид готов к старту!', 'Твой персональный маршрут', 'race-car.jpg', 'Три сезона. Твои цели. Твой темп.')
    : qHabitHero('Еще чуть-чуть!', 'Промежуточный пит-стоп', 'bay.jpg', 'С питанием разобрались. Осталось настроить движение и восстановление.');
  const body = picking ? qHabitChoices(answers, screen.key) : reviewing ? qHabitSummary(answers)
    : qHabitCoach('«Ты пока выбираешь привычки, а я уже выбрал свою – пить кофе на каждом пит-стопе».');
  const label = reviewing ? 'Подтвердить мой маршрут' : !picking ? 'Продолжим настройку →'
    : flow.edit ? 'Вернуться к маршруту' : screen.key === 'recovery' ? 'Посмотреть мой маршрут' : 'Продолжить';
  return `<div class="questionnaire-shell questionnaire-shell-fluid ${picking ? 'q-habit-picker-shell' : ''} mx-auto">${header()}<main class="main q-habit-route">
    ${picking ? '<button class="btn-secondary" type="button" id="q-back-top">← Назад</button>' : ''}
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
    const focusTarget = id === 'custom' && habitPick && qHabitSelection(flow.answers, key).ids.includes(id)
      ? body.querySelector('[data-habit-custom]')
      : body.querySelector(`[data-habit-pick="${id}"]`);
    focusTarget?.focus({preventScroll: !focusTarget.matches('[data-habit-custom]')});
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
