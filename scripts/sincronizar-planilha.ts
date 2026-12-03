// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// npm run sincronizar: depois de `npm run extract`, acrescenta ao banco o que a planilha tem e ele ainda não
// (unidades, especialidades, convênios, profissionais e exames). Nunca altera nem apaga o que já existe.
// Uso: npm run sincronizar [-- --aplicar]   (sem --aplicar, só mostra o que entraria)
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BancoStore } from '../store';
import type { Library } from '../src/types';
import { acrescentarDaPlanilha, bancoDaPlanilha, projecaoAnterior } from '../src/lib/planilha';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const directory = process.env.GUIDE_DATA_DIR || path.join(root, 'data');
const libraryFile = process.env.GUIDE_LIBRARY || path.join(root, 'data', 'library.json');
const aplicar = process.argv.includes('--aplicar');

let base: Library;
try { base = JSON.parse(await readFile(libraryFile, 'utf8')); }
catch { console.error(`Não encontrei a base extraída em ${libraryFile}. Rode antes: npm run extract -- "caminho/da/planilha.xlsx"`); process.exit(1); }

const store = new BancoStore({ directory, libraryFile });
const { revisao, banco } = await store.ler();
const { conta } = acrescentarDaPlanilha(banco, bancoDaPlanilha(projecaoAnterior(base), banco.usuarios));
const resumo = Object.entries(conta).map(([k, n]) => `${n} ${k}`).join(', ');
if (!Object.values(conta).some(Boolean)) { console.log('Nada novo na planilha: o banco já tem tudo o que ela traz.'); process.exit(0); }
if (!aplicar) { console.log(`Entraria no banco: ${resumo}.\nNada foi gravado. Para gravar: npm run sincronizar -- --aplicar`); process.exit(0); }
await store.aplicar(revisao, b => acrescentarDaPlanilha(b, bancoDaPlanilha(projecaoAnterior(base), b.usuarios)).banco);
console.log(`Acrescentado: ${resumo}. A versão anterior ficou em ${path.join(directory, 'banco.backup.json')}.`);
