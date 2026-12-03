// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// API do guia: permissões por papel e clínica, concorrência, desfazer, validação e cópia de segurança.
import { test, expect, type APIRequestContext } from '@playwright/test';

const entrar = async (request: APIRequestContext, login: string) => expect((await request.post('/api/auth/login', { data: { username: login, password: 'demo' } })).status()).toBe(200);
const dados = async (request: APIRequestContext) => (await request.get('/api/dados')).json();
const op = (request: APIRequestContext, operacao: string, args: unknown[], revisao: number, extra: Record<string, unknown> = {}) => request.post('/api/operacoes', { data: { op: operacao, args, revisao, ...extra } });

test('each role sees only its clinics and the reception never receives internal notes', async ({ playwright }) => {
 const recepcao = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:3100' });
 await entrar(recepcao, 'recepcao-comn');
 const v = await dados(recepcao);
 expect(v.banco.clinicas.map((c: { id: string }) => c.id)).toEqual(['comn']);
 expect(v.banco.profissionais.every((p: { clinicaId: string }) => p.clinicaId === 'comn')).toBe(true);
 expect(JSON.stringify(v.banco)).not.toContain('observacoesInternas');
 expect(v.banco.usuarios).toHaveLength(1);
 expect(v.catalogo).toEqual([]);
 const ficha = v.banco.profissionais[0];
 expect((await op(recepcao, 'salvarProfissional', [{ ...ficha, nome: 'Invasão' }], v.revisao)).status()).toBe(400);
 expect((await recepcao.get('/api/copia')).status()).toBe(403);
 await recepcao.dispose();
});

test('stale revisions, duplicate registrations, unknown operations and foreign origins are refused', async ({ request }) => {
 await entrar(request, 'coordenador-comn');
 const v = await dados(request);
 const esp = v.banco.especialidades.find((e: { clinicaId: string }) => e.clinicaId === 'comn');
 const registro = String(Date.now()).slice(-9);
 const nova = { id: `prof-api-${registro}`, clinicaId: 'comn', especialidadeId: esp.id, nome: 'Dra. Profissional API', conselho: 'CRM', registro, uf: 'RN', horarios: [{ dia: 'Seg', inicio: '08:00', fim: '12:00' }], procedimentos: [], exames: [], atende: {}, restricoes: [], observacoes: '' };
 const salvo = await op(request, 'salvarProfissional', [nova], v.revisao, { comDesfazer: true });
 expect(salvo.status()).toBe(200);
 const corpo = await salvo.json();
 expect(corpo.visao.revisao).toBe(v.revisao + 1);
 expect(corpo.desfazer).toBeTruthy();
 expect(corpo.visao.banco.profissionais.find((p: { id: string }) => p.id === nova.id).atualizadoPor).toBe('Coordenador COMN');
 expect((await op(request, 'salvarProfissional', [nova], v.revisao)).status()).toBe(409);
 const repetido = await op(request, 'salvarProfissional', [{ ...nova, id: `${nova.id}-b` }], corpo.visao.revisao);
 expect(repetido.status()).toBe(400);
 expect((await repetido.json()).error).toContain('Já existe');
 // coordenador da COMN não grava em outra clínica
 const outra = v.banco.especialidades.find((e: { clinicaId: string }) => e.clinicaId !== 'comn');
 expect(outra).toBeUndefined();
 expect((await op(request, 'salvarProfissional', [{ ...nova, id: 'x-oncy', clinicaId: 'oncy' }], corpo.visao.revisao)).status()).toBe(400);
 expect((await op(request, 'apagarTudo', [], corpo.visao.revisao)).status()).toBe(400);
 expect((await op(request, 'salvarProfissional', [{ ...nova, horarios: [{ dia: 'Seg', inicio: '14:00', fim: '08:00' }] }], corpo.visao.revisao)).status()).toBe(400);
 expect((await request.post('/api/operacoes', { data: { op: 'salvarProfissional', args: [nova], revisao: corpo.visao.revisao }, headers: { Origin: 'https://example.com' } })).status()).toBe(403);
 // desfazer volta ao banco anterior
 const desfeito = await request.post('/api/operacoes/desfazer', { data: { token: corpo.desfazer } });
 expect(desfeito.status()).toBe(200);
 expect((await desfeito.json()).visao.banco.profissionais.some((p: { id: string }) => p.id === nova.id)).toBe(false);
 expect((await request.post('/api/operacoes/desfazer', { data: { token: corpo.desfazer } })).status()).toBe(409);
});

test('only the administrator downloads and restores backups, and cannot lock themselves out', async ({ request }) => {
 await entrar(request, 'comercial');
 expect((await request.get('/api/copia')).status()).toBe(403);
 await entrar(request, 'administrador');
 const copia = await request.get('/api/copia');
 expect(copia.status()).toBe(200);
 expect(copia.headers()['content-disposition']).toContain('attachment');
 const banco = await copia.json();
 expect(JSON.stringify(banco)).not.toContain('passwordHash');
 const semMim = { ...banco, usuarios: banco.usuarios.map((u: { id: string; papel: string }) => u.id === 'administrador' ? { ...u, papel: 'comercial' } : u).concat([{ id: 'outro-adm', nome: 'Outro', login: 'outro.adm', papel: 'administrador', clinicas: [] }]) };
 expect((await request.post('/api/copia', { data: { banco: semMim } })).status()).toBe(400);
 expect((await request.post('/api/copia', { data: { banco: { versao: 1 } } })).status()).toBe(400);
 const restaurado = await request.post('/api/copia', { data: { banco } });
 expect(restaurado.status()).toBe(200);
 expect((await restaurado.json()).visao.banco.clinicas).toHaveLength(banco.clinicas.length);
});
