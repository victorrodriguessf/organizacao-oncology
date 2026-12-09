// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Painel lateral do exame (?exame=id). Preparo, cobertura e profissionais que realizam.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight, ClipboardList, Copy, Edit3, FlaskConical, Info, ShieldCheck, TriangleAlert, UserRound, X } from 'lucide-react';
import type { DadosClinica, Exame, Profissional } from './lib/modelo';
import { atende, combina, coberturaDaBusca, especialidadesDo, subtipoInfo } from './lib/regras';
import { useUnidade } from './store';
import { Atualizado, Avatar, Chip, LogoMarca, ObservacaoInterna, Query, SmallEmpty, useHoje } from './ui';
import { AtendeHoje, fichaLink, useExameAberto } from './cartoes';

export function PainelExame() {
  const { dados } = useUnidade();
  const { exameId, abrirExame } = useExameAberto();
  const ex = exameId ? dados.exames.find(e => e.id === exameId) : undefined;
  const painel = useRef<HTMLElement>(null);
  const antes = useRef<Element | null>(null);
  useEffect(() => {
    if (!ex) return;
    antes.current = document.activeElement;
    painel.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.edit-dialog')) abrirExame(null); };
    document.addEventListener('keydown', esc);
    document.body.classList.add('panel-open');
    return () => { document.removeEventListener('keydown', esc); document.body.classList.remove('panel-open'); (antes.current as HTMLElement | null)?.focus?.(); };
  }, [ex?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ex) return null;
  return <div className="side-panel-layer">
    <div className="side-panel-backdrop" onClick={() => abrirExame(null)} />
    <aside className="side-panel" role="dialog" aria-modal="true" aria-labelledby="painel-exame-titulo" tabIndex={-1} ref={painel}>
      <header className="side-panel-head"><span className="specialty-icon exam"><FlaskConical size={20} /></span><div><span className="eyebrow">EXAME{ex.categoria ? ` / ${ex.categoria.toUpperCase()}` : ''}</span><h2 id="painel-exame-titulo">{ex.nome}</h2>{ex.codigo && <p>Código {ex.codigo}</p>}</div><button type="button" className="icon-button" aria-label="Fechar" onClick={() => abrirExame(null)}><X size={18} /></button></header>
      <FichaExame key={ex.id} ex={ex} />
    </aside>
  </div>;
}

function FichaExame({ ex }: { ex: Exame }) {
  const { dados, plano, podeEditarAtual, abrirForm, avisar, clinicaId } = useUnidade();
  const info = plano ? subtipoInfo(dados, plano.subtipoId) : undefined;
  const cobre = !!plano && ex.subtipos.includes(plano.subtipoId);
  const quemFaz = dados.profissionais.filter(p => p.exames.includes(ex.id));
  const copiar = async () => {
    const texto = [
      ex.nome,
      ex.preparo.length ? `Preparo:\n${ex.preparo.map((x, i) => `${i + 1}. ${x}`).join('\n')}` : '',
      ex.documentos ? `Trazer: ${ex.documentos}` : '',
      ex.valor ? `Valor particular: ${ex.valor}` : '',
      ex.observacoes ? `Observações: ${ex.observacoes}` : '',
    ].filter(Boolean).join('\n\n');
    try { await navigator.clipboard.writeText(texto); avisar('Orientações copiadas'); } catch { avisar('Não foi possível copiar', true); }
  };
  return <div className="side-panel-body">
    {plano && info && <div className={`plan-answer ${cobre ? 'yes' : 'no'}`}>
      <LogoMarca nome={info.convenio.nome} logo={info.convenio.logo} cor={info.convenio.cor} tamanho="lg" />
      <div><small>{info.convenio.nome} · {info.subtipo.nome}</small><strong>{cobre ? <Check size={20} /> : <X size={20} />}{cobre ? 'O plano cobre este exame' : 'O plano não cobre este exame'}</strong></div>
    </div>}
    <section className="panel price-panel">
      <div><span className="eyebrow">VALOR PARTICULAR</span>{ex.valor ? <p className="price">{ex.valor}</p> : <p className="price muted">Consulte a recepção</p>}<Atualizado em={ex.atualizadoEm} por={ex.atualizadoPor} /></div>
      <div className="panel-buttons"><button type="button" className="button primary" onClick={copiar}><Copy size={15} />Copiar orientações</button>{podeEditarAtual && <button type="button" className="button secondary" onClick={() => abrirForm({ tipo: 'exame', id: ex.id, clinicaId })}><Edit3 size={15} />Editar</button>}</div>
    </section>
    {ex.observacoes && <div className="info-note warm"><Info size={17} /><p>{ex.observacoes}</p></div>}
    <ObservacaoInterna texto={ex.observacoesInternas} />
    <section className="panel-section"><h3><ShieldCheck size={17} />Convênios que cobrem</h3><ConveniosDoExame ex={ex} dados={dados} /></section>
    <section className="panel-section"><h3><ClipboardList size={17} />Preparo do paciente</h3>
      {ex.preparo.length ? <ol className="prep-steps">{ex.preparo.map((passo, k) => <li key={k}><span>{k + 1}</span>{passo}</li>)}</ol> : !ex.documentos && <SmallEmpty>Sem preparo cadastrado.</SmallEmpty>}
      {ex.documentos && <div className="bring-note"><small>Trazer</small><strong>{ex.documentos}</strong></div>}
    </section>
    <section className="panel-section"><h3><UserRound size={17} />Quem realiza ({quemFaz.length})</h3><MedicosDoExame ex={ex} dados={dados} cobre={cobre} /></section>
  </div>;
}

// Pesquisa qualquer convênio da clínica para saber se cobre o exame
function ConveniosDoExame({ ex, dados }: { ex: Exame; dados: DadosClinica }) {
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState<string | null>(null);
  const porConvenio = useMemo(() => dados.convenios.map(c => ({ c, subs: c.subtipos.filter(s => ex.subtipos.includes(s.id)) })).filter(x => x.subs.length), [dados.convenios, ex.subtipos]);
  const q = busca.trim();
  const achados = useMemo(() => q ? coberturaDaBusca(dados.convenios, s => ex.subtipos.includes(s.id), q) : null, [dados.convenios, ex.subtipos, q]);
  if (!dados.convenios.length) return <SmallEmpty>Nenhum convênio cadastrado nesta clínica.</SmallEmpty>;
  return <div className="checker">
    <Query value={busca} onChange={setBusca} placeholder={`O convênio cobre? Pesquise (${porConvenio.length} credenciados)`} />
    {achados ? (achados.length ? <div className="checker-list">{achados.map(({ convenio: c, cobre, naoCobre }) => <div key={c.id} className={`checker-item${cobre.length ? '' : ' faded'}`}>
      <div className="checker-row"><LogoMarca nome={c.nome} logo={c.logo} cor={c.cor} tamanho="sm" /><strong>{c.nome}</strong>{cobre.length ? <Chip tom="verde"><Check size={12} />Cobre ({cobre.length})</Chip> : <Chip>Não cobre este exame</Chip>}</div>
      {cobre.length > 0 && <div className="chip-row">{cobre.map(s => <Chip key={s.id} tom="verde">{s.nome}</Chip>)}</div>}
      {naoCobre.length > 0 && cobre.length > 0 && <div className="chip-row muted"><small>Demais redes sem cobertura:</small>{naoCobre.map(s => <Chip key={s.id}>{s.nome}</Chip>)}</div>}
    </div>)}</div> : <SmallEmpty>Nenhum convênio ou rede com “{q}” nesta unidade.</SmallEmpty>)
      : porConvenio.length ? <div className="checker-list">{porConvenio.map(({ c, subs }) => {
        const sel = aberto === c.id;
        return <div key={c.id} className={`checker-item${sel ? ' open' : ''}`}><button type="button" className="checker-row" aria-expanded={sel} onClick={() => setAberto(sel ? null : c.id)}><LogoMarca nome={c.nome} logo={c.logo} cor={c.cor} tamanho="sm" /><strong>{c.nome}</strong><Chip tom="verde">{subs.length} {subs.length === 1 ? 'rede' : 'redes'}</Chip><ChevronDown size={15} className="chevron" /></button>
          {sel && <div className="chip-row">{subs.map(s => <Chip key={s.id} tom="verde">{s.nome}</Chip>)}</div>}</div>;
      })}</div> : <SmallEmpty>Nenhum convênio vinculado a este exame (apenas particular). Use a busca acima para verificar qualquer convênio da clínica.</SmallEmpty>}
  </div>;
}

function MedicosDoExame({ ex, dados, cobre }: { ex: Exame; dados: DadosClinica; cobre: boolean }) {
  const [busca, setBusca] = useState('');
  const q = busca.trim();
  const hoje = useHoje();
  const quemFaz = dados.profissionais.filter(p => p.exames.includes(ex.id));
  const nomeEsp = (p: Profissional) => especialidadesDo(p).map(id => dados.especialidades.find(e => e.id === id)?.nome).filter(Boolean).join(' · ');
  const achados = q ? dados.profissionais.filter(p => combina(p.nome, q)) : null;
  return <div className="checker">
    <Query value={busca} onChange={setBusca} placeholder={`O médico realiza? Pesquise (${quemFaz.length} vinculados)`} />
    {achados ? (achados.length ? <div className="checker-list">{achados.map(p => {
      const faz = p.exames.includes(ex.id);
      return <div key={p.id} className={`checker-item${faz ? '' : ' faded'}`}><div className="checker-row"><Avatar nome={p.nome} foto={p.foto} /><span className="checker-name"><strong>{p.nome}</strong><small>{nomeEsp(p)}</small></span>{faz ? <Chip tom="verde"><Check size={12} />Realiza este exame</Chip> : <Chip>Não vinculado</Chip>}</div>
        {faz && <div className="chip-row">{!!hoje && p.horarios.some(h => h.dia === hoje) && <AtendeHoje />}{p.restricoes.length > 0 && <Chip tom="aviso">{p.restricoes.length === 1 ? '1 restrição' : `${p.restricoes.length} restrições`}</Chip>}<Link className="text-button" to={fichaLink(p.clinicaId, p.id)}>Ver ficha<ChevronRight size={14} /></Link></div>}</div>;
    })}</div> : <SmallEmpty>Nenhum profissional com “{q}” nesta clínica.</SmallEmpty>)
      : quemFaz.length ? <div className="checker-list">{quemFaz.map(p => <QuemRealiza key={p.id} p={p} cobre={cobre} nomeEsp={nomeEsp(p)} />)}</div>
        : <SmallEmpty>Nenhum profissional vinculado a este exame. Use a busca acima para verificar qualquer médico.</SmallEmpty>}
  </div>;
}

function QuemRealiza({ p, cobre, nomeEsp }: { p: Profissional; cobre: boolean; nomeEsp: string }) {
  const { dados, plano } = useUnidade();
  const [aberto, setAberto] = useState(false);
  const hoje = useHoje();
  const rede = plano ? subtipoInfo(dados, plano.subtipoId)?.subtipo : undefined;
  const semNotas = !p.observacoes && !p.observacoesInternas && !p.restricoes.length && !p.idadeMinima;
  return <div className={`checker-item${aberto ? ' open' : ''}`}>
    <button type="button" className="checker-row" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
      <Avatar nome={p.nome} foto={p.foto} /><span className="checker-name"><strong>{p.nome}</strong><small>{nomeEsp}</small>
        <span className="chip-row">{!!hoje && p.horarios.some(h => h.dia === hoje) && <AtendeHoje />}{p.restricoes.length > 0 && <Chip tom="aviso">{p.restricoes.length === 1 ? '1 restrição' : `${p.restricoes.length} restrições`}</Chip>}
          {plano && rede && cobre && (atende(p, plano.subtipoId, 'exame') ? <Chip tom="verde">Faz pelo {rede.nome}</Chip> : <Chip tom="perigo">Não faz pelo {rede.nome}</Chip>)}</span></span>
      <ChevronDown size={15} className="chevron" />
    </button>
    {aberto && <div className="checker-detail">
      {p.idadeMinima && <Chip>A partir de {p.idadeMinima} anos</Chip>}
      {p.restricoes.map((r, k) => { const i = r.subtipoId ? subtipoInfo(dados, r.subtipoId) : undefined; return <p key={k} className="restriction-line"><TriangleAlert size={14} /><span>{r.texto}{i && <small> · {i.convenio.nome} · {i.subtipo.nome}</small>}</span></p>; })}
      {p.observacoes && <p className="note-text">{p.observacoes}</p>}
      <ObservacaoInterna texto={p.observacoesInternas} />
      {semNotas && <small className="muted">Sem observações cadastradas.</small>}
      <Link className="text-button" to={fichaLink(p.clinicaId, p.id)}>Abrir ficha do médico<ChevronRight size={14} /></Link>
    </div>}
  </div>;
}
