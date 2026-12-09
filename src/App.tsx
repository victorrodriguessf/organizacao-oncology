// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { animate, createScope, stagger } from 'animejs';
import { AlertCircle, ArrowLeft, Building2, Check, ExternalLink, FileUp, FlaskConical, Info, KeyRound, LayoutGrid, LogOut, Menu, PanelLeftClose, RefreshCw, Search, ShieldCheck, UserCog, Users, X } from 'lucide-react';
import { apiFetch, useAuth } from './auth';
import type { Clinica, Visao } from './lib/modelo';
import { PAPEIS, podeCriarUsuario, podeEditar, podeGerenciarUnidades } from './lib/permissoes';
import { iniciais } from './lib/regras';
import { StoreProvider, useStore } from './store';
import { SeletorTema } from './tema';
import { Formularios } from './Formularios';
import { Inicio } from './paginas/Inicio';
import { Clinicas } from './paginas/Clinicas';
import { Usuarios } from './paginas/Usuarios';
import { ProfissionaisDaRede } from './paginas/ProfissionaisDaRede';
import { Unidade } from './paginas/Unidade';
import licenca from '../LICENSE?raw';

export const VERSAO = '2.0';

export default function App() {
  const [visao, setVisao] = useState<Visao | null>(null);
  const [error, setError] = useState('');
  const load = async (signal?: AbortSignal) => {
    const response = await apiFetch('/api/dados', { signal });
    if (!response.ok) throw new Error('Não foi possível carregar o guia comercial. Tente novamente.');
    setVisao(await response.json()); setError('');
  };
  useEffect(() => { const c = new AbortController(); load(c.signal).catch(e => { if (e.name !== 'AbortError') setError(e.message); }); return () => c.abort(); }, []);
  if (!visao) return <div className="loading">{error ? <><h1>Vamos tentar novamente?</h1><p role="alert">{error}</p><button className="button primary" onClick={() => load().catch(e => setError(e.message))}>Recarregar dados</button></> : <><span className="loading-ring" /><p>Preparando o guia da nossa rede…</p></>}</div>;
  return <StoreProvider inicial={visao}><Casca /></StoreProvider>;
}

// Marca do Oncology Group: só o símbolo, em branco sobre o azul
export function MarcaOncology() {
  return <span className="brand-symbol" aria-hidden="true"><span><img src="/logos/oncology.png" alt="" /></span></span>;
}

const lerMenu = () => { try { return localStorage.getItem('oncology:menu') !== 'fechado'; } catch { return true; } };

function Casca() {
  const { logout, session } = useAuth();
  const { usuario, visao, aviso, avisar, recarregar, abrirForm, form, ultimaClinica, clinicas } = useStore();
  const [leaving, setLeaving] = useState(false);
  const [menuAberto, setMenuAberto] = useState(lerMenu); // trilho largo ou só ícones (desktop)
  const [gaveta, setGaveta] = useState(false); // menu lateral no celular
  const location = useLocation();
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  // a clínica da rota ou a última usada: destino do Ctrl+K
  const naRota = location.pathname.match(/^\/unidades\/([^/]+)/)?.[1];
  const clinicaAtual = naRota ? decodeURIComponent(naRota) : clinicas.find(c => c.id === ultimaClinica)?.id ?? (clinicas.length === 1 ? clinicas[0].id : null);
  const clinica = clinicas.find(c => c.id === clinicaAtual);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const scope = createScope({ root }).add(() => { animate('.reveal', { opacity: [0, 1], translateY: [10, 0], duration: 450, delay: stagger(40), ease: 'out(3)' }); });
    return () => scope.revert();
  }, [location.pathname]);
  useEffect(() => { window.scrollTo(0, 0); setGaveta(false); }, [location.pathname]);
  useEffect(() => { try { localStorage.setItem('oncology:menu', menuAberto ? 'aberto' : 'fechado'); } catch { /* segue */ } }, [menuAberto]);
  useEffect(() => {
    if (!gaveta) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setGaveta(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [gaveta]);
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

  // "Voltar": histórico do app, ou a tela de unidades quando a página foi aberta direto
  const voltar = () => { if ((window.history.state?.idx ?? 0) > 0) navigate(-1); else navigate('/'); };
  const naInicial = location.pathname === '/';
  const exit = async () => { setLeaving(true); try { await logout(); } catch { avisar('Não foi possível sair. Tente novamente.', true); setLeaving(false); } };

  return <div className={`app-shell${menuAberto ? '' : ' rail'}${gaveta ? ' drawer-open' : ''}`} ref={root}>
    <a className="skip-link" href="#content">Pular para o conteúdo</a>
    <Lateral clinica={clinica} fechado={!menuAberto} alternar={() => setMenuAberto(a => !a)} fecharGaveta={() => setGaveta(false)} />
    {gaveta && <div className="drawer-backdrop" onClick={() => setGaveta(false)} aria-hidden="true" />}
    <div className="app-body">
      <header className="topbar">
        <button type="button" className="topbar-menu" onClick={() => setGaveta(true)} aria-label="Abrir menu" aria-expanded={gaveta}><Menu size={20} /></button>
        <Link to="/" className="guide-brand" aria-label="Oncology Group — início"><MarcaOncology /><span className="brand-name">Oncology<b>Group</b></span></Link>
        {!naInicial && <><span className="topbar-divider" aria-hidden="true" /><button type="button" className="back-button" onClick={voltar}><ArrowLeft size={16} />Voltar</button></>}
        <div className="header-actions">
          <button type="button" className="search-shortcut" onClick={irParaBusca} aria-label="Buscar (Ctrl K)"><Search size={16} /><span>Buscar na unidade…</span><kbd>Ctrl K</kbd></button>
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
        <footer className="guide-footer"><span>Oncology Group <i /> Pessoas. Conexões. Cuidado.</span><span className="guide-footer-credit">Desenvolvido originalmente por <a href="https://github.com/victorrodriguessf" target="_blank" rel="noreferrer">Victor Rodrigues · @victorrodriguessf</a></span><button className="text-button" onClick={() => recarregar().then(() => avisar('Dados atualizados.')).catch(e => avisar(e.message, true))}><RefreshCw size={14} />Atualizar dados</button></footer>
      </main>
    </div>
    {aviso && <div className={`toast${aviso.erro ? ' error' : ''}`} role={aviso.erro ? 'alert' : 'status'}>{aviso.erro ? <AlertCircle size={17} /> : <Check size={17} />}<span>{aviso.texto}</span>{aviso.acao && <button type="button" className="toast-action" onClick={aviso.acao.fazer}>{aviso.acao.rotulo}</button>}<button type="button" className="icon-button" aria-label="Fechar aviso" onClick={() => avisar('', false, undefined, 0)}><X size={14} /></button></div>}
    <Formularios />
  </div>;
}

// Menu lateral: trilho de ícones recolhível no desktop, gaveta no celular
function Lateral({ clinica, fechado, alternar, fecharGaveta }: { clinica?: Clinica; fechado: boolean; alternar: () => void; fecharGaveta: () => void }) {
  const { usuario, visao } = useStore();
  const location = useLocation();
  const base = clinica ? `/unidades/${encodeURIComponent(clinica.id)}` : '';
  const org = clinica && visao.banco.organizacoes.find(o => o.id === clinica.organizacaoId);
  const editar = !!clinica && podeEditar(usuario, clinica.id);
  const naUnidade = location.pathname.startsWith('/unidades/');
  const Item = ({ to, icone, children, end }: { to: string; icone: ReactNode; children: string; end?: boolean }) =>
    <NavLink to={to} end={end} title={fechado ? children : undefined} aria-label={fechado ? children : undefined}>{icone}<span>{children}</span></NavLink>;
  return <aside className="sidebar" aria-label="Menu lateral">
    <div className="sidebar-top">
      <button type="button" className="rail-toggle" onClick={() => { if (matchMedia('(max-width: 900px)').matches) fecharGaveta(); else alternar(); }} aria-label={fechado ? 'Expandir menu' : 'Recolher menu'} title={fechado ? 'Expandir menu' : 'Recolher menu'}>
        <span className="when-open"><PanelLeftClose size={19} /></span><span className="when-rail"><Menu size={20} /></span>
      </button>
      <span className="sidebar-title">Guia comercial</span>
    </div>
    {clinica && <Link to={base} className={`unit-switch${naUnidade ? ' here' : ''}`} title={fechado ? clinica.nome : undefined} style={{ '--unit-color': clinica.cor ?? 'var(--primary)' } as React.CSSProperties}>
      <span className="unit-switch-logo">{clinica.logo ? <img src={clinica.logo} alt="" /> : <b>{iniciais(clinica.nome)}</b>}</span>
      <span className="unit-switch-text"><small>{org && org.nome !== clinica.nome ? org.nome : 'Unidade atual'}</small><strong>{clinica.nome}</strong></span>
    </Link>}
    <nav className="side-nav" aria-label="Navegação principal">
      <p className="side-label">Rede</p>
      <Item to="/" end icone={<Building2 size={19} />}>Unidades</Item>
      <Item to="/profissionais" icone={<Users size={19} />}>Profissionais da rede</Item>
    </nav>
    {clinica && <nav className="side-nav" aria-label="Conteúdo da unidade">
      <p className="side-label">{clinica.nome}</p>
      <Item to={base} end icone={<Search size={19} />}>Busca rápida</Item>
      <Item to={`${base}/especialidades`} icone={<LayoutGrid size={19} />}>Especialidades</Item>
      <Item to={`${base}/convenios`} icone={<ShieldCheck size={19} />}>Convênios</Item>
      <Item to={`${base}/exames`} icone={<FlaskConical size={19} />}>Exames</Item>
      {editar && <Item to={`${base}/importar`} icone={<FileUp size={19} />}>Importar</Item>}
    </nav>}
    {(podeGerenciarUnidades(usuario) || podeCriarUsuario(usuario)) && <nav className="side-nav" aria-label="Administração">
      <p className="side-label">Administração</p>
      {podeGerenciarUnidades(usuario) && <Item to="/clinicas" icone={<Building2 size={19} />}>Gerenciar unidades</Item>}
      {podeCriarUsuario(usuario) && <Item to="/usuarios" icone={<UserCog size={19} />}>Usuários</Item>}
    </nav>}
    <div className="sidebar-foot" title={fechado ? `${PAPEIS[usuario.papel].rotulo} · ${usuario.nome}` : undefined}>
      <span className="role-dot" aria-hidden="true" />
      <span className="sidebar-foot-text"><strong>{PAPEIS[usuario.papel].rotulo}</strong><small>{usuario.nome}</small></span>
    </div>
  </aside>;
}

function MenuUsuario({ sair, saindo }: { sair: () => void; saindo: boolean }) {
  const { usuario, abrirForm } = useStore();
  const [aberto, setAberto] = useState(false);
  const [sobre, setSobre] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);
  const papel = PAPEIS[usuario.papel];
  return <div className="user-menu" ref={caixa}>
    <button type="button" className="user-button" onClick={() => setAberto(a => !a)} aria-haspopup="menu" aria-expanded={aberto} aria-label={`${usuario.nome}, ${papel.rotulo}`}>
      <span className="user-button-text"><strong>{usuario.nome}</strong><small>{papel.rotulo}</small></span>
      <span className="person-avatar solid" aria-hidden="true">{iniciais(usuario.nome)}</span>
    </button>
    {aberto && <div className="menu-pop user-pop" role="menu">
      <div className="menu-who">
        <span className="person-avatar solid large" aria-hidden="true">{iniciais(usuario.nome)}</span>
        <div><small>Você está como {papel.rotulo}</small><strong>{usuario.nome}</strong><small>{usuario.login} · {papel.descricao}</small></div>
      </div>
      <div className="menu-section"><span className="menu-section-label">Tema</span><SeletorTema /></div>
      <div className="menu-items">
        <button type="button" role="menuitem" onClick={() => { setAberto(false); abrirForm({ tipo: 'senha' }); }}><KeyRound size={17} />Trocar minha senha</button>
        <button type="button" role="menuitem" onClick={() => { setAberto(false); setSobre(true); }}><Info size={17} />Sobre o sistema</button>
        <button type="button" role="menuitem" className="danger" onClick={sair} disabled={saindo}><LogOut size={17} />{saindo ? 'Saindo…' : 'Sair'}</button>
      </div>
      <div className="menu-version">Organização Oncology · Versão {VERSAO}</div>
    </div>}
    {sobre && <SobreSistema fechar={() => setSobre(false)} />}
  </div>;
}

// Créditos e licença: o crédito ao autor original é exigido pelo LICENSE (itens 3 e 4) e não deve ser removido
function SobreSistema({ fechar }: { fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  return <dialog className="edit-dialog about-dialog" ref={ref} aria-labelledby="sobre-titulo" onCancel={e => { e.preventDefault(); fechar(); }} onClick={e => { if (e.target === ref.current) fechar(); }}>
    <div className="editor-heading"><div><span className="eyebrow">SOBRE O SISTEMA</span><h2 id="sobre-titulo">Organização Oncology — Guia Comercial</h2><p>Versão {VERSAO}</p></div><button type="button" className="icon-button" aria-label="Fechar" onClick={fechar}><X size={21} /></button></div>
    <div className="about-body">
      <div className="about-author">
        <span className="person-avatar solid large" aria-hidden="true">VR</span>
        <div>
          <small>Desenvolvido originalmente por</small>
          <strong>Victor Rodrigues</strong>
          <a href="https://github.com/victorrodriguessf" target="_blank" rel="noreferrer">@victorrodriguessf <ExternalLink size={13} /></a>
        </div>
      </div>
      <p>Copyright © 2026 Victor Rodrigues. Software protegido pela Lei nº 9.609/1998 (Lei do Software) e, subsidiariamente, pela Lei nº 9.610/1998 (Direitos Autorais).</p>
      <p>A <strong>Oncology Group</strong> está autorizada pelo autor a publicar, modificar e implantar este sistema em suas unidades, com a condição de manter o crédito ao autor original em tudo o que for feito a partir dele. A autorização não transfere a autoria.</p>
      <p className="about-note">Nomes, marcas e logotipos da Oncology Group e das clínicas pertencem aos seus titulares. Os dados exibidos são de responsabilidade de quem opera o sistema.</p>
      <details className="about-license"><summary>Ler a licença completa</summary><pre>{licenca}</pre></details>
    </div>
    <div className="editor-actions about-actions"><button type="button" className="button primary" onClick={fechar} autoFocus>Fechar</button></div>
  </dialog>;
}
