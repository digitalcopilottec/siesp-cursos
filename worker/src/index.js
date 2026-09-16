// Servidor da SIESP Cursos para a integração com a Cakto (Cloudflare Worker).
//
// - POST /webhooks/cakto       recebe vendas, reembolsos e chargebacks da Cakto
// - POST /api/acesso           aluno consulta os cursos liberados (e-mail + CPF)
// - GET  /api/admin/status     situação da integração (requer ADMIN_TOKEN)
// - GET  /api/admin/pedidos    pedidos recebidos pelo webhook (requer ADMIN_TOKEN)
// - GET  /api/admin/cakto/pedidos  pedidos direto da API da Cakto (requer ADMIN_TOKEN)
//
// Variáveis (wrangler.toml / secrets):
//   CAKTO_WEBHOOK_SECRET   segredo do webhook criado na Cakto (secret)
//   CAKTO_CLIENT_ID        chave da Cakto API (secret, opcional)
//   CAKTO_CLIENT_SECRET    chave da Cakto API (secret, opcional)
//   ADMIN_TOKEN            senha do painel administrativo para as rotas /api/admin (secret)
//   CAKTO_OFERTAS          JSON { "<id da oferta ou do produto na Cakto>": "<id do curso no site>" }
//   ALLOWED_ORIGINS        origens do site separadas por vírgula (CORS)
// KV:
//   PEDIDOS                armazenamento dos pedidos e acessos

const CAKTO_API = 'https://api.cakto.com.br';
const SIGNATURE_TOLERANCE_S = 5 * 60;
const encoder = new TextEncoder();

/* ---------- Utilidades ---------- */

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

function corsHeaders(request, env) {
  const origin = request.headers.get('origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!origin || !(allowed.includes('*') || allowed.includes(origin))) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

export const onlyDigits = (v) => String(v || '').replace(/\D/g, '');
export const normalizeEmail = (v) => String(v || '').trim().toLowerCase();

function timingSafeEqual(a, b) {
  const x = encoder.encode(String(a));
  const y = encoder.encode(String(b));
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

async function hmacHex(secret, bytes) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, bytes);
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function parseOffers(env) {
  try {
    return JSON.parse(env.CAKTO_OFERTAS || '{}');
  } catch {
    return {};
  }
}

/* ---------- Webhook da Cakto ---------- */

// Confere a autenticidade: assinatura HMAC (X-Cakto-Signature) ou, na falta dela,
// o campo "secret" do corpo. O corpo precisa ser o byte a byte recebido.
export async function verifyWebhook(request, rawBody, env, now = Date.now()) {
  const secret = env.CAKTO_WEBHOOK_SECRET;
  if (!secret) return { ok: false, reason: 'CAKTO_WEBHOOK_SECRET não configurado' };

  const signature = request.headers.get('x-cakto-signature');
  const timestamp = request.headers.get('x-cakto-timestamp');
  if (signature && timestamp) {
    if (Math.abs(now / 1000 - Number(timestamp)) > SIGNATURE_TOLERANCE_S) {
      return { ok: false, reason: 'timestamp fora da tolerância' };
    }
    const prefix = encoder.encode(`${timestamp}.`);
    const bytes = new Uint8Array(prefix.length + rawBody.byteLength);
    bytes.set(prefix, 0);
    bytes.set(new Uint8Array(rawBody), prefix.length);
    const expected = `v1=${await hmacHex(secret, bytes)}`;
    return timingSafeEqual(signature, expected) ? { ok: true } : { ok: false, reason: 'assinatura inválida' };
  }

  try {
    const payload = JSON.parse(new TextDecoder().decode(rawBody));
    return payload?.secret && timingSafeEqual(payload.secret, secret) ? { ok: true } : { ok: false, reason: 'secret inválido' };
  } catch {
    return { ok: false, reason: 'corpo inválido' };
  }
}

const ACCESS_BY_EVENT = {
  purchase_approved: 'liberado',
  refund: 'reembolsado',
  chargeback: 'chargeback',
  subscription_canceled: 'cancelado',
};

async function handleWebhook(request, env) {
  const raw = await request.arrayBuffer();
  const check = await verifyWebhook(request, raw, env);
  if (!check.ok) return json({ ok: false, erro: 'não autorizado' }, 401);

  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return json({ ok: false, erro: 'JSON inválido' }, 400);
  }

  const { event, data = {} } = payload;
  const orderId = data.id;
  if (!event || !orderId) return json({ ok: false, erro: 'evento sem pedido' }, 400);

  // Idempotência: a mesma entrega pode chegar mais de uma vez.
  const eventKey = `evento:${event}:${orderId}`;
  if (await env.PEDIDOS.get(eventKey)) return json({ ok: true, duplicado: true });

  const offers = parseOffers(env);
  const email = normalizeEmail(data.customer?.email);
  const course = offers[data.offer?.id] || offers[data.product?.id] || null;
  const previous = JSON.parse((await env.PEDIDOS.get(`pedido:${orderId}`)) || 'null');

  const order = {
    id: orderId,
    refId: data.refId || previous?.refId || null,
    evento: event,
    status: data.status || previous?.status || null,
    acesso: ACCESS_BY_EVENT[event] || previous?.acesso || 'pendente',
    curso: course || previous?.curso || null,
    oferta: data.offer?.id || previous?.oferta || null,
    produto: { id: data.product?.id || null, nome: data.product?.name || previous?.produto?.nome || null },
    valor: typeof data.amount === 'number' ? data.amount : previous?.valor ?? null,
    metodo: data.paymentMethod || previous?.metodo || null,
    cliente: {
      nome: data.customer?.name || previous?.cliente?.nome || null,
      email: email || previous?.cliente?.email || null,
      documento: onlyDigits(data.customer?.docNumber) || previous?.cliente?.documento || null,
    },
    criadoEm: previous?.criadoEm || new Date().toISOString(),
    atualizadoEm: new Date().toISOString(),
  };

  await env.PEDIDOS.put(`pedido:${orderId}`, JSON.stringify(order));
  await env.PEDIDOS.put(eventKey, '1', { expirationTtl: 60 * 60 * 24 * 30 });

  if (order.cliente.email) {
    const key = `aluno:${order.cliente.email}`;
    const ids = new Set(JSON.parse((await env.PEDIDOS.get(key)) || '[]'));
    ids.add(orderId);
    await env.PEDIDOS.put(key, JSON.stringify([...ids]));
  }

  const recent = JSON.parse((await env.PEDIDOS.get('recentes')) || '[]').filter((id) => id !== orderId);
  recent.unshift(orderId);
  await env.PEDIDOS.put('recentes', JSON.stringify(recent.slice(0, 200)));

  return json({ ok: true, curso: order.curso, acesso: order.acesso });
}

/* ---------- Acesso do aluno ---------- */

async function handleAccess(request, env, cors) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, erro: 'JSON inválido' }, 400, cors);
  }
  const email = normalizeEmail(body.email);
  const cpf = onlyDigits(body.cpf);
  if (!email || cpf.length !== 11) return json({ ok: false, erro: 'Informe e-mail e CPF.' }, 400, cors);

  const ids = JSON.parse((await env.PEDIDOS.get(`aluno:${email}`)) || '[]');
  const orders = (await Promise.all(ids.map((id) => env.PEDIDOS.get(`pedido:${id}`)))).filter(Boolean).map((o) => JSON.parse(o));

  // O CPF do pedido funciona como segundo fator; resposta genérica para não expor e-mails.
  const mine = orders.filter((o) => o.cliente.documento && o.cliente.documento === cpf);
  if (!mine.length) return json({ ok: false, erro: 'Nenhuma compra encontrada para este e-mail e CPF.' }, 404, cors);

  return json(
    {
      ok: true,
      aluno: { nome: mine[0].cliente.nome, email },
      cursos: mine.map((o) => ({ curso: o.curso, produto: o.produto.nome, acesso: o.acesso, pedido: o.refId, atualizadoEm: o.atualizadoEm })),
    },
    200,
    cors
  );
}

/* ---------- Rotas administrativas ---------- */

function isAdmin(request, env) {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  return Boolean(env.ADMIN_TOKEN) && timingSafeEqual(token, env.ADMIN_TOKEN);
}

async function caktoToken(env) {
  const cached = await env.PEDIDOS.get('cakto:token', 'json');
  if (cached && cached.expira > Date.now() + 60_000) return cached.token;
  const res = await fetch(`${CAKTO_API}/public_api/token/`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.CAKTO_CLIENT_ID, client_secret: env.CAKTO_CLIENT_SECRET }),
  });
  if (!res.ok) throw new Error(`Cakto recusou as credenciais (${res.status})`);
  const data = await res.json();
  await env.PEDIDOS.put('cakto:token', JSON.stringify({ token: data.access_token, expira: Date.now() + data.expires_in * 1000 }), {
    expirationTtl: Math.max(60, data.expires_in - 60),
  });
  return data.access_token;
}

async function handleAdmin(url, request, env, cors) {
  if (!isAdmin(request, env)) return json({ ok: false, erro: 'não autorizado' }, 401, cors);

  if (url.pathname === '/api/admin/status') {
    return json(
      {
        ok: true,
        webhook: Boolean(env.CAKTO_WEBHOOK_SECRET),
        api: Boolean(env.CAKTO_CLIENT_ID && env.CAKTO_CLIENT_SECRET),
        ofertas: parseOffers(env),
        webhookUrl: `${url.origin}/webhooks/cakto`,
      },
      200,
      cors
    );
  }

  if (url.pathname === '/api/admin/pedidos') {
    const ids = JSON.parse((await env.PEDIDOS.get('recentes')) || '[]').slice(0, Number(url.searchParams.get('limite')) || 50);
    const orders = (await Promise.all(ids.map((id) => env.PEDIDOS.get(`pedido:${id}`)))).filter(Boolean).map((o) => JSON.parse(o));
    return json({ ok: true, pedidos: orders }, 200, cors);
  }

  if (url.pathname === '/api/admin/cakto/pedidos') {
    if (!env.CAKTO_CLIENT_ID || !env.CAKTO_CLIENT_SECRET) return json({ ok: false, erro: 'Cakto API não configurada' }, 400, cors);
    try {
      const token = await caktoToken(env);
      const params = new URLSearchParams({ limit: '20', page: '1', ordering: '-createdAt' });
      const res = await fetch(`${CAKTO_API}/public_api/orders/?${params}`, { headers: { authorization: `Bearer ${token}` } });
      const body = await res.json().catch(() => ({}));
      return json({ ok: res.ok, status: res.status, dados: body }, res.ok ? 200 : 502, cors);
    } catch (error) {
      return json({ ok: false, erro: error.message }, 502, cors);
    }
  }

  return json({ ok: false, erro: 'rota não encontrada' }, 404, cors);
}

/* ---------- Roteador ---------- */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      if (url.pathname === '/webhooks/cakto' && request.method === 'POST') return await handleWebhook(request, env);
      if (url.pathname === '/api/acesso' && request.method === 'POST') return await handleAccess(request, env, cors);
      if (url.pathname.startsWith('/api/admin/') && request.method === 'GET') return await handleAdmin(url, request, env, cors);
      if (url.pathname === '/') return json({ ok: true, servico: 'SIESP Cursos · integração Cakto' }, 200, cors);
      return json({ ok: false, erro: 'rota não encontrada' }, 404, cors);
    } catch (error) {
      console.error(error);
      return json({ ok: false, erro: 'erro interno' }, 500, cors);
    }
  },
};
