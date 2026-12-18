(() => {
  const WIDTH = 960;
  const HEIGHT = 540;
  const END = 8000;
  const clamp = value => Math.max(0, Math.min(1, value));
  const mix = (from, to, amount) => from + (to - from) * amount;
  const ease = value => clamp(value) ** 2 * (3 - 2 * clamp(value));
  function teamPaint(color, amount) {
    const silver = [229, 237, 241];
    const channels = silver.map((channel, i) =>
      Math.round(mix(channel, parseInt(color.slice(1 + i * 2, 3 + i * 2), 16), amount)));
    return 'rgb(' + channels.join(',') + ')';
  }

  function painter(ctx) {
    function rect(x, y, w, h, fill, radius = 0) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();
    }
    function oval(x, y, rx, ry, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    function poly(points, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fill();
    }
    function line(points, stroke, width) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.stroke();
    }
    function gradient(y, height, ...colors) {
      const paint = ctx.createLinearGradient(0, y, 0, y + height);
      colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
      return paint;
    }
    function label(value, x, y, font, fill, align = 'center') {
      ctx.font = font;
      ctx.fillStyle = fill;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillText(value, x, y);
    }
    return {rect, oval, poly, line, gradient, label};
  }

  function helmet(p, x, y, scale = 1) {
    p.oval(x, y, 13 * scale, 14 * scale, p.gradient(y - 14 * scale, 28 * scale, '#fff', '#a8bbc6'));
    p.rect(x - 11 * scale, y - 6 * scale, 22 * scale, 10 * scale, '#17232c', 4 * scale);
    p.line([[x - 7 * scale, y - 4 * scale], [x + 4 * scale, y - 4 * scale]], '#668890', 2 * scale);
  }

  function person(ctx, p, x, y, scale, color, index, motion = {}) {
    const {stride = 0, wave = 0, crouch = 0, visor = 0, carrying = 0, brace = 0} = motion;
    const skin = ['#d3a685', '#a16d52', '#e7b894', '#c58e6d'][index];
    const hair = ['#43312c', '#231c20', '#58372d', '#302922'][index];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    p.oval(0, 0, 24, 6, '#05090d88');
    const hip = -37 + crouch * 25;
    const shoulder = hip - 25;
    const head = shoulder - 15;
    for (const side of [-1, 1]) {
      const foot = side * (11 + stride * 10) + crouch * 15;
      p.line([[side * 8, hip], [side * 10 + crouch * 18, hip / 2], [foot, -5]], '#171d25', 14);
      p.line([[side * 8, hip], [side * 10 + crouch * 18, hip / 2], [foot, -9]], color, 10);
      p.line([[foot - 3, -4], [foot + 4, -4]], '#20262b', 8);
    }
    p.rect(-15, shoulder, 30, 30, p.gradient(shoulder, 30, color, color, '#39404e'), 7);
    p.rect(-12, hip - 2, 24, 4, '#1a2129', 1);
    p.rect(-9, shoulder + 7, 9, 3, '#eef6f7', 1);
    p.line([[0, shoulder + 6], [0, hip - 4]], '#111a234a', 1.5);
    for (const side of [-1, 1]) {
      const lift = side === 1 ? wave : 0;
      const hand = [side * (19 + lift * 9), shoulder + 25 - lift * 45];
      if (side === -1) hand[1] += 14 * brace;
      if (side === 1 && carrying > 0) {
        hand[0] = mix(5, 20, carrying);
        hand[1] = mix(head + 6, hip + 6, carrying);
      }
      p.line([[side * 11, shoulder + 5], [side * 20, shoulder + 14 - lift * 20], hand], color, 9);
      p.oval(...hand, 4, 4, index === 0 ? '#e5ecee' : skin);
    }
    p.oval(0, head + 1, 11, 13, skin);
    p.oval(-1, head - 6, 12, 8, hair);
    p.oval(-4, head + 1, 1.3, 1.7, '#221f23');
    p.oval(4, head + 1, 1.3, 1.7, '#221f23');
    p.line([[-3, head + 6], [0, head + 7], [3, head + 5]], '#6d403c', 1.3);
    if (index !== 0) {
      p.rect(-13, head - 4, 5, 11, '#242b34', 3);
      p.line([[-11, head + 4], [-8, head + 8], [-3, head + 8]], '#242b34', 1.5);
    }
    if (carrying > 0) helmet(p, mix(0, 20, carrying), mix(head, hip + 6, carrying), .88);
    if (visor > 0) {
      ctx.globalAlpha *= visor;
      helmet(p, 0, head);
    }
    ctx.restore();
  }

  function overheadCar(ctx, p, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    p.oval(0, 4, 38, 18, '#05090eaa');
    for (const axle of [-20, 20]) {
      p.rect(axle - 2, -15, 4, 30, '#a2aab3');
      for (const side of [-1, 1]) {
        p.rect(axle - 6, side * 13 - 5, 12, 10, p.gradient(side * 13 - 5, 10, '#414852', '#121820'), 3);
      }
    }
    p.poly([[-31,-8],[-15,-10],[-8,-7],[6,-8],[13,-5],[28,-3],[31,0],[28,3],[13,5],[6,8],[-8,7],[-15,10],[-31,8]],
      p.gradient(-10, 20, '#fafcfd', '#99adba', '#e7f2f5'));
    p.rect(-32, -15, 7, 30, '#c6d3db', 2);
    p.rect(25, -13, 7, 26, '#c6d3db', 2);
    p.oval(-6, 0, 8, 6, '#141d25');
    p.oval(-6, 0, 4, 4, '#f4f6f7');
    p.line([[7, 0], [24, 0]], '#e4fbfd', 1);
    ctx.restore();
  }

  function drawGarage(ctx, p, team, x, y, lower) {
    const sign = y + (lower ? 140 : 5);
    const entrance = y + (lower ? 6 : 156);
    const lights = y + (lower ? 133 : 36);
    p.rect(x, y + 6, 168, 169, '#0b1016', 7);
    p.rect(x, y, 168, 169, p.gradient(y, 169, '#414b55', '#161e27', '#36424c'), 7);
    p.rect(x + 5, y + 5, 158, 159, p.gradient(y + 5, 159, '#101720', '#29343d'), 4);
    p.rect(x + 5, sign, 158, 24, team.color, 3);
    p.label(team.name, x + 84, sign + 12, '700 24px system-ui', '#101921');
    ctx.save();
    ctx.shadowColor = team.color;
    ctx.shadowBlur = 6;
    p.rect(x + 17, lights, 134, 3, team.color, 2);
    ctx.restore();
    p.rect(x + 10, y + 48, 24, 27, '#38434c', 2);
    for (let drawer = 0; drawer < 3; drawer++) p.rect(x + 13, y + 53 + drawer * 6, 17, 1, '#87919b');
    for (let i = 0; i < 3; i++) person(ctx, p, x + 48 + i * 36, y + (lower ? 127 : 106), .67, team.color, i + 1);
    for (const side of [17, 151]) {
      const tire = y + (lower ? 34 : 136);
      p.oval(x + side, tire, 10, 8, '#45515c');
      p.oval(x + side, tire - 1, 8, 6, '#10141b');
    }
    p.rect(x + 7, entrance, 154, 7, '#ac9852');
    for (let stripe = 0; stripe < 11; stripe++) {
      const left = x + 8 + stripe * 14;
      p.poly([[left + 6,entrance],[left + 13,entrance],[left + 7,entrance + 7],[left,entrance + 7]], '#222932');
    }
  }

  function garagePosition(index) {
    return [46 + index % 5 * 175, index < 5 ? 19 : 352];
  }

  function drawMap(ctx, teams) {
    const p = painter(ctx);
    p.rect(0, 0, WIDTH, HEIGHT, p.gradient(0, HEIGHT, '#26303a', '#111923', '#2a343b'));
    p.rect(0, 196, WIDTH, 148, p.gradient(196, 148, '#39424b', '#272e35', '#3e474e'));
    for (const edge of [203, 337]) p.rect(0, edge, WIDTH, 3, '#c7d6d6');
    for (let x = 68; x < WIDTH; x += 67) p.rect(x, 269, 37, 2, '#b6c8c68a');
    for (let row = 0; row < 12; row++) {
      for (let cell = 0; cell < 2; cell++) p.rect(18 + cell * 10, 210 + row * 10, 10, 10, (cell + row) % 2 ? '#20272f' : '#f0f3f0');
    }
    teams.forEach((team, i) => drawGarage(ctx, p, team, ...garagePosition(i), i >= 5));
  }

  function mapScene(ctx, p, background, teams, index, time) {
    ctx.drawImage(background, 0, 0);
    const turn = clamp((time - 3500) / 1000);
    if (turn > 0) {
      teams.forEach((team, i) => {
        const [x, y] = garagePosition(i);
        if (i !== index) {
          p.rect(x, y, 168, 169, 'rgba(5,9,15,' + turn * .76 + ')', 7);
        } else {
          ctx.save();
          ctx.globalAlpha = turn;
          ctx.shadowColor = team.color;
          ctx.shadowBlur = 14;
          ctx.strokeStyle = team.color;
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 1, y + 1, 166, 167);
          ctx.restore();
        }
      });
    }
    const target = 130 + index % 5 * 175;
    const direction = index < 5 ? -1 : 1;
    const approach = ease((time - 1000) / 2500);
    // Quarter turn stays on the lane. The final straight enters only the selected bay.
    const arc = ease(turn / .65) * Math.PI / 2;
    const radius = 37;
    const x = mix(52, target - radius, approach) + radius * Math.sin(arc);
    const y = 270 + direction * (radius * (1 - Math.cos(arc)) + 53 * ease((turn - .48) / .52));
    overheadCar(ctx, p, x, y, direction * arc);
  }

  function sideCar(p, color, driver) {
    p.oval(0, 24, 126, 16, '#050a10b8');
    for (const [x, y, r] of [[-72,-22,23],[75,-19,20]]) {
      p.oval(x, y, r, r, '#11171e');
      p.oval(x, y, r * .55, r * .55, '#37434d');
    }
    p.poly([[-105,-25],[-67,-41],[-38,-47],[-23,-32],[8,-35],[32,-23],[111,-15],[112,0],[36,9],[-75,7],[-107,-2]],
      p.gradient(-45, 54, '#f4fafb', color, color, '#303e4d'));
    p.oval(-8, -30, 25, 10, '#101820');
    if (driver) helmet(p, -10, -38, .72);
    p.line([[-29,-26],[-25,-42],[-12,-46],[6,-40],[13,-27]], '#b6c8d1', 4);
    p.line([[14,-24],[53,-15],[106,-12]], '#f5ffff88', 2);
    p.rect(-112, -46, 9, 37, color, 2);
    p.rect(-122, -50, 37, 7, color, 2);
    p.rect(94, -4, 39, 8, color, 2);
    for (const [x, y, r] of [[-78,2,23],[80,6,20]]) {
      p.oval(x, y, r, r, p.gradient(y - r, r * 2, '#414750', '#0b1016', '#1d262e'));
      p.oval(x, y, r * .54, r * .54, '#4d5b68');
      p.oval(x, y, r * .29, r * .29, '#1f2831');
    }
  }

  function flag(ctx, p, x, y, angle, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + Math.sin(time / 210) * .05);
    p.line([[0, 90], [0, 0]], '#c7d8da', 3);
    for (let col = 0; col < 5; col++) {
      const left = col * 12;
      const warp = offset => Math.sin(time / 150 + offset / 21) * offset / 7;
      for (let row = 0; row < 4; row++) {
        const top = row * 10;
        p.poly([[left, top + warp(left)], [left + 12, top + warp(left + 12)],
          [left + 12, top + 10 + warp(left + 12)], [left, top + 10 + warp(left)]],
        (col + row) % 2 ? '#1b2630' : '#edf4f3');
      }
    }
    ctx.restore();
  }

  function closeScene(ctx, p, team, time) {
    const settle = ease((time - 7000) / 1000);
    const exit = clamp((time - 4500) / 1500);
    const dismount = ease(exit / .42);
    const unclip = ease((exit - .42) / .26);
    const walk = ease((exit - .68) / .32);
    const welcome = ease((time - 6000) / 550);
    const color = teamPaint(team.color, ease((time - 6250) / 500));

    p.rect(0, 0, WIDTH, HEIGHT, '#151e28');
    ctx.save();
    ctx.translate(480, 300);
    ctx.scale(1 + .21 * settle, 1 + .21 * settle);
    ctx.translate(-480 + 25 * settle, -300);
    p.rect(-120, -100, 1200, 740, p.gradient(0, 540, '#293746', '#0b121d', '#344451'));
    p.poly([[30,410],[930,410],[1080,650],[-120,650]], p.gradient(410, 200, '#50606a', '#222e3a'));
    p.rect(58, 38, 844, 378, '#101722', 19);
    p.rect(84, 55, 792, 354, p.gradient(55, 354, '#24323f', '#121b26', '#313f4b'), 13);
    const beam = p.gradient(35, 44, '#f1faff', team.color, '#2b394c');
    p.poly([[58,38],[902,38],[867,78],[93,78]], beam);
    p.poly([[58,38],[93,78],[93,409],[58,430]], team.color);
    p.poly([[902,38],[867,78],[867,409],[902,430]], team.color);
    const light = ctx.createRadialGradient(480, 190, 0, 480, 190, 390);
    light.addColorStop(0, team.color + '45');
    light.addColorStop(1, team.color + '00');
    p.rect(84, 78, 792, 330, light);
    for (const x of [142, 394, 646]) {
      p.rect(x, 94, 172, 6, '#c8e7ed', 3);
      p.poly([[x,100],[x+172,100],[x+225,340],[x-53,340]], p.gradient(100, 240, '#d4f5ff22','#ffffff00'));
    }
    for (let i = 0; i < 4; i++) {
      p.oval(143, 369 - i * 24, 44, 16, '#111720');
      p.oval(143, 363 - i * 24, 44, 13, '#404c55');
      p.oval(143, 363 - i * 24, 29, 8, '#111720');
    }
    p.rect(733, 270, 99, 130, '#33424f', 4);
    p.rect(727, 266, 111, 8, '#8496a0', 2);
    for (let i = 0; i < 4; i++) {
      p.rect(740, 284 + i * 24, 85, 19, '#253340', 3);
      p.rect(771, 289 + i * 24, 23, 3, '#9caeb7', 1);
    }
    p.line([[56,427],[903,427]], '#dcc480', 4);

    const photo = ease((time - 6680) / 700);
    const pilotX = mix(mix(343, 396, dismount), 510, walk);
    const pilotY = mix(mix(466, 390, dismount), 363, walk);
    // Crew and pilot occupy their own lanes. The car stays in the foreground for the photo.
    person(ctx, p, 455 - welcome * 47 + photo * 9, 357, 2.25, team.color, 1, {wave: welcome * (1 - photo)});
    person(ctx, p, 552 + welcome * 22, 355, 2.38, team.color, 2, {wave: welcome * (1 - photo)});
    person(ctx, p, 648 + welcome * 18 - photo * 22, 367, 2.19, team.color, 3, {wave: welcome});
    if (exit > .02) {
      person(ctx, p, pilotX, pilotY, 2.25, color, 0, {
        crouch: 1 - dismount,
        brace: 1 - dismount,
        visor: unclip === 0 ? 1 : 0,
        carrying: unclip,
        stride: Math.sin(walk * Math.PI * 4) * Math.sin(walk * Math.PI),
        wave: welcome * (1 - photo) * .6,
      });
    }
    ctx.save();
    ctx.translate(350 + 106 * photo, 406 + 30 * photo);
    ctx.scale(1.37 + .15 * photo, 1.37 + .15 * photo);
    sideCar(p, color, exit <= .02);
    ctx.restore();
    if (welcome > 0) {
      ctx.globalAlpha = welcome;
      flag(ctx, p, 295, 148, -.29, time);
      flag(ctx, p, 705, 143, .34, time + 160);
    }
    ctx.restore();
  }

  // Beethoven, Symphony No. 9, finale (1826 score). Arcade adaptation
  // of the first eight bars of the Joy theme, in half-beat units.
  const joy = [
    [66,2], [66,2], [67,2], [69,2], [69,2], [67,2], [66,2], [64,2],
    [62,2], [62,2], [64,2], [66,2], [66,3], [64,1], [64,4],
    [66,2], [66,2], [67,2], [69,2], [69,2], [67,2], [66,2], [64,2],
    [62,2], [62,2], [64,2], [66,2], [64,3], [62,1], [62,4]
  ];

  function playTheme(audio, simplified, elapsed) {
    const origin = audio.currentTime + 0.01;
    let offset = -elapsed / 1000;
    for (const [pitch, beats] of simplified ? joy.slice(-3) : joy) {
      const start = origin + Math.max(0, offset);
      offset += beats * (simplified ? 0.1 : 0.125);
      const end = origin + offset - 0.025;
      if (end - start < 0.04) continue;
      const frequency = 440 * 2 ** ((pitch - 69) / 12);
      // Soft triangle lead with a short, bright octave attack.
      for (const [type, hz, peak, release] of [
        ['triangle', frequency, 0.105, end],
        ['square', frequency * 2, 0.015, Math.min(end, start + 0.09)]
      ]) {
        const voice = audio.createOscillator();
        const envelope = audio.createGain();
        voice.type = type;
        voice.frequency.value = hz;
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(peak, start + 0.006);
        envelope.gain.exponentialRampToValueAtTime(0.0001, release);
        voice.connect(envelope).connect(audio.destination);
        voice.start(start);
        voice.stop(release);
      }
    }
  }

  function speedRatio(ms) {
    return ms <= 3500 ? Math.sin(clamp((ms - 1000) / 2500) * Math.PI / 2)
      : 1 - ease((ms - 3500) / 1000);
  }

  function mount(host, teams, id, saveView, enterTeam) {
    const index = teams?.findIndex(team => team.id === id) ?? -1;
    const team = teams?.[index];
    host.innerHTML = `
      <section class="pit-card" aria-labelledby="pit-title">
        <div class="pit-scene">
          <div class="pit-hud" aria-hidden="true">
            <div><small>Скорость</small><b data-speed>00</b> км/ч</div>
            <div class="pit-lights">${'<i></i>'.repeat(5)}</div>
            <div><small>Время</small><b data-clock>0.00</b> с</div>
          </div>
          <canvas width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="Пит-лейн с десятью командными гаражами"></canvas>
        </div>
        <h1 id="pit-title">Твой <em>пит-стоп</em></h1>
        <p class="pit-intro">Твоя гоночная команда уже готовится к старту. Мы учли твои цели и подобрали команду с похожими интересами.</p>
        <div class="pit-result" hidden>
          <p>Добро пожаловать в команду!</p>
          <h2 tabindex="-1"></h2>
          <p>Вместе до финиша!</p>
        </div>
        <p class="pit-error" role="status" hidden></p>
        <div class="pit-actions">
          <button type="button" class="btn-primary" data-start>Узнать свою команду</button>
          <button type="button" class="btn-secondary" data-skip>Пропустить</button>
          <button type="button" class="btn-primary" data-team hidden>Познакомиться с командой</button>
          <button type="button" class="btn-secondary" data-replay hidden>Посмотреть снова</button>
          <div class="pit-options">
            <label data-option><input type="checkbox"> Упрощенная анимация</label>
            <label><input type="checkbox" data-music checked> Музыка</label>
          </div>
        </div>
      </section>`;
    const get = selector => host.querySelector(selector);
    const canvas = get('canvas');
    const speed = get('[data-speed]');
    const clock = get('[data-clock]');
    const lights = host.querySelectorAll('.pit-lights i');
    const start = get('[data-start]');
    const skip = get('[data-skip]');
    const next = get('[data-team]');
    const replay = get('[data-replay]');
    const option = get('[data-option]');
    const result = get('.pit-result');
    const error = get('.pit-error');
    const reduced = option.querySelector('input');
    const music = get('[data-music]');
    const Audio = window.AudioContext || window.webkitAudioContext;
    music.parentElement.hidden = !Audio;
    let audio;
    let elapsed = 0;

    function stopAudio() {
      if (!audio) return;
      void audio.close().catch(() => {});
      audio = null;
    }

    function updateAudio() {
      stopAudio();
      if (!Audio || !music.checked || phase !== 'playing') return;
      try {
        const context = audio = new Audio();
        void context.resume().catch(() => {
          if (audio === context) stopAudio();
        });
        playTheme(context, reduced.checked, elapsed);
      } catch {
        stopAudio();
      }
    }
    music.onchange = updateAudio;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced.checked = preference.matches;
    let ctx;
    let p;
    let background;
    let phase = 'ready';
    let frame;
    let savedOutcome;
    let pending;
    let outcome = 'skipped';

    function draw(time, simplified = false) {
      const sceneTime = simplified && time > 0 && time < END ? 0 : time;
      speed.textContent = String(Math.round(86 * speedRatio(sceneTime))).padStart(2, '0');
      clock.textContent = (time / 1000).toFixed(2);
      lights.forEach((light, i) => light.classList.toggle('is-lit', sceneTime > 0 && sceneTime < 1000 && sceneTime >= i * 175));
      if (sceneTime < 4800) mapScene(ctx, p, background, teams, index, sceneTime);
      if (sceneTime > 4500) {
        ctx.save();
        ctx.globalAlpha = ease((sceneTime - 4500) / 300);
        closeScene(ctx, p, team, sceneTime);
        ctx.restore();
      }
    }

    function report(message) {
      error.hidden = false;
      error.textContent = message;
    }

    function failed() {
      stopAudio();
      music.parentElement.hidden = true;
      cancelAnimationFrame(frame);
      outcome = 'skipped';
      phase = 'failed';
      host.querySelector('.pit-scene').hidden = true;
      start.hidden = skip.hidden = replay.hidden = option.hidden = true;
      next.hidden = false;
      report('Не удалось воспроизвести анимацию. Можно сразу открыть страницу команды.');
    }

    async function persist() {
      if (savedOutcome === outcome || savedOutcome === 'completed') return true;
      if (pending) return pending;
      const status = outcome;
      pending = saveView(status).then(() => {
        savedOutcome = status;
        error.hidden = true;
        return true;
      }).catch(() => {
        report(phase === 'failed'
          ? 'Не удалось сохранить просмотр. Можно открыть страницу команды.'
          : 'Не удалось сохранить просмотр. Нажми «Познакомиться с командой», чтобы повторить попытку.');
        return false;
      });
      const success = await pending;
      pending = null;
      return success;
    }

    function finish(status) {
      stopAudio();
      cancelAnimationFrame(frame);
      outcome = status;
      try { draw(END); } catch { failed(); void persist(); return; }
      phase = 'result';
      canvas.setAttribute('aria-label', 'Групповое фото пилота и участников команды');
      const heading = result.querySelector('h2');
      heading.textContent = team.name + ' команда';
      heading.style.color = team.color;
      result.hidden = next.hidden = replay.hidden = false;
      start.hidden = skip.hidden = option.hidden = true;
      heading.focus();
      replay.disabled = true;
      void persist().finally(() => { replay.disabled = false; });
    }

    function play() {
      if (phase !== 'ready') return;
      phase = 'playing';
      start.disabled = true;
      option.querySelector('input').disabled = true;
      const simplified = reduced.checked;
      const duration = simplified ? 850 : END;
      elapsed = 0;
      updateAudio();
      let first;
      const tick = timestamp => {
        if (!host.isConnected || phase !== 'playing') return stopAudio();
        first ??= timestamp;
        elapsed = timestamp - first;
        if (elapsed >= duration) {
          finish('completed');
          return;
        }
        try { draw(elapsed, simplified); } catch { failed(); return; }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }

    function reset() {
      phase = 'ready';
      result.hidden = next.hidden = replay.hidden = true;
      start.hidden = skip.hidden = option.hidden = false;
      start.disabled = reduced.disabled = false;
      canvas.setAttribute('aria-label', 'Пит-лейн с десятью командными гаражами');
      try { draw(0); } catch { failed(); }
    }

    start.onclick = play;
    skip.onclick = () => {
      if (phase === 'ready' || phase === 'playing') finish('skipped');
    };
    next.onclick = async () => {
      next.disabled = replay.disabled = true;
      if (await persist() || phase === 'failed') enterTeam();
      next.disabled = replay.disabled = false;
    };
    replay.onclick = () => { reset(); play(); };

    try {
      if (!team || !/^#[\da-f]{6}$/i.test(team.color)) throw new Error('Missing team');
      ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      p = painter(ctx);
      background = document.createElement('canvas');
      background.width = WIDTH;
      background.height = HEIGHT;
      drawMap(background.getContext('2d'), teams);
      draw(0);
    } catch { failed(); }
  }

  window.PitStop = {mount};
})();
