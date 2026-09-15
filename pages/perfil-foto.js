// Foto de perfil do aluno: carregar da galeria, tirar com a câmera, ajustar
// (zoom e posição dentro do círculo) e salvar. A imagem final é um JPEG
// quadrado de 512px guardado junto com os dados do aluno no navegador.
import { store, toast, courseStatus } from '../app.js?v=32';

const OUTPUT = 512;
const STAGE = 300;

let dialog;
let stream = null;
let image = null;
const view = { zoom: 1, x: 0, y: 0, min: 1 };

function buildDialog() {
  dialog = document.createElement('dialog');
  dialog.className = 'modal photo-modal';
  dialog.innerHTML = `
    <div class="modal-head">
      <strong data-photo-title>Foto de perfil</strong>
      <button class="icon-btn" type="button" data-photo-close aria-label="Fechar">✕</button>
    </div>
    <div class="modal-body">
      <div class="photo-stage" data-stage>
        <video data-video playsinline muted hidden></video>
        <canvas data-canvas width="${STAGE * 2}" height="${STAGE * 2}" hidden></canvas>
        <div class="photo-mask" aria-hidden="true"></div>
        <p class="photo-hint" data-hint>Arraste para posicionar</p>
      </div>
      <label class="photo-zoom" data-zoom-wrap hidden>
        <span aria-hidden="true">−</span>
        <input type="range" min="1" max="3" step="0.01" value="1" data-zoom aria-label="Zoom da foto">
        <span aria-hidden="true">+</span>
      </label>
    </div>
    <div class="modal-foot">
      <button class="btn btn-sm" type="button" data-photo-close>Cancelar</button>
      <button class="btn btn-sm" type="button" data-retake hidden>Tirar outra</button>
      <button class="btn btn-primary btn-sm" type="button" data-shoot hidden>Capturar</button>
      <button class="btn btn-primary btn-sm" type="button" data-save hidden>Salvar foto</button>
    </div>`;
  document.body.append(dialog);

  const q = (sel) => dialog.querySelector(sel);
  dialog.addEventListener('close', stopCamera);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('[data-photo-close]')) dialog.close();
  });
  q('[data-shoot]').addEventListener('click', capture);
  q('[data-retake]').addEventListener('click', openCamera);
  q('[data-save]').addEventListener('click', save);
  q('[data-zoom]').addEventListener('input', (event) => {
    setZoom(Number(event.target.value));
  });

  // Arrastar (mouse e toque) e pinça/rolagem para zoom.
  const canvas = q('[data-canvas]');
  let drag = null;
  canvas.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, y: event.clientY, ox: view.x, oy: view.y };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const scale = (STAGE * 2) / canvas.getBoundingClientRect().width;
    view.x = drag.ox + (event.clientX - drag.x) * scale;
    view.y = drag.oy + (event.clientY - drag.y) * scale;
    draw();
  });
  canvas.addEventListener('pointerup', () => (drag = null));
  canvas.addEventListener('pointercancel', () => (drag = null));
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      setZoom((view.zoom / view.min) * (event.deltaY < 0 ? 1.06 : 0.94));
    },
    { passive: false }
  );
  canvas.addEventListener('keydown', (event) => {
    const step = 20;
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) {
      event.preventDefault();
      view.x += moves[event.key][0];
      view.y += moves[event.key][1];
      draw();
    }
  });
  canvas.tabIndex = 0;
}

function show(mode) {
  const q = (sel) => dialog.querySelector(sel);
  const camera = mode === 'camera';
  q('[data-video]').hidden = !camera;
  q('[data-canvas]').hidden = camera;
  q('[data-zoom-wrap]').hidden = camera;
  q('[data-hint]').hidden = camera;
  q('[data-shoot]').hidden = !camera;
  q('[data-save]').hidden = camera;
  q('[data-retake]').hidden = camera || !stream;
  q('[data-photo-title]').textContent = camera ? 'Tirar foto' : 'Ajustar foto';
}

function stopCamera() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
}

async function openCamera() {
  if (!dialog) buildDialog();
  if (!navigator.mediaDevices?.getUserMedia) {
    // Sem acesso à câmera pelo navegador: usa o seletor, que no celular abre a câmera.
    pickFile(true);
    return;
  }
  try {
    stopCamera();
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } },
      audio: false,
    });
  } catch {
    toast('Não foi possível acessar a câmera. Escolha uma foto do aparelho.');
    pickFile(true);
    return;
  }
  const video = dialog.querySelector('[data-video]');
  video.srcObject = stream;
  await video.play().catch(() => {});
  show('camera');
  if (!dialog.open) dialog.showModal();
}

function capture() {
  const video = dialog.querySelector('[data-video]');
  if (!video.videoWidth) return;
  const c = document.createElement('canvas');
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  const ctx = c.getContext('2d');
  // Espelha para ficar igual à prévia da câmera frontal.
  ctx.translate(c.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0);
  const img = new Image();
  img.onload = () => {
    stopCamera();
    loadEditor(img, true);
  };
  img.src = c.toDataURL('image/jpeg', 0.92);
}

function pickFile(camera = false) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  if (camera) input.capture = 'user';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Escolha um arquivo de imagem (JPG, PNG ou HEIC).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast('A imagem é muito grande. Use uma foto de até 15 MB.');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      loadEditor(img);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      toast('Não foi possível abrir essa imagem. Tente outra foto.');
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
  input.click();
}

function loadEditor(img, fromCamera = false) {
  if (!dialog) buildDialog();
  image = img;
  const size = STAGE * 2;
  // Zoom mínimo: a imagem cobre o quadro inteiro.
  view.min = Math.max(size / img.naturalWidth, size / img.naturalHeight);
  view.zoom = view.min;
  view.x = 0;
  view.y = 0;
  const range = dialog.querySelector('[data-zoom]');
  range.min = '1';
  range.max = '3';
  range.value = '1';
  show('edit');
  dialog.querySelector('[data-retake]').hidden = !fromCamera;
  if (!dialog.open) dialog.showModal();
  draw();
}

// Zoom relativo: 1 = foto cobrindo o quadro, 3 = três vezes mais perto.
function setZoom(relative) {
  const rel = Math.min(3, Math.max(1, relative));
  view.zoom = view.min * rel;
  dialog.querySelector('[data-zoom]').value = String(rel);
  draw();
}

function clampView() {
  const size = STAGE * 2;
  const w = image.naturalWidth * view.zoom;
  const h = image.naturalHeight * view.zoom;
  const maxX = Math.max(0, (w - size) / 2);
  const maxY = Math.max(0, (h - size) / 2);
  view.x = Math.min(maxX, Math.max(-maxX, view.x));
  view.y = Math.min(maxY, Math.max(-maxY, view.y));
}

function paint(ctx, size) {
  const ratio = size / (STAGE * 2);
  const w = image.naturalWidth * view.zoom * ratio;
  const h = image.naturalHeight * view.zoom * ratio;
  ctx.fillStyle = '#0a100c';
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, (size - w) / 2 + view.x * ratio, (size - h) / 2 + view.y * ratio, w, h);
}

function draw() {
  if (!image) return;
  clampView();
  const canvas = dialog.querySelector('[data-canvas]');
  paint(canvas.getContext('2d'), canvas.width);
}

function save() {
  const out = document.createElement('canvas');
  out.width = OUTPUT;
  out.height = OUTPUT;
  paint(out.getContext('2d'), OUTPUT);
  const foto = out.toDataURL('image/jpeg', 0.86);
  const aluno = { ...courseStatus().aluno, foto };
  store.write({ aluno });
  if (store.read().aluno?.foto !== foto) {
    toast('Não foi possível salvar a foto neste navegador.');
    return;
  }
  dialog.close();
  toast('Foto de perfil atualizada.');
  onChange?.();
}

function removePhoto() {
  const aluno = { ...courseStatus().aluno };
  delete aluno.foto;
  store.write({ aluno });
  toast('Foto removida.');
  onChange?.();
}

let onChange = null;

export function mountProfilePhoto(root, { changed } = {}) {
  onChange = changed;
  const on = (sel, fn) => root.querySelectorAll(sel).forEach((el) => el.addEventListener('click', fn));
  on('[data-photo-upload]', () => pickFile());
  on('[data-photo-camera]', openCamera);
  on('[data-photo-remove]', removePhoto);
}
