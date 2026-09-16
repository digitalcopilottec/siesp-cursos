// Certificado e carteirinha: montados com os dados do aluno e liberados só
// quando as aulas estão concluídas e a prova foi aprovada.
import { courseStatus, store, toast, alunoFoto, NOTA_MINIMA, TOTAL_AULAS } from '../app.js?v=40';

function validationCode(email) {
  let hash = 0;
  for (const ch of `${email}|empilhadeira`) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const hex = hash.toString(16).toUpperCase().padStart(8, '0');
  return `SIESP-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

const escapeHTML = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function certificateHTML(status) {
  const s = store.read();
  const issued = s.emitidoEm ? new Date(s.emitidoEm) : new Date();
  return `
    <div class="certificate print-area">
            <div class="cert-frame">
              <img class="cert-watermark" src="../assets/brand/siesp-emblema.png" alt="">
              <span class="cert-corner tl"></span><span class="cert-corner tr"></span><span class="cert-corner bl"></span><span class="cert-corner br"></span>
              <div class="cert-code"><svg class="cert-qr" viewBox="0 0 21 21" aria-hidden="true"><path d="M10 0h1v1h-1z M12 0h1v1h-1z M10 1h1v1h-1z M11 2h1v1h-1z M9 3h1v1h-1z M10 3h1v1h-1z M11 3h1v1h-1z M8 4h1v1h-1z M10 4h1v1h-1z M10 5h1v1h-1z M12 5h1v1h-1z M8 6h1v1h-1z M10 6h1v1h-1z M9 7h1v1h-1z M12 7h1v1h-1z M2 8h1v1h-1z M3 8h1v1h-1z M5 8h1v1h-1z M6 8h1v1h-1z M7 8h1v1h-1z M8 8h1v1h-1z M10 8h1v1h-1z M13 8h1v1h-1z M17 8h1v1h-1z M18 8h1v1h-1z M19 8h1v1h-1z M20 8h1v1h-1z M1 9h1v1h-1z M2 9h1v1h-1z M3 9h1v1h-1z M5 9h1v1h-1z M6 9h1v1h-1z M8 9h1v1h-1z M10 9h1v1h-1z M11 9h1v1h-1z M12 9h1v1h-1z M13 9h1v1h-1z M16 9h1v1h-1z M1 10h1v1h-1z M5 10h1v1h-1z M8 10h1v1h-1z M9 10h1v1h-1z M10 10h1v1h-1z M11 10h1v1h-1z M15 10h1v1h-1z M16 10h1v1h-1z M1 11h1v1h-1z M6 11h1v1h-1z M7 11h1v1h-1z M8 11h1v1h-1z M9 11h1v1h-1z M10 11h1v1h-1z M11 11h1v1h-1z M13 11h1v1h-1z M14 11h1v1h-1z M15 11h1v1h-1z M16 11h1v1h-1z M20 11h1v1h-1z M11 12h1v1h-1z M12 12h1v1h-1z M18 12h1v1h-1z M19 12h1v1h-1z M13 13h1v1h-1z M16 13h1v1h-1z M17 13h1v1h-1z M19 13h1v1h-1z M8 14h1v1h-1z M9 14h1v1h-1z M10 14h1v1h-1z M11 14h1v1h-1z M15 14h1v1h-1z M16 14h1v1h-1z M17 14h1v1h-1z M20 14h1v1h-1z M8 15h1v1h-1z M9 15h1v1h-1z M10 15h1v1h-1z M11 15h1v1h-1z M12 15h1v1h-1z M14 15h1v1h-1z M20 15h1v1h-1z M8 16h1v1h-1z M10 16h1v1h-1z M11 16h1v1h-1z M12 16h1v1h-1z M18 16h1v1h-1z M19 16h1v1h-1z M20 16h1v1h-1z M9 17h1v1h-1z M10 17h1v1h-1z M12 17h1v1h-1z M13 17h1v1h-1z M14 17h1v1h-1z M15 17h1v1h-1z M18 17h1v1h-1z M20 17h1v1h-1z M8 18h1v1h-1z M11 18h1v1h-1z M12 18h1v1h-1z M16 18h1v1h-1z M17 18h1v1h-1z M19 18h1v1h-1z M20 18h1v1h-1z M8 19h1v1h-1z M10 19h1v1h-1z M13 19h1v1h-1z M14 19h1v1h-1z M15 19h1v1h-1z M16 19h1v1h-1z M18 19h1v1h-1z M19 19h1v1h-1z M11 20h1v1h-1z M15 20h1v1h-1z M18 20h1v1h-1z M19 20h1v1h-1z"/><path d="M0 0h7v7h-7z M1 1v5h5v-5z" fill-rule="evenodd"/><rect x="2" y="2" width="3" height="3"/><path d="M14 0h7v7h-7z M15 1v5h5v-5z" fill-rule="evenodd"/><rect x="16" y="2" width="3" height="3"/><path d="M0 14h7v7h-7z M1 15v5h5v-5z" fill-rule="evenodd"/><rect x="2" y="16" width="3" height="3"/></svg><span>Validação<b>${validationCode(status.aluno.email)}</b></span></div>
              <header class="cert-head">
                <img src="../assets/brand/siesp-emblema.png" alt="">
                <span><strong>SIESP Cursos</strong><small>Sistema Integrado de Ensino e Suporte Profissional</small></span>
              </header>
              <div class="cert-title"><span>Certificado</span><em>de Conclusão</em></div>
              <p class="cert-intro">Certificamos que</p>
              <p class="cert-name">${escapeHTML(status.aluno.nome)}</p>
              <p class="cert-text">concluiu com êxito o curso livre de <strong>Operador de Empilhadeira</strong>, com conteúdo programático baseado na Norma Regulamentadora NR-11.</p>
              <dl class="cert-meta">
                <div><dt>Carga horária</dt><dd>40 horas</dd></div>
                <div><dt>Conclusão</dt><dd>${issued.toLocaleDateString('pt-BR')}</dd></div>
                <div><dt>Aproveitamento</dt><dd>${status.score !== null ? `${status.score}%` : '—'}</dd></div>
              </dl>
              <footer class="cert-foot">
                <div class="cert-sign"><svg class="cert-signature" viewBox="0 0 120 34" aria-hidden="true"><path d="M4 26c10-14 18-20 22-16s-8 16-2 14 12-18 18-16-4 14 2 13 8-10 14-9 2 8 8 7 10-6 16-5 10 3 34-4"/></svg><i></i><span>Direção de Ensino</span></div>
                <div class="cert-seal" aria-hidden="true"><span><small>SIESP</small>NR-11<small>Qualificado</small></span></div>
                <div class="cert-sign"><svg class="cert-signature" viewBox="0 0 120 34" aria-hidden="true"><path d="M6 22c6-6 14-14 20-10s-10 14-4 13 16-16 24-14-6 12 0 12 14-12 20-10-4 9 4 8 22-8 40-10"/></svg><i></i><span>Coordenação Pedagógica</span></div>
              </footer>
            </div>
          </div>`;
}

export function walletHTML(status) {
  const s = store.read();
  const issued = s.emitidoEm ? new Date(s.emitidoEm) : new Date();
  const valid = new Date(issued);
  valid.setFullYear(valid.getFullYear() + 1);
  const code = validationCode(status.aluno.email);
  return `
    <div class="wallet print-area">
      <img class="wallet-watermark" src="../assets/brand/siesp-emblema.png" alt="">
      <div class="wallet-top">
        <span class="wallet-brand"><img src="../assets/brand/siesp-emblema.png" alt=""><span>SIESP<small>Carteirinha profissional</small></span></span>
        <span class="wallet-chip" aria-hidden="true"></span>
      </div>
      <div class="wallet-main">
        <div class="wallet-photo"><img src="${alunoFoto(status.aluno)}" alt=""></div>
        <dl class="wallet-fields">
          <div class="full"><dt>Nome</dt><dd>${escapeHTML(status.aluno.nome)}</dd></div>
          <div class="full"><dt>Qualificação</dt><dd>Operador de Empilhadeira</dd></div>
          <div><dt>Registro</dt><dd>${code.slice(0, 10)}</dd></div>
          <div><dt>Validade</dt><dd>${valid.toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' })}</dd></div>
        </dl>
      </div>
      <div class="wallet-bottom">
        <span class="wallet-status">${status.unlocked ? 'Qualificado · NR-11' : 'Em formação'}</span>
        <svg class="wallet-qr" viewBox="0 0 21 21" aria-hidden="true"><path d="M10 0h1v1h-1z M12 0h1v1h-1z M10 1h1v1h-1z M11 2h1v1h-1z M9 3h1v1h-1z M10 3h1v1h-1z M11 3h1v1h-1z M8 4h1v1h-1z M10 4h1v1h-1z M10 5h1v1h-1z M12 5h1v1h-1z M8 6h1v1h-1z M10 6h1v1h-1z M9 7h1v1h-1z M12 7h1v1h-1z M2 8h1v1h-1z M3 8h1v1h-1z M5 8h1v1h-1z M6 8h1v1h-1z M7 8h1v1h-1z M8 8h1v1h-1z M10 8h1v1h-1z M13 8h1v1h-1z M17 8h1v1h-1z M18 8h1v1h-1z M19 8h1v1h-1z M20 8h1v1h-1z M1 9h1v1h-1z M2 9h1v1h-1z M3 9h1v1h-1z M5 9h1v1h-1z M6 9h1v1h-1z M8 9h1v1h-1z M10 9h1v1h-1z M11 9h1v1h-1z M12 9h1v1h-1z M13 9h1v1h-1z M16 9h1v1h-1z M1 10h1v1h-1z M5 10h1v1h-1z M8 10h1v1h-1z M9 10h1v1h-1z M10 10h1v1h-1z M11 10h1v1h-1z M15 10h1v1h-1z M16 10h1v1h-1z M1 11h1v1h-1z M6 11h1v1h-1z M7 11h1v1h-1z M8 11h1v1h-1z M9 11h1v1h-1z M10 11h1v1h-1z M11 11h1v1h-1z M13 11h1v1h-1z M14 11h1v1h-1z M15 11h1v1h-1z M16 11h1v1h-1z M20 11h1v1h-1z M11 12h1v1h-1z M12 12h1v1h-1z M18 12h1v1h-1z M19 12h1v1h-1z M13 13h1v1h-1z M16 13h1v1h-1z M17 13h1v1h-1z M19 13h1v1h-1z M8 14h1v1h-1z M9 14h1v1h-1z M10 14h1v1h-1z M11 14h1v1h-1z M15 14h1v1h-1z M16 14h1v1h-1z M17 14h1v1h-1z M20 14h1v1h-1z M8 15h1v1h-1z M9 15h1v1h-1z M10 15h1v1h-1z M11 15h1v1h-1z M12 15h1v1h-1z M14 15h1v1h-1z M20 15h1v1h-1z M8 16h1v1h-1z M10 16h1v1h-1z M11 16h1v1h-1z M12 16h1v1h-1z M18 16h1v1h-1z M19 16h1v1h-1z M20 16h1v1h-1z M9 17h1v1h-1z M10 17h1v1h-1z M12 17h1v1h-1z M13 17h1v1h-1z M14 17h1v1h-1z M15 17h1v1h-1z M18 17h1v1h-1z M20 17h1v1h-1z M8 18h1v1h-1z M11 18h1v1h-1z M12 18h1v1h-1z M16 18h1v1h-1z M17 18h1v1h-1z M19 18h1v1h-1z M20 18h1v1h-1z M8 19h1v1h-1z M10 19h1v1h-1z M13 19h1v1h-1z M14 19h1v1h-1z M15 19h1v1h-1z M16 19h1v1h-1z M18 19h1v1h-1z M19 19h1v1h-1z M11 20h1v1h-1z M15 20h1v1h-1z M18 20h1v1h-1z M19 20h1v1h-1z"/><path d="M0 0h7v7h-7z M1 1v5h5v-5z" fill-rule="evenodd"/><rect x="2" y="2" width="3" height="3"/><path d="M14 0h7v7h-7z M15 1v5h5v-5z" fill-rule="evenodd"/><rect x="16" y="2" width="3" height="3"/><path d="M0 14h7v7h-7z M1 15v5h5v-5z" fill-rule="evenodd"/><rect x="2" y="16" width="3" height="3"/></svg>
      </div>
    </div>`;
}

function lockReason(status) {
  if (status.done < TOTAL_AULAS) return `Conclua as aulas (${status.done} de ${TOTAL_AULAS}) e a prova final.`;
  if (status.score === null) return `Faça a prova final. Nota mínima: ${NOTA_MINIMA}%.`;
  return `Sua nota foi ${status.score}%. Refaça a prova para atingir ${NOTA_MINIMA}%.`;
}

let modal;

function openModal(kind) {
  const status = courseStatus();
  if (!status.unlocked) {
    toast(lockReason(status));
    return;
  }
  if (!store.read().emitidoEm) store.write({ emitidoEm: new Date().toISOString() });

  if (!modal) {
    modal = document.createElement('dialog');
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="modal-head"><strong data-title></strong><button class="icon-btn" type="button" data-close aria-label="Fechar">✕</button></div>
      <div class="modal-body" data-body></div>
      <div class="modal-foot">
        <button class="btn btn-sm" type="button" data-close>Fechar</button>
        <button class="btn btn-gold btn-sm" type="button" data-print>Imprimir ou salvar PDF</button>
      </div>`;
    document.body.append(modal);
    modal.addEventListener('click', (event) => {
      if (event.target === modal || event.target.closest('[data-close]')) modal.close();
      if (event.target.closest('[data-print]')) window.print();
    });
  }
  modal.querySelector('[data-title]').textContent = kind === 'certificado' ? 'Certificado de conclusão' : 'Carteirinha profissional';
  const body = modal.querySelector('[data-body]');
  body.innerHTML = kind === 'certificado' ? certificateHTML(status) : `<div style="max-width:440px;margin:auto">${walletHTML(status)}</div>`;
  modal.showModal();
}

// Preenche os blocos [data-doc="certificado|carteirinha"] e liga os botões.
export function mountDocuments(root = document) {
  const status = courseStatus();
  root.querySelectorAll('[data-doc]').forEach((slot) => {
    const kind = slot.dataset.doc;
    slot.innerHTML = kind === 'certificado' ? certificateHTML(status) : walletHTML(status);
    slot.querySelector('.print-area')?.classList.remove('print-area');
    slot.parentElement.querySelector('.lock')?.remove();
    if (!status.unlocked) {
      slot.firstElementChild.classList.add('is-locked-doc');
      const lock = document.createElement('div');
      lock.className = 'lock';
      lock.innerHTML = `<span aria-hidden="true">🔒</span>Bloqueado<small>${lockReason(status)}</small>`;
      slot.parentElement.append(lock);
    }
  });
  root.querySelectorAll('[data-open-doc]').forEach((button) => {
    button.classList.toggle('is-disabled', !status.unlocked);
    button.onclick = () => openModal(button.dataset.openDoc);
  });
}
