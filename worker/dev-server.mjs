// Roda o Worker localmente, sem Cloudflare, para testar a integração.
//   node worker/dev-server.mjs            (porta 8787)
// Variáveis lidas de worker/.dev.vars (formato CHAVE=valor), se existir.
// Os pedidos ficam em memória e somem ao encerrar.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from './src/index.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const vars = {};
const file = `${here}.dev.vars`;
if (existsSync(file)) {
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) vars[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const store = new Map();
const env = {
  ALLOWED_ORIGINS: 'http://localhost:8765,http://127.0.0.1:8765',
  CAKTO_OFERTAS: '{}',
  ...vars,
  PEDIDOS: {
    async get(key, type) {
      const v = store.get(key);
      if (v === undefined) return null;
      return type === 'json' ? JSON.parse(v) : v;
    },
    async put(key, value) {
      store.set(key, value);
    },
  },
};

const port = Number(process.env.PORT || 8787);
createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method,
    headers: req.headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
  });
  const response = await worker.fetch(request, env);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
  console.log(`${req.method} ${req.url} → ${response.status}`);
}).listen(port, () => console.log(`Worker local em http://127.0.0.1:${port}`));
