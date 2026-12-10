// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Tudo o que acontece dentro de uma clínica: abas, troca de unidade, cadastro rápido, ligação atual e painel do exame.
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Building2, ChevronRight, Edit3, FileUp, FlaskConical, Hash, LayoutGrid, Mail, MapPin, Phone, PhoneCall, Plus, Search, ShieldCheck, Stethoscope, UserRound } from 'lucide-react';
import { useStore, useUnidade, type Formulario } from '../store';
import { podeGerenciarUnidades, podeVer } from '../lib/permissoes';
import { enderecoEmLinha, formatarCnpj, formatarTelefone, subtipoInfo } from '../lib/regras';
import type { Clinica } from '../lib/modelo';
import { Empty, LogoMarca, SeletorBusca, SeletorConvenio } from '../ui';
import { PainelExame } from '../PainelExame';
import { unidadeLink } from './Inicio';
import { Busca } from './Busca';
import { Especialidades } from './Especialidades';
import { Convenios } from './Convenios';
import { Convenio } from './Convenio';
import { Exames } from './Exames';
import { Profissional } from './Profissional';
import { Importar } from './Importar';

export function Breadcrumb({ children }: { children?: React.ReactNode }) { return <nav className="breadcrumbs" aria-label="Caminho de navegação"><Link to="/">Unidades</Link>{children}</nav>; }
export function Crumb({ children, to }: { children: React.ReactNode; to?: string }) { return <><ChevronRight size={13} />{to ? <Link to={to}>{children}</Link> : <span aria-current="page">{children}</span>}</>; }

export function Unidade() {
  const u = useUnidade();
  const { clinica, clinicaId, dados, usuario, visao, marcarClinica, podeEditarAtual, abrirForm } = u;
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => { if (clinica) marcarClinica(clinica.id); }, [clinica?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!clinica) return <Empty title={podeVer(usuario, clinicaId) ? 'Unidade não encontrada' : 'Você não tem acesso a esta unidade'} icon={<Building2 size={25} />} action={<Link className="button primary" to="/">Voltar às unidades</Link>}>Escolha uma das unidades liberadas para o seu usuário.</Empty>;
  const org = visao.banco.organizacoes.find(o => o.id === clinica.organizacaoId);
  const base = unidadeLink(clinica.id);
  const trocar = (id: string) => {
    if (!id || id === clinica.id) return;
    // ficha e convênio são da clínica: na outra unidade, volta para a mesma aba
    const resto = location.pathname.slice(base.length).replace(/^\/(profissionais|convenios)\/.+$/, m => m.startsWith('/convenios') ? '/convenios' : '');
    navigate(unidadeLink(id, resto));
  };
  return <>
    <Breadcrumb><Crumb>{clinica.nome}</Crumb></Breadcrumb>
    <section className="unit-banner compact reveal" style={{ '--unit-color': clinica.cor ?? 'var(--primary)' } as React.CSSProperties}>
      <div className="unit-banner-logo">{clinica.logo ? <img src={clinica.logo} alt={clinica.nome} /> : <LogoMarca nome={clinica.nome} cor={clinica.cor} tamanho="lg" />}</div>
      <div className="unit-banner-copy"><span className="eyebrow">{org && org.nome !== clinica.nome ? org.nome : 'Unidade da rede'}</span><h1>{clinica.nome}</h1>{(clinica.razaoSocial || clinica.cnpj) && <p>{clinica.razaoSocial}{clinica.cnpj ? ` · CNPJ ${formatarCnpj(clinica.cnpj)}` : ''}</p>}
        <div className="unit-banner-meta"><span><UserRound size={14} /><b>{dados.profissionais.length}</b> profissionais</span><span><Stethoscope size={14} /><b>{dados.especialidades.length}</b> especialidades</span><span><ShieldCheck size={14} /><b>{dados.convenios.length}</b> convênios</span><span><FlaskConical size={14} /><b>{dados.exames.length}</b> exames</span></div>
        <ContatosUnidade clinica={clinica} /></div>
      <div className="unit-banner-side">
        {u.clinicas.length > 1 && <SeletorBusca rotulo="Trocar de unidade" valor={clinica.id} onChange={trocar} vazio="Trocar de unidade" placeholder="Buscar unidade…" icone={<Building2 size={15} />} atual={<span>Trocar de unidade</span>}
          opcoes={u.clinicas.filter(c => c.id !== clinica.id).map(c => ({ id: c.id, texto: `${c.nome} ${visao.banco.organizacoes.find(o => o.id === c.organizacaoId)?.nome ?? ''}`, rotulo: c.nome, grupo: c.organizacaoId }))}
          grupos={Object.fromEntries(visao.banco.organizacoes.map(o => [o.id, <span key={o.id}>{o.nome}</span>]))} />}
        <div className="heading-actions">
          {podeGerenciarUnidades(usuario) && podeEditarAtual && <button className="button secondary" onClick={() => abrirForm({ tipo: 'clinica', id: clinica.id })}><Edit3 size={15} />Dados da unidade</button>}
          {podeEditarAtual && <MenuCadastrar clinicaId={clinica.id} />}
        </div>
      </div>
    </section>
    <div className="unit-nav">
      <nav aria-label="Seções da unidade" className="unit-tabs">
        <NavLink end to={base}><Search size={16} />Busca rápida</NavLink>
        <NavLink to={`${base}/especialidades`}><LayoutGrid size={16} />Especialidades</NavLink>
        <NavLink to={`${base}/convenios`}><ShieldCheck size={16} />Convênios</NavLink>
        <NavLink to={`${base}/exames`}><FlaskConical size={16} />Exames</NavLink>
        {podeEditarAtual && <NavLink to={`${base}/importar`}><FileUp size={16} />Importar</NavLink>}
      </nav>
    </div>
    {!/\/importar$/.test(location.pathname) && <FaixaPlano />}
    <Routes>
      <Route index element={<Busca />} />
      <Route path="especialidades" element={<Especialidades />} />
      <Route path="convenios" element={<Convenios />} />
      <Route path="convenios/:convenioId" element={<Convenio />} />
      <Route path="exames" element={<Exames />} />
      <Route path="profissionais/:profissionalId" element={<Profissional />} />
      <Route path="importar" element={<Importar />} />
      <Route path="*" element={<Empty title="Página não encontrada" action={<Link className="button primary" to={base}>Ir para a busca</Link>} />} />
    </Routes>
    <PainelExame />
  </>;
}

function MenuCadastrar({ clinicaId }: { clinicaId: string }) {
  const { abrirForm } = useStore();
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);
  const opcoes: { tipo: 'profissional' | 'exame' | 'convenio' | 'especialidade'; rotulo: string; icone: React.ReactNode }[] = [
    { tipo: 'profissional', rotulo: 'Profissional', icone: <UserRound size={15} /> }, { tipo: 'exame', rotulo: 'Exame', icone: <FlaskConical size={15} /> },
    { tipo: 'convenio', rotulo: 'Convênio', icone: <ShieldCheck size={15} /> }, { tipo: 'especialidade', rotulo: 'Especialidade', icone: <Stethoscope size={15} /> },
  ];
  return <div className="add-menu" ref={caixa}>
    <button type="button" className="button primary" aria-haspopup="menu" aria-expanded={aberto} onClick={() => setAberto(a => !a)}><Plus size={15} />Cadastrar</button>
    {aberto && <div className="menu-pop" role="menu">{opcoes.map(o => <button key={o.tipo} type="button" role="menuitem" onClick={() => { setAberto(false); abrirForm({ tipo: o.tipo, clinicaId } as Formulario); }}>{o.icone}{o.rotulo}</button>)}</div>}
  </div>;
}

// O plano do paciente da ligação atual, visível em todas as telas da unidade
function FaixaPlano() {
  const { dados, plano, escolherPlanoAtual, novaLigacao } = useUnidade();
  const [trocando, setTrocando] = useState(false);
  const info = plano && subtipoInfo(dados, plano.subtipoId);
  if (!plano || !info) return null;
  // "Unimed · Unimed Intercâmbio" vira só "Unimed Intercâmbio"
  const repete = info.subtipo.nome.toLowerCase().startsWith(info.convenio.nome.toLowerCase());
  return <div className="call-bar" role="region" aria-label="Ligação atual">
    <span className="call-icon"><PhoneCall size={17} /></span>
    <LogoMarca nome={info.convenio.nome} logo={info.convenio.logo} cor={info.convenio.cor} tamanho="sm" />
    <p><small>Ligação atual · {plano.tipo === 'consulta' ? 'Consulta' : 'Exame'}</small>{repete ? <strong>{info.subtipo.nome}</strong> : <><strong>{info.convenio.nome}</strong> · {info.subtipo.nome}</>}</p>
    {trocando ? <div className="call-switch"><SeletorConvenio dados={dados} valor={plano.subtipoId} abertoInicial onFechar={() => setTrocando(false)} onChange={v => escolherPlanoAtual(v ? { subtipoId: v, tipo: plano.tipo } : null)} /></div>
      : <button type="button" className="call-button" onClick={() => setTrocando(true)}>Trocar plano</button>}
    <button type="button" className="call-button strong" onClick={novaLigacao}><PhoneCall size={14} />Nova ligação</button>
  </div>;
}

// endereço, telefones, e-mail e CNES: para a recepção passar ao paciente
function ContatosUnidade({ clinica }: { clinica: Clinica }) {
  const endereco = enderecoEmLinha(clinica.endereco);
  if (!endereco && !clinica.contatos?.length && !clinica.email && !clinica.cnes) return null;
  const mapa = endereco && `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco.replace(/ · /g, ', '))}`;
  return <div className="unit-contact">
    {endereco && <a href={mapa} target="_blank" rel="noreferrer" title="Abrir no mapa"><MapPin size={14} />{endereco}</a>}
    {clinica.contatos?.map((c, i) => <a key={i} href={`tel:${c.telefone.replace(/[^\d+]/g, '')}`}><Phone size={14} />{c.rotulo && <small>{c.rotulo}</small>}{formatarTelefone(c.telefone)}</a>)}
    {clinica.email && <a href={`mailto:${clinica.email}`}><Mail size={14} />{clinica.email}</a>}
    {clinica.cnes && <span><Hash size={14} />CNES {clinica.cnes}</span>}
  </div>;
}
