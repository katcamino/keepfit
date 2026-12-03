const pulseMode = location.pathname.startsWith('/keepfit/');
const basePath = pulseMode ? '/keepfit/' : '/';
const questionnairePath = basePath + 'anketa';
const dashboardPath = pulseMode ? basePath + 'app' : basePath;
const storyFrameUrl = file => `${basePath}assets/intro/story/${file}.jpg`;
const courtFrameFiles = ['1-pose-1', '1-pose-2'];
const launchUrl = new URL(location.href);
const pulseToken = pulseMode ? launchUrl.searchParams.get('sso') : null;
if (pulseToken !== null) {
  launchUrl.searchParams.delete('sso');
  history.replaceState(null, '', launchUrl.pathname + launchUrl.search + launchUrl.hash);
}
let bgpTeamCount = 2;
let state=null,tab='home',err='',expertCategory='Все',expertSearch='',expertSelected=null,teamReveal=false;const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));async function api(path,data){let r=await fetch(basePath+'api/'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});let j=await r.json();if(!r.ok)throw Error(j.error||'Ошибка');return j}async function act(path,data){try{state=await api(path,data);if(path==='questionnaire_cancel')teamReveal=false;err='';render()}catch(e){err=e.message;render()}}function bgpSectionsLocked(){return state?.me?.role!=='admin'&&state?.questionnaire?.completed&&(state?.distribution?.status!=='approved'||!state?.me?.team)}function go(t){if(bgpSectionsLocked()&&['chat','rating','team','experts'].includes(t))return;tab=t;render();scrollTo(0,0)}const nav=[['home','⌂','Главная'],['chat','◉','Чат'],['rating','▥','Рейтинг'],['team','♧','Команда'],['experts','✦','Эксперт']];
const card = (title, body) => `<section class="adm-card adm-card-accent"><h2>${title}</h2>${body}</section>`;
const statCard = (title, icon, body) => `<section class="adm-card adm-card-accent stat-card"><span class="stat-icon" aria-hidden="true">${icon}</span><h2>${title}</h2>${body}</section>`;

function questionnaireBadge(status) {
  if (status?.completed) return '<span class="act-badge-ok">Заполнена</span>';
  if (status?.draft) return '<span class="act-badge-warning">Черновик</span>';
  return '<span class="muted">Не заполнена</span>';
}

function toggleTheme(button) {
  const light = document.documentElement.dataset.theme !== 'light';
  if (light) document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  try { localStorage.setItem('bgp_theme', light ? 'light' : 'dark'); } catch {}
  $('meta[name="theme-color"]').content = light ? '#dedad6' : '#0c0d0c';
  button.setAttribute('aria-pressed', String(light));
}

function header(user) {
  return `<header class="top">
    ${user ? `<button class="burger-btn icon-btn" type="button" aria-label="Открыть меню" aria-haspopup="dialog" aria-controls="mobile-nav" onclick="$('#mobile-nav').showModal()">☰</button>` : ''}
    <div>
      <div class="logo"><span class="logo-mark">BGP</span> Будь в форме</div>
      ${user ? `<div class="muted small nav-meta">${esc(state.season)} · ${esc(user.team || 'Команда не назначена')}</div>` : ''}
    </div>
    <button class="icon-btn" type="button" title="Светлая тема" aria-label="Светлая тема" aria-pressed="${document.documentElement.dataset.theme === 'light'}" onclick="toggleTheme(this)">☼</button>
  </header>`;
}

function navigation(user) {
  const locked = bgpSectionsLocked();
  const entries = user.role === 'admin' ? [...nav, ['admin', '⚙', 'Админка']] : nav;
  return `<nav class="nav" aria-label="Разделы приложения">${entries.map(([id, icon, title]) =>
    `<button class="${tab === id ? 'active' : ''}" ${tab === id ? 'aria-current="page"' : ''}
      ${locked && id !== 'home' ? 'disabled title="Доступно после распределения по командам"' : ''}
      onclick="go('${id}')"><span class="nav-icon" aria-hidden="true">${icon}</span>${title}</button>`
  ).join('')}<button class="nav-exit" onclick="logout()">Выйти</button></nav>`;
}

function showModal(title, body, closeLabel = 'Закрыть', extraClass = '') {
  const dialog = document.createElement('dialog');
  dialog.className = `adm-card adm-card-accent modal-card modal-backdrop ${extraClass}`;
  dialog.setAttribute('aria-labelledby', 'modal-title');
  dialog.innerHTML = `<h2 id="modal-title">${title}</h2>${body}<form method="dialog"><button class="btn-primary">${closeLabel}</button></form>`;
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), {once: true});
  dialog.showModal();
}

matchMedia('(max-width: 860px)').addEventListener('change', event => {
  if (!event.matches) $('#mobile-nav[open]')?.close();
});

function renderWelcomeBanners(startPath = questionnairePath) {
  const benefits = [
    ['Знакомства по интересам', 'Найдёшь среди коллег тех, с кем вас объединяет больше, чем профессия.'],
    ['Поддержка команды', 'Сможешь делиться успехами и трудностями.'],
    ['Обмен опытом', 'Узнаешь вдохновляющие истории коллег, их достижения и интересы. Поделишься своей экспертизой.'],
    ['Индивидуальный набор целей', 'Проверишь, что можно изменить за 21 день.'],
    ['Привычки под свой график', 'Начнёшь с одного шага в день.'],
    ['Шанс выиграть авиабилет', 'Главный приз программы.'],
  ];
  $('#app').innerHTML = `<main class="welcome-banners" aria-label="Знакомство с программой «Будь в форме BGP»">
    <div class="welcome-banners__artwork welcome-banners__hero">
      <img src="assets/intro/1.webp?v=2" width="1789" height="879" alt="63 дня заботы о себе. Три марафона, чтобы сформировать привычки, найти единомышленников и поддержать друг друга.">
      <div class="welcome-banners__phone-light welcome-banners__phone-light--left" aria-hidden="true"></div>
      <div class="welcome-banners__phone-light welcome-banners__phone-light--right" aria-hidden="true"></div>
    </div>
    <div class="welcome-banners__artwork welcome-banners__program">
      <img src="assets/intro/2.webp?v=2" width="1678" height="937" alt="Три марафона по 21 дню. Выбери по одной цели на тему питания, движения и восстановления.">
      <div class="welcome-banners__track-light" aria-hidden="true"></div>
      <div class="welcome-banners__goal-light" aria-hidden="true"></div>
    </div>
    <div class="welcome-banners__race">
      <img src="assets/intro/3.webp" width="1572" height="885" alt="Как проходит марафон: выбираешь цели, находишь команду, ежедневно отмечаешь прогресс и участвуешь в жизни программы.">
      <span class="welcome-banners__car-cover" aria-hidden="true"></span>
      <span class="welcome-banners__car" aria-hidden="true"></span>
    </div>
    <div class="welcome-banners__artwork welcome-banners__experts">
      <img src="assets/intro/4.webp" width="1576" height="782" alt="Экспертами по здоровым привычкам станут коллеги, готовые поделиться опытом.">
      <div class="welcome-banners__expert-underline" aria-hidden="true"></div>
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
  const finish = $('.welcome-banners__finish');
  if (startPath === questionnairePath && state.me.role !== 'admin' &&
      state.questionnaire.can_edit && !state.questionnaire.completed && !state.questionnaire.draft) {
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
  document.querySelectorAll('.welcome-banners > :not(.welcome-banners__finish), .welcome-banners__tile')
    .forEach(element => observer.observe(element));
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
    history.pushState(null, '', start.href);
    if (!animate) {
      blackout.remove();
      renderProductIntro(images).focus({preventScroll: true});
      return;
    }
    const next = renderProductIntro(images, true);
    const art = $('.product-intro__art');
    const reveal = {delay: 250, duration: 700, easing: 'ease-out', fill: 'both'};
    const zoom = art.animate({transform: ['scale(1)', 'scale(1.035)']}, reveal);
    await blackout.animate({opacity: [1, 0]}, reveal).finished;
    blackout.remove();
    next.disabled = false;
    if (next.isConnected && document.activeElement === document.body) {
      next.focus({preventScroll: true});
    }
    next.addEventListener('click', () => zoom.cancel(), {once: true});
  });
}

window.addEventListener('popstate', () => {
  if (state) render();
});

function renderProductIntro(courtImages, entering = false) {
  const scenes = [
    [1, 'Юрист завершает речь за трибуной и протягивает руку к слушателям. Коллега показывает большой палец.'],
    [2, 'Вечером юрист закрывает папку с делом.'],
    [3, 'Дома он кладёт ключи на тумбочку.'],
    [4, 'Он садится в кресло. Пуговица отлетает, вырастает на переднем плане и ухмыляется. Герой смотрит на рубашку, затем закатывает глаза от досады.'],
    [6, 'Он открывает холодильник и закатывает глаза. В мыслях сменяются тарелки, но на каждой снова яичница, сосиски и хлеб.'],
    [7, 'Герой в рубашке берёт пачку чипсов и улыбается зрителю. Он вскрывает пачку, откусывает чипс, а затем морщится и хватается за живот.'],
    [8, 'Он в ужасе смотрит на шкалу «Здоровье». Осталась одна красная отметка.'],
    [9, 'Механик дважды стучит в дверь: «Тук-тук!»'],
    [10, 'Герой открывает дверь. Он выглядит болезненно и грустно, держится за живот. Механик говорит: «Мы вам поможем».'],
    [11, 'Сервисная карта: питание, движение, восстановление.'],
  ];
  const details = [
    '<span class="intro-detail intro-verdict">Дело выиграно!</span>',
    '',
    '<span class="intro-detail intro-keys">дзынь!</span>',
    '<span class="intro-detail intro-pop">щёлк!</span><span class="intro-button"><i></i></span>',
    `<div class="intro-meals">${[1, 2, 3].map(meal =>
      `<img src="assets/intro/story/6-meal-${meal}.jpg" alt="">`).join('')}</div>`,
    '<span class="intro-detail intro-spark">✦</span>',
    '<div class="intro-health"><div class="intro-gauge"><i></i><i></i><i></i><i></i><i></i></div><span>Здоровье</span></div>',
    '<span class="intro-knocks"><span>Тук</span><span>-тук!</span></span><span class="intro-knock-impact"></span>',
    '<span class="intro-speech">Мы вам поможем</span>',
    '',
  ];
  $('#app').innerHTML = `<main class="product-intro" aria-label="Знакомство с программой «Будь в форме BGP»">
    <p class="product-intro__progress" aria-hidden="true"></p>
    <div class="product-intro__scene">
      <div class="product-intro__art"></div>
      <p class="product-intro__description sr-only" role="status"></p>
    </div>
    <button class="product-intro__next" type="button" aria-label="Следующий кадр" ${entering ? 'disabled' : ''}>
      <span>Коснись экрана, чтобы продолжить</span>
    </button>
    <button class="product-intro__join" type="button" hidden>
      <span class="product-intro__power" aria-hidden="true"></span>
      <span class="product-intro__join-label">Запустить диагностику</span>
      <span class="product-intro__ignition" aria-hidden="true"></span>
    </button>
  </main>`;

  const art = $('.product-intro__art');
  const description = $('.product-intro__description');
  const progress = $('.product-intro__progress');
  const next = $('.product-intro__next');
  const join = $('.product-intro__join');
  const artwork = {
    1: courtFrameFiles,
    4: ['4-pose-1', '4-pose-2', '4-annoyed', '4-eye-roll'],
    6: ['6-pose-1', '6-pose-2', '6-reaction'],
    7: ['7-cupboard', '7-grab-chips', '7-smile', '7-open-bag', '7-bite', '7-stomach'],
    8: ['8-health'],
    9: ['9-knock-ready', '9-door-knock'],
    10: ['10-door-ajar', '10-door-opening', '10-mechanic-door'],
    11: ['10-service'],
  };
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const frameFiles = frame => artwork[frame] ?? [String(frame)];
  const knock = new Audio(basePath+'assets/intro/story/door-knock.wav');
  // These are the two impact onsets in door-knock.wav, in seconds.
  const knockOnsets = [0.08, 0.33];
  let index = 0;
  let upcoming = [];

  function playKnocks(image) {
    function syncKnocks(readTime) {
      function update() {
        if (!art.contains(image)) return;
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
    art.classList.toggle('portrait-art', Boolean(artwork[frame]));
    art.innerHTML = `<div class="product-intro__effects" aria-hidden="true">${details[index]}</div>`;
    const prepared = index === 0 ? courtImages : null;
    const image = prepared?.at(-1) ?? new Image();
    image.className = 'product-intro__image';
    image.alt = caption;
    if (!prepared) image.src = storyFrameUrl(files.at(-1));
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
      if (!art.contains(image)) return;
      art.classList.add('is-playing');
      if (frame === 9) playKnocks(image);
    });
    progress.textContent = `${position} / ${scenes.length}`;
    description.textContent = `Кадр ${position} из ${scenes.length}. ${caption}`;

    if (index === scenes.length - 1) {
      next.hidden = true;
      art.append(join);
      join.hidden = false;
      join.focus({preventScroll: true});
      upcoming = [];
      return;
    }
    const nextFiles = frameFiles(scenes[position][0]);
    upcoming = (motion.matches ? nextFiles : nextFiles.slice(-1)).map(file => {
      const preload = new Image();
      preload.src = storyFrameUrl(file);
      return preload;
    });
  }

  join.addEventListener('click', async () => {
    if (join.getAttribute('aria-disabled') === 'true') return;
    join.setAttribute('aria-disabled', 'true');
    join.querySelector('.product-intro__join-label').textContent = 'Запуск диагностики…';
    description.textContent = 'Запуск диагностики. Первая система — питание.';

    if (motion.matches) {
      await join.querySelector('.product-intro__ignition').animate(
        {transform: ['scaleX(0)', 'scaleX(1)']},
        {duration: 700, easing: 'ease-out', fill: 'forwards'},
      ).finished;
    }

    if (!join.isConnected) return;
    history.pushState({launchDiagnostics: true}, '', `${questionnairePath}?start=1`);
    render();
  });

  next.addEventListener('click', () => {
    if (next.disabled || next.hidden) return;
    if (scenes[index][0] === 9) knock.pause();
    index++;
    showFrame();
  });
  showFrame();
  scrollTo({top: 0, left: 0, behavior: 'instant'});
  return next;
}
function render() {
  if (!state && pulseMode) {
    $('#app').innerHTML = `<main class="login-shell mx-auto"><section class="login adm-card adm-card-accent">
      <h1>Будь в форме</h1>
      <p role="status">${esc(err || 'Для доступа нужна учётная запись Pulse.')}</p>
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
      try { state = await api('login', Object.fromEntries(new FormData(e.target))); err = ''; }
      catch (error) { err = error.message; }
      render();
    };
    return;
  }
  const user = state.me;
  const questionnaire = state.questionnaire;
  if (pulseMode && location.pathname === basePath) {
    const needsQuestionnaire = user.role !== 'admin' && !questionnaire.completed && questionnaire.can_edit;
    renderWelcomeBanners(needsQuestionnaire ? questionnairePath : dashboardPath);
    return;
  }
  if (bgpSectionsLocked() && ['chat', 'rating', 'team', 'experts'].includes(tab)) tab = 'home';
  if (user.role !== 'admin' && (!state.questionnaire.completed || location.pathname === questionnairePath) && state.questionnaire.can_edit) {
    const started = state.questionnaire.draft || (location.pathname === questionnairePath && new URLSearchParams(location.search).get('start') === '1');
    if (!state.questionnaire.completed && !started) {
      if (pulseMode || location.pathname === questionnairePath) renderProductIntro();
      else renderWelcomeBanners();
      return;
    }
    $('#app').innerHTML = questionnairePage();
    bindQuestionnaire();
    return;
  }
  if (location.pathname === questionnairePath && state.questionnaire.completed && !state.questionnaire.can_edit) history.replaceState(null, '', dashboardPath);
  $('#app').innerHTML = `<div class="shell">${header(user)}
    <div class="layout">
      <aside class="side">${navigation(user)}</aside>
      <main class="main">${err ? `<p class="error" role="alert">${esc(err)}</p>` : ''}${page()}</main>
    </div>
    <dialog id="mobile-nav" class="mobile-nav adm-card modal-card modal-backdrop" aria-labelledby="drawer-title">
      <div class="flex items-center justify-between gap-2 mb-4"><span id="drawer-title" class="logo">Будь в форме</span>
        <form method="dialog"><button class="icon-btn" aria-label="Закрыть меню">×</button></form>
      </div>${navigation(user)}
    </dialog>
  </div>`;
  bindForms();
}

function teamSortingPage(u){const names=state.team_names||[];return `<div class="sorting-scene adm-card adm-card-accent"><div class="sorting-copy"><div class="eyebrow">РАСПРЕДЕЛЕНИЕ ПО КОМАНДАМ</div><h1>Распределяющая <em>Шляпа</em></h1><p>Она учитывает твои цели и интересы и подбирает команду с похожими привычками.</p><div class="sorting-facts"><p>⚡ Учитывает твои цели и интересы</p><p>♧ Создает сбалансированные команды</p><p>★ Объединяет участников со схожими интересами</p></div><button class="sorting-button btn-primary" onclick="spinTeamWheel()">✧ &nbsp; Узнать, в какой я команде →</button><small>Результат уже определен системой. Колесо не меняет распределение.</small></div><div class="sorting-art"><div class="hat-art">🎩</div><div class="wheel-pointer">▼</div><div class="team-wheel" id="team-wheel">${names.map((n,i)=>`<div class="wheel-label" style="--a:${i*36+18}deg;"><span>⚑<br>${esc(n)}</span></div>`).join('')}<div class="wheel-center">BGP</div></div></div></div>`}
function spinTeamWheel(){const wheel=document.getElementById('team-wheel');if(!wheel||wheel.dataset.spinning)return;wheel.dataset.spinning='1';const index=Math.max(0,(state.team_names||[]).indexOf(state.me.team));wheel.style.transform=`rotate(${1800-index*36-18}deg)`;document.querySelector('.sorting-button').disabled=true;setTimeout(()=>{teamReveal=true;render();scrollTo(0,0)},2800)}
function teamResultPage(u,members){return `<div class="sorting-scene adm-card adm-card-accent result-scene"><div class="sorting-copy"><div class="eyebrow">ПОДБОР КОМАНД</div><h1>Шляпа выбрала <em>тебе команду!</em></h1><p>На основе твоих ответов мы подобрали команду с близкими целями и интересами.</p><div class="team-avatars">${members.slice(0,5).map(x=>`<span title="${esc(x.name)}">${esc((x.name||'?').slice(0,1))}</span>`).join('')}${members.length>5?`<span>+${members.length-5}</span>`:''}</div><div class="sorting-facts"><p>◎ Похожие цели и интересы</p><p>♧ Сбалансированный состав</p><p>▥ Учет отделов и локаций</p></div><button class="sorting-button btn-primary" onclick="enterAssignedTeam()">Перейти к команде →</button></div><div class="sorting-art"><div class="hat-art">🎩</div><div class="result-plaque adm-card"><span>Твоя команда</span><strong>${esc(u.team)}</strong><span>${members.length} участников</span></div></div></div>`}
async function enterAssignedTeam(){try{state=await api('distribution_reveal_seen',{});teamReveal=false;tab='team';render();scrollTo(0,0)}catch(e){err=e.message;render()}}
function page(){let u=state.me,p=u.progress,days=state.successful_days||0;let members=state.users.filter(x=>u.team&&x.team===u.team&&x.role!=='admin');if(tab==='home'){if(u.role!=='admin'&&state.distribution?.status==='approved'&&u.team&&!state.distribution.reveal_seen){return teamReveal?teamResultPage(u,members):teamSortingPage(u)};if(u.role!=='admin'&&state.questionnaire.completed&&!u.team&&!teamReveal)return `<div class="hero"><h1>Анкета принята!</h1><p class="muted">Спасибо! Мы изучаем цели участников и скоро распределим всех по командам. Когда команды будут сформированы, ты увидишь свою здесь.</p></div>${state.questionnaire.can_edit?card('Анкета',`<a href="${questionnairePath}">Изменить ответы</a>`):''}`;let monday=new Date();monday.setDate(monday.getDate()-(monday.getDay()+6)%7);let dates=Array.from({length:7},(_,i)=>{let d=new Date(monday);d.setDate(monday.getDate()+i);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')});return `<div class="hero"><div class="muted">Привет, ${esc(u.name)}!</div><h1>Мой прогресс</h1><div class="muted">Моя цель – ${esc(u.goal)}</div></div>${card('Мой день',`<p class="muted">${state.habits.map(h=>`${esc(h.name)}: ${state.checks.find(x=>x.date===localDay()&&String(x.habit||state.habits[0].id)===h.id)?.done===true?'Выполнено':state.checks.some(x=>x.date===localDay()&&String(x.habit||state.habits[0].id)===h.id)?'Не получилось':'Не отмечено'}`).join(' · ')}</p><button class="btn-secondary" onclick="go('chat')">Отметить в чате</button>`)}${card('Моя неделя',`<div class="days">${dates.map(d=>`<div style="text-align:center"><button class="day ${state.checks.some(x=>x.date===d&&x.done)?'done':''}" onclick="go('chat')">${state.checks.some(x=>x.date===d&&x.done)?'✓':'·'}</button><div class="small muted">${new Date(d+'T12:00:00').toLocaleDateString('ru',{weekday:'short'})}</div></div>`).join('')}</div>`)}<div class="cards">${statCard('Личный прогресс','↗',`<div class="stat-value">${p}%</div><div class="bar"><i style="width:${p}%"></i></div><div class="muted small">${days} успешных дней из 21</div>`)}${statCard('Команда','♧',`<div class="stat-value">${state.teams.find(t=>t.name===u.team)?.progress??0}%</div><div class="muted small">${esc(u.team||'Не назначена')}</div>`)}</div>${card('Ачивки',`<div class="ach">${u.achievements.slice(0,3).map(a=>`<div class="achievement ${a.unlocked?'':'off'}"><div class="emoji">${a.emoji}</div>${a.days} дней</div>`).join('')}</div><p><button class="btn-secondary" onclick="go('achievements')">Все достижения</button></p>`)}${card('Мои показатели',`<div class="cards metric-grid">${metricForm('steps','Шаги','Количество шагов')}${metricForm('weight','Вес','Вес, кг')}</div><p class="muted small">Показатели сохраняются в базе. История доступна ниже.</p>${state.metrics.slice(-6).reverse().map(x=>`<div class="item">${x.type==='steps'?'Шаги':'Вес'}: <b>${x.value}</b> <span class="muted small">${x.date}</span>${x.photo?` <a target="_blank" rel="noopener" href="${basePath}api/metric_photo?id=${encodeURIComponent(x.photo)}">Посмотреть фото</a>`:''}</div>`).join('')}`)}${card('Главный приз',`<div class="stat-value">${u.chances} из 7</div><p class="muted">Мои шансы на розыгрыш</p><button class="btn-secondary" onclick="go('draw')">Посмотреть шансы</button>`)}`}
if(tab==='chat')return botPage();
if(tab==='rating'){const ranked=(key)=>{let xs=state.users.filter(x=>x.role!=='admin').sort((a,b)=>(b[key]||0)-(a[key]||0));let last=null,place=0;return xs.map((x,i)=>{if(x[key]!==last){place=i+1;last=x[key]}return `<div class="item flex ${x.id===u.id?'my-rank':''}"><span>${place}. ${x.id===u.id?'Вы':'Участник'}</span><b>${x[key]||0}${key==='progress'?'%':''}</b></div>`}).join('')};return `<div class="hero"><h1>Рейтинг</h1></div>${card('Команды',state.teams.map((x,i)=>`<div class="item flex"><span>${i+1}. ${esc(x.name)}</span><b>${x.progress}%</b></div>`).join('')||'Команды еще не сформированы')}${card('Общий рейтинг',ranked('progress'))}${card('Рейтинг шансов',ranked('chances'))}`;}
if(tab==='team')return `<div class="hero"><h1>Твоя команда</h1><p class="muted">${esc(u.team||'Пока не назначена')}</p></div>${card('Участники',members.map(x=>{const expert=state.experts.some(e=>e.active!==false&&e.user_id===x.id);return `<div class="item"><b>${esc(x.name)}</b> ${expert?'<span class="act-badge-ok">Эксперт</span>':''}<span class="muted"> · ${x.progress}%</span></div>`}).join('')||'Участники пока не распределены')}`;
if(tab==='achievements')return `<div class="hero"><h1>Мои достижения</h1></div>${card('Ачивки',`<div class="ach">${u.achievements.map(a=>`<div class="achievement ${a.unlocked?'':'off'}"><div class="emoji">${a.emoji}</div>${a.days} дней<br><span class="small muted">${a.unlocked?'Получено':'Не получено'}</span></div>`).join('')}</div>`)}`;
if(tab==='draw')return `<div class="hero"><h1>Розыгрыш главного приза</h1></div>${card('Мои шансы',`<div class="stat-value">${u.chances} из 7</div><div class="days">${Array.from({length:7},(_,i)=>`<span class="day ${i<u.chances?'done':''}" style="display:grid;place-items:center">${i+1}</span>`).join('')}</div><p class="muted">${state.draw.finalized?'Шансы финализированы':'Шансы предварительные. Правила дополнительных начислений утверждаются организатором.'}</p>`)}${card('Рейтинг шансов',state.users.filter(x=>x.role!=='admin').sort((a,b)=>b.chances-a.chances).map((x,i)=>`<div class="item flex ${x.id===u.id?'my-rank':''}"><span>${i+1}. ${x.id===u.id?'Вы':'Участник'}</span><b>${x.chances}</b></div>`).join(''))}`;
if(tab==='experts')return expertsPage();
if(tab==='admin'&&u.role==='admin')return `<div class="hero"><h1>Админ-панель</h1><p class="muted">Управление участниками и результатами</p></div>${pulseMode?'':card('Создать пользователя',`<form data-api="user_create" class="form"><input class="field-input" name="name" placeholder="Имя" required><input class="field-input" name="login" placeholder="Логин" required><input class="field-input" name="password" placeholder="Пароль (от 8 символов)" required><input class="field-input" name="goal" placeholder="Цель"><button class="btn-primary">Создать</button></form>`)}${questionnaireAdmin()}${card('Участники',`<div class="scroll"><table class="admin-table"><tr><th>Имя</th><th>Логин</th><th>Команда</th><th>Прогресс</th><th>Шансы</th><th>Анкета</th></tr>${state.users.filter(x=>x.role!=='admin').map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.login)}</td><td>${esc(x.team)}</td><td>${x.progress}%</td><td><input class="field-input" type="number" min="0" max="7" value="${x.chances}" onchange="act('chances',{id:'${x.id}',value:+this.value})"></td><td>${questionnaireBadge(state.questionnaire_statuses.find(q=>q.id===x.id))}</td></tr>`).join('')}</table></div>`)}${card('Розыгрыш',`<p>${state.draw.finalized?'Финализирован':'Не финализирован'}</p><button class="btn-primary" ${state.draw.finalized?'disabled':''} onclick="if(confirm('Зафиксировать шансы?'))act('draw',{})">Финализировать шансы</button>${state.draw.finalized?` <button class="btn-secondary btn-danger" onclick="if(confirm('Отменить финализацию шансов? Расчет снова станет доступен для изменений.'))act('draw_cancel',{})">Отменить финализацию шансов</button>`:''}`)}${card('Эксперты · управление',adminExperts())}${card('Уведомления',`<form class="form" data-api="notice"><input class="field-input" name="text" placeholder="Текст уведомления" required><button class="btn-primary">Опубликовать</button></form>${state.notices.map(x=>`<div class="item">${esc(x.text)} <span class="muted small">${x.date}</span>${x.photo?` <a target="_blank" rel="noopener" href="${basePath}api/metric_photo?id=${encodeURIComponent(x.photo)}">Посмотреть фото</a>`:''}</div>`).join('')}`)}`;return `<div class="hero"><h1>Будь в форме</h1></div>${card('Уведомления',state.notices.map(x=>`<div class="item">${esc(x.text)}</div>`).join('')||'Нет уведомлений')}`}

function expertQuestion(id){const x=state.experts.find(e=>e.id===id);if(!x)return;const question=prompt('Ваш вопрос эксперту '+x.name+':');if(question&&question.trim())act('expert_question',{id,question:question.trim()})}
function expertEdit(x){return `<form data-api="expert_self" class="form"><input type="hidden" name="id" value="${esc(x.id)}"><label class="field-wrap"><span class="field-label">Спроси меня про…</span><textarea class="field-input" name="help" required maxlength="600">${esc(x.help)}</textarea></label><label class="field-wrap"><span class="field-label">Компетенции</span><textarea class="field-input" name="competencies" maxlength="600">${esc(x.competencies||'')}</textarea></label><label class="field-wrap"><span class="field-label">Основание экспертности</span><select class="field-input" name="basis"><option value="professional" ${x.basis==='professional'?'selected':''}>Профессиональные знания</option><option value="personal" ${x.basis==='personal'?'selected':''}>Личный опыт</option></select></label><button class="btn-primary">Сохранить профиль</button></form>`}
function expertsPage(){const categories=['Питание','Движение','Восстановление'];const experts=(state.experts||[]).filter(x=>x.active!==false);if(expertSelected!==null){const x=experts.find(e=>e.id===expertSelected);if(!x){expertSelected=null;return expertsPage()}const own=x.user_id===state.me.id;return `<div class="expert-view"><button class="btn-secondary" onclick="expertSelected=null;render()">← Все эксперты</button><div class="expert-detail adm-card adm-card-accent"><div class="expert-avatar big">${esc((x.name||'?').slice(0,1))}</div><div><span class="act-badge-ok">${esc(x.category)}</span><h1>${esc(x.name)}</h1><h2>Спроси меня про…</h2><p>${esc(x.help)}</p><h2>Основание экспертности</h2><p>${x.basis==='professional'?'Профессиональные знания':x.basis==='personal'?'Личный опыт':'Не указано'}</p>${x.competencies?`<h2>Компетенции</h2><p>${esc(x.competencies)}</p>`:''}<h2>Тематические ачивки</h2><div class="ach">${(x.achievements||[]).filter(a=>a.category===x.category).map(a=>`<span class="act-badge-ok">${esc(a.emoji||'★')} ${esc(a.title)}</span>`).join('')||'<p class="muted">Пока нет тематических ачивок</p>'}</div><button class="btn-primary" onclick="expertQuestion('${x.id}')">Задать вопрос</button>${own?`<h2>Редактировать профиль</h2>${expertEdit(x)}`:''}</div></div></div>`}
const visible=experts.filter(x=>(expertCategory==='Все'||x.category===expertCategory)&&x.name.toLocaleLowerCase('ru').includes(expertSearch.toLocaleLowerCase('ru')));return `<div class="expert-heading"><div><h1>Эксперты BGP</h1><p class="muted">Получай поддержку и советы от экспертов по теме марафона</p></div><input id="expert-search" class="field-input expert-search" type="search" placeholder="Поиск по имени..." value="${esc(expertSearch)}" oninput="expertSearch=this.value;updateExperts()" aria-label="Поиск по имени"></div><div class="expert-tabs">${categories.map((c,i)=>`<button class="expert-tab btn-secondary ${expertCategory===c?'chosen':''}" onclick="expertCategory=expertCategory==='${c}'?'Все':'${c}';render()"><span>${['♜','⚒','☾'][i]}</span>${c}</button>`).join('')}</div><div id="expert-results">${expertResults(visible,categories)}</div>`}
function expertResults(visible,categories){return categories.map(c=>{const items=visible.filter(x=>x.category===c);return items.length?`<section class="expert-section"><h2>${c}</h2><div class="expert-grid">${items.map(x=>`<article class="expert-tile adm-card adm-card-accent"><button class="expert-open icon-btn" onclick="expertSelected='${x.id}';render()" aria-label="Открыть профиль ${esc(x.name)}">›</button><div class="expert-avatar">${esc(x.name.slice(0,1))}</div><div class="expert-tile-body"><h3>${esc(x.name)}</h3><p class="muted small">Спроси меня про… ${esc(x.help)}</p><button class="expert-link btn-secondary" onclick="expertQuestion('${x.id}')">Задать вопрос</button></div></article>`).join('')}</div></section>`:''}).join('')||'<p class="muted">По вашему запросу эксперты не найдены.</p>'}
function adminExperts(){return `<form data-api="expert_admin" class="form"><input type="hidden" name="operation" value="create"><input class="field-input" name="name" placeholder="Имя эксперта" required><select class="field-input" name="category"><option>Питание</option><option>Движение</option><option>Восстановление</option></select><select class="field-input" name="user_id"><option value="">Без привязки к аккаунту</option>${state.users.filter(u=>u.role!=='admin').map(u=>`<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('')}</select><input class="field-input" name="help" placeholder="Спроси меня про…" required><select class="field-input" name="basis"><option value="">Основание экспертности</option><option value="professional">Профессиональные знания</option><option value="personal">Личный опыт</option></select><button class="btn-primary">Назначить эксперта</button></form>${state.experts.map(x=>`<div class="item"><b>${esc(x.name)}</b> · ${esc(x.category)} · ${x.active===false?'Отключен':'Активен'}<form class="form" data-api="expert_admin"><input type="hidden" name="operation" value="update"><input type="hidden" name="id" value="${esc(x.id)}"><input class="field-input" name="name" value="${esc(x.name)}" required><select class="field-input" name="category">${['Питание','Движение','Восстановление'].map(c=>`<option ${x.category===c?'selected':''}>${c}</option>`).join('')}</select><select class="field-input" name="user_id"><option value="">Без привязки</option>${state.users.filter(u=>u.role!=='admin').map(u=>`<option value="${esc(u.id)}" ${x.user_id===u.id?'selected':''}>${esc(u.name)}</option>`).join('')}</select><input class="field-input" name="help" value="${esc(x.help)}" required><input class="field-input" name="competencies" value="${esc(x.competencies||'')}" placeholder="Компетенции"><select class="field-input" name="basis"><option value="">Не указано</option><option value="professional" ${x.basis==='professional'?'selected':''}>Профессиональные знания</option><option value="personal" ${x.basis==='personal'?'selected':''}>Личный опыт</option></select><select class="field-input" name="active"><option value="1" ${x.active!==false?'selected':''}>Включен</option><option value="0" ${x.active===false?'selected':''}>Отключен</option></select><button class="btn-secondary">Сохранить изменения</button></form></div>`).join('')}`}
function updateExperts(){const cats=['Питание','Движение','Восстановление'];const visible=(state.experts||[]).filter(x=>(expertCategory==='Все'||x.category===expertCategory)&&x.name.toLocaleLowerCase('ru').includes(expertSearch.toLocaleLowerCase('ru')));const target=document.getElementById('expert-results');if(target)target.innerHTML=expertResults(visible,cats)}

function metricForm(type,title,placeholder){return `<form data-api="metric" class="adm-card adm-card-accent" style="margin:0;padding:14px"><b>${title}</b><input type="hidden" name="type" value="${type}"><input class="field-input" style="margin:12px 0" name="value" type="number" step="${type==='steps'?'1':'0.1'}" placeholder="${placeholder}" required><label class="field-wrap"><span class="field-label">Фото (JPG, PNG, WEBP, до 4 МБ)</span><input class="field-input" name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label><button class="btn-primary" style="width:100%">Сохранить</button></form>`}function bindForms(){document.querySelectorAll('form[data-api]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();let v=Object.fromEntries(new FormData(f));if(f.dataset.api==='metric'){const file=f.querySelector('[name=photo]')?.files?.[0];if(file){if(file.size>4000000||!['image/jpeg','image/png','image/webp'].includes(file.type)){alert('Фото должно быть JPG, PNG или WEBP до 4 МБ');return}v.image=await new Promise((resolve,reject)=>{let reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)})}delete v.photo}act(f.dataset.api,v)})}function person(id){if(id!==state.me.id)return; if(!id)return;let x=state.users.find(u=>u.id===id);if(x)alert(x.name+'\n'+x.achievements.filter(a=>a.unlocked).map(a=>a.emoji+' '+a.days+' дней').join('\n')||'Пока нет достижений')}async function logout(){await api('logout',{});questionnaire=null;state=null;tab='home';render()}(pulseToken ? api('pulse_login', {token: pulseToken}) : api('state')).then(x=>{state=x;render()}).catch(error=>{if(pulseMode) err=error.message;render()});
if('serviceWorker' in navigator) navigator.serviceWorker.register(basePath+'sw.js').catch(()=>{});


const questionnaireGoals={nutrition:['Снизить вес за счет дефицита калорий','Питаться сбалансировано','Регулярно пить воду','Разнообразить рацион','Наладить режим питания','Сократить количество нежелательных продуктов в рационе'],movement:['Увеличить количество шагов','Сократить время непрерывного сидения','Добавить разминку или танцевальную паузу','Придерживаться плана тренировок (силовые/кардио/гибкость)','Регулярно заниматься выбранным видом спорта'],recovery:['Спать свою норму часов','Выстроить режим сна','Убирать гаджеты минимум за час до сна','Гулять неспешно на свежем воздухе минимум 30 минут в день','Практиковать осознанный отдых (медитацию, дыхательные техники) для восстановления сил']};const questionnaireGoalEmoji={nutrition:['⚖️','🥗','💧','🌈','🕒','🚫'],movement:['👟','🪑','💃','🏋️','🏅'],recovery:['😴','🛏️','📵','🌳','🧘']}
const Q=(title,options,type='radio',optional=false)=>({title,options,type,optional});
const questionnaireQuestions={nutrition:[
[Q('Знаете ли вы свою индивидуальную суточную норму калорий?',['Да, знаю','Нет, не знаю']),Q('Сколько килограммов вы хотели бы сбросить?',['1–2 кг','3–5 кг','6–10 кг','Более 10 кг','Пока не определился(ась)']),Q('Какой у вас сейчас вес? (необязательно, кг)',[],'number',true)],
[Q('Знакомы ли вы с принципом сбалансированной тарелки?',['Да, знаю','Нет, не знаю']),Q('Как часто сейчас вам удается собирать сбалансированную тарелку?',['Каждый основной прием пищи','Хотя бы раз в день','Несколько раз в неделю','Редко, не придерживаюсь','Не знаю, что считать сбалансированной тарелкой'])],
[Q('Знаете ли вы свою индивидуальную потребность в жидкости?',['Да, знаю','Нет, не знаю']),Q('Сколько стаканов воды вы выпиваете в среднем за день?',['Около 0–3 стаканов','Более 3 стаканов, но меньше своей индивидуальной нормы','Выпиваю норму','Не знаю'])],
[Q('Как вы хотите разнообразить свой рацион?',['Пробовать новые, непривычные для меня ингредиенты','Пробовать новые блюда','Чередовать привычные продукты и блюда','Использовать новые сочетания ингредиентов']),Q('Насколько разнообразны продукты и блюда в вашем рацион сейчас?',['Однообразный рацион – чаще всего ем одни и те же продукты и блюда','Умеренно разнообразный рацион – периодически чередую привычные продукты и блюда, но редко пробую что-то другое','Разнообразный рацион – регулярно включаю разные продукты и блюда'])],
[Q('Есть ли у вас представление о том, какой режим питания вам нужен и полезен для вас?',['Да, знаю','Нет, не знаю']),Q('Что в своем текущем режиме питания вы хотели бы изменить? Например: есть в одно время, сократить перекусы и пропуски основных приемов пищи, не есть на ночь.',[],'text')],
[Q('Какие продукты или напитки вы хотите употреблять реже?',['Сладости и продукты с добавленным сахаром','Ультрапереработанные продукты','Энергетические напитки','Кофеиносодержащие напитки'],'multi'),Q('Знаете ли вы, какое количество выбранных продуктов или напитков допустимо для вас?',['Да, знаю','Нет, не знаю']),Q('Как часто вы употребляете выбранные продукты или напитки больше, чем планировали?',['Ежедневно','Еженедельно','Ежемесячно','Не знаю свою норму'])]],
movement:[
[Q('Знаете ли вы свою желаемую норму шагов?',['Да','Нет']),Q('Сколько шагов вы проходите в среднем за день?',['Менее 3 000','3 000–7 000','7 000–10 000','Более 10 000','Не отслеживаю'])],
[Q('Знаете ли вы, через сколько времени лучше подвигаться после непрерывного сидения?',['Да','Нет']),Q('Как часто в течение рабочего дня вы встаете из-за стола, чтобы немного подвигаться?',['Один раз в час или чаще','Каждые 2–3 часа','Практически весь рабочий день провожу сидя'])],
[Q('Как часто сейчас вы делаете разминку или танцевальную паузу?',['Ежедневно','Еженедельно','Редко или никогда'])],
[Q('Есть ли у вас план тренировок?',['Да, есть, и я регулярно ему следую','Да, есть, но не всегда его придерживаюсь','Нет, пока нет плана тренировок']),Q('Как часто сейчас вы тренируетесь?',['Три и более раз в неделю','Два раза в неделю','Один раз в неделю','Реже одного раза в неделю','Не занимаюсь'])],
[Q('Каким видом спорта вы хотите заниматься регулярно?',['Бег или велоспорт','Плавание','Командные виды спорта (футбол, волейбол, баскетбол)','Теннис, настольный теннис, бадминтон, падел','Танцы','Единоборства','Лыжи, сноуборд, коньки','Другой вид спорта']),Q('Есть ли у вас план тренировок?',['Да','Нет']),Q('Занимаетесь ли вы сейчас этим видом спорта?',['Да, регулярно','Редко','Пробовал(а), но пока не занимаюсь','Нет'])],[],[],[],[],[]],
recovery:[
[Q('Сколько часов вы обычно спите за ночь?',['Менее 4 часов','4–5 часов','6–7 часов','8–9 часов','Более 9 часов']),Q('Знаете ли вы, сколько часов сна вам необходимо для поддержания здоровья?',['Да, знаю','Нет, не знаю'])],
[Q('Насколько стабилен ваш режим сна сейчас?',['Ложусь и просыпаюсь примерно в одно время каждый день','Когда как','Ложусь и просыпаюсь в разное время']),Q('Определили ли вы для себя конкретное время, когда хотите ложиться спать и просыпаться?',['Да','Нет'])],
[Q('Определили ли вы для себя конкретное время, когда хотите откладывать устройство до отхода ко сну?',['Да','Нет']),Q('За какое время до сна вы сейчас откладываете устройства?',['Засыпаю с экраном в руках','За 30 минут','За 1 час','За 2 часа и больше'])],
[Q('Определили ли вы для себя, сколько времени хотите проводить на воздухе и/или на природе?',['Да','Нет']),Q('Сколько времени в обычный рабочий день вы проводите на воздухе и/или на природе?',['Менее 30 минут','30–60 минут','Более часа','2 часа и более']),Q('Сколько времени вы хотите ежедневно проводить на воздухе и/или на природе?',['15 минут','30 минут','45 минут','60 минут','Другое количество минут']),Q('Если выбрали другое количество, укажите минуты',[],'number',true)],
[Q('Какие способы расслабления вы хотели бы практиковать?',['Дыхательные упражнения','Медитация','Упражнения на расслабление мышц','Прослушивание спокойной музыки','Отдых в тишине без телефона и других отвлекающих факторов','Практики осознанности','Другое'],'multi'),Q('Как часто сейчас вы специально выделяете время, чтобы расслабиться и снять напряжение?',['Ежедневно','Несколько раз в неделю','Примерно раз в неделю','Реже одного раза в неделю','Практически никогда']),Q('Сколько времени вы готовы ежедневно уделять расслаблению?',['5 минут','10 минут','15 минут','20 минут и более'])]]};
const questionnaireActions={nutrition:['Придерживаться индивидуального плана питания с умеренным дефицитом калорий','Собирать хотя бы один основной прием пищи по принципу сбалансированной тарелки','Поддерживать достаточное потребление жидкости в течение дня с учетом индивидуальных потребностей','Чередовать привычные продукты и блюда','Придерживаться индивидуального режима питания','Соблюдать выбранное ограничение на сегодня'],movement:['Выполнять индивидуальную цель по количеству шагов или выбранной активности','Делать короткие двигательные перерывы в течение рабочего дня согласно индивидуальной норме','Выполнять выбранную разминку или танцевальную паузу в течение 5–10 минут','Выполнять запланированную тренировку или соблюдать день восстановления согласно индивидуальному плану','Выполнять запланированную тренировку или соблюдать день восстановления согласно индивидуальному плану'],recovery:['Выделять достаточно времени на ночной сон с учетом индивидуальной потребности','Придерживаться выбранного времени отхода ко сну и пробуждения','Откладывать телефон и другие экраны за выбранное время до сна','Проводить время на воздухе и/или на природе','Уделять время одному из выбранных способов расслабления','Выполнять хотя бы одно запланированное занятие для отдыха и восстановления']};
const qKeys = ['nutrition', 'movement', 'recovery'];
const qStages = ['Знакомство', 'Питание', 'Движение', 'Восстановление', 'Опыт и экспертность', 'Проверка плана'];
const qExperience = [['nutrition', 'Питание'], ['movement', 'Движение'], ['recovery', 'Сон и восстановление'], ['none', 'Пока нет такого опыта']];
const qExpert = [['yes', 'Да'], ['depends', 'Возможно, хочу узнать подробнее'], ['no', 'Пока нет']];
const qOffices = ['Москва', 'Санкт-Петербург', 'Пермь', 'Дубай'];
const qOtherMinutes = 'Другое количество минут';
const qNutritionChoices = [
  ['weight', 'Хочу изменить вес', 'Хочу комфортнее чувствовать себя в своем теле.', 'Понял. Учтём, что вы хотите изменить вес.'],
  ['healthier', 'Хочу питаться полезнее', 'Хочу, чтобы питание помогало мне лучше себя чувствовать.', 'Понял. Учтём, что вы хотите питаться полезнее.'],
  ['variety', 'Хочу получать больше удовольствия от еды', 'Надоело однообразное меню, хочется новых вкусов и блюд.', 'Понял. Вам хочется больше разнообразия и новых вкусов.'],
  ['satisfied', 'Меня все устраивает', 'Мне нравится, как я питаюсь сейчас.', 'Отлично, сохраним ваш текущий подход к питанию.']
];
const qGarageChoices = {
  nutrition: qNutritionChoices,
  movement: [
    ['movement-daily', 'Хочу больше двигаться в повседневной жизни', 'Слишком много времени провожу сидя, мне не хватает движения в течение дня.'],
    ['movement-training', 'Хочу заниматься своим физическим развитием', 'Хочу наладить тренировки, развивать силу, выносливость и гибкость, поддерживать или улучшать физическую форму.'],
    ['movement-sport', 'Хочу, чтобы спорт стал моим увлечением', 'Хочу найти занятие по душе, получать удовольствие от движения, осваивать новые навыки и достигать личных результатов.'],
    ['movement-satisfied', 'Меня все устраивает', 'Я доволен своей физической активностью.']
  ],
  recovery: [
    ['recovery-sleep', 'Хочу высыпаться и чувствовать себя бодрым', 'Меня не устраивает продолжительность или качество моего сна.'],
    ['recovery-stress', 'Хочу меньше испытывать напряжение', 'Мне сложно расслабляться, справляться со стрессом и переключаться с рабочих задач.'],
    ['recovery-rest', 'Хочу получать больше от своего отдыха', 'Хочу находить время для себя, заниматься тем, что приносит удовольствие и восстанавливает силы.'],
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
    const actions = ['Попробовать один новый для себя ингредиент', 'Попробовать одно новое для себя блюдо', 'Чередовать привычные продукты и блюда', 'Использовать новое сочетание ингредиентов хотя бы в одном приеме пищи'];
    if (index !== -1) return actions[index];
  }
  if (key === 'recovery' && goal === 4) {
    const minutes = details[2] === qOtherMinutes ? Number(details[3]) : parseInt(details[2], 10);
    if (minutes > 0 && minutes <= 1440) return `Проводить ${Math.trunc(minutes)} минут на воздухе и/или на природе`;
  }
  if (key === 'recovery' && goal === 5 && questionnaireQuestions.recovery[4][2].options.includes(details[2])) {
    return `Уделять ${details[2]} одному из выбранных способов расслабления`;
  }
  return questionnaireActions[key][goal - 1];
}

function qRoute(answers) {
  const intro = {id: 'intro', stage: 0, title: 'Имя и офис', type: 'intro'};
  const garage = answers.nutrition_flow === 'garage';
  const screens = garage
    ? [{id: 'garage', stage: 1, key: 'nutrition', title: 'Топливная система', type: 'garage'}]
    : [{...intro, title: 'Начнём с ваших целей'}];
  qKeys.forEach((key, index) => {
    if (garage && key === 'nutrition') return;
    const stage = index + 1;
    if (garage && answers.garage_scenes === true) {
      screens.push({id: key, stage, key, title: qGarageTitles[key], type: 'garage'});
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
  const diagnosed = garage && answers.garage_scenes === true;
  if (diagnosed) screens.push({id: 'diagnostics', stage: 3, title: 'Результаты диагностики', type: 'diagnostics'});
  screens.push({id: 'experience', stage: 4, title: 'Есть ли у вас опыт, которым вы готовы поделиться?', type: 'experience', diagnosed});
  if (answers.achievement_categories.length) {
    screens.push({id: 'description', stage: 4, title: 'Кратко расскажите о своём опыте или достижениях', type: 'text', diagnosed});
  }
  screens.push(
    {id: 'expert', stage: 4, title: 'Хотели бы вы помогать коллегам в качестве эксперта?', type: 'radio', options: qExpert},
  );
  if (garage) {
    screens.push({...intro, stage: 4, id: 'profile'});
  }
  screens.push({id: 'review', stage: 5, title: 'Ваши цели и ежедневные действия', type: 'review'});
  return screens;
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
  if (screen.type === 'intro') return a.name?.trim() && qOffices.includes(a.office) ? '' : 'Укажите имя и выберите офис.';
  if (screen.type === 'garage') return qGarageChoices[screen.key].some(([id]) => id === a[`${screen.key}_intent`]) ? '' : 'Выберите вариант ответа.';
  if (screen.type === 'review' || screen.type === 'diagnostics') return '';
  if (screen.type === 'goal') return questionnaireGoals[screen.key][value - 1] ? '' : 'Выберите одну цель.';
  if (screen.type === 'experience' || screen.type === 'multi') return value?.length ? '' : 'Выберите хотя бы один вариант.';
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
  const answers = structuredClone(status.draft_answers ?? status.answers ?? {name: state.me.name, office: ''});
  if (!status.completed && !status.draft && location.pathname === questionnairePath && new URLSearchParams(location.search).get('start') === '1') {
    answers.nutrition_flow = 'garage';
  }
  if (!status.completed && answers.nutrition_flow === 'garage') answers.garage_scenes = true;
  answers.goals ??= {};
  answers.details ??= {};
  answers.achievement_categories ??= [];
  if (answers.details.recovery?.[2] !== qOtherMinutes && answers.goals.recovery?.[0] === 4) {
    answers.details.recovery = (answers.details.recovery || []).slice(0, 3);
  }
  const flow = {owner: state.me.id, answers, noExperience: status.draft_no_experience ?? (Boolean(status.completed || answers.expert_willingness) && !answers.achievement_categories.length), edit: null, status: 'Черновик сохраняется автоматически'};
  const route = qRoute(answers);
  const firstMissing = route.findIndex(screen => qError(flow, screen));
  const saved = route.findIndex(screen => screen.id === status.draft_position);
  const fallback = firstMissing < 0 ? route.length - 1 : firstMissing;
  const savedEdit = qKeys.includes(status.draft_edit) && route[saved]?.key === status.draft_edit;
  flow.position = route[saved < 0 ? fallback : savedEdit ? saved : Math.min(saved, fallback)].id;
  if (savedEdit) flow.edit = status.draft_edit;
  questionnaire = flow;
  return flow;
}

function qChoices(items, value, multiple = false) {
  return `<div class="goal-list">${items.map(([id, label]) => `<label class="goal-option"><input type="${multiple ? 'checkbox' : 'radio'}" name="answer" value="${esc(id)}" ${(multiple ? value?.includes(id) : value === id) ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('')}</div>`;
}

function qSummary(answers) {
  return `<div class="q-plan">${qKeys.map((key, index) => {
    if (answers.nutrition_flow === 'garage' && (key === 'nutrition' || answers.garage_scenes === true)) {
      const choice = qGarageChoices[key].find(([id]) => id === answers[`${key}_intent`]);
      return `<section class="q-plan-card"><p class="muted small">${qStages[index + 1]}</p><h3>${esc(choice?.[1])}</h3>
        <button class="btn-secondary" type="button" data-q-edit="${key}" aria-label="Изменить ответ. ${qStages[index + 1]}">Изменить ответ</button></section>`;
    }
    const goal = answers.goals[key]?.[0];
    return `<section class="q-plan-card"><p class="muted small">${qStages[index + 1]} · 21 день</p>
      <h3>${esc(questionnaireGoals[key][goal - 1])}</h3>
      <p class="muted small">Ежедневное действие</p><p>${esc(qAction(key, goal, answers.details[key] || []))}</p>
      <button class="btn-secondary" type="button" data-q-edit="${key}" aria-label="Изменить цель. ${qStages[index + 1]}">Изменить цель</button></section>`;
  }).join('')}</div>`;
}

function qBody(flow, screen) {
  const a = flow.answers;
  const value = qValue(flow, screen);
  if (screen.type === 'intro') {
    return `<p class="muted">Ваши ответы помогут настроить личный трекер и подобрать команду с близкими целями. Заполнение займёт около 3–5 минут.</p>
      <p class="muted small">Ответы можно редактировать в течение 72 часов после отправки, пока открыто анкетирование.</p>
      <label class="field-wrap"><span class="field-label">Имя и фамилия</span><input class="field-input" name="name" maxlength="120" value="${esc(a.name)}" autocomplete="name"></label>
      <label class="field-wrap"><span class="field-label">Офис</span><select class="field-input" name="office"><option value="">Выберите офис</option>${qOffices.map(city => `<option ${a.office === city ? 'selected' : ''}>${city}</option>`).join('')}</select></label>`;
  }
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
    <button type="button" data-intent="${id}" aria-pressed="false">
      <div class="q-garage-art q-${screen.key}-art" aria-hidden="true"></div>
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
      <nav class="q-diagnostic-stages" aria-label="Этапы заезда">
        <span aria-current="step">Диагностика</span><span aria-hidden="true">→</span>
        <span>Настройка</span><span aria-hidden="true">→</span><span>Выезд на трассу</span>
      </nav>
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
            <article class="q-diagnostic-tile">
              <img src="assets/intro/garage/${esc(choice[0])}.jpg" alt="" width="512" height="512">
              <div class="q-diagnostic-copy">
                <h2><span>0${index + 1}.</span> ${qGarageTitles[key]}</h2>
                <p class="q-diagnostic-category">${qStages[index + 1]}</p>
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
          <button class="btn-secondary" type="button" id="q-diagnostic-next" aria-describedby="q-diagnostic-message">Продолжить <span aria-hidden="true">→</span></button>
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
  const next = $('#q-diagnostic-next');
  const finish = $('#q-diagnostic-finish');
  const message = $('#q-diagnostic-message');
  const lines = [
    'Так, первичную диагностику закончили. Посмотрим на результаты.',
    'Проверили все три системы.',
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
    next.hidden = step === lines.length - 1;
    finish.hidden = !next.hidden;
  }
  scene.onclick = event => {
    if (next.hidden || event.target.closest('a, button') && !next.contains(event.target)) return;
    const wasFocused = document.activeElement === next;
    showStep(flow.diagnosticStep + 1);
    if (wasFocused && next.hidden) finish.focus();
  };
  finish.onclick = () => qNavigate(flow, 'experience');
  $('#q-retry').onclick = () => qSaveDraft(flow);
  showStep(flow.diagnosticStep ?? 0);
}

function qGaragePage(screen) {
  if (screen.key !== 'nutrition') {
    return `<div class="q-garage-shell">${header()}<main class="q-garage" aria-labelledby="q-title">
      <section class="q-garage-scene q-garage-comic">
        <button class="btn-secondary q-garage-back" type="button" id="q-garage-back">← Назад</button>
        <div class="q-garage-heading"><p>${qStages[screen.stage]}</p><h1 id="q-title" tabindex="-1">${screen.title}</h1></div>
        <h2>Выберите наиболее близкий вам вариант</h2>
        ${qGarageCards(screen)}
        <p class="q-garage-hint" role="status">Нажмите на иллюстрацию. Повторно нажмите для подтверждения выбора ответа.</p>
        <p class="muted small" role="status" id="q-save-status"></p>
        <button class="btn-secondary" type="button" id="q-retry" hidden>Повторить сохранение черновика</button>
      </section></main></div>`;
  }
  return `<div class="q-garage-shell">${header()}<main class="q-garage" aria-label="Диагностика">
    <section class="q-garage-scene q-garage-welcome" data-garage-scene="welcome">
      <div class="q-garage-dialog"><b>Механик</b>
        <p>Добро пожаловать! Сейчас проведем небольшую диагностику. Посмотрим, как работает ваш организм и что можно улучшить.</p>
        <p>Проверим три системы. Начнем с топлива?</p>
      </div>
      <div class="q-garage-systems">
        <button type="button" class="btn-primary" id="q-garage-fuel"><strong>◈ Топливная система</strong><span>Питание</span></button>
        <div><strong>◉ Ходовая часть</strong><span>Движение</span></div>
        <div><strong>ϟ Режим перезагрузки</strong><span>Восстановление</span></div>
      </div>
    </section>
    <section class="q-garage-scene q-garage-bay q-garage-title" data-garage-scene="title" hidden>
      <div><p>ДИАГНОСТИКА / 01</p><h1 tabindex="-1">Топливная система</h1><p>Питание</p></div>
    </section>
    <section class="q-garage-scene q-garage-bay" data-garage-scene="question" hidden>
      <div class="q-garage-dialog"><b>Механик</b><p tabindex="-1">Для начала расскажите, как у вас обстоят дела с питанием. Есть что-то, что хотелось бы изменить?</p>
        <button type="button" class="btn-primary" id="q-garage-choices">Выбрать ответ</button>
      </div>
    </section>
    <section class="q-garage-scene q-garage-comic" data-garage-scene="choices" hidden>
      <h1 tabindex="-1">Выберите наиболее близкий вам вариант</h1>
      ${qGarageCards(screen)}
      <p class="q-garage-hint" role="status">Нажмите на иллюстрацию</p>
    </section>
    <section class="q-garage-scene q-garage-bay" data-garage-scene="reaction" hidden>
      <div class="q-garage-dialog" tabindex="-1"><b>Механик</b><p id="q-garage-reaction"></p><p>Теперь перейдём к движению.</p></div>
    </section>
  </main></div>`;
}

function bindQGarage(flow, screen) {
  const nutrition = screen.key === 'nutrition';
  const garage = $('.q-garage');
  const scenes = [...garage.querySelectorAll('[data-garage-scene]')];
  const cards = [...garage.querySelectorAll('[data-intent]')];
  const hint = garage.querySelector('.q-garage-hint');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const answerKey = `${screen.key}_intent`;
  let selected = nutrition ? flow.answers[answerKey] : null;
  let confirmed = false;
  function showScene(id) {
    if (!garage.isConnected) return;
    scenes.forEach(scene => { scene.hidden = scene.dataset.garageScene !== id; });
    const active = scenes.find(scene => !scene.hidden);
    active.querySelector('[tabindex="-1"]')?.focus({preventScroll: true});
    scrollTo(0, 0);
  }
  function updateCards() {
    cards.forEach(card => card.setAttribute('aria-pressed', String(card.dataset.intent === selected)));
    if (selected) hint.textContent = 'Нажмите на выбранную иллюстрацию ещё раз, чтобы подтвердить';
  }
  const route = qRoute(flow.answers);
  const index = route.findIndex(item => item.id === screen.id);
  if (nutrition) {
    const startFuelCheck = () => {
      showScene('title');
      setTimeout(() => showScene('question'), reducedMotion ? 850 : 1800);
    };
    $('#q-garage-fuel').onclick = startFuelCheck;
    $('#q-garage-choices').onclick = () => showScene('choices');
    if (selected) {
      updateCards();
      showScene('choices');
    } else if (history.state?.launchDiagnostics) {
      startFuelCheck();
    }
  } else {
    $('#q-garage-back').onclick = () => {
      const previous = flow.edit ? 'review' : route[index - 1].id;
      flow.edit = null;
      qNavigate(flow, previous);
    };
    $('#q-save-status').textContent = flow.status;
    $('#q-retry').hidden = !flow.saveFailed;
    $('#q-retry').onclick = () => qSaveDraft(flow);
  }
  cards.forEach(card => {
    card.onclick = () => {
      if (confirmed) return;
      const id = card.dataset.intent;
      if (selected !== id) {
        selected = id;
        updateCards();
        return;
      }
      confirmed = true;
      flow.answers[answerKey] = id;
      flow.diagnosticStep = 0;
      const next = flow.edit ? 'review' : route[index + 1].id;
      flow.edit = null;
      if (!nutrition) {
        delete flow.answers.goals[screen.key];
        delete flow.answers.details[screen.key];
        qNavigate(flow, next);
        return;
      }
      flow.position = next;
      flow.error = '';
      qSaveDraft(flow);
      cards.forEach(option => { option.hidden = option !== card; });
      card.setAttribute('aria-disabled', 'true');
      hint.textContent = '✓ Ответ выбран';
      $('#q-garage-reaction').textContent = qNutritionChoices.find(([key]) => key === id)[3];
      setTimeout(() => showScene('reaction'), reducedMotion ? 250 : 700);
      setTimeout(() => {
        if (!garage.isConnected || questionnaire !== flow) return;
        render();
        scrollTo(0, 0);
        $('#q-title')?.focus({preventScroll: true});
      }, reducedMotion ? 2500 : 3300);
    };
  });
}

function questionnairePage() {
  const flow = qFlow();
  const screen = qRoute(flow.answers).find(item => item.id === flow.position);
  if (screen.type === 'garage') return qGaragePage(screen);
  if (screen.type === 'diagnostics') return qDiagnosticsPage(flow);
  const reviewing = screen.type === 'review';
  const progress = screen.stage + 1;
  const action = reviewing ? (state.questionnaire.completed ? 'Сохранить изменения' : 'Отправить анкету') : 'Продолжить';
  return `<div class="questionnaire-shell mx-auto">${header()}<main class="main">
    <div class="q-heading"><div class="q-top">${screen.stage ? '<button class="btn-secondary" type="button" id="q-back">← Назад</button>' : ''}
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
  const fields = new FormData(form);
  const answers = flow.answers;
  const value = String(fields.get('answer') ?? '');
  if (screen.type === 'intro') {
    answers.name = String(fields.get('name') ?? '').trim();
    answers.office = String(fields.get('office') ?? '');
  } else if (screen.type === 'goal') {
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
    if (status.classList.contains('q-diagnostic-save')) status.hidden = !failed;
  }
  if (retry) retry.hidden = !failed;
}

function qSaveDraft(flow) {
  clearTimeout(flow.timer);
  flow.timer = null;
  if (flow.submitting || questionnaire !== flow || state?.me.id !== flow.owner) return;
  const revision = flow.revision = (flow.revision || 0) + 1;
  const payload = {answers: structuredClone(flow.answers), position: flow.position, edit: flow.edit, no_experience: flow.noExperience};
  qSaveStatus(flow, 'Сохраняем черновик…');
  flow.pending = Promise.resolve(flow.pending).then(async () => {
    if (revision !== flow.revision || flow.submitting || questionnaire !== flow || state?.me.id !== flow.owner) return;
    try {
      await api('questionnaire_draft', payload);
      if (revision === flow.revision && !flow.timer && !flow.submitting) qSaveStatus(flow, 'Черновик сохранён');
    } catch (error) {
      if (revision === flow.revision && !flow.timer && !flow.submitting) qSaveStatus(flow, 'Не удалось сохранить черновик. ' + error.message, true);
    }
  });
}

function qNavigate(flow, position) {
  flow.position = position;
  flow.error = '';
  qSaveDraft(flow);
  render();
  scrollTo(0, 0);
  $('#q-title')?.focus({preventScroll: true});
}

function bindQuestionnaire() {
  const form = $('#questionnaire-form');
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
  function showError(message) {
    flow.error = message;
    error.textContent = message;
    error.hidden = !message;
  }
  function collect(event) {
    if (screen.id === 'experience' && event.target.checked) {
      form.querySelectorAll('input[name="answer"]').forEach(input => {
        if (input !== event.target && (input.value === 'none' || event.target.value === 'none')) input.checked = false;
      });
    }
    qCollect(flow, screen, form);
    showError('');
    clearTimeout(flow.timer);
    qSaveStatus(flow, 'Изменения ещё не сохранены');
    flow.timer = setTimeout(() => {
      flow.timer = null;
      qSaveDraft(flow);
    }, 400);
  }
  function advance() {
    const route = qRoute(flow.answers);
    const next = route[route.findIndex(item => item.id === screen.id) + 1];
    if (flow.edit && next.stage !== screen.stage) {
      flow.edit = null;
      qNavigate(flow, 'review');
      return;
    }
    qNavigate(flow, next.id);
  }
  form.addEventListener('change', collect);
  form.addEventListener('input', event => {
    if (event.target.matches('textarea, input:not([type="radio"], [type="checkbox"])')) collect(event);
  });
  $('#q-back')?.addEventListener('click', () => {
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
  });
  $('#q-skip')?.addEventListener('click', () => {
    flow.answers.details[screen.key] ??= [];
    flow.answers.details[screen.key][screen.detail] = '';
    advance();
  });
  $('#q-retry').onclick = () => qSaveDraft(flow);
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
    try {
      await flow.pending;
      state = await api('questionnaire_save', {answers: flow.answers});
      questionnaire = null;
      err = '';
      history.replaceState(null, '', dashboardPath);
      tab = 'home';
      render();
      scrollTo(0, 0);
    } catch (error) {
      flow.submitting = false;
      buttons.forEach(button => { button.disabled = false; });
      qSaveStatus(flow, '');
      showError(error.message);
    }
  };
}

function showErrorOnScreen(flow, message) {
  flow.error = message;
  const error = $('#q-error');
  error.textContent = message;
  error.hidden = false;
}


function questionnaireAdmin(){const rows=state.questionnaire_statuses.filter(x=>x.id!=='admin'),done=rows.filter(x=>x.completed).length,cfg=state.questionnaire_config;return card('Анкетирование',`<p>Заполнили: ${done} из ${rows.length}. <a href="${questionnairePath}">Ссылка на анкету</a></p><form data-api="questionnaire_settings" class="form"><label class="field-wrap"><span class="field-label">Закрыть анкеты с даты</span><input class="field-input" name="closes_at" type="datetime-local" value="${esc(cfg.closes_at||'')}"></label><button class="btn-secondary">Сохранить</button></form><div class="scroll"><table class="admin-table"><tr><th>Участник</th><th>Анкета</th><th>Ответы</th></tr>${rows.map(x=>`<tr><td>${esc(state.users.find(u=>u.id===x.id)?.name||x.id)}</td><td>${questionnaireBadge(x)}</td><td>${x.completed?`<button class="icon-btn" aria-label="Посмотреть ответы" title="Посмотреть ответы" onclick="showAnswers('${x.id}')">↗</button>`:'–'}</td></tr>`).join('')}</table></div><button class="btn-secondary" onclick="exportAnswers()">Выгрузить ответы в Excel (CSV)</button><p><button class="btn-secondary btn-danger" onclick="resetQuestionnaires()">Сбросить результаты анкетирования</button></p>`)+distributionAdmin()}
async function resetQuestionnaires(){if(!confirm('Удалить все старые ответы и распределение? Учетные записи сохранятся.'))return;let c=prompt('Для подтверждения введите СБРОСИТЬ');if(c==='СБРОСИТЬ')await act('questionnaire_reset',{confirm:c})}
function distributionAdmin(){const d=state.distribution||{},teams=d.teams||[],users=state.users.filter(x=>x.role!=='admin'),filled=state.questionnaire_statuses.filter(x=>x.id!=='admin'&&x.completed).length;return card('Распределение по командам',`<div class="cards">${[
  ['Участники','♧',users.length],
  ['Анкеты','▤',filled],
  ['Без анкеты','○',users.length-filled],
  ['Команды','▥',d.status==='draft'||d.status==='approved'?d.teams.length:bgpTeamCount],
].map(([title,icon,value])=>statCard(title,icon,`<div class="stat-value">${value}</div>`)).join('')}</div><p>Статус: <b>${d.status==='approved'?'Утверждено':d.status==='draft'?'Черновик':'Не запускалось'}</b>${d.stale?' · Анкеты изменились, нужен пересчет':''}</p><p><label for="bgp-team-count">Количество команд: </label><select id="bgp-team-count" class="field-input" style="max-width:230px" ${d.status==='approved'?'disabled':''} onchange="bgpTeamCount=Number(this.value)"><option value="2" ${bgpTeamCount===2?'selected':''}>2 команды (тест)</option><option value="10" ${bgpTeamCount===10?'selected':''}>10 команд (марафон)</option></select></p><p><button class="btn-secondary" ${d.status==='approved'?'disabled':''} onclick="act('questionnaire_assign',{team_count:bgpTeamCount})">Распределить участников</button> <button class="btn-primary" ${d.status!=='draft'||d.stale?'disabled':''} onclick="if(confirm('Утвердить составы команд?'))act('questionnaire_finalize',{})">Утвердить команды</button> ${['draft','approved'].includes(d.status)?`<button class="btn-secondary btn-danger" onclick="if(confirm('Отменить распределение? Все участники останутся без команды. Анкеты и личный прогресс сохранятся.'))act('questionnaire_cancel',{})">Отменить распределение (тест)</button>`:''}</p>${teams.map(t=>`<div class="item"><h3>${esc(state.team_names[t.team_id-1]||'Команда '+t.team_id)} · ${t.member_ids.length} участников</h3><p class="muted">Среднее сходство: ${Math.round(t.average_goal_similarity*100)}% · С достижениями: ${t.achievements_count}</p><p class="small">Популярные цели (номера по анкете): ${['Питание','Восстановление','Движение'].map((name,i)=>name+': '+Object.keys(t.popular_goals[i]||{}).join(', ')).join(' · ')}</p>${t.member_ids.map(id=>`<div class="item flex"><button class="btn-secondary" onclick="showAnswers('${id}')">${esc(users.find(u=>u.id===id)?.name||id)}</button><span class="small muted">${['nutrition','movement','recovery'].map(k=>({nutrition:'Питание',movement:'Движение',recovery:'Восстановление'}[k])+': '+(users.find(u=>u.id===id)?.goals?.[k]||[]).join(', ')).join(' · ')}</span>${d.status==='draft'?`<select class="field-input" style="max-width:160px" onchange="moveMember('${id}',this.value)">${Array.from({length:teams.length},(_,i)=>`<option value="${i+1}" ${i+1===t.team_id?'selected':''}>${esc(state.team_names[i]||'Команда '+(i+1))}</option>`).join('')}</select>`:''}</div>`).join('')}</div>`).join('')||'<p class="muted">Запустите распределение после заполнения анкет.</p>'}<h3>Проверка качества</h3><div class="scroll"><table class="admin-table"><tr><th>Команда</th><th>Участников</th><th>Сходство</th><th>С достижениями</th></tr>${teams.map(t=>`<tr><td>${esc(state.team_names[t.team_id-1]||t.team_id)}</td><td>${t.member_ids.length}</td><td>${Math.round(t.average_goal_similarity*100)}%</td><td>${t.achievements_count}</td></tr>`).join('')}</table></div>`)}
async function showAnswers(id){try{const r=await api('questionnaire_answers',{id});if(!r.answers)return alert('Анкета отсутствует');showModal('Ответы участника', `<pre class="answers">${esc(JSON.stringify(r.answers,null,2))}</pre>`)}catch(e){alert(e.message)}}
async function exportAnswers(){const keys=['nutrition','movement','recovery'],names=['Питание','Движение','Восстановление'],levels={never:'Никогда',rarely:'Редко',sometimes:'Иногда',often:'Часто'},expert={yes:'Да',no:'Нет',depends:'Зависит от условий'};const rows=[['ID участника','Имя','Сезон','Выбранная цель','Исходный уровень','Достижения','Описание достижений','Готовность быть экспертом']];for(const x of state.questionnaire_statuses.filter(x=>x.completed&&x.id!=='admin')){const r=await api('questionnaire_answers',{id:x.id}),a=r.answers||{};keys.forEach((k,i)=>{const id=a.goals?.[k]?.[0],goals=questionnaireGoals[k]||[];rows.push([x.id,a.name||'',names[i],qGarageChoices[k].find(([key])=>key===a[`${k}_intent`])?.[1]||goals[id-1]||String(id||''),levels[a.starting_levels?.[k]]||'',(a.achievement_categories||[]).map(v=>({nutrition:'Питание',movement:'Движение',recovery:'Восстановление'}[v]||v)).join(', '),a.achievement_description||'',expert[a.expert_willingness]||''])})}const csv='\ufeff'+rows.map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\r\n');const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));link.download='bgp_ankety.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}
function moveMember(id,team_id){if(!confirm('Переместить участника?')){render();return}act('questionnaire_move',{id,team_id:+team_id})}


function localDay(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function botPage(){const day=localDay(),h=state.habits||[],checks=state.checks.filter(x=>x.date===day&&(!x.season||x.season===({Питание:'nutrition',Движение:'movement',Восстановление:'recovery'}[state.season]||'nutrition')));const first=h.find(x=>!checks.some(c=>String(c.habit||h[0].id)===x.id));const current=first||h[0];const completed=h.filter(x=>checks.some(c=>String(c.habit||h[0].id)===x.id)).length;return `<div class="hero"><h1>Чат привычек</h1><p class="muted">${esc(state.season)} · день ${esc(day)} · ${completed} из ${h.length} отмечено</p></div>${card('Бот BGP',`<div class="bot-dialog"><p class="bot-bubble">Привет, ${esc(state.me.name)}! Сегодня отметим привычки марафона «${esc(state.season)}».</p>${h.map(x=>{const c=checks.find(c=>String(c.habit||h[0].id)===x.id);return `<div class="bot-item"><p class="bot-bubble">${esc(x.name)}?</p>${c?`<p class="bot-answer ${c.done?'act-badge-ok':'act-badge-error'}">${c.done?'✓ Выполнено':'Не получилось'}</p>`:''}<div class="bot-actions"><button class="${c?.done===true?'btn-primary':'btn-secondary'}" onclick="botMark('${x.id}',true)">Выполнено</button><button class="btn-secondary ${c?.done===false?'btn-danger':''}" onclick="botMark('${x.id}',false)">Не получилось</button></div></div>`}).join('')}<p class="muted">${first?'Следующая привычка: '+esc(current.name):'Все привычки на сегодня отмечены. Можно изменить любой ответ.'}</p><p>Мой прогресс: <b>${state.me.progress}%</b> · Успешных дней: <b>${state.successful_days}</b></p><button class="btn-secondary" onclick="go('home')">Посмотреть прогресс на главной</button></div>`)}${state.bot_reminder?card('Напоминание',`Сегодня еще есть неотмеченные привычки. Заполни ответы выше.`):''}`}
async function botMark(habit,done){try{const old=(state.me.achievements||[]).filter(a=>a.unlocked).map(a=>a.days);state=await api('bot_check',{date:localDay(),habit,done});err='';render();const newly=(state.me.achievements||[]).find(a=>a.unlocked&&!old.includes(a.days));if(newly)showAchievement(newly)}catch(e){err=e.message;render()}}

function showAchievement(a) {
  showModal('Новое достижение!', `<div class="emoji">${esc(a.emoji)}</div><p>${a.days} успешных дней</p>`, 'Отлично', 'achievement-popup');
}
