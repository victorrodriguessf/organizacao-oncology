// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Componentes de interface no visual do Organização Oncology. Comportamentos (seletor com busca,
// "atualizado há", destaque da busca, observação interna).
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronRight, Lock, Ribbon, Search, ShieldCheck, Stethoscope, X, LayoutGrid } from 'lucide-react';
import { DIAS, type DadosClinica } from './lib/modelo';
import { combina, DIAS_PARA_REVISAR, iniciais, subtipoInfo, tempoDesde, trechosDestaque, avisoSuspensao } from './lib/regras';

export type Tom = 'neutro' | 'verde' | 'exame' | 'aviso' | 'perigo' | 'escuro' | 'tumor';
export function Chip({ children, tom = 'neutro', solido = false, title }: { children: ReactNode; tom?: Tom; solido?: boolean; title?: string }) {
  return <span className={`chip chip-${tom}${solido ? ' solid' : ''}`} title={title}>{children}</span>;
}

// Divisões de tumor do profissional (oncologia), em destaque próprio
export function DivisoesTumor({ tumores, max, rotulo = false }: { tumores?: string[]; max?: number; rotulo?: boolean }) {
  if (!tumores?.length) return null;
  const mostrar = max ? tumores.slice(0, max) : tumores;
  const resto = tumores.length - mostrar.length;
  return <span className="tumor-row" aria-label={`Divisão de tumor: ${tumores.join(', ')}`}>
    {rotulo && <small>Divisão de tumor</small>}
    {mostrar.map(t => <Chip key={t} tom="tumor"><Ribbon size={12} />{t}</Chip>)}
    {resto > 0 && <Chip tom="tumor" title={tumores.slice(mostrar.length).join(', ')}>+{resto}</Chip>}
  </span>;
}

export function Empty({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return <div className="empty"><div className="empty-icon">{icon ?? <Search size={25} />}</div><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>;
}
export function SmallEmpty({ children }: { children: ReactNode }) { return <div className="small-empty">{children}</div>; }

export function Query({ value, onChange, placeholder, label, autoFocus, inputRef, hint }: { value: string; onChange: (v: string) => void; placeholder: string; label?: string; autoFocus?: boolean; inputRef?: React.Ref<HTMLInputElement>; hint?: ReactNode }) {
  return <label className="search-control"><Search size={17} /><input ref={inputRef} aria-label={label ?? placeholder} placeholder={placeholder} value={value} autoFocus={autoFocus} onChange={e => onChange(e.target.value)} />{value ? <button type="button" className="icon-button" aria-label="Limpar busca" onClick={() => onChange('')}><X size={15} /></button> : hint}</label>;
}

// Logo de clínica ou convênio; sem imagem, as iniciais sobre a cor
export function LogoMarca({ nome, logo, cor, tamanho = 'md' }: { nome: string; logo?: string; cor?: string; tamanho?: 'sm' | 'md' | 'lg' }) {
  return logo
    ? <span className={`brand-mark ${tamanho} with-image`}><img src={logo} alt="" /></span>
    : <span className={`brand-mark ${tamanho}`} style={{ background: cor ?? 'var(--primary)' }} aria-hidden="true">{iniciais(nome)}</span>;
}

// Foto do profissional quando houver; senão, as iniciais
export function Avatar({ nome, large = false, foto }: { nome: string; large?: boolean; foto?: string }) {
  return <div className={`person-avatar${large ? ' large' : ''}${foto ? ' with-photo' : ''}`} aria-hidden="true">{foto ? <img src={foto} alt="" loading="lazy" decoding="async" /> : iniciais(nome)}</div>;
}

export function Atualizado({ em, por }: { em?: string; por?: string }) {
  const tempo = em ? tempoDesde(em) : '';
  if (!em || !tempo) return null;
  const velho = (Date.now() - Date.parse(em)) / 86400000 > DIAS_PARA_REVISAR;
  return <Chip tom={velho ? 'aviso' : 'neutro'}>Atualizado {tempo}{por && ` por ${por}`}{velho && ' · pode estar desatualizado'}</Chip>;
}

export function ObservacaoInterna({ texto }: { texto?: string }) {
  if (!texto) return null;
  return <div className="internal-note"><Chip tom="escuro"><Lock size={11} />Interno</Chip><p>{texto}</p></div>;
}

// Destaca as palavras que começam com alguma palavra da busca
export function Destaque({ texto, q }: { texto: string; q: string }) {
  return <>{trechosDestaque(texto, q).map((t, i) => t.marca ? <mark key={i}>{t.t}</mark> : <span key={i}>{t.t}</span>)}</>;
}

// dia da semana de hoje no formato de DIAS ("Seg"…"Sáb"); domingo não tem atendimento
export function useHoje() { const [hoje, setHoje] = useState<string | null>(null); useEffect(() => setHoje(DIAS[new Date().getDay() - 1] ?? null), []); return hoje; }

export function PanelHeading({ icon, title, sub, tone = '', action }: { icon: ReactNode; title: string; sub?: string; tone?: string; action?: ReactNode }) {
  return <div className="panel-heading"><span className={`specialty-icon ${tone}`}>{icon}</span><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{action && <div className="panel-action">{action}</div>}</div>;
}

// Abre e fecha um bloco; o conteúdo sai do DOM quando fechado
export function Expand({ open, children }: { open: boolean; children: ReactNode }) { return open ? <div className="expand">{children}</div> : null; }

type Opcao = { id: string; texto: string; rotulo: ReactNode; grupo?: string };
// Lista com busca e teclado (↑ ↓ Enter Esc), no lugar do <select> quando há muitas opções
export function SeletorBusca({ valor, onChange, vazio, placeholder, atual, opcoes, grupos = {}, abertoInicial = false, onFechar, icone, rotulo }: {
  valor: string; onChange: (v: string) => void; vazio: string; placeholder: string; atual: ReactNode; opcoes: Opcao[];
  grupos?: Record<string, ReactNode>; abertoInicial?: boolean; onFechar?: () => void; icone?: ReactNode; rotulo: string;
}) {
  const [aberto, setAberto] = useState(abertoInicial);
  const [busca, setBusca] = useState('');
  const [ativa, setAtiva] = useState(0);
  const caixa = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const base = useId();
  const q = busca.trim();
  // com texto, a opção "qualquer" sai para o Enter cair no primeiro resultado
  const lista = [...(q ? [] : [{ id: '', texto: vazio, rotulo: vazio }]), ...opcoes.filter(o => combina(o.texto, q))];
  const fechar = (focar = false) => { setAberto(false); setBusca(''); onFechar?.(); if (focar) gatilho.current?.focus(); };
  const escolher = (id: string) => { onChange(id); fechar(true); };
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) fechar(); };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  });
  useEffect(() => { if (aberto) document.getElementById(`${base}-${ativa}`)?.scrollIntoView({ block: 'nearest' }); }, [aberto, ativa, base]);
  const alternar = () => { if (aberto) return fechar(); setAtiva(Math.max(0, lista.findIndex(o => o.id === valor))); setAberto(true); };
  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAtiva(a => Math.min(a + 1, lista.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAtiva(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && lista[ativa]) { e.preventDefault(); escolher(lista[ativa].id); }
  };
  let grupoAnterior: string | undefined;
  return <div className="combo" ref={caixa} onKeyDown={e => { if (e.key === 'Escape' && aberto) { e.preventDefault(); e.stopPropagation(); fechar(true); } }}>
    <button ref={gatilho} type="button" className={`combo-trigger${valor ? ' filled' : ''}`} onClick={alternar} aria-haspopup="listbox" aria-expanded={aberto} aria-label={`${rotulo}: ${valor ? '' : vazio}`}>
      {icone}<span className="combo-value">{valor ? atual : vazio}</span><ChevronDown size={15} />
    </button>
    {valor && <button type="button" className="icon-button combo-clear" aria-label={`Limpar ${rotulo.toLowerCase()}`} onClick={() => onChange('')}><X size={14} /></button>}
    {aberto && <div className="combo-pop">
      <label className="combo-search"><Search size={15} /><input value={busca} onChange={e => { setBusca(e.target.value); setAtiva(0); }} onKeyDown={tecla} placeholder={placeholder} autoFocus role="combobox" aria-label={placeholder} aria-expanded aria-controls={`${base}-lista`} aria-activedescendant={lista[ativa] ? `${base}-${ativa}` : undefined} /></label>
      <div id={`${base}-lista`} role="listbox" className="combo-list">
        {lista.length ? lista.map((o, n) => {
          const titulo = o.grupo && o.grupo !== grupoAnterior ? grupos[o.grupo] : null;
          grupoAnterior = o.grupo;
          return <div key={o.id || 'vazio'}>{titulo && <div className="combo-group">{titulo}</div>}<div id={`${base}-${n}`} role="option" aria-selected={o.id === valor} className={`combo-option${o.grupo ? ' nested' : ''}${o.id === valor ? ' selected' : n === ativa ? ' active' : ''}`} onMouseDown={e => e.preventDefault()} onClick={() => escolher(o.id)} onMouseMove={() => setAtiva(n)}><span>{o.rotulo}</span>{o.id === valor && <Check size={14} />}</div></div>;
        }) : <p className="combo-none">Nada encontrado para “{busca}”.</p>}
      </div>
    </div>}
  </div>;
}

// Convênio + rede numa lista só, agrupada por convênio
export function SeletorConvenio({ dados, valor, onChange, abertoInicial, onFechar, vazio = 'Qualquer convênio' }: { dados: DadosClinica; valor: string; onChange: (v: string) => void; abertoInicial?: boolean; onFechar?: () => void; vazio?: string }) {
  const info = valor ? subtipoInfo(dados, valor) : undefined;
  const grupos = Object.fromEntries(dados.convenios.map(c => [c.id, <><LogoMarca nome={c.nome} logo={c.logo} cor={c.cor} tamanho="sm" /><span>{c.nome}</span>{avisoSuspensao(c) && <Chip tom="perigo">{avisoSuspensao(c)}</Chip>}</>]));
  const opcoes = dados.convenios.flatMap(c => c.subtipos.map(s => ({ id: s.id, texto: `${c.nome} ${s.nome}`, rotulo: s.nome, grupo: c.id })));
  return <SeletorBusca rotulo="Convênio" valor={valor} onChange={onChange} vazio={vazio} placeholder="Buscar convênio ou plano…" icone={<ShieldCheck size={15} />} atual={info && <span><strong>{info.convenio.nome}</strong> · {info.subtipo.nome}</span>} opcoes={opcoes} grupos={grupos} abertoInicial={abertoInicial} onFechar={onFechar} />;
}

export function SeletorEspecialidade({ dados, valor, onChange }: { dados: DadosClinica; valor: string; onChange: (v: string) => void }) {
  return <SeletorBusca rotulo="Especialidade" valor={valor} onChange={onChange} vazio="Todas as especialidades" placeholder="Buscar especialidade…" icone={<LayoutGrid size={15} />} atual={<span>{dados.especialidades.find(e => e.id === valor)?.nome}</span>} opcoes={dados.especialidades.map(e => ({ id: e.id, texto: e.nome, rotulo: e.nome }))} />;
}

// Escolha entre poucas opções (Consulta / Exame)
export function Segmentado<T extends string>({ valor, onChange, opcoes, desativado, rotulo }: { valor: T; onChange: (v: T) => void; opcoes: { valor: T; rotulo: string }[]; desativado?: boolean; rotulo: string }) {
  return <div className="segmented" role="radiogroup" aria-label={rotulo} aria-disabled={desativado}>{opcoes.map(o => <button key={o.valor} type="button" role="radio" aria-checked={o.valor === valor} disabled={desativado} className={o.valor === valor ? 'active' : ''} onClick={() => onChange(o.valor)}>{o.rotulo}</button>)}</div>;
}

export function Linhas({ itens }: { itens: { rotulo: ReactNode; valor: ReactNode; tom?: Tom }[] }) {
  return <dl className="lines">{itens.map((x, i) => <div key={i}><dt>{x.rotulo}</dt><dd className={x.tom ? `tone-text-${x.tom}` : ''}>{x.valor}</dd></div>)}</dl>;
}

export function Indicadores({ children }: { children: ReactNode }) { return <div className="overview-numbers reveal">{children}</div>; }
export function Indicador({ icone, valor, rotulo, onClick }: { icone: ReactNode; valor: number; rotulo: string; onClick?: () => void }) {
  const conteudo = <>{icone}<strong>{valor}</strong><span>{rotulo}</span></>;
  return onClick ? <button type="button" onClick={onClick}>{conteudo}</button> : <div>{conteudo}</div>;
}

export function IconeEspecialidade() { return <Stethoscope size={21} />; }
export function Seta() { return <ChevronRight size={14} />; }

// Rodapé de confirmação dentro da tela (sem window.confirm)
export function Confirmar({ texto, confirmar, cancelar, rotulo = 'Confirmar', perigo = false }: { texto: ReactNode; confirmar: () => void; cancelar: () => void; rotulo?: string; perigo?: boolean }) {
  return <div className={`confirm-bar${perigo ? ' danger' : ''}`} role="alertdialog" aria-label="Confirmação"><p>{texto}</p><button type="button" className="button secondary" onClick={cancelar}>Cancelar</button><button type="button" className={`button ${perigo ? 'danger' : 'primary'}`} onClick={confirmar} autoFocus>{rotulo}</button></div>;
}
