/*
 * SIESP - Camada de dados (store)
 * Funciona em dois modos, escolhidos automaticamente:
 *   - "local"    -> demo, dados no localStorage do navegador (padrao)
 *   - "supabase" -> backend real, quando pages/config.js define supabaseUrl+key
 *
 * Toda a API e assincrona (retorna Promise), entao os paineis usam await
 * e o mesmo codigo serve para os dois modos.
 *
 * Uso: aguarde SIESP.storeReady antes de chamar SIESP.store.*
 */
(function () {
  const S = window.SIESP;
  const CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const el = document.createElement('script');
      el.src = src;
      el.onload = resolve;
      el.onerror = function () { reject(new Error('Falha ao carregar ' + src)); };
      document.head.appendChild(el);
    });
  }

  // ---------------- Adaptador LOCAL (demo) ----------------
  const local = {
    mode: 'local',
    async login(email, password, role) {
      const u = S.read(S.KEYS.users, []).find(function (x) {
        return x.email.toLowerCase() === String(email).toLowerCase() &&
          x.password === password && x.role === role && x.active !== false;
      });
      return u ? { id: u.id, name: u.name, email: u.email, role: u.role, courseId: u.courseId } : null;
    },
    async listUsers() { return S.read(S.KEYS.users, []); },
    async addUser(u) { const a = S.read(S.KEYS.users, []); a.push(u); S.write(S.KEYS.users, a); return u; },
    async removeUser(id) { S.write(S.KEYS.users, S.read(S.KEYS.users, []).filter(function (x) { return x.id !== id; })); },
    async listSales() { return S.read(S.KEYS.sales, []); },
    async listTickets() { return S.read(S.KEYS.tickets, []); },
    async updateTicket(id, patch) {
      const a = S.read(S.KEYS.tickets, []);
      const t = a.find(function (x) { return x.id === id; });
      if (t) Object.assign(t, patch);
      S.write(S.KEYS.tickets, a);
      return t;
    },
    async listMaterials() { return S.read(S.KEYS.materials, []); },
    async addMaterial(rec, file) {
      if (file) S.sessionBlobs[rec.id] = URL.createObjectURL(file); // preview so nesta sessao
      const a = S.read(S.KEYS.materials, []);
      a.push(rec);
      S.write(S.KEYS.materials, a);
      return rec;
    },
    async removeMaterial(id) { S.write(S.KEYS.materials, S.read(S.KEYS.materials, []).filter(function (x) { return x.id !== id; })); },
    // URL para reproduzir/abrir um material (blob da sessao no modo demo)
    materialUrl(rec) { return S.sessionBlobs[rec.id] || rec.url || ''; }
  };

  // ---------------- Adaptador SUPABASE (backend real) ----------------
  function makeRemote(sb, cfg) {
    const bucket = cfg.bucket || 'materiais';
    return {
      mode: 'supabase',
      async login(email, password, role) {
        // MVP: valida contra a tabela users. Em producao troque por Supabase Auth.
        const r = await sb.from('users').select('*')
          .eq('email', String(email).toLowerCase()).eq('role', role).limit(1);
        const u = r.data && r.data[0];
        if (!u || u.password !== password || u.active === false) return null;
        return { id: u.id, name: u.name, email: u.email, role: u.role, courseId: u.course_id };
      },
      async listUsers() {
        const r = await sb.from('users').select('*').order('name');
        return (r.data || []).map(mapUser);
      },
      async addUser(u) {
        await sb.from('users').insert({
          id: u.id, name: u.name, email: u.email, password: u.password,
          role: u.role, course_id: u.courseId || null, active: true
        });
        return u;
      },
      async removeUser(id) { await sb.from('users').delete().eq('id', id); },
      async listSales() {
        const r = await sb.from('sales').select('*').order('date', { ascending: false });
        return (r.data || []).map(function (s) {
          return { id: s.id, aluno: s.aluno, courseId: s.course_id, value: Number(s.value), status: s.status, method: s.method, date: s.date };
        });
      },
      async listTickets() {
        const r = await sb.from('tickets').select('*').order('date', { ascending: false });
        return (r.data || []).map(function (t) {
          return { id: t.id, aluno: t.aluno, assunto: t.assunto, prioridade: t.prioridade, status: t.status, date: t.date };
        });
      },
      async updateTicket(id, patch) { await sb.from('tickets').update(patch).eq('id', id); return patch; },
      async listMaterials() {
        const r = await sb.from('materials').select('*').order('date', { ascending: false });
        return (r.data || []).map(function (m) {
          return { id: m.id, courseId: m.course_id, type: m.type, title: m.title, fileName: m.file_name, sizeLabel: m.size_label, addedBy: m.added_by, date: m.date, url: m.url };
        });
      },
      async addMaterial(rec, file) {
        let url = rec.url || '';
        if (file) {
          const path = rec.courseId + '/' + rec.id + '-' + file.name.replace(/[^\w.\-]+/g, '_');
          const up = await sb.storage.from(bucket).upload(path, file, { upsert: true });
          if (up.error) throw up.error;
          url = sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
        }
        await sb.from('materials').insert({
          id: rec.id, course_id: rec.courseId, type: rec.type, title: rec.title,
          file_name: rec.fileName, size_label: rec.sizeLabel, added_by: rec.addedBy, date: rec.date, url: url
        });
        rec.url = url;
        return rec;
      },
      async removeMaterial(id) { await sb.from('materials').delete().eq('id', id); },
      materialUrl(rec) { return rec.url || ''; }
    };
  }

  function mapUser(u) {
    return { id: u.id, name: u.name, email: u.email, password: u.password, role: u.role, courseId: u.course_id, active: u.active };
  }

  // ---------------- Inicializacao ----------------
  S.storeReady = (async function () {
    const cfg = window.SIESP_CONFIG;
    if (cfg && cfg.supabaseUrl && cfg.supabaseAnonKey) {
      try {
        if (!window.supabase) await loadScript(CDN);
        const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
        S.store = makeRemote(sb, cfg);
        console.info('SIESP: backend Supabase ativo.');
        return S.store;
      } catch (e) {
        console.warn('SIESP: falha ao iniciar Supabase, usando modo demo.', e);
      }
    }
    S.store = local;
    return S.store;
  })();
})();
