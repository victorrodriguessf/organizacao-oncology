// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Monta o servidor (API e autenticação) sem ligá-lo: server.ts liga no computador; vercel/funcao.ts responde na Vercel.
import express from 'express';
import { createAuth } from './auth';
import { createApi } from './api';
import { BancoStore } from './store';
import { pontoZero } from './src/lib/semente';

export interface OpcoesApp {
  directory: string;          // pasta de banco.json e credenciais.json
  libraryFile: string;        // planilha extraída (não usada na demonstração)
  demonstracao: boolean;      // dados fictícios e senha "demo" para todos
  jwtSecret?: string;         // chave fixa (hex); sem ela, a chave sorteada fica em credenciais.json
  sessoesSemEstado?: boolean; // várias instâncias: a sessão vale pela assinatura do token, não por uma lista na memória
  atrasDeProxy?: boolean;     // HTTPS terminado por proxy (Vercel): protocolo e IP vêm dos cabeçalhos X-Forwarded-*
}

export async function criarApp(o: OpcoesApp) {
  const store = new BancoStore({ directory: o.directory, libraryFile: o.libraryFile, demonstracao: o.demonstracao });
  await store.ler();
  // senha inicial: admin/admin na base real; "demo" para cada usuário de teste da demonstração
  const senhasIniciais = o.demonstracao ? Object.fromEntries(pontoZero().usuarios.map(u => [u.id, 'demo'])) : { admin: 'admin' };
  const auth = await createAuth(o.directory, store, senhasIniciais, !o.demonstracao, { jwtSecret: o.jwtSecret, sessoesSemEstado: o.sessoesSemEstado });

  const app = express();
  app.disable('x-powered-by');
  if (o.atrasDeProxy) app.set('trust proxy', true);
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); res.set('X-Content-Type-Options', 'nosniff'); next(); });
  // cópia de segurança e logos enviadas precisam de corpo maior que o padrão
  app.use('/api/copia', express.json({ limit: '25mb' }));
  app.use('/api', express.json({ limit: '2mb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', auth.router);
  app.use('/api', createApi(store, auth, o.demonstracao));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Recurso não encontrado.' }));
  app.use(((error, _req, res, _next) => {
    const status = error?.type === 'entity.too.large' ? 413 : error instanceof SyntaxError ? 400 : 500;
    res.status(status).json({ error: status === 500 ? 'Não foi possível concluir a solicitação.' : 'Solicitação inválida.' });
  }) as express.ErrorRequestHandler);
  return app;
}
