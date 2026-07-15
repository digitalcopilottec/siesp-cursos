/*
 * SIESP - Nucleo compartilhado dos paineis (Admin / Professor)
 * Demo 100% front-end: dados persistem no localStorage do navegador.
 * Pronto para plugar em um backend depois (basta trocar as funcoes de store).
 */
(function () {
  const KEYS = {
    users: 'siesp:users',
    auth: 'siesp:auth',
    materials: 'siesp:materials',
    sales: 'siesp:sales',
    tickets: 'siesp:tickets'
  };

  const COURSES = [
    { id: 'empilhadeira', name: 'Operador de Empilhadeira', price: 197 },
    { id: 'maquinas', name: 'Maquinas Pesadas', price: 289 },
    { id: 'day-trade', name: 'Day Trade', price: 349 },
    { id: 'eletricista', name: 'Eletricista Predial e Industrial', price: 259 },
    { id: 'soldador', name: 'Soldador Profissional', price: 229 },
    { id: 'seguranca-nr35', name: 'Seguranca do Trabalho e NR-35', price: 179 }
  ];

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn('SIESP: falha ao salvar', key, e);
    }
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9);
  }

  function seed() {
    if (!read(KEYS.users)) {
      write(KEYS.users, [
        { id: uid('u'), name: 'Administrador Master', email: 'admin@siesp.com', password: 'admin123', role: 'admin', active: true },
        { id: uid('u'), name: 'Prof. Carlos Lima', email: 'professor@siesp.com', password: 'prof123', role: 'professor', courseId: 'empilhadeira', active: true }
      ]);
    }
    if (!read(KEYS.sales)) {
      write(KEYS.sales, [
        { id: uid('s'), aluno: 'Maria Souza', courseId: 'empilhadeira', value: 197, status: 'Aprovado', method: 'Pix', date: '2026-07-12' },
        { id: uid('s'), aluno: 'Joao Pereira', courseId: 'seguranca-nr35', value: 179, status: 'Aprovado', method: 'Cartao', date: '2026-07-11' },
        { id: uid('s'), aluno: 'Ana Ribeiro', courseId: 'maquinas', value: 289, status: 'Pendente', method: 'Boleto', date: '2026-07-10' },
        { id: uid('s'), aluno: 'Carlos Nunes', courseId: 'day-trade', value: 349, status: 'Aprovado', method: 'Cartao', date: '2026-07-09' },
        { id: uid('s'), aluno: 'Beatriz Alves', courseId: 'eletricista', value: 259, status: 'Aprovado', method: 'Pix', date: '2026-07-08' },
        { id: uid('s'), aluno: 'Rafael Dias', courseId: 'soldador', value: 229, status: 'Estornado', method: 'Cartao', date: '2026-07-06' }
      ]);
    }
    if (!read(KEYS.tickets)) {
      write(KEYS.tickets, [
        { id: uid('t'), aluno: 'Maria Souza', assunto: 'Nao consigo abrir a videoaula 4', prioridade: 'Alta', status: 'Aberto', date: '2026-07-13' },
        { id: uid('t'), aluno: 'Joao Pereira', assunto: 'Emissao do certificado', prioridade: 'Media', status: 'Em atendimento', date: '2026-07-12' },
        { id: uid('t'), aluno: 'Ana Ribeiro', assunto: 'Troca de curso', prioridade: 'Baixa', status: 'Resolvido', date: '2026-07-10' }
      ]);
    }
    if (!read(KEYS.materials)) {
      write(KEYS.materials, [
        { id: uid('m'), courseId: 'empilhadeira', type: 'video', title: 'Aula 1 - Introducao ao equipamento', fileName: 'aula-01.mp4', sizeLabel: '48 MB', addedBy: 'Prof. Carlos Lima', date: '2026-07-05' },
        { id: uid('m'), courseId: 'empilhadeira', type: 'apostila', title: 'Apostila Operador de Empilhadeira', fileName: 'apostila.pdf', sizeLabel: '3.2 MB', addedBy: 'Prof. Carlos Lima', date: '2026-07-05' }
      ]);
    }
  }

  // ---- Auth ----
  function login(email, password, role) {
    const users = read(KEYS.users, []);
    const user = users.find(function (u) {
      return u.email.toLowerCase() === String(email).toLowerCase() &&
        u.password === password && u.role === role && u.active !== false;
    });
    if (!user) return null;
    const session = { id: user.id, name: user.name, email: user.email, role: user.role, courseId: user.courseId };
    write(KEYS.auth, session);
    return session;
  }

  function currentUser() {
    return read(KEYS.auth, null);
  }

  function logout() {
    localStorage.removeItem(KEYS.auth);
  }

  // Protege uma pagina: exige papel especifico, senao volta ao login.
  function guard(requiredRole) {
    const user = currentUser();
    if (!user || user.role !== requiredRole) {
      window.location.href = 'painel-login.html?acesso=' + requiredRole;
      return null;
    }
    return user;
  }

  // ---- Helpers de dados ----
  function courseName(id) {
    const c = COURSES.find(function (x) { return x.id === id; });
    return c ? c.name : id;
  }

  function brl(value) {
    return 'R$ ' + Number(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  }

  function formatSize(bytes) {
    if (!bytes && bytes !== 0) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let v = bytes;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return v.toFixed(v < 10 && i > 0 ? 1 : 0) + ' ' + units[i];
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function toast(message) {
    let el = document.querySelector('.painel-toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'painel-toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  // Blobs de arquivos enviados ficam em memoria (apenas na sessao) para preview.
  const sessionBlobs = {};

  window.SIESP = {
    KEYS: KEYS,
    COURSES: COURSES,
    read: read,
    write: write,
    uid: uid,
    seed: seed,
    login: login,
    logout: logout,
    guard: guard,
    currentUser: currentUser,
    courseName: courseName,
    brl: brl,
    formatSize: formatSize,
    today: today,
    toast: toast,
    sessionBlobs: sessionBlobs
  };

  seed();
})();
