(() => {
  /* ---------- elementos ---------- */
  const app = $('#app'), vRoles = $('#vRoles'), vRole = $('#vRole'), roleList = $('#roleList');
  const backdrop = $('#rBackdrop'), cSheet = $('#createSheet'), dlg = $('#closeDialog');
  const closing = $('#closing'), clSheet = $('#clSheet'), clStatus = $('#clStatus');
  const clRing = $('#clRing'), clProg = $('#clProg'), clSegs = $('#clSegs'), clTotal = $('#clTotal'), clSmall = $('#clSmall');
  const clChips = $('#clChips'), clPeople = $('#clPeople');
  const pvWrap = $('#pvWrap'), emojiRow = $('#emojiRow'), colorRow = $('#colorRow');
  const shineToggle = $('#ringToggle'), roleName = $('#roleName'), createBtn = $('#createBtn');

  let T = [], runId = 0;
  const later = (fn, ms) => T.push(setTimeout(fn, ms));
  const wait = ms => new Promise(r => T.push(setTimeout(r, ms)));
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = v => 'R$ ' + v.toFixed(2).replace('.', ',');
  const brl0 = v => 'R$ ' + Math.round(v);
  const local = el => { const a = app.getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: (r.left - a.left) / Z, y: (r.top - a.top) / Z, w: r.width / Z, h: r.height / Z }; };

  /* ---------- dados fictícios ---------- */
  const COLORS = ['var(--primary)', 'var(--mint)', 'oklch(0.68 0.2 350)', 'oklch(0.62 0.17 245)', 'var(--amber)', 'oklch(0.66 0.19 30)'];
  const EMOJIS = ['', '🍺', '🎂', '🍖', '🏖️', '🍕', '⚽', '🎸', '🏠', '✈️', '🎉', '🎮', '💼'];
  const SEED = () => ([
    { id: 'bia', name: 'Aniversário da Bia', emoji: '🎂', color: COLORS[2], shine: true, kind: 'Pontual', meta: '5 pessoas · R$ 450,00', status: '2 pendentes', demo: true },
    { id: 'ze', name: 'Sexta no Bar do Zé', emoji: '🍺', color: COLORS[4], shine: false, kind: 'Recorrente', meta: '4 pessoas · R$ 238,00', status: 'Em dia', ok: true, link: true, requests: [],
      people: [{ id: 'me', n: 'Você', c: 'var(--primary)', owner: true, joined: true }, { id: 'z1', n: 'Caio', c: 'oklch(0.62 0.17 245)', joined: true }, { id: 'z2', n: 'Duda', c: 'oklch(0.68 0.2 350)', joined: true }, { id: 'z3', n: 'Léo', c: 'var(--mint-deep)', joined: true }] }
  ]);
  let roles = SEED();

  const PEOPLE = [
    { id: 'bia', n: 'Bia', c: 'oklch(0.68 0.2 350)', bal: 150 },
    { id: 'luc', n: 'Você', c: 'var(--primary)', bal: 60, me: true },
    { id: 'mar', n: 'Marina', c: 'var(--mint-deep)', bal: -30 },
    { id: 'ana', n: 'Ana', c: 'oklch(0.62 0.17 245)', bal: -90 },
    { id: 'joa', n: 'João', c: 'oklch(0.66 0.19 30)', bal: -90 }
  ];
  const EXPENSES = [
    { by: 'bia', e: '🍖', name: 'Churrasco', v: 240 },
    { by: 'luc', e: '🍺', name: 'Bebidas', v: 150 },
    { by: 'mar', e: '🚗', name: 'Uber', v: 60 }
  ];
  const TOTAL = 450, SHARE = 90;
  const ROUTE = [{ f: 'joa', t: 'bia', v: 90 }, { f: 'ana', t: 'bia', v: 60 }, { f: 'ana', t: 'luc', v: 30 }, { f: 'mar', t: 'luc', v: 30 }];
  const person = id => PEOPLE.find(p => p.id === id);
  const CIRC = 2 * Math.PI * 88;

  function avaHTML(r, cls = '') {
    const inner = r.emoji || esc((r.name.trim()[0] || '?').toUpperCase());
    return `<div class="ava ${cls} ${r.shine ? 'shine' : ''} ${r.emoji ? '' : 'letter'}" style="--pc:${r.color}">${inner}</div>`;
  }

  /* ---------- views ---------- */
  function showView(v, flat) {
    [vRoles, vRole].forEach(x => { if (x !== v) x.classList.remove('show', 'behind', 'leave', 'flat'); });
    v.classList.remove('show', 'behind', 'leave', 'flat'); void v.offsetWidth;
    v.classList.toggle('flat', !!flat); v.classList.add('show');
  }

  function renderList() {
    roleList.innerHTML = roles.slice(0, 3).map((r, i) =>
      `<button class="rcard rise" style="--d:${i + 2}" data-id="${r.id}">${avaHTML(r, 'md')}<span class="info"><b>${esc(r.name)}</b><span>${r.kind} · ${r.meta}</span></span><em class="${r.ok ? 'ok' : ''}">${r.status}</em></button>`).join('');
  }
  roleList.addEventListener('click', e => {
    const card = e.target.closest('.rcard'); if (!card) return;
    openRole(roles.find(x => x.id === card.dataset.id), card.querySelector('.ava'));
  });

  /* ---------- elemento compartilhado: o ícone voa até o cabeçalho ---------- */
  async function morphOpen(fromEl, r, onStart) {
    renderRole(r);
    const target = vRole.querySelector('.role-head .ava');
    const from = local(fromEl);
    const to = { x: 70, y: 62, w: 50 };                  // posição final do ícone no cabeçalho
    const holder = document.createElement('div'); holder.innerHTML = avaHTML(r);
    const m = holder.firstElementChild; m.classList.add('morph');
    m.style.left = from.x + 'px'; m.style.top = from.y + 'px'; m.style.setProperty('--sz', from.w + 'px');
    app.appendChild(m);
    fromEl.style.visibility = 'hidden'; target.style.visibility = 'hidden';
    onStart && onStart();
    vRoles.classList.add('leave');
    later(() => showView(vRole, true), 140);             // a tela chega enquanto o ícone voa
    await m.animate([
      { transform: 'none' },
      { transform: `translate(${to.x - from.x}px,${to.y - from.y}px) scale(${to.w / from.w})` }
    ], { duration: 620, easing: 'cubic-bezier(.34,1.18,.64,1)', fill: 'forwards' }).finished;
    target.style.visibility = ''; m.remove(); fromEl.style.visibility = '';
  }

  function openRole(r, el) {
    buzz(10);
    if (reduce) { renderRole(r); showView(vRole); return; }
    morphOpen(el, r);
  }

  function renderRole(r) {
    const tabs = ['Resumo', 'Despesas', 'Acertos', 'Participantes', 'Convite', 'Ajustes']
      .map((t, i) => `<span class="rtab ${i === 0 ? 'on' : ''}" style="--i:${i}">${t}</span>`).join('');
    const body = r.demo ? `
      <div class="stats3 rise" style="--d:2">
        <div class="stat"><span>Pessoas</span><b>5</b></div>
        <div class="stat"><span>Despesas</span><b>3</b></div>
        <div class="stat"><span>Total</span><b>R$ 450</b></div>
      </div>
      <h3 class="sec rise" style="--d:3">Despesas</h3>
      ${EXPENSES.map((e, i) => `<div class="exp rise" style="--d:${4 + i}"><span class="ic">${e.e}</span><span class="info"><b>${e.name}</b><span>pago por ${person(e.by).me ? 'você' : person(e.by).n} · dividido por 5</span></span><strong>${brl(e.v)}</strong></div>`).join('')}
      <button class="btn secondary close-btn rise" style="--d:7" id="closeBtn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Fechar as contas</button>` : `
      <div class="nb" id="nb">${newBody(r)}</div>`;
    currentRole = r;
    // rolê sem despesa: o botão chama atenção com dois pulsos de anel
    const fresh = !r.demo;
    vRole.innerHTML = `<div class="role-glow" style="--pc:${r.color}"></div>
      <div class="role-head"><button class="back rise" style="--d:0" id="backBtn" aria-label="Voltar">‹</button>${avaHTML(r, 'md')}<div class="rh-info rise" style="--d:1"><h2>${esc(r.name)}</h2><span>${r.kind} · ${r.demo ? 'desde sábado' : 'criado agora'}</span></div></div>
      <div class="rtabs">${tabs}</div>${body}
      <div class="fab-wrap ${fresh ? 'attn' : ''}"><button class="fab" id="fab" aria-label="Lançar despesa" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button><span class="fab-lbl">Despesa</span></div>`;
    vRole.classList.add('has-fab');
    $('#backBtn').addEventListener('click', () => { renderList(); showView(vRoles); buzz(6); });
    const cb = $('#closeBtn'); if (cb) cb.addEventListener('click', () => openDialog(r));
    $('#fab').addEventListener('click', openExpense);
  }

  /* ---------- modal de criação ---------- */
  const sel = { emoji: '', color: COLORS[0], shine: false };
  emojiRow.innerHTML = EMOJIS.map(e => `<button class="emo ${e ? '' : 'none'}" data-e="${e}" aria-label="${e || 'Sem ícone'}">${e || 'Aa'}</button>`).join('');
  colorRow.innerHTML = COLORS.map(c => `<button class="swatch" style="--pc:${c}" data-c="${c}" aria-label="Cor"></button>`).join('');

  function syncPicker() {
    emojiRow.querySelectorAll('.emo').forEach(b => b.classList.toggle('sel', b.dataset.e === sel.emoji));
    colorRow.querySelectorAll('.swatch').forEach(b => b.classList.toggle('sel', b.dataset.c === sel.color));
    shineToggle.checked = sel.shine;
  }
  const updatePreview = pop => { pvWrap.innerHTML = avaHTML({ ...sel, name: roleName.value || '?' }, 'big' + (pop ? ' pop' : '')); };
  emojiRow.addEventListener('click', e => { const b = e.target.closest('.emo'); if (!b) return; sel.emoji = b.dataset.e; syncPicker(); updatePreview(true); buzz(6); });
  colorRow.addEventListener('click', e => { const b = e.target.closest('.swatch'); if (!b) return; sel.color = b.dataset.c; syncPicker(); updatePreview(true); buzz(6); });
  shineToggle.addEventListener('change', () => { sel.shine = shineToggle.checked; updatePreview(true); buzz(6); });
  roleName.addEventListener('input', () => { createBtn.disabled = !roleName.value.trim(); if (!sel.emoji) updatePreview(false); });

  /* ---------- sheet genérico (os três modais de baixo usam este) ---------- */
  let openSheetEl = null, behindView = null, lastFocus = null;
  function showSheet(el, behind) {
    if (openSheetEl) hideSheet();
    openSheetEl = el; behindView = behind; lastFocus = document.activeElement;
    behind.classList.add('behind'); backdrop.classList.add('on');
    el.style.setProperty('--drag', '0px'); el.classList.add('on'); buzz(8);
  }
  function hideSheet() {
    if (!openSheetEl) return;
    const el = openSheetEl; openSheetEl = null;
    el.classList.remove('on', 'dragging'); el.style.setProperty('--drag', '0px');
    backdrop.classList.remove('on'); behindView && behindView.classList.remove('behind');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    el.dispatchEvent(new Event('closed'));
  }
  // arrastar o topo de qualquer sheet para baixo fecha; para cima resiste
  document.querySelectorAll('#app .sheet-drag').forEach(handle => {
    const sheet = handle.closest('.sheet-modal'), D = { on: false, y0: 0, dy: 0 };
    handle.addEventListener('pointerdown', e => { D.on = true; D.y0 = e.clientY; D.dy = 0; sheet.classList.add('dragging'); try { handle.setPointerCapture(e.pointerId); } catch (_) {} });
    handle.addEventListener('pointermove', e => {
      if (!D.on) return;
      const raw = (e.clientY - D.y0) / Z;
      D.dy = raw > 0 ? raw : -Math.sqrt(-raw) * 2;
      sheet.style.setProperty('--drag', D.dy + 'px');
    });
    const end = () => {
      if (!D.on) return; D.on = false; sheet.classList.remove('dragging');
      if (D.dy > 110) hideSheet(); else sheet.style.setProperty('--drag', '0px');
    };
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  });

  function openCreate() {
    Object.assign(sel, { emoji: '', color: COLORS[0], shine: false });
    roleName.value = ''; createBtn.disabled = true; cSheet.querySelector('input[value="Pontual"]').checked = true;
    syncPicker(); updatePreview(false);
    showSheet(cSheet, vRoles);
  }
  $('#openCreate').addEventListener('click', openCreate);

  createBtn.addEventListener('click', async () => {
    if (!roleName.value.trim()) return;
    createBtn.classList.add('loading'); createBtn.disabled = true;
    await wait(550);
    createBtn.classList.remove('loading');
    const r = { id: 'n' + Date.now(), name: roleName.value.trim().replace(/\s+/g, ' '), ...sel,
      kind: cSheet.querySelector('input[name="kind"]:checked').value, meta: '1 pessoa · R$ 0,00', status: 'Novo', ok: true,
      people: [{ id: 'me', n: 'Você', c: 'var(--primary)', owner: true, joined: true }], link: false, requests: [] };
    roles.unshift(r); buzz([10, 30, 40]);
    if (reduce) { hideSheet(); renderRole(r); showView(vRole); return; }
    morphOpen(pvWrap.querySelector('.ava'), r, hideSheet);
  });

  /* ---------- rolê novo: participantes, link e pedidos de entrada ---------- */
  let currentRole = null;
  const PALETTE = ['oklch(0.68 0.2 350)', 'var(--mint-deep)', 'oklch(0.62 0.17 245)', 'oklch(0.66 0.19 30)', 'var(--accent)', 'var(--deep)'];
  const CONTACTS = [{ n: 'Bia', p: '11998765432' }, { n: 'Marina', p: '11987654321' }, { n: 'João', p: '21991234567' }, { n: 'Ana', p: '11976543210' }];

  function newBody(r) {
    const others = r.people.filter(p => !p.owner), waiting = others.filter(p => !p.joined);
    const top = others.length === 0
      ? `<div class="empty rise" style="--d:2">${avaHTML(r, 'sm')}<b>Rolê criado!</b><span>Agora chame a galera e lance as despesas. Dá para fazer agora ou durante o rolê.</span></div>`
      : `<div class="pcard rise" style="--d:2"><div class="pc-top"><b>Participantes</b><span>${r.people.length} pessoas</span></div>
           <div class="stack">${r.people.map((p, i) => `<span class="sa ${p.joined ? 'joined' : 'wait'} ${p.fresh ? 'new' : ''} ${p.popped ? 'pop' : ''}" style="--c:${p.c};--i:${i}" title="${esc(p.n)}">${esc(p.n[0])}</span>`).join('')}</div>
           <span class="pc-sub">${waiting.length ? `${waiting.length} aguardando entrar pelo link` : 'Todo mundo entrou.'}</span></div>`;
    const reqs = r.requests.map(q => `<div class="req ${q.fresh ? 'in' : ''} rise" style="--d:3" data-req="${q.id}"><span class="mini" style="--c:${q.c}">${esc(q.n[0])}</span><span class="info"><b>${esc(q.n)} pediu para entrar</b><span>Telefone conferido</span></span><button class="btn secondary xs" data-no>Recusar</button><button class="btn hero xs" data-ok>Aprovar</button></div>`).join('');
    const acts = [
      ['👥', 'Adicionar participantes', others.length ? `${others.length} na lista · adicionar mais` : 'Nome e telefone de cada um', 'people', false],
      ['🔗', 'Gerar link do rolê', r.link ? 'Link ativo · vale 3 dias' : 'Vale 3 dias, com QR code', 'link', others.length > 0 && !r.link]
    ].map(([ic, t, s, act, next], i) => `<div class="act ${next ? 'next' : ''} rise" style="--d:${4 + i}" data-act="${act}" role="button" tabindex="0"><span class="ic">${ic}</span><span class="info"><b>${t}</b><span>${s}</span></span>${next ? '<em class="nextpill">Próximo passo</em>' : '<span class="chev">›</span>'}</div>`).join('');
    // as marcações de animação valem só para este desenho
    r.people.forEach(p => { p.fresh = false; p.popped = false; }); r.requests.forEach(q => { q.fresh = false; });
    return top + reqs + acts;
  }
  const refreshBody = () => { const nb = $('#nb'); if (nb && currentRole) nb.innerHTML = newBody(currentRole); };

  vRole.addEventListener('click', e => {
    const act = e.target.closest('[data-act]');
    if (act) {
      if (act.dataset.act === 'people') openPeople();
      else if (act.dataset.act === 'link') openLink();
      else { act.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 320 }); }
      return;
    }
    const req = e.target.closest('[data-req]');
    if (req && (e.target.closest('[data-ok]') || e.target.closest('[data-no]'))) decide(req, !!e.target.closest('[data-ok]'));
  });
  vRole.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-act]')) { e.preventDefault(); e.target.click(); } });

  // --- adicionar participantes
  const pSheet = $('#peopleSheet'), tableRow = $('#tableRow'), pName = $('#pName'), pPhone = $('#pPhone');
  const pAdd = $('#pAdd'), pMsg = $('#pMsg'), fName = $('#fName'), fPhone = $('#fPhone');
  const digits = v => v.replace(/\D/g, '').slice(0, 11);
  function fmtPhone(v) {
    const d = digits(v); if (!d) return '';
    if (d.length < 3) return '(' + d;
    const ddd = d.slice(0, 2), r = d.slice(2);
    if (r.length <= 4) return `(${ddd}) ${r}`;
    return r.length <= 8 ? `(${ddd}) ${r.slice(0, 4)}-${r.slice(4)}` : `(${ddd}) ${r.slice(0, 5)}-${r.slice(5)}`;
  }
  const chipHTML = (p, fresh) => `<span class="tchip ${fresh ? 'new' : ''}"><span class="mini" style="--c:${p.c}">${esc(p.n[0])}</span>${esc(p.n)}</span>`;
  function validate() { pAdd.disabled = !(pName.value.trim() && digits(pPhone.value).length >= 10); }
  function setMsg(txt, err) { pMsg.textContent = txt; pMsg.classList.toggle('err', !!err); }

  function openPeople() {
    tableRow.innerHTML = currentRole.people.map(p => chipHTML(p)).join('');
    pName.value = ''; pPhone.value = ''; setMsg(''); validate();
    fName.classList.remove('err'); fPhone.classList.remove('err');
    showSheet(pSheet, vRole);
  }
  pName.addEventListener('input', () => { fName.classList.remove('err'); setMsg(''); validate(); });
  pPhone.addEventListener('input', () => { pPhone.value = fmtPhone(pPhone.value); fPhone.classList.remove('err'); setMsg(''); validate(); });
  $('#pickContact').addEventListener('click', () => {
    const used = new Set(currentRole.people.map(p => p.n.toLowerCase()));
    const c = CONTACTS.find(x => !used.has(x.n.toLowerCase())); if (!c) { setMsg('Sua agenda já está toda no rolê.'); return; }
    pName.value = c.n; pPhone.value = fmtPhone(c.p);
    [pName, pPhone].forEach(i => { i.classList.remove('filled'); void i.offsetWidth; i.classList.add('filled'); });
    setMsg(''); validate(); buzz(6);
  });
  function shakeField(f) { f.classList.remove('err'); void f.offsetWidth; f.classList.add('err'); buzz([20, 40, 20]); }
  pAdd.addEventListener('click', () => {
    const name = pName.value.trim().replace(/\s+/g, ' ');
    if (currentRole.people.some(p => p.n.toLowerCase() === name.toLowerCase())) { shakeField(fName); setMsg('Já tem alguém com esse nome no rolê.', true); return; }
    if (digits(pPhone.value).length < 10) { shakeField(fPhone); setMsg('Confira o telefone com DDD.', true); return; }
    pAdd.classList.add('loading'); pAdd.disabled = true;
    later(() => {
      pAdd.classList.remove('loading');
      const p = { id: 'p' + Date.now(), n: name, c: PALETTE[(currentRole.people.length - 1) % PALETTE.length], joined: false, fresh: true };
      currentRole.people.push(p);
      tableRow.insertAdjacentHTML('beforeend', chipHTML(p, true));
      setMsg(`${name} foi adicionado(a) ao rolê.`);
      pName.value = ''; pPhone.value = ''; validate(); pName.focus({ preventScroll: true });
      currentRole.meta = `${currentRole.people.length} pessoas · R$ 0,00`;
      refreshBody(); buzz(10);
    }, 350);
  });
  $('#pDone').addEventListener('click', hideSheet);

  // --- link do rolê
  const lSheet = $('#linkSheet'), qr = $('#qr'), qrWrap = $('#qrWrap'), urlRow = $('#urlRow'), linkNote = $('#linkNote');
  const genBtn = $('#genBtn'), shareBtn = $('#shareBtn'), copyBtn = $('#copyBtn');
  function buildQR() {
    const N = 25, cells = [];
    const finder = (r, c) => { for (const [fr, fc] of [[0, 0], [0, N - 7], [N - 7, 0]]) { const y = r - fr, x = c - fc; if (y >= 0 && y < 7 && x >= 0 && x < 7) return (y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4)) ? 1 : 0; } return -1; };
    let seed = 7;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const f = finder(r, c); seed = (seed * 9301 + 49297) % 233280;
      const on = f === -1 ? seed / 233280 > .52 : f === 1;
      cells.push(`<i class="${on ? '' : 'o'}" style="--k:${r + c}"></i>`);
    }
    qr.innerHTML = cells.join('');
  }
  buildQR();
  function openLink() {
    const has = currentRole.link;
    qr.classList.remove('on'); qrWrap.classList.remove('gen'); urlRow.classList.remove('on'); linkNote.classList.remove('on');
    genBtn.textContent = has ? 'Gerar novo link' : 'Gerar link'; shareBtn.disabled = true;
    showSheet(lSheet, vRole);
  }
  genBtn.addEventListener('click', () => {
    genBtn.classList.add('loading'); genBtn.disabled = true;
    qr.classList.remove('on'); qrWrap.classList.remove('gen'); urlRow.classList.remove('on'); linkNote.classList.remove('on');
    later(() => {
      genBtn.classList.remove('loading'); genBtn.disabled = false; genBtn.textContent = 'Gerar novo link';
      $('#urlField').value = 'gorole.app/entrar/' + Math.random().toString(36).slice(2, 10);
      qrWrap.classList.add('gen'); void qr.offsetWidth; qr.classList.add('on');
      later(() => { urlRow.classList.add('on'); linkNote.classList.add('on'); shareBtn.disabled = false; }, 420);
      currentRole.link = true; refreshBody(); buzz([10, 30, 40]);
    }, 650);
  });
  copyBtn.addEventListener('click', () => {
    copyBtn.textContent = '✓ Copiado'; copyBtn.classList.add('ok'); buzz(8);
    later(() => { copyBtn.textContent = 'Copiar'; copyBtn.classList.remove('ok'); }, 1600);
  });
  shareBtn.addEventListener('click', () => { shareBtn.animate([{ transform: 'scale(1)' }, { transform: 'scale(.95)' }, { transform: 'scale(1)' }], { duration: 250 }); toast(null, 'Abrindo o compartilhar do celular…'); });

  // --- pedidos de entrada (simulados: a galera abre o link e confirma o telefone)
  const toastEl = $('#toast');
  function toast(p, txt) {
    const av = $('#toastAva');
    av.style.display = p ? '' : 'none'; if (p) { av.style.setProperty('--c', p.c); av.textContent = p.n[0]; }
    $('#toastTxt').textContent = txt;
    toastEl.classList.remove('on'); void toastEl.offsetWidth; toastEl.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('on'), 2600);
  }
  function nextRequest(r, delay) {
    later(() => {
      if (r !== currentRole || !r.link || r.requests.length) return;
      const p = r.people.find(x => !x.owner && !x.joined && !x.asked); if (!p) return;
      p.asked = true;
      r.requests.push({ id: p.id, n: p.n, c: p.c, fresh: true });
      refreshBody(); toast(p, `${p.n} pediu para entrar`); buzz([8, 40, 8]);
    }, delay);
  }
  lSheet.addEventListener('closed', () => { if (currentRole && currentRole.link) nextRequest(currentRole, 1400); });
  function decide(card, ok) {
    const r = currentRole, q = r.requests.find(x => x.id === card.dataset.req); if (!q) return;
    card.classList.add('out');
    later(() => {
      r.requests = r.requests.filter(x => x !== q);
      const p = r.people.find(x => x.id === q.id);
      if (ok) { p.joined = true; p.popped = true; toast(p, `${p.n} entrou no rolê`); buzz([10, 30, 40]); }
      else { p.asked = false; toast(null, `Pedido recusado. O nome de ${p.n} ficou livre de novo.`); buzz(10); }
      refreshBody();
      if (ok) nextRequest(r, 1500);
    }, 380);
  }

  /* ---------- botão de despesa (centro) e suas opções ---------- */
  const eSheet = $('#expSheet');
  function openExpense() {
    const fab = $('#fab'); fab.classList.add('open'); fab.closest('.fab-wrap').classList.remove('attn'); buzz(10);
    showSheet(eSheet, vRole);
  }
  eSheet.addEventListener('closed', () => { const fab = $('#fab'); if (fab) fab.classList.remove('open'); });
  eSheet.addEventListener('click', e => {
    const opt = e.target.closest('[data-exp]'); if (!opt) return;
    hideSheet(); toast(null, `Abre: ${opt.querySelector('b').textContent}`);
  });
  eSheet.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-exp]')) { e.preventDefault(); e.target.click(); } });
  $('#expCancel').addEventListener('click', hideSheet);

  /* ---------- diálogo "Fechar as contas?" ---------- */
  let dlgRole = null;
  function openDialog(r) {
    dlgRole = r;
    $('#dlgPlanet').innerHTML = avaHTML(r, 'md');
    vRole.classList.add('behind'); backdrop.classList.add('on'); dlg.classList.add('on'); buzz(8);
  }
  function closeDialog() { dlg.classList.remove('on'); backdrop.classList.remove('on'); vRole.classList.remove('behind'); }
  $('#dlgCancel').addEventListener('click', closeDialog);
  $('#dlgGo').addEventListener('click', () => { closeDialog(); vRole.classList.add('leave'); runClosing(); });
  backdrop.addEventListener('click', () => { if (dlg.classList.contains('on')) closeDialog(); else hideSheet(); });
  addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (dlg.classList.contains('on')) closeDialog(); else hideSheet(); });

  /* ---------- fechamento: aurora + anel + check ---------- */
  function setClStatus(txt, done) {
    clStatus.classList.add('swap');
    later(() => { clStatus.textContent = txt; clStatus.classList.toggle('done', !!done); clStatus.classList.remove('swap'); }, 180);
  }
  function countTo(el, a, b, dur, fmt) {
    const t0 = performance.now();
    const step = now => { const p = clamp((now - t0) / dur, 0, 1); el.textContent = fmt(a + (b - a) * easeOut(p)); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  const balText = p => p.bal > 0 ? `recebe ${brl(p.bal)}` : `paga ${brl(-p.bal)}`;
  function setVal(el, txt) { el.textContent = txt; el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); }

  function buildStage() {
    closing.dataset.phase = 'sum';
    clProg.style.opacity = 1; clProg.style.strokeDashoffset = CIRC;
    clTotal.textContent = 'R$ 0'; clSmall.textContent = 'Total do rolê';
    // 5 fatias do anel, uma por pessoa (aparecem na divisão)
    const seg = CIRC / PEOPLE.length;
    clSegs.innerHTML = PEOPLE.map((p, i) =>
      `<circle class="seg" cx="100" cy="100" r="88" style="stroke:${p.c};stroke-dasharray:${seg} ${CIRC};transform:rotate(${i * 360 / PEOPLE.length}deg);opacity:0"/>`).join('');
    clChips.innerHTML = EXPENSES.map(e => `<span class="xchip" style="opacity:0">${e.e} ${brl0(e.v)} <span>· ${person(e.by).me ? 'você' : person(e.by).n}</span></span>`).join('');
    clPeople.innerHTML = PEOPLE.map(p =>
      `<div class="prow" id="pr-${p.id}"><span class="bar" style="--c:${p.c}"></span><span class="mini" style="--c:${p.c}">${p.n[0]}</span><span class="nm">${p.n}</span><span class="val"></span></div>`).join('');
    clSheet.classList.remove('on'); clSheet.innerHTML = '';
  }

  async function runClosing() {
    const run = ++runId, alive = () => run === runId;
    buildStage();
    closing.classList.remove('result'); closing.classList.add('on');
    clStatus.textContent = 'Somando as despesas…'; clStatus.classList.remove('done');
    buzz(15);
    await wait(650); if (!alive()) return;

    // 1. as despesas aparecem e "caem" no anel, que vai enchendo
    const chips = [...clChips.children];
    chips.forEach((c, i) => c.animate([{ opacity: 0, transform: 'translateY(12px) scale(.9)' }, { opacity: 1, transform: 'none' }],
      { duration: 500, delay: i * 90, easing: 'cubic-bezier(.34,1.4,.64,1)', fill: 'forwards' }));
    await wait(700); if (!alive()) return;
    let sum = 0;
    for (const [i, e] of EXPENSES.entries()) {
      const c = chips[i], a = local(c), r = local(clRing);
      const dx = r.x + r.w / 2 - (a.x + a.w / 2), dy = r.y + r.h / 2 - (a.y + a.h / 2);
      c.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: 0 }],
        { duration: 520, easing: 'cubic-bezier(.55,0,.75,.4)', fill: 'forwards' }).finished.then(() => {
          if (!alive()) return;
          const from = sum; sum += e.v;
          countTo(clTotal, from, sum, 450, brl0);
          clProg.style.strokeDashoffset = CIRC * (1 - sum / TOTAL);
          clRing.classList.remove('pulse'); void clRing.offsetWidth; clRing.classList.add('pulse'); buzz(6);
        }).catch(() => {});                              // cancelada pelo "Pular"
      await wait(380); if (!alive()) return;
    }
    await wait(1000); if (!alive()) return;

    // 2. divide: o anel se parte em fatias, uma por pessoa
    setClStatus('Dividindo por 5…');
    closing.dataset.phase = 'split';
    clProg.style.opacity = 0;
    const seg = CIRC / PEOPLE.length;
    [...clSegs.children].forEach((s, i) => {
      s.style.opacity = 1;
      later(() => { s.style.strokeDasharray = `${seg - 14} ${CIRC}`; }, 60 + i * 60);   // abre o espaço entre as fatias
    });
    clSmall.textContent = 'cada um consumiu'; countTo(clTotal, TOTAL, SHARE, 700, brl0);
    PEOPLE.forEach((p, i) => later(() => {
      if (!alive()) return;
      const row = $('#pr-' + p.id); row.classList.add('in'); setVal(row.querySelector('.val'), brl(SHARE));
    }, 250 + i * 80));
    await wait(1700); if (!alive()) return;

    // 3. saldo de cada um
    setClStatus('Calculando a rota com menos Pix…');
    closing.dataset.phase = 'bal';
    PEOPLE.forEach((p, i) => later(() => {
      if (!alive()) return;
      const row = $('#pr-' + p.id);
      row.classList.add(p.bal > 0 ? 'cred' : 'debt'); setVal(row.querySelector('.val'), balText(p));
      clSegs.children[i].style.opacity = p.bal > 0 ? 1 : .35;
    }, i * 110));
    await wait(1500); if (!alive()) return;

    // 4. o anel se fecha num check
    finishStage();
    buzz([10, 30, 40]);
    await wait(1100); if (!alive()) return;
    showResult();
  }

  function finishStage() {
    setClStatus('4 Pix em vez de 9', true);
    [...clSegs.children].forEach(s => { s.style.opacity = 0; });
    clProg.style.opacity = 1; clProg.style.strokeDashoffset = 0;
    closing.dataset.phase = 'done';
  }

  function showResult() {
    clSheet.innerHTML = `<span class="grab"></span>
      <div class="cs-top m-rise" style="--d:0"><b>Acertos</b><span class="pill-mint">4 Pix em vez de 9</span></div>
      <p class="m-rise" style="--d:1">Rota inteligente: ninguém precisa pagar quem pagou a despesa original, só os saldos finais importam.</p>
      ${ROUTE.map((r, i) => { const f = person(r.f), t = person(r.t); return `<div class="tr m-rise ${f.me || t.me ? 'me' : ''}" style="--d:${i + 2}"><span class="mini" style="--c:${f.c}">${f.n[0]}</span><span class="flow" style="--c1:${f.c};--c2:${t.c}"></span><span class="mini" style="--c:${t.c}">${t.n[0]}</span><span class="who">${f.n} paga ${t.me ? 'você' : t.n}</span><strong>${brl(r.v)}</strong></div>`; }).join('')}
      <div class="you m-rise" style="--d:6">Você recebe <b>R$ 60,00</b> de Ana e Marina</div>
      <button class="btn hero m-rise" style="--d:7" id="clDone">Ver acertos</button>`;
    closing.classList.add('result');
    void clSheet.offsetWidth; clSheet.classList.add('on');
    $('#clDone').addEventListener('click', endClosing);
  }

  // "Pular": vai direto ao estado final
  $('#clSkip').addEventListener('click', () => {
    if (!closing.classList.contains('on') || closing.classList.contains('result')) return;
    T.forEach(clearTimeout); T = []; runId++;
    clChips.getAnimations({ subtree: true }).forEach(a => a.cancel());
    [...clChips.children].forEach(c => { c.style.opacity = 0; });
    clTotal.textContent = brl0(SHARE);
    PEOPLE.forEach(p => { const row = $('#pr-' + p.id); row.classList.add('in', p.bal > 0 ? 'cred' : 'debt'); row.querySelector('.val').textContent = balText(p); });
    clStatus.classList.remove('swap');
    finishStage();
    clStatus.textContent = '4 Pix em vez de 9'; clStatus.classList.add('done');
    showResult();
  });

  function endClosing() {
    runId++;
    clSheet.classList.remove('on');
    closing.classList.remove('on', 'result'); closing.dataset.phase = '';
    showView(vRole);
  }

  /* ---------- reiniciar ---------- */
  $('#resetRoles').addEventListener('click', () => {
    T.forEach(clearTimeout); T = []; runId++;
    roles = SEED(); currentRole = null;
    hideSheet(); closeDialog(); toastEl.classList.remove('on');
    closing.classList.remove('on', 'result'); closing.dataset.phase = ''; clSheet.classList.remove('on');
    app.querySelectorAll('.morph').forEach(n => n.remove());
    renderList(); showView(vRoles);
  });

  renderList();
})();
