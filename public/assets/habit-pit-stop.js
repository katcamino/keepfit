const habitPitDuration = 8.2;
const habitPitFadeMs = 1250;
const habitPitCues = [
  {at:0, blend:0, label:'Механик у болида', origin:'41% 25%', start:[1.04,1,0], end:[1.10,-2,1]},
  {at:1.22, blend:.42, label:'Проверка колеса', origin:'56% 25%', start:[1.05,1.3,1], end:[1.12,-1.7,0]},
  {at:2.50, blend:.35, label:'Гайковерт на креплении', origin:'66% 52%', start:[1.07,1,.5], end:[1.14,-1.7,-.6]},
  {at:3.37, blend:.25, label:'Затяжка', origin:'68% 52%', start:[1.07,1.2,.3], end:[1.13,-.7,-.4]},
  {at:4.44, blend:.43, label:'Выпуск разрешен', origin:'49% 62%', start:[1.12,-1.9,-.4], end:[1.07,1,.4]},
  {at:5.64, blend:.55, label:'Болид выходит на трассу', origin:'62% 55%', start:[1.05,0,0], end:[1.15,-1.3,.3]},
];
const habitPitHits = [3.35,3.54,3.73];
const habitPitEffects = [
  {at:.22,type:'step'}, {at:.65,type:'step'}, {at:1.3,type:'step'},
  ...habitPitHits.map(at=>({at,type:'gun'})), {at:4.89,type:'engine'},
];
const habitPitClamp = value => Math.max(0, Math.min(1, value));
const habitPitEase = value => {
  const p = habitPitClamp(value);
  return p * p * (3 - 2 * p);
};
let habitPitAssets;
let habitPitAudio;
let habitPitScore;

function preloadHabitPitStop() {
  if (habitPitAssets) return habitPitAssets;
  const directory = basePath + 'assets/intro/pit-stop/';
  const frames = habitPitCues.map((_, index) => {
    const image = new Image();
    image.alt = '';
    const path = directory + 'frame-' + (index + 1);
    image.sizes = '100vw';
    image.srcset = path + '-1672.jpg 1672w, ' + path + '-3840.jpg 3840w';
    image.src = path + '-1672.jpg';
    if (index < 2) image.style.objectPosition = 'center 30%';
    return image;
  });
  const score = fetch(directory + 'score.wav').then(response => {
    if (!response.ok) throw new Error('Не удалось загрузить музыку пит-стопа');
    return response.arrayBuffer();
  }).catch(() => null);
  return habitPitAssets = {frames, score};
}

function prepareHabitPitAudio() {
  try {
    habitPitAudio ??= new AudioContext();
    if (habitPitAudio.state === 'running') return Promise.resolve(habitPitAudio);
    // Resume synchronously from the confirmation click, before the save request.
    return habitPitAudio.resume().then(() => habitPitAudio, () => null);
  } catch {
    return Promise.resolve(null);
  }
}

function playHabitPitEffect(context, output, type) {
  const now = context.currentTime;
  const duration = type === 'engine' ? 2.4 : type === 'gun' ? .16 : .12;
  const noise = context.createBuffer(1, Math.ceil(duration * context.sampleRate), context.sampleRate);
  const data = noise.getChannelData(0);
  let smooth = 0;
  for (let i = 0; i < data.length; i++) {
    smooth = .72 * smooth + .28 * (Math.random() * 2 - 1);
    data[i] = smooth * (type === 'gun' ? .4 + .6 * Math.sin(i * .085) ** 2 : 1);
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const level = context.createGain();
  source.buffer = noise;
  filter.type = type === 'gun' ? 'bandpass' : 'lowpass';
  filter.frequency.value = type === 'gun' ? 1250 : type === 'engine' ? 480 : 145;
  level.gain.setValueAtTime(.001, now);
  level.gain.exponentialRampToValueAtTime(type === 'gun' ? .32 : type === 'engine' ? .27 : .24, now + .025);
  level.gain.exponentialRampToValueAtTime(.001, now + duration);
  source.connect(filter).connect(level).connect(output);
  source.start();
  if (type !== 'engine') return;
  const motor = context.createOscillator();
  const gain = context.createGain();
  motor.type = 'triangle';
  motor.frequency.setValueAtTime(82, now);
  motor.frequency.exponentialRampToValueAtTime(175, now + .72);
  motor.frequency.exponentialRampToValueAtTime(106, now + 1.9);
  gain.gain.setValueAtTime(.001, now);
  gain.gain.exponentialRampToValueAtTime(.26, now + .25);
  gain.gain.exponentialRampToValueAtTime(.001, now + 2.35);
  motor.connect(gain).connect(output);
  motor.start();
  motor.stop(now + 2.4);
}

function playHabitWorkshop(audioReady, onComplete) {
  const {frames, score} = preloadHabitPitStop();
  const app = $('#app');
  app.innerHTML = `<div class="q-habit-film-shell"><main class="main q-habit-route q-habit-film" aria-labelledby="q-habit-film-title">
    <div class="q-habit-film-stage">
      <div class="q-habit-film-frames" aria-hidden="true"></div>
      <div class="q-habit-film-caption">
        <p class="q-habit-kicker">Пит-стоп</p><h1 id="q-habit-film-title" tabindex="-1">Работа в мастерской</h1>
        <p role="status" id="q-habit-film-status"></p>
      </div>
    </div>
    <div class="q-habit-film-controls">
      <button class="btn-primary" type="button" id="q-habit-film-home">На главную →</button>
      <button class="btn-secondary" type="button" id="q-habit-film-audio" aria-pressed="false">Включить звук</button>
    </div>
  </main></div>`;
  const film = app.querySelector('.q-habit-film');
  const frameHost = film.querySelector('.q-habit-film-frames');
  const status = film.querySelector('#q-habit-film-status');
  const audioButton = film.querySelector('#q-habit-film-audio');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  frames.forEach((frame, index) => {
    frame.style.transformOrigin = habitPitCues[index].origin;
    frameHost.append(frame);
  });
  let started;
  let time = 0;
  let current = -1;
  let request;
  let finishing = false;
  let audioPending = true;
  let audioEnabled = false;
  let context;
  let output;
  let music;

  function showAudioState() {
    audioButton.disabled = audioPending;
    audioButton.textContent = audioEnabled ? 'Выключить звук' : 'Включить звук';
    audioButton.setAttribute('aria-pressed', String(audioEnabled));
  }

  async function enableAudio(ready) {
    audioPending = true;
    showAudioState();
    try {
      context = await ready;
      if (!context || finishing || !film.isConnected) return;
      if (!output) {
        output = context.createGain();
        output.connect(context.destination);
      }
      const now = context.currentTime;
      const remaining = habitPitDuration - time;
      output.gain.cancelScheduledValues(now);
      const volume = .52 * Math.min(1, remaining / 1.2);
      output.gain.setValueAtTime(volume, now);
      if (remaining > 1.2) output.gain.setValueAtTime(volume, now + remaining - 1.2);
      output.gain.linearRampToValueAtTime(0, now + remaining);
      audioEnabled = true;
      const bytes = await score;
      if (bytes && !habitPitScore) habitPitScore = await context.decodeAudioData(bytes.slice(0));
      if (!habitPitScore || time >= habitPitDuration || finishing || !film.isConnected || music) return;
      music = context.createBufferSource();
      music.buffer = habitPitScore;
      const level = context.createGain();
      level.gain.value = .73;
      music.connect(level).connect(output);
      music.start(0, time);
    } catch {
      // The visuals and navigation continue when audio cannot play.
    } finally {
      audioPending = false;
      showAudioState();
    }
  }

  function stopAudio() {
    if (!output) return;
    output.gain.cancelScheduledValues(context.currentTime);
    output.gain.setTargetAtTime(0, context.currentTime, .036);
  }

  function finish() {
    if (finishing) return;
    finishing = true;
    cancelAnimationFrame(request);
    stopAudio();
    audioButton.disabled = true;
    const delay = reduced ? 0 : time >= habitPitDuration ? habitPitFadeMs : 360;
    film.style.transitionDuration = delay + 'ms';
    film.classList.add('is-leaving');
    setTimeout(() => {
      music?.stop();
      output?.disconnect();
      if (film.isConnected) onComplete();
    }, delay);
  }

  function renderFrame() {
    const index = habitPitCues.reduce((last, cue, i) => time >= cue.at - cue.blend / 2 ? i : last, 0);
    const next = habitPitCues[index];
    const blend = index === 0 ? 1 : reduced ? Number(time >= next.at) :
      habitPitEase((time - next.at + next.blend / 2) / next.blend);
    const visible = blend < .5 ? index - 1 : index;
    if (current !== visible) {
      current = visible;
      status.textContent = habitPitCues[visible].label;
    }
    const jitter = reduced ? 0 : habitPitHits.reduce((sum, hit) => sum + Math.max(0, 1 - Math.abs(time - hit) / .095), 0);
    frames.forEach((frame, i) => {
      const opacity = i === index ? blend : i === index - 1 && blend < 1 ? 1 : 0;
      frame.style.opacity = opacity;
      if (!opacity) return;
      const cue = habitPitCues[i];
      const after = habitPitCues[i + 1];
      const first = cue.at - cue.blend / 2;
      const last = after ? after.at + after.blend / 2 : habitPitDuration;
      const progress = habitPitClamp((time - first) / (last - first));
      const p = after ? progress : 1 - (1 - progress) ** 2;
      const [scale, x, y] = cue.start.map((value, k) => value + (cue.end[k] - value) * p);
      const recoil = i === 3 ? jitter * .65 : 0;
      frame.style.transform = reduced ? 'none' : `translate(${x - recoil}%,${y + recoil * .35}%) scale(${scale})`;
    });
  }

  function tick(now) {
    if (!film.isConnected) {
      finish();
      return;
    }
    started ??= now;
    const previous = time;
    time = Math.min(habitPitDuration, (now - started) / 1000);
    if (audioEnabled && context?.state === 'running') {
      habitPitEffects.forEach(({at,type}) => {
        if (previous < at && time >= at) playHabitPitEffect(context, output, type);
      });
    }
    renderFrame();
    if (time >= habitPitDuration) finish();
    else request = requestAnimationFrame(tick);
  }

  audioButton.onclick = () => {
    if (audioEnabled) {
      audioEnabled = false;
      stopAudio();
      showAudioState();
    } else {
      enableAudio(prepareHabitPitAudio());
    }
  };
  film.querySelector('#q-habit-film-home').onclick = finish;
  scrollTo(0, 0);
  film.querySelector('h1').focus({preventScroll:true});
  renderFrame();
  request = requestAnimationFrame(tick);
  enableAudio(audioReady);
}
