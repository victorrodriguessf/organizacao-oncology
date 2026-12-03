// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// API autenticada: leitura do recorte permitido e operações de gravação com permissão conferida no servidor.
import { Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';
import type { Banco, Usuario, Visao } from './src/lib/modelo';
import { ErroRepositorio, excluirConvenio, excluirEspecialidade, excluirExame, excluirProfissional, excluirUsuario, importarRedes, importarRedesPorMedico, salvarClinica, salvarConvenio, salvarEspecialidade, salvarExameComProfissionais, salvarOrganizacao, salvarProfissional, salvarUsuario, visaoDo } from './src/lib/repositorio';
import { podeCriarUsuario } from './src/lib/permissoes';
import * as validar from './src/lib/validar';
import { pontoZero } from './src/lib/semente';
import { StoreError, type BancoStore } from './store';
import { ErroSenha, type createAuth } from './auth';

type Auth = Awaited<ReturnType<typeof createAuth>>;
type Operacao = (b: Banco, u: Usuario, args: unknown[]) => Banco;
const ErroValidacao = validar.ErroValidacao;

const texto = (v: unknown, campo: string) => { if (typeof v !== 'string' || !v || v.length > 120) throw new ErroValidacao(`Confira ${campo}.`); return v; };
const listaDe = (v: unknown, max: number) => { if (!Array.isArray(v) || v.length > max) throw new ErroValidacao('Lista inválida ou acima do limite.'); return v; };
// nome → operação do repositório, com os argumentos validados antes
const OPERACOES: Record<string, Operacao> = {
  salvarProfissional: (b, u, [p]) => salvarProfissional(b, u, validar.profissional(p)),
  salvarExame: (b, u, [e, ids]) => salvarExameComProfissionais(b, u, validar.exame(e), listaDe(ids, 5000).map(x => texto(x, 'profissionais'))),
  salvarConvenio: (b, u, [c]) => salvarConvenio(b, u, validar.convenio(c)),
  salvarEspecialidade: (b, u, [e]) => salvarEspecialidade(b, u, validar.especialidade(e)),
  salvarClinica: (b, u, [c]) => salvarClinica(b, u, validar.clinica(c)),
  salvarOrganizacao: (b, u, [o]) => salvarOrganizacao(b, u, validar.organizacao(o)),
  salvarUsuario: (b, u, [x]) => salvarUsuario(b, u, validar.usuario(x)),
  excluirProfissional: (b, u, [id]) => excluirProfissional(b, u, texto(id, 'o profissional')),
  excluirExame: (b, u, [id]) => excluirExame(b, u, texto(id, 'o exame')),
  excluirConvenio: (b, u, [id]) => excluirConvenio(b, u, texto(id, 'o convênio')),
  excluirEspecialidade: (b, u, [id]) => excluirEspecialidade(b, u, texto(id, 'a especialidade')),
  excluirUsuario: (b, u, [id]) => excluirUsuario(b, u, texto(id, 'o usuário')),
  importarRedes: (b, u, [id, nomes]) => importarRedes(b, u, texto(id, 'o convênio'), listaDe(nomes, 2000).map(n => { if (typeof n !== 'string' || n.length > 200) throw new ErroValidacao('Confira os nomes das redes.'); return n; })),
  importarRedesPorMedico: (b, u, [id, itens]) => importarRedesPorMedico(b, u, texto(id, 'o convênio'), listaDe(itens, 5000).map(i => {
    const x = (i ?? {}) as Record<string, unknown>;
    if (typeof x.rede !== 'string' || x.rede.length > 200 || !['c', 'e', 'ce'].includes(x.atendimento as string)) throw new ErroValidacao('Confira as linhas da planilha.');
    return { profissionalId: texto(x.profissionalId, 'o profissional'), rede: x.rede, atendimento: x.atendimento as 'c' | 'e' | 'ce' };
  })),
};

export function createApi(store: BancoStore, auth: Auth, demonstracao: boolean) {
  const router = Router();
  router.use(auth.requireAuth, auth.sameOriginJson);
  const visao = async (revisao: number, banco: Banco, u: Usuario): Promise<Visao> => {
    const { catalogo, importadoEm } = await store.catalogo();
    return { revisao, banco: visaoDo(banco, u), catalogo: u.papel === 'recepcao' || u.papel === 'central' ? [] : catalogo, importadoEm, demonstracao };
  };
  const somenteAdmin: RequestHandler = (_req, res, next) => {
    if (!podeCriarUsuario(res.locals.session.usuario)) { res.status(403).json({ error: 'Acesso restrito ao Administrador.' }); return; }
    next();
  };
  // desfazer: guardado em memória, só para quem fez e por alguns minutos
  const desfazer = new Map<string, { usuarioId: string; revisao: number; anterior: Banco; ate: number }>();

  router.get('/dados', async (_req, res, next) => {
    try { const { revisao, banco } = await store.ler(); res.json(await visao(revisao, banco, res.locals.session.usuario)); } catch (e) { next(e); }
  });

  router.post('/operacoes', async (req, res, next) => {
    try {
      const { op, args, revisao, comDesfazer, senha } = req.body ?? {};
      const usuario: Usuario = res.locals.session.usuario;
      const operacao = typeof op === 'string' && Object.hasOwn(OPERACOES, op) ? OPERACOES[op] : null;
      if (!operacao || !Array.isArray(args) || args.length > 3) { res.status(400).json({ error: 'Operação desconhecida.' }); return; }
      // usuário novo precisa de senha inicial; conferida antes de gravar para não criar conta sem acesso
      const novoUsuario = op === 'salvarUsuario' ? validar.usuario(args[0]) : null;
      const precisaSenha = novoUsuario && !auth.temSenha(novoUsuario.id);
      if (novoUsuario && (precisaSenha || senha)) {
        if (typeof senha !== 'string' || senha.length < 8 || senha.length > 256) throw new ErroValidacao(precisaSenha ? 'Defina uma senha inicial com pelo menos 8 caracteres.' : 'A senha precisa de pelo menos 8 caracteres.');
      }
      const { anterior, atual } = await store.aplicar(revisao, b => operacao(b, usuario, args));
      if (novoUsuario && senha) await auth.definirSenha(novoUsuario.id, senha);
      if (op === 'excluirUsuario') await auth.removerConta(args[0] as string);
      const agora = Date.now();
      for (const [k, v] of desfazer) if (v.ate < agora) desfazer.delete(k);
      let token: string | undefined;
      if (comDesfazer === true && op !== 'excluirUsuario') {
        token = randomUUID();
        desfazer.set(token, { usuarioId: usuario.id, revisao: atual.revisao, anterior: anterior.banco, ate: agora + 10 * 60 * 1000 });
      }
      res.json({ visao: await visao(atual.revisao, atual.banco, usuario), desfazer: token });
    } catch (e) { next(e); }
  });

  router.post('/operacoes/desfazer', async (req, res, next) => {
    try {
      const usuario: Usuario = res.locals.session.usuario;
      const item = typeof req.body?.token === 'string' ? desfazer.get(req.body.token) : undefined;
      if (!item || item.usuarioId !== usuario.id || item.ate < Date.now()) { res.status(409).json({ error: 'Não dá mais para desfazer.' }); return; }
      desfazer.delete(req.body.token);
      const atual = await store.desfazer(item.revisao, item.anterior);
      res.json({ visao: await visao(atual.revisao, atual.banco, usuario) });
    } catch (e) { next(e); }
  });

  router.post('/usuarios/:id/senha', somenteAdmin, async (req, res, next) => {
    try {
      const { banco } = await store.ler();
      if (!banco.usuarios.some(u => u.id === req.params.id)) { res.status(404).json({ error: 'Usuário não encontrado.' }); return; }
      await auth.definirSenha(req.params.id, req.body?.senha);
      res.status(204).end();
    } catch (e) { next(e); }
  });

  router.get('/copia', somenteAdmin, async (_req, res, next) => {
    try {
      const { banco } = await store.ler();
      res.set('Content-Disposition', `attachment; filename="oncology-${new Date().toISOString().slice(0, 10)}.json"`);
      res.type('application/json').send(JSON.stringify(banco, null, 2));
    } catch (e) { next(e); }
  });
  router.post('/copia', somenteAdmin, async (req, res, next) => {
    try {
      const usuario: Usuario = res.locals.session.usuario;
      const novo = validar.banco(req.body?.banco);
      // quem restaura continua Administrador na cópia: não dá para se trancar do lado de fora
      if (!novo.usuarios.some(u => u.id === usuario.id && u.papel === 'administrador')) throw new ErroValidacao('Seu usuário precisa continuar como Administrador na cópia restaurada.');
      const atual = await store.restaurar(novo);
      res.json({ visao: await visao(atual.revisao, atual.banco, usuario) });
    } catch (e) { next(e); }
  });

  // só na instalação de demonstração (npm run demo): volta ao ponto zero
  router.post('/demonstracao/restaurar', somenteAdmin, async (_req, res, next) => {
    try {
      if (!demonstracao) { res.status(404).json({ error: 'Recurso não encontrado.' }); return; }
      const atual = await store.restaurar(pontoZero());
      res.json({ visao: await visao(atual.revisao, atual.banco, res.locals.session.usuario) });
    } catch (e) { next(e); }
  });

  router.use(((error, _req, res, _next) => {
    if (error instanceof StoreError || error instanceof ErroSenha) { res.status(error.status).json({ error: error.message }); return; }
    if (error instanceof ErroRepositorio || error instanceof ErroValidacao) { res.status(400).json({ error: error.message }); return; }
    if (error?.type === 'entity.too.large') { res.status(413).json({ error: 'Arquivo grande demais.' }); return; }
    console.error(error);
    res.status(500).json({ error: 'Não foi possível salvar ou carregar os dados. Tente novamente.' });
  }) as ErrorRequestHandler);
  return router;
}
