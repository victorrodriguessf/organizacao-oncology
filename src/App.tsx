// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { animate, createScope, stagger } from 'animejs';
import { AlertCircle, Check, KeyRound, LogOut, RefreshCw, Search, UserRound, X } from 'lucide-react';
import { apiFetch, useAuth } from './auth';
import type { Visao } from './lib/modelo';
import { PAPEIS, podeCriarUsuario, podeGerenciarUnidades } from './lib/permissoes';
import { StoreProvider, useStore } from './store';
import { Formularios } from './Formularios';
import { Avatar } from './ui';
import { Inicio } from './paginas/Inicio';
import { Clinicas } from './paginas/Clinicas';
import { Usuarios } from './paginas/Usuarios';
import { ProfissionaisDaRede } from './paginas/ProfissionaisDaRede';
import { Unidade } from './paginas/Unidade';

export default function App() {
  const [visao, setVisao] = useState<Visao | null>(null);
  const [error, setError] = useState('');
  const load = async (signal?: AbortSignal) => {
    const response = await apiFetch('/api/dados', { signal });
    if (!response.ok) throw new Error('Não foi possível carregar o guia da rede. Tente novamente.');
    setVisao(await response.json()); setError('');
  };
  useEffect(() => { const c = new AbortController(); load(c.signal).catch(e => { if (e.name !== 'AbortError') setError(e.message); }); return () => c.abort(); }, []);
  if (!visao) return <div className="loading">{error ? <><h1>Vamos tentar novamente?</h1><p role="alert">{error}</p><button className="button primary" onClick={() => load().catch(e => setError(e.message))}>Recarregar dados</button></> : <><span className="loading-ring" /><p>Preparando o guia da nossa rede…</p></>}</div>;
  return <StoreProvider inicial={visao}><Casca /></StoreProvider>;
}

function Casca() {
  const { logout, session } = useAuth();
  const { usuario, visao, aviso, avisar, recarregar, abrirForm, form, ultimaClinica, clinicas } = useStore();
  const [leaving, setLeaving] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  // a clínica da rota ou a última usada: destino do Ctrl+K
  const naRota = location.pathname.match(/^\/unidades\/([^/]+)/)?.[1];
  const clinicaAtual = naRota ? decodeURIComponent(naRota) : clinicas.find(c => c.id === ultimaClinica)?.id ?? (clinicas.length === 1 ? clinicas[0].id : null);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const scope = createScope({ root }).add(() => { animate('.reveal', { opacity: [0, 1], translateY: [12, 0], duration: 500, delay: stagger(45), ease: 'out(3)' }); });
    return () => scope.revert();
  }, [location.pathname]);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);
  // senha inicial: pede a troca uma vez por sessão
  const pediuSenha = useRef(false);
  useEffect(() => { if (session?.trocarSenha && !pediuSenha.current) { pediuSenha.current = true; abrirForm({ tipo: 'senha' }); } }, [session?.trocarSenha, abrirForm]);

  // Ctrl+K (ou "/" fora de campo de texto) leva à busca da unidade e foca o campo
  const irParaBusca = () => {
    if (!clinicaAtual) { avisar('Escolha uma unidade para buscar.', true); navigate('/'); return; }
    const destino = `/unidades/${encodeURIComponent(clinicaAtual)}`;
    if (location.pathname !== destino) navigate(destino);
    window.setTimeout(() => window.dispatchEvent(new Event('oncology:focar-busca')), 0);
  };
  const ir = useRef(irParaBusca); ir.current = irParaBusca;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      const emCampo = !!alvo && (['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName) || alvo.isContentEditable);
      const atalho = ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !emCampo && !e.ctrlKey && !e.metaKey);
      if (!atalho || form) return;
      e.preventDefault(); ir.current();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [form]);

  const exit = async () => { setLeaving(true); try { await logout(); } catch { avisar('Não foi possível sair. Tente novamente.', true); setLeaving(false); } };
  return <div className="guide-app" ref={root}>
    <a className="skip-link" href="#content">Pular para o conteúdo</a>
    <header className="guide-header">
      <Link to="/" className="guide-brand" aria-label="Oncology Group — início"><img src="/logos/oncology.png" alt="Oncology Group" /><span /><div>Guia da rede<small>PROFISSIONAIS, CONVÊNIOS E EXAMES</small></div></Link>
      <nav aria-label="Navegação principal">
        <NavLink to="/" end>Unidades</NavLink>
        {clinicaAtual && <NavLink to={`/unidades/${encodeURIComponent(clinicaAtual)}`} className={() => naRota ? 'active' : ''}>Atendimento</NavLink>}
        <NavLink to="/profissionais">Profissionais</NavLink>
        {podeGerenciarUnidades(usuario) && <NavLink to="/clinicas">Gerenciar unidades</NavLink>}
        {podeCriarUsuario(usuario) && <NavLink to="/usuarios">Usuários</NavLink>}
      </nav>
      <div className="header-actions">
        <button type="button" className="search-shortcut" onClick={irParaBusca} aria-label="Buscar (Ctrl K)"><Search size={16} /><span>Buscar</span><kbd>Ctrl K</kbd></button>
        <MenuUsuario sair={exit} saindo={leaving} />
      </div>
    </header>
    {visao.demonstracao && <div className="demo-ribbon" role="note">Instalação de demonstração: os dados são fictícios e ficam em data-demo/, separados da base real.</div>}
    <main id="content" className="guide-main">
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/clinicas" element={<Clinicas />} />
        <Route path="/usuarios" element={<Usuarios />} />
        <Route path="/profissionais" element={<ProfissionaisDaRede />} />
        <Route path="/unidades/:clinicaId/*" element={<Unidade />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <footer className="guide-footer"><span>Oncology Group <i /> Pessoas. Conexões. Cuidado.</span><span className="guide-footer-credit">Desenvolvido originalmente por <a href="https://github.com/victorrodriguessf" target="_blank" rel="noreferrer">Victor Rodrigues · @victorrodriguessf</a></span><button className="text-button" onClick={() => recarregar().then(() => avisar('Dados atualizados.')).catch(e => avisar(e.message, true))}><RefreshCw size={13} />Atualizar dados</button></footer>
    </main>
    {aviso && <div className={`toast${aviso.erro ? ' error' : ''}`} role={aviso.erro ? 'alert' : 'status'}>{aviso.erro ? <AlertCircle size={17} /> : <Check size={17} />}<span>{aviso.texto}</span>{aviso.acao && <button type="button" className="toast-action" onClick={aviso.acao.fazer}>{aviso.acao.rotulo}</button>}<button type="button" className="icon-button" aria-label="Fechar aviso" onClick={() => avisar('', false, undefined, 0)}><X size={14} /></button></div>}
    <Formularios />
  </div>;
}

function MenuUsuario({ sair, saindo }: { sair: () => void; saindo: boolean }) {
  const { usuario, abrirForm } = useStore();
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);
  return <div className="user-menu" ref={caixa}>
    <button type="button" className="user-button" onClick={() => setAberto(a => !a)} aria-haspopup="menu" aria-expanded={aberto} aria-label={`${usuario.nome}, ${PAPEIS[usuario.papel].rotulo}`}><Avatar nome={usuario.nome} /><span><strong>{usuario.nome}</strong><small>{PAPEIS[usuario.papel].rotulo}</small></span></button>
    {aberto && <div className="menu-pop" role="menu">
      <div className="menu-who"><UserRound size={15} /><div><strong>{usuario.nome}</strong><small>{usuario.login} · {PAPEIS[usuario.papel].descricao}</small></div></div>
      <button type="button" role="menuitem" onClick={() => { setAberto(false); abrirForm({ tipo: 'senha' }); }}><KeyRound size={15} />Trocar minha senha</button>
      <button type="button" role="menuitem" onClick={sair} disabled={saindo}><LogOut size={15} />{saindo ? 'Saindo…' : 'Sair'}</button>
    </div>}
  </div>;
}
