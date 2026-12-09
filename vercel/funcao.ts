// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Função da Vercel: responde /api/* com a demonstração (dados fictícios, senha "demo").
// Na Vercel só /tmp aceita gravação e cada instância tem o seu: os dados voltam ao ponto zero
// quando uma instância nova acorda. Serve para apresentação, não para uso real.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { criarApp } from '../app';

const segredo = process.env.GUIDE_JWT_SECRET?.trim() || undefined;
if (!segredo) console.warn('GUIDE_JWT_SECRET não definida: cada instância sorteia a própria chave e o login pode cair entre instâncias.');

const pronto = criarApp({
  directory: '/tmp/oncology-demo',
  libraryFile: '/tmp/oncology-demo/library.json',
  demonstracao: true,
  jwtSecret: segredo,
  sessoesSemEstado: true,
  atrasDeProxy: true,
});

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await pronto;
  (app as unknown as (req: IncomingMessage, res: ServerResponse) => void)(req, res);
}
