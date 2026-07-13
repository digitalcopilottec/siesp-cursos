const courseNames = {
  empilhadeira: 'Operador de Empilhadeira',
  maquinas: 'Maquinas Pesadas',
  'day-trade': 'Day Trade',
  eletricista: 'Eletricista Predial e Industrial',
  soldador: 'Soldador Profissional',
  'seguranca-nr35': 'Seguranca do Trabalho e NR-35'
};

const params = new URLSearchParams(window.location.search);
const course = params.get('curso') || 'empilhadeira';
const action = params.get('acao');
const courseName = document.querySelector('#portalCourseName');

if (courseName && courseNames[course]) {
  courseName.textContent = courseNames[course];
}

function setPortalTab(tab) {
  document.querySelectorAll('[data-portal-tab]').forEach((button) => {
    button.classList.toggle('active', button.dataset.portalTab === tab);
  });
  document.querySelectorAll('[data-portal-panel]').forEach((panel) => {
    panel.classList.toggle('active', panel.dataset.portalPanel === tab);
  });
}

document.querySelectorAll('[data-portal-tab]').forEach((button) => {
  button.addEventListener('click', () => setPortalTab(button.dataset.portalTab));
});

if (action === 'cadastro') setPortalTab('cadastro');

document.querySelector('[data-fill-demo]')?.addEventListener('click', () => {
  window.location.href = 'aluno.html';
});
