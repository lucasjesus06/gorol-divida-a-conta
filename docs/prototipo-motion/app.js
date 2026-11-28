const $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOut = p => 1 - Math.pow(1 - p, 3);
const rnd = (a, b) => a + Math.random() * (b - a);
const buzz = p => { try { navigator.userActivation?.hasBeenActive && navigator.vibrate?.(p); } catch (e) {} };

/* ---------- escala dos celulares para caber na janela ---------- */
let Z = 1;
function fit() {
  Z = clamp(Math.min((innerHeight - 140) / 864, (innerWidth - 32) / 410), .5, 1);
  document.querySelectorAll('.phone').forEach(p => p.style.setProperty('--s', Z.toFixed(3)));
}
fit(); addEventListener('resize', fit);

/* =================== LOGIN =================== */
const lights = $('#lights');
const login = $('#login'), logo = $('#logo'), logoBase = $('#logoBase'), splash = $('#splash'), orbit = $('#orbit');

const SPARKLE = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 0c.6 7.2 4.8 11.4 12 12-7.2.6-11.4 4.8-12 12-.6-7.2-4.8-11.4-12-12C7.2 11.4 11.4 7.2 12 0Z"/></svg>';
const ITEMS = [
  ['sparkle'], ['avatar', 'L', 0], ['chopp'], ['diamond'], ['nota'], ['coin'], ['avatar', 'M', 1], ['sparkle'],
  ['diamond'], ['avatar', 'J', 2], ['chopp'], ['coin'], ['nota'], ['sparkle'], ['avatar', 'B', 3], ['diamond']
];
const items = ITEMS.map(([type, letter, hue], i) => {
  const el = document.createElement('div');
  el.className = 'item ' + type + (type === 'avatar' ? ' av-' + hue : '');
  el.innerHTML = type === 'sparkle' ? SPARKLE : type === 'avatar' ? letter : type === 'chopp' ? '🍺'
    : type === 'nota' ? '<b>NFC-e</b><i></i><i></i><i></i>' : type === 'coin' ? 'R$' : '';
  const depth = rnd(.35, 1);
  el.style.zIndex = depth > .82 ? 6 : 2;               // os "mais perto" passam na frente do logo
  el.style.filter = `blur(${((1 - depth) * 2.4).toFixed(1)}px)`;
  orbit.appendChild(el);
  const rx = rnd(110, 178);
  return { el, depth, rx, ry: rx * rnd(.55, .75), a0: i / ITEMS.length * Math.PI * 2 + rnd(-.25, .25),
           speed: rnd(.05, .09), bob: rnd(3, 8), bobS: rnd(.6, 1.3), ph: rnd(0, 6.28),
           rot: type === 'avatar' || type === 'coin' ? 0 : rnd(-14, 14) };
});

// estrelinhas da "via láctea": quase paradas no ócio, viram rastros de luz no mergulho
const STAR_COLORS = ['c-white', 'c-white', 'c-glow', 'c-mint'];
const stars = Array.from({ length: 70 }, () => {
  const el = document.createElement('i');
  el.className = 'star ' + STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)];
  orbit.appendChild(el);
  return { el, a0: rnd(0, Math.PI * 2), r: rnd(25, 210), k: rnd(.6, .8), sp: rnd(.015, .04), base: rnd(.12, .5), tw: rnd(.8, 2.2), ph: rnd(0, 6.28), size: rnd(.6, 1.3) };
});

// mergulho (warp): 0 = parado, 1 = atravessou
const warp = { on: false, t0: 0 };
const DUR = 1200;
const easeIn = p => p * p * p;

// logo: posição de arraste + mola
const S = { x: 0, y: 0, vx: 0, vy: 0, drag: false, bx: 0, by: 0, sx: 0, sy: 0, lt: 0, hold: 0 };
const MAX = 40;  // deslocamento máximo visual (borracha)

logo.addEventListener('pointerdown', e => {
  S.drag = true; S.bx = S.x; S.by = S.y; S.sx = e.clientX; S.sy = e.clientY; S.lt = performance.now();
  S.vx = S.vy = 0;
  try { logo.setPointerCapture(e.pointerId); } catch (_) {}
  buzz(8);
});
logo.addEventListener('pointermove', e => {
  if (!S.drag) return;
  const rx = S.bx + (e.clientX - S.sx) / Z, ry = S.by + (e.clientY - S.sy) / Z;
  const d = Math.hypot(rx, ry), f = d ? MAX * Math.tanh(d / MAX) / d : 0;
  const nx = rx * f, ny = ry * f, now = performance.now(), dt = Math.max(8, now - S.lt) / 1000;
  S.vx = (nx - S.x) / dt; S.vy = (ny - S.y) / dt; S.x = nx; S.y = ny; S.lt = now;
});
const release = () => { if (S.drag) { S.drag = false; buzz(5); } };
logo.addEventListener('pointerup', release);
logo.addEventListener('pointercancel', release);

let introT = performance.now(), last = performance.now();
function frame(now) {
  const dt = Math.min(.033, (now - last) / 1000); last = now;
  const t = now / 1000;

  if (!S.drag) {                       // mola: stiffness 220, damping 12
    S.vx += (-220 * S.x - 12 * S.vx) * dt; S.vy += (-220 * S.y - 12 * S.vy) * dt;
    S.x += S.vx * dt; S.y += S.vy * dt;
  }
  S.hold += ((S.drag ? 1 : 0) - S.hold) * Math.min(1, dt * 12);

  const amp = reduce ? 0 : 1;
  const fy = Math.sin(t * 2 * Math.PI / 4.5) * 6 * amp;
  const fr = Math.sin(t * 2 * Math.PI / 5.3 + 1) * 1.5 * amp;
  const W = warp.on ? easeIn(clamp((now - warp.t0) / DUR, 0, 1)) : 0;
  const fadeEnd = 1 - clamp((W - .55) / .45, 0, 1);    // tudo some no fim do mergulho

  logo.style.transform =
    `translate3d(${S.x}px,${S.y + fy}px,0) rotateX(${-(S.y / MAX) * 12}deg) rotateY(${(S.x / MAX) * 12}deg) rotateZ(${fr}deg) scale(${(1 + .06 * S.hold) * (1 + W * 16)})`;
  logo.style.opacity = (1 - clamp((W - .15) / .45, 0, 1)).toFixed(3);

  // luzes do fundo andam ao contrário do logo e se abrem no mergulho
  lights.style.transform = `translate3d(${-S.x * .5}px,${-S.y * .5}px,0) scale(${1 + W * .9})`;

  const since = now - introT;
  items.forEach((o, i) => {
    const p = easeOut(clamp((since - 800 - i * 45) / 950, 0, 1));
    const a = o.a0 + (reduce ? 0 : t * o.speed);
    const r = (1 + (1 - p) * .9) * (1 + W * 7 * (.5 + o.depth));   // entram de fora; no mergulho passam voando
    const par = .25 + o.depth * 1.25;                   // parallax: mais perto = mexe mais
    const x = Math.cos(a) * o.rx * r + S.x * par;
    const y = Math.sin(a) * o.ry * r + Math.sin(t * o.bobS + o.ph) * o.bob * amp + (S.y + fy * .5) * par;
    const sc = (.5 + .5 * o.depth) * (.6 + .4 * p) * (1 + W * 3.5 * o.depth);
    o.el.style.transform = `translate3d(${x}px,${y}px,0) rotate(${o.rot + Math.sin(t * .5 + o.ph) * 4 * amp}deg) scale(${sc})`;
    o.el.style.opacity = (p * (.45 + .55 * o.depth) * fadeEnd).toFixed(3);
  });

  const sp = easeOut(clamp((since - 700) / 1400, 0, 1));
  stars.forEach(s => {
    const a = s.a0 + (reduce ? 0 : t * s.sp);
    const r = s.r * (1 + W * 9);
    const x = Math.cos(a) * r, y = Math.sin(a) * r * s.k;
    const ang = Math.atan2(y, x);                       // rastro aponta para fora do centro
    const twinkle = reduce ? 1 : .7 + .3 * Math.sin(t * s.tw + s.ph);
    const op = (s.base * twinkle + W * (1 - s.base)) * sp * fadeEnd;
    s.el.style.transform = `translate3d(${x}px,${y}px,0) rotate(${ang}rad) scale(${(1 + W * 22) * s.size},${s.size})`;
    s.el.style.opacity = op.toFixed(3);
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---- formulário: e-mail -> código ---- */
const stepEmail = $('#stepEmail'), stepCode = $('#stepCode'), email = $('#email');
const otp = $('#otp'), otpInput = $('#otpInput'), boxes = [...otp.querySelectorAll('.box')];
const verifyBtn = $('#verify'), otpErr = $('#otpErr'), sendBtn = $('#sendCode');
let formTimers = [];

function showStep(step) {
  const toCode = step === 'code';
  stepEmail.classList.toggle('active', !toCode); stepEmail.classList.toggle('left', toCode);
  stepCode.classList.toggle('active', toCode);
}

stepEmail.addEventListener('submit', e => {
  e.preventDefault();
  $('#emailEcho').textContent = email.value.trim() || 'voce@email.com';
  sendBtn.classList.add('loading'); sendBtn.disabled = true;
  formTimers.push(setTimeout(() => {
    sendBtn.classList.remove('loading'); sendBtn.disabled = false;
    otpInput.value = ''; otp.classList.remove('ok', 'err'); renderOtp();
    verifyBtn.textContent = 'Entrar'; verifyBtn.classList.remove('done');
    showStep('code'); buzz(10);
    formTimers.push(setTimeout(() => otpInput.focus({ preventScroll: true }), 350));
  }, 900));
});

function renderOtp() {
  const v = otpInput.value.replace(/\D/g, '').slice(0, 6);
  otpInput.value = v;
  const focused = document.activeElement === otpInput;
  boxes.forEach((b, i) => {
    const d = v[i] || '';
    if (b.textContent !== d) {
      b.textContent = d;
      if (d) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
    }
    b.classList.toggle('active', focused && i === Math.min(v.length, 5) && !(v.length === 6 && i === 5 && d));
  });
  verifyBtn.disabled = v.length < 6;
}
otpInput.addEventListener('input', () => { otp.classList.remove('err', 'ok'); otpErr.textContent = ''; renderOtp(); });
otpInput.addEventListener('focus', renderOtp);
otpInput.addEventListener('blur', renderOtp);

stepCode.addEventListener('submit', e => {
  e.preventDefault();
  if (otpInput.value.length < 6) return;
  verifyBtn.classList.add('loading'); verifyBtn.disabled = true;
  formTimers.push(setTimeout(() => {
    verifyBtn.classList.remove('loading');
    if (otpInput.value === '123456') {
      otp.classList.add('ok'); verifyBtn.textContent = 'Entrou ✓'; verifyBtn.classList.add('done');
      S.vy = -520;                                    // o logo dá um pulinho de comemoração
      buzz([10, 30, 40]);
      formTimers.push(setTimeout(startWarp, 750));
    } else {
      otp.classList.remove('err'); void otp.offsetWidth; otp.classList.add('err');
      otpErr.textContent = 'Código inválido ou expirado.';
      verifyBtn.disabled = false; buzz([20, 40, 20]);
    }
  }, 800));
});
$('#backEmail').addEventListener('click', () => showStep('email'));

/* ---- mergulho e próxima tela ---- */
const flash = $('#flash'), scrTerms = $('#scrTerms'), scrHome = $('#scrHome');
const acceptTerms = $('#acceptTerms'), acceptBtn = $('#acceptBtn');

function startWarp() {
  if (reduce) { showNext(); return; }                // sem movimento: só troca com fade
  S.drag = false;
  warp.on = true; warp.t0 = performance.now();
  login.classList.add('warping'); buzz(15);
  formTimers.push(setTimeout(() => { flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); }, DUR - 350));
  formTimers.push(setTimeout(showNext, DUR - 150));
}
function showNext() {
  const target = document.querySelector('input[name="after"]:checked').value === 'home' ? scrHome : scrTerms;
  login.classList.add('warping');
  target.classList.add('show'); buzz(10);
}
acceptTerms.addEventListener('change', () => { acceptBtn.disabled = !acceptTerms.checked; if (acceptTerms.checked) buzz(8); });
acceptBtn.addEventListener('click', () => {
  scrTerms.classList.remove('show'); scrTerms.classList.add('away');
  formTimers.push(setTimeout(() => scrHome.classList.add('show'), 180));
});
function resetNext() {
  warp.on = false;
  login.classList.remove('warping'); flash.classList.remove('go');
  [scrTerms, scrHome].forEach(s => s.classList.remove('show', 'away'));
  acceptTerms.checked = false; acceptBtn.disabled = true;
}

let introTimers = [];
function intro() {
  introTimers.forEach(clearTimeout); introTimers = [];
  formTimers.forEach(clearTimeout); formTimers = [];
  resetNext();
  showStep('email'); stepEmail.classList.remove('left');
  sendBtn.classList.remove('loading'); sendBtn.disabled = false;
  introT = performance.now();
  login.classList.remove('in'); login.classList.add('splashing');
  splash.classList.remove('gone'); logoBase.classList.add('center');
  void logoBase.offsetWidth;
  introTimers.push(setTimeout(() => {
    splash.classList.add('gone'); login.classList.remove('splashing'); logoBase.classList.remove('center');
  }, 750));
  introTimers.push(setTimeout(() => login.classList.add('in'), 1100));
}
$('#replayIntro').addEventListener('click', intro);
intro();

/* =================== COMPROVANTE =================== */
const nf = $('#nf'), knob = $('#knob'), glow = $('#swipeGlow'), sheet = $('#sheet'), statusText = $('#statusText');
let state = 'confirm', timers = [];
const K = { sy: 0, d: 0, p: 0, drag: false, c50: false, c85: false };
const TRAVEL = 150;

function setProgress(p, vis) {
  K.p = p;
  knob.style.transform = `translateY(${-vis}px) scale(${1 + p * .03})`;
  knob.querySelector('.lbl').style.opacity = 1 - p * 1.2;
  glow.style.opacity = p;
  glow.style.transform = `scale(${.6 + p * .8})`;
  sheet.style.setProperty('--p', p);
}

knob.addEventListener('pointerdown', e => {
  if (state !== 'confirm') return;
  K.drag = true; K.sy = e.clientY; K.d = 0; K.c50 = K.c85 = false;
  knob.classList.remove('nudge');
  knob.style.transition = glow.style.transition = 'none';
  try { knob.setPointerCapture(e.pointerId); } catch (_) {}
  buzz(8);
});
knob.addEventListener('pointermove', e => {
  if (!K.drag) return;
  K.d = Math.max(0, (K.sy - e.clientY) / Z);
  const vis = K.d <= TRAVEL ? K.d : TRAVEL + (K.d - TRAVEL) * .25;
  const p = clamp(K.d / TRAVEL, 0, 1);
  if (p >= .5 && !K.c50) { K.c50 = true; buzz(12); }
  if (p >= .85 && !K.c85) { K.c85 = true; buzz(25); }
  if (p < .85) K.c85 = false;
  setProgress(p, vis);
});
function knobUp() {
  if (!K.drag) return;
  K.drag = false;
  if (K.p >= .85) { send(); return; }
  knob.style.transition = 'transform .6s cubic-bezier(.34,1.56,.64,1)';
  glow.style.transition = 'opacity .4s, transform .5s';
  setProgress(0, 0);
  if (K.d < 6) knob.classList.add('nudge');          // toque simples: dica de que é para arrastar
}
knob.addEventListener('pointerup', knobUp);
knob.addEventListener('pointercancel', knobUp);
knob.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && state === 'confirm') { e.preventDefault(); send(); } });

const STEPS = ['Enviando comprovante…', 'Lendo o comprovante…', 'Conferindo valor e destinatário…'];
const ICONS = {
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};
const OUTCOMES = {
  warn: { cls: 'is-warn', status: 'Precisa da confirmação da Marina', icon: 'clock',
          title: 'Mandamos para a Marina confirmar',
          text: 'O valor ou o destinatário do comprovante é diferente do que você declarou.', btn: 'Entendi', vib: 20 },
  err:  { cls: 'is-error', status: 'Não deu certo', icon: 'x',
          title: 'Isso não parece um comprovante de Pix',
          text: 'Envie o comprovante que o app do banco gera depois do Pix.', btn: 'Tentar de novo', vib: [20, 40, 20] }
};

function setStatus(txt) {
  statusText.classList.add('swap');
  timers.push(setTimeout(() => { statusText.textContent = txt; statusText.classList.remove('swap'); }, 180));
}

function send() {
  state = 'processing';
  knob.style.transition = 'transform .5s cubic-bezier(.2,.8,.2,1), opacity .3s';
  knob.style.transform = 'translateY(-260px)'; knob.style.opacity = 0;
  nf.classList.add('is-processing'); buzz(30);
  statusText.textContent = STEPS[0];
  timers.push(setTimeout(() => setStatus(STEPS[1]), 1150));
  timers.push(setTimeout(() => setStatus(STEPS[2]), 2300));

  const outcome = document.querySelector('input[name="outcome"]:checked').value;
  if (outcome !== 'ok') {
    const o = OUTCOMES[outcome];
    timers.push(setTimeout(() => {
      state = outcome;
      $('#outIc').innerHTML = ICONS[o.icon];
      $('#outTitle').textContent = o.title; $('#outText').textContent = o.text; $('#outBtn').textContent = o.btn;
      nf.classList.add(o.cls); setStatus(o.status); buzz(o.vib);
    }, 3400));
    return;
  }
  timers.push(setTimeout(() => { state = 'ring'; nf.classList.add('is-ring'); }, 3400));
  timers.push(setTimeout(() => { state = 'success'; nf.classList.add('is-success'); buzz([10, 30, 40]); }, 4500));
}

function resetNf() {
  timers.forEach(clearTimeout); timers = [];
  nf.classList.remove('is-processing', 'is-ring', 'is-success', 'is-error', 'is-warn');
  state = 'confirm';
  knob.style.transition = 'none'; knob.style.opacity = 1;
  glow.style.transition = 'none';
  setProgress(0, 0);
  statusText.textContent = STEPS[0];
}
$('#resetNf').addEventListener('click', resetNf);
$('#done').addEventListener('click', resetNf);
$('#outBtn').addEventListener('click', resetNf);
document.querySelectorAll('input[name="outcome"]').forEach(r => r.addEventListener('change', resetNf));
