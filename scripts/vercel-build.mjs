// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Build para a Vercel (Build Output API v3), sem depender da detecção automática:
//   .vercel/output/static            telas (vite build)
//   .vercel/output/functions/api.func  API num arquivo só (esbuild), a partir de vercel/funcao.ts
//   .vercel/output/config.json       /api/* vai para a função; o resto, para as telas (index.html)
import { build as viteBuild } from 'vite';
import { build as esbuild } from 'esbuild';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const saida = path.join(root, '.vercel', 'output');
const funcao = path.join(saida, 'functions', 'api.func');

await rm(saida, { recursive: true, force: true });
await viteBuild({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'warn' });
await mkdir(funcao, { recursive: true });
await cp(path.join(root, 'dist'), path.join(saida, 'static'), { recursive: true });

await esbuild({
  entryPoints: [path.join(root, 'vercel', 'funcao.ts')],
  outfile: path.join(funcao, 'index.mjs'),
  bundle: true, platform: 'node', target: 'node22', format: 'esm', logLevel: 'warning',
  // pacotes CommonJS (Express) usam require e __dirname dentro do módulo ESM
  banner: { js: "import { createRequire as __cr } from 'node:module'; import { fileURLToPath as __fu } from 'node:url'; import { dirname as __dn } from 'node:path'; const require = __cr(import.meta.url); const __filename = __fu(import.meta.url); const __dirname = __dn(__filename);" },
});
await writeFile(path.join(funcao, '.vc-config.json'), JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 30 }, null, 2));

const seguranca = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' };
await writeFile(path.join(saida, 'config.json'), JSON.stringify({
  version: 3,
  routes: [
    { src: '^/assets/(.*)$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '^/(.*)$', headers: seguranca, continue: true },
    { src: '^/api(?:/.*)?$', dest: '/api' },
    { handle: 'filesystem' },
    { src: '^/(.*)$', dest: '/index.html' },
  ],
}, null, 2));
console.log('Build da Vercel pronto em .vercel/output');
