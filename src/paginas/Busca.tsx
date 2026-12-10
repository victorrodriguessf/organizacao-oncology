// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Busca rápida da unidade, para usar durante a ligação. Regras (busca aproximada, resultado principal,
// "você quis dizer", plano sugerido, abertos recentemente, busca na URL).
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, ChevronRight, FlaskConical, LayoutGrid, Ribbon, Search, ShieldAlert, ShieldCheck, Stethoscope, UserRound, Users } from 'lucide-react';
import { useUnidade } from '../store';
import { DIVISOES_TUMOR, type Convenio, type Especialidade, type Exame, type Profissional } from '../lib/modelo';
import { atende, avisoSuspensao, combina, slug, subtipoInfo, unicosPorNome, especialidadesDo, gruposPlanosDoConvenio, idsDeRedes, observacoesDoConvenio, pontuacao, resultadoPrincipal, sugestaoParaBusca, sugestoesDePlano } from '../lib/regras';
import { Chip, Destaque, Empty, Indicador, Indicadores, Linhas, LogoMarca, Segmentado, SeletorBusca, SeletorConvenio, SeletorEspecialidade } from '../ui';
import { CartaoProfissional, fichaLink, useExameAberto } from '../cartoes';
import { unidadeLink } from './Inicio';

const ABAS = [
  { id: 'profissionais', rotulo: 'Profissionais' },
  { id: 'exames', rotulo: 'Exames' },
  { id: 'convenios', rotulo: 'Convênios' },
  { id: 'especialidades', rotulo: 'Especialidades' },
] as const;
type Secao = (typeof ABAS)[number]['id'];

export function Busca() {
  const { clinica, dados, plano, escolherPlanoAtual, recentes, lembrar } = useUnidade();
  const clinicaId = clinica!.id;
  const [params, setParams] = useSearchParams();
  const { abrirExame } = useExameAberto();
  const [texto, setTexto] = useState(() => params.get('q') ?? '');
  const [esp, setEsp] = useState(() => params.get('esp') ?? '');
  const [tumor, setTumor] = useState(() => params.get('tumor') ?? '');
  const [secaoAtiva, setSecaoAtiva] = useState<Secao>(() => ABAS.find(a => a.id === params.get('aba'))?.id ?? 'profissionais');
  // depois que a pessoa escolhe uma aba, a busca não troca de aba sozinha
  const clicouAba = useRef(false);
  const campo = useRef<HTMLInputElement>(null);
  // escolha manual de Consulta/Exame fica na URL: sobrevive à volta da ficha
  const [tipoManual, setTipoManual] = useState(() => params.get('tipo') === 'manual');
  // texto em que o atendimento já mudou sozinho: uma troca por texto, sem vaivém
  const tipoAuto = useRef('');

  useEffect(() => {
    const focar = () => { campo.current?.focus(); campo.current?.select(); };
    const limpar = () => { setTexto(''); clicouAba.current = false; setTipoManual(false); };
    window.addEventListener('oncology:focar-busca', focar);
    window.addEventListener('oncology:nova-ligacao', limpar);
    return () => { window.removeEventListener('oncology:focar-busca', focar); window.removeEventListener('oncology:nova-ligacao', limpar); };
  }, []);

  // a busca fica na URL: voltar da ficha do médico devolve a mesma busca
  useEffect(() => {
    // parte da URL atual, não do retrato da renderização: fechar o painel e digitar logo em seguida não pode reabrir o exame
    const p = new URLSearchParams(window.location.search);
    const por = (k: string, v: string) => (v ? p.set(k, v) : p.delete(k));
    por('q', texto.trim()); por('aba', secaoAtiva === 'profissionais' ? '' : secaoAtiva); por('esp', esp); por('tumor', tumor); por('tipo', tipoManual ? 'manual' : '');
    if (p.toString() !== window.location.search.replace(/^\?/, '')) setParams(p, { replace: true, preventScrollReset: true });
  }, [texto, secaoAtiva, esp, tumor, tipoManual, params, setParams]);

  const q = texto.trim();
  // especialidade de outra unidade (ou apagada) não filtra nada e sai da URL
  const espOk = dados.especialidades.some(e => e.id === esp) ? esp : '';
  useEffect(() => { if (esp && !espOk) setEsp(''); }, [esp, espOk]);
  const subtipo = plano?.subtipoId ?? '';
  const tipo = plano?.tipo ?? 'consulta';
  const validos = idsDeRedes(dados);
  const ordenar = <T,>(lista: T[], textoDe: (x: T) => string) => q ? [...lista].sort((a, b) => pontuacao(textoDe(b), q) - pontuacao(textoDe(a), q)) : lista;
  const nomeEsp = (id: string) => dados.especialidades.find(e => e.id === id)?.nome ?? '';
  const nomesEsp = (p: Profissional) => especialidadesDo(p).map(nomeEsp).filter(Boolean).join(' · ');

  // divisões de tumor da unidade: as da lista padrão primeiro, na ordem dela; depois as digitadas
  const padraoTumor = DIVISOES_TUMOR.map(d => d.nome);
  const tumoresDaUnidade = unicosPorNome(dados.profissionais.flatMap(p => p.tumores ?? []))
    .sort((a, b) => ((padraoTumor.indexOf(a) + 1 || 99) - (padraoTumor.indexOf(b) + 1 || 99)) || a.localeCompare(b, 'pt-BR'));
  const tumorOk = tumoresDaUnidade.includes(tumor) ? tumor : '';
  useEffect(() => { if (tumor && !tumorOk) setTumor(''); }, [tumor, tumorOk]);
  const palavrasTumor = (p: Profissional) => (p.tumores ?? []).map(t => `${t} ${DIVISOES_TUMOR.find(d => d.nome === t)?.palavras ?? ''}`);
  const textoProfissional = (p: Profissional) => [p.nome, nomesEsp(p), ...palavrasTumor(p), p.conselho && p.registro ? `${p.conselho} ${p.registro}` : '', p.valor ? `particular ${p.valor}` : '', ...p.procedimentos, ...p.exames.map(id => dados.exames.find(e => e.id === id)?.nome ?? '')].join(' ');
  const profissionais = ordenar(dados.profissionais.filter(p => (!espOk || especialidadesDo(p).includes(espOk)) && (!tumorOk || !!p.tumores?.some(t => slug(t) === slug(tumorOk))) && (!subtipo || atende(p, subtipo, tipo)) && combina(textoProfissional(p), q)), textoProfissional);
  const textoEspecialidade = (e: Especialidade) => [e.nome, ...dados.profissionais.filter(p => especialidadesDo(p).includes(e.id)).map(p => p.nome)].join(' ');
  const especialidades = ordenar(dados.especialidades.filter(e => (!espOk || e.id === espOk) && combina(textoEspecialidade(e), q)), textoEspecialidade);
  const textoConvenio = (c: Convenio) => [c.nome, ...c.subtipos.map(s => s.nome), ...gruposPlanosDoConvenio(c).flatMap(g => g.planos), ...observacoesDoConvenio(c)].join(' ');
  const convenios = ordenar(dados.convenios.filter(c => combina(textoConvenio(c), q)), c => `${c.nome} ${c.subtipos.map(s => s.nome).join(' ')}`);
  const textoExame = (e: Exame) => [e.nome, e.codigo, e.categoria, ...e.preparo, e.documentos, ...dados.profissionais.filter(p => p.exames.includes(e.id)).map(p => p.nome)].join(' ');
  const exames = ordenar(dados.exames.filter(e => (!subtipo || e.subtipos.includes(subtipo)) && combina(textoExame(e), q)), e => e.nome);

  const filtrando = !!(q || subtipo || espOk || tumorOk);
  const contagem: Record<Secao, number> = { profissionais: profissionais.length, exames: exames.length, convenios: convenios.length, especialidades: especialidades.length };
  const chaveContagem = ABAS.map(a => contagem[a.id]).join(',');
  useEffect(() => { if (!q) { clicouAba.current = false; setTipoManual(false); tipoAuto.current = ''; } }, [q]);
  // aba atual sem resultado e outra com resultado: vai para a que tem mais
  useEffect(() => {
    if (!q || clicouAba.current || contagem[secaoAtiva] > 0) return;
    const melhor = ABAS.reduce((a, b) => (contagem[b.id] > contagem[a.id] ? b : a));
    if (contagem[melhor.id] > 0) setSecaoAtiva(melhor.id);
  }, [q, chaveContagem, secaoAtiva]); // eslint-disable-line react-hooks/exhaustive-deps

  // o item cujo nome mais combina, quando ele não está na aba aberta
  const principal = q ? resultadoPrincipal([
    ...profissionais.map(x => ({ aba: 'profissionais' as const, id: x.id, nome: x.nome })),
    ...exames.map(x => ({ aba: 'exames' as const, id: x.id, nome: x.nome })),
    ...convenios.map(x => ({ aba: 'convenios' as const, id: x.id, nome: x.nome })),
    ...especialidades.map(x => ({ aba: 'especialidades' as const, id: x.id, nome: x.nome })),
  ], q) : undefined;
  const mostrarPrincipal = principal && principal.aba !== secaoAtiva ? principal : undefined;
  // sem clique no seletor, o atendimento segue o que foi digitado: exame → Exame, médico/especialidade → Consulta
  const tipoSugerido = principal?.aba === 'exames' ? 'exame' : principal?.aba === 'profissionais' || principal?.aba === 'especialidades' ? 'consulta' : undefined;
  useEffect(() => {
    if (!plano || tipoManual || !tipoSugerido || plano.tipo === tipoSugerido || tipoAuto.current === q) return;
    tipoAuto.current = q;
    escolherPlanoAtual({ ...plano, tipo: tipoSugerido });
  }, [plano, tipoSugerido, q, tipoManual]); // eslint-disable-line react-hooks/exhaustive-deps

  const sugestoes = q.length >= 2 ? sugestoesDePlano(dados.convenios, q).filter(x => x.subtipo.id !== subtipo) : [];
  const abertos = q ? [] : recentes(clinicaId).flatMap(r => {
    const nome = r.tipo === 'profissional' ? dados.profissionais.find(x => x.id === r.id)?.nome : dados.exames.find(x => x.id === r.id)?.nome;
    return nome ? [{ r, nome }] : [];
  });
  const trocarAba = (id: Secao) => { clicouAba.current = true; setSecaoAtiva(id); };
  const verExame = (id: string) => { lembrar(clinicaId, { tipo: 'exame', id }); abrirExame(id); };

  const unidadeVazia = !dados.profissionais.length && !dados.exames.length && !dados.convenios.length && !dados.especialidades.length;
  const sugestaoTexto = q ? sugestaoParaBusca([...dados.exames, ...dados.profissionais, ...dados.convenios, ...dados.especialidades].map(x => x.nome), q) : undefined;
  const vazio = (oQue: string, feminino = false) => {
    const nenhum = feminino ? 'Nenhuma' : 'Nenhum';
    if (unidadeVazia) return <Empty title="Esta unidade ainda não tem cadastro" icon={<LayoutGrid size={25} />}>Quem coordena a unidade cadastra médicos, convênios e exames, ou importa a planilha.</Empty>;
    if (!filtrando) return <Empty title={`${nenhum} ${oQue} ${feminino ? 'cadastrada' : 'cadastrado'} nesta unidade`} icon={<LayoutGrid size={25} />} />;
    return <Empty title={`${nenhum} ${oQue} ${feminino ? 'encontrada' : 'encontrado'} com os filtros atuais`} action={sugestaoTexto && <button type="button" className="text-button" onClick={() => { clicouAba.current = false; setTexto(sugestaoTexto); }}>Você quis dizer “{sugestaoTexto}”?</button>}>Experimente outro termo ou limpe o convênio e a especialidade.</Empty>;
  };
  const titulo = (t: string, link?: { to: string; rotulo: string }) => <div className="results-heading"><h2>{t}</h2>{link && <Link className="text-button" to={link.to}>{link.rotulo}<ArrowRight size={14} /></Link>}</div>;
  const base = unidadeLink(clinicaId);

  return <>
    <Indicadores>
      <Indicador icone={<Users size={19} />} valor={dados.profissionais.length} rotulo="profissionais" onClick={() => trocarAba('profissionais')} />
      <Indicador icone={<FlaskConical size={19} />} valor={dados.exames.length} rotulo="exames" onClick={() => trocarAba('exames')} />
      <Indicador icone={<ShieldCheck size={19} />} valor={dados.convenios.length} rotulo="convênios" onClick={() => trocarAba('convenios')} />
      <Indicador icone={<Stethoscope size={19} />} valor={dados.especialidades.length} rotulo="especialidades" onClick={() => trocarAba('especialidades')} />
    </Indicadores>
    <section className="search-card reveal">
      <label className="search-control large"><Search size={20} /><input ref={campo} value={texto} onChange={e => setTexto(e.target.value)} autoFocus aria-label="Buscar por médico, especialidade, plano de convênio ou exame" placeholder="Buscar por médico, especialidade, plano de convênio ou exame…" />{texto ? <button type="button" className="icon-button" aria-label="Limpar texto" onClick={() => setTexto('')}>×</button> : <kbd>Ctrl K</kbd>}</label>
      {sugestoes.length > 0 && <div className="plan-suggestions">{sugestoes.map(({ convenio, subtipo: s }) => <button key={s.id} type="button" onClick={() => { escolherPlanoAtual({ subtipoId: s.id, tipo: 'consulta' }); setTexto(''); setSecaoAtiva('profissionais'); }}><LogoMarca nome={convenio.nome} logo={convenio.logo} cor={convenio.cor} tamanho="sm" />Usar {convenio.nome} · {s.nome} como plano do paciente</button>)}</div>}
      <div className="search-filters">
        <SeletorConvenio dados={dados} valor={subtipo} onChange={v => escolherPlanoAtual(v ? { subtipoId: v, tipo } : null)} vazio="Convênio do paciente" />
        <div className="type-filter" title={plano ? undefined : 'Escolha o convênio do paciente para filtrar por atendimento'}><span>Atendimento</span><div><Segmentado rotulo="Tipo de atendimento" valor={tipo} desativado={!plano} onChange={t => { setTipoManual(true); if (plano) escolherPlanoAtual({ ...plano, tipo: t }); }} opcoes={[{ valor: 'consulta', rotulo: 'Consulta' }, { valor: 'exame', rotulo: 'Exame' }]} />{plano && !tipoManual && tipoSugerido && plano.tipo === tipoSugerido && <small>Definido pela busca</small>}</div></div>
        <SeletorEspecialidade dados={dados} valor={espOk} onChange={setEsp} />
        {tumoresDaUnidade.length > 0 && <SeletorBusca rotulo="Divisão de tumor" valor={tumorOk} onChange={v => { setTumor(v); if (v) { clicouAba.current = true; setSecaoAtiva('profissionais'); } }} vazio="Todas as divisões" placeholder="Buscar divisão de tumor…" icone={<Ribbon size={15} />} atual={<span>{tumorOk}</span>} opcoes={tumoresDaUnidade.map(t => ({ id: t, texto: `${t} ${DIVISOES_TUMOR.find(d => d.nome === t)?.palavras ?? ''}`, rotulo: t }))} />}
      </div>
      {(() => { const c = subtipo ? subtipoInfo(dados, subtipo)?.convenio : undefined; const aviso = avisoSuspensao(c); return aviso && c ? <div className="info-note danger" role="alert"><ShieldAlert size={17} /><p><strong>{c.nome}: {aviso.toLowerCase()}.</strong> Confira com o faturamento antes de {c.suspensoMarcacao ? 'marcar' : 'atender'}.</p></div> : null; })()}
      <div className="result-tabs" role="tablist" aria-label="Resultados">{ABAS.map(a => <button key={a.id} type="button" role="tab" aria-selected={secaoAtiva === a.id} aria-controls="resultados-busca" className={secaoAtiva === a.id ? 'active' : ''} onClick={() => trocarAba(a.id)}>{a.rotulo}<span>{contagem[a.id]}</span></button>)}</div>
    </section>
    {abertos.length > 0 && <div className="recent-row"><span className="eyebrow">ABERTOS RECENTEMENTE</span>{abertos.map(({ r, nome }) => r.tipo === 'profissional'
      ? <Link key={`p-${r.id}`} to={fichaLink(clinicaId, r.id)} onClick={() => lembrar(clinicaId, r)}><UserRound size={14} />{nome}</Link>
      : <button key={`e-${r.id}`} type="button" onClick={() => verExame(r.id)}><FlaskConical size={14} />{nome}</button>)}</div>}
    {mostrarPrincipal && (() => {
      const { aba, id, nome } = mostrarPrincipal;
      const v = { profissionais: { Icone: UserRound, tipo: 'Profissional', acao: 'Ver ficha' }, exames: { Icone: FlaskConical, tipo: 'Exame', acao: 'Abrir' }, convenios: { Icone: ShieldCheck, tipo: 'Convênio', acao: 'Ver regras' }, especialidades: { Icone: LayoutGrid, tipo: 'Especialidade', acao: 'Ver médicos' } }[aba];
      const conteudo = <><span className="eyebrow">RESULTADO PRINCIPAL</span><v.Icone size={16} /><span className="top-hit-name"><Destaque texto={nome} q={q} /> <small>· {v.tipo}</small></span><span className="top-hit-action">{v.acao}<ChevronRight size={15} /></span></>;
      if (aba === 'profissionais') return <Link className="top-hit" to={fichaLink(clinicaId, id)} onClick={() => lembrar(clinicaId, { tipo: 'profissional', id })}>{conteudo}</Link>;
      if (aba === 'convenios') return <Link className="top-hit" to={`${base}/convenios/${encodeURIComponent(id)}`}>{conteudo}</Link>;
      return <button type="button" className="top-hit" onClick={() => { if (aba === 'exames') return verExame(id); clicouAba.current = true; setEsp(id); setSecaoAtiva('profissionais'); }}>{conteudo}</button>;
    })()}
    <div id="resultados-busca" role="tabpanel" aria-label="Resultados da busca" className="search-results" key={secaoAtiva}>
      {secaoAtiva === 'especialidades' && <>{titulo(filtrando ? `Especialidades filtradas (${especialidades.length})` : 'Todas as especialidades', { to: `${base}/especialidades`, rotulo: 'Ver tela de especialidades' })}
        {especialidades.length ? <div className="specialty-grid">{especialidades.map((e, i) => <button type="button" className="specialty-card" key={e.id} onClick={() => { clicouAba.current = true; setEsp(e.id); setSecaoAtiva('profissionais'); }}><span className={`specialty-icon tone-${i % 4}`}><Stethoscope size={21} /></span><div><h3><Destaque texto={e.nome} q={q} /></h3><p>{dados.profissionais.filter(p => especialidadesDo(p).includes(e.id)).length} profissionais</p></div><ArrowUpRight size={17} /></button>)}</div> : vazio('especialidade', true)}</>}
      {secaoAtiva === 'profissionais' && <>{titulo(filtrando ? `Profissionais encontrados (${profissionais.length})` : 'Todos os profissionais')}
        {profissionais.length ? <div className="people-grid">{profissionais.map(p => {
          const nomesExames = p.exames.map(id => dados.exames.find(e => e.id === id)?.nome ?? '').filter(Boolean);
          const bateuProc = q ? p.procedimentos.filter(x => combina(x, q)) : [];
          const bateuExames = q ? nomesExames.filter(x => combina(x, q)) : [];
          return <CartaoProfissional key={p.id} p={p} q={q} especialidade={nomesEsp(p)} onAbrir={() => lembrar(clinicaId, { tipo: 'profissional', id: p.id })}
            destaque={(bateuProc.length > 0 || bateuExames.length > 0) && <><small>Atende nesta unidade</small><span className="chip-row">{bateuProc.map(x => <Chip key={x}>{x}</Chip>)}{bateuExames.map(x => <Chip key={x} tom="exame">{x}</Chip>)}</span></>} />;
        })}</div> : vazio('profissional')}</>}
      {secaoAtiva === 'convenios' && <>{titulo(filtrando ? `Convênios encontrados (${convenios.length})` : 'Todos os convênios', { to: `${base}/convenios`, rotulo: 'Ver diretório de convênios' })}
        {convenios.length ? <div className="payer-cards">{convenios.map(c => {
          const grupos = gruposPlanosDoConvenio(c);
          const obs = observacoesDoConvenio(c);
          const n = (s: string) => grupos.find(g => g.status === s)?.planos.length ?? 0;
          return <Link key={c.id} to={`${base}/convenios/${encodeURIComponent(c.id)}`} className="payer-card">
            <div className="payer-card-top"><LogoMarca nome={c.nome} logo={c.logo} cor={c.cor} tamanho="lg" /><Chip tom="verde">{c.subtipos.length} {c.subtipos.length === 1 ? 'rede' : 'redes'}</Chip><span className="round-arrow"><ArrowUpRight size={18} /></span></div>
            <h3><Destaque texto={c.nome} q={q} /></h3><p>Regras e planos da carteirinha</p>
            <Linhas itens={[{ rotulo: 'Consultas e exames', valor: `${n('atende')} planos`, tom: 'verde' }, { rotulo: 'Somente exames', valor: `${n('somente_exames')} planos`, tom: 'aviso' }, ...(n('nao_atende') ? [{ rotulo: 'Não atendidos', valor: `${n('nao_atende')} planos`, tom: 'perigo' as const }] : []), ...(obs.length ? [{ rotulo: <><ShieldAlert size={13} />Regras operacionais</>, valor: `${obs.length} ativas` }] : [])]} />
          </Link>;
        })}</div> : vazio('convênio')}</>}
      {secaoAtiva === 'exames' && <>{titulo(filtrando ? `Exames encontrados (${exames.length})` : 'Todos os exames', { to: `${base}/exames`, rotulo: 'Ver tela de exames' })}
        {exames.length ? <div className="exam-grid">{exames.map(e => {
          const quem = dados.profissionais.filter(p => p.exames.includes(e.id)).length;
          const redes = e.subtipos.filter(id => validos.has(id)).length;
          return <button type="button" className="exam-card" key={e.id} onClick={() => verExame(e.id)}>
            <span className="specialty-icon exam"><FlaskConical size={22} /></span><Chip tom="exame">{redes} {redes === 1 ? 'rede' : 'redes'}</Chip>
            <h3><Destaque texto={e.nome} q={q} /></h3><p>{e.preparo[0] ?? 'Sem preparo específico cadastrado.'}</p>
            <Linhas itens={[{ rotulo: quem === 1 ? 'Profissional realiza' : 'Profissionais realizam', valor: quem, tom: 'exame' }]} />
            <span className="card-link">Ver preparo e cobertura<ArrowRight size={15} /></span>
          </button>;
        })}</div> : vazio('exame')}</>}
    </div>
  </>;
}
