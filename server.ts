// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAuth } from './auth';
import { createApi } from './api';
import { BancoStore } from './store';
import { pontoZero } from './src/lib/semente';

const root = path.dirname(fileURLToPath(import.meta.url));
// GUIDE_DEMO=1 (npm run demo) usa a demonstração numa pasta própria, sem tocar na base real
const demonstracao = process.env.GUIDE_DEMO === '1';
const directory = process.env.GUIDE_DATA_DIR || path.join(root, demonstracao ? 'data-demo' : 'data');
const store = new BancoStore({ directory, libraryFile: process.env.GUIDE_LIBRARY || path.join(root, 'data', 'library.json'), demonstracao });
await store.ler();
// senha inicial: admin/admin na base real; "demo" para cada usuário de teste da demonstração
const senhasIniciais = demonstracao ? Object.fromEntries(pontoZero().usuarios.map(u => [u.id, 'demo'])) : { admin: 'admin' };
const auth = await createAuth(directory, store, senhasIniciais, !demonstracao);

const app = express();
app.disable('x-powered-by');
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); res.set('X-Content-Type-Options', 'nosniff'); next(); });
// cópia de segurança e logos enviadas precisam de corpo maior que o padrão
app.use('/api/copia', express.json({ limit: '25mb' }));
app.use('/api', express.json({ limit: '2mb' }));
app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', auth.router);
app.use('/api', createApi(store, auth, demonstracao));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Recurso não encontrado.' }));
app.use(((error, _req, res, _next) => {
  const status = error?.type === 'entity.too.large' ? 413 : error instanceof SyntaxError ? 400 : 500;
  res.status(status).json({ error: status === 500 ? 'Não foi possível concluir a solicitação.' : 'Solicitação inválida.' });
}) as express.ErrorRequestHandler);
if (process.argv.includes('--production')) {
  app.use(express.static(path.join(root, 'dist')));
  app.get('*', (_req, res) => res.sendFile(path.join(root, 'dist', 'index.html')));
} else {
  const { createServer } = await import('vite');
  // em desenvolvimento o Vite serve a pasta do projeto: a pasta de dados (senhas e banco) nunca pode sair por ali; as demais ficam no vite.config.ts
  const vite = await createServer({ configFile: path.join(root, 'vite.config.ts'), root, server: { middlewareMode: true, fs: { deny: [`${directory.split(path.sep).join('/')}/**`] } }, appType: 'spa' });
  app.use(vite.middlewares);
}
const port = Number(process.env.PORT || 3000);
app.listen(port, '127.0.0.1', () => console.log(`Oncology${demonstracao ? ' · demonstração' : ''} · http://127.0.0.1:${port}`));
