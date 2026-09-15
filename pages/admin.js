// Painel administrativo: cursos (aulas em vídeo e materiais em PDF), preços e promoções.
import { toast } from '../app.js?v=40';
import {
  loadCatalog,
  saveCatalog,
  resetCatalog,
  STATUS,
  brl,
  slugify,
  uid,
  coursePrice,
  promoStatus,
  files,
  mediaURL,
  formatBytes,
  caktoOfferId,
  caktoCheckoutUrl,
  caktoOffersMap,
} from '../catalogo.js?v=40';
import { API_URL } from '../config.js?v=40';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const PREFIX = '../';
const MAX_VIDEO = 2 * 1024 * 1024 * 1024; // 2 GB
const MAX_PDF = 200 * 1024 * 1024; // 200 MB

let data = loadCatalog();

function persist() {
  if (!saveCatalog(data)) {
    toast('Não foi possível salvar: o armazenamento do navegador está cheio.');
    return false;
  }
  return true;
}

const dateBR = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');

/* ---------- Diálogos genéricos ---------- */

function makeDialog(className = '') {
  const dialog = document.createElement('dialog');
  dialog.className = `modal ${className}`;
  document.body.append(dialog);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('[data-close]')) dialog.close();
  });
  dialog.addEventListener('close', () => setTimeout(() => dialog.remove(), 200));
  return dialog;
}

function confirmDialog(title, message, action = 'Excluir') {
  return new Promise((resolve) => {
    const dialog = makeDialog('confirm-modal');
    dialog.innerHTML = `
      <div class="modal-head"><strong>${esc(title)}</strong><button class="icon-btn" type="button" data-close aria-label="Fechar">✕</button></div>
      <div class="modal-body"><p class="muted">${esc(message)}</p></div>
      <div class="modal-foot">
        <button class="btn btn-sm" type="button" data-close>Cancelar</button>
        <button class="btn btn-sm btn-danger" type="button" data-ok>${esc(action)}</button>
      </div>`;
    let ok = false;
    $('[data-ok]', dialog).addEventListener('click', () => {
      ok = true;
      dialog.close();
    });
    dialog.addEventListener('close', () => resolve(ok));
    dialog.showModal();
  });
}

/* ---------- Lista de cursos ---------- */

function renderCourses() {
  const term = slugify($('[data-course-search]').value);
  const filter = $('[data-course-filter]').value;
  const rows = data.cursos.filter(
    (c) => (!term || slugify(`${c.titulo} ${c.nr}`).includes(term)) && (!filter || c.status === filter)
  );

  $('[data-course-count]').textContent = `${data.cursos.length} cursos · ${data.cursos.filter((c) => c.status === 'aberto').length} com matrícula aberta`;
  $('[data-course-empty]').hidden = rows.length > 0;

  $('[data-course-rows]').innerHTML = rows
    .map((c) => {
      const price = coursePrice(c);
      const st = STATUS[c.status] || STATUS.rascunho;
      return `<tr data-id="${esc(c.id)}">
        <td data-label="Curso"><span class="cell-title"><img data-cover="${esc(c.id)}" alt="">
          <span><strong>${esc(c.titulo)}</strong><small class="muted">${esc(c.nr || '')}${c.cargaHoraria ? ` · ${c.cargaHoraria}h` : ''}${c.cakto?.ofertaId ? ' · <span class="cakto-tag">Cakto</span>' : ''}</small></span></span></td>
        <td data-label="Status"><span class="pill ${st.pill}">${st.label}</span></td>
        <td class="num" data-label="Preço">${
          price.promo
            ? `<span class="price-cell"><s>${brl(price.cheio)}</s><strong>${brl(price.final)}</strong><span class="pill lime">-${price.off}%</span></span>`
            : `<strong>${brl(price.cheio)}</strong>`
        }</td>
        <td class="num" data-label="Aulas">${c.aulas.length}</td>
        <td class="num" data-label="Materiais">${c.materiais.length}</td>
        <td data-label="Atualizado">${dateBR(c.atualizadoEm)}</td>
        <td class="num row-actions" data-label="Ações">
          <button class="btn btn-sm" type="button" data-edit>Editar</button>
          <button class="btn btn-sm" type="button" data-price>Preço</button>
          <details class="more">
            <summary class="icon-btn" aria-label="Mais ações">⋯</summary>
            <div class="more-menu">
              <button type="button" data-duplicate>Duplicar</button>
              <a href="../index.html#cursos" target="_blank" rel="noopener">Ver na página</a>
              <button type="button" class="danger" data-delete>Excluir</button>
            </div>
          </details>
        </td>
      </tr>`;
    })
    .join('');

  // Capas enviadas vêm do IndexedDB.
  document.querySelectorAll('[data-cover]').forEach(async (img) => {
    const course = data.cursos.find((c) => c.id === img.dataset.cover);
    img.src = (await mediaURL(course?.capa, PREFIX)) || `${PREFIX}assets/brand/siesp-emblema.png`;
  });
}

$('[data-course-rows]').addEventListener('click', async (event) => {
  const row = event.target.closest('tr[data-id]');
  if (!row) return;
  const course = data.cursos.find((c) => c.id === row.dataset.id);
  if (!course) return;

  if (event.target.closest('[data-edit]')) openCourseEditor(course);
  if (event.target.closest('[data-price]')) openPriceDialog(course);
  if (event.target.closest('[data-duplicate]')) {
    const copy = structuredClone(course);
    copy.id = uniqueId(slugify(`${course.titulo} copia`));
    copy.titulo = `${course.titulo} (cópia)`;
    copy.status = 'rascunho';
    copy.criadoEm = copy.atualizadoEm = new Date().toISOString();
    // Os arquivos enviados continuam compartilhados entre original e cópia.
    data.cursos.push(copy);
    persist();
    renderAll();
    toast('Curso duplicado como rascunho.');
  }
  if (event.target.closest('[data-delete]')) {
    const ok = await confirmDialog('Excluir curso', `"${course.titulo}" sairá do site e do painel. Essa ação não pode ser desfeita.`);
    if (!ok) return;
    data.cursos = data.cursos.filter((c) => c !== course);
    data.promocoes.forEach((p) => (p.cursos = p.cursos.filter((id) => id !== course.id)));
    persist();
    renderAll();
    toast('Curso excluído.');
  }
  row.querySelector('details[open]')?.removeAttribute('open');
});

$('[data-course-search]').addEventListener('input', renderCourses);
$('[data-course-filter]').addEventListener('change', renderCourses);
$('[data-new-course]').addEventListener('click', () => openCourseEditor(null));

function uniqueId(base) {
  let id = base || uid('curso');
  let n = 2;
  while (data.cursos.some((c) => c.id === id)) id = `${base}-${n++}`;
  return id;
}

/* ---------- Editor de curso ---------- */

function openCourseEditor(original) {
  const isNew = !original;
  const draft = isNew
    ? {
        id: '',
        titulo: '',
        nr: '',
        cargaHoraria: 40,
        descricao: '',
        preco: 197,
        precoPromo: null,
        status: 'rascunho',
        comissao: 30,
        capa: null,
        aulas: [],
        materiais: [],
      }
    : structuredClone(original);

  // Arquivos enviados nesta edição: apagados se o usuário cancelar.
  const uploaded = new Set();
  // Arquivos removidos: só apagados de fato ao salvar.
  const removed = new Set();
  let saved = false;

  const dialog = makeDialog('wide course-modal');
  dialog.innerHTML = `
    <div class="modal-head">
      <strong>${isNew ? 'Novo curso' : 'Editar curso'}</strong>
      <button class="icon-btn" type="button" data-close aria-label="Fechar">✕</button>
    </div>
    <div class="modal-body">
      <div class="tab-strip" role="tablist">
        <button type="button" role="tab" aria-selected="true" data-tab="info">Informações</button>
        <button type="button" role="tab" aria-selected="false" data-tab="aulas">Aulas e vídeos <span class="count" data-count-aulas></span></button>
        <button type="button" role="tab" aria-selected="false" data-tab="materiais">Materiais PDF <span class="count" data-count-mat></span></button>
        <button type="button" role="tab" aria-selected="false" data-tab="preco">Preço e publicação</button>
      </div>

      <form class="tab-panel admin-form" data-panel="info" novalidate>
        <div class="form-grid">
          <label class="field full"><span>Título do curso</span>
            <input name="titulo" required minlength="3" placeholder="Ex.: Operador de Ponte Rolante">
            <small class="error">Informe o título do curso.</small>
          </label>
          <label class="field"><span>Norma ou categoria</span><input name="nr" placeholder="Ex.: NR-11"></label>
          <label class="field"><span>Carga horária (horas)</span><input name="cargaHoraria" type="number" min="1" step="1" inputmode="numeric"></label>
          <label class="field full"><span>Descrição</span>
            <textarea name="descricao" rows="3" placeholder="O que o aluno aprende neste curso"></textarea>
          </label>
        </div>
        <div class="field">
          <span>Capa do curso</span>
          <div class="cover-drop dropzone" data-drop="capa" tabindex="0" role="button" aria-label="Enviar capa do curso">
            <img data-cover-preview alt="" hidden>
            <div class="dropzone-text" data-cover-empty>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>
              <strong>Arraste a imagem ou clique para enviar</strong>
              <small>JPG ou PNG, proporção 16:10 recomendada</small>
            </div>
          </div>
        </div>
      </form>

      <div class="tab-panel" data-panel="aulas" hidden>
        <div class="dropzone" data-drop="videos" tabindex="0" role="button" aria-label="Enviar videoaulas">
          <div class="dropzone-text">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></svg>
            <strong>Arraste os vídeos das aulas ou clique para enviar</strong>
            <small>MP4, MOV ou WEBM, até 2 GB cada. Cada vídeo vira uma aula.</small>
          </div>
        </div>
        <div class="lesson-editor" data-lessons></div>
        <button class="btn btn-sm" type="button" data-add-lesson>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Adicionar aula com link
        </button>
      </div>

      <div class="tab-panel" data-panel="materiais" hidden>
        <div class="dropzone" data-drop="pdf" tabindex="0" role="button" aria-label="Enviar materiais em PDF">
          <div class="dropzone-text">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5M9 14h6M12 11v6"/></svg>
            <strong>Arraste apostilas e materiais ou clique para enviar</strong>
            <small>PDF, até 200 MB cada. O aluno consulta dentro da plataforma.</small>
          </div>
        </div>
        <div class="upload-list" data-materials></div>
      </div>

      <form class="tab-panel admin-form" data-panel="preco" hidden novalidate>
        <div class="form-grid">
          <label class="field"><span>Preço (R$)</span>
            <input name="preco" type="number" min="1" step="0.01" inputmode="decimal" required>
            <small class="error">Informe um preço maior que zero.</small>
          </label>
          <label class="field"><span>Preço promocional (opcional)</span>
            <input name="precoPromo" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Sem promoção">
            <small class="error">O preço promocional deve ser menor que o preço.</small>
          </label>
          <label class="field"><span>Status no site</span>
            <select name="status">
              <option value="aberto">Matrícula aberta</option>
              <option value="breve">Em breve (lista de espera)</option>
              <option value="rascunho">Rascunho (não aparece)</option>
            </select>
          </label>
          <label class="field"><span>Comissão de afiliado (%)</span><input name="comissao" type="number" min="0" max="90" step="1"></label>
          <label class="field full"><span>Link do checkout na Cakto</span>
            <input name="caktoLink" type="url" inputmode="url" placeholder="https://pay.cakto.com.br/CODIGO">
            <small class="error">Cole o link completo da oferta, começando com https://pay.cakto.com.br/</small>
            <small class="field-hint" data-cakto-hint>Com o link, o botão Matricular leva o aluno para o pagamento na Cakto.</small>
          </label>
        </div>
        <div class="price-preview" data-price-preview></div>
      </form>
    </div>
    <div class="modal-foot">
      <span class="muted foot-note" data-foot-note></span>
      <button class="btn btn-sm" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary btn-sm" type="button" data-save>${isNew ? 'Criar curso' : 'Salvar alterações'}</button>
    </div>`;

  const info = $('[data-panel="info"]', dialog);
  const pricing = $('[data-panel="preco"]', dialog);

  // Preenche os campos.
  info.titulo.value = draft.titulo;
  info.nr.value = draft.nr || '';
  info.cargaHoraria.value = draft.cargaHoraria || '';
  info.descricao.value = draft.descricao || '';
  pricing.preco.value = draft.preco || '';
  pricing.precoPromo.value = draft.precoPromo || '';
  pricing.status.value = draft.status;
  pricing.comissao.value = draft.comissao ?? 30;
  pricing.caktoLink.value = caktoCheckoutUrl(draft) || '';

  // Abas
  const tabs = [...dialog.querySelectorAll('[data-tab]')];
  const selectTab = (name) => {
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
    dialog.querySelectorAll('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== name));
  };
  tabs.forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.tab)));

  /* Capa */
  const coverPreview = $('[data-cover-preview]', dialog);
  const coverEmpty = $('[data-cover-empty]', dialog);
  async function paintCover() {
    const url = await mediaURL(draft.capa, PREFIX);
    coverPreview.hidden = !url;
    coverEmpty.hidden = !!url;
    if (url) coverPreview.src = url;
  }
  paintCover();

  /* Uploads */
  async function storeFile(file) {
    const meta = await files.put(file);
    uploaded.add(meta.id);
    return meta;
  }

  function dropzone(zone, { accept, multiple, onFiles }) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.hidden = true;
    zone.append(input);
    zone.addEventListener('click', (event) => {
      if (event.target !== input) input.click();
    });
    zone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        input.click();
      }
    });
    input.addEventListener('change', () => {
      onFiles([...input.files]);
      input.value = '';
    });
    ['dragenter', 'dragover'].forEach((type) =>
      zone.addEventListener(type, (event) => {
        event.preventDefault();
        zone.classList.add('is-over');
      })
    );
    ['dragleave', 'drop'].forEach((type) => zone.addEventListener(type, () => zone.classList.remove('is-over')));
    zone.addEventListener('drop', (event) => {
      event.preventDefault();
      onFiles([...event.dataTransfer.files]);
    });
  }

  dropzone($('[data-drop="capa"]', dialog), {
    accept: 'image/*',
    multiple: false,
    onFiles: async ([file]) => {
      if (!file) return;
      if (!file.type.startsWith('image/')) return toast('A capa precisa ser uma imagem.');
      if (draft.capa?.fileId) removed.add(draft.capa.fileId);
      const meta = await storeFile(file);
      draft.capa = { fileId: meta.id, nome: meta.nome };
      paintCover();
    },
  });

  /* Aulas */
  const lessonsBox = $('[data-lessons]', dialog);

  function lessonMedia(aula) {
    if (aula.video?.fileId) return `<span class="pill ok">Vídeo enviado</span><small>${esc(aula.video.nome)} · ${formatBytes(aula.video.tamanho)}</small>`;
    if (aula.video?.tipo === 'slides') return `<span class="pill lime">Slides + narração</span>`;
    if (aula.video?.url) return `<span class="pill">Link</span><small>${esc(aula.video.url)}</small>`;
    return `<span class="pill warn">Sem vídeo</span>`;
  }

  function renderLessons() {
    $('[data-count-aulas]', dialog).textContent = draft.aulas.length || '';
    if (!draft.aulas.length) {
      lessonsBox.innerHTML = '<p class="empty-state">Nenhuma aula ainda. Envie os vídeos acima ou adicione uma aula com link.</p>';
      return;
    }
    lessonsBox.innerHTML = draft.aulas
      .map(
        (aula, i) => `<div class="lesson-row" data-i="${i}">
          <span class="lesson-num">${String(i + 1).padStart(2, '0')}</span>
          <div class="lesson-fields">
            <input class="input" value="${esc(aula.titulo)}" placeholder="Título da aula" aria-label="Título da aula ${i + 1}" data-field="titulo">
            <div class="lesson-meta">
              <label class="mini-field"><input class="input" type="number" min="0" step="1" value="${aula.duracao ?? ''}" aria-label="Duração em minutos" data-field="duracao"><span>min</span></label>
              ${aula.video?.fileId || aula.video?.tipo === 'slides' ? '' : `<input class="input" type="url" value="${esc(aula.video?.url || '')}" placeholder="Link do vídeo (YouTube, Vimeo…)" aria-label="Link do vídeo" data-field="url">`}
            </div>
            <div class="lesson-media">${lessonMedia(aula)}</div>
          </div>
          <div class="lesson-actions">
            ${aula.video?.fileId ? '<button class="icon-btn" type="button" data-act="play" aria-label="Assistir vídeo" title="Assistir">▶</button>' : ''}
            <label class="icon-btn" title="Enviar ou trocar vídeo" aria-label="Enviar ou trocar vídeo">⤒<input type="file" accept="video/*" hidden data-act="replace"></label>
            <button class="icon-btn" type="button" data-act="up" aria-label="Subir aula" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="icon-btn" type="button" data-act="down" aria-label="Descer aula" ${i === draft.aulas.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="icon-btn danger" type="button" data-act="remove" aria-label="Remover aula">✕</button>
          </div>
        </div>`
      )
      .join('');
  }

  lessonsBox.addEventListener('input', (event) => {
    const row = event.target.closest('[data-i]');
    const field = event.target.dataset.field;
    if (!row || !field) return;
    const aula = draft.aulas[Number(row.dataset.i)];
    if (field === 'titulo') aula.titulo = event.target.value;
    if (field === 'duracao') aula.duracao = Number(event.target.value) || 0;
    if (field === 'url') aula.video = event.target.value.trim() ? { url: event.target.value.trim() } : null;
  });

  lessonsBox.addEventListener('change', async (event) => {
    if (event.target.dataset.act !== 'replace') return;
    const row = event.target.closest('[data-i]');
    const file = event.target.files?.[0];
    if (!file || !row) return;
    const aula = draft.aulas[Number(row.dataset.i)];
    const meta = await addVideo(file);
    if (!meta) return;
    if (aula.video?.fileId) removed.add(aula.video.fileId);
    aula.video = { fileId: meta.id, nome: meta.nome, tamanho: meta.tamanho };
    aula.duracao = meta.duracao ?? aula.duracao;
    renderLessons();
  });

  lessonsBox.addEventListener('click', async (event) => {
    const btn = event.target.closest('button[data-act]');
    const row = event.target.closest('[data-i]');
    if (!btn || !row) return;
    const i = Number(row.dataset.i);
    const aula = draft.aulas[i];
    if (btn.dataset.act === 'up' && i > 0) [draft.aulas[i - 1], draft.aulas[i]] = [draft.aulas[i], draft.aulas[i - 1]];
    if (btn.dataset.act === 'down' && i < draft.aulas.length - 1) [draft.aulas[i + 1], draft.aulas[i]] = [draft.aulas[i], draft.aulas[i + 1]];
    if (btn.dataset.act === 'remove') {
      if (aula.video?.fileId) removed.add(aula.video.fileId);
      draft.aulas.splice(i, 1);
    }
    if (btn.dataset.act === 'play') {
      openPreview(await files.url(aula.video.fileId), 'video', aula.titulo);
      return;
    }
    renderLessons();
  });

  function videoDuration(file) {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      const url = URL.createObjectURL(file);
      v.preload = 'metadata';
      v.onloadedmetadata = () => {
        URL.revokeObjectURL(url);
        resolve(Number.isFinite(v.duration) ? Math.max(1, Math.round(v.duration / 60)) : null);
      };
      v.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      v.src = url;
    });
  }

  const note = $('[data-foot-note]', dialog);
  let pending = 0;
  const busy = (delta) => {
    pending += delta;
    note.textContent = pending ? `Enviando ${pending} arquivo${pending > 1 ? 's' : ''}…` : '';
    $('[data-save]', dialog).disabled = pending > 0;
  };

  async function addVideo(file) {
    if (!file.type.startsWith('video/')) {
      toast(`"${file.name}" não é um vídeo.`);
      return null;
    }
    if (file.size > MAX_VIDEO) {
      toast(`"${file.name}" passa de 2 GB.`);
      return null;
    }
    busy(1);
    try {
      const [meta, duracao] = await Promise.all([storeFile(file), videoDuration(file)]);
      return { ...meta, duracao };
    } catch {
      toast(`Não foi possível guardar "${file.name}". Verifique o espaço disponível.`);
      return null;
    } finally {
      busy(-1);
    }
  }

  dropzone($('[data-drop="videos"]', dialog), {
    accept: 'video/*',
    multiple: true,
    onFiles: async (list) => {
      for (const file of list) {
        const meta = await addVideo(file);
        if (!meta) continue;
        draft.aulas.push({
          id: uid('aula'),
          titulo: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
          duracao: meta.duracao ?? 0,
          video: { fileId: meta.id, nome: meta.nome, tamanho: meta.tamanho },
        });
        renderLessons();
      }
      if (list.length) toast(`${list.length} vídeo${list.length > 1 ? 's' : ''} adicionado${list.length > 1 ? 's' : ''}.`);
    },
  });

  $('[data-add-lesson]', dialog).addEventListener('click', () => {
    draft.aulas.push({ id: uid('aula'), titulo: `Aula ${draft.aulas.length + 1}`, duracao: 10, video: null });
    renderLessons();
    lessonsBox.querySelector('.lesson-row:last-child input')?.focus();
  });

  /* Materiais */
  const materialsBox = $('[data-materials]', dialog);

  function renderMaterials() {
    $('[data-count-mat]', dialog).textContent = draft.materiais.length || '';
    if (!draft.materiais.length) {
      materialsBox.innerHTML = '<p class="empty-state">Nenhum material enviado.</p>';
      return;
    }
    materialsBox.innerHTML = draft.materiais
      .map(
        (m, i) => `<div class="upload-item" data-i="${i}">
          <span class="file-badge">PDF</span>
          <div><strong>${esc(m.nome)}</strong><small class="muted">${formatBytes(m.tamanho)}${m.url ? ' · arquivo do projeto' : ''}</small></div>
          <button class="btn btn-sm" type="button" data-act="open">Abrir</button>
          <button class="icon-btn danger" type="button" data-act="remove" aria-label="Remover material">✕</button>
        </div>`
      )
      .join('');
  }

  materialsBox.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-act]');
    const row = event.target.closest('[data-i]');
    if (!btn || !row) return;
    const i = Number(row.dataset.i);
    const m = draft.materiais[i];
    if (btn.dataset.act === 'open') {
      const url = await mediaURL(m, PREFIX);
      if (url) window.open(url, '_blank', 'noopener');
    }
    if (btn.dataset.act === 'remove') {
      if (m.fileId) removed.add(m.fileId);
      draft.materiais.splice(i, 1);
      renderMaterials();
    }
  });

  dropzone($('[data-drop="pdf"]', dialog), {
    accept: 'application/pdf,.pdf',
    multiple: true,
    onFiles: async (list) => {
      let added = 0;
      for (const file of list) {
        const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
        if (!isPdf) {
          toast(`"${file.name}" não é PDF.`);
          continue;
        }
        if (file.size > MAX_PDF) {
          toast(`"${file.name}" passa de 200 MB.`);
          continue;
        }
        busy(1);
        try {
          const meta = await storeFile(file);
          draft.materiais.push({ id: uid('mat'), fileId: meta.id, nome: meta.nome, tipo: 'application/pdf', tamanho: meta.tamanho });
          added += 1;
          renderMaterials();
        } catch {
          toast(`Não foi possível guardar "${file.name}".`);
        } finally {
          busy(-1);
        }
      }
      if (added) toast(`${added} material${added > 1 ? 'is' : ''} enviado${added > 1 ? 's' : ''}.`);
    },
  });

  /* Preço */
  function renderPreview() {
    const preco = Number(pricing.preco.value);
    const promo = Number(pricing.precoPromo.value);
    const st = STATUS[pricing.status.value];
    const hasPromo = promo > 0 && promo < preco;
    $('[data-price-preview]', dialog).innerHTML = `
      <span class="muted">Como aparece no site</span>
      <div class="price-preview-card">
        <span class="pill ${st.pill}">${st.label}</span>
        <div class="price">${hasPromo ? `<small><s>${brl(preco)}</s> · ${Math.round((1 - promo / preco) * 100)}% off</small>` : '<small>à vista</small>'}<strong>${brl(hasPromo ? promo : preco || 0)}</strong></div>
      </div>`;
  }
  pricing.addEventListener('input', renderPreview);

  renderLessons();
  renderMaterials();
  renderPreview();

  /* Salvar */
  $('[data-save]', dialog).addEventListener('click', async () => {
    const titulo = info.titulo.value.trim();
    const preco = Number(pricing.preco.value);
    const promoRaw = pricing.precoPromo.value.trim();
    const promo = promoRaw ? Number(promoRaw) : null;
    const caktoLink = pricing.caktoLink.value.trim();
    const ofertaId = caktoLink ? caktoOfferId(caktoLink) : null;
    pricing.caktoLink.closest('.field').classList.toggle('has-error', Boolean(caktoLink) && !ofertaId);
    if (caktoLink && !ofertaId) return selectTab('preco'), pricing.caktoLink.focus();

    info.titulo.closest('.field').classList.toggle('has-error', titulo.length < 3);
    pricing.preco.closest('.field').classList.toggle('has-error', !(preco > 0));
    pricing.precoPromo.closest('.field').classList.toggle('has-error', promo !== null && !(promo > 0 && promo < preco));

    if (titulo.length < 3) return selectTab('info'), info.titulo.focus();
    if (!(preco > 0)) return selectTab('preco'), pricing.preco.focus();
    if (promo !== null && !(promo > 0 && promo < preco)) return selectTab('preco'), pricing.precoPromo.focus();
    if (pricing.status.value === 'aberto' && !draft.aulas.length) {
      toast('Adicione pelo menos uma aula antes de abrir as matrículas.');
      return selectTab('aulas');
    }

    const now = new Date().toISOString();
    const changedPrice = !isNew && (original.preco !== preco || (original.precoPromo || null) !== promo);

    Object.assign(draft, {
      titulo,
      nr: info.nr.value.trim(),
      cargaHoraria: Number(info.cargaHoraria.value) || null,
      descricao: info.descricao.value.trim(),
      preco,
      precoPromo: promo,
      status: pricing.status.value,
      comissao: Number(pricing.comissao.value) || 0,
      cakto: ofertaId ? { ofertaId } : null,
      aulas: draft.aulas.map((a) => ({ ...a, titulo: a.titulo.trim() || 'Aula sem título' })),
      atualizadoEm: now,
    });

    if (isNew) {
      draft.id = uniqueId(slugify(titulo));
      draft.criadoEm = now;
      data.cursos.push(draft);
    } else {
      if (changedPrice) {
        data.historicoPrecos.unshift({ cursoId: original.id, titulo, de: original.preco, deP: original.precoPromo || null, para: preco, paraP: promo, em: now, motivo: 'Editor do curso' });
      }
      data.cursos[data.cursos.indexOf(original)] = draft;
    }

    if (!persist()) return;
    saved = true;
    await Promise.all([...removed].map((id) => files.remove(id).catch(() => {})));
    dialog.close();
    renderAll();
    toast(isNew ? `Curso "${titulo}" criado.` : 'Alterações salvas.');
  });

  dialog.addEventListener('close', () => {
    if (!saved) uploaded.forEach((id) => files.remove(id).catch(() => {}));
  });

  dialog.showModal();
  if (isNew) info.titulo.focus();
}

function openPreview(url, kind, title) {
  if (!url) return;
  const dialog = makeDialog('wide preview-modal');
  dialog.innerHTML = `
    <div class="modal-head"><strong>${esc(title)}</strong><button class="icon-btn" type="button" data-close aria-label="Fechar">✕</button></div>
    <div class="modal-body">${kind === 'video' ? `<video src="${url}" controls autoplay playsinline class="preview-video"></video>` : ''}</div>`;
  dialog.addEventListener('close', () => URL.revokeObjectURL(url));
  dialog.showModal();
}

/* ---------- Alterar preço rápido ---------- */

function openPriceDialog(course) {
  const dialog = makeDialog('price-modal');
  const history = data.historicoPrecos.filter((h) => h.cursoId === course.id).slice(0, 5);
  dialog.innerHTML = `
    <div class="modal-head"><strong>Alterar valores</strong><button class="icon-btn" type="button" data-close aria-label="Fechar">✕</button></div>
    <form class="modal-body admin-form" novalidate>
      <p class="muted" style="margin-bottom:16px">${esc(course.titulo)}</p>
      <div class="form-grid">
        <label class="field"><span>Preço (R$)</span>
          <input name="preco" type="number" min="1" step="0.01" inputmode="decimal" value="${course.preco}" required>
          <small class="error">Informe um preço maior que zero.</small>
        </label>
        <label class="field"><span>Preço promocional</span>
          <input name="promo" type="number" min="0" step="0.01" inputmode="decimal" value="${course.precoPromo || ''}" placeholder="Sem promoção">
          <small class="error">Deve ser menor que o preço.</small>
        </label>
        <label class="field full"><span>Motivo (opcional)</span><input name="motivo" placeholder="Ex.: reajuste anual, campanha de fim de mês"></label>
      </div>
      <div class="price-diff" data-diff></div>
      ${
        history.length
          ? `<div class="list-rows" style="margin-top:16px">${history
              .map((h) => `<div><span class="muted">${dateBR(h.em)}</span><span>${brl(h.de)} → <strong>${brl(h.para)}</strong>${h.paraP ? ` · promo ${brl(h.paraP)}` : ''}</span></div>`)
              .join('')}</div>`
          : ''
      }
    </form>
    <div class="modal-foot">
      <button class="btn btn-sm" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary btn-sm" type="button" data-save>Salvar preço</button>
    </div>`;
  const form = $('form', dialog);
  const diff = () => {
    const novo = Number(form.preco.value);
    const promo = Number(form.promo.value);
    const final = promo > 0 && promo < novo ? promo : novo;
    const delta = final - coursePrice(course).final;
    $('[data-diff]', dialog).innerHTML = novo
      ? `<span class="muted">Valor no site:</span> <strong>${brl(final)}</strong> ${
          delta ? `<span class="pill ${delta < 0 ? 'lime' : 'gold'}">${delta > 0 ? '+' : '−'} ${brl(Math.abs(delta))}</span>` : '<span class="pill">sem mudança</span>'
        }`
      : '';
  };
  form.addEventListener('input', diff);
  diff();

  $('[data-save]', dialog).addEventListener('click', () => {
    const preco = Number(form.preco.value);
    const promoRaw = form.promo.value.trim();
    const promo = promoRaw ? Number(promoRaw) : null;
    const badPreco = !(preco > 0);
    const badPromo = promo !== null && !(promo > 0 && promo < preco);
    form.preco.closest('.field').classList.toggle('has-error', badPreco);
    form.promo.closest('.field').classList.toggle('has-error', badPromo);
    if (badPreco || badPromo) return;
    if (preco === course.preco && promo === (course.precoPromo || null)) {
      dialog.close();
      return;
    }
    data.historicoPrecos.unshift({
      cursoId: course.id,
      titulo: course.titulo,
      de: course.preco,
      deP: course.precoPromo || null,
      para: preco,
      paraP: promo,
      em: new Date().toISOString(),
      motivo: form.motivo.value.trim(),
    });
    data.historicoPrecos = data.historicoPrecos.slice(0, 100);
    Object.assign(course, { preco, precoPromo: promo, atualizadoEm: new Date().toISOString() });
    if (!persist()) return;
    dialog.close();
    renderAll();
    toast('Preço atualizado. O site já mostra o novo valor.');
  });
  dialog.showModal();
  form.preco.focus();
}

function renderHistory() {
  const box = $('[data-price-history]');
  const list = data.historicoPrecos.slice(0, 8);
  $('[data-price-empty]').hidden = list.length > 0;
  box.innerHTML = list
    .map(
      (h) => `<div>
        <div class="grow"><span class="avatar">R$</span><div><strong>${esc(h.titulo)}</strong><small>${dateBR(h.em)}${h.motivo ? ` · ${esc(h.motivo)}` : ''}</small></div></div>
        <span class="history-values"><s>${brl(h.deP || h.de)}</s> <strong>${brl(h.paraP || h.para)}</strong></span>
      </div>`
    )
    .join('');
}

/* ---------- Promoções ---------- */

function renderPromos() {
  const grid = $('[data-promo-grid]');
  const list = data.promocoes;
  const active = list.filter((p) => promoStatus(p).key === 'ativa').length;
  $('[data-promo-count]').textContent = `${list.length} cupons · ${active} ativos`;
  $('[data-promo-empty]').hidden = list.length > 0;

  grid.innerHTML = list
    .map((p) => {
      const st = promoStatus(p);
      const alvo = p.cursos.includes('todos')
        ? 'Todos os cursos'
        : p.cursos.map((id) => data.cursos.find((c) => c.id === id)?.titulo).filter(Boolean).join(', ') || 'Nenhum curso';
      const periodo = p.inicio || p.fim ? `${p.inicio ? dateBR(`${p.inicio}T12:00`) : 'Hoje'} até ${p.fim ? dateBR(`${p.fim}T12:00`) : 'sem data final'}` : 'Sem data de validade';
      const uso = p.limite ? Math.min(100, Math.round((p.usos / p.limite) * 100)) : null;
      return `<article class="promo-card" data-id="${esc(p.id)}">
        <header>
          <span class="promo-code">${esc(p.codigo)}</span>
          <span class="pill ${st.pill}">${st.label}</span>
        </header>
        <strong class="promo-value">${p.tipo === 'percent' ? `${p.valor}% off` : `${brl(p.valor)} off`}</strong>
        <p class="muted">${esc(p.descricao || '')}</p>
        <dl>
          <div><dt>Vale para</dt><dd>${esc(alvo)}</dd></div>
          <div><dt>Validade</dt><dd>${periodo}</dd></div>
          <div><dt>Usos</dt><dd>${p.usos || 0}${p.limite ? ` de ${p.limite}` : ' · sem limite'}</dd></div>
        </dl>
        ${uso !== null ? `<div class="progress"><span style="width:${uso}%"></span></div>` : ''}
        <footer>
          <label class="switch"><input type="checkbox" ${p.ativo ? 'checked' : ''} data-toggle aria-label="Ativar cupom ${esc(p.codigo)}"><span></span>${p.ativo ? 'Ativo' : 'Pausado'}</label>
          <div>
            <button class="btn btn-sm" type="button" data-edit>Editar</button>
            <button class="icon-btn danger" type="button" data-delete aria-label="Excluir cupom">✕</button>
          </div>
        </footer>
      </article>`;
    })
    .join('');
}

$('[data-promo-grid]').addEventListener('change', (event) => {
  if (!event.target.matches('[data-toggle]')) return;
  const promo = data.promocoes.find((p) => p.id === event.target.closest('[data-id]').dataset.id);
  promo.ativo = event.target.checked;
  persist();
  renderPromos();
  toast(`Cupom ${promo.codigo} ${promo.ativo ? 'ativado' : 'pausado'}.`);
});

$('[data-promo-grid]').addEventListener('click', async (event) => {
  const card = event.target.closest('[data-id]');
  if (!card) return;
  const promo = data.promocoes.find((p) => p.id === card.dataset.id);
  if (event.target.closest('[data-edit]')) openPromoEditor(promo);
  if (event.target.closest('[data-delete]')) {
    const ok = await confirmDialog('Excluir cupom', `O cupom ${promo.codigo} deixará de funcionar no checkout.`);
    if (!ok) return;
    data.promocoes = data.promocoes.filter((p) => p !== promo);
    persist();
    renderPromos();
    toast('Cupom excluído.');
  }
});

$('[data-new-promo]').addEventListener('click', () => openPromoEditor(null));

function openPromoEditor(original) {
  const isNew = !original;
  const p = isNew
    ? { codigo: '', descricao: '', tipo: 'percent', valor: 10, cursos: ['todos'], inicio: '', fim: '', limite: null, ativo: true }
    : original;
  const dialog = makeDialog('promo-modal');
  dialog.innerHTML = `
    <div class="modal-head"><strong>${isNew ? 'Nova promoção' : 'Editar promoção'}</strong><button class="icon-btn" type="button" data-close aria-label="Fechar">✕</button></div>
    <form class="modal-body admin-form" novalidate>
      <div class="form-grid">
        <label class="field"><span>Código do cupom</span>
          <span class="input-wrap">
            <input name="codigo" required maxlength="20" placeholder="EX.: NR11OFF" autocapitalize="characters" style="text-transform:uppercase">
            <button type="button" data-gen>Gerar</button>
          </span>
          <small class="error" data-code-error>Use de 4 a 20 letras ou números.</small>
        </label>
        <label class="field"><span>Descrição interna</span><input name="descricao" placeholder="Ex.: Campanha Dia do Trabalhador"></label>
        <div class="field">
          <span>Tipo de desconto</span>
          <div class="segmented seg-full" role="radiogroup">
            <label><input type="radio" name="tipo" value="percent"> Percentual (%)</label>
            <label><input type="radio" name="tipo" value="valor"> Valor fixo (R$)</label>
          </div>
        </div>
        <label class="field"><span data-valor-label>Desconto (%)</span>
          <input name="valor" type="number" min="1" step="0.01" inputmode="decimal" required>
          <small class="error" data-valor-error>Informe um desconto válido.</small>
        </label>
        <label class="field"><span>Início (opcional)</span><input name="inicio" type="date"></label>
        <label class="field"><span>Fim (opcional)</span>
          <input name="fim" type="date">
          <small class="error">A data final deve ser depois do início.</small>
        </label>
        <label class="field"><span>Limite de usos (opcional)</span><input name="limite" type="number" min="1" step="1" placeholder="Ilimitado"></label>
        <label class="field switch-field"><span>Situação</span>
          <label class="switch"><input type="checkbox" name="ativo"><span></span>Cupom ativo</label>
        </label>
        <div class="field full">
          <span>Vale para</span>
          <div class="course-picks">
            <label class="checkbox"><input type="checkbox" value="todos" data-all> Todos os cursos</label>
            ${data.cursos.map((c) => `<label class="checkbox"><input type="checkbox" value="${esc(c.id)}" data-course> ${esc(c.titulo)}</label>`).join('')}
          </div>
          <small class="error" data-course-error>Escolha pelo menos um curso.</small>
        </div>
      </div>
    </form>
    <div class="modal-foot">
      <button class="btn btn-sm" type="button" data-close>Cancelar</button>
      <button class="btn btn-primary btn-sm" type="button" data-save>${isNew ? 'Criar cupom' : 'Salvar'}</button>
    </div>`;

  const form = $('form', dialog);
  form.codigo.value = p.codigo;
  form.descricao.value = p.descricao || '';
  form.querySelector(`[name="tipo"][value="${p.tipo}"]`).checked = true;
  form.valor.value = p.valor;
  form.inicio.value = p.inicio || '';
  form.fim.value = p.fim || '';
  form.limite.value = p.limite || '';
  form.ativo.checked = p.ativo;
  const all = $('[data-all]', form);
  const picks = [...form.querySelectorAll('[data-course]')];
  all.checked = p.cursos.includes('todos');
  picks.forEach((c) => (c.checked = !all.checked && p.cursos.includes(c.value)));

  const syncPicks = () => picks.forEach((c) => (c.disabled = all.checked));
  all.addEventListener('change', syncPicks);
  syncPicks();

  const syncTipo = () => {
    const percent = form.tipo.value === 'percent';
    $('[data-valor-label]', form).textContent = percent ? 'Desconto (%)' : 'Desconto (R$)';
    form.valor.max = percent ? '100' : '';
  };
  form.addEventListener('change', syncTipo);
  syncTipo();

  $('[data-gen]', form).addEventListener('click', () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    form.codigo.value = `SIESP${Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')}`;
  });

  $('[data-save]', dialog).addEventListener('click', () => {
    const codigo = form.codigo.value.trim().toUpperCase();
    const tipo = form.tipo.value;
    const valor = Number(form.valor.value);
    const cursos = all.checked ? ['todos'] : picks.filter((c) => c.checked).map((c) => c.value);
    const duplicate = data.promocoes.some((x) => x.codigo === codigo && x !== original);

    const errors = {
      codigo: !/^[A-Z0-9]{4,20}$/.test(codigo) || duplicate,
      valor: !(valor > 0) || (tipo === 'percent' && valor > 100),
      fim: form.inicio.value && form.fim.value && form.fim.value < form.inicio.value,
      cursos: cursos.length === 0,
    };
    $('[data-code-error]', form).textContent = duplicate ? 'Já existe um cupom com esse código.' : 'Use de 4 a 20 letras ou números.';
    form.codigo.closest('.field').classList.toggle('has-error', errors.codigo);
    form.valor.closest('.field').classList.toggle('has-error', errors.valor);
    form.fim.closest('.field').classList.toggle('has-error', !!errors.fim);
    $('[data-course-error]', form).closest('.field').classList.toggle('has-error', errors.cursos);
    if (Object.values(errors).some(Boolean)) return;

    const values = {
      codigo,
      descricao: form.descricao.value.trim(),
      tipo,
      valor,
      cursos,
      inicio: form.inicio.value || null,
      fim: form.fim.value || null,
      limite: Number(form.limite.value) || null,
      ativo: form.ativo.checked,
    };
    if (isNew) data.promocoes.unshift({ id: uid('promo'), usos: 0, criadoEm: new Date().toISOString(), ...values });
    else Object.assign(original, values);
    if (!persist()) return;
    dialog.close();
    renderPromos();
    toast(isNew ? `Cupom ${codigo} criado.` : 'Promoção atualizada.');
  });

  dialog.showModal();
  form.codigo.focus();
}

/* ---------- Integração Cakto ---------- */

const TOKEN_KEY = 'siesp-admin-token';
const readToken = () => {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
};

async function adminFetch(path) {
  const res = await fetch(`${API_URL}${path}`, { headers: { authorization: `Bearer ${readToken()}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.erro || `Erro ${res.status}`);
  return body;
}

function renderCakto() {
  const box = $('[data-cakto]');
  if (!box) return;
  const map = caktoOffersMap(data);
  const linked = data.cursos.filter((c) => c.cakto?.ofertaId);
  const pending = data.cursos.filter((c) => c.status === 'aberto' && !c.cakto?.ofertaId);

  $('[data-cakto-api]').textContent = API_URL || 'não configurada (modo demonstração)';
  $('[data-cakto-api]').className = `pill ${API_URL ? 'ok' : 'gold'}`;
  $('[data-cakto-webhook]').textContent = API_URL ? `${API_URL}/webhooks/cakto` : 'disponível depois do deploy do Worker';
  $('[data-cakto-linked]').innerHTML = linked.length
    ? linked
        .map((c) => `<div><span>${esc(c.titulo)}</span><a class="link-arrow" href="${esc(caktoCheckoutUrl(c))}" target="_blank" rel="noopener">${esc(c.cakto.ofertaId)}</a></div>`)
        .join('')
    : '<p class="muted">Nenhum curso com link da Cakto ainda. Edite um curso e cole o link na aba “Preço e publicação”.</p>';
  $('[data-cakto-pending]').hidden = !pending.length;
  $('[data-cakto-pending]').textContent = pending.length
    ? `Atenção: ${pending.map((c) => c.titulo).join(', ')} está com matrícula aberta sem link da Cakto e ainda usa o checkout de demonstração.`
    : '';
  $('[data-cakto-map]').textContent = JSON.stringify(map);
  $('[data-cakto-token]').value = readToken();
  $('[data-cakto-connect]').disabled = !API_URL;
}

async function loadCaktoOrders() {
  const out = $('[data-cakto-orders]');
  out.innerHTML = '<p class="muted">Consultando o servidor…</p>';
  try {
    const status = await adminFetch('/api/admin/status');
    $('[data-cakto-status]').innerHTML = `
      <span class="pill ${status.webhook ? 'ok' : 'warn'}">Webhook ${status.webhook ? 'configurado' : 'sem segredo'}</span>
      <span class="pill ${status.api ? 'ok' : ''}">Cakto API ${status.api ? 'conectada' : 'sem chaves'}</span>
      <span class="pill">${Object.keys(status.ofertas || {}).length} ofertas mapeadas</span>`;
    const { pedidos } = await adminFetch('/api/admin/pedidos?limite=20');
    out.innerHTML = pedidos.length
      ? pedidos
          .map((o) => {
            const course = data.cursos.find((c) => c.id === o.curso);
            const pill = o.acesso === 'liberado' ? 'ok' : o.acesso === 'pendente' ? 'gold' : 'warn';
            return `<div>
              <div class="grow"><span class="avatar">${esc((o.cliente.nome || o.cliente.email || '?')[0].toUpperCase())}</span>
                <div><strong>${esc(o.cliente.nome || o.cliente.email)}</strong><small>${esc(course?.titulo || o.produto.nome || 'Oferta sem curso mapeado')} · ${esc(o.metodo || '')} · ${dateBR(o.atualizadoEm)}</small></div></div>
              <div style="text-align:right"><strong>${o.valor != null ? brl(o.valor) : '—'}</strong><br><span class="pill ${pill}">${esc(o.acesso)}</span></div>
            </div>`;
          })
          .join('')
      : '<p class="muted">Nenhum pedido recebido ainda. Faça uma venda de teste na Cakto ou use “Testar webhook” no painel dela.</p>';
  } catch (error) {
    $('[data-cakto-status]').innerHTML = '<span class="pill warn">Sem conexão</span>';
    out.innerHTML = `<p class="muted">Não foi possível consultar o servidor: ${esc(error.message)}. Confira o endereço em config.js e o token.</p>`;
  }
}

if ($('[data-cakto]')) {
  $('[data-cakto-connect]').addEventListener('click', () => {
    try {
      sessionStorage.setItem(TOKEN_KEY, $('[data-cakto-token]').value.trim());
    } catch {
      /* sem sessionStorage: usa só nesta chamada */
    }
    loadCaktoOrders();
  });
  $('[data-cakto-copy]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(caktoOffersMap(data)));
      toast('Mapa de ofertas copiado. Cole em CAKTO_OFERTAS no Worker.');
    } catch {
      toast('Não foi possível copiar. Selecione o texto manualmente.');
    }
  });
}

/* ---------- Geral ---------- */

function renderAll() {
  renderCourses();
  renderPromos();
  renderHistory();
  renderCakto();
}

$('[data-reset-catalog]').addEventListener('click', async () => {
  const ok = await confirmDialog(
    'Restaurar catálogo',
    'Cursos, preços e promoções voltam à configuração inicial. Arquivos enviados continuam guardados no navegador.',
    'Restaurar'
  );
  if (!ok) return;
  data = resetCatalog();
  renderAll();
  toast('Catálogo restaurado.');
});

// Fecha o menu "⋯" ao clicar fora.
document.addEventListener('click', (event) => {
  document.querySelectorAll('details.more[open]').forEach((d) => {
    if (!d.contains(event.target)) d.removeAttribute('open');
  });
});

// Mantém várias abas do painel em sincronia.
window.addEventListener('storage', (event) => {
  if (event.key === 'siesp-admin-v1') {
    data = loadCatalog();
    renderAll();
  }
});

renderAll();
