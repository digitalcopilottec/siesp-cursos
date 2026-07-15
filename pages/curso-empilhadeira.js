const modules = [
  {
    title: 'Introducao e responsabilidade do operador',
    text: 'Objetivo do curso, papel do operador, rotina profissional e importancia da qualificacao.',
    activity: 'Explique por que treinamento reduz acidentes e prejuizos.'
  },
  {
    title: 'NR-11, CBO e requisitos da funcao',
    text: 'Base legal, conduta profissional, movimentacao, armazenagem e manuseio de materiais.',
    activity: 'Identifique a relacao entre NR-11 e operacao segura.'
  },
  {
    title: 'Conhecendo a maquina',
    text: 'Conceito, classificacao por capacidade, abastecimento e tipo de uso.',
    activity: 'Liste dois tipos de empilhadeira e onde sao aplicados.'
  },
  {
    title: 'Componentes, comandos e instrumentos',
    text: 'Cabine, pedais, volante, torre, garfos, buzina, painel e sistema hidraulico.',
    activity: 'Quando a buzina deve ser utilizada?'
  },
  {
    title: 'Seguranca e comportamento preventivo',
    text: 'Acidentes, atos inseguros, condicoes inseguras, responsabilidades e prevencao.',
    activity: 'Diferencie ato inseguro de condicao insegura.'
  },
  {
    title: 'EPIs, sinalizacao e emergencia',
    text: 'Calcado, protecao auditiva, vestimenta, placas, rotas, incendio e resposta a riscos.',
    activity: 'Por que EPI nao substitui procedimento seguro?'
  },
  {
    title: 'Estabilidade e centro de carga',
    text: 'Contrapeso, triangulo de estabilidade, capacidade, centro de carga e tombamento.',
    activity: 'O que ocorre quando o centro de carga excede o especificado?'
  },
  {
    title: 'Operacao segura',
    text: 'Aproximacao, encaixe dos garfos, inclinacao, transporte baixo, curvas e rampas.',
    activity: 'Descreva o procedimento correto para transportar uma carga.'
  },
  {
    title: 'Unitizacao e paletizacao',
    text: 'Paletes, cargas unitizadas, armazenamento, controle de qualidade e manuseio.',
    activity: 'Quais cuidados evitam instabilidade na carga paletizada?'
  },
  {
    title: 'Inspecao diaria e avaliacao final',
    text: 'Checklist antes do uso, comunicacao de falhas, revisao e preparacao para prova.',
    activity: 'Cite cinco itens da inspecao antes de operar.'
  }
];

const moduleList = document.querySelector('#moduleList');
const lessonTag = document.querySelector('#lessonTag');
const lessonTitle = document.querySelector('#lessonTitle');
const lessonSummary = document.querySelector('#lessonSummary');
const slideImage = document.querySelector('#slideImage');
const slideTitle = document.querySelector('#slideTitle');
const slideText = document.querySelector('#slideText');

function slidePath(index) {
  const number = String(Math.min(index + 1, 15)).padStart(2, '0');
  return `../assets/empilhadeira/slides/slide-${number}.png`;
}

function renderModules() {
  moduleList.innerHTML = modules.map((item, index) => `
    <article>
      <span>${String(index + 1).padStart(2, '0')}</span>
      <div>
        <h3>${item.title}</h3>
        <p>${item.text}</p>
      </div>
      <button type="button" data-module="${index}">Abrir</button>
      <section class="module-detail">
        <img src="${slidePath(index)}" alt="">
        <div>
          <p class="kicker">Aula ${String(index + 1).padStart(2, '0')}</p>
          <h4>${item.title}</h4>
          <p>${item.text}</p>
          <p><strong>Apostila online:</strong> consulte o material dentro da plataforma com seu acesso de aluno.</p>
          <p><strong>Atividade:</strong> ${item.activity}</p>
        </div>
      </section>
    </article>
  `).join('');
}

function openModule(index) {
  const item = modules[index];
  lessonTag.textContent = `Modulo ${String(index + 1).padStart(2, '0')}`;
  lessonTitle.textContent = item.title;
  lessonSummary.textContent = item.text;
  slideImage.src = slidePath(index);
  slideTitle.textContent = item.title;
  slideText.textContent = `${item.text} Atividade: ${item.activity}`;
  document.querySelectorAll('#moduleList article').forEach((article, articleIndex) => {
    const isActive = articleIndex === index;
    article.classList.toggle('active', isActive);
    article.querySelector('button').textContent = isActive ? 'Aberto' : 'Abrir';
  });
}

renderModules();
openModule(0);

moduleList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-module]');
  if (!button) return;
  const index = Number(button.dataset.module);
  openModule(index);
  button.closest('article').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

// ----- Materiais publicados pelo professor (via painel) -----
(async function loadPublishedMaterials() {
  const S = window.SIESP;
  if (!S || !S.storeReady) return;
  const section = document.querySelector('[data-course-materials]');
  const list = document.querySelector('[data-course-materials-list]');
  if (!section || !list) return;

  const TYPE_LABEL = { video: 'Videoaula', pdf: 'PDF', apostila: 'Apostila' };
  await S.storeReady;
  const all = await S.store.listMaterials();
  const items = all.filter((m) => m.courseId === 'empilhadeira');
  if (!items.length) return;

  section.hidden = false;
  list.innerHTML = '<div class="course-material-list">' + items.slice().reverse().map((m) => {
    const url = S.store.materialUrl(m);
    let media = '';
    if (url && m.type === 'video') {
      media = '<video class="course-material-media" src="' + url + '" controls preload="metadata"></video>';
    } else if (url) {
      media = '<a class="neon-button course-material-open" href="' + url + '" target="_blank" rel="noopener">Abrir ' + (TYPE_LABEL[m.type] || 'material') + '</a>';
    } else {
      media = '<span class="course-material-lock">Disponivel na plataforma</span>';
    }
    return '<article class="course-material-item">' +
      '<span class="tag tag--type tag--' + m.type + '">' + (TYPE_LABEL[m.type] || m.type) + '</span>' +
      '<div class="course-material-info"><h3>' + m.title + '</h3><p>' + (m.fileName || '') + (m.sizeLabel ? ' &middot; ' + m.sizeLabel : '') + ' &middot; ' + m.date + '</p></div>' +
      media +
      '</article>';
  }).join('') + '</div>';
})();
