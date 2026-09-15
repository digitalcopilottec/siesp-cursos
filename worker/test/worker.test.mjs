// Testes do Worker sem dependências: node --test worker/test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import worker from '../src/index.js';

const SECRET = 'b3f1a9c2-7b4d-4a8e-9f01-2c6d5b8a4e37';

function memoryKV() {
  const store = new Map();
  return {
    store,
    async get(key, type) {
      const v = store.get(key);
      if (v === undefined) return null;
      return type === 'json' ? JSON.parse(v) : v;
    },
    async put(key, value) {
      store.set(key, value);
    },
  };
}

function env(overrides = {}) {
  return {
    CAKTO_WEBHOOK_SECRET: SECRET,
    ADMIN_TOKEN: 'admin-teste',
    CAKTO_OFERTAS: JSON.stringify({ a8BcHrY: 'empilhadeira' }),
    ALLOWED_ORIGINS: 'http://localhost:8765',
    PEDIDOS: memoryKV(),
    ...overrides,
  };
}

function payload(event = 'purchase_approved', extra = {}) {
  return {
    secret: SECRET,
    event,
    data: {
      id: 'b3df956e-1998-4322-b091-ac0c54f7b4ba',
      refId: '4852F91',
      status: event === 'purchase_approved' ? 'paid' : 'refunded',
      checkoutUrl: 'https://pay.cakto.com.br/a8BcHrY',
      amount: 197.0,
      paymentMethod: 'pix',
      customer: { email: 'Maria@Exemplo.com', name: 'Maria Souza', docNumber: '123.456.789-09' },
      product: { id: 'cd287b31-d4b7-4e94-858a-96e05ce2f4a2', name: 'Operador de Empilhadeira' },
      offer: { id: 'a8BcHrY' },
      ...extra,
    },
  };
}

function signedRequest(body, { secret = SECRET, timestamp = Math.floor(Date.now() / 1000), tamper = false } = {}) {
  const raw = JSON.stringify(body);
  const sig = createHmac('sha256', secret).update(`${timestamp}.`).update(raw).digest('hex');
  return new Request('https://siesp.test/webhooks/cakto', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-cakto-signature': `v1=${sig}`,
      'x-cakto-timestamp': String(timestamp),
    },
    body: tamper ? raw.replace('197', '1') : raw,
  });
}

test('venda aprovada com assinatura válida libera o curso', async () => {
  const e = env();
  const res = await worker.fetch(signedRequest(payload()), e);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.curso, 'empilhadeira');
  assert.equal(body.acesso, 'liberado');
  const saved = JSON.parse(e.PEDIDOS.store.get('pedido:b3df956e-1998-4322-b091-ac0c54f7b4ba'));
  assert.equal(saved.cliente.email, 'maria@exemplo.com');
  assert.equal(saved.cliente.documento, '12345678909');
});

test('assinatura errada ou corpo alterado é recusado', async () => {
  assert.equal((await worker.fetch(signedRequest(payload(), { secret: 'outro' }), env())).status, 401);
  assert.equal((await worker.fetch(signedRequest(payload(), { tamper: true }), env())).status, 401);
});

test('timestamp antigo é recusado', async () => {
  const old = Math.floor(Date.now() / 1000) - 3600;
  assert.equal((await worker.fetch(signedRequest(payload(), { timestamp: old }), env())).status, 401);
});

test('sem cabeçalho de assinatura, aceita pelo campo secret', async () => {
  const req = (secret) =>
    new Request('https://siesp.test/webhooks/cakto', { method: 'POST', body: JSON.stringify({ ...payload(), secret }) });
  assert.equal((await worker.fetch(req(SECRET), env())).status, 200);
  assert.equal((await worker.fetch(req('errado'), env())).status, 401);
});

test('entrega repetida é idempotente', async () => {
  const e = env();
  await worker.fetch(signedRequest(payload()), e);
  const second = await (await worker.fetch(signedRequest(payload()), e)).json();
  assert.equal(second.duplicado, true);
  assert.equal(JSON.parse(e.PEDIDOS.store.get('recentes')).length, 1);
});

test('reembolso bloqueia o acesso do mesmo pedido', async () => {
  const e = env();
  await worker.fetch(signedRequest(payload()), e);
  const res = await (await worker.fetch(signedRequest(payload('refund')), e)).json();
  assert.equal(res.acesso, 'reembolsado');
  assert.equal(res.curso, 'empilhadeira');
});

test('aluno consulta acesso com e-mail e CPF corretos', async () => {
  const e = env();
  await worker.fetch(signedRequest(payload()), e);
  const ask = (email, cpf) =>
    worker.fetch(
      new Request('https://siesp.test/api/acesso', {
        method: 'POST',
        headers: { origin: 'http://localhost:8765', 'content-type': 'application/json' },
        body: JSON.stringify({ email, cpf }),
      }),
      e
    );
  const ok = await ask('maria@exemplo.com', '12345678909');
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:8765');
  const body = await ok.json();
  assert.deepEqual(body.cursos.map((c) => [c.curso, c.acesso]), [['empilhadeira', 'liberado']]);
  assert.equal((await ask('maria@exemplo.com', '98765432100')).status, 404);
  assert.equal((await ask('outra@exemplo.com', '12345678909')).status, 404);
});

test('rotas administrativas exigem o ADMIN_TOKEN', async () => {
  const e = env();
  await worker.fetch(signedRequest(payload()), e);
  const call = (token) =>
    worker.fetch(new Request('https://siesp.test/api/admin/pedidos', { headers: token ? { authorization: `Bearer ${token}` } : {} }), e);
  assert.equal((await call()).status, 401);
  assert.equal((await call('errado')).status, 401);
  const res = await call('admin-teste');
  assert.equal(res.status, 200);
  assert.equal((await res.json()).pedidos[0].refId, '4852F91');
});
