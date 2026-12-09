// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Liga o guia no computador: API (app.ts) + telas pelo Vite (desenvolvimento) ou pelo build (--production).
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarApp } from './app';

const root = path.dirname(fileURLToPath(import.meta.url));
// GUIDE_DEMO=1 (npm run demo) usa a demonstração numa pasta própria, sem tocar na base real
const demonstracao = process.env.GUIDE_DEMO === '1';
const directory = process.env.GUIDE_DATA_DIR || path.join(root, demonstracao ? 'data-demo' : 'data');
const app = await criarApp({ directory, libraryFile: process.env.GUIDE_LIBRARY || path.join(root, 'data', 'library.json'), demonstracao });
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
