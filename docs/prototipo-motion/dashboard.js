(() => {
  const dash = $('#dash'), scroller = $('#dScroll'), body = $('#dBody'), tip = $('#dTip'), ind = $('#pInd'), periods = $('#periods');
  const money = v => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  const moneyC = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const daysTxt = v => v === null ? 'sem dados' : v < 1 ? 'menos de 1 dia' : `${v.toFixed(1).replace('.', ',')} ${v === 1 ? 'dia' : 'dias'}`;
  const times = n => `${n} ${n === 1 ? 'rolê' : 'rolês'}`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- dados fictícios, no formato do tipo Dashboard (src/domain/dashboard.ts) ---------- */
  const COLOR = { Bia: 'oklch(0.68 0.2 350)', Caio: 'oklch(0.62 0.17 245)', Marina: 'var(--mint-deep)', Duda: 'oklch(0.66 0.19 30)', 'João': 'var(--accent)' };
  const weeks = n => Array.from({ length: n }, (_, i) => `Sem ${i + 1}`);
  const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const months = (fromM, fromY, n, withYear) => Array.from({ length: n }, (_, i) => { const m = (fromM + i) % 12, y = fromY + Math.floor((fromM + i) / 12); return withYear ? `${MONTHS[m]}/${String(y).slice(2)}` : MONTHS[m]; });
  const zip = (labels, values) => labels.map((label, i) => ({ label, cents: values[i] }));
  const rank = arr => arr.map(([name, value]) => ({ name, value }));
  const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  const DATA = {
    '30d': {
      prevName: 'no período anterior',
      spending: { buckets: zip(weeks(5), [96, 148, 0, 182, 60]), total: 486, prev: 412 },
      expenses: { count: 9, avg: 54, paid: 540, share: 486, biggest: [['Rodízio de pizza', 'Sexta no Bar do Zé', 132], ['Uber de volta', 'Aniversário da Bia', 48], ['Chopp', 'Sexta no Bar do Zé', 41]] },
      outings: { count: 2, active: 2, closed: 0, avg: 243, buckets: zip(weeks(5), [1, 0, 0, 1, 0]), costliest: [['Sexta no Bar do Zé', '🍺', 286], ['Aniversário da Bia', '🎂', 200]] },
      topSpending: rank([['Bia', 220], ['Caio', 180], ['Marina', 96]]),
      topEncounters: rank([['Caio', 2], ['Bia', 1], ['Marina', 1]]),
      weekdays: zip(WD, [40, 0, 18, 64, 96, 182, 86]),
      payments: { received: 210, paid: 96, dRec: 2.8, dPay: 1.2 },
      bestDays: { enough: false }
    },
    '3m': {
      prevName: 'no período anterior',
      spending: { buckets: zip(weeks(13), [64, 120, 0, 96, 182, 44, 0, 138, 210, 76, 98, 112, 144]), total: 1284, prev: 1146 },
      expenses: { count: 23, avg: 55.83, paid: 1540, share: 1284, biggest: [['Churrasco', 'Aniversário da Bia', 240], ['Rodízio de pizza', 'Sexta no Bar do Zé', 186], ['Ingressos', 'Festival de verão', 150]] },
      outings: { count: 6, active: 2, closed: 4, avg: 214, buckets: zip(weeks(13), [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1]), costliest: [['Aniversário da Bia', '🎂', 412], ['Sexta no Bar do Zé', '🍺', 318], ['Viagem pra Floripa', '🏖️', 296]] },
      topSpending: rank([['Bia', 612], ['Caio', 488], ['Marina', 342], ['Duda', 260], ['João', 184]]),
      topEncounters: rank([['Caio', 5], ['Bia', 4], ['Duda', 4], ['Marina', 3], ['João', 2]]),
      weekdays: zip(WD, [168, 22, 40, 86, 132, 412, 424]),
      payments: { received: 860, paid: 640, dRec: 2.4, dPay: 1.1 },
      bestDays: { enough: true, fastest: 'Dias 21 a 31', richest: 'Dias 1 a 10', windows: [['Dias 1 a 10', 420, 5, 2.1], ['Dias 11 a 20', 180, 3, 4.2], ['Dias 21 a 31', 260, 4, 1.6]] }
    },
    '12m': {
      prevName: 'no período anterior',
      spending: { buckets: zip(months(11, 2025, 12), [310, 280, 420, 0, 360, 510, 290, 390, 460, 520, 618, 506]), total: 4664, prev: 4120 },
      expenses: { count: 84, avg: 55.52, paid: 5420, share: 4664, biggest: [['Pousada', 'Viagem pra Floripa', 380], ['Churrasco', 'Aniversário da Bia', 240], ['Rodízio de pizza', 'Sexta no Bar do Zé', 186]] },
      outings: { count: 17, active: 2, closed: 15, avg: 274, buckets: zip(months(11, 2025, 12), [1, 2, 1, 0, 2, 1, 2, 1, 2, 2, 1, 2]), costliest: [['Viagem pra Floripa', '🏖️', 820], ['Réveillon', '🎉', 610], ['Aniversário da Bia', '🎂', 412]] },
      topSpending: rank([['Bia', 1840], ['Caio', 1520], ['Marina', 1210], ['Duda', 980], ['João', 640]]),
      topEncounters: rank([['Caio', 14], ['Bia', 12], ['Duda', 11], ['Marina', 9], ['João', 6]]),
      weekdays: zip(WD, [520, 90, 160, 310, 480, 1480, 1624]),
      payments: { received: 3120, paid: 2280, dRec: 2.6, dPay: 1.3 },
      bestDays: { enough: true, fastest: 'Dias 21 a 31', richest: 'Dias 1 a 10', windows: [['Dias 1 a 10', 1480, 16, 2.2], ['Dias 11 a 20', 620, 9, 4.0], ['Dias 21 a 31', 1020, 14, 1.7]] }
    },
    year: {
      prevName: 'no mesmo período do ano passado',
      spending: { buckets: zip(months(0, 2026, 11), [280, 420, 0, 360, 510, 290, 390, 460, 520, 618, 506]), total: 4354, prev: 3790 },
      expenses: { count: 78, avg: 55.82, paid: 5060, share: 4354, biggest: [['Pousada', 'Viagem pra Floripa', 380], ['Churrasco', 'Aniversário da Bia', 240], ['Rodízio de pizza', 'Sexta no Bar do Zé', 186]] },
      outings: { count: 16, active: 2, closed: 14, avg: 272, buckets: zip(months(0, 2026, 11), [2, 1, 0, 2, 1, 2, 1, 2, 2, 1, 2]), costliest: [['Viagem pra Floripa', '🏖️', 820], ['Aniversário da Bia', '🎂', 412], ['Sexta no Bar do Zé', '🍺', 318]] },
      topSpending: rank([['Bia', 1720], ['Caio', 1410], ['Marina', 1130], ['Duda', 910], ['João', 600]]),
      topEncounters: rank([['Caio', 13], ['Bia', 11], ['Duda', 10], ['Marina', 8], ['João', 6]]),
      weekdays: zip(WD, [486, 84, 150, 290, 448, 1380, 1516]),
      payments: { received: 2900, paid: 2120, dRec: 2.6, dPay: 1.3 },
      bestDays: { enough: true, fastest: 'Dias 21 a 31', richest: 'Dias 1 a 10', windows: [['Dias 1 a 10', 1380, 15, 2.2], ['Dias 11 a 20', 560, 8, 4.1], ['Dias 21 a 31', 960, 13, 1.7]] }
    },
    all: {
      prevName: null,
      spending: { buckets: zip(months(11, 2024, 24, true), [0, 0, 120, 260, 180, 0, 240, 310, 190, 280, 350, 400, 310, 280, 420, 0, 360, 510, 290, 390, 460, 520, 618, 506]), total: 6994, prev: null },
      expenses: { count: 128, avg: 54.64, paid: 8120, share: 6994, biggest: [['Pousada', 'Viagem pra Floripa', 380], ['Churrasco', 'Aniversário da Bia', 240], ['Rodízio de pizza', 'Sexta no Bar do Zé', 186]] },
      outings: { count: 26, active: 2, closed: 24, avg: 269, buckets: zip(months(11, 2024, 24, true), [0, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 2, 1, 0, 2, 1, 2, 1, 2, 2, 1, 2]), costliest: [['Viagem pra Floripa', '🏖️', 820], ['Réveillon', '🎉', 610], ['Aniversário da Bia', '🎂', 412]] },
      topSpending: rank([['Bia', 2760], ['Caio', 2210], ['Marina', 1690], ['Duda', 1320], ['João', 980]]),
      topEncounters: rank([['Caio', 21], ['Bia', 19], ['Duda', 15], ['Marina', 13], ['João', 9]]),
      weekdays: zip(WD, [780, 140, 240, 470, 720, 2220, 2424]),
      payments: { received: 4680, paid: 3420, dRec: 2.5, dPay: 1.4 },
      bestDays: { enough: true, fastest: 'Dias 21 a 31', richest: 'Dias 1 a 10', windows: [['Dias 1 a 10', 2220, 24, 2.3], ['Dias 11 a 20', 930, 13, 3.9], ['Dias 21 a 31', 1530, 21, 1.8]] }
    }
  };

  /* ---------- escalas ---------- */
  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
    return 10 * p;
  }
  const tickTxt = (v, isMoney) => isMoney ? (v >= 10000 ? `R$ ${Math.round(v / 1000)} mil` : `R$ ${v.toLocaleString('pt-BR')}`) : String(v);

  /* ---------- peças de gráfico ---------- */
  // colunas: emphasis = índice em destaque (cor cheia); os demais são contexto
  function columns(buckets, { emphasis, isMoney = true, height, mini = false, unit = '' }) {
    const max = niceMax(Math.max(...buckets.map(b => b.cents)));
    const every = buckets.length > 14 ? 4 : buckets.length > 8 ? 3 : 1;
    const ticks = mini ? [max] : [max, max / 2];
    const fmt = v => isMoney ? moneyC(v) : unit ? `${v} ${unit}${v === 1 ? '' : 's'}` : String(v);
    return `<div class="cchart ${mini ? 'cmini' : ''}" ${height ? `style="--h:${height}px"` : ''}>
      <div class="plot">
        ${ticks.map(t => `<div class="gl" style="--y:${(t / max) * 100}%"><em>${tickTxt(t, isMoney)}</em></div>`).join('')}
        <div class="gl" style="--y:0%"><em>${mini ? '' : tickTxt(0, isMoney)}</em></div>
        <div class="cols">${buckets.map((b, i) => {
          const v = b.cents / max, hot = i === emphasis;
          return `<div class="col" tabindex="0" role="img" aria-label="${esc(b.label)}: ${esc(fmt(b.cents))}" data-v="${esc(fmt(b.cents))}" data-l="${esc(b.label)}" style="--v:${v.toFixed(4)};--i:${i}">
            <i class="bar ${b.cents === 0 ? 'zero' : hot ? 'cur' : emphasis < 0 ? 'full' : ''}"></i>${hot && !mini && b.cents > 0 ? `<b class="cap" style="--v:${v.toFixed(4)};--i:${i}">${esc(isMoney ? money(b.cents) : b.cents)}</b>` : ''}</div>`;
        }).join('')}</div>
      </div>
      ${mini ? '' : `<div class="xl">${buckets.map((b, i) => `<span>${i % every === 0 || i === buckets.length - 1 ? esc(b.label) : ''}</span>`).join('')}</div>`}
    </div>`;
  }
  function hbars(rows, { color, fmt, lead }) {
    const max = Math.max(...rows.map(r => r.value));
    return `<div class="hbars">${rows.map((r, i) => `<div class="hrow" tabindex="0" data-v="${esc(fmt(r.value))}" data-l="${esc(r.name)}"><span class="hn">${lead(r)}<span>${esc(r.name)}</span></span><span class="htrack"><i style="--v:${(r.value / max).toFixed(4)};--i:${i};${color ? `--c:${color}` : ''}"></i></span><b>${esc(fmt(r.value))}</b></div>`).join('')}</div>`;
  }
  const personDot = r => `<span class="mini" style="--c:${COLOR[r.name] || 'var(--primary)'}">${esc(r.name[0])}</span>`;
  const table = (heads, rows) => `<table class="dtable"><thead><tr>${heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const card = (key, title, hint, inner, tableable) => `<section class="dcard" data-card="${key}">
      <div class="dc-top"><div><div class="dc-title">${title}</div>${hint ? `<div class="dc-hint">${hint}</div>` : ''}</div>${tableable ? `<button class="tbl-btn" data-tbl="${key}" aria-pressed="false">Tabela</button>` : ''}</div>
      ${inner}</section>`;

  /* ---------- montagem ---------- */
  let period = '3m', prevHero = 0;
  const charts = {};   // gráfico e tabela de cada cartão, para alternar

  function comparison(d) {
    const { total, prev } = d.spending;
    if (prev === null) return null;
    if (prev === 0) return total === 0 ? 'Sem gastos nos dois períodos.' : 'Sem gastos no período anterior para comparar.';
    const change = Math.round(((total - prev) / prev) * 100);
    return change === 0 ? 'Igual ao período anterior.' : { pct: Math.abs(change), up: change > 0, prev };
  }

  function render(first) {
    const d = DATA[period];
    const sb = d.spending.buckets, wd = d.weekdays;
    const wdMax = wd.reduce((m, b, i) => b.cents > wd[m].cents ? i : m, 0);
    const cmp = comparison(d);

    charts.spend = { chart: columns(sb, { emphasis: sb.length - 1 }), table: table([period === '30d' || period === '3m' ? 'Semana' : 'Mês', 'Sua parte'], sb.map(b => [b.label, moneyC(b.cents)])) };
    charts.week = { chart: columns(wd, { emphasis: wdMax, height: 110 }), table: table(['Dia', 'Sua parte'], wd.map(b => [b.label, moneyC(b.cents)])) };
    charts.split = { chart: hbars(d.topSpending, { fmt: money, lead: personDot }), table: table(['Pessoa', 'Despesas em comum'], d.topSpending.map(r => [r.name, moneyC(r.value)])) };
    charts.meet = {
      chart: `<div class="hbars">${d.topEncounters.map((r, ri) => `<div class="hrow" tabindex="0" data-v="${esc(times(r.value))}" data-l="${esc(r.name)}"><span class="hn">${personDot(r)}<span>${esc(r.name)}</span></span><span class="dots">${Array.from({ length: r.value }, (_, i) => `<i style="--i:${i};--r:${ri}"></i>`).join('')}</span><b>${r.value}</b></div>`).join('')}</div>`,
      table: table(['Pessoa', 'Rolês juntos'], d.topEncounters.map(r => [r.name, String(r.value)]))
    };
    const bd = d.bestDays;
    if (bd.enough) {
      const bmax = Math.max(...bd.windows.map(w => w[1]));
      charts.best = {
        chart: `<div class="bd">${bd.windows.map(([label, rec, n, avg], i) => `<div class="bdc" tabindex="0" data-v="${esc(money(rec))}" data-l="${esc(`${label} · ${n} pagamentos · ${daysTxt(avg)}`)}">
            <div class="bd-badges">${label === bd.fastest ? '<span class="badge">⚡ mais rápido</span>' : ''}${label === bd.richest ? '<span class="badge">💰 mais dinheiro</span>' : ''}</div>
            <div class="bd-col"><i class="${label === bd.fastest || label === bd.richest ? 'peak' : ''}" style="--v:${(rec / bmax).toFixed(4)};--i:${i}"></i></div>
            <b>${esc(label)}</b><span>${esc(money(rec))} · ${n} pgto<br>chega em ${esc(daysTxt(avg))}</span></div>`).join('')}</div>
          <div class="ruler" aria-hidden="true">${[10, 10, 11].map(n => `<div>${'<i></i>'.repeat(n)}</div>`).join('')}</div>`,
        table: table(['Janela', 'Recebido', 'Pgtos', 'Chega em'], bd.windows.map(([l, r, n, a]) => [l, moneyC(r), String(n), daysTxt(a)]))
      };
    }

    const heroCents = d.spending.total;
    const html = [
      card('spend', 'Gastos no período', 'A sua parte nas despesas.',
        `<div class="hero-num" id="heroNum">${money(heroCents)}<small>,00</small></div>
         ${cmp === null ? '' : typeof cmp === 'string' ? `<div class="delta">${cmp}</div>` :
           `<div class="delta"><span class="chip2">${cmp.up ? '▲' : '▼'} ${cmp.pct}%</span>${cmp.up ? 'a mais' : 'a menos'} que ${d.prevName} (${moneyC(cmp.prev)}).</div>`}
         <div class="swap-area" data-area="spend">${charts.spend.chart}</div>`, true),

      card('exp', 'Despesas', '',
        `<div class="tiles">
           <div class="tile"><span>Quantidade</span><b data-count="${d.expenses.count}" data-fmt="int">${d.expenses.count}</b></div>
           <div class="tile"><span>Média</span><b>${moneyC(d.expenses.avg)}</b></div>
         </div>
         ${hbars([{ name: 'Você pagou', value: d.expenses.paid }, { name: 'Sua parte', value: d.expenses.share }], { fmt: money, lead: () => '' }).replace(/--i:1;/, '--i:1;--c:var(--s-ctx);')}
         ${d.expenses.paid > d.expenses.share ? `<p class="note">Você adiantou <b>${moneyC(d.expenses.paid - d.expenses.share)}</b> pelos outros.</p>` : ''}
         <div class="sec2">Maiores</div>
         <div class="hbars">${d.expenses.biggest.map(([desc, outing, c], i) => `<div class="hrow sub" tabindex="0" data-v="${esc(money(c))}" data-l="${esc(desc)}"><span class="hn"><span>${esc(desc)} <span class="meta">· ${esc(outing)}</span></span></span><b>${esc(money(c))}</b><span class="htrack"><i style="--v:${(c / d.expenses.biggest[0][2]).toFixed(4)};--i:${i}"></i></span></div>`).join('')}</div>`, false),

      card('out', 'Rolês no período', 'Rolês que tiveram atividade no período.',
        `<div class="tiles three">
           <div class="tile"><span>Total</span><b>${d.outings.count}</b></div>
           <div class="tile"><span>Abertos</span><b>${d.outings.active}</b></div>
           <div class="tile"><span>Encerrados</span><b>${d.outings.closed}</b></div>
         </div>
         <div class="seg8" role="img" aria-label="${d.outings.active} abertos e ${d.outings.closed} encerrados">${d.outings.active ? `<i style="--w:${(d.outings.active / d.outings.count) * 100}%;background:var(--s-you)"></i>` : ''}${d.outings.closed ? `<i style="--w:${(d.outings.closed / d.outings.count) * 100}%;background:var(--s-ctx)"></i>` : ''}</div>
         <div class="legend"><span><i style="--c:var(--s-you)"></i>Abertos</span><span><i style="--c:var(--s-ctx)"></i>Encerrados</span></div>
         <p class="note">Gasto médio por rolê: <b>${moneyC(d.outings.avg)}</b>.</p>
         <div class="sec2">Rolês criados por período</div>
         ${columns(d.outings.buckets, { emphasis: -1, isMoney: false, mini: true, unit: 'rolê' })}
         <div class="sec2">Mais caros</div>
         <div class="hbars">${d.outings.costliest.map(([name, e, v], i) => `<div class="hrow sub" tabindex="0" data-v="${esc(money(v))}" data-l="${esc(name)}"><span class="hn"><span class="emo2">${e}</span><span>${esc(name)}</span></span><b>${esc(money(v))}</b><span class="htrack"><i style="--v:${(v / d.outings.costliest[0][2]).toFixed(4)};--i:${i}"></i></span></div>`).join('')}</div>`, false),

      card('split', 'Com quem você mais divide gastos', 'Total das despesas em que vocês dois estavam.', `<div class="swap-area" data-area="split">${charts.split.chart}</div>`, true),
      card('meet', 'Com quem você mais se encontra', 'Cada ponto é um rolê com a pessoa.', `<div class="swap-area" data-area="meet">${charts.meet.chart}</div>`, true),
      card('week', 'Quando você gasta mais', 'A sua parte, por dia da semana.', `<div class="swap-area" data-area="week">${charts.week.chart}</div>`, true),

      card('pay', 'Pagamentos', '',
        `${hbars([{ name: 'Recebeu', value: d.payments.received, c: 'var(--s-in)' }, { name: 'Pagou', value: d.payments.paid }], { fmt: money, lead: () => '' }).replace(/--i:0;/, '--i:0;--c:var(--s-in);')}
         <div class="tiles">
           <div class="tile"><span class="ti"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>Te pagam em</span><b>${daysTxt(d.payments.dRec)}</b></div>
           <div class="tile"><span class="ti"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>Você paga em</span><b>${daysTxt(d.payments.dPay)}</b></div>
         </div>`, false),

      card('best', 'Melhores dias para rolê', 'Pelo fluxo dos pagamentos ao longo do mês.',
        bd.enough
          ? `<p class="note">Você costuma receber <b>mais rápido</b> quando o rolê é nos <b>${bd.fastest.toLowerCase()}</b> do mês. É nos <b>${bd.richest.toLowerCase()}</b> que <b>mais dinheiro entra</b>: um bom momento para marcar e cobrar.</p>
             <div class="swap-area" data-area="best">${charts.best.chart}</div>
             <p class="note" style="font-size:11.5px">Baseado nos pagamentos que você recebeu, contando os dias desde a última despesa que você pagou no mesmo rolê.</p>`
          : `<div class="ghost" aria-hidden="true"><i style="--v:55%"></i><i style="--v:30%"></i><i style="--v:75%"></i></div>
             <p class="note">Ainda há poucos pagamentos recebidos neste período para mostrar um padrão. Quando houver, aparece aqui em que época do mês o dinheiro chega mais rápido.</p>`,
        bd.enough)
    ].join('');

    body.innerHTML = html;
    observeCards(first);
    countHero(prevHero, heroCents); prevHero = heroCents;
  }

  /* ---------- número herói conta até o valor ---------- */
  function countHero(from, to) {
    const el = $('#heroNum'); if (!el) return;
    if (reduce) { el.innerHTML = `${money(to)}<small>,00</small>`; return; }
    const t0 = performance.now(), dur = 900;
    const step = now => { const p = clamp((now - t0) / dur, 0, 1); el.innerHTML = `${money(from + (to - from) * easeOut(p))}<small>,00</small>`; if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* ---------- cartões aparecem ao rolar ---------- */
  let io;
  function observeCards(first) {
    io && io.disconnect();
    io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vis'); io.unobserve(e.target); } }), { root: scroller, threshold: .18 });
    body.querySelectorAll('.dcard').forEach((c, i) => {
      if (!first) { c.classList.add('stay'); }               // troca de período: o cartão fica parado, só os gráficos crescem de novo
      c.style.transitionDelay = first ? `${Math.min(i, 2) * 70 + 260}ms` : '0ms';
      io.observe(c);
    });
  }

  /* ---------- tabela <-> gráfico ---------- */
  body.addEventListener('click', e => {
    const btn = e.target.closest('[data-tbl]'); if (!btn) return;
    const key = btn.dataset.tbl, area = body.querySelector(`[data-area="${key}"]`), on = btn.getAttribute('aria-pressed') !== 'true';
    area.classList.add('fading');
    setTimeout(() => {
      area.innerHTML = on ? charts[key].table : charts[key].chart;
      btn.setAttribute('aria-pressed', on); btn.textContent = on ? 'Gráfico' : 'Tabela';
      area.classList.remove('fading');
    }, 180);
  });

  /* ---------- dica (tooltip): mouse, foco e toque ---------- */
  function showTip(el) {
    const s = dash.getBoundingClientRect(), r = el.getBoundingClientRect();
    const bar = el.querySelector('.bar, .htrack i, .bd-col i') || el;
    const br = bar.getBoundingClientRect();
    tip.replaceChildren();
    const strong = document.createElement('strong'); strong.textContent = el.dataset.v;
    const span = document.createElement('span'); span.textContent = el.dataset.l;
    tip.append(strong, span);
    const x = ((br.left + br.width / 2) - s.left) / Z, y = (Math.min(br.top, r.top + 8) - s.top) / Z;
    tip.style.left = clamp(x, 70, 320) + 'px'; tip.style.top = Math.max(y, 90) + 'px';
    tip.classList.add('on');
    body.querySelectorAll('.hot').forEach(h => h.classList.remove('hot')); el.classList.add('hot');
  }
  const hideTip = () => { tip.classList.remove('on'); body.querySelectorAll('.hot').forEach(h => h.classList.remove('hot')); };
  body.addEventListener('pointerover', e => { const el = e.target.closest('[data-v]'); if (el && e.pointerType === 'mouse') showTip(el); });
  body.addEventListener('pointerout', e => { const el = e.target.closest('[data-v]'); if (el && !el.contains(e.relatedTarget)) hideTip(); });
  body.addEventListener('pointerup', e => { const el = e.target.closest('[data-v]'); if (el && e.pointerType !== 'mouse') { showTip(el); buzz(5); } });
  body.addEventListener('focusin', e => { const el = e.target.closest('[data-v]'); if (el) showTip(el); });
  body.addEventListener('focusout', hideTip);
  scroller.addEventListener('scroll', hideTip, { passive: true });

  /* ---------- período ---------- */
  function moveIndicator() {
    const b = periods.querySelector(`[data-p="${period}"]`);
    periods.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b));
    ind.style.width = b.offsetWidth + 'px'; ind.style.transform = `translateX(${b.offsetLeft}px)`;
  }
  periods.addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b || b.dataset.p === period) return;
    period = b.dataset.p; moveIndicator(); buzz(6); hideTip();
    body.classList.add('refetch');                       // segura o quadro anterior, sem esqueleto
    setTimeout(() => { render(false); body.classList.remove('refetch'); }, 260);
  });
  periods.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const all = [...periods.querySelectorAll('[data-p]')], i = all.findIndex(x => x.dataset.p === period);
    const next = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length]; next.focus(); next.click();
  });

  /* ---------- entrada ---------- */
  function intro() {
    dash.classList.remove('in'); scroller.scrollTop = 0; period = '3m'; prevHero = 0;
    void dash.offsetWidth;
    moveIndicator(); render(true);
    requestAnimationFrame(() => dash.classList.add('in'));
  }
  $('#replayDash').addEventListener('click', intro);
  addEventListener('resize', moveIndicator);
  intro();
})();
