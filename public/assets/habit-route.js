const qHabitCatalog = JSON.parse(document.getElementById('habit-route-catalog')?.textContent || '{}');
const qHabitModes = [
  ['Выбери свой темп', '1 направления достаточно, чтобы начать.'],
  ['Легкий старт', '1 направление – полноценный старт. Сосредоточимся на 1 действии.'],
  ['Уверенный темп', 'Основное направление идет в зачет, дополнительное – для личного прогресса.'],
  ['Спортивный режим', 'Основное направление идет в зачет, 2 дополнительных – для себя. Убедись, что нагрузка тебе подходит. Начать с 1 направления тоже хороший вариант.'],
];
function qHabitFocus(answers, key) {
  const [id, title, description] = qGarageChoices[key].find(([id]) => id === answers[key + '_intent']);
  return `<section class="q-focus">
    <div class="q-goal q-focus-card" data-intent="${id}">
      <div class="q-arch-art q-${key}-art" aria-hidden="true"></div>
      <div class="q-focus-label">Твоя цель</div>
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
      ids.some(id => !options.some(option => option.id === id))) return 'Выбери от 1 до 3 привычек.';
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
    return 'Ты уже выбрал 3 привычки. Чтобы добавить новую, сначала убери 1 из выбранных.';
  } else {
    ids = [...ids.filter(value => value !== 'no-tracker'), id];
  }
  if (!ids.includes(primary)) primary = ids.find(value => value !== 'no-tracker') ?? null;
  qHabitStore(answers, key, {...choice, ids, primary, custom: ids.includes('custom') ? choice.custom : ''});
  return '';
}

function qHabitGoal(answers, key) {
  return qGarageChoices[key].find(([id]) => id === answers[key + '_intent'])?.[1] || '';
}

function qHabitChoices(answers, key, draft = null) {
  const choice = qHabitSelection(answers, key);
  const options = qHabitOptions(answers, key);
  const satisfied = choice.goal?.endsWith('satisfied');
  const count = choice.ids.length;
  const [mode, advice] = qHabitModes[Math.min(count, 3)];
  const customAvailable = options.some(({id}) => id === 'custom');
  const customSelected = choice.ids.includes('custom');
  if (customSelected && !choice.custom?.trim()) draft ??= '';
  const suggestions = options.filter(({id}) => id !== 'custom');
  if (customSelected && draft === null) suggestions.push({id:'custom', label:choice.custom});
  return `${qHabitFocus(answers, key)}
    <div class="q-habit-line"><h1 id="q-title" tabindex="-1">${satisfied ? 'Как будем поддерживать результат?' : 'Над чем хочешь поработать?'}</h1>
      ${satisfied ? '' : `<span class="q-habit-count" aria-live="polite">Выбрано ${count} из 3</span>`}</div>
    <div class="q-habit-grid q-habit-list">${suggestions.map(option => {
      const {id, label} = option;
      const selected = choice.ids.includes(id);
      const main = choice.primary === id;
      const role = selected && id !== 'no-tracker' ? (main ? 'Основное' : 'Дополнительное') : '';
      const [title, subtitle] = qHabitCardCopy[id] || [label];
      const custom = id === 'custom';
      return `<article class="q-habit-card ${custom ? 'q-own-card' : ''} ${selected ? 'is-selected' : ''} ${main ? 'is-primary' : ''}">
        <button type="button" class="q-habit-pick" ${custom ? 'data-custom-edit' : `data-habit-pick="${esc(id)}" aria-pressed="${selected}"`}>
          ${custom ? '' : `<span class="q-habit-card-art">
            <img src="${basePath}assets/habit-photos/${key}/${esc(id)}.jpg?v=2" alt="" width="313" height="313" decoding="async">
          </span>`}
          <span class="q-habit-card-copy">
            <span class="q-habit-card-meta">${role}<span class="q-habit-check" aria-hidden="true">${selected ? '✓' : ''}</span></span>
            <strong class="q-habit-card-title">${esc(title)}</strong>
            ${subtitle ? `<span class="q-habit-card-subtitle">${esc(subtitle)}</span>` : ''}
          </span>
        </button>
        <div class="q-habit-card-actions">
          ${custom ? `<button type="button" data-custom-edit>Изменить</button>
            <button type="button" data-habit-pick="custom">Удалить</button>` :
          `<button type="button" class="q-habit-info" data-habit-info="${esc(id)}" aria-label="Почему это важно? ${esc(label)}"><span aria-hidden="true">ⓘ</span> Почему это важно?</button>`}
          ${role && !main ? `<button class="q-habit-promote" type="button" data-habit-promote="${esc(id)}">Сделать основным</button>` : ''}
        </div>
      </article>`;
    }).join('')}</div>
    ${customAvailable && !customSelected && draft === null ? `<div class="q-habit-custom-actions">
      <button class="btn-secondary q-habit-add" type="button" data-custom-edit>+ Добавить свой вариант</button>
    </div>` : ''}
    ${draft !== null ? `<div class="q-habit-custom">
      <label class="field-label" for="q-custom">Твой вариант</label>
      <input class="field-input" id="q-custom" data-habit-custom maxlength="250" value="${esc(draft)}" placeholder="Какое действие ты хочешь выполнять?">
      <button type="button" class="btn-primary" data-custom-save ${draft.trim() ? '' : 'disabled'}>${customSelected ? 'Сохранить' : 'Добавить'}</button>
      <button type="button" class="btn-secondary" data-custom-cancel>Отмена</button>
      <span class="muted small">Сформулируй привычку так, чтобы было понятно, выполнена она или нет.</span></div>` : ''}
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
  recovery: '<path d="M20.8 14.3A9.3 9.3 0 0 1 9.7 3.2a9 9 0 1 0 11.1 11.1Z"/>',
};

function qRouteIcon(key) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${qSeasonIcons[key]}</svg>`;
}

const qRouteTitles = {
  variety: 'Больше удовольствия от еды',
  'movement-sport': 'Спорт — мое увлечение',
  'recovery-rest': 'Больше от своего отдыха',
};

function qRouteHabit(key, item, role = '') {
  const label = item?.id === 'custom' ? readable(item.label, 'Своя привычка', 24)
    : esc((item?.label || '').replace(/\.$/, ''));
  return `<li class="q-route-habit${role ? ' ' + role : ''}" data-origin="${key}">${label}</li>`;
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
  return `<div class="q-map-heading">
    <h1 id="q-title" tabindex="-1">Твой персональный<br>маршрут <em>готов!</em></h1>
    <p class="q-map-status">В личном кабинете ты сможешь добавить новые направления, изменить выбранные привычки или исключить их из режима поддержания.</p>
  </div>
  <q-route-map>
    <ol class="q-map" aria-label="Сезоны">${seasons.map((season, index) => {
      const {key, main, extras} = season;
      const previous = seasons.slice(0, index).filter(season => season.main);
      const title = qRouteTitles[answers[key + '_intent']] || qHabitGoal(answers, key);
      return `<li class="q-stop" style="--delay:calc(${index} * var(--season-time))">
        <div class="q-season-bar"><strong>Сезон ${index + 1}</strong>  ·  Дни ${index * 21 + 1}–${(index + 1) * 21}</div>
        <div class="q-season-goal">
          <h2>${qRouteIcon(key)}<span>${qStages[index]}<strong>${esc(title)}</strong></span></h2>
          <button type="button" data-q-edit="${key}" aria-label="Изменить цель и привычки. ${qStages[index]}" title="Изменить цель и привычки">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M14 6l4 4M4 20l5-1 11-11a2.8 2.8 0 0 0-4-4L5 15z"/></svg>
          </button>
        </div>
        <section class="q-season-plan">
          <h3>В этом сезоне</h3>
          <ul>
            ${qRouteHabit(key, main || season.skipped, main ? 'is-main' : '')}
            ${extras.map(item => qRouteHabit(key, item)).join('')}
          </ul>
        </section>
        ${previous.length ? `<section class="q-season-plan is-kept">
          <h3>Поддерживаем из прошлых сезонов</h3>
          <ul>${previous.reverse().map(source => qRouteHabit(source.key, source.main)).join('')}</ul>
        </section>` : ''}
      </li>`;
    }).join('')}</ol>
    <svg class="q-map-line" aria-hidden="true">
      <defs><linearGradient id="route-color"><stop stop-color="#ffe2b7"/><stop offset=".38" stop-color="#bdffda"/><stop offset="1" stop-color="#d8fff7"/></linearGradient></defs>
      <path fill="none" stroke="url(#route-color)" stroke-width="2.5"/>
      <circle/><circle/>
      <g class="q-map-finish" fill="currentColor"><path d="M0 10 13-27" stroke="currentColor" stroke-width="3"/>
        <path d="M12-23q7-4 14 0t14 0l-7 19q-7 4-14 0T5-4Z" stroke="currentColor" fill="none"/>
        <path d="M12-23l7-1-2 6-7 1zm5 5 7 2-2 7-7-3zm9-5 7 2-2 7-7-2zm5 9 7-2-3 7-7 1zM8-10l7-2-3 7-7 1zm14 1 6 1-2 6-7-2z"/>
        <defs>
          <path id="route-sparks" d="M0 0V-24M0 0V24M0 0H24M0 0H-24
            M0 0L17 17M0 0L-17 17M0 0L17-17M0 0L-17-17
            M0 0L7 17M0 0L-7 17M0 0L7-17M0 0L-7-17
            M0 0L17 7M0 0L-17 7M0 0L17-7M0 0L-17-7"/>
        </defs>
        <g class="q-map-fireworks" fill="none" stroke-width="2.8" stroke-linecap="round">
          <use href="#route-sparks" transform="translate(16 -58)" stroke="#baffdd" style="--lag:0s"/>
          <use href="#route-sparks" transform="translate(-10 -31) scale(.65)" stroke="#ffe2b7" style="--lag:.18s"/>
          <use href="#route-sparks" transform="translate(26 -91) scale(.78)" stroke="#d3daff" style="--lag:.36s"/>
        </g>
      </g>
      <g class="q-map-car">
        <g stroke-linejoin="round">
          <path fill="#19282b" d="M-17-12h9v24h-9zM8-12h9v24H8z"/>
          <path fill="#a2edcb" stroke="#f4fff9" stroke-width="1.5" d="M-20-9Q-19-11-8-10H11Q22-10 22 0T11 10H-8Q-19 11-20 9Z"/>
          <path stroke="#fff" stroke-width="2" d="M-20-2H21M-20 2H21"/>
          <path fill="#24434a" d="M-14-7L-8-5V5L-14 7ZM3-6L9-8Q13 0 9 8L3 6ZM-8-8H6L2-6H-6ZM-8 8H6L2 6H-6Z"/>
          <path stroke="#fffbe0" stroke-width="3" stroke-linecap="round" d="M17-7l2 2M17 7l2-2"/>
          <path stroke="#ff897c" stroke-width="2.5" d="M-19-8v4M-19 8v-4"/>
        </g>
      </g>
    </svg>
  </q-route-map>`;
}

// Follow the actual card edges when labels wrap or extra habits expand.
customElements.define('q-route-map', class extends HTMLElement {
  connectedCallback() {
    const stops = [...this.querySelectorAll('.q-stop')];
    const line = this.querySelector('.q-map-line');
    const road = line.querySelector(':scope > path');
    const car = line.querySelector('.q-map-car');
    this.observer = new ResizeObserver(() => {
      if (!line.clientWidth) return;
      const unit = parseFloat(getComputedStyle(this).fontSize);
      const points = stops.map(stop => ({
        x: stop.offsetLeft, y: stop.offsetTop + stop.offsetHeight + unit * .55,
      }));
      let path = `M${unit} ${points[0].y}`;
      points.slice(1).forEach(({x, y}, i) => {
        const last = points[i].y;
        path += ` H${x-4*unit} C${x-2*unit} ${last} ${x-unit} ${y} ${x+unit*1.6} ${y}`;
        // Each bend ends as the next card appears, even with uneven card heights.
        road.setAttribute('d', path);
        car.style.setProperty(`--bend-${i + 1}`, road.getTotalLength() + 'px');
        const dot = line.querySelectorAll('circle')[i];
        dot.setAttribute('cx', x - .35*unit);
        dot.setAttribute('cy', last + (y-last)*.75);
      });
      const end = this.clientWidth + .25*unit;
      road.setAttribute('d', path + ' H' + end);
      car.style.offsetPath = `path("${path} H${end - 1.5*unit}")`;
      car.firstElementChild.setAttribute('transform', `scale(${unit/20})`);
      line.querySelector('.q-map-finish').setAttribute('transform', `translate(${end} ${points[2].y}) scale(${unit/20})`);
    });
    [this, ...stops].forEach(stop => this.observer.observe(stop));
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
  const body = picking ? qHabitChoices(answers, screen.key) : qHabitSummary(answers);
  const previewRoute = picking && !flow.edit && screen.key === 'recovery';
  const label = reviewing ? 'Подтвердить маршрут →'
    : flow.edit ? 'Вернуться к маршруту' : previewRoute ? 'Посмотреть мой маршрут →' : 'Продолжить →';
  return `<div class="questionnaire-shell questionnaire-shell-fluid ${picking ? 'q-habit-picker-shell' : 'q-map-shell'} mx-auto">${header()}<main class="main q-habit-route">
    ${picking ? '<button class="btn-secondary" type="button" id="q-back-top">← Назад</button>' : ''}
    ${progress}<div class="${picking ? 'q-focus-layout' : 'q-review'}"><form id="questionnaire-form" novalidate aria-labelledby="q-title">
    <div id="q-habit-body">${body}</div>
    <p class="error" role="alert" id="q-error" ${flow.error ? '' : 'hidden'}>${esc(flow.error)}</p>
    <div class="q-controls">
      ${reviewing ? '<button type="button" id="q-reselect">←　Вернуться к началу выбора целей</button>' : ''}
      <button class="btn-primary${previewRoute ? ' q-preview-route' : ''}" type="submit" ${picking && qHabitError(answers, screen.key) ? 'disabled' : ''}>${label}</button>
      <p class="muted small ${reviewing ? 'q-diagnostic-save' : ''}" role="status" id="q-save-status" ${reviewing && !flow.saveFailed ? 'hidden' : ''}>${esc(flow.status)}</p>
      <button class="btn-secondary" type="button" id="q-retry" ${flow.saveFailed ? '' : 'hidden'}>Повторить сохранение черновика</button></div>
    </form></div></main></div>`;
}

function bindQRouteSound(form) {
  const stops = form.querySelectorAll('.q-stop');
  if (!stops.length) return;
  try { if (localStorage.getItem('keepfit_intro_muted') === 'true') return; } catch {}

  const pop = new Audio(basePath + 'assets/intro/story/button-pop.wav');
  pop.volume = 0.5;
  function play() {
    if (form.isConnected && !document.hidden) pop.play().catch(() => {});
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    play();
    return;
  }
  for (const stop of stops) {
    stop.addEventListener('animationstart', function onStart(event) {
      if (event.target !== stop || event.animationName !== 'q-stop-in') return;
      stop.removeEventListener('animationstart', onStart);
      play();
    });
  }
}

function bindQHabitChoices(flow, screen, form, showError) {
  const body = $('#q-habit-body');
  const next = form.querySelector('[type=submit]');
  const {key} = screen;
  const refresh = () => { next.disabled = Boolean(body.querySelector("[data-habit-custom]") || qHabitError(flow.answers, key)); };
  body.onclick = event => {
    if (flow.submitting) return;
    const button = event.target.closest('button');
    if (!button) return;
    const {habitInfo, habitPick, habitPromote} = button.dataset;
    if (habitInfo) {
      const option = qHabitOptions(flow.answers, key).find(item => item.id === habitInfo);
      const dialog = showModal('Почему это важно?', `<button class="btn-secondary q-habit-modal-close" type="button" aria-label="Закрыть">×</button>
        <p class="q-habit-benefit">${esc(option.explanation)}</p>`, 'Понятно');
      dialog.querySelector('.q-habit-modal-close').onclick = () => dialog.close();
      dialog.onclick = event => {
        if (event.target !== dialog) return;
        const bounds = dialog.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
      };
      return;
    }

    const choice = qHabitSelection(flow.answers, key);
    const input = body.querySelector('[data-habit-custom]');
    let draft = input?.value ?? null;
    let id = habitPick || habitPromote;
    let changed = true;
    showError('');
    if (button.hasAttribute('data-custom-edit')) {
      draft = choice.ids.includes('custom') ? choice.custom : '';
      changed = false;
    } else if (button.hasAttribute('data-custom-cancel')) {
      draft = null;
      id = 'custom';
      changed = choice.ids.includes(id) && !choice.custom?.trim();
      if (changed) qHabitChange(flow.answers, key, id, 'pick');
    } else if (button.hasAttribute('data-custom-save')) {
      const custom = draft.trim();
      if (!custom) return;
      id = 'custom';
      if (!choice.ids.includes(id)) {
        const error = qHabitChange(flow.answers, key, id, 'pick');
        if (error) return showError(error);
      }
      qHabitStore(flow.answers, key, {...qHabitSelection(flow.answers, key), custom});
      draft = null;
    } else {
      if (!id) return;
      const error = qHabitChange(flow.answers, key, id, habitPromote ? 'promote' : 'pick');
      if (error) return showError(error);
    }
    const oldNeedle = body.querySelector('.q-habit-needle');
    const previousAngle = oldNeedle && getComputedStyle(oldNeedle).transform;
    body.innerHTML = qHabitChoices(flow.answers, key, draft);
    addTextPreviews(body);
    const needle = body.querySelector('.q-habit-needle');
    if (needle && previousAngle && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      needle.animate([{transform: previousAngle}, {transform: getComputedStyle(needle).transform}], {duration: 260, easing:'ease-out'});
    }
    const focusTarget = !id ? body.querySelector('[data-habit-custom]')
      : id === 'custom' ? body.querySelector('[data-custom-edit]')
      : body.querySelector('[data-habit-pick="' + id + '"]');
    focusTarget?.focus({preventScroll: !!id && id !== 'custom'});
    refresh();
    if (changed) {
      qCacheDraft(flow);
      qSaveDraft(flow);
    }
  };
  body.oninput = event => {
    if (!event.target.matches('[data-habit-custom]')) return;
    body.querySelector('[data-custom-save]').disabled = !event.target.value.trim();
    showError('');
  };
  body.onkeydown = event => {
    if (!event.target.matches('[data-habit-custom]') || event.isComposing) return;
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    body.querySelector(event.key === 'Enter' ? '[data-custom-save]' : '[data-custom-cancel]').click();
  };
}
