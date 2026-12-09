// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Autenticação local: vários usuários com papéis, senha com scrypt e sessão JWT em cookie.
import { Router, type Request, type RequestHandler, type CookieOptions } from 'express';
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { readFile, mkdir, open, rename, rm } from 'node:fs/promises';
import { promisify } from 'node:util';
import path from 'node:path';
import { SignJWT, jwtVerify } from 'jose';
import type { Usuario } from './src/lib/modelo';
import type { BancoStore } from './store';

const deriveKey = promisify(scrypt) as (password: string, salt: string, keylen: number) => Promise<Buffer>;
const COOKIE = 'oncology_session';
const ISSUER = 'organizacao-oncology';
const AUDIENCE = 'oncology-web';
const TTL = 8 * 60 * 60;
export const SENHA_MINIMA = 8;
interface Conta { salt: string; passwordHash: string; trocarSenha?: boolean }
interface Credenciais { jwtSecret: string; contas: Record<string, Conta> }
// formato da versão anterior (um único administrador)
interface CredencialAnterior { username: string; salt: string; passwordHash: string; jwtSecret: string }

export class ErroSenha extends Error { constructor(public status: number, message: string) { super(message); } }

async function conta(senha: string, trocarSenha = true): Promise<Conta> {
  const salt = randomBytes(32).toString('hex');
  return { salt, passwordHash: (await deriveKey(senha, salt, 64)).toString('hex'), trocarSenha };
}

// pedirTroca: a senha inicial é provisória (admin/admin); na demonstração as senhas "demo" valem como estão
// extra.jwtSecret: chave fixa vinda do ambiente (várias instâncias assinam e conferem com a mesma chave)
// extra.sessoesSemEstado: a sessão vale pela assinatura e validade do token; sair apaga o cookie, mas não revoga o token
export async function createAuth(directory: string, store: BancoStore, senhasIniciais: Record<string, string> = { admin: 'admin' }, pedirTroca = true, extra: { jwtSecret?: string; sessoesSemEstado?: boolean } = {}) {
  const file = path.join(directory, 'credenciais.json');
  async function gravar(dados: Credenciais) {
    await mkdir(directory, { recursive: true });
    const temporario = path.join(directory, `credenciais-${randomUUID()}.tmp`);
    const handle = await open(temporario, 'wx', 0o600);
    try { await handle.writeFile(JSON.stringify(dados, null, 2)); await handle.sync(); } finally { await handle.close(); }
    try { await rename(temporario, file); } finally { await rm(temporario, { force: true }); }
  }
  async function carregar(): Promise<Credenciais> {
    try { return JSON.parse(await readFile(file, 'utf8')); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    // primeira execução: aproveita a senha e a chave da versão anterior (data/auth.json), se houver
    let anterior: CredencialAnterior | null = null;
    try { anterior = JSON.parse(await readFile(path.join(directory, 'auth.json'), 'utf8')); } catch { /* instalação nova */ }
    const contas: Record<string, Conta> = {};
    for (const [id, senha] of Object.entries(senhasIniciais)) contas[id] = await conta(senha, pedirTroca);
    if (anterior?.passwordHash && anterior.salt) contas.admin = { salt: anterior.salt, passwordHash: anterior.passwordHash, trocarSenha: false };
    const dados = { jwtSecret: anterior?.jwtSecret && /^[a-f0-9]{128}$/.test(anterior.jwtSecret) ? anterior.jwtSecret : randomBytes(64).toString('hex'), contas };
    await gravar(dados);
    return dados;
  }
  let credenciais = await carregar();
  if (extra.jwtSecret !== undefined && !/^[a-f0-9]{64,}$/i.test(extra.jwtSecret)) throw new Error('A chave de sessão precisa ter pelo menos 64 caracteres hexadecimais.');
  const secret = Buffer.from(extra.jwtSecret ?? credenciais.jwtSecret, 'hex');
  if (secret.length < 32) throw new Error('Configuração de autenticação inválida.');
  // fila: duas trocas de senha ao mesmo tempo não se sobrescrevem
  let fila: Promise<unknown> = Promise.resolve();
  const alterar = <T>(fn: (c: Credenciais) => Promise<T>) => {
    const vez = fila.then(async () => { const copia = structuredClone(credenciais); const r = await fn(copia); await gravar(copia); credenciais = copia; return r; });
    fila = vez.catch(() => {});
    return vez;
  };

  const sessions = new Map<string, { usuarioId: string; exp: number }>();
  const attempts = new Map<string, { count: number; until: number }>();
  const encerrarSessoes = (usuarioId: string, exceto?: string) => { for (const [jti, s] of sessions) if (s.usuarioId === usuarioId && jti !== exceto) sessions.delete(jti); };
  const router = Router();
  const cookieOptions = (req: Request): CookieOptions => ({ httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/' });
  const readToken = (req: Request) => req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  async function session(req: Request) {
    const token = readToken(req);
    if (!token) throw new Error('Sessão ausente');
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE, requiredClaims: ['exp', 'iat', 'jti', 'sub'] });
    const registro = payload.jti ? sessions.get(payload.jti) : undefined;
    if (!extra.sessoesSemEstado && (!registro || registro.exp !== payload.exp || registro.usuarioId !== payload.sub || payload.exp! <= Math.floor(Date.now() / 1000))) throw new Error('Sessão inválida');
    // o papel e as clínicas vêm do cadastro atual: mudar o usuário vale já na próxima requisição
    const usuario = await store.usuario(payload.sub!);
    if (!usuario || !credenciais.contas[usuario.id]) throw new Error('Usuário removido');
    return { usuario, expiresAt: payload.exp! * 1000, jti: payload.jti!, trocarSenha: !!credenciais.contas[usuario.id].trocarSenha };
  }
  const requireAuth: RequestHandler = (req, res, next) => {
    session(req).then(value => { res.locals.session = value; next(); }).catch(() => {
      res.clearCookie(COOKIE, cookieOptions(req));
      res.status(401).json({ error: 'Sua sessão terminou. Entre novamente.' });
    });
  };
  // escritas: só da mesma origem e em JSON (proteção contra CSRF junto do SameSite=Strict)
  const sameOriginJson: RequestHandler = (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') { next(); return; }
    const origin = req.get('origin');
    let sameOrigin = true;
    if (origin) { try { sameOrigin = new URL(origin).origin === `${req.protocol}://${req.get('host')}`; } catch { sameOrigin = false; } }
    if (!sameOrigin || req.get('sec-fetch-site') === 'cross-site') { res.status(403).json({ error: 'Origem não permitida.' }); return; }
    if (!req.is('application/json')) { res.status(415).json({ error: 'Envie os dados em JSON.' }); return; }
    next();
  };
  const resposta = (usuario: Usuario, expiresAt: number, trocarSenha: boolean) => ({ user: { id: usuario.id, username: usuario.login, nome: usuario.nome, role: usuario.papel }, expiresAt, trocarSenha });
  router.use(sameOriginJson);
  router.post('/login', async (req, res, next) => {
    try {
      const now = Date.now();
      for (const [id, s] of sessions) if (s.exp * 1000 <= now) sessions.delete(id);
      for (const [ip, entry] of attempts) if (entry.until <= now) attempts.delete(ip);
      const ip = req.ip || 'local';
      const entry = attempts.get(ip) || { count: 0, until: now + 15 * 60 * 1000 };
      if (entry.count >= 30) { res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000))).status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }); return; }
      entry.count++; attempts.set(ip, entry);
      const { username, password } = req.body || {};
      if (typeof username !== 'string' || typeof password !== 'string' || username.length > 100 || password.length > 256) { res.status(400).json({ error: 'Informe seu login e senha.' }); return; }
      const usuario = await store.usuarioPorLogin(username.trim().toLowerCase());
      const c = usuario ? credenciais.contas[usuario.id] : undefined;
      // calcula o hash mesmo sem usuário, para o tempo de resposta não revelar quais logins existem
      const candidate = await deriveKey(password, c?.salt ?? '0'.repeat(64), 64);
      if (!usuario || !c || !timingSafeEqual(candidate, Buffer.from(c.passwordHash, 'hex'))) { res.status(401).json({ error: 'Login ou senha incorretos.' }); return; }
      const expires = Math.floor(now / 1000) + TTL;
      const jti = randomUUID();
      const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setSubject(usuario.id).setIssuer(ISSUER).setAudience(AUDIENCE).setIssuedAt().setExpirationTime(expires).setJti(jti).sign(secret);
      // trocar de sessão no mesmo navegador invalida o token anterior
      try { sessions.delete((await session(req)).jti); } catch { /* sem sessão válida anterior */ }
      sessions.set(jti, { usuarioId: usuario.id, exp: expires }); attempts.delete(ip);
      res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: TTL * 1000 });
      res.json(resposta(usuario, expires * 1000, !!c.trocarSenha));
    } catch (error) { next(error); }
  });
  router.get('/me', requireAuth, (_req, res) => {
    const { usuario, expiresAt, trocarSenha } = res.locals.session;
    res.json(resposta(usuario, expiresAt, trocarSenha));
  });
  router.post('/logout', async (req, res) => {
    try { sessions.delete((await session(req)).jti); } catch { /* sair é idempotente */ }
    res.clearCookie(COOKIE, cookieOptions(req));
    res.status(204).end();
  });
  // troca da própria senha: exige a atual e encerra as outras sessões do usuário
  router.post('/senha', requireAuth, async (req, res, next) => {
    try {
      const { atual, nova } = req.body || {};
      const { usuario, jti } = res.locals.session;
      if (typeof atual !== 'string' || typeof nova !== 'string' || atual.length > 256 || nova.length > 256) { res.status(400).json({ error: 'Informe a senha atual e a nova.' }); return; }
      if (nova.length < SENHA_MINIMA) { res.status(400).json({ error: `A nova senha precisa de pelo menos ${SENHA_MINIMA} caracteres.` }); return; }
      const c = credenciais.contas[usuario.id];
      if (!timingSafeEqual(await deriveKey(atual, c.salt, 64), Buffer.from(c.passwordHash, 'hex'))) { res.status(400).json({ error: 'A senha atual não confere.' }); return; }
      if (atual === nova) { res.status(400).json({ error: 'Escolha uma senha diferente da atual.' }); return; }
      await alterar(async d => { d.contas[usuario.id] = await conta(nova, false); });
      encerrarSessoes(usuario.id, jti);
      res.status(204).end();
    } catch (error) { next(error); }
  });

  return {
    router, requireAuth, sameOriginJson,
    temSenha: (usuarioId: string) => !!credenciais.contas[usuarioId],
    // o Administrador define a senha inicial; a pessoa troca no primeiro acesso
    async definirSenha(usuarioId: string, senha: string) {
      if (typeof senha !== 'string' || senha.length < SENHA_MINIMA || senha.length > 256) throw new ErroSenha(400, `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`);
      await alterar(async d => { d.contas[usuarioId] = await conta(senha, true); });
      encerrarSessoes(usuarioId);
    },
    async removerConta(usuarioId: string) { encerrarSessoes(usuarioId); await alterar(async d => { delete d.contas[usuarioId]; }); },
  };
}
