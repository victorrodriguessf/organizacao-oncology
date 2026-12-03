// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Persistência do banco por clínica em data/banco.json: revisão, gravação atômica, cópia anterior e trava.
import { readFile, mkdir, open, rename, copyFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Library } from './src/types';
import { VERSAO, type Banco, type ItemCatalogo, type Usuario } from './src/lib/modelo';
import { banco as validarBanco } from './src/lib/validar';
import { bancoDaPlanilha, bancoInicial, catalogoDa, projecaoAnterior, type ManualAnterior } from './src/lib/planilha';
import { pontoZero } from './src/lib/semente';

export class StoreError extends Error { constructor(public status: number, message: string) { super(message); } }
interface Arquivo { formato: 1; revisao: number; banco: Banco }
export interface Opcoes { directory: string; libraryFile: string; demonstracao?: boolean }

export class BancoStore {
  private file: string;
  private cache: Arquivo | null = null;
  // data do arquivo lido: outro processo (npm run sincronizar) pode gravar com o servidor no ar
  private lidoEm = 0;
  private catalogoCache: { catalogo: ItemCatalogo[]; importadoEm: string | null } | null = null;
  private fila: Promise<unknown> = Promise.resolve();
  constructor(private opcoes: Opcoes) { this.file = path.join(opcoes.directory, 'banco.json'); }

  private async library(): Promise<Library | null> {
    try { return JSON.parse(await readFile(this.opcoes.libraryFile, 'utf8')); }
    catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw new StoreError(503, 'Não foi possível ler a base extraída da planilha.'); }
  }
  private async manualAnterior(): Promise<ManualAnterior | null> {
    try { return JSON.parse(await readFile(path.join(this.opcoes.directory, 'manual.json'), 'utf8')); }
    catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw new StoreError(503, 'Não foi possível ler os cadastros da versão anterior (manual.json). O arquivo foi preservado.'); }
  }
  // primeira execução: demonstração, planilha + cadastros anteriores, ou só a estrutura das unidades
  private async primeiroBanco(): Promise<Banco> {
    if (this.opcoes.demonstracao) return pontoZero();
    const base = await this.library();
    if (!base) return bancoInicial();
    return bancoDaPlanilha(projecaoAnterior(base, await this.manualAnterior()));
  }
  private async lerArquivo(): Promise<Arquivo> {
    if (this.cache) {
      const agora = await stat(this.file).then(s => s.mtimeMs, () => 0);
      if (agora === this.lidoEm) return this.cache;
    }
    try {
      const lidoEm = (await stat(this.file)).mtimeMs;
      const dados = JSON.parse(await readFile(this.file, 'utf8')) as Arquivo;
      if (dados.formato !== 1 || !Number.isInteger(dados.revisao) || dados.banco?.versao !== VERSAO) throw new Error('formato');
      this.cache = dados;
      this.lidoEm = lidoEm;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw new StoreError(503, 'Não foi possível ler os cadastros salvos. O arquivo foi preservado para conferência.');
      this.cache = await this.gravar({ formato: 1, revisao: 0, banco: await this.primeiroBanco() });
    }
    return this.cache;
  }
  private async gravar(dados: Arquivo): Promise<Arquivo> {
    await mkdir(this.opcoes.directory, { recursive: true });
    const temporario = path.join(this.opcoes.directory, `banco-${randomUUID()}.tmp`);
    try {
      const handle = await open(temporario, 'wx', 0o600);
      try { await handle.writeFile(JSON.stringify(dados) + '\n'); await handle.sync(); } finally { await handle.close(); }
      try { await copyFile(this.file, path.join(this.opcoes.directory, 'banco.backup.json')); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
      await rename(temporario, this.file);
    } finally { await rm(temporario, { force: true }); }
    this.lidoEm = (await stat(this.file)).mtimeMs;
    return dados;
  }
  // uma gravação por vez: fila no processo e trava no disco (outro processo na mesma pasta)
  private async exclusivo<T>(fn: () => Promise<T>): Promise<T> {
    const vez = this.fila.then(async () => {
      await mkdir(this.opcoes.directory, { recursive: true });
      const trava = path.join(this.opcoes.directory, '.banco.lock');
      let ok = false;
      for (let i = 0; i < 50 && !ok; i++) {
        try { await mkdir(trava); ok = true; } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; await new Promise(r => setTimeout(r, 40)); }
      }
      if (!ok) throw new StoreError(503, 'Outro salvamento está em andamento. Tente novamente em alguns instantes.');
      try { return await fn(); } finally { await rm(trava, { recursive: true, force: true }); }
    });
    this.fila = vez.catch(() => {});
    return vez;
  }

  async ler() { return this.lerArquivo(); }
  async usuario(id: string): Promise<Usuario | undefined> { return (await this.lerArquivo()).banco.usuarios.find(u => u.id === id); }
  async usuarioPorLogin(login: string): Promise<Usuario | undefined> { return (await this.lerArquivo()).banco.usuarios.find(u => u.login.toLowerCase() === login); }
  async catalogo() {
    if (!this.catalogoCache) {
      const base = this.opcoes.demonstracao ? null : await this.library();
      this.catalogoCache = base ? { catalogo: catalogoDa(projecaoAnterior(base)), importadoEm: base.meta.extractedAt } : { catalogo: [], importadoEm: null };
    }
    return this.catalogoCache;
  }

  // aplica uma operação sobre a revisão que o cliente leu; outra tela salvou antes → 409
  async aplicar(revisao: unknown, operacao: (b: Banco) => Banco) {
    if (!Number.isInteger(revisao)) throw new StoreError(400, 'Recarregue a página antes de salvar.');
    return this.exclusivo(async () => {
      this.cache = null; // relê do disco: outro processo pode ter gravado
      const atual = await this.lerArquivo();
      if (atual.revisao !== revisao) throw new StoreError(409, 'Os dados foram atualizados em outra tela. Recarregamos as informações: confira e salve de novo.');
      const banco = operacao(atual.banco);
      this.cache = await this.gravar({ formato: 1, revisao: atual.revisao + 1, banco });
      return { anterior: atual, atual: this.cache };
    });
  }
  // desfazer: volta ao banco anterior só se nada mudou depois da operação desfeita
  async desfazer(revisaoDepois: number, anterior: Banco) {
    return this.exclusivo(async () => {
      this.cache = null;
      const atual = await this.lerArquivo();
      if (atual.revisao !== revisaoDepois) throw new StoreError(409, 'Não dá mais para desfazer: houve outra alteração depois.');
      this.cache = await this.gravar({ formato: 1, revisao: atual.revisao + 1, banco: anterior });
      return this.cache;
    });
  }
  async restaurar(texto: unknown) {
    const banco = validarBanco(texto);
    return this.exclusivo(async () => {
      this.cache = null;
      const atual = await this.lerArquivo();
      this.cache = await this.gravar({ formato: 1, revisao: atual.revisao + 1, banco });
      return this.cache;
    });
  }
}
