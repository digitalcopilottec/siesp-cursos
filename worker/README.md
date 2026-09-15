# Integração SIESP Cursos × Cakto

Servidor (Cloudflare Worker) que recebe as vendas da Cakto e libera o acesso dos alunos.

```
Aluno clica em Matricular ──► pay.cakto.com.br/CODIGO (Pix, cartão, boleto, cupons)
                                     │ venda aprovada / reembolso / chargeback
                                     ▼
                     Worker  POST /webhooks/cakto  (confere a assinatura)
                                     │ grava o pedido e o acesso
                                     ▼
Portal do aluno ──► POST /api/acesso (e-mail + CPF da compra) ──► cursos liberados
Painel admin    ──► GET  /api/admin/pedidos (ADMIN_TOKEN)
```

## 1. Na Cakto

1. Crie um produto para cada curso e copie o **link da oferta** (`https://pay.cakto.com.br/CODIGO`).
2. No painel da SIESP, edite o curso e cole o link em **Preço e publicação › Link do checkout na Cakto**.
3. Em **Integrações › Webhooks › Adicionar**, cadastre:
   - URL: `https://SEU-WORKER.workers.dev/webhooks/cakto`
   - Eventos: **Compra aprovada**, **Reembolso**, **Chargeback** (e cancelamento, se usar assinatura)
   - Copie o **segredo** do webhook.
4. Opcional, para ler pedidos pela API: **Integrações › Cakto API › Criar chave de API** com escopo de leitura de pedidos. Guarde `client_id` e `client_secret`.

## 2. Publicar o Worker

Precisa de uma conta Cloudflare e do Node instalado.

```bash
cd worker
npx wrangler login
npx wrangler kv namespace create PEDIDOS      # cole o id em wrangler.toml
npx wrangler secret put CAKTO_WEBHOOK_SECRET  # segredo do webhook da Cakto
npx wrangler secret put ADMIN_TOKEN           # crie uma senha longa para o painel
npx wrangler secret put CAKTO_CLIENT_ID       # opcional
npx wrangler secret put CAKTO_CLIENT_SECRET   # opcional
npx wrangler deploy
```

Depois do deploy:

- Em `wrangler.toml`, ajuste `ALLOWED_ORIGINS` com o endereço do site (ex.: `https://siespcursos.com.br`).
- Em `CAKTO_OFERTAS`, cole o mapa gerado no painel (seção **Integração Cakto › Copiar**) e rode `npx wrangler deploy` de novo.
- No site, preencha `API_URL` em `config.js` com o endereço do Worker.

## 3. Testar

- Testes automáticos: `npm test` (dentro de `worker/`).
- Servidor local sem Cloudflare: crie `worker/.dev.vars` com `CAKTO_WEBHOOK_SECRET`, `ADMIN_TOKEN` e `CAKTO_OFERTAS`, rode `node worker/dev-server.mjs` e aponte `API_URL` para `http://127.0.0.1:8787`.
- Na Cakto, use **Testar webhook** e confira o pedido no painel da SIESP (Integração Cakto › Conectar e atualizar).

## Segurança

- A autenticidade do webhook é conferida pelo cabeçalho `X-Cakto-Signature` (HMAC-SHA256 de `timestamp.corpo`) ou, na falta dele, pelo campo `secret`. Entregas com mais de 5 minutos são recusadas e entregas repetidas não duplicam o pedido.
- Segredos ficam só no Cloudflare (`wrangler secret`), nunca no site.
- O acesso do aluno exige o e-mail **e** o CPF da compra. É uma verificação simples: para produção, o ideal é somar login com senha ou link mágico por e-mail.
