// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Estado da interface: dados recebidos da API, operações, avisos com "Desfazer", plano do paciente e formulários.
// O fluxo (executar, plano do paciente, nova ligação) fica aqui; a gravação é no servidor.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, useAuth } from './auth';
import type { Clinica, DadosClinica, Tipo, Usuario, Visao } from './lib/modelo';
import { dadosDaClinica } from './lib/repositorio';
import { podeEditar } from './lib/permissoes';
import { subtipoInfo, type Recente, lembrarRecente } from './lib/regras';

export type Plano = { subtipoId: string; tipo: Tipo } | null;
export type Formulario =
  | { tipo: 'profissional'; id?: string; clinicaId: string }
  | { tipo: 'especialidade'; id?: string; clinicaId: string }
  | { tipo: 'convenio'; id?: string; clinicaId: string }
  | { tipo: 'exame'; id?: string; clinicaId: string }
  | { tipo: 'organizacao' }
  | { tipo: 'clinica'; id?: string }
  | { tipo: 'usuario'; id?: string }
  | { tipo: 'senha' }
  | null;
type Aviso = { texto: string; erro: boolean; acao?: { rotulo: string; fazer: () => void } };
type OpcoesExecutar = { desfazer?: boolean; desfeito?: string; senha?: string };
export type Executar = (op: string, args: unknown[], sucesso: string, opcoes?: OpcoesExecutar) => Promise<boolean>;

interface Store {
  visao: Visao;
  usuario: Usuario;
  clinicas: Clinica[];
  recarregar: () => Promise<void>;
  aplicarVisao: (v: Visao) => void;
  executar: Executar;
  aviso: Aviso | null;
  avisar: (texto: string, erro?: boolean, acao?: Aviso['acao'], duracao?: number) => void;
  form: Formulario;
  abrirForm: (f: Formulario) => void;
  planoDe: (clinicaId: string) => Plano;
  escolherPlano: (clinicaId: string, p: Plano) => void;
  recentes: (clinicaId: string) => Recente[];
  lembrar: (clinicaId: string, r: Recente) => void;
  ultimaClinica: string | null;
  marcarClinica: (id: string) => void;
}
const Ctx = createContext<Store | null>(null);
const ler = (area: Storage, k: string) => { try { return JSON.parse(area.getItem(k) ?? 'null'); } catch { return null; } };
const gravar = (area: Storage, k: string, v: unknown) => { try { if (v === null) area.removeItem(k); else area.setItem(k, JSON.stringify(v)); } catch { /* armazenamento bloqueado: segue em memória */ } };

export function StoreProvider({ children, inicial }: { children: ReactNode; inicial: Visao }) {
  const { session } = useAuth();
  const [visao, setVisao] = useState(inicial);
  const [form, abrirForm] = useState<Formulario>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [planos, setPlanos] = useState<Record<string, Plano>>({});
  const [listaRecentes, setRecentes] = useState<Record<string, Recente[]>>({});
  const [ultimaClinica, setUltima] = useState<string | null>(() => ler(localStorage, `oncology:clinica:${session!.user.id}`));
  const timer = useRef<number>(undefined);
  const revisao = useRef(visao.revisao);
  revisao.current = visao.revisao;
  const usuarioId = session!.user.id;

  const avisar = useCallback((texto: string, erro = false, acao?: Aviso['acao'], duracao?: number) => {
    clearTimeout(timer.current);
    if (!texto) { setAviso(null); return; }
    setAviso({ texto, erro, acao });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAviso(null), duracao ?? (acao ? 7000 : erro ? 6000 : 3200));
  }, []);
  const recarregar = useCallback(async () => {
    const r = await apiFetch('/api/dados');
    if (!r.ok) throw new Error('Não foi possível carregar os dados. Tente novamente.');
    setVisao(await r.json());
  }, []);
  // outra aba salvou: ao voltar para esta, busca a versão nova
  useEffect(() => {
    const voltar = () => { if (document.visibilityState === 'visible') recarregar().catch(() => {}); };
    document.addEventListener('visibilitychange', voltar);
    return () => document.removeEventListener('visibilitychange', voltar);
  }, [recarregar]);

  const executar: Executar = useCallback(async (op, args, sucesso, opcoes) => {
    let r: Response;
    try { r = await apiFetch('/api/operacoes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, args, revisao: revisao.current, comDesfazer: !!opcoes?.desfazer, senha: opcoes?.senha }) }); }
    catch { avisar('Sem conexão com o servidor. Nada foi salvo.', true); return false; }
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 409) await recarregar().catch(() => {});
      avisar(corpo.error || 'Não foi possível salvar.', true);
      return false;
    }
    // já vale para a próxima operação, antes de a tela renderizar de novo (ex.: especialidade nova + ficha)
    revisao.current = corpo.visao.revisao;
    setVisao(corpo.visao);
    const token: string | undefined = corpo.desfazer;
    avisar(sucesso, false, token ? { rotulo: 'Desfazer', fazer: async () => {
      const d = await apiFetch('/api/operacoes/desfazer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
      const c = await d.json().catch(() => ({}));
      if (!d.ok) { avisar(c.error || 'Não dá mais para desfazer.', true); return; }
      setVisao(c.visao);
      avisar(opcoes?.desfeito ?? 'Alteração desfeita');
    } } : undefined);
    return true;
  }, [avisar, recarregar]);

  const planoDe = useCallback((clinicaId: string): Plano => {
    const p = clinicaId in planos ? planos[clinicaId] : ler(sessionStorage, `oncology:plano:${clinicaId}`);
    // rede apagada depois de escolhida deixa de valer
    return p && subtipoInfo(dadosDaClinica(visao.banco, clinicaId), p.subtipoId) ? p : null;
  }, [planos, visao.banco]);
  const escolherPlano = useCallback((clinicaId: string, p: Plano) => { setPlanos(x => ({ ...x, [clinicaId]: p })); gravar(sessionStorage, `oncology:plano:${clinicaId}`, p); }, []);
  const chaveRecentes = (clinicaId: string) => `oncology:recentes:${usuarioId}:${clinicaId}`;
  const recentes = useCallback((clinicaId: string): Recente[] => listaRecentes[clinicaId] ?? ler(localStorage, chaveRecentes(clinicaId)) ?? [], [listaRecentes]); // eslint-disable-line react-hooks/exhaustive-deps
  const lembrar = useCallback((clinicaId: string, r: Recente) => {
    const nova = lembrarRecente(recentes(clinicaId), r);
    setRecentes(x => ({ ...x, [clinicaId]: nova }));
    gravar(localStorage, chaveRecentes(clinicaId), nova);
  }, [recentes]); // eslint-disable-line react-hooks/exhaustive-deps
  const marcarClinica = useCallback((id: string) => { setUltima(id); gravar(localStorage, `oncology:clinica:${usuarioId}`, id); }, [usuarioId]);

  const usuario = visao.banco.usuarios.find(u => u.id === usuarioId) ?? { id: usuarioId, nome: session!.user.nome, login: session!.user.username, papel: session!.user.role as Usuario['papel'], clinicas: [] };
  const valor = useMemo<Store>(() => ({
    visao, usuario, clinicas: visao.banco.clinicas, recarregar, aplicarVisao: setVisao, executar, aviso, avisar, form, abrirForm,
    planoDe, escolherPlano, recentes, lembrar, ultimaClinica, marcarClinica,
  }), [visao, usuario, recarregar, executar, aviso, avisar, form, planoDe, escolherPlano, recentes, lembrar, ultimaClinica, marcarClinica]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useStore() { const s = useContext(Ctx); if (!s) throw new Error('StoreProvider ausente'); return s; }

// A clínica da rota (/unidades/:clinicaId/...) com os dados dela e o que o usuário pode fazer
export function useUnidade() {
  const { clinicaId = '' } = useParams();
  const s = useStore();
  const clinica = s.visao.banco.clinicas.find(c => c.id === clinicaId) ?? null;
  const dados: DadosClinica = useMemo(() => dadosDaClinica(s.visao.banco, clinicaId), [s.visao.banco, clinicaId]);
  const plano = clinica ? s.planoDe(clinica.id) : null;
  return {
    ...s, clinica, clinicaId, dados, plano,
    podeEditarAtual: !!clinica && podeEditar(s.usuario, clinica.id),
    escolherPlanoAtual: (p: Plano) => s.escolherPlano(clinicaId, p),
    // limpa o plano e avisa a busca (evento) para limpar o texto
    novaLigacao: () => { s.escolherPlano(clinicaId, null); window.dispatchEvent(new Event('oncology:nova-ligacao')); },
  };
}
