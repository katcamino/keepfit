const qHabitCatalog = JSON.parse(document.getElementById('habit-route-catalog')?.textContent || '{}');
const qHabitModes = [
  ['Выбери свой темп', 'Одной привычки достаточно, чтобы начать.'],
  ['Легкий старт', 'Одна привычка – полноценный старт. Сосредоточимся на одном действии.'],
  ['Уверенный темп', 'Одна основная привычка идет в зачет, вторая – для личного прогресса.'],
  ['Спортивный режим', 'Одна привычка идет в зачет, две – для себя. Убедись, что нагрузка тебе подходит. Начать с одной тоже хороший вариант.'],
];
const qHabitHeadings = {
  nutrition: 'Настроим топливную систему',
  movement: 'Настроим ходовую часть',
  recovery: 'Настроим режим перезагрузки',
};

function qHabitFocus(answers, key) {
  const [id, title, description] = qGarageChoices[key].find(([id]) => id === answers[key + '_intent']);
  return `<section class="q-focus">
    <h1 id="q-title" tabindex="-1">${qHabitHeadings[key]}</h1>
    <p><b>Твоя цель</b> ${esc(title)}</p>
    <div class="q-goal q-focus-card" data-intent="${id}">
      <div class="q-arch-art q-${key}-art" aria-hidden="true"></div>
      <strong>${esc(title)}</strong><span>${esc(description)}</span>
    </div>
  </section>`;
}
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
  return `${qHabitCoach(satisfied ? 'Если все работает отлично, менять настройки необязательно.' : 'Отлично! Теперь выбери 1–3 привычки, которые помогут приблизиться к цели.')}
    <div class="q-habit-line"><h2>${satisfied ? 'Как будем поддерживать результат?' : 'Выбери привычки'}</h2>
      ${satisfied ? '' : `<span class="q-habit-count" aria-live="polite">Выбрано ${count} из 3</span>`}</div>
    <div class="q-habit-grid">${options.filter(({id}) => id !== 'custom').map(option => {
      const {id, label} = option;
      const selected = choice.ids.includes(id);
      const main = choice.primary === id;
      const role = selected && id !== 'no-tracker' ? (main ? 'Основная' : 'Дополнительная') : '';
      const [title, subtitle] = qHabitCardCopy[id] || [label];
      return `<article class="q-habit-card ${selected ? 'is-selected' : ''} ${main ? 'is-primary' : ''}">
        <button type="button" class="q-habit-pick" data-habit-pick="${esc(id)}" aria-pressed="${selected}">
          <span class="q-habit-card-art">
            <img src="assets/habit-photos/${key}/${esc(id)}.jpg?v=2" alt="" width="313" height="313" decoding="async">
          </span>
          <span class="q-habit-card-copy">
            <span class="q-habit-card-meta">${role}<span class="q-habit-check" aria-hidden="true">${selected ? '✓' : ''}</span></span>
            <strong class="q-habit-card-title">${esc(title)}</strong>
            ${subtitle ? `<span class="q-habit-card-subtitle">${esc(subtitle)}</span>` : ''}
          </span>
        </button>
        <div class="q-habit-card-actions">
          <button type="button" class="q-habit-info" data-habit-info="${esc(id)}" aria-label="Почему это важно? ${esc(label)}"><span aria-hidden="true">ⓘ</span> Почему это важно?</button>
          ${role === 'Дополнительная' ? `<button class="q-habit-promote" type="button" data-habit-promote="${esc(id)}">Сделать основной</button>` : ''}
        </div>
      </article>`;
    }).join('')}
    ${customAvailable ? `<div class="q-habit-custom-actions">
      <button class="btn-secondary q-habit-add" type="button" data-habit-pick="custom" aria-pressed="${customSelected}">${customSelected ? '− Убрать свою привычку' : '+ Добавить свою привычку'}</button>
      ${customSelected && choice.primary !== 'custom' ? '<button class="btn-secondary" type="button" data-habit-promote="custom">Сделать основной</button>' : ''}
      ${customSelected && choice.primary === 'custom' ? '<span class="q-habit-count">Основная</span>' : ''}
    </div>` : ''}
    </div>
    ${customSelected ? `<label class="field-wrap q-habit-custom"><span class="field-label">Твоя привычка</span>
      <input class="field-input" data-habit-custom maxlength="250" value="${esc(choice.custom)}" placeholder="Какое конкретное действие ты хочешь выполнять?">
      <span class="muted small">Сформулируй привычку так, чтобы было понятно, выполнена она или нет.</span></label>` : ''}
    ${count > 0 && !satisfied ? `<div class="q-habit-mode" aria-live="polite">
      <svg viewBox="0 0 100 56" class="q-habit-dial" aria-hidden="true"><path d="M8 48 A42 42 0 0 1 92 48" fill="none" stroke="#675f54" stroke-width="6"/>
      <path d="M13 44l5 1 M29 17l3 5 M50 9v6 M71 17l-3 5 M87 44l-5 1" stroke="currentColor" stroke-width="2"/>
      <path class="q-habit-needle" d="M50 48V19" stroke="currentColor" stroke-width="3" style="--habit-angle:${-72 + count * 48}deg"/>
      <circle cx="50" cy="48" r="4" fill="currentColor"/></svg>
      <div><span class="q-habit-kicker">Твой режим</span><h3>${mode}</h3><p>${advice}</p></div></div>` : ''}`;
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


const qSeasonIcons = {
  nutrition: '<path d="M3 3v5a4 4 0 0 0 8 0V3M7 3v18M3 8h8M20 21V3c-4 0-5 4-5 8v3h5"/>',
  movement: '<path d="M2 10v4m3-7v10M8 5v14m0-7h8m0-7v14m3-12v10m3-7v4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M7 3v4m10-4v4"/>',
  layers: '<path d="m2 8 10-5 10 5-10 5zM2 15l10 6 10-6"/>',
  progress: '<path stroke-width="3" d="M5 19v-5m7 5V9m7 10V4"/>',
  check: '<circle cx="12" cy="12" r="10" fill="currentColor"/><path stroke="#102838" stroke-width="2.5" d="m6.8 12 3.5 3.5 7-7"/>',
  add: '<circle cx="12" cy="12" r="10"/><path d="M7 12h10M12 7v10"/>',
  target: '<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="3"/><path d="m13 11 8-8m-3 0v3h3"/>',
  recovery: '<path d="M20.8 14.3A9.3 9.3 0 0 1 9.7 3.2a9 9 0 1 0 11.1 11.1Z"/>',
};

function qRouteIcon(key) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${qSeasonIcons[key]}</svg>`;
}

function qHabitSummary(answers) {
  const seasons = qKeys.map(key => {
    const labels = qHabitLabels(answers, key);
    return {
      key,
      main: labels.find(item => item.main),
      extras: labels.filter(item => !item.main && item.id !== 'no-tracker'),
      skipped: labels.find(item => item.id === 'no-tracker'),
    };
  });
  const phases = ['Освоение', 'Развитие', 'Закрепление'];
  const cumulative = seasons.slice(0, -1).some(season => season.main);
  return `<div class="q-map-heading">
    <p class="q-map-status">✓ Диагностика завершена</p>
    <h1 id="q-title" tabindex="-1">Твой персональный<br>маршрут <em>готов!</em></h1>
    <p class="q-map-meta"><span>${qRouteIcon('calendar')}63 дня</span><span>${qRouteIcon('layers')}3 сезона</span>${cumulative ? `<span>${qRouteIcon('progress')}Накопление привычек</span>` : ''}</p>
  </div>
  <q-route-map>
    <ol class="q-map" aria-label="Сезоны">${seasons.map(({key, main, extras, skipped}, index) => {
      const previous = seasons.slice(0, index).filter(season => season.main);
      return `<li class="q-stop" style="--delay:${index * 3}s">
        <span class="q-stop-number" aria-hidden="true">0${index + 1}</span>
        <div class="q-season-bar"><span>Сезон ${index + 1} · Дни ${index * 21 + 1}–${(index + 1) * 21}</span><b>${phases[index]}</b></div>
        <div class="q-season-goal">
          <h2>${qRouteIcon(key)}${qStages[index]}</h2>
          <button type="button" data-q-edit="${key}" aria-label="Изменить цель и привычки. ${qStages[index]}" title="Изменить цель и привычки">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M14 6l4 4M4 20l5-1 11-11a2.8 2.8 0 0 0-4-4L5 15z"/></svg>
          </button>
          <p>Моя цель</p><strong>${esc(qHabitGoal(answers, key))}</strong>
          ${extras.length ? `<details><summary>Для себя · ${extras.length}</summary><ul>${extras.map(item => `<li>${item.id === 'custom' ? readable(item.label,'Своя привычка',24) : esc(item.label)}</li>`).join('')}</ul></details>` : ''}
        </div>
        ${previous.map(source => `<div class="q-route-habit is-kept">
          ${qRouteIcon('check')}<div><b>Поддерживаю</b>${source.main.id === 'custom' ? readable(source.main.label,'Своя привычка',24) : esc(source.main.label)}</div>
        </div>`).join('')}
        ${main ? `<div class="q-route-habit is-main">
          ${qRouteIcon(index ? 'add' : 'target')}<div><b>${main.id === 'keep-tracker' ? 'Сохраняю режим' : 'Новая привычка'}</b>${main.id === 'custom' ? readable(main.label,'Своя привычка',24) : esc(main.label)}</div>
        </div>` : `<div class="q-route-habit"><div>${esc(skipped?.label || '')}</div></div>`}
        ${previous.length ? '<svg class="q-map-arrow" viewBox="0 0 40 24" aria-hidden="true"><path fill="currentColor" d="M0 0h9l10 12L9 24H0l10-12zm21 0h9l10 12-10 12h-9l10-12z"/></svg>' : ''}
      </li>`;
    }).join('')}</ol>
    <svg class="q-map-line" viewBox="0 0 1500 50" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 29Q130 20 230 21C440 21 480 60 665 21S956 54 1150 14L1400 -17" fill="none" stroke="#74fff8" stroke-width="2.5"/>
    </svg>
  </q-route-map>`;
}

// Keep the diagonal offset bounded even for long custom habits.
customElements.define('q-route-map', class extends HTMLElement {
  connectedCallback() {
    this.observer = new ResizeObserver(entries => {
      for (const {target, contentRect} of entries) {
        const angle = Math.atan(Math.min(.18, contentRect.width * .17 / target.offsetHeight));
        target.style.setProperty('--tilt', angle + 'rad');
      }
    });
    this.querySelectorAll('.q-stop').forEach(stop => this.observer.observe(stop));
  }

  disconnectedCallback() {
    this.observer.disconnect();
  }
});
function qHabitPage(flow, screen) {
  const {answers} = flow;
  const picking = screen.type === 'habits';
  const reviewing = screen.type === 'review';
  const stage = screen.stage;
  const progress = reviewing ? '' : `<ol class="q-habit-progress" aria-label="Сезоны">${qKeys.map((key, i) => {
    const done = (!picking || i !== stage) && !qHabitError(answers, key);
    return `<li ${picking && stage === i ? 'aria-current="step"' : ''} class="${done ? 'is-done' : ''}">${done ? '✓ ' : ''}${qStages[i]}</li>`;
  }).join('')}</ol>`;
  const heading = picking ? qHabitFocus(answers, screen.key) : '';
  const body = picking ? qHabitChoices(answers, screen.key) : qHabitSummary(answers);
  const label = reviewing ? 'Подтвердить маршрут →'
    : flow.edit ? 'Вернуться к маршруту' : screen.key === 'recovery' ? 'Посмотреть мой маршрут →' : 'Продолжить →';
  return `<div class="questionnaire-shell questionnaire-shell-fluid ${picking ? 'q-habit-picker-shell' : 'q-map-shell'} mx-auto">${header()}<main class="main q-habit-route">
    ${picking ? '<button class="btn-secondary" type="button" id="q-back-top">← Назад</button>' : ''}
    ${progress}<div class="${picking ? 'q-focus-layout' : 'q-review'}">${heading}<form id="questionnaire-form" novalidate aria-labelledby="q-title">
    <div id="q-habit-body">${body}</div>
    <p class="error" role="alert" id="q-error" ${flow.error ? '' : 'hidden'}>${esc(flow.error)}</p>
    <div class="q-controls">
      ${reviewing ? '<button type="button" id="q-reselect">←　Вернуться к выбору целей</button>' : ''}
      <button class="btn-primary" type="submit" ${picking && qHabitError(answers, screen.key) ? 'disabled' : ''}>${label}</button>
      <p class="muted small ${reviewing ? 'q-diagnostic-save' : ''}" role="status" id="q-save-status" ${reviewing && !flow.saveFailed ? 'hidden' : ''}>${esc(flow.status)}</p>
      <button class="btn-secondary" type="button" id="q-retry" ${flow.saveFailed ? '' : 'hidden'}>Повторить сохранение черновика</button></div>
    </form></div></main></div>`;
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
    addTextPreviews(body);
    const needle = body.querySelector('.q-habit-needle');
    if (needle && previousAngle && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
