// Comportamento compartilhado por todas as páginas. Carregado como módulo.
// Motion (motion.dev) é a versão JavaScript puro do Framer Motion.
const MOTION_URL = 'https://cdn.jsdelivr.net/npm/motion@11.11.13/+esm';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Estado demo salvo no navegador ---------- */

const STORE_KEY = 'siesp-demo-v1';

export const store = {
  read() {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
    } catch {
      return {};
    }
  },
  write(patch) {
    const next = { ...store.read(), ...patch };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(next));
    } catch {
      /* navegação privada: segue sem persistir */
    }
    return next;
  },
};

export const TOTAL_AULAS = 9;
export const NOTA_MINIMA = 70;

export function courseStatus() {
  const s = store.read();
  const done = Array.isArray(s.aulasConcluidas) ? s.aulasConcluidas.length : 0;
  const progress = Math.round((done / TOTAL_AULAS) * 100);
  const score = typeof s.notaProva === 'number' ? s.notaProva : null;
  return {
    done,
    progress,
    score,
    passed: score !== null && score >= NOTA_MINIMA,
    unlocked: done === TOTAL_AULAS && score !== null && score >= NOTA_MINIMA,
    aluno: s.aluno || { nome: 'Maria Souza', email: 'aluno@siesp.com' },
  };
}

// Foto do aluno: a enviada por ele, a da aluna demo ou um avatar com as iniciais.
export function alunoFoto(aluno, prefix = '../') {
  if (aluno?.foto) return aluno.foto;
  const nome = (aluno?.nome || 'Aluno').trim();
  if (nome === 'Maria Souza') return `${prefix}assets/student-profile-demo.png`;
  const iniciais = nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c2a1f"/><stop offset="1" stop-color="#0a100c"/></linearGradient></defs><rect width="120" height="120" fill="url(#g)"/><text x="60" y="74" text-anchor="middle" font-family="Manrope,Arial,sans-serif" font-size="44" font-weight="800" fill="#c4f25c">${iniciais}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/* ---------- Toast ---------- */

export function toast(message) {
  let host = document.querySelector('.toast-host');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-host';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.append(host);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  host.append(el);
  setTimeout(() => el.remove(), 3600);
}

/* ---------- Cabeçalho e menu mobile (landing) ---------- */

const header = document.querySelector('.site-header');
const mobileMenu = document.querySelector('.mobile-menu');
const menuTrigger = document.querySelector('.menu-trigger');

if (header) {
  const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

function setMenu(open) {
  if (!mobileMenu || !menuTrigger) return;
  header.classList.toggle('is-open', open);
  mobileMenu.classList.toggle('is-open', open);
  menuTrigger.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('is-locked', open);
}

menuTrigger?.addEventListener('click', () => setMenu(!mobileMenu.classList.contains('is-open')));
mobileMenu?.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setMenu(false);
});

/* ---------- Barra lateral dos painéis ---------- */

const app = document.querySelector('.app');

document.querySelectorAll('[data-sidebar-toggle]').forEach((button) => {
  button.addEventListener('click', () => app?.classList.toggle('is-nav-open'));
});
document.querySelector('.sidebar-scrim')?.addEventListener('click', () => app?.classList.remove('is-nav-open'));
document.querySelectorAll('.sidebar a[href^="#"]').forEach((link) => {
  link.addEventListener('click', () => app?.classList.remove('is-nav-open'));
});

// Destaca o item da barra lateral conforme a seção visível.
const sideLinks = [...document.querySelectorAll('.side-nav a[href^="#"], .tabbar a[href^="#"]')];
if (sideLinks.length && 'IntersectionObserver' in window) {
  const ids = [...new Set(sideLinks.map((a) => a.getAttribute('href').slice(1)))];
  // Vários links podem apontar para a mesma seção (ex.: Apostila e Prova): vale o último tocado.
  const preferred = new Map();
  sideLinks.forEach((a) =>
    a.addEventListener('click', () => {
      preferred.set(a.getAttribute('href'), a);
      sideLinks.forEach((b) => b.classList.toggle('is-active', b === a || (b.getAttribute('href') === a.getAttribute('href') && b.dataset.goTab === a.dataset.goTab)));
    })
  );
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const href = `#${entry.target.id}`;
        const target = preferred.get(href) || sideLinks.find((a) => a.getAttribute('href') === href);
        sideLinks.forEach((a) => {
          if (a.closest('.tabbar') === target.closest('.tabbar')) a.classList.toggle('is-active', a === target);
          else a.classList.toggle('is-active', a.getAttribute('href') === href && !a.dataset.goTab);
        });
      });
    },
    { rootMargin: '-35% 0px -60% 0px' }
  );
  ids.forEach((id) => {
    const section = document.getElementById(id);
    if (section) observer.observe(section);
  });
}

/* ---------- Animações com Motion ---------- */

function countUp(el, animate) {
  const target = Number(el.dataset.count);
  const decimals = Number(el.dataset.decimals || 0);
  const prefix = el.dataset.prefix || '';
  const suffix = el.dataset.suffix || '';
  const format = (v) =>
    prefix + v.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
  if (!animate || reduceMotion) {
    el.textContent = format(target);
    return;
  }
  animate(0, target, {
    duration: 1.4,
    ease: [0.22, 1, 0.36, 1],
    onUpdate: (v) => (el.textContent = format(v)),
  });
}

async function initMotion() {
  const reveals = document.querySelectorAll('.reveal');
  const counters = document.querySelectorAll('[data-count]');
  if (reduceMotion) {
    counters.forEach((el) => countUp(el));
    return;
  }

  let Motion;
  try {
    Motion = await import(MOTION_URL);
  } catch {
    // Sem internet: conteúdo aparece sem animação.
    counters.forEach((el) => countUp(el));
    return;
  }
  const { animate, inView, stagger } = Motion;
  document.documentElement.classList.add('motion-ready');

  reveals.forEach((el) => {
    inView(
      el,
      () => {
        const children = el.dataset.stagger ? el.querySelectorAll(':scope > *') : null;
        if (children?.length) {
          el.style.opacity = 1;
          animate(
            children,
            { opacity: [0, 1], y: [28, 0] },
            { duration: 0.7, delay: stagger(0.08), ease: [0.22, 1, 0.36, 1] }
          );
        } else {
          animate(el, { opacity: [0, 1], y: [28, 0] }, { duration: 0.8, ease: [0.22, 1, 0.36, 1] });
        }
      },
      { amount: 0.15 }
    );
  });

  counters.forEach((el) => inView(el, () => countUp(el, animate), { amount: 0.6 }));

  // Entrada do hero em sequência.
  const heroParts = document.querySelectorAll('[data-hero-in]');
  if (heroParts.length) {
    animate(
      heroParts,
      { opacity: [0, 1], y: [36, 0], filter: ['blur(8px)', 'blur(0px)'] },
      { duration: 0.9, delay: stagger(0.1, { startDelay: 0.1 }), ease: [0.22, 1, 0.36, 1] }
    );
  }

  // Leve inclinação 3D nos cards marcados, seguindo o ponteiro.
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      const r = card.getBoundingClientRect();
      const x = (event.clientX - r.left) / r.width - 0.5;
      const y = (event.clientY - r.top) / r.height - 0.5;
      animate(card, { rotateY: x * 8, rotateX: -y * 8 }, { duration: 0.4 });
    });
    card.addEventListener('pointerleave', () => animate(card, { rotateY: 0, rotateX: 0 }, { duration: 0.6 }));
  });
}

initMotion();
