// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Ficha do profissional na unidade. Resposta ao plano do paciente, checador de convênios, "Copiar ficha",
// horários e observações editáveis na própria ficha, registro profissional, origem na planilha
// e outros vínculos.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowUpRight, Check, ChevronDown, ChevronRight, ClipboardList, Clock, Copy, Edit3, FileSpreadsheet, FlaskConical, NotebookPen, ShieldCheck, TriangleAlert, UserX, Wallet, X } from 'lucide-react';
import { useUnidade } from '../store';
import { DIAS, type DadosClinica, type Horario, type Profissional as Prof } from '../lib/modelo';
import { atende, coberturaDaBusca, combina, especialidadesDo, gruposHorarios, semAcento, subtipoInfo } from '../lib/regras';
import { Atualizado, Avatar, Chip, DivisoesTumor, Empty, LogoMarca, ObservacaoInterna, PanelHeading, Query, SmallEmpty, useHoje } from '../ui';
import { EditorHorarios } from '../Formularios';
import { fichaLink, useExameAberto } from '../cartoes';
import { unidadeLink } from './Inicio';
import { Crumb } from './Unidade';

export function Profissional() {
  const { profissionalId = '' } = useParams();
  const { dados, clinicaId } = useUnidade();
  const p = dados.profissionais.find(x => x.id === profissionalId);
  if (!p) return <Empty title="Profissional não encontrado nesta unidade" icon={<UserX size={25} />} action={<Link className="button primary" to={unidadeLink(clinicaId)}>Voltar para a busca</Link>}>O cadastro pode ter sido excluído ou pertencer a outra unidade.</Empty>;
  return <Ficha key={p.id} p={p} />;
}

function Ficha({ p }: { p: Prof }) {
  const { dados, visao, plano, podeEditarAtual, abrirForm, executar, avisar, clinicaId } = useUnidade();
  const { abrirExame } = useExameAberto();
  const navigate = useNavigate();
  const hoje = useHoje();
  const [editando, setEditando] = useState<'horarios' | 'obs' | null>(null);
  const [horarios, setHorarios] = useState<Horario[]>(p.horarios);
  const [obs, setObs] = useState(p.observacoes);
  const especialidades = especialidadesDo(p).map(id => dados.especialidades.find(e => e.id === id)).filter(e => !!e);
  // a pergunta da ligação: este médico atende o plano do paciente?
  const infoPlano = plano ? subtipoInfo(dados, plano.subtipoId) : undefined;
  const atendePlano = !!plano && atende(p, plano.subtipoId, plano.tipo);
  const restricoesDoPlano = plano ? p.restricoes.filter(r => r.subtipoId === plano.subtipoId) : [];
  const hojeH = hoje ? p.horarios.find(h => h.dia === hoje) : undefined;
  // o mesmo profissional em outras unidades: mesmo conselho e registro, ou o mesmo nome quando não há registro
  const outros = visao.banco.profissionais.filter(x => x.clinicaId !== p.clinicaId && (p.registro && x.registro ? x.registro === p.registro && (x.conselho ?? '') === (p.conselho ?? '') : semAcento(x.nome) === semAcento(p.nome)));
  const salvar = async (mudanca: Partial<Prof>, msg: string) => { if (await executar('salvarProfissional', [{ ...p, ...mudanca }], msg, { desfazer: true })) setEditando(null); };
  // nunca inclui observações internas
  const copiar = async () => {
    const texto = [
      p.nome, especialidades.map(e => e.nome).join(' · '),
      p.tumores?.length ? `Divisão de tumor: ${p.tumores.join(', ')}` : '',
      p.valor ? `Valor particular: ${p.valor}` : '',
      p.horarios.length ? `Horários:\n${gruposHorarios(p.horarios).join('\n')}` : p.horariosTexto ? `Horários: ${p.horariosTexto}` : '',
      p.restricoes.length ? `Restrições:\n${p.restricoes.map(r => `- ${r.texto}`).join('\n')}` : '',
      p.observacoes ? `Observações: ${p.observacoes}` : '',
      p.procedimentos.length ? `Procedimentos: ${p.procedimentos.join(', ')}` : '',
    ].filter(Boolean).join('\n\n');
    try { await navigator.clipboard.writeText(texto); avisar('Ficha copiada'); } catch { avisar('Não foi possível copiar', true); }
  };

  return <>
    <nav className="breadcrumbs inner" aria-label="Dentro da unidade"><button type="button" className="text-button" onClick={() => (history.length > 1 ? navigate(-1) : navigate(unidadeLink(clinicaId)))}>Voltar</button><Crumb>{p.nome}</Crumb></nav>
    <section className="profile-heading reveal">
      <Avatar nome={p.nome} foto={p.foto} large />
      <div><span className="eyebrow">CORPO CLÍNICO</span><h1>{p.nome}</h1>
        <p>{p.conselho || p.registro ? `${p.conselho ?? ''} ${p.registro ?? ''}${p.uf ? ` / ${p.uf}` : ''}` : 'Registro não informado'}{p.rqe ? ` · RQE ${p.rqe}` : ''}</p>
        <div className="tag-list">
          {especialidades.map(e => <Chip key={e.id} tom="verde">{e.nome}</Chip>)}
          {p.idadeMinima && <Chip>A partir de {p.idadeMinima} anos</Chip>}
          {hoje && (hojeH ? <Chip tom="verde"><span className="pulse" />Atende hoje · {hojeH.inicio}–{hojeH.fim}</Chip> : <Chip>Não atende hoje</Chip>)}
          <Atualizado em={p.atualizadoEm} por={p.atualizadoPor} />
        </div>
        <DivisoesTumor tumores={p.tumores} rotulo />
      </div>
      <div className="heading-actions"><button className="button primary" onClick={copiar}><Copy size={15} />Copiar ficha</button>{podeEditarAtual && <button className="button secondary" onClick={() => abrirForm({ tipo: 'profissional', id: p.id, clinicaId })}><Edit3 size={15} />Editar</button>}</div>
    </section>

    {plano && infoPlano && <div className={`plan-answer big ${atendePlano ? 'yes' : 'no'}`}>
      <span className="plan-answer-icon">{atendePlano ? <Check size={26} /> : <X size={26} />}</span>
      <div><small>Plano do paciente</small><strong>{atendePlano ? 'Atende' : 'Não atende'} {infoPlano.convenio.nome} · {infoPlano.subtipo.nome} <em>para {plano.tipo}</em></strong>
        {restricoesDoPlano.length > 0 && <span className="chip-row">{restricoesDoPlano.map((r, k) => <Chip key={k} tom="aviso" solido><TriangleAlert size={12} />{r.texto}</Chip>)}</span>}</div>
    </div>}

    {!!p.divergencias?.length && <div className="info-note warm"><TriangleAlert size={17} /><div><strong>Divergências na planilha de origem</strong><ul>{p.divergencias.map((d, i) => <li key={i}>{d}</li>)}</ul></div></div>}

    <div className="profile-layout">
      <div className="profile-main">
        {p.restricoes.length > 0 && <section className="panel restrictions-panel">
          <PanelHeading icon={<TriangleAlert size={20} />} tone="gold" title="Restrições" />
          <ul>{p.restricoes.map((r, k) => { const i = r.subtipoId ? subtipoInfo(dados, r.subtipoId) : undefined; return <li key={k}><TriangleAlert size={15} /><span>{r.texto}{i && <small> · {i.convenio.nome} · {i.subtipo.nome}</small>}</span></li>; })}</ul>
        </section>}
        <section className="panel"><PanelHeading icon={<ShieldCheck size={20} />} title="Convênios atendidos" sub="Pesquise o convênio ou o plano do paciente" /><ConveniosDoProfissional dados={dados} p={p} /></section>
        <section className="panel"><PanelHeading icon={<ClipboardList size={20} />} title="Procedimentos" />{p.procedimentos.length ? <div className="chip-row">{p.procedimentos.map(x => <Chip key={x}>{x}</Chip>)}</div> : <SmallEmpty>Nenhum procedimento cadastrado.</SmallEmpty>}</section>
        <section className="panel"><PanelHeading icon={<FlaskConical size={20} />} tone="exam" title="Exames realizados" /><ExamesDoProfissional ids={p.exames} dados={dados} abrir={abrirExame} /></section>
      </div>
      <aside className="profile-side">
        {p.valor && <section className="panel"><PanelHeading icon={<Wallet size={20} />} title="Valor particular" /><p className="price">{p.valor}</p></section>}
        <section className="panel">
          <PanelHeading icon={<Clock size={20} />} tone="gold" title="Horários" action={podeEditarAtual && editando !== 'horarios' && <button className="text-button" onClick={() => { setHorarios(p.horarios); setEditando('horarios'); }}><Edit3 size={14} />Editar</button>} />
          {editando === 'horarios' ? <form onSubmit={e => { e.preventDefault(); salvar({ horarios }, 'Horários atualizados'); }}><EditorHorarios valor={horarios} onChange={setHorarios} /><div className="inline-actions"><button type="button" className="button secondary" onClick={() => setEditando(null)}>Cancelar</button><button type="submit" className="button primary">Salvar</button></div></form>
            : <>{p.horarios.length > 0 && <ul className="week-list">{DIAS.map(dia => { const h = p.horarios.find(x => x.dia === dia); return <li key={dia} className={`${h ? 'on' : ''}${dia === hoje ? ' today' : ''}`}><span>{dia}{dia === hoje && <small>hoje</small>}</span>{h ? <strong>{h.inicio} – {h.fim}</strong> : <em>Não atende</em>}</li>; })}</ul>}
              {p.horariosTexto && <div className="schedule-text"><small>Como consta na planilha</small><p>{p.horariosTexto}</p></div>}
              {!p.horarios.length && !p.horariosTexto && <SmallEmpty>Dias e horários não informados.</SmallEmpty>}</>}
        </section>
        {(podeEditarAtual || p.observacoes || p.observacoesInternas) && <section className="panel">
          <PanelHeading icon={<NotebookPen size={20} />} title="Observações" action={podeEditarAtual && editando !== 'obs' && <button className="text-button" onClick={() => { setObs(p.observacoes); setEditando('obs'); }}><Edit3 size={14} />Editar</button>} />
          {editando === 'obs' ? <form onSubmit={e => { e.preventDefault(); salvar({ observacoes: obs.trim() }, 'Observações salvas'); }}><textarea className="plain-textarea" rows={6} autoFocus value={obs} onChange={e => setObs(e.target.value)} maxLength={5000} placeholder="Encaixes, preferências do médico" /><div className="inline-actions"><button type="button" className="button secondary" onClick={() => setEditando(null)}>Cancelar</button><button type="submit" className="button primary">Salvar</button></div></form>
            : p.observacoes ? <p className="note-text">{p.observacoes}</p> : <SmallEmpty>Nenhuma observação.</SmallEmpty>}
          {editando !== 'obs' && <ObservacaoInterna texto={p.observacoesInternas} />}
        </section>}
      </aside>
    </div>

    {outros.length > 0 && <section className="other-units"><h3>Outros vínculos na rede</h3>{outros.map(x => <Link key={x.id} to={fichaLink(x.clinicaId, x.id)}>{visao.banco.clinicas.find(c => c.id === x.clinicaId)?.nome ?? x.clinicaId}<ArrowUpRight size={14} /></Link>)}</section>}
    {!!p.fontes?.length && <div className="record-meta"><span><FileSpreadsheet size={14} />Importado da planilha</span><details className="source-versions"><summary>Células de origem ({p.fontes.length})</summary>{p.fontes.map((f, i) => <div className="source-version" key={i}><strong>{f.aba}</strong><span>{f.celula}</span></div>)}</details></div>}
  </>;
}

// Convênios do médico; com busca, diz se atende o plano pesquisado. Uniforme (todas as redes iguais) começa recolhido.
function ConveniosDoProfissional({ dados, p }: { dados: DadosClinica; p: Prof }) {
  const [busca, setBusca] = useState('');
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});
  const atendidos = useMemo(() => dados.convenios.map(c => ({ c, subs: c.subtipos.filter(s => p.atende[s.id]) })).filter(x => x.subs.length), [dados.convenios, p.atende]);
  const totalRedes = atendidos.reduce((n, x) => n + x.subs.length, 0);
  const q = busca.trim();
  const achados = useMemo(() => q ? coberturaDaBusca(dados.convenios, s => (p.atende[s.id] ?? '') !== '', q) : null, [dados.convenios, p.atende, q]);
  const tipos = (id: string) => <span className="chip-row">{p.atende[id]?.includes('c') && <Chip tom="verde"><Check size={12} />Consulta</Chip>}{p.atende[id]?.includes('e') && <Chip tom="exame"><Check size={12} />Exame</Chip>}{!p.atende[id] && <small>Não atende</small>}</span>;
  const restricoesDe = (subIds: string[]) => p.restricoes.filter(r => r.subtipoId && subIds.includes(r.subtipoId));
  if (!dados.convenios.length) return <SmallEmpty>Nenhum convênio cadastrado nesta unidade.</SmallEmpty>;
  if (!atendidos.length) return <div className="private-only"><strong>Atendimento exclusivamente particular</strong><p>Este profissional não atende convênios nesta unidade.</p>{p.valor && <p>Valor da consulta: <b>{p.valor}</b></p>}</div>;
  return <div className="checker">
    <Query value={busca} onChange={setBusca} placeholder={`Buscar convênio ou plano do paciente (${atendidos.length} ${atendidos.length === 1 ? 'convênio' : 'convênios'} · ${totalRedes} ${totalRedes === 1 ? 'rede' : 'redes'})`} />
    {achados ? (!achados.length ? <SmallEmpty>Nenhum convênio ou plano encontrado com “{q}”.</SmallEmpty> : <div className="checker-list">
      {achados.filter(r => r.cobre.length).map(({ convenio: c, cobre, naoCobre }) => { const avisos = restricoesDe(c.subtipos.map(s => s.id)); return <div key={c.id} className="payer-box yes">
        <div className="payer-box-head"><LogoMarca nome={c.nome} logo={c.logo} cor={c.cor} tamanho="sm" /><strong>{c.nome}</strong><Chip tom="verde" solido>Atende</Chip><small>{cobre.length} {cobre.length === 1 ? 'rede encontrada' : 'redes encontradas'}</small></div>
        {avisos.length > 0 && <p className="payer-box-warn"><TriangleAlert size={13} />Aviso deste profissional para {c.nome}: {avisos.map(r => r.texto).join(' | ')}</p>}
        <ul>{cobre.map(s => <li key={s.id}><span>{s.nome}</span>{tipos(s.id)}</li>)}</ul>
        {naoCobre.length > 0 && <div className="chip-row foot">{naoCobre.map(s => <Chip key={s.id} tom="aviso">{s.nome} · não atende</Chip>)}</div>}
      </div>; })}
      {achados.filter(r => !r.cobre.length).map(({ convenio: c }) => <div key={c.id} className="payer-box no"><div className="payer-box-head"><LogoMarca nome={c.nome} logo={c.logo} cor={c.cor} tamanho="sm" /><span><strong>{c.nome}</strong><small>Este profissional não atende este convênio</small></span><Chip tom="perigo">Não atende</Chip></div></div>)}
    </div>) : <div className="checker-list">{atendidos.map(({ c, subs }) => {
      const avisos = restricoesDe(c.subtipos.map(s => s.id));
      const todasC = subs.every(s => p.atende[s.id]?.includes('c'));
      const todasE = subs.every(s => p.atende[s.id]?.includes('e'));
      const uniforme = new Set(subs.map(s => p.atende[s.id])).size === 1;
      const aberto = !uniforme || !!abertos[c.id];
      const rotulo = todasC && todasE ? 'Consulta e Exame' : todasC ? 'Consulta' : todasE ? 'Exame' : null;
      return <div key={c.id} className="payer-box">
        <button type="button" className="payer-box-head" aria-expanded={aberto} disabled={!uniforme} onClick={() => setAbertos(a => ({ ...a, [c.id]: !a[c.id] }))}><LogoMarca nome={c.nome} logo={c.logo} cor={c.cor} tamanho="sm" /><strong>{c.nome}</strong>{rotulo && <Chip tom={rotulo === 'Exame' ? 'exame' : 'verde'}>{rotulo}</Chip>}<Chip>{subs.length === c.subtipos.length ? (subs.length === 1 ? 'a única rede' : `todas as ${subs.length} redes`) : `${subs.length} de ${c.subtipos.length} redes`}</Chip>{uniforme && <ChevronDown size={15} className="chevron" />}</button>
        {avisos.length > 0 && <p className="payer-box-warn"><TriangleAlert size={13} />Aviso: {avisos.map(r => r.texto).join(' | ')}</p>}
        {aberto && <ul>{subs.map(s => <li key={s.id}><span>{s.nome}</span>{tipos(s.id)}</li>)}</ul>}
      </div>;
    })}</div>}
  </div>;
}

function ExamesDoProfissional({ ids, dados, abrir }: { ids: string[]; dados: DadosClinica; abrir: (id: string) => void }) {
  const [busca, setBusca] = useState('');
  const lista = ids.map(id => dados.exames.find(e => e.id === id)).filter(e => !!e);
  const q = busca.trim();
  const filtrados = q ? lista.filter(e => combina(e.nome, q)) : lista;
  if (!lista.length) return <SmallEmpty>Nenhum exame realizado por este profissional.</SmallEmpty>;
  return <div className="checker">
    {lista.length > 3 && <Query value={busca} onChange={setBusca} placeholder={`Buscar entre os ${lista.length} exames`} />}
    {filtrados.length ? <div className="exam-pills">{filtrados.map(e => <button key={e.id} type="button" title="Ver preparo" onClick={() => abrir(e.id)}><FlaskConical size={14} />{e.nome}<ChevronRight size={14} /></button>)}</div> : <SmallEmpty>Nenhum exame corresponde à busca “{q}”.</SmallEmpty>}
  </div>;
}
