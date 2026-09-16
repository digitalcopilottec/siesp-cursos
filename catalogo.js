// Catálogo de cursos, preços e promoções gerenciados pelo painel administrativo.
// Os dados ficam no localStorage; vídeos, PDFs e capas enviados ficam no
// IndexedDB, que aceita arquivos grandes. Sem servidor, tudo vale só para
// este navegador — é a base para plugar uma API depois.

const KEY = 'siesp-admin-v1';

const AULAS_EMPILHADEIRA = [
  ['Boas-vindas: como funciona o curso', 1],
  ['Legislação e segurança (NR-11)', 1],
  ['Tipos de empilhadeira e EPIs', 1],
  ['Estabilidade e triângulo', 1],
  ['Centro de carga e capacidade residual', 1],
  ['Inspeção pré-operacional (checklist)', 1],
  ['Técnicas de operação e o que nunca fazer', 1],
  ['Prevenção de acidentes e tombamento', 1],
  ['Conclusão e próximos passos', 1],
];

function seed() {
  const now = new Date().toISOString();
  const course = (id, titulo, nr, horas, descricao, preco, status, capa, extra = {}) => ({
    id,
    titulo,
    nr,
    cargaHoraria: horas,
    descricao,
    preco,
    precoPromo: null,
    status,
    comissao: 30,
    capa: { url: `assets/${capa}` },
    aulas: [],
    materiais: [],
    criadoEm: now,
    atualizadoEm: now,
    ...extra,
  });
  return {
    versao: 1,
    cursos: [
      course(
        'empilhadeira',
        'Operador de Empilhadeira',
        'NR-11',
        40,
        'Legislação, tipos de máquina, estabilidade, centro de carga, inspeção e operação segura.',
        197,
        'aberto',
        'course-empilhadeira-neon.png',
        {
          comissao: 35,
          aulas: AULAS_EMPILHADEIRA.map(([titulo, min], i) => ({
            id: `aula-${i + 1}`,
            titulo,
            duracao: min,
            video: { tipo: 'slides', nome: 'Slides + narração' },
          })),
          materiais: [
            {
              id: 'apostila',
              nome: 'apostila-operador-empilhadeira.pdf',
              tipo: 'application/pdf',
              tamanho: 397453,
              url: 'assets/empilhadeira/docs/apostila-operador-empilhadeira.pdf',
            },
          ],
        }
      ),
      course('seguranca-nr35', 'Segurança do Trabalho e NR-35', 'NR-35', 40, 'Prevenção, análise de risco, procedimentos e sistemas de proteção contra quedas.', 187, 'breve', 'course-seguranca-nr35-neon.png'),
      course('eletricista', 'Eletricista Predial e Industrial', 'NR-10', 60, 'Instalações, comandos elétricos, segurança em eletricidade e leitura de projetos.', 227, 'breve', 'course-eletricista-neon.png'),
      course('maquinas', 'Máquinas Pesadas', 'NR-12', 60, 'Rotina de campo, segurança operacional, inspeção e boas práticas com equipamentos.', 247, 'breve', 'course-maquinas-neon.png'),
      course('soldador', 'Soldador Profissional', 'EPIs', 60, 'Processos de soldagem, preparação de peças, controle de qualidade e segurança.', 257, 'breve', 'course-soldador-neon.png'),
      course('day-trade', 'Day Trade', 'Mercado', 30, 'Conceitos de mercado, gerenciamento de risco e rotina operacional com disciplina.', 297, 'breve', 'course-daytrade-neon.png'),
    ],
    promocoes: [
      {
        id: 'promo-siesp10',
        codigo: 'SIESP10',
        descricao: 'Boas-vindas: 10% em qualquer curso',
        tipo: 'percent',
        valor: 10,
        cursos: ['todos'],
        inicio: null,
        fim: null,
        limite: null,
        usos: 0,
        ativo: true,
        criadoEm: now,
      },
    ],
    historicoPrecos: [],
  };
}

export function loadCatalog() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (data?.versao === 1 && Array.isArray(data.cursos)) return data;
  } catch {
    /* segue com a base inicial */
  }
  const data = seed();
  saveCatalog(data);
  return data;
}

export function saveCatalog(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function resetCatalog() {
  const data = seed();
  saveCatalog(data);
  return data;
}

export const STATUS = {
  aberto: { label: 'Matrícula aberta', pill: 'ok' },
  breve: { label: 'Em breve', pill: 'gold' },
  rascunho: { label: 'Rascunho', pill: '' },
};

export const brl = (v, digits = 2) =>
  Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: digits, maximumFractionDigits: digits });

export function slugify(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/* ---------- Cakto ---------- */

// Aceita o link completo (https://pay.cakto.com.br/CODIGO) e devolve o código da oferta.
export function caktoOfferId(link) {
  const match = String(link || '').trim().match(/^https:\/\/pay\.cakto\.com\.br\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/);
  return match ? match[1] : null;
}

export function caktoCheckoutUrl(course) {
  return course?.cakto?.ofertaId ? `https://pay.cakto.com.br/${course.cakto.ofertaId}` : null;
}

// Mapa oferta -> curso para colar em CAKTO_OFERTAS no Worker.
export function caktoOffersMap(data = loadCatalog()) {
  return Object.fromEntries(data.cursos.filter((c) => c.cakto?.ofertaId).map((c) => [c.cakto.ofertaId, c.id]));
}

export function findCourse(id, data = loadCatalog()) {
  return data.cursos.find((c) => c.id === id) || null;
}

/* ---------- Preços e promoções ---------- */

export function coursePrice(course) {
  const promo = Number(course.precoPromo);
  const hasPromo = promo > 0 && promo < Number(course.preco);
  return {
    cheio: Number(course.preco),
    final: hasPromo ? promo : Number(course.preco),
    promo: hasPromo,
    off: hasPromo ? Math.round((1 - promo / course.preco) * 100) : 0,
  };
}

export function promoStatus(p, now = new Date()) {
  if (!p.ativo) return { key: 'pausada', label: 'Pausada', pill: '' };
  if (p.inicio && now < new Date(`${p.inicio}T00:00:00`)) return { key: 'agendada', label: 'Agendada', pill: 'gold' };
  if (p.fim && now > new Date(`${p.fim}T23:59:59`)) return { key: 'expirada', label: 'Expirada', pill: 'warn' };
  if (p.limite && p.usos >= p.limite) return { key: 'esgotada', label: 'Esgotada', pill: 'warn' };
  return { key: 'ativa', label: 'Ativa', pill: 'ok' };
}

// Valida um cupom para um curso e devolve o desconto em reais.
export function applyCoupon(code, courseId, data = loadCatalog()) {
  const codigo = String(code || '').trim().toUpperCase();
  if (!codigo) return { ok: false, motivo: 'Digite um cupom.' };
  const promo = data.promocoes.find((p) => p.codigo === codigo);
  if (!promo) return { ok: false, motivo: 'Cupom inválido.' };
  const status = promoStatus(promo);
  if (status.key !== 'ativa') return { ok: false, motivo: `Cupom ${status.label.toLowerCase()}.` };
  if (!promo.cursos.includes('todos') && !promo.cursos.includes(courseId)) {
    return { ok: false, motivo: 'Este cupom não vale para este curso.' };
  }
  const course = findCourse(courseId, data);
  const base = course ? coursePrice(course).final : 0;
  const desconto = promo.tipo === 'percent' ? (base * promo.valor) / 100 : Math.min(base, promo.valor);
  return { ok: true, promo, desconto: Math.round(desconto * 100) / 100 };
}

export function registerCouponUse(code) {
  const data = loadCatalog();
  const promo = data.promocoes.find((p) => p.codigo === String(code).toUpperCase());
  if (promo) {
    promo.usos = (promo.usos || 0) + 1;
    saveCatalog(data);
  }
}

/* ---------- Arquivos (IndexedDB) ---------- */

const DB_NAME = 'siesp-arquivos';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('files', mode);
    const result = fn(t.objectStore('files'));
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Falha ao gravar o arquivo.'));
  });
}

export const files = {
  async put(file) {
    const id = uid('arq');
    await tx('readwrite', (store) => store.put({ id, nome: file.name, tipo: file.type, tamanho: file.size, blob: file }));
    return { id, nome: file.name, tipo: file.type, tamanho: file.size };
  },
  get(id) {
    return tx('readonly', (store) => store.get(id));
  },
  remove(id) {
    return tx('readwrite', (store) => store.delete(id));
  },
  async url(id) {
    const rec = await files.get(id);
    return rec ? URL.createObjectURL(rec.blob) : null;
  },
};

// Resolve a URL de uma mídia do catálogo: arquivo enviado (IndexedDB) ou caminho do projeto.
export async function mediaURL(media, prefix = '') {
  if (!media) return null;
  if (media.fileId) return files.url(media.fileId);
  if (media.url) return /^(https?:|data:|blob:)/.test(media.url) ? media.url : `${prefix}${media.url}`;
  return null;
}

export function formatBytes(bytes) {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: i > 1 ? 1 : 0 })} ${units[i]}`;
}
