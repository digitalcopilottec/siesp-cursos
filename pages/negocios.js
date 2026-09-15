// Painel de negócios com dados de demonstração gerados de forma determinística,
// para que os números não mudem a cada recarga.

const PRICE = 197;
const brl = (v, digits = 0) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: digits, maximumFractionDigits: digits });
const num = (v) => v.toLocaleString('pt-BR');
const $ = (sel) => document.querySelector(sel);

function seeded(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

// 90 dias de vendas com tendência de alta e sazonalidade semanal.
const rand = seeded(2026);
const DAYS = Array.from({ length: 90 }, (_, i) => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - (89 - i));
  const weekday = date.getDay();
  const base = 2 + i * 0.05 + (weekday === 0 || weekday === 6 ? -1 : 1);
  const sales = Math.max(0, Math.round(base + rand() * 4));
  return { date, sales, revenue: sales * PRICE, visits: Math.round(sales * (11 + rand() * 4)) };
});

const affiliates = ['Canal Logística', 'Parceiro Centro-Oeste', 'Rede Operadores', 'Escola Parceira Sul', 'Portal Carreiras'];
const firstNames = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elaine', 'Fábio', 'Gisele', 'Hugo', 'Isabela', 'João'];
const lastInitials = ['S.', 'M.', 'R.', 'L.', 'A.', 'C.'];

let period = 30;

function sum(list, key) {
  return list.reduce((a, d) => a + d[key], 0);
}

function sparkPath(values) {
  const max = Math.max(...values, 1);
  return values
    .map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * 100).toFixed(2)},${(32 - (v / max) * 30).toFixed(2)}`)
    .join(' ');
}

function renderKPIs(current, previous) {
  const revenue = sum(current, 'revenue');
  const prevRevenue = sum(previous, 'revenue');
  const sales = sum(current, 'sales');
  const visits = sum(current, 'visits');
  const delta = prevRevenue ? ((revenue - prevRevenue) / prevRevenue) * 100 : 0;

  $('[data-kpi="receita"]').textContent = brl(revenue);
  const deltaEl = $('[data-kpi="receita-delta"]');
  deltaEl.textContent = `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1).replace('.', ',')}% vs. período anterior`;
  deltaEl.className = delta >= 0 ? 'up' : '';
  $('[data-kpi="vendas"]').textContent = num(sales);
  $('[data-kpi="vendas-info"]').textContent = `${(sales / current.length).toFixed(1).replace('.', ',')} por dia`;
  $('[data-kpi="ticket"]').textContent = brl(sales ? revenue / sales : 0, 2);
  $('[data-kpi="conversao"]').textContent = `${((sales / visits) * 100).toFixed(1).replace('.', ',')}%`;

  $('[data-spark="receita"]').innerHTML = `<path d="${sparkPath(current.map((d) => d.revenue))}"/>`;
  $('[data-spark="vendas"]').innerHTML = `<path d="${sparkPath(current.map((d) => d.sales))}"/>`;

  // Funil
  const clicks = Math.round(visits * 0.19);
  const checkout = Math.round(sales * 1.9);
  const steps = [
    ['Visitas na página', visits],
    ['Cliques em matricular', clicks],
    ['Checkout iniciado', checkout],
    ['Compras', sales],
  ];
  $('[data-funnel]').innerHTML = steps
    .map(
      ([label, value]) => `<div class="funnel-step">
        <div><span>${label}</span><strong>${num(value)}</strong></div>
        <div class="progress"><span style="width:${Math.max(3, (value / visits) * 100)}%"></span></div>
      </div>`
    )
    .join('');

  const pix = Math.round(sales * 0.58);
  const card = Math.round(sales * 0.34);
  $('[data-mix="pix"]').textContent = `${num(pix)} vendas`;
  $('[data-mix="cartao"]').textContent = `${num(card)} vendas`;
  $('[data-mix="boleto"]').textContent = `${num(sales - pix - card)} vendas`;

  // Produtos: só o curso de empilhadeira está com matrícula aberta.
  const products = [
    ['Operador de Empilhadeira', 'course-empilhadeira-neon.png', true, 197, 35],
    ['Segurança do Trabalho e NR-35', 'course-seguranca-nr35-neon.png', false, 187, 30],
    ['Eletricista Predial e Industrial', 'course-eletricista-neon.png', false, 227, 30],
    ['Máquinas Pesadas', 'course-maquinas-neon.png', false, 247, 30],
  ];
  $('[data-products]').innerHTML = products
    .map(([name, img, open, price, commission]) => `<tr>
      <td data-label="Curso"><span class="cell-title"><img src="../assets/${img}" alt="">${name}</span></td>
      <td data-label="Status"><span class="pill ${open ? 'ok' : 'gold'}">${open ? 'Ativo' : 'Em breve'}</span></td>
      <td class="num" data-label="Preço">${brl(price)}</td>
      <td class="num" data-label="Comissão">${commission}%</td>
      <td class="num" data-label="Vendas">${open ? num(sales) : '—'}</td>
      <td class="num" data-label="Receita"><strong>${open ? brl(revenue) : '—'}</strong></td>
    </tr>`)
    .join('');

  // Afiliados: parte das vendas repartida entre parceiros.
  const affRand = seeded(period * 7);
  let remaining = Math.round(sales * 0.45);
  const affRows = affiliates
    .map((name, i) => {
      const share = i === affiliates.length - 1 ? remaining : Math.round(remaining * (0.3 + affRand() * 0.2));
      remaining -= share;
      return { name, share };
    })
    .sort((a, b) => b.share - a.share);
  $('[data-affiliates]').innerHTML = affRows
    .map(({ name, share }) => {
      const initials = name.split(' ').map((w) => w[0]).slice(0, 2).join('');
      return `<div>
        <div class="grow"><span class="avatar">${initials}</span><div><strong>${name}</strong><small>${num(share)} vendas</small></div></div>
        <strong>${brl(share * PRICE * 0.35, 2)}</strong>
      </div>`;
    })
    .join('');
}

function renderRecent() {
  const r = seeded(Math.floor(Date.now() / 60000));
  const methods = ['Pix', 'Cartão', 'Pix', 'Boleto', 'Pix'];
  const rows = Array.from({ length: 5 }, (_, i) => {
    const name = `${firstNames[Math.floor(r() * firstNames.length)]} ${lastInitials[Math.floor(r() * lastInitials.length)]}`;
    const minutes = Math.round((i + 1) * (6 + r() * 20));
    return `<div>
      <div class="grow"><span class="avatar">${name[0]}</span><div><strong>${name}</strong><small>${methods[i]} · há ${minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`}</small></div></div>
      <span class="pill ${methods[i] === 'Boleto' ? 'gold' : 'ok'}">${methods[i] === 'Boleto' ? 'Aguardando' : brl(PRICE)}</span>
    </div>`;
  });
  $('[data-recent]').innerHTML = rows.join('');
}

function renderChart(current) {
  const svg = $('[data-chart-svg]');
  const box = $('[data-chart]');
  const W = box.clientWidth || 600;
  const H = box.clientHeight || 260;
  const pad = { t: 10, r: 8, b: 26, l: 48 };
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  const max = Math.ceil((Math.max(...current.map((d) => d.revenue), 1) * 1.15) / 500) * 500;
  const x = (i) => pad.l + (i / Math.max(1, current.length - 1)) * (W - pad.l - pad.r);
  const y = (v) => pad.t + (1 - v / max) * (H - pad.t - pad.b);

  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const v = max * f;
      return `<line class="grid-line" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/>
        <text class="axis" x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${v >= 1000 ? `${(v / 1000).toFixed(1).replace('.0', '').replace('.', ',')}k` : v}</text>`;
    })
    .join('');

  const labelEvery = Math.ceil(current.length / 6);
  const labels = current
    .map((d, i) =>
      i % labelEvery === 0
        ? `<text class="axis" x="${x(i)}" y="${H - 6}" text-anchor="middle">${d.date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</text>`
        : ''
    )
    .join('');

  const line = current.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.revenue).toFixed(1)}`).join(' ');
  const area = `${line} L${x(current.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;

  svg.innerHTML = `
    <defs>
      <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#c4f25c" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="#c4f25c" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${grid}${labels}
    <path d="${area}" fill="url(#areaFill)"/>
    <path d="${line}" fill="none" stroke="#c4f25c" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"
      style="stroke-dasharray:4000;stroke-dashoffset:4000;animation:draw 1.4s cubic-bezier(.22,1,.36,1) forwards"/>
    <line data-cursor x1="0" x2="0" y1="${pad.t}" y2="${H - pad.b}" stroke="rgba(255,255,255,.25)" visibility="hidden"/>
    <circle data-dot r="5" fill="#c4f25c" stroke="#05080d" stroke-width="2" visibility="hidden"/>
    <rect x="${pad.l}" y="0" width="${W - pad.l - pad.r}" height="${H}" fill="transparent" data-hit/>`;

  const tip = $('[data-tip]');
  const cursor = svg.querySelector('[data-cursor]');
  const dot = svg.querySelector('[data-dot]');
  const hit = svg.querySelector('[data-hit]');

  hit.addEventListener('pointermove', (event) => {
    const rect = svg.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (current.length - 1));
    const d = current[Math.max(0, Math.min(current.length - 1, i))];
    const cx = x(current.indexOf(d));
    const cy = y(d.revenue);
    cursor.setAttribute('x1', cx);
    cursor.setAttribute('x2', cx);
    cursor.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', cx);
    dot.setAttribute('cy', cy);
    dot.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.style.left = `${(cx / W) * rect.width}px`;
    tip.style.top = `${(cy / H) * rect.height}px`;
    tip.innerHTML = `${d.date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })}<br><strong>${brl(d.revenue)}</strong> · ${d.sales} vendas`;
  });
  hit.addEventListener('pointerleave', () => {
    tip.hidden = true;
    cursor.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
  });
}

function render() {
  const current = DAYS.slice(-period);
  const previous = DAYS.slice(-period * 2, -period);
  $('[data-chart-label]').textContent = `Últimos ${period} dias`;
  renderKPIs(current, previous.length ? previous : current);
  renderChart(current);
}

const style = document.createElement('style');
style.textContent = '@keyframes draw { to { stroke-dashoffset: 0; } }';
document.head.append(style);

document.querySelectorAll('[data-period]').forEach((button) => {
  button.addEventListener('click', () => {
    period = Number(button.dataset.period);
    document.querySelectorAll('[data-period]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    render();
  });
});

let resizeTimer;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => renderChart(DAYS.slice(-period)), 120);
}).observe($('[data-chart]'));

render();
renderRecent();
