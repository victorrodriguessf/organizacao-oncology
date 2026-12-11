// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Manual do convênio na unidade: grupos de planos, cobertura, redes, observações gerais e quem atende.
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, Ban, Copy, Edit3, FileText, FlaskConical, Landmark, Network, Plus, Receipt, ShieldAlert, ShieldCheck, Stethoscope, TriangleAlert, X } from 'lucide-react';
import { useStore, useUnidade } from '../store';
import { podeVerInterno } from '../lib/permissoes';
import { IMPOSTOS, type Convenio as TipoConvenio, type Exame, type GrupoPlano, type Profissional, type Tipo } from '../lib/modelo';
import { atende, avisoSuspensao, combina, formatarCnpj, formatarPercentual, conflitosPlanos, especialidadesDo, gruposPlanosDoConvenio, observacoesDoConvenio, resumoRedes } from '../lib/regras';
import { Atualizado, Avatar, Chip, Empty, Linhas, LogoMarca, Query, Segmentado, SeletorBusca, SmallEmpty, useHoje } from '../ui';
import { AtendeHoje, fichaLink, useExameAberto } from '../cartoes';
import { unidadeLink } from './Inicio';
import { Crumb } from './Unidade';

const PADRAO: Record<GrupoPlano['status'], GrupoPlano> = {
  atende: { status: 'atende', titulo: 'Atende consultas e exames', planos: [] },
  somente_exames: { status: 'somente_exames', titulo: 'Somente exames', nota: 'Não precisa de encaminhamento para a clínica', planos: [] },
  nao_atende: { status: 'nao_atende', titulo: 'Não atendemos', planos: [] },
};

export function Convenio() {
  const { convenioId = '' } = useParams();
  const { dados, clinica, clinicaId, podeEditarAtual, abrirForm, executar, avisar } = useUnidade();
  const { abrirExame } = useExameAberto();
  const conv = dados.convenios.find(c => c.id === convenioId);
  const [aba, setAba] = useState<'planos' | 'corpo' | 'dados'>('planos');
  const [buscaPlano, setBuscaPlano] = useState('');
  const [subEscolhido, setSubId] = useState('');
  const [novaObs, setNovaObs] = useState('');
  const [adicionando, setAdicionando] = useState(false);
  const grupos = useMemo(() => (conv ? gruposPlanosDoConvenio(conv) : []), [conv]);
  const observacoes = useMemo(() => (conv ? observacoesDoConvenio(conv) : []), [conv]);
  const redes = useMemo(() => (conv ? resumoRedes(conv, dados) : []), [conv, dados]);
  const voltar = unidadeLink(clinicaId, '/convenios');
  if (!conv) return <Empty title="Convênio não encontrado nesta unidade" icon={<ShieldCheck size={25} />} action={<Link className="button primary" to={voltar}>Voltar para convênios</Link>}>Ele pode ter sido excluído ou pertencer a outra unidade.</Empty>;

  const subId = conv.subtipos.some(s => s.id === subEscolhido) ? subEscolhido : conv.subtipos[0]?.id ?? '';
  const conflitos = conflitosPlanos(conv, dados);
  const quem = (tipo: Tipo) => dados.profissionais.filter(p => atende(p, subId, tipo));
  const exames = dados.exames.filter(e => e.subtipos.includes(subId));
  const esp = (p: Profissional) => especialidadesDo(p).map(id => dados.especialidades.find(e => e.id === id)?.nome).filter(Boolean).join(' · ');
  const copiarRegras = async () => {
    const texto = [conv.nome, avisoSuspensao(conv) ? `⚠ ${avisoSuspensao(conv).toUpperCase()}` : '', conv.cobranca?.digitosCarteira ? `Carteira: ${conv.cobranca.digitosCarteira} dígitos` : '', observacoes.length ? `Observações:\n${observacoes.map(o => `- ${o}`).join('\n')}` : '', ...grupos.filter(g => g.planos.length).map(g => `${g.titulo}${g.nota ? ` (${g.nota})` : ''}:\n${g.planos.join(', ')}`)].filter(Boolean).join('\n\n');
    try { await navigator.clipboard.writeText(texto); avisar('Regras copiadas'); } catch { avisar('Não foi possível copiar', true); }
  };
  const termo = buscaPlano.trim();
  const colunas = (['atende', 'somente_exames', 'nao_atende'] as const).map(s => {
    const g = grupos.find(x => x.status === s) ?? PADRAO[s];
    return { g, lista: g.planos.filter(p => combina(p, termo)), icone: s === 'atende' ? <Stethoscope size={18} /> : s === 'somente_exames' ? <FlaskConical size={18} /> : <Ban size={18} /> };
  });
  const totalPlanos = colunas.reduce((n, c) => n + c.lista.length, 0);
  const redesFiltradas = redes.filter(r => combina(r.subtipo.nome, termo));
  const semGrupos = colunas.every(c => !c.g.planos.length);
  const salvarObs = async (lista: string[], msg: string, desfazer = false) => executar('salvarConvenio', [{ ...conv, observacoesGerais: lista }], msg, desfazer ? { desfazer: true, desfeito: 'Exclusão desfeita' } : undefined);
  const adicionarObs = async () => {
    const t = novaObs.trim();
    if (!t) return;
    if (await salvarObs([...observacoes, t], 'Observação adicionada')) { setNovaObs(''); setAdicionando(false); }
  };

  return <>
    <nav className="breadcrumbs inner" aria-label="Dentro da unidade"><Link to={voltar}>Convênios</Link><Crumb>{conv.nome}</Crumb></nav>
    {avisoSuspensao(conv) && <div className="info-note danger" role="alert"><ShieldAlert size={17} /><p><strong>{avisoSuspensao(conv)}.</strong> {conv.suspensoAtendimento ? 'Não atenda pacientes deste convênio' : 'Não marque novos atendimentos deste convênio'} sem confirmar com o faturamento.</p></div>}
    {conflitos.length > 0 && <div className="info-note warm" role="alert"><TriangleAlert size={17} /><p>{conflitos.join(', ')} {conflitos.length === 1 ? 'está' : 'estão'} em “Não atendemos” ou “Somente exames”, mas {conflitos.length === 1 ? 'aparece' : 'aparecem'} com médico ou exame que contradiz o grupo. Confira o cadastro.</p></div>}
    <section className="payer-heading reveal">
      <LogoMarca nome={conv.nome} logo={conv.logo} cor={conv.cor} tamanho="lg" />
      <div><span className="eyebrow">CONVÊNIO / {clinica!.nome.toUpperCase()}</span><h1>{conv.nome}</h1>{avisoSuspensao(conv) && <Chip tom="perigo" solido>{avisoSuspensao(conv)}</Chip>}<p>Regras válidas para a unidade {clinica!.nome}</p><Atualizado em={conv.atualizadoEm} por={conv.atualizadoPor} /></div>
      <div className="heading-actions"><button className="button secondary" onClick={copiarRegras}><Copy size={15} />Copiar regras</button>{podeEditarAtual && <button className="button primary" onClick={() => abrirForm({ tipo: 'convenio', id: conv.id, clinicaId })}><Edit3 size={15} />Editar convênio</button>}</div>
    </section>
    {dados.profissionais.length > 0 && conv.subtipos.length > 0 && <section className="panel coverage reveal"><span className="eyebrow">COBERTURA DO CORPO CLÍNICO</span><ul>{conv.subtipos.map(s => {
      const total = dados.profissionais.length;
      const x = dados.profissionais.filter(p => p.atende[s.id]).length;
      return <li key={s.id}><div><strong>{s.nome}</strong><small>{x} de {total} médicos</small></div><span className="bar"><i style={{ width: `${Math.round((x / total) * 100)}%` }} /></span></li>;
    })}</ul></section>}
    <div className="result-tabs inline" role="tablist" aria-label="Visões do convênio">
      <button type="button" role="tab" aria-selected={aba === 'planos'} className={aba === 'planos' ? 'active' : ''} onClick={() => setAba('planos')}>Planos e redes</button>
      <button type="button" role="tab" aria-selected={aba === 'corpo'} className={aba === 'corpo' ? 'active' : ''} onClick={() => setAba('corpo')}>Corpo clínico e exames</button>
      <button type="button" role="tab" aria-selected={aba === 'dados'} className={aba === 'dados' ? 'active' : ''} onClick={() => setAba('dados')}>Dados e cobrança</button>
    </div>
    {aba === 'planos' && <>
      <div className="filters"><Query value={buscaPlano} onChange={setBuscaPlano} placeholder="Buscar rede ou plano da carteirinha…" /></div>
      {termo && <p className="result-count">{redesFiltradas.length} {redesFiltradas.length === 1 ? 'rede' : 'redes'} e {totalPlanos} {totalPlanos === 1 ? 'plano' : 'planos'} para “{termo}”</p>}
      {semGrupos && !termo ? <SmallEmpty>Os grupos da carteirinha (atende, somente exames, não atendemos) ainda não foram preenchidos.</SmallEmpty>
        : <div className="kanban">{colunas.map(({ g, lista, icone }) => <section key={g.status} className={`kanban-col ${g.status}`} aria-label={g.titulo}>
          <header><h2>{icone}{g.titulo}</h2><span>{lista.length}</span></header>
          {g.nota && <p className="kanban-note"><TriangleAlert size={13} />{g.nota}</p>}
          {lista.length ? <ul>{lista.map(p => <li key={p}>{p}</li>)}</ul> : <p className="kanban-empty">Nenhum plano em {g.titulo}</p>}
        </section>)}</div>}
      <div className="payer-columns">
        <section className="panel">
          <div className="panel-heading"><span className="specialty-icon"><Network size={20} /></span><div><h2>Redes cadastradas</h2><p>{redesFiltradas.length} de {redes.length}</p></div></div>
          {!redes.length ? <SmallEmpty>Nenhuma rede cadastrada. Edite o convênio para incluir as redes da carteirinha.</SmallEmpty>
            : !redesFiltradas.length ? <SmallEmpty>Nenhuma rede com “{termo}”.</SmallEmpty>
              : <div className="net-grid">{redesFiltradas.map(r => {
                const com = !!(r.consultas || r.exames);
                return <button key={r.subtipo.id} type="button" className={com ? 'with' : ''} title="Ver quem atende nesta rede" onClick={() => { setSubId(r.subtipo.id); setAba('corpo'); }}>
                  <span><strong>{r.subtipo.nome}</strong><small>{com ? `${r.consultas} ${r.consultas === 1 ? 'médico' : 'médicos'} de consulta · ${r.exames} de exame` : 'sem médico'}</small></span><ArrowUpRight size={15} />
                </button>;
              })}</div>}
        </section>
        <section className="panel notes-list">
          <div className="panel-heading"><span className="specialty-icon gold"><TriangleAlert size={20} /></span><div><h2>Observações gerais</h2><p>Regras operacionais do convênio</p></div>{podeEditarAtual && !adicionando && <div className="panel-action"><button className="text-button" onClick={() => setAdicionando(true)}><Plus size={14} />Adicionar</button></div>}</div>
          {adicionando && <div className="add-note"><textarea value={novaObs} onChange={e => setNovaObs(e.target.value)} rows={2} placeholder="Ex.: Biópsia: apenas autorização do procedimento…" autoFocus /><div><button className="button secondary" onClick={() => { setAdicionando(false); setNovaObs(''); }}>Cancelar</button><button className="button primary" onClick={adicionarObs}>Salvar</button></div></div>}
          {observacoes.length ? <ol>{observacoes.map((o, i) => <li key={i}><span>{i + 1}</span><p>{o}</p>{podeEditarAtual && <button type="button" className="icon-button" aria-label="Remover observação" onClick={() => salvarObs(observacoes.filter((_, k) => k !== i), 'Observação removida', true)}><X size={14} /></button>}</li>)}</ol>
            : !adicionando && <SmallEmpty>Nenhuma observação cadastrada para este convênio.</SmallEmpty>}
        </section>
      </div>
    </>}
    {aba === 'dados' && <DadosCobranca conv={conv} />}
    {aba === 'corpo' && <>
      <div className="net-picker"><span className="eyebrow">REDE OU PLANO</span>{conv.subtipos.length ? (conv.subtipos.length > 6
        ? <SeletorBusca rotulo="Rede" valor={subId === conv.subtipos[0].id ? '' : subId} onChange={setSubId} vazio={conv.subtipos[0].nome} placeholder="Buscar rede…" atual={<span>{conv.subtipos.find(x => x.id === subId)?.nome}</span>} opcoes={conv.subtipos.slice(1).map(x => ({ id: x.id, texto: x.nome, rotulo: x.nome }))} />
        : <Segmentado rotulo="Rede" valor={subId} onChange={setSubId} opcoes={conv.subtipos.map(x => ({ valor: x.id, rotulo: x.nome }))} />) : <SmallEmpty>Nenhuma rede cadastrada.</SmallEmpty>}</div>
      <div className="profile-panels" key={subId}>
        <BlocoProfissionais tipo="consulta" profissionais={quem('consulta')} esp={esp} />
        <BlocoProfissionais tipo="exame" profissionais={quem('exame')} esp={esp} />
      </div>
      <BlocoExames exames={exames} abrir={abrirExame} />
    </>}
  </>;
}

function BlocoProfissionais({ tipo, profissionais, esp }: { tipo: Tipo; profissionais: Profissional[]; esp: (p: Profissional) => string }) {
  const [busca, setBusca] = useState('');
  const q = busca.trim();
  const hoje = useHoje();
  const consulta = tipo === 'consulta';
  const lista = q ? profissionais.filter(p => combina(`${p.nome} ${esp(p)}`, q)) : profissionais;
  return <section className="panel">
    <div className="panel-heading"><span className={`specialty-icon ${consulta ? '' : 'exam'}`}>{consulta ? <Stethoscope size={20} /> : <FlaskConical size={20} />}</span><div><h2>{consulta ? 'Profissionais para consulta' : 'Profissionais para exames'}</h2><p>{profissionais.length} {profissionais.length === 1 ? 'profissional' : 'profissionais'}</p></div></div>
    {profissionais.length > 3 && <Query value={busca} onChange={setBusca} placeholder="Pesquisar por nome ou especialidade" />}
    {!profissionais.length ? <SmallEmpty>{consulta ? 'Nenhum profissional para consulta nesta rede.' : 'Nenhum profissional para exames nesta rede.'}</SmallEmpty>
      : !lista.length ? <SmallEmpty>Nenhum profissional com “{q}” nesta rede.</SmallEmpty>
        : <div className="mini-list">{lista.map(p => <Link key={p.id} to={fichaLink(p.clinicaId, p.id)}><Avatar nome={p.nome} foto={p.foto} /><span><strong>{p.nome}</strong><small>{esp(p)}</small></span>{!!hoje && p.horarios.some(h => h.dia === hoje) && <AtendeHoje />}{p.restricoes.length > 0 && <TriangleAlert size={15} className="warn" aria-label="Tem restrição" />}<ArrowUpRight size={15} /></Link>)}</div>}
  </section>;
}

function BlocoExames({ exames, abrir }: { exames: Exame[]; abrir: (id: string) => void }) {
  const [busca, setBusca] = useState('');
  const q = busca.trim();
  const lista = q ? exames.filter(e => combina(e.nome, q)) : exames;
  return <section className="panel">
    <div className="panel-heading"><span className="specialty-icon exam"><FlaskConical size={20} /></span><div><h2>Exames cobertos nesta rede</h2><p>{exames.length} {exames.length === 1 ? 'exame' : 'exames'}</p></div></div>
    {exames.length > 3 && <Query value={busca} onChange={setBusca} placeholder={`Buscar entre os ${exames.length} exames cobertos`} />}
    {!exames.length ? <SmallEmpty>Nenhum exame credenciado nesta rede.</SmallEmpty> : !lista.length ? <SmallEmpty>Nenhum exame encontrado com “{q}”.</SmallEmpty>
      : <div className="exam-pills">{lista.map(e => <button key={e.id} type="button" onClick={() => abrir(e.id)}>{e.nome}</button>)}</div>}
  </section>;
}

const ou = (v?: string | number) => v === undefined || v === '' ? <span className="muted">Não informado</span> : v;
const tabela = (nome?: string, versao?: string) => nome && `${nome} · ${versao ? `versão ${versao}` : 'versão atual'}`;
function DadosCobranca({ conv }: { conv: TipoConvenio }) {
  const { usuario } = useStore();
  const c = conv.cobranca ?? {};
  // a Recepção recebe só a situação e os dígitos: tabelas, valores e regras financeiras nem chegam ao navegador
  const internos = podeVerInterno(usuario);
  const dig = (n?: number) => n ? `${n} dígitos` : undefined;
  const pct = (n?: number) => n === undefined ? undefined : `${String(n).replace('.', ',')}%`;
  return <div className="billing-panels">
    <section className="panel">
      <div className="panel-heading"><span className="specialty-icon"><FileText size={20} /></span><div><h2>Dados cadastrais</h2><p>Operadora e prestador</p></div></div>
      <Linhas itens={[
        { rotulo: 'Razão social', valor: ou(conv.razaoSocial) },
        { rotulo: 'CNPJ', valor: ou(conv.cnpj && formatarCnpj(conv.cnpj)) },
        { rotulo: 'Registro ANS', valor: ou(conv.registroAns) },
        { rotulo: 'Código do prestador', valor: ou(conv.codigoPrestador) },
        { rotulo: 'Inscrição municipal', valor: ou(conv.inscricaoMunicipal) },
        { rotulo: 'Inscrição estadual', valor: ou(conv.inscricaoEstadual) },
      ]} />
    </section>
    <section className="panel">
      <div className="panel-heading"><span className="specialty-icon gold"><Receipt size={20} /></span><div><h2>Regras de cobrança</h2><p>{internos ? 'Situação, dígitos e tabelas' : 'Situação e dígitos'}</p></div></div>
      <Linhas itens={[
        { rotulo: 'Atendimento', valor: conv.suspensoAtendimento ? 'Suspenso' : 'Liberado', tom: conv.suspensoAtendimento ? 'perigo' : 'verde' },
        { rotulo: 'Marcação', valor: conv.suspensoMarcacao ? 'Suspensa' : 'Liberada', tom: conv.suspensoMarcacao ? 'perigo' : 'verde' },
        { rotulo: 'Carteira', valor: ou(dig(c.digitosCarteira)) },
        { rotulo: 'Guia da operadora', valor: ou(dig(c.digitosGuia)) },
        { rotulo: 'Senha do convênio', valor: ou(dig(c.digitosSenha)) },
        ...(internos ? [
          { rotulo: 'Tabela de honorários', valor: ou(c.tabelaHonorarios) },
          { rotulo: 'Porte', valor: ou(formatarPercentual(c.percentualPorte)) },
          { rotulo: 'UCO', valor: ou(c.valorUco) },
          { rotulo: 'Filme', valor: ou(c.valorFilme) },
          { rotulo: 'Medicamentos', valor: ou(tabela(c.tabelaMedicamentos, c.versaoMedicamentos)) },
          { rotulo: 'Percentual negociado (medicamentos)', valor: ou(formatarPercentual(c.percentualMedicamentos)) },
          { rotulo: 'Materiais', valor: ou(tabela(c.tabelaMateriais, c.versaoMateriais)) },
          { rotulo: 'Percentual negociado (materiais)', valor: ou(formatarPercentual(c.percentualMateriais)) },
        ] : []),
      ]} />
    </section>
    {internos && <section className="panel">
      <div className="panel-heading"><span className="specialty-icon exam"><Landmark size={20} /></span><div><h2>Regras financeiras</h2><p>Pagamento e impostos retidos</p></div></div>
      <Linhas itens={[
        { rotulo: 'Previsão de pagamento', valor: ou(c.previsaoPagamento) },
        ...IMPOSTOS.map(({ chave, rotulo }) => ({ rotulo, valor: ou(pct(c.impostos?.[chave])) })),
        { rotulo: 'ISSQN retido na fonte', valor: c.issRetido === undefined ? ou(undefined) : c.issRetido ? 'Sim' : 'Não' },
        { rotulo: 'ISSQN', valor: ou(pct(c.impostos?.issqn)) },
      ]} />
    </section>}
  </div>;
}
