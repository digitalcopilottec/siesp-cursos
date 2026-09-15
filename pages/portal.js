import { store, toast } from '../app.js?v=29';

const courses = {
  empilhadeira: { name: 'Operador de Empilhadeira', image: 'course-empilhadeira-neon.png', open: true },
  maquinas: { name: 'Máquinas Pesadas', image: 'course-maquinas-neon.png' },
  'day-trade': { name: 'Day Trade', image: 'course-daytrade-neon.png' },
  eletricista: { name: 'Eletricista Predial e Industrial', image: 'course-eletricista-neon.png' },
  soldador: { name: 'Soldador Profissional', image: 'course-soldador-neon.png' },
  'seguranca-nr35': { name: 'Segurança do Trabalho e NR-35', image: 'course-seguranca-nr35-neon.png' },
};

const params = new URLSearchParams(location.search);
const course = courses[params.get('curso')] || courses.empilhadeira;

document.querySelector('#courseName').textContent = course.name;
document.querySelector('#courseImage').src = `../assets/${course.image}`;
document.querySelector('#courseNote').textContent = course.open
  ? 'Acesso liberado após o cadastro.'
  : 'Crie sua conta para ser avisado quando as matrículas abrirem.';

/* Abas */

const tabs = [...document.querySelectorAll('[role="tab"]')];

function selectTab(tab) {
  tabs.forEach((t) => {
    const active = t === tab;
    t.setAttribute('aria-selected', String(active));
    document.getElementById(t.getAttribute('aria-controls')).hidden = !active;
  });
}

tabs.forEach((tab) => tab.addEventListener('click', () => selectTab(tab)));
if (params.get('acao') === 'cadastro') selectTab(tabs[1]);

// Vindo do checkout, reaproveita os dados já informados.
const fromCheckout = store.read();
if (fromCheckout.compraEm && fromCheckout.aluno) {
  const form = document.querySelector('#form-cadastro');
  form.nome.value = fromCheckout.aluno.nome || '';
  form.email.value = fromCheckout.aluno.email || '';
  form.cpf.value = fromCheckout.aluno.cpf || '';
  form.querySelector('h2').textContent = 'Crie sua senha de acesso';
  form.querySelector('h2 + p').textContent = 'Pagamento confirmado. Defina uma senha para entrar no painel.';
}

/* Máscaras */

const masks = {
  cpf: (d) => d.slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'),
  tel: (d) => d.slice(0, 11).replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d{1,4})$/, '$1-$2'),
};

document.querySelectorAll('[data-mask]').forEach((input) => {
  input.addEventListener('input', () => {
    input.value = masks[input.dataset.mask](input.value.replace(/\D/g, ''));
  });
});

document.querySelectorAll('[data-toggle-password]').forEach((button) => {
  button.addEventListener('click', () => {
    const input = button.previousElementSibling;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? 'Ocultar' : 'Mostrar';
    button.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
  });
});

document.querySelector('[data-fill-demo]').addEventListener('click', () => {
  const form = document.querySelector('#form-login');
  form.email.value = 'aluno@siesp.com';
  form.senha.value = '123456';
  toast('Dados demo preenchidos.');
});

/* Validação e envio */

function validate(form) {
  let ok = true;
  form.querySelectorAll('input[required]').forEach((input) => {
    const field = input.closest('.field');
    const valid = input.type === 'checkbox' ? input.checked : input.checkValidity();
    field?.classList.toggle('has-error', !valid);
    if (!valid) ok = false;
  });
  if (!ok) {
    form.querySelector('.has-error input, input[type="checkbox"]:invalid')?.focus();
  }
  return ok;
}

function enter(form, aluno) {
  if (!validate(form)) {
    toast('Confira os campos destacados.');
    return;
  }
  store.write({ aluno });
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  button.textContent = 'Entrando…';
  setTimeout(() => (location.href = 'aluno.html'), 500);
}

document.querySelector('#form-login').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const saved = store.read().aluno;
  const email = form.email.value.trim();
  enter(form, saved?.email === email ? saved : { nome: 'Maria Souza', email });
});

document.querySelector('#form-cadastro').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  enter(form, {
    nome: form.nome.value.trim(),
    email: form.email.value.trim(),
    cpf: form.cpf.value,
    telefone: form.telefone.value,
  });
});
