/* SIESP - Painel do Administrador */
(function () {
  const S = window.SIESP;
  const user = S.guard('admin');
  if (!user) return;

  const $ = function (sel, root) { return (root || document).querySelector(sel); };
  const $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function initials(name) {
    return name.split(/\s+/).slice(0, 2).map(function (p) { return p[0]; }).join('').toUpperCase();
  }

  function statusTag(status) {
    const map = {
      'Aprovado': 'ok', 'Resolvido': 'ok',
      'Pendente': 'warn', 'Em atendimento': 'warn', 'Aberto': 'warn',
      'Estornado': 'bad'
    };
    return '<span class="tag tag--' + (map[status] || 'muted') + '">' + status + '</span>';
  }

  // ---- Header user ----
  $('[data-user-name]').textContent = user.name;
  $('[data-user-email]').textContent = user.email;
  $('[data-user-initials]').textContent = initials(user.name);

  // ---- Navegacao entre secoes ----
  function showSection(name) {
    $$('[data-panel]').forEach(function (p) { p.hidden = p.dataset.panel !== name; });
    $$('[data-admin-nav] a').forEach(function (a) { a.classList.toggle('active', a.dataset.section === name); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $$('[data-admin-nav] a').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); showSection(a.dataset.section); });
  });

  $('[data-logout]').addEventListener('click', function () {
    S.logout();
    window.location.href = 'painel-login.html';
  });

  // ---- Dados ----
  function sales() { return S.read(S.KEYS.sales, []); }
  function tickets() { return S.read(S.KEYS.tickets, []); }
  function users() { return S.read(S.KEYS.users, []); }
  function materials() { return S.read(S.KEYS.materials, []); }

  function metricCard(label, value, sub) {
    return '<article class="metric"><span>' + label + '</span><strong>' + value + '</strong><small>' + (sub || '') + '</small></article>';
  }

  function rowsTable(headers, rows) {
    const head = '<thead><tr>' + headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead>';
    const body = '<tbody>' + (rows.length ? rows.join('') : '<tr><td colspan="' + headers.length + '" class="admin-empty">Sem registros.</td></tr>') + '</tbody>';
    return head + body;
  }

  // ---- Render: Visao geral ----
  function renderOverview() {
    const s = sales();
    const aprovadas = s.filter(function (x) { return x.status === 'Aprovado'; });
    const receita = aprovadas.reduce(function (acc, x) { return acc + x.value; }, 0);
    const alunos = new Set(s.map(function (x) { return x.aluno; })).size;
    const abertos = tickets().filter(function (t) { return t.status !== 'Resolvido'; }).length;

    $('[data-overview-metrics]').innerHTML =
      metricCard('Receita aprovada', S.brl(receita), aprovadas.length + ' vendas') +
      metricCard('Vendas totais', String(s.length), 'todas as transacoes') +
      metricCard('Alunos', String(alunos), 'clientes unicos') +
      metricCard('Suporte', String(abertos), 'chamados abertos');

    $('[data-overview-sales]').innerHTML = '<div class="admin-mini-list">' +
      s.slice(0, 5).map(function (x) {
        return '<div class="admin-mini-row"><div><strong>' + x.aluno + '</strong><span>' + S.courseName(x.courseId) + '</span></div><div class="admin-mini-right"><strong>' + S.brl(x.value) + '</strong>' + statusTag(x.status) + '</div></div>';
      }).join('') + '</div>';

    const ab = tickets().filter(function (t) { return t.status !== 'Resolvido'; });
    $('[data-overview-tickets]').innerHTML = '<div class="admin-mini-list">' +
      (ab.length ? ab.map(function (t) {
        return '<div class="admin-mini-row"><div><strong>' + t.aluno + '</strong><span>' + t.assunto + '</span></div>' + statusTag(t.status) + '</div>';
      }).join('') : '<p class="admin-empty">Nenhum chamado em aberto.</p>') + '</div>';
  }

  // ---- Render: Vendas ----
  function renderVendas() {
    const s = sales();
    const aprovadas = s.filter(function (x) { return x.status === 'Aprovado'; });
    const receita = aprovadas.reduce(function (a, x) { return a + x.value; }, 0);
    const pendente = s.filter(function (x) { return x.status === 'Pendente'; }).reduce(function (a, x) { return a + x.value; }, 0);
    const ticket = aprovadas.length ? receita / aprovadas.length : 0;

    $('[data-vendas-metrics]').innerHTML =
      metricCard('Receita', S.brl(receita), 'aprovada') +
      metricCard('Pendente', S.brl(pendente), 'a confirmar') +
      metricCard('Ticket medio', S.brl(ticket), 'por venda') +
      metricCard('Transacoes', String(s.length), 'no periodo');

    $('[data-vendas-count]').textContent = s.length + ' registros';
    const rows = s.map(function (x) {
      return '<tr><td>' + x.date + '</td><td>' + x.aluno + '</td><td>' + S.courseName(x.courseId) + '</td><td>' + x.method + '</td><td>' + S.brl(x.value) + '</td><td>' + statusTag(x.status) + '</td></tr>';
    });
    $('[data-vendas-table]').innerHTML = rowsTable(['Data', 'Aluno', 'Curso', 'Pagamento', 'Valor', 'Status'], rows);
  }

  // ---- Render: Financeiro ----
  function renderFinanceiro() {
    const s = sales();
    const byStatus = {};
    s.forEach(function (x) { byStatus[x.status] = (byStatus[x.status] || 0) + x.value; });
    const receita = byStatus['Aprovado'] || 0;
    const estorno = byStatus['Estornado'] || 0;
    const pendente = byStatus['Pendente'] || 0;

    $('[data-fin-metrics]').innerHTML =
      metricCard('Entradas', S.brl(receita), 'aprovado') +
      metricCard('Pendente', S.brl(pendente), 'aguardando') +
      metricCard('Estornos', S.brl(estorno), 'saidas') +
      metricCard('Saldo liquido', S.brl(receita - estorno), 'entradas - estornos');

    const byCourse = {};
    s.filter(function (x) { return x.status === 'Aprovado'; }).forEach(function (x) {
      byCourse[x.courseId] = (byCourse[x.courseId] || 0) + x.value;
    });
    const maxCourse = Math.max.apply(null, Object.values(byCourse).concat([1]));
    $('[data-fin-by-course]').innerHTML = '<div class="admin-bars">' +
      Object.keys(byCourse).sort(function (a, b) { return byCourse[b] - byCourse[a]; }).map(function (id) {
        const pct = Math.round((byCourse[id] / maxCourse) * 100);
        return '<div class="admin-bar"><div class="admin-bar-top"><span>' + S.courseName(id) + '</span><strong>' + S.brl(byCourse[id]) + '</strong></div><div class="admin-bar-track"><span style="width:' + pct + '%"></span></div></div>';
      }).join('') + '</div>';

    $('[data-fin-by-status]').innerHTML = '<div class="admin-mini-list">' +
      Object.keys(byStatus).map(function (st) {
        return '<div class="admin-mini-row"><div>' + statusTag(st) + '</div><strong>' + S.brl(byStatus[st]) + '</strong></div>';
      }).join('') + '</div>';
  }

  // ---- Render: Suporte ----
  const STATUS_FLOW = ['Aberto', 'Em atendimento', 'Resolvido'];
  function renderSuporte() {
    const t = tickets();
    const abertos = t.filter(function (x) { return x.status === 'Aberto'; }).length;
    const andamento = t.filter(function (x) { return x.status === 'Em atendimento'; }).length;
    const resolvidos = t.filter(function (x) { return x.status === 'Resolvido'; }).length;

    $('[data-suporte-metrics]').innerHTML =
      metricCard('Abertos', String(abertos), 'aguardando') +
      metricCard('Em atendimento', String(andamento), 'em andamento') +
      metricCard('Resolvidos', String(resolvidos), 'concluidos') +
      metricCard('Total', String(t.length), 'chamados');

    $('[data-suporte-count]').textContent = t.length + ' chamados';
    const rows = t.map(function (x) {
      return '<tr><td>' + x.date + '</td><td>' + x.aluno + '</td><td>' + x.assunto + '</td><td><span class="tag tag--' + (x.prioridade === 'Alta' ? 'bad' : x.prioridade === 'Media' ? 'warn' : 'muted') + '">' + x.prioridade + '</span></td><td>' + statusTag(x.status) + '</td><td><button class="admin-mini-btn" data-advance="' + x.id + '"' + (x.status === 'Resolvido' ? ' disabled' : '') + '>' + (x.status === 'Resolvido' ? 'Concluido' : 'Avancar') + '</button></td></tr>';
    });
    $('[data-suporte-table]').innerHTML = rowsTable(['Data', 'Aluno', 'Assunto', 'Prioridade', 'Status', 'Acao'], rows);

    $$('[data-advance]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const all = tickets();
        const item = all.find(function (x) { return x.id === btn.dataset.advance; });
        if (!item) return;
        const idx = STATUS_FLOW.indexOf(item.status);
        item.status = STATUS_FLOW[Math.min(idx + 1, STATUS_FLOW.length - 1)];
        S.write(S.KEYS.tickets, all);
        S.toast('Chamado atualizado para: ' + item.status);
        renderSuporte();
        renderOverview();
      });
    });
  }

  // ---- Render: Usuarios ----
  function fillCourseSelect(sel) {
    sel.innerHTML = S.COURSES.map(function (c) { return '<option value="' + c.id + '">' + c.name + '</option>'; }).join('');
  }

  function renderUsuarios() {
    const u = users();
    $('[data-users-count]').textContent = u.length + ' usuarios';
    const rows = u.map(function (x) {
      const roleTag = '<span class="tag tag--' + (x.role === 'admin' ? 'ok' : 'muted') + '">' + (x.role === 'admin' ? 'Admin' : 'Professor') + '</span>';
      const canDelete = x.role === 'professor';
      return '<tr><td>' + x.name + '</td><td>' + x.email + '</td><td>' + roleTag + '</td><td>' + (x.courseId ? S.courseName(x.courseId) : '-') + '</td><td>' + (canDelete ? '<button class="admin-mini-btn admin-mini-btn--bad" data-del-user="' + x.id + '">Remover</button>' : '<span class="admin-muted">-</span>') + '</td></tr>';
    });
    $('[data-users-table]').innerHTML = rowsTable(['Nome', 'E-mail', 'Papel', 'Curso', 'Acao'], rows);

    $$('[data-del-user]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const next = users().filter(function (x) { return x.id !== btn.dataset.delUser; });
        S.write(S.KEYS.users, next);
        S.toast('Acesso removido.');
        renderUsuarios();
      });
    });
  }

  fillCourseSelect($('[data-course-select]'));
  $('[data-new-prof-form]').addEventListener('submit', function (e) {
    e.preventDefault();
    const form = e.target;
    const name = form.name.value.trim();
    const email = form.email.value.trim().toLowerCase();
    const password = form.password.value;
    const courseId = form.courseId.value;
    const all = users();
    if (all.some(function (x) { return x.email.toLowerCase() === email; })) {
      S.toast('Ja existe um usuario com esse e-mail.');
      return;
    }
    all.push({ id: S.uid('u'), name: name, email: email, password: password, role: 'professor', courseId: courseId, active: true });
    S.write(S.KEYS.users, all);
    form.reset();
    fillCourseSelect($('[data-course-select]'));
    S.toast('Login de professor criado: ' + email);
    renderUsuarios();
  });

  // ---- Render: Materiais ----
  const TYPE_LABEL = { video: 'Videoaula', pdf: 'PDF', apostila: 'Apostila' };
  function renderMateriais() {
    const m = materials();
    const videos = m.filter(function (x) { return x.type === 'video'; }).length;
    const pdfs = m.filter(function (x) { return x.type === 'pdf' || x.type === 'apostila'; }).length;
    const cursos = new Set(m.map(function (x) { return x.courseId; })).size;

    $('[data-mat-metrics]').innerHTML =
      metricCard('Materiais', String(m.length), 'publicados') +
      metricCard('Videoaulas', String(videos), 'em video') +
      metricCard('Documentos', String(pdfs), 'PDF / apostila') +
      metricCard('Cursos ativos', String(cursos), 'com conteudo');

    $('[data-mat-count]').textContent = m.length + ' itens';
    $('[data-mat-list]').innerHTML = '<div class="admin-material-list">' +
      (m.length ? m.slice().reverse().map(function (x) {
        return '<div class="admin-material-row"><span class="tag tag--type tag--' + x.type + '">' + (TYPE_LABEL[x.type] || x.type) + '</span><div class="admin-material-main"><strong>' + x.title + '</strong><span>' + S.courseName(x.courseId) + ' &middot; ' + (x.fileName || '') + (x.sizeLabel ? ' &middot; ' + x.sizeLabel : '') + '</span></div><div class="admin-material-meta"><span>' + x.addedBy + '</span><span>' + x.date + '</span></div></div>';
      }).join('') : '<p class="admin-empty">Nenhum material publicado ainda.</p>') + '</div>';
  }

  // ---- Boot ----
  renderOverview();
  renderVendas();
  renderFinanceiro();
  renderSuporte();
  renderUsuarios();
  renderMateriais();
})();
