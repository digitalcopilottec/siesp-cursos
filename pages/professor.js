/* SIESP - Espaco do Professor */
(function () {
  const S = window.SIESP;
  const user = S.guard('professor');
  if (!user) return;

  const $ = function (sel, root) { return (root || document).querySelector(sel); };
  const $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  const TYPE_LABEL = { video: 'Videoaula', pdf: 'PDF', apostila: 'Apostila' };

  function initials(name) {
    return name.split(/\s+/).slice(0, 2).map(function (p) { return p[0]; }).join('').toUpperCase();
  }
  function myCourses() {
    if (user.courseId) {
      const c = S.COURSES.find(function (x) { return x.id === user.courseId; });
      return c ? [c] : S.COURSES.slice(0, 1);
    }
    return S.COURSES;
  }
  function metricCard(label, value, sub) {
    return '<article class="metric"><span>' + label + '</span><strong>' + value + '</strong><small>' + (sub || '') + '</small></article>';
  }

  // ---- Header + navegacao ----
  $('[data-user-name]').textContent = user.name;
  $('[data-user-email]').textContent = user.email;
  $('[data-user-initials]').textContent = initials(user.name);
  $('[data-welcome]').textContent = 'Ola, ' + user.name.replace(/^Prof\.?\s*/i, '');

  function showSection(name) {
    $$('[data-panel]').forEach(function (p) { p.hidden = p.dataset.panel !== name; });
    $$('[data-admin-nav] a').forEach(function (a) { a.classList.toggle('active', a.dataset.section === name); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $$('[data-admin-nav] a').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); showSection(a.dataset.section); });
  });
  $$('[data-goto]').forEach(function (b) {
    b.addEventListener('click', function () { showSection(b.dataset.goto); });
  });
  $('[data-logout]').addEventListener('click', function () {
    S.logout();
    window.location.href = 'painel-login.html';
  });

  const courseSelect = $('[data-course-select]');
  courseSelect.innerHTML = myCourses().map(function (c) {
    return '<option value="' + c.id + '">' + c.name + '</option>';
  }).join('');

  (async function boot() {
    await S.storeReady;
    const store = S.store;
    let materials = [];

    async function reload() {
      const all = await store.listMaterials();
      materials = all.filter(function (m) { return m.addedBy === user.name; });
    }

    function renderOverview() {
      const m = materials;
      const videos = m.filter(function (x) { return x.type === 'video'; }).length;
      const docs = m.filter(function (x) { return x.type !== 'video'; }).length;
      $('[data-prof-metrics]').innerHTML =
        metricCard('Materiais', String(m.length), 'publicados por voce') +
        metricCard('Videoaulas', String(videos), 'em video') +
        metricCard('Documentos', String(docs), 'PDF / apostila') +
        metricCard('Cursos', String(myCourses().length), 'sob sua gestao');

      $('[data-prof-courses]').innerHTML = '<div class="admin-mini-list">' +
        myCourses().map(function (c) {
          const count = m.filter(function (x) { return x.courseId === c.id; }).length;
          return '<div class="admin-mini-row"><div><strong>' + c.name + '</strong><span>' + count + ' material(is) publicado(s)</span></div><button class="admin-mini-btn" data-goto-course="enviar">Adicionar</button></div>';
        }).join('') + '</div>';
      $$('[data-goto-course]').forEach(function (b) {
        b.addEventListener('click', function () { showSection('enviar'); });
      });
    }

    function renderMaterials() {
      const m = materials;
      $('[data-mat-count]').textContent = m.length + ' itens';
      $('[data-mat-list]').innerHTML = '<div class="admin-material-list">' +
        (m.length ? m.slice().reverse().map(function (x) {
          const url = store.materialUrl(x);
          const action = url ? '<a class="admin-mini-btn" href="' + url + '" target="_blank" rel="noopener">Abrir</a>' : '<span class="admin-muted">enviado</span>';
          return '<div class="admin-material-row"><span class="tag tag--type tag--' + x.type + '">' + (TYPE_LABEL[x.type] || x.type) + '</span><div class="admin-material-main"><strong>' + x.title + '</strong><span>' + S.courseName(x.courseId) + ' &middot; ' + x.fileName + (x.sizeLabel ? ' &middot; ' + x.sizeLabel : '') + '</span></div><div class="admin-material-meta"><span>' + x.date + '</span>' + action + '<button class="admin-mini-btn admin-mini-btn--bad" data-del-mat="' + x.id + '">Excluir</button></div></div>';
        }).join('') : '<p class="admin-empty">Voce ainda nao publicou materiais. Va em <strong>Enviar material</strong>.</p>') + '</div>';

      $$('[data-del-mat]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          btn.disabled = true;
          await store.removeMaterial(btn.dataset.delMat);
          S.toast('Material excluido.');
          await reload();
          renderOverview();
          renderMaterials();
        });
      });
    }

    // ---- Upload ----
    const form = $('[data-upload-form]');
    const fileInput = form.querySelector('input[type="file"]');
    const dropzone = $('[data-dropzone]');
    const preview = $('[data-preview]');
    let currentFile = null;
    const ACCEPT = { video: 'video/*', pdf: 'application/pdf', apostila: 'application/pdf' };

    function currentType() {
      const checked = form.querySelector('input[name="type"]:checked');
      return checked ? checked.value : 'video';
    }
    function syncAccept() { fileInput.setAttribute('accept', ACCEPT[currentType()]); }

    $$('.admin-type input').forEach(function (radio) {
      radio.addEventListener('change', function () {
        $$('.admin-type').forEach(function (l) { l.classList.toggle('active', l.contains(radio) && radio.checked); });
        syncAccept();
      });
    });
    syncAccept();

    function showPreview(file) {
      const url = URL.createObjectURL(file);
      let inner = '';
      if (file.type.indexOf('video') === 0) inner = '<video src="' + url + '" controls></video>';
      else if (file.type === 'application/pdf') inner = '<embed src="' + url + '" type="application/pdf">';
      else inner = '<div class="admin-preview-file">Arquivo selecionado (sem pre-visualizacao)</div>';
      preview.innerHTML = '<span class="admin-preview-label">Pre-visualizacao</span>' + inner;
      preview.hidden = false;
    }
    function setFile(file) {
      if (!file) return;
      currentFile = file;
      $('[data-dz-title]').textContent = file.name;
      $('[data-dz-sub]').textContent = S.formatSize(file.size) + ' selecionado';
      dropzone.classList.add('has-file');
      showPreview(file);
    }

    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files[0]) setFile(fileInput.files[0]);
    });
    dropzone.addEventListener('dragover', function (e) { e.preventDefault(); dropzone.classList.add('drag'); });
    dropzone.addEventListener('dragleave', function () { dropzone.classList.remove('drag'); });
    dropzone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropzone.classList.remove('drag');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
    });

    function resetForm() {
      form.reset();
      currentFile = null;
      dropzone.classList.remove('has-file');
      $('[data-dz-title]').textContent = 'Selecionar arquivo';
      $('[data-dz-sub]').textContent = 'Clique para escolher video, PDF ou apostila';
      preview.hidden = true;
      preview.innerHTML = '';
      $$('.admin-type').forEach(function (l, i) { l.classList.toggle('active', i === 0); });
      form.querySelector('input[name="type"][value="video"]').checked = true;
      syncAccept();
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!currentFile) { S.toast('Selecione um arquivo para publicar.'); return; }
      const submitBtn = form.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      submitBtn.textContent = store.mode === 'supabase' ? 'Enviando arquivo...' : 'Publicando...';
      const record = {
        id: S.uid('m'),
        courseId: courseSelect.value,
        type: currentType(),
        title: form.title.value.trim(),
        fileName: currentFile.name,
        sizeLabel: S.formatSize(currentFile.size),
        addedBy: user.name,
        date: S.today()
      };
      try {
        await store.addMaterial(record, currentFile);
        resetForm();
        S.toast('Material publicado: ' + record.title);
        await reload();
        renderOverview();
        renderMaterials();
        showSection('materiais');
      } catch (err) {
        console.error(err);
        S.toast('Falha ao publicar o material.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Publicar material';
      }
    });

    await reload();
    renderOverview();
    renderMaterials();
  })();
})();
