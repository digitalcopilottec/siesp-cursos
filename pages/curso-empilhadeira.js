import { store, toast, courseStatus, TOTAL_AULAS, NOTA_MINIMA } from '../app.js?v=29';
import { mountDocuments } from './documentos.js?v=29';

const aulas = window.SIESP_AULAS;
const $ = (sel) => document.querySelector(sel);

/* ---------- Estado ---------- */

const doneSet = () => new Set(store.read().aulasConcluidas || []);

function markDone(id) {
  const done = doneSet();
  if (done.has(id)) return false;
  done.add(id);
  const wasUnlocked = courseStatus().unlocked;
  store.write({ aulasConcluidas: [...done] });
  refreshProgress();
  if (!wasUnlocked && courseStatus().unlocked) toast('Parabéns! Certificado e carteirinha liberados.');
  return true;
}

/* ---------- Player: slides + narração + legenda ---------- */

const SECONDS_PER_WORD = 60 / 150; // ritmo da locução definido no pacote de render

const player = {
  lesson: 0,
  sentences: [],
  durations: [],
  index: 0,
  playing: false,
  voice: 'speechSynthesis' in window,
  captions: true,
  sentenceStartedAt: 0,
  timer: null,
};

if (!('speechSynthesis' in window)) {
  $('[data-voice]').setAttribute('aria-pressed', 'false');
  $('[data-voice]').disabled = true;
}

let ptVoice = null;
function pickVoice() {
  const voices = window.speechSynthesis?.getVoices() || [];
  ptVoice = voices.find((v) => v.lang === 'pt-BR') || voices.find((v) => v.lang.startsWith('pt')) || null;
}
pickVoice();
window.speechSynthesis?.addEventListener?.('voiceschanged', pickVoice);

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const total = () => player.durations.reduce((a, b) => a + b, 0);
const elapsedBefore = (i) => player.durations.slice(0, i).reduce((a, b) => a + b, 0);

function sceneFor(fraction) {
  const cenas = aulas[player.lesson].cenas;
  const sum = cenas.reduce((a, c) => a + c.seg, 0);
  let acc = 0;
  for (const cena of cenas) {
    acc += cena.seg / sum;
    if (fraction < acc) return cena;
  }
  return cenas[cenas.length - 1];
}

function paint() {
  const t = total();
  const current = player.playing
    ? Math.min(elapsedBefore(player.index) + (performance.now() - player.sentenceStartedAt) / 1000, elapsedBefore(player.index + 1))
    : elapsedBefore(player.index);
  const fraction = t ? current / t : 0;

  $('[data-lesson-bar]').style.width = `${fraction * 100}%`;
  $('[data-seek]').setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
  $('[data-time]').textContent = `${fmt(current)} / ${fmt(t)}`;

  const slide = sceneFor(fraction).slide;
  const img = $('[data-slide]');
  if (!img.src.endsWith(slide.replace('..', ''))) img.src = slide;

  if (player.playing) requestAnimationFrame(paint);
}

function showCaption() {
  const caption = $('[data-caption]');
  caption.textContent = player.sentences[player.index] || '';
  caption.classList.toggle('is-on', player.captions && player.playing);

  document.querySelectorAll('[data-transcript] span').forEach((span, i) => {
    if (i === player.index && player.playing) {
      span.innerHTML = `<mark>${span.textContent}</mark>`;
    } else if (span.querySelector('mark')) {
      span.textContent = span.textContent;
    }
  });
}

function stopEngines() {
  clearTimeout(player.timer);
  if (window.speechSynthesis) {
    // Anula o onend da fala cancelada para ela não avançar a legenda.
    player.utterance && (player.utterance.onend = null);
    speechSynthesis.cancel();
  }
}

function playSentence() {
  stopEngines();
  if (player.index >= player.sentences.length) {
    finishLesson();
    return;
  }
  player.sentenceStartedAt = performance.now();
  showCaption();

  const advance = () => {
    player.index += 1;
    playSentence();
  };

  if (player.voice && window.speechSynthesis) {
    const u = new SpeechSynthesisUtterance(player.sentences[player.index]);
    u.lang = 'pt-BR';
    if (ptVoice) u.voice = ptVoice;
    u.rate = 1.05;
    u.onend = advance;
    player.utterance = u;
    speechSynthesis.speak(u);
    // Garante o avanço mesmo se o navegador não disparar onend.
    player.timer = setTimeout(advance, player.durations[player.index] * 1000 * 2.5);
  } else {
    player.timer = setTimeout(advance, player.durations[player.index] * 1000);
  }
}

function setPlaying(on) {
  player.playing = on;
  const btn = $('[data-play]');
  btn.textContent = on ? '❚❚' : '▶';
  btn.setAttribute('aria-label', on ? 'Pausar' : 'Reproduzir');
  if (on) {
    if (player.index >= player.sentences.length) player.index = 0;
    playSentence();
    requestAnimationFrame(paint);
  } else {
    stopEngines();
    showCaption();
    paint();
  }
}

function finishLesson() {
  const aula = aulas[player.lesson];
  setPlaying(false);
  player.index = player.sentences.length;
  paint();
  if (markDone(aula.id)) toast(`Aula concluída: ${aula.titulo}`);
  if (player.lesson < aulas.length - 1) {
    setTimeout(() => loadLesson(player.lesson + 1), 900);
  }
}

function loadLesson(i, { autoplay = false } = {}) {
  const wasPlaying = player.playing;
  if (wasPlaying) setPlaying(false);
  player.lesson = Math.max(0, Math.min(aulas.length - 1, i));
  const aula = aulas[player.lesson];

  player.sentences = aula.locucao.match(/[^.!?]+[.!?]+(\s|$)/g)?.map((s) => s.trim()) || [aula.locucao];
  player.durations = player.sentences.map((s) => Math.max(2.5, s.split(/\s+/).length * SECONDS_PER_WORD));
  player.index = 0;

  $('[data-lesson-tag]').textContent = `Aula ${player.lesson + 1} de ${aulas.length}`;
  $('[data-lesson-title]').textContent = aula.titulo;
  $('[data-highlights]').innerHTML = aula.destaques.map((d) => `<span class="pill lime">${d}</span>`).join('');
  $('[data-transcript]').innerHTML = player.sentences.map((s) => `<span>${s}</span>`).join(' ');
  $('[data-slide]').src = aula.cenas[0].slide;

  store.write({ ultimaAula: player.lesson });
  renderLessons();
  refreshProgress();
  showCaption();
  paint();
  if (autoplay || wasPlaying) setPlaying(true);
}

$('[data-play]').addEventListener('click', () => setPlaying(!player.playing));
$('[data-prev]').addEventListener('click', () => loadLesson(player.lesson - 1));
$('[data-next]').addEventListener('click', () => loadLesson(player.lesson + 1));

$('[data-voice]').addEventListener('click', (event) => {
  player.voice = !player.voice;
  event.currentTarget.setAttribute('aria-pressed', String(player.voice));
  event.currentTarget.textContent = player.voice ? '🔊' : '🔇';
  if (player.playing) playSentence();
});

$('[data-cc]').addEventListener('click', (event) => {
  player.captions = !player.captions;
  event.currentTarget.setAttribute('aria-pressed', String(player.captions));
  showCaption();
});

function seekTo(fraction) {
  const target = fraction * total();
  let acc = 0;
  let i = 0;
  while (i < player.durations.length - 1 && acc + player.durations[i] < target) acc += player.durations[i++];
  player.index = i;
  if (player.playing) playSentence();
  else paint();
}

$('[data-seek]').addEventListener('click', (event) => {
  const r = event.currentTarget.getBoundingClientRect();
  seekTo((event.clientX - r.left) / r.width);
});

$('[data-seek]').addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  player.index = Math.max(0, Math.min(player.sentences.length - 1, player.index + (event.key === 'ArrowRight' ? 1 : -1)));
  if (player.playing) playSentence();
  else paint();
});

$('[data-complete]').addEventListener('click', () => {
  const aula = aulas[player.lesson];
  if (markDone(aula.id)) toast(`Aula concluída: ${aula.titulo}`);
  renderLessons();
});

document.addEventListener('keydown', (event) => {
  if (event.code === 'Space' && !event.target.closest('input, button, textarea, [role="slider"]')) {
    event.preventDefault();
    setPlaying(!player.playing);
  }
});

window.addEventListener('pagehide', stopEngines);

/* ---------- Lista de aulas e progresso ---------- */

function renderLessons() {
  const done = doneSet();
  $('[data-lessons]').innerHTML = aulas
    .map((aula, i) => {
      const mins = Math.max(1, Math.round(aula.duracao / 60));
      const classes = ['lesson-item', done.has(aula.id) && 'is-done', i === player.lesson && 'is-current'].filter(Boolean).join(' ');
      return `<button type="button" class="${classes}" data-lesson="${i}" ${i === player.lesson ? 'aria-current="true"' : ''}>
        <span class="num">${done.has(aula.id) ? '✓' : i + 1}</span>
        <span><strong>${aula.titulo}</strong><small>${mins} min · ${aula.cenas.length} slide${aula.cenas.length > 1 ? 's' : ''}</small></span>
        <span aria-hidden="true">${i === player.lesson ? '▶' : ''}</span>
      </button>`;
    })
    .join('');
  const isDone = done.has(aulas[player.lesson].id);
  $('[data-complete]').textContent = isDone ? '✓ Aula concluída' : 'Marcar como concluída';
  $('[data-complete]').classList.toggle('btn-primary', isDone);
}

$('[data-lessons]').addEventListener('click', (event) => {
  const item = event.target.closest('[data-lesson]');
  if (!item) return;
  loadLesson(Number(item.dataset.lesson));
  $('#aula').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

function refreshProgress() {
  const st = courseStatus();
  $('[data-side-aulas]').textContent = `${st.done}/${TOTAL_AULAS}`;
  $('[data-side-progress]').textContent = `${st.progress}% concluído`;
  $('[data-side-bar]').style.width = `${st.progress}%`;
  $('[data-rail-count]').textContent = `${st.done} de ${TOTAL_AULAS}`;
  $('[data-rail-bar]').style.width = `${st.progress}%`;
  renderQuizGate();
  mountDocuments();
}

/* ---------- Abas ---------- */

const tabs = [...document.querySelectorAll('[data-tab]')];

function selectTab(name) {
  tabs.forEach((tab) => {
    const active = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(active));
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
  });
  // A apostila só carrega quando é aberta.
  const frame = document.querySelector('.pdf-frame');
  if (name === 'apostila' && !frame.src) frame.src = frame.dataset.src;
}

tabs.forEach((tab) => tab.addEventListener('click', () => selectTab(tab.dataset.tab)));
document.querySelectorAll('[data-go-tab]').forEach((link) => link.addEventListener('click', () => selectTab(link.dataset.goTab)));

function applyHash() {
  const map = { '#material': 'apostila', '#apostila': 'apostila', '#prova': 'prova' };
  const tab = map[location.hash];
  if (tab) {
    selectTab(tab);
    setTimeout(() => $('#conteudo').scrollIntoView({ behavior: 'smooth' }), 300);
  }
}

/* ---------- Prova final ---------- */

const questions = [
  { q: 'Qual norma regulamenta a operação de empilhadeiras?', options: ['NR-10', 'NR-11', 'NR-35'], answer: 1 },
  { q: 'Quais são requisitos para atuar como operador?', options: ['Ter carteira de motorista categoria D', 'Ter 18 anos, ASO apto, treinamento e crachá com nome e foto', 'Apenas experiência prática comprovada'], answer: 1 },
  { q: 'Em um ambiente fechado, qual empilhadeira é a mais indicada?', options: ['A diesel, por ser mais forte', 'A gás, com as portas fechadas', 'A elétrica, com ventilação adequada'], answer: 2 },
  { q: 'O que é o triângulo de estabilidade?', options: ['A área formada pelas duas rodas dianteiras e o centro do eixo traseiro', 'A sinalização triangular no corredor', 'O formato dos garfos da máquina'], answer: 0 },
  { q: 'O que acontece com a capacidade da empilhadeira ao elevar a carga?', options: ['Aumenta, pois a carga fica mais firme', 'Diminui, porque o centro de gravidade sobe', 'Continua igual à da placa'], answer: 1 },
  { q: 'Durante a inspeção pré-operacional, o freio está com defeito. O que fazer?', options: ['Operar devagar até o fim do turno', 'Avisar no dia seguinte', 'Deixar a máquina parada, sinalizar e chamar a manutenção'], answer: 2 },
  { q: 'Qual a altura correta dos garfos durante o deslocamento?', options: ['Cerca de 15 a 20 cm do chão, com o mastro inclinado para trás', 'Na altura dos olhos do operador', 'Encostados no chão'], answer: 0 },
  { q: 'Como subir e descer rampas com carga?', options: ['Subir de ré e descer de frente', 'Subir de frente e descer de ré, com a carga voltada para cima', 'Sempre de frente, fazendo a curva no meio'], answer: 1 },
  { q: 'Se a empilhadeira começar a tombar, o operador deve:', options: ['Pular para fora imediatamente', 'Permanecer no assento com o cinto, segurar o volante e inclinar o corpo para o lado oposto', 'Soltar o volante e se abaixar'], answer: 1 },
  { q: 'Qual destas atitudes é proibida?', options: ['Usar a buzina nos cruzamentos', 'Afivelar o cinto antes de operar', 'Elevar pessoas nos garfos'], answer: 2 },
];

const quiz = $('[data-quiz]');

function renderQuestions() {
  $('[data-questions]').innerHTML = questions
    .map(
      (item, i) => `<div class="quiz-question">
        <fieldset>
          <legend>${i + 1}. ${item.q}</legend>
          ${item.options
            .map((opt, j) => `<label class="option"><input type="radio" name="q${i}" value="${j}"> <span>${opt}</span></label>`)
            .join('')}
        </fieldset>
      </div>`
    )
    .join('');
}

function renderQuizGate() {
  const st = courseStatus();
  const locked = st.done < TOTAL_AULAS;
  $('[data-quiz-locked]').hidden = !locked;
  quiz.hidden = locked;
  $('[data-quiz-lock-text]').textContent = `Conclua todas as aulas para liberar a prova (${st.done} de ${TOTAL_AULAS}).`;
}

quiz.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(quiz);
  const unanswered = questions.findIndex((_, i) => !data.has(`q${i}`));
  if (unanswered !== -1) {
    toast(`Responda a questão ${unanswered + 1}.`);
    quiz.querySelectorAll('.quiz-question')[unanswered].scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  let correct = 0;
  questions.forEach((item, i) => {
    const chosen = Number(data.get(`q${i}`));
    if (chosen === item.answer) correct += 1;
    quiz.querySelectorAll(`input[name="q${i}"]`).forEach((input) => {
      const label = input.closest('.option');
      const value = Number(input.value);
      label.classList.toggle('is-right', value === item.answer);
      label.classList.toggle('is-wrong', value === chosen && chosen !== item.answer);
      input.disabled = true;
    });
  });

  const score = Math.round((correct / questions.length) * 100);
  const best = Math.max(score, store.read().notaProva ?? 0);
  const wasUnlocked = courseStatus().unlocked;
  store.write({ notaProva: best });

  const passed = score >= NOTA_MINIMA;
  const result = $('[data-quiz-result]');
  result.hidden = false;
  result.className = `quiz-result ${passed ? 'pass' : 'fail'}`;
  result.innerHTML = passed
    ? `<div><strong>Aprovado com ${score}%</strong><p class="muted">Você acertou ${correct} de ${questions.length} questões.</p></div><a class="btn btn-gold btn-sm" href="#documentos">Ver certificado</a>`
    : `<div><strong>${score}%: abaixo da nota mínima</strong><p class="muted">Você acertou ${correct} de ${questions.length}. Revise as aulas marcadas em vermelho e tente novamente.</p></div>`;
  quiz.querySelector('[type="submit"]').hidden = true;
  $('[data-quiz-retry]').hidden = false;
  result.scrollIntoView({ behavior: 'smooth', block: 'center' });

  refreshProgress();
  if (!wasUnlocked && courseStatus().unlocked) toast('Parabéns! Certificado e carteirinha liberados.');
});

$('[data-quiz-retry]').addEventListener('click', () => {
  renderQuestions();
  $('[data-quiz-result]').hidden = true;
  quiz.querySelector('[type="submit"]').hidden = false;
  $('[data-quiz-retry]').hidden = true;
  quiz.scrollIntoView({ behavior: 'smooth' });
});

$('[data-demo-complete]').addEventListener('click', () => {
  store.write({ aulasConcluidas: aulas.map((a) => a.id) });
  renderLessons();
  refreshProgress();
  toast('Todas as aulas marcadas como concluídas (atalho de demonstração).');
});

/* ---------- Início ---------- */

renderQuestions();
const saved = store.read();
const firstPending = aulas.findIndex((a) => !doneSet().has(a.id));
loadLesson(Number.isInteger(saved.ultimaAula) ? saved.ultimaAula : Math.max(0, firstPending));
applyHash();
window.addEventListener('hashchange', applyHash);
