// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Formulários de cadastro no diálogo do Organização Oncology. Inclui matriz de convênios por rede, redes com id fixo, restrições por rede,
// exames com preparo, papéis de usuário. Mantém conselho/registro, CNPJ e o catálogo da planilha.
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Building2, ChevronDown, ImagePlus, Plus, Save, Search, Trash2, X } from 'lucide-react';
import { apiFetch, useAuth } from './auth';
import { useStore, type Formulario } from './store';
import { DIAS, DIVISOES_TUMOR, IMPOSTOS, TABELAS_HONORARIOS, TABELAS_MATERIAIS, TABELAS_MEDICAMENTOS, type Cobranca, type Impostos, type Contato, type Convenio, type DadosClinica, type Especialidade, type Exame, type GrupoPlano, type Horario, type Papel, type Profissional, type Restricao, type Usuario } from './lib/modelo';
import { combina, corDoIndice, capitalizar, formatarCep, formatarCnpj, formatarTelefone, formatarValor, gruposPlanosDoConvenio, juntarRedes, montarRedes, novoId, observacoesDoConvenio, slug, unicosPorNome, valorSemCifrao } from './lib/regras';
import { dadosDaClinica } from './lib/repositorio';
import { PAPEIS, podeCriarClinica } from './lib/permissoes';
import { reduzirFoto, reduzirImagem } from './lib/logo';
import { states, logoOptions } from './guide-types';
import { Avatar, Chip, Confirmar, LogoMarca, Segmentado, SeletorConvenio } from './ui';

const separar = (t: string) => t.split(/[\n,]/).map(x => x.trim()).filter(Boolean);
const linhas = (t: string) => t.split('\n').map(x => x.trim()).filter(Boolean);

// --- moldura comum: diálogo, alterações não salvas, rodapé com excluir ---

function Dialogo({ titulo, descricao, children, fechar, alterado, onSalvar, onExcluir, rotuloExcluir, ocupado, erro, rotuloSalvar = 'Salvar cadastro' }: {
  titulo: string; descricao: string; children: ReactNode; fechar: () => void; alterado: boolean; onSalvar: () => void;
  onExcluir?: () => void; rotuloExcluir?: string; ocupado: boolean; erro: string; rotuloSalvar?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [descartando, setDescartando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const cancelar = () => { if (alterado) setDescartando(true); else fechar(); };
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  useEffect(() => {
    const antes = (e: BeforeUnloadEvent) => { if (alterado) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', antes);
    return () => window.removeEventListener('beforeunload', antes);
  }, [alterado]);
  const enviar = (e: FormEvent) => { e.preventDefault(); if (!ocupado) onSalvar(); };
  return <dialog className="edit-dialog" ref={ref} aria-labelledby="editor-title" onCancel={e => { e.preventDefault(); cancelar(); }}>
    <div className="editor-heading"><div><span className="eyebrow">CADASTRO DA REDE</span><h2 id="editor-title">{titulo}</h2><p>{descricao}</p></div><button type="button" className="icon-button" aria-label="Fechar formulário" onClick={cancelar}><X size={21} /></button></div>
    {/* Enter num campo não salva (ficha longa); no textarea continua quebrando linha */}
    <form onSubmit={enviar} onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') e.preventDefault(); }}>
      <fieldset disabled={ocupado} className="editor-fields">{children}</fieldset>
      <div className="editor-message">{erro && <div className="form-error" role="alert"><AlertCircle size={18} />{erro}</div>}</div>
      {descartando ? <Confirmar texto="Descartar as alterações que ainda não foram salvas?" rotulo="Descartar" perigo cancelar={() => setDescartando(false)} confirmar={fechar} />
        : excluindo && onExcluir ? <Confirmar texto={<>Excluir <strong>{rotuloExcluir}</strong>? O cadastro some para todos nesta clínica.</>} rotulo="Excluir" perigo cancelar={() => setExcluindo(false)} confirmar={onExcluir} />
          : <footer className="editor-footer">{onExcluir ? <button type="button" className="text-button danger" onClick={() => setExcluindo(true)}><Trash2 size={14} />Excluir</button> : <span>Alterações salvas no servidor.</span>}<div className="footer-actions"><button type="button" className="button secondary" onClick={cancelar}>Cancelar</button><button className="button primary" type="submit" disabled={ocupado}><Save size={16} />{ocupado ? 'Salvando…' : rotuloSalvar}</button></div></footer>}
    </form>
  </dialog>;
}
function Secao({ n, titulo, sub, children }: { n: string; titulo: string; sub?: string; children: ReactNode }) {
  return <><div className="form-section-title"><span>{n}</span><div><h3>{titulo}</h3>{sub && <p>{sub}</p>}</div></div>{children}</>;
}
function Campo({ rotulo, children, wide = false, dica }: { rotulo: string; children: ReactNode; wide?: boolean; dica?: string }) {
  return <label className={wide ? 'field wide' : 'field'}><span>{rotulo}</span>{children}{dica && <small>{dica}</small>}</label>;
}
function Grupo({ rotulo, children, dica }: { rotulo: string; children: ReactNode; dica?: string }) {
  return <div className="field wide" role="group" aria-label={rotulo}><span>{rotulo}</span>{children}{dica && <small>{dica}</small>}</div>;
}
// valor em Real: prefixo R$, só dígitos, ponto e vírgula; arruma ao sair do campo
function InputMoeda({ valor, onChange, rotulo }: { valor: string; onChange: (v: string) => void; rotulo: string }) {
  return <div className="money-input"><span>R$</span><input aria-label={rotulo} value={valor} inputMode="decimal" placeholder="0,00" onChange={e => onChange(e.target.value.replace(/[^\d.,]/g, ''))} onBlur={() => onChange(valorSemCifrao(valor))} /></div>;
}

// hook comum: estado do rascunho, alterado, ocupado e erro
function useRascunho<T>(inicial: () => T) {
  const [base] = useState(inicial);
  const [d, setD] = useState<T>(() => structuredClone(base));
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const alterado = JSON.stringify(d) !== JSON.stringify(base);
  const patch = (v: Partial<T>) => setD(x => ({ ...x, ...v }));
  const rodar = async (fn: () => Promise<boolean>) => { setOcupado(true); setErro(''); try { return await fn(); } finally { setOcupado(false); } };
  return { d, setD, patch, alterado, ocupado, rodar, erro, setErro };
}

// --- profissional ---

export function EditorHorarios({ valor, onChange }: { valor: Horario[]; onChange: (h: Horario[]) => void }) {
  return <div className="week-editor">{DIAS.map(dia => {
    const h = valor.find(x => x.dia === dia);
    const mudar = (v: Partial<Horario>) => onChange(valor.map(x => x.dia === dia ? { ...x, ...v } : x));
    return <div key={dia} className={h ? 'on' : ''}>
      <label className="check-pill"><input type="checkbox" checked={!!h} onChange={e => onChange(e.target.checked ? [...valor, { dia, inicio: '08:00', fim: '12:00' }].sort((a, b) => DIAS.indexOf(a.dia as never) - DIAS.indexOf(b.dia as never)) : valor.filter(x => x.dia !== dia))} /><span>{dia}</span></label>
      <input type="time" aria-label={`${dia}: início`} value={h?.inicio ?? '08:00'} disabled={!h} onChange={e => mudar({ inicio: e.target.value })} /><span>até</span>
      <input type="time" aria-label={`${dia}: fim`} value={h?.fim ?? '12:00'} disabled={!h} onChange={e => mudar({ fim: e.target.value })} />
    </div>;
  })}</div>;
}

function MatrizConvenios({ dados, atende, onChange }: { dados: DadosClinica; atende: Record<string, string>; onChange: (a: Record<string, string>) => void }) {
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<'todos' | 'atendidos' | 'nao'>('todos');
  const [abertos, setAbertos] = useState<Record<string, boolean>>(() => Object.fromEntries(dados.convenios.map(c => [c.id, c.subtipos.some(s => atende[s.id])])));
  const marcar = (id: string, t: 'c' | 'e', v: boolean) => {
    const atual = atende[id] ?? '';
    const c = t === 'c' ? v : atual.includes('c'), e = t === 'e' ? v : atual.includes('e');
    const novo = { ...atende };
    if (c || e) novo[id] = (c ? 'c' : '') + (e ? 'e' : ''); else delete novo[id];
    onChange(novo);
  };
  const todos = (c: Convenio, t: 'c' | 'e', v: boolean) => {
    const novo = { ...atende };
    for (const s of c.subtipos) {
      const atual = novo[s.id] ?? '';
      const cc = t === 'c' ? v : atual.includes('c'), ee = t === 'e' ? v : atual.includes('e');
      if (cc || ee) novo[s.id] = (cc ? 'c' : '') + (ee ? 'e' : ''); else delete novo[s.id];
    }
    onChange(novo);
    if (v) setAbertos(a => ({ ...a, [c.id]: true }));
  };
  if (!dados.convenios.length) return <p className="form-hint">Nenhum convênio cadastrado nesta clínica.</p>;
  const lista = dados.convenios.filter(c => {
    const tem = c.subtipos.some(s => atende[s.id]);
    if (filtro === 'atendidos' && !tem) return false;
    if (filtro === 'nao' && tem) return false;
    return combina(`${c.nome} ${c.subtipos.map(s => s.nome).join(' ')}`, busca.trim());
  });
  return <div className="picker">
    <div className="picker-tools"><label className="picker-search"><Search size={14} /><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar convênio ou rede" aria-label="Buscar convênio ou rede" /></label>
      <div className="pill-row">{([['todos', `Todos (${dados.convenios.length})`], ['atendidos', `Atendidos (${dados.convenios.filter(c => c.subtipos.some(s => atende[s.id])).length})`], ['nao', 'Não atendidos']] as const).map(([v, r]) => <button key={v} type="button" className={`pill${filtro === v ? ' active' : ''}`} onClick={() => setFiltro(v)}>{r}</button>)}
        <span className="pill-sep" /><button type="button" className="text-button" onClick={() => setAbertos(Object.fromEntries(dados.convenios.map(c => [c.id, true])))}>Expandir todos</button><button type="button" className="text-button" onClick={() => setAbertos({})}>Recolher</button></div></div>
    <div className="picker-list">{lista.length ? lista.map(c => {
      const nc = c.subtipos.filter(s => atende[s.id]?.includes('c')).length, ne = c.subtipos.filter(s => atende[s.id]?.includes('e')).length;
      const aberto = !!abertos[c.id];
      return <div key={c.id} className="picker-group">
        <div className="picker-head"><button type="button" className="picker-title" aria-expanded={aberto} onClick={() => setAbertos(a => ({ ...a, [c.id]: !aberto }))}><LogoMarca nome={c.nome} logo={c.logo} cor={c.cor} tamanho="sm" /><strong>{c.nome}</strong><Chip tom={nc || ne ? 'verde' : 'neutro'}>{nc || ne ? `${nc} consulta · ${ne} exame` : 'Não atende'}</Chip><ChevronDown size={15} className={aberto ? 'rot' : ''} /></button>
          {c.subtipos.length > 0 && <div className="pill-row"><button type="button" className={`pill${nc === c.subtipos.length ? ' active' : ''}`} onClick={() => todos(c, 'c', nc !== c.subtipos.length)}>{nc === c.subtipos.length ? '✓ Consultas' : '+ Consultas'}</button><button type="button" className={`pill exam${ne === c.subtipos.length ? ' active' : ''}`} onClick={() => todos(c, 'e', ne !== c.subtipos.length)}>{ne === c.subtipos.length ? '✓ Exames' : '+ Exames'}</button></div>}</div>
        {aberto && (c.subtipos.length ? <table className="matrix"><thead><tr><th>Rede / plano</th><th>Consulta</th><th>Exame</th></tr></thead><tbody>{c.subtipos.map(s => <tr key={s.id}><td>{s.nome}</td><td><input type="checkbox" aria-label={`${c.nome} ${s.nome}: consulta`} checked={!!atende[s.id]?.includes('c')} onChange={e => marcar(s.id, 'c', e.target.checked)} /></td><td><input type="checkbox" aria-label={`${c.nome} ${s.nome}: exame`} checked={!!atende[s.id]?.includes('e')} onChange={e => marcar(s.id, 'e', e.target.checked)} /></td></tr>)}</tbody></table> : <p className="form-hint picker-pad">Nenhuma rede cadastrada neste convênio.</p>)}
      </div>;
    }) : <p className="form-hint picker-pad">Nenhum convênio encontrado para “{busca}”.</p>}</div>
  </div>;
}

// lista marcável com busca (exames do profissional, profissionais do exame)
function ListaMarcavel<T extends { id: string }>({ itens, marcados, onChange, texto, rotulo, detalhe, vazio, placeholder }: { itens: T[]; marcados: string[]; onChange: (ids: string[]) => void; texto: (x: T) => string; rotulo: (x: T) => ReactNode; detalhe?: (x: T) => ReactNode; vazio: string; placeholder: string }) {
  const [busca, setBusca] = useState('');
  const [so, setSo] = useState(false);
  if (!itens.length) return <p className="form-hint">{vazio}</p>;
  const visiveis = itens.filter(x => (!so || marcados.includes(x.id)) && combina(texto(x), busca.trim()));
  const sel = new Set(marcados);
  return <div className="picker">
    <div className="picker-tools"><label className="picker-search"><Search size={14} /><input value={busca} onChange={e => setBusca(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></label>
      <div className="pill-row"><button type="button" className={`pill${!so ? ' active' : ''}`} onClick={() => setSo(false)}>Todos ({itens.length})</button><button type="button" className={`pill${so ? ' active' : ''}`} onClick={() => setSo(true)}>Marcados ({marcados.length})</button><span className="pill-sep" /><button type="button" className="text-button" onClick={() => onChange([...new Set([...marcados, ...visiveis.map(x => x.id)])])}>+ Marcar visíveis</button><button type="button" className="text-button danger" onClick={() => onChange(marcados.filter(id => !visiveis.some(x => x.id === id)))}>Desmarcar visíveis</button></div></div>
    <div className="picker-list short">{visiveis.length ? visiveis.map(x => <label key={x.id} className={`picker-item${sel.has(x.id) ? ' on' : ''}`}><input type="checkbox" checked={sel.has(x.id)} onChange={e => onChange(e.target.checked ? [...marcados, x.id] : marcados.filter(id => id !== x.id))} /><span>{rotulo(x)}</span>{detalhe?.(x)}</label>) : <p className="form-hint picker-pad">Nada encontrado para “{busca}”.</p>}</div>
  </div>;
}

function RedesMarcaveis({ dados, marcadas, onChange }: { dados: DadosClinica; marcadas: string[]; onChange: (ids: string[]) => void }) {
  const [busca, setBusca] = useState('');
  const [abertos, setAbertos] = useState<Record<string, boolean>>(() => Object.fromEntries(dados.convenios.map(c => [c.id, c.subtipos.some(s => marcadas.includes(s.id))])));
  if (!dados.convenios.length) return <p className="form-hint">Nenhum convênio cadastrado nesta clínica.</p>;
  const sel = new Set(marcadas);
  const lista = dados.convenios.filter(c => combina(`${c.nome} ${c.subtipos.map(s => s.nome).join(' ')}`, busca.trim()));
  return <div className="picker">
    <div className="picker-tools"><label className="picker-search"><Search size={14} /><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar convênio ou rede" aria-label="Buscar convênio ou rede" /></label><span className="form-hint">{marcadas.length} redes selecionadas</span></div>
    <div className="picker-list">{lista.map(c => {
      const n = c.subtipos.filter(s => sel.has(s.id)).length, tudo = n === c.subtipos.length && n > 0;
      const aberto = !!abertos[c.id] || (!!busca.trim() && n > 0);
      return <div key={c.id} className="picker-group">
        <div className="picker-head"><button type="button" className="picker-title" aria-expanded={aberto} onClick={() => setAbertos(a => ({ ...a, [c.id]: !aberto }))}><LogoMarca nome={c.nome} logo={c.logo} cor={c.cor} tamanho="sm" /><strong>{c.nome}</strong><Chip tom={n ? 'exame' : 'neutro'}>{tudo ? `Todas (${n})` : `${n} de ${c.subtipos.length} redes`}</Chip><ChevronDown size={15} className={aberto ? 'rot' : ''} /></button>
          <div className="pill-row"><button type="button" className={`pill exam${tudo ? ' active' : ''}`} onClick={() => { onChange([...new Set([...marcadas, ...c.subtipos.map(s => s.id)])]); setAbertos(a => ({ ...a, [c.id]: true })); }}>{tudo ? '✓ Todas' : '+ Todas'}</button>{n > 0 && <button type="button" className="text-button danger" onClick={() => onChange(marcadas.filter(id => !c.subtipos.some(s => s.id === id)))}>Nenhuma</button>}</div></div>
        {aberto && <div className="check-pills picker-pad">{c.subtipos.length ? c.subtipos.map(s => <label key={s.id} className="check-pill"><input type="checkbox" checked={sel.has(s.id)} onChange={e => onChange(e.target.checked ? [...marcadas, s.id] : marcadas.filter(id => id !== s.id))} /><span>{s.nome}</span></label>) : <p className="form-hint">Nenhuma rede cadastrada.</p>}</div>}
      </div>;
    })}</div>
  </div>;
}

function FormProfissional({ clinicaId, id, fechar }: { clinicaId: string; id?: string; fechar: () => void }) {
  const { visao, executar } = useStore();
  const navigate = useNavigate();
  const dados = useMemo(() => dadosDaClinica(visao.banco, clinicaId), [visao.banco, clinicaId]);
  const p = dados.profissionais.find(x => x.id === id);
  const r = useRascunho<Profissional>(() => p ? { ...p, valor: valorSemCifrao(p.valor) } : { id: novoId('prof'), clinicaId, especialidadeId: dados.especialidades[0]?.id ?? '', outrasEspecialidades: [], nome: '', conselho: 'CRM', registro: '', uf: '', rqe: '', horarios: [], procedimentos: [], exames: [], atende: {}, restricoes: [], observacoes: '', observacoesInternas: '' });
  const { d, patch } = r;
  const [procedimentos, setProcedimentos] = useState(() => d.procedimentos.join(', '));
  const nomeEsp = (id: string) => dados.especialidades.find(e => e.id === id)?.nome ?? '';
  const outrasIniciais = useMemo(() => (p?.outrasEspecialidades ?? []).map(nomeEsp).filter(Boolean), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [outras, setOutras] = useState<string[]>(outrasIniciais);
  // outras especialidades ficam por nome no formulário; ao salvar, as novas são cadastradas na clínica
  const resolverOutras = async (): Promise<string[] | null> => {
    const conhecidas: Especialidade[] = [...dados.especialidades];
    const ids: string[] = [];
    for (const nome of unicosPorNome(outras.map(x => x.replace(/\s+/g, ' ').trim()))) {
      let e = conhecidas.find(x => slug(x.nome) === slug(nome));
      if (!e) {
        e = { id: novoId('esp'), clinicaId, nome: capitalizar(nome).slice(0, 150), icone: 'Stethoscope' };
        if (!await executar('salvarEspecialidade', [e], `Especialidade ${e.nome} cadastrada`)) return null;
        conhecidas.push(e);
      }
      if (e.id !== d.especialidadeId && !ids.includes(e.id)) ids.push(e.id);
    }
    return ids;
  };
  const salvar = () => r.rodar(async () => {
    if (!d.nome.trim()) { r.setErro('Informe o nome do profissional.'); return false; }
    if (!dados.especialidades.length) { r.setErro('Cadastre uma especialidade nesta clínica antes do primeiro profissional.'); return false; }
    const outrasEspecialidades = await resolverOutras();
    if (!outrasEspecialidades) return false;
    const novo: Profissional = { ...d, outrasEspecialidades, valor: formatarValor(d.valor) || undefined, procedimentos: separar(procedimentos), restricoes: d.restricoes.map(x => ({ ...x, texto: x.texto.trim() })).filter(x => x.texto), idadeMinima: d.idadeMinima || undefined };
    if (!await executar('salvarProfissional', [novo], p ? 'Ficha atualizada' : 'Profissional cadastrado')) return false;
    fechar(); navigate(`/unidades/${encodeURIComponent(clinicaId)}/profissionais/${encodeURIComponent(novo.id)}`);
    return true;
  });
  const excluir = p && (() => r.rodar(async () => {
    if (!await executar('excluirProfissional', [p.id], `${p.nome} excluído`, { desfazer: true, desfeito: 'Exclusão desfeita' })) return false;
    fechar(); navigate(`/unidades/${encodeURIComponent(clinicaId)}/especialidades`);
    return true;
  }));
  const restricao = (k: number, v: Partial<Restricao>) => patch({ restricoes: d.restricoes.map((x, i) => i === k ? { ...x, ...v } : x) });
  return <Dialogo titulo={p ? 'Editar profissional' : 'Cadastrar profissional'} descricao="Ficha do profissional nesta clínica. Convênios, horários e regras valem só aqui." fechar={fechar} alterado={r.alterado || procedimentos !== d.procedimentos.join(', ') || outras.join('|') !== outrasIniciais.join('|')} onSalvar={salvar} onExcluir={excluir || undefined} rotuloExcluir={p?.nome} ocupado={r.ocupado} erro={r.erro}>
    <Secao n="01" titulo="Identificação" sub="Conselho e registro evitam fichas duplicadas na clínica.">
      <div className="form-grid">
        <EnvioFoto nome={d.nome} valor={d.foto} onChange={foto => patch({ foto })} />
        <Campo rotulo="Nome completo" wide><input required maxLength={200} value={d.nome} onChange={e => patch({ nome: e.target.value })} placeholder="Dra. Nome Sobrenome" autoComplete="off" /></Campo>
        <Campo rotulo="Especialidade principal" dica={dados.especialidades.length ? undefined : 'Cadastre uma especialidade antes.'}><select value={d.especialidadeId} onChange={e => { patch({ especialidadeId: e.target.value }); setOutras(o => o.filter(x => slug(x) !== slug(nomeEsp(e.target.value)))); }}>{dados.especialidades.map(e => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></Campo>
        <Campo rotulo="Idade mínima do paciente"><input type="number" min={0} max={120} value={d.idadeMinima ?? ''} onChange={e => patch({ idadeMinima: e.target.value ? Number(e.target.value) : undefined })} placeholder="Sem limite" /></Campo>
        <OutrasEspecialidades especialidades={dados.especialidades} principal={nomeEsp(d.especialidadeId)} valor={outras} onChange={setOutras} />
        <EscolhaTumores valor={d.tumores ?? []} onChange={tumores => patch({ tumores })} sugestoes={visao.banco.profissionais.flatMap(x => x.tumores ?? [])} />
        <Campo rotulo="Conselho"><input maxLength={12} value={d.conselho ?? ''} onChange={e => patch({ conselho: e.target.value.toUpperCase() })} placeholder="CRM, CRN, CRP…" /></Campo>
        <Campo rotulo="Número do registro"><input inputMode="numeric" pattern="[0-9]*" maxLength={15} value={d.registro ?? ''} onChange={e => patch({ registro: e.target.value })} /></Campo>
        <Campo rotulo="UF do registro"><select value={d.uf ?? ''} onChange={e => patch({ uf: e.target.value })}><option value="">Não informada</option>{states.map(s => <option key={s}>{s}</option>)}</select></Campo>
        <Campo rotulo="RQE"><input maxLength={200} value={d.rqe ?? ''} onChange={e => patch({ rqe: e.target.value })} placeholder="Quando informado" /></Campo>
        <Campo rotulo="Valor particular" dica="Só o valor da consulta sem convênio."><InputMoeda rotulo="Valor particular" valor={d.valor ?? ''} onChange={v => patch({ valor: v })} /></Campo>
      </div>
    </Secao>
    <Secao n="02" titulo="Dias e horários de atendimento" sub="Um intervalo por dia.">
      <EditorHorarios valor={d.horarios} onChange={horarios => patch({ horarios })} />
      {(d.horariosTexto || p?.horariosTexto) && <Campo rotulo="Dias e turnos como vieram da planilha" wide dica="Converta para os horários acima e apague este texto quando conferir."><textarea rows={2} maxLength={1000} value={d.horariosTexto ?? ''} onChange={e => patch({ horariosTexto: e.target.value })} /></Campo>}
    </Secao>
    <Secao n="03" titulo="Convênios atendidos" sub="Marque consulta e exame em cada rede.">
      <MatrizConvenios dados={dados} atende={d.atende} onChange={atende => patch({ atende })} />
    </Secao>
    <Secao n="04" titulo="Procedimentos e exames">
      <div className="form-grid">
        <Campo rotulo="Procedimentos que realiza" wide dica="Separe por vírgula."><input value={procedimentos} onChange={e => setProcedimentos(e.target.value)} placeholder="Lobuloplastia, Biópsia de pele" /></Campo>
        <Grupo rotulo="Exames que realiza"><ListaMarcavel itens={dados.exames} marcados={d.exames} onChange={exames => patch({ exames })} texto={e => e.nome} rotulo={e => e.nome} detalhe={e => e.valor && <small>{e.valor}</small>} vazio="Nenhum exame cadastrado na clínica." placeholder="Buscar exame pelo nome…" /></Grupo>
      </div>
    </Secao>
    <Secao n="05" titulo="Restrições" sub="Cada restrição vale para tudo ou só para uma rede.">
      {d.restricoes.map((x, k) => <div key={k} className="placement-editor restriction">
        <div className="restriction-row"><input aria-label={`Restrição ${k + 1}`} value={x.texto} maxLength={500} onChange={e => restricao(k, { texto: e.target.value })} placeholder="Ex.: não atende gestantes" /><button type="button" className="icon-button danger" aria-label={`Remover restrição ${k + 1}`} onClick={() => patch({ restricoes: d.restricoes.filter((_, i) => i !== k) })}><Trash2 size={16} /></button></div>
        <div className="restriction-net"><span>Vale só para a rede…</span><SeletorConvenio dados={dados} valor={x.subtipoId ?? ''} vazio="Todas as redes" onChange={v => restricao(k, { subtipoId: v || undefined })} /></div>
      </div>)}
      <button type="button" className="button secondary" onClick={() => patch({ restricoes: [...d.restricoes, { texto: '' }] })}><Plus size={15} />Acrescentar restrição</button>
    </Secao>
    <Secao n="06" titulo="Observações">
      <div className="form-grid">
        <Campo rotulo="Observações" wide><textarea rows={3} maxLength={3000} value={d.observacoes} onChange={e => patch({ observacoes: e.target.value })} placeholder="Encaixes, preferências do profissional" /></Campo>
        <Campo rotulo="Observações internas" wide dica="A recepção não vê. Só central, coordenação e gestão."><textarea rows={3} maxLength={3000} value={d.observacoesInternas ?? ''} onChange={e => patch({ observacoesInternas: e.target.value })} /></Campo>
      </div>
    </Secao>
  </Dialogo>;
}

// --- exame ---

function FormExame({ clinicaId, id, fechar }: { clinicaId: string; id?: string; fechar: () => void }) {
  const { visao, executar } = useStore();
  const navigate = useNavigate();
  const dados = useMemo(() => dadosDaClinica(visao.banco, clinicaId), [visao.banco, clinicaId]);
  const ex = dados.exames.find(x => x.id === id);
  const r = useRascunho(() => ({
    exame: ex ? { ...ex, valor: valorSemCifrao(ex.valor) } : { id: novoId('exame'), clinicaId, nome: '', codigo: '', categoria: '', preparo: [], documentos: '', valor: '', observacoes: '', observacoesInternas: '', subtipos: [] } as Exame,
    preparo: ex?.preparo.join('\n') ?? '',
    profissionais: dados.profissionais.filter(p => ex && p.exames.includes(ex.id)).map(p => p.id),
  }));
  const { d } = r;
  const e = d.exame;
  const mudar = (v: Partial<Exame>) => r.patch({ exame: { ...e, ...v } });
  const [catalogo, setCatalogo] = useState('');
  const abrirPainel = (exameId: string | null) => navigate(`/unidades/${encodeURIComponent(clinicaId)}/exames${exameId ? `?exame=${encodeURIComponent(exameId)}` : ''}`);
  const salvar = () => r.rodar(async () => {
    if (!e.nome.trim()) { r.setErro('Informe o nome do exame.'); return false; }
    const novo: Exame = { ...e, preparo: linhas(d.preparo), valor: formatarValor(e.valor) || undefined };
    if (!await executar('salvarExame', [novo, d.profissionais], ex ? 'Exame atualizado' : 'Exame cadastrado')) return false;
    fechar(); abrirPainel(novo.id);
    return true;
  });
  const excluir = ex && (() => r.rodar(async () => {
    if (!await executar('excluirExame', [ex.id], `${ex.nome} excluído`, { desfazer: true, desfeito: 'Exclusão desfeita' })) return false;
    fechar(); abrirPainel(null);
    return true;
  }));
  const achados = catalogo.trim() ? visao.catalogo.filter(c => combina(`${c.nome} ${c.codigo}`, catalogo)).slice(0, 15) : [];
  return <Dialogo titulo={ex ? 'Editar exame' : 'Cadastrar exame'} descricao="Informe os exames que a clínica realiza: preparo, valor, quem faz e quais redes cobrem." fechar={fechar} alterado={r.alterado} onSalvar={salvar} onExcluir={excluir || undefined} rotuloExcluir={ex?.nome} ocupado={r.ocupado} erro={r.erro}>
    <Secao n="01" titulo="Dados do exame">
      <div className="form-grid">
        {visao.catalogo.length > 0 && <><Campo rotulo="Usar um item do catálogo da planilha" wide dica="O catálogo ajuda a preencher; não confirma que a clínica faz o exame."><input placeholder="Buscar descrição ou código…" value={catalogo} onChange={x => setCatalogo(x.target.value)} /></Campo>
          {achados.length > 0 && <div className="catalog-results wide">{achados.map(c => <button type="button" key={c.id} onClick={() => { mudar({ nome: c.nome, codigo: c.codigo, categoria: c.categoria }); setCatalogo(''); }}><strong>{c.nome}</strong><small>{c.codigo || 'Sem código'} · {c.categoria}</small></button>)}</div>}</>}
        <Campo rotulo="Nome do exame" wide><input required maxLength={500} value={e.nome} onChange={x => mudar({ nome: x.target.value })} /></Campo>
        <Campo rotulo="Código"><input maxLength={30} value={e.codigo ?? ''} onChange={x => mudar({ codigo: x.target.value })} /></Campo>
        <Campo rotulo="Categoria"><input maxLength={150} value={e.categoria ?? ''} onChange={x => mudar({ categoria: x.target.value })} /></Campo>
        <Campo rotulo="Preparo" wide dica="Um passo por linha. Inclua o que o paciente deve trazer no dia."><textarea rows={5} value={d.preparo} onChange={x => r.patch({ preparo: x.target.value })} placeholder={'Jejum de 4 horas\nTrazer exames anteriores e pedido médico'} /></Campo>
        <Campo rotulo="Documentos necessários" wide dica="Além do preparo, por exemplo: pedido médico e carteirinha."><input maxLength={1000} value={e.documentos ?? ''} onChange={x => mudar({ documentos: x.target.value })} /></Campo>
        <Campo rotulo="Valor particular" dica="Só o valor sem convênio."><InputMoeda rotulo="Valor particular" valor={e.valor ?? ''} onChange={valor => mudar({ valor })} /></Campo>
      </div>
    </Secao>
    <Secao n="02" titulo="Observações">
      <div className="form-grid">
        <Campo rotulo="Observações" wide dica="Avisos para a central, por exemplo: só às terças, agendar com 7 dias de antecedência."><textarea rows={3} maxLength={3000} value={e.observacoes ?? ''} onChange={x => mudar({ observacoes: x.target.value })} /></Campo>
        <Campo rotulo="Observações internas" wide dica="A recepção não vê. Só central, coordenação e gestão."><textarea rows={3} maxLength={3000} value={e.observacoesInternas ?? ''} onChange={x => mudar({ observacoesInternas: x.target.value })} /></Campo>
      </div>
    </Secao>
    <Secao n="03" titulo="Profissionais que realizam este exame">
      <ListaMarcavel itens={dados.profissionais} marcados={d.profissionais} onChange={profissionais => r.patch({ profissionais })} texto={p => `${p.nome} ${dados.especialidades.find(x => x.id === p.especialidadeId)?.nome ?? ''}`} rotulo={p => p.nome} detalhe={p => <small>{dados.especialidades.find(x => x.id === p.especialidadeId)?.nome}</small>} vazio="Nenhum profissional cadastrado na clínica." placeholder="Buscar por profissional ou especialidade…" />
    </Secao>
    <Secao n="04" titulo="Convênios e redes que cobrem">
      <RedesMarcaveis dados={dados} marcadas={e.subtipos} onChange={subtipos => mudar({ subtipos })} />
    </Secao>
  </Dialogo>;
}

// --- especialidade ---

function FormEspecialidade({ clinicaId, id, fechar }: { clinicaId: string; id?: string; fechar: () => void }) {
  const { visao, executar } = useStore();
  const esp = visao.banco.especialidades.find(x => x.id === id);
  const r = useRascunho(() => ({ nome: esp?.nome ?? '' }));
  const salvar = () => r.rodar(async () => {
    if (!r.d.nome.trim()) { r.setErro('Informe o nome da especialidade.'); return false; }
    const ok = await executar('salvarEspecialidade', [{ id: esp?.id ?? novoId('esp'), clinicaId, nome: r.d.nome, icone: esp?.icone ?? 'Stethoscope' }], esp ? 'Especialidade atualizada' : 'Especialidade cadastrada');
    if (ok) fechar();
    return ok;
  });
  const excluir = esp && (() => r.rodar(async () => { const ok = await executar('excluirEspecialidade', [esp.id], `${esp.nome} excluída`, { desfazer: true, desfeito: 'Exclusão desfeita' }); if (ok) fechar(); return ok; }));
  return <Dialogo titulo={esp ? 'Editar especialidade' : 'Cadastrar especialidade'} descricao="Especialidades organizam os profissionais desta clínica." fechar={fechar} alterado={r.alterado} onSalvar={salvar} onExcluir={excluir || undefined} rotuloExcluir={esp?.nome} ocupado={r.ocupado} erro={r.erro}>
    <div className="form-grid"><Campo rotulo="Nome" wide><input required maxLength={150} value={r.d.nome} onChange={e => r.patch({ nome: e.target.value })} placeholder="Ex.: Mastologia" /></Campo></div>
  </Dialogo>;
}

// --- outras especialidades: uma linha por especialidade; "Adicionar" abre mais uma ---

function OutrasEspecialidades({ especialidades, principal, valor, onChange }: { especialidades: Especialidade[]; principal: string; valor: string[]; onChange: (v: string[]) => void }) {
  const lista = useId();
  const [foco, setFoco] = useState(-1);
  const linhas = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => { if (foco >= 0) { linhas.current[foco]?.focus(); setFoco(-1); } }, [foco]);
  const existe = (nome: string) => especialidades.find(e => slug(e.nome) === slug(nome));
  const repetida = (nome: string, k: number) => !!slug(nome) && (slug(nome) === slug(principal) || valor.some((x, i) => i < k && slug(x) === slug(nome)));
  const usadas = new Set([principal, ...valor].map(slug));
  const trocar = (k: number, v: string) => onChange(valor.map((x, i) => i === k ? v : x));
  const adicionar = () => { const vazia = valor.findIndex(x => !x.trim()); if (vazia >= 0) { setFoco(vazia); return; } onChange([...valor, '']); setFoco(valor.length); };
  return <fieldset className="field wide extra-esp">
    <legend>Outras especialidades <small>Além da principal. Escolha da lista ou digite uma nova: ela é cadastrada na clínica ao salvar.</small></legend>
    {valor.length > 0 && <div className="extra-esp-list">{valor.map((nome, k) => {
      const igual = existe(nome);
      const dup = repetida(nome, k);
      return <div key={k} className="extra-esp-row">
        <span className="extra-esp-n" aria-hidden="true">{k + 2}</span>
        <input ref={el => { linhas.current[k] = el; }} list={lista} value={nome} maxLength={150} onChange={e => trocar(k, e.target.value)} onBlur={() => { if (igual && igual.nome !== nome) trocar(k, igual.nome); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } }} placeholder="Ex.: Cirurgia Oncológica" aria-label={`Outra especialidade ${k + 1}`} aria-invalid={dup || undefined} />
        {nome.trim() && (dup ? <Chip tom="aviso">Repetida</Chip> : !igual && <Chip tom="verde">Nova</Chip>)}
        <button type="button" className="icon-button" onClick={() => onChange(valor.filter((_, i) => i !== k))} aria-label={`Remover ${nome.trim() || 'especialidade em branco'}`}><X size={15} /></button>
      </div>;
    })}</div>}
    <datalist id={lista}>{especialidades.filter(e => !usadas.has(slug(e.nome))).map(e => <option key={e.id} value={e.nome} />)}</datalist>
    <button type="button" className="button secondary add-row" onClick={adicionar}><Plus size={15} />Adicionar especialidade</button>
  </fieldset>;
}

// --- divisão de tumor: lista padrão da oncologia + "Outro, qual?" (sem diferenciar maiúsculas) ---

function EscolhaTumores({ valor, onChange, sugestoes = [] }: { valor: string[]; onChange: (v: string[]) => void; sugestoes?: string[] }) {
  const padrao = DIVISOES_TUMOR.map(d => d.nome);
  const ePadrao = (t: string) => padrao.some(x => slug(x) === slug(t));
  const extras = valor.filter(v => !ePadrao(v));
  const [outro, setOutro] = useState(extras.length > 0);
  const [qual, setQual] = useState('');
  const [aviso, setAviso] = useState('');
  const lista = useId();
  const campo = useRef<HTMLInputElement>(null);
  // grafias já usadas na rede: "tumores ósseos" digitado vira o "Tumores ósseos" que já existe
  const conhecidas = unicosPorNome([...padrao, ...valor, ...sugestoes]);
  const alternar = (t: string, on: boolean) => onChange(on ? [...valor, t] : valor.filter(x => x !== t));
  const incluir = () => {
    const t = qual.replace(/\s+/g, ' ').trim();
    if (!t) return;
    const igual = conhecidas.find(x => slug(x) === slug(t));
    const nome = (igual ?? capitalizar(t)).slice(0, 80);
    if (valor.some(x => slug(x) === slug(nome))) setAviso(`${nome} já está marcada.`);
    else { onChange([...valor, nome]); setAviso(igual && igual !== t ? `Adicionada como “${igual}”.` : ''); }
    setQual('');
    campo.current?.focus();
  };
  const marcarOutro = (on: boolean) => {
    setOutro(on); setAviso('');
    if (on) focar.current = true;
    else onChange(valor.filter(ePadrao));
  };
  const focar = useRef(false);
  useEffect(() => { if (outro && focar.current) { focar.current = false; campo.current?.focus(); } }, [outro]);
  return <fieldset className="field wide tumor-field">
    <legend>Divisão de tumor <small>Para a recepção saber com quem marcar. Marque todas que o profissional atende.</small></legend>
    <div className="check-pills">
      {padrao.map(t => <label key={t} className="check-pill tumor"><input type="checkbox" checked={valor.includes(t)} onChange={e => alternar(t, e.target.checked)} /><span>{t}</span></label>)}
      {extras.map(t => <label key={t} className="check-pill tumor"><input type="checkbox" checked onChange={() => alternar(t, false)} /><span>{t}</span></label>)}
      <label className="check-pill tumor other"><input type="checkbox" checked={outro} onChange={e => marcarOutro(e.target.checked)} /><span><Plus size={13} />Outro</span></label>
    </div>
    {outro && <div className="tumor-other">
      <label className="tumor-other-label" htmlFor={`${lista}-qual`}>Qual?</label>
      <input id={`${lista}-qual`} ref={campo} list={lista} value={qual} maxLength={80} onChange={e => { setQual(e.target.value); setAviso(''); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); incluir(); } }} placeholder="Ex.: Tumores ósseos, Retinoblastoma" />
      <datalist id={lista}>{conhecidas.filter(x => !ePadrao(x) && !valor.some(v => slug(v) === slug(x))).map(x => <option key={x} value={x} />)}</datalist>
      <button type="button" className="button secondary" onClick={incluir} disabled={!qual.trim()}><Plus size={15} />Adicionar</button>
    </div>}
    {outro && <p className="form-hint" role="status">{aviso || 'Pode digitar em maiúsculas ou minúsculas: “MAMA” ou “mama” marcam Mama.'}</p>}
  </fieldset>;
}

// --- foto do profissional: arquivo ou arrastar e soltar; recorte quadrado no navegador ---

function EnvioFoto({ nome, valor, onChange }: { nome: string; valor?: string; onChange: (v: string | undefined) => void }) {
  const [erro, setErro] = useState('');
  const [sobre, setSobre] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const ler = async (f?: File) => { if (!f) return; setErro(''); try { onChange(await reduzirFoto(f)); } catch (e) { setErro((e as Error).message); } };
  return <div className="photo-upload wide">
    <button type="button" className={`photo-drop${sobre ? ' over' : ''}`} onClick={() => arquivo.current?.click()} aria-label={valor ? 'Trocar foto do profissional' : 'Enviar foto do profissional'}
      onDragOver={e => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)} onDrop={e => { e.preventDefault(); setSobre(false); ler(e.dataTransfer.files?.[0]); }}>
      <span className="photo-frame"><Avatar nome={nome || '?'} foto={valor} large /><span className="photo-badge" aria-hidden="true"><ImagePlus size={14} /></span></span>
      <span className="photo-text"><strong>{valor ? 'Trocar foto' : 'Foto do profissional'}</strong><small>Clique ou arraste uma imagem. PNG, JPG ou WebP — recortada em quadrado.</small></span>
    </button>
    <input ref={arquivo} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => { ler(e.target.files?.[0]); e.target.value = ''; }} />
    {valor && <button type="button" className="text-button danger" onClick={() => onChange(undefined)}>Remover foto</button>}
    {erro && <p className="form-error">{erro}</p>}
  </div>;
}

// --- logo: envio de arquivo (reduzido no navegador) ou uma das logos da instalação ---

function EnvioLogo({ nome, cor, valor, onChange, comLogosDaRede = false }: { nome: string; cor?: string; valor?: string; onChange: (v: string | undefined) => void; comLogosDaRede?: boolean }) {
  const [erro, setErro] = useState('');
  const arquivo = useRef<HTMLInputElement>(null);
  const ler = async (f?: File) => { if (!f) return; setErro(''); try { onChange(await reduzirImagem(f)); } catch (e) { setErro((e as Error).message); } };
  return <div className="logo-upload wide">
    <button type="button" className="logo-drop" onClick={() => arquivo.current?.click()} aria-label="Escolher arquivo de logo"><LogoMarca nome={nome || '?'} logo={valor} cor={cor} tamanho="lg" /><span><ImagePlus size={15} />{valor ? 'Trocar logo' : 'Enviar logo'}<small>PNG, JPG, SVG ou WebP. Reduzida para 256 px.</small></span></button>
    <input ref={arquivo} type="file" accept="image/*" hidden onChange={e => { ler(e.target.files?.[0]); e.target.value = ''; }} />
    <div className="logo-actions">{comLogosDaRede && <select aria-label="Logos da rede" value={valor?.startsWith('/logos/') ? valor : ''} onChange={e => onChange(e.target.value || undefined)}><option value="">Logos da rede…</option>{logoOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}{valor && <button type="button" className="text-button danger" onClick={() => onChange(undefined)}>Remover logo</button>}</div>
    {erro && <p className="form-error">{erro}</p>}
  </div>;
}

// --- convênio ---

function FormConvenio({ clinicaId, id, fechar }: { clinicaId: string; id?: string; fechar: () => void }) {
  const { visao, executar } = useStore();
  const dados = useMemo(() => dadosDaClinica(visao.banco, clinicaId), [visao.banco, clinicaId]);
  const c = dados.convenios.find(x => x.id === id);
  const grupos = c ? gruposPlanosDoConvenio(c) : [];
  const g = (s: GrupoPlano['status']) => grupos.find(x => x.status === s);
  const [convId] = useState(() => c?.id ?? novoId('conv'));
  const cor = c?.cor ?? corDoIndice(dados.convenios.length);
  const r = useRascunho(() => ({
    nome: c?.nome ?? '', logo: c?.logo, redes: c?.subtipos ?? [], novas: '',
    atende: g('atende')?.planos.join(', ') ?? '', somente: g('somente_exames')?.planos.join(', ') ?? '',
    nota: g('somente_exames')?.nota ?? 'Não precisa de encaminhamento para a clínica', nao: g('nao_atende')?.planos.join(', ') ?? '',
    observacoes: (c ? observacoesDoConvenio(c) : []).join('\n'),
    razaoSocial: c?.razaoSocial ?? '', cnpj: formatarCnpj(c?.cnpj), codigoPrestador: c?.codigoPrestador ?? '', registroAns: c?.registroAns ?? '',
    inscricaoMunicipal: c?.inscricaoMunicipal ?? '', inscricaoEstadual: c?.inscricaoEstadual ?? '',
    suspensoAtendimento: !!c?.suspensoAtendimento, suspensoMarcacao: !!c?.suspensoMarcacao,
    cob: cobrancaEmTexto(c?.cobranca),
  }));
  const { d, patch } = r;
  const [removendo, setRemovendo] = useState<string | null>(null);
  const uso = (rid: string) => ({ medicos: dados.profissionais.filter(p => p.atende[rid]).length, exames: dados.exames.filter(e => e.subtipos.includes(rid)).length });
  const linhasNovas = separar(d.novas);
  const qtdNovas = juntarRedes(convId, d.redes, linhasNovas).length - d.redes.length;
  const salvar = () => r.rodar(async () => {
    if (!d.nome.trim()) { r.setErro('Informe o nome do convênio.'); return false; }
    const planosAtende = separar(d.atende), planosSomente = separar(d.somente);
    // redes que ficaram mantêm o id; as novas ganham id a partir do nome
    const montadas = montarRedes(convId, c?.subtipos ?? [], d.redes, linhasNovas, [...new Set([...planosAtende, ...planosSomente])]);
    if ('erro' in montadas) { r.setErro(montadas.erro); return false; }
    const novo: Convenio = {
      id: convId, clinicaId, nome: d.nome, cor, logo: d.logo, subtipos: montadas.redes,
      gruposPlanos: [
        { status: 'atende', titulo: 'Atende consultas e exames', planos: planosAtende },
        { status: 'somente_exames', titulo: 'Somente exames', nota: d.nota.trim() || undefined, planos: planosSomente },
        { status: 'nao_atende', titulo: 'Não atendemos', planos: separar(d.nao) },
      ],
      observacoesGerais: linhas(d.observacoes),
      razaoSocial: d.razaoSocial, cnpj: d.cnpj, codigoPrestador: d.codigoPrestador, registroAns: d.registroAns,
      inscricaoMunicipal: d.inscricaoMunicipal, inscricaoEstadual: d.inscricaoEstadual,
      suspensoAtendimento: d.suspensoAtendimento || undefined, suspensoMarcacao: d.suspensoMarcacao || undefined,
      cobranca: cobrancaDoTexto(d.cob),
    };
    const ok = await executar('salvarConvenio', [novo], c ? 'Convênio atualizado' : 'Convênio cadastrado');
    if (ok) fechar();
    return ok;
  });
  const excluir = c && (() => r.rodar(async () => { const ok = await executar('excluirConvenio', [c.id], `${c.nome} excluído`, { desfazer: true, desfeito: 'Exclusão desfeita' }); if (ok) fechar(); return ok; }));
  return <Dialogo titulo={c ? 'Editar convênio' : 'Cadastrar convênio'} descricao="Manual de atendimento do convênio nesta clínica: planos da carteirinha, redes e observações." fechar={fechar} alterado={r.alterado} onSalvar={salvar} onExcluir={excluir || undefined} rotuloExcluir={c?.nome} ocupado={r.ocupado} erro={r.erro}>
    <Secao n="01" titulo="Identificação">
      <div className="form-grid">
        <EnvioLogo nome={d.nome} cor={cor} valor={d.logo} onChange={logo => patch({ logo })} />
        <Campo rotulo="Nome do convênio" wide><input required maxLength={200} value={d.nome} onChange={e => patch({ nome: e.target.value })} placeholder="Ex.: Unimed" /></Campo>
        <Campo rotulo="Razão social" wide><input maxLength={300} value={d.razaoSocial} onChange={e => patch({ razaoSocial: e.target.value })} placeholder="Nome da operadora no CNPJ" /></Campo>
        <Campo rotulo="CNPJ"><input maxLength={25} value={d.cnpj} onChange={e => patch({ cnpj: e.target.value })} placeholder="00.000.000/0000-00" /></Campo>
        <Campo rotulo="Registro ANS" dica="6 dígitos."><input inputMode="numeric" maxLength={6} value={d.registroAns} onChange={e => patch({ registroAns: e.target.value.replace(/\D/g, '').slice(0, 6) })} placeholder="000000" /></Campo>
        <Campo rotulo="Código do prestador na operadora" wide dica="Código da clínica junto ao convênio, usado nas guias."><input maxLength={40} value={d.codigoPrestador} onChange={e => patch({ codigoPrestador: e.target.value })} /></Campo>
        <Campo rotulo="Inscrição municipal"><input maxLength={30} value={d.inscricaoMunicipal} onChange={e => patch({ inscricaoMunicipal: e.target.value })} /></Campo>
        <Campo rotulo="Inscrição estadual"><input maxLength={30} value={d.inscricaoEstadual} onChange={e => patch({ inscricaoEstadual: e.target.value })} placeholder="Ou “Isento”" /></Campo>
      </div>
    </Secao>
    <Secao n="02" titulo="Situação, cobrança e financeiro" sub="A suspensão aparece em destaque para toda a equipe. Tabelas, valores negociados e regras financeiras não aparecem para a Recepção.">
      <EditorCobranca d={d} patch={patch} />
    </Secao>
    <Secao n="03" titulo="Regras de atendimento e planos da carteirinha" sub="Separe por vírgula ou cole a coluna da planilha (um por linha).">
      <div className="form-grid">
        <Campo rotulo="Atende consultas e exames" wide><textarea rows={2} value={d.atende} onChange={e => patch({ atende: e.target.value })} placeholder="Ex.: Essencial, Prime, Select" /></Campo>
        <Campo rotulo="Somente exames" wide><textarea rows={2} value={d.somente} onChange={e => patch({ somente: e.target.value })} placeholder="Ex.: Preferencial, Fácil" /></Campo>
        <Campo rotulo="Aviso para “somente exames”" wide dica="Aparece em destaque para a recepção."><input maxLength={500} value={d.nota} onChange={e => patch({ nota: e.target.value })} /></Campo>
        <Campo rotulo="Não atendemos" wide dica="Planos que a clínica recusa."><textarea rows={2} value={d.nao} onChange={e => patch({ nao: e.target.value })} placeholder="Ex.: Life, Ser" /></Campo>
        <Campo rotulo="Observações gerais" wide dica="Uma por linha."><textarea rows={3} value={d.observacoes} onChange={e => patch({ observacoes: e.target.value })} placeholder={'Biópsia: apenas autorização do procedimento\nDocumentação por e-mail de autorização'} /></Campo>
      </div>
    </Secao>
    <Secao n="04" titulo="Redes" sub="Usadas nos profissionais e exames. Renomear mantém os vínculos.">
      {!d.redes.length && !c?.subtipos.length && <p className="form-hint">Nenhuma rede ainda. Em convênio novo, se ficar vazio, os planos acima viram redes.</p>}
      <div className="net-list">{d.redes.map(rede => {
        const u = uso(rede.id);
        return <div key={rede.id}>
          <div className="restriction-row"><input aria-label={`Nome da rede ${rede.nome}`} value={rede.nome} maxLength={200} onChange={e => patch({ redes: d.redes.map(x => x.id === rede.id ? { ...x, nome: e.target.value } : x) })} /><button type="button" className="icon-button danger" aria-label={`Remover rede ${rede.nome}`} onClick={() => { if (u.medicos || u.exames) setRemovendo(rede.id); else patch({ redes: d.redes.filter(x => x.id !== rede.id) }); }}><X size={16} /></button></div>
          {removendo === rede.id && <Confirmar texto={`${rede.nome} está marcada em ${u.medicos} ${u.medicos === 1 ? 'profissional' : 'profissionais'} e ${u.exames} ${u.exames === 1 ? 'exame' : 'exames'}. Remover mesmo assim?`} rotulo="Remover" perigo cancelar={() => setRemovendo(null)} confirmar={() => { setRemovendo(null); patch({ redes: d.redes.filter(x => x.id !== rede.id) }); }} />}
        </div>;
      })}</div>
      <div className="form-grid"><Campo rotulo="Acrescentar redes" wide dica="Vírgula ou uma por linha; aceita colar a coluna da planilha."><textarea rows={2} value={d.novas} onChange={e => patch({ novas: e.target.value })} /></Campo></div>
      {linhasNovas.length > 0 && <p className="form-hint">{qtdNovas} {qtdNovas === 1 ? 'rede nova' : 'redes novas'}; {linhasNovas.length - qtdNovas} já {linhasNovas.length - qtdNovas === 1 ? 'existe' : 'existem'}.</p>}
    </Secao>
  </Dialogo>;
}

// --- regras de cobrança do convênio: no formulário tudo é texto; ao salvar vira número ---

type TabelaTexto = { tabela: string; especifica: boolean; versao: string; percentual: string };
type CobrancaTexto = {
  digitosCarteira: string; digitosGuia: string; digitosSenha: string;
  tabelaHonorarios: string; percentualPorte: string; valorUco: string; valorFilme: string;
  medicamentos: TabelaTexto; materiais: TabelaTexto;
  previsaoPagamento: string; impostos: Record<keyof Impostos, string>; issRetido: boolean;
};
const numTexto = (n?: number) => n === undefined ? '' : String(n).replace('.', ',');
const tabelaEmTexto = (tabela?: string, versao?: string, percentual?: number): TabelaTexto => ({ tabela: tabela ?? '', especifica: !!versao, versao: versao ?? '', percentual: numTexto(percentual) });
const CHAVES_IMPOSTOS = [...IMPOSTOS.map(i => i.chave), 'issqn' as const];
function cobrancaEmTexto(c?: Cobranca): CobrancaTexto {
  return {
    digitosCarteira: numTexto(c?.digitosCarteira), digitosGuia: numTexto(c?.digitosGuia), digitosSenha: numTexto(c?.digitosSenha),
    tabelaHonorarios: c?.tabelaHonorarios ?? '', percentualPorte: numTexto(c?.percentualPorte), valorUco: valorSemCifrao(c?.valorUco), valorFilme: valorSemCifrao(c?.valorFilme),
    medicamentos: tabelaEmTexto(c?.tabelaMedicamentos, c?.versaoMedicamentos, c?.percentualMedicamentos),
    materiais: tabelaEmTexto(c?.tabelaMateriais, c?.versaoMateriais, c?.percentualMateriais),
    previsaoPagamento: c?.previsaoPagamento ?? '',
    impostos: Object.fromEntries(CHAVES_IMPOSTOS.map(k => [k, numTexto(c?.impostos?.[k])])) as Record<keyof Impostos, string>,
    issRetido: !!c?.issRetido,
  };
}
const numDo = (t: string) => t.trim() ? Number(t.trim().replace(',', '.')) : undefined;
const semVazios = <T extends object>(o: T) => { const r = Object.fromEntries(Object.entries(o).filter(([, x]) => x !== undefined)) as T; return Object.keys(r).length ? r : undefined; };
function cobrancaDoTexto(t: CobrancaTexto): Cobranca | undefined {
  const versao = (x: TabelaTexto) => x.especifica ? x.versao.trim() || undefined : undefined;
  return semVazios<Cobranca>({
    digitosCarteira: numDo(t.digitosCarteira), digitosGuia: numDo(t.digitosGuia), digitosSenha: numDo(t.digitosSenha),
    tabelaHonorarios: t.tabelaHonorarios.trim() || undefined, percentualPorte: numDo(t.percentualPorte), valorUco: formatarValor(t.valorUco) || undefined, valorFilme: formatarValor(t.valorFilme) || undefined,
    tabelaMedicamentos: t.medicamentos.tabela.trim() || undefined, versaoMedicamentos: versao(t.medicamentos), percentualMedicamentos: numDo(t.medicamentos.percentual),
    tabelaMateriais: t.materiais.tabela.trim() || undefined, versaoMateriais: versao(t.materiais), percentualMateriais: numDo(t.materiais.percentual),
    previsaoPagamento: t.previsaoPagamento.trim() || undefined,
    impostos: semVazios(Object.fromEntries(CHAVES_IMPOSTOS.map(k => [k, numDo(t.impostos[k])])) as Impostos),
    // "Não" só conta quando há ISSQN informado; sem nada, fica em branco
    issRetido: t.issRetido ? true : numDo(t.impostos.issqn) !== undefined ? false : undefined,
  });
}

// lista suspensa com as tabelas conhecidas e "Outra…", que abre um campo para digitar
function EscolhaTabela({ rotulo, opcoes, valor, onChange }: { rotulo: string; opcoes: string[]; valor: string; onChange: (v: string) => void }) {
  const [outra, setOutra] = useState(() => !!valor && !opcoes.includes(valor));
  return <Campo rotulo={rotulo}>
    <select value={outra ? '__outra' : valor} onChange={e => { const v = e.target.value; if (v === '__outra') { setOutra(true); onChange(''); } else { setOutra(false); onChange(v); } }}>
      <option value="">Não informada</option>{opcoes.map(o => <option key={o}>{o}</option>)}<option value="__outra">Outra…</option>
    </select>
    {outra && <input className="table-other" aria-label={`${rotulo}: qual`} maxLength={60} value={valor} onChange={e => onChange(e.target.value)} placeholder="Qual tabela?" autoFocus />}
  </Campo>;
}
function Sufixo({ valor, onChange, sufixo, rotulo, placeholder }: { valor: string; onChange: (v: string) => void; sufixo: string; rotulo: string; placeholder?: string }) {
  return <div className="money-input suffix"><input aria-label={rotulo} inputMode="decimal" value={valor} onChange={e => onChange(e.target.value.replace(/[^\d,.-]/g, ''))} placeholder={placeholder} /><span>{sufixo}</span></div>;
}
// medicamentos e materiais: tabela, versão (atual ou específica) e percentual negociado
function BlocoTabela({ nome, opcoes, valor, onChange }: { nome: string; opcoes: string[]; valor: TabelaTexto; onChange: (v: TabelaTexto) => void }) {
  const muda = (v: Partial<TabelaTexto>) => onChange({ ...valor, ...v });
  return <div className="form-grid">
    <EscolhaTabela rotulo={`Tabela de ${nome}`} opcoes={opcoes} valor={valor.tabela} onChange={tabela => muda({ tabela })} />
    <Campo rotulo="Percentual negociado" dica="Use sinal de menos para desconto (ex.: -10)."><Sufixo rotulo={`Percentual negociado de ${nome}`} sufixo="%" valor={valor.percentual} onChange={percentual => muda({ percentual })} placeholder="0" /></Campo>
    <div className="field wide"><span>Versão da tabela</span>
      <div className="version-row"><Segmentado rotulo={`Versão da tabela de ${nome}`} valor={valor.especifica ? 'especifica' : 'atual'} onChange={v => muda({ especifica: v === 'especifica' })} opcoes={[{ valor: 'atual', rotulo: 'Atual' }, { valor: 'especifica', rotulo: 'Versão específica' }]} />
        {valor.especifica && <input aria-label={`Qual versão da tabela de ${nome}`} maxLength={60} value={valor.versao} onChange={e => muda({ versao: e.target.value })} placeholder="Ex.: Edição 1.234 – jan/2026" autoFocus />}</div>
    </div>
  </div>;
}
type RascunhoConvenio = { suspensoAtendimento: boolean; suspensoMarcacao: boolean; cob: CobrancaTexto };
function EditorCobranca({ d, patch }: { d: RascunhoConvenio; patch: (v: Partial<RascunhoConvenio>) => void }) {
  const cob = (v: Partial<CobrancaTexto>) => patch({ cob: { ...d.cob, ...v } });
  const imposto = (k: keyof Impostos, v: string) => cob({ impostos: { ...d.cob.impostos, [k]: v } });
  const simNao = [{ valor: 'nao' as const, rotulo: 'Não' }, { valor: 'sim' as const, rotulo: 'Sim' }];
  const digitos = (k: 'digitosCarteira' | 'digitosGuia' | 'digitosSenha', rotulo: string) =>
    <Campo rotulo={rotulo}><Sufixo rotulo={rotulo} sufixo="dígitos" valor={d.cob[k]} onChange={v => cob({ [k]: v.replace(/\D/g, '').slice(0, 2) })} placeholder="—" /></Campo>;
  return <div className="billing">
    <div className="form-grid">
      <div className={`field${d.suspensoAtendimento ? ' suspend-on' : ''}`}><span>Atendimento suspenso</span><Segmentado rotulo="Atendimento suspenso" valor={d.suspensoAtendimento ? 'sim' : 'nao'} onChange={v => patch({ suspensoAtendimento: v === 'sim' })} opcoes={simNao} /></div>
      <div className={`field${d.suspensoMarcacao ? ' suspend-on' : ''}`}><span>Marcação suspensa</span><Segmentado rotulo="Marcação suspensa" valor={d.suspensoMarcacao ? 'sim' : 'nao'} onChange={v => patch({ suspensoMarcacao: v === 'sim' })} opcoes={simNao} /></div>
    </div>
    <h4 className="billing-title">Quantidade de dígitos</h4>
    <div className="form-grid cols-3">
      {digitos('digitosCarteira', 'Carteira')}
      {digitos('digitosGuia', 'Guia da operadora')}
      {digitos('digitosSenha', 'Senha do convênio')}
    </div>
    <h4 className="billing-title">Honorários</h4>
    <div className="form-grid">
      <EscolhaTabela rotulo="Tabela de honorários" opcoes={TABELAS_HONORARIOS} valor={d.cob.tabelaHonorarios} onChange={v => cob({ tabelaHonorarios: v })} />
      <Campo rotulo="Porte" dica="Percentual acrescido ao porte."><Sufixo rotulo="Porte" sufixo="%" valor={d.cob.percentualPorte} onChange={v => cob({ percentualPorte: v })} placeholder="0" /></Campo>
      <Campo rotulo="UCO" dica="Valor negociado."><InputMoeda rotulo="UCO" valor={d.cob.valorUco} onChange={v => cob({ valorUco: v })} /></Campo>
      <Campo rotulo="Filme" dica="Valor negociado."><InputMoeda rotulo="Filme" valor={d.cob.valorFilme} onChange={v => cob({ valorFilme: v })} /></Campo>
    </div>
    <h4 className="billing-title">Medicamentos</h4>
    <BlocoTabela nome="medicamentos" opcoes={TABELAS_MEDICAMENTOS} valor={d.cob.medicamentos} onChange={medicamentos => cob({ medicamentos })} />
    <h4 className="billing-title">Materiais</h4>
    <BlocoTabela nome="materiais" opcoes={TABELAS_MATERIAIS} valor={d.cob.materiais} onChange={materiais => cob({ materiais })} />
    <h4 className="billing-title">Regras financeiras</h4>
    <div className="form-grid">
      <Campo rotulo="Data ou previsão de pagamento" wide dica="Como a operadora paga: dia fixo, prazo após o envio do lote etc."><input maxLength={120} value={d.cob.previsaoPagamento} onChange={e => cob({ previsaoPagamento: e.target.value })} placeholder="Ex.: Dia 20 do mês seguinte ao envio do lote" /></Campo>
    </div>
    <div className="form-grid cols-3 taxes">
      {IMPOSTOS.map(({ chave, rotulo }) => <Campo key={chave} rotulo={rotulo}><Sufixo rotulo={rotulo} sufixo="%" valor={d.cob.impostos[chave]} onChange={v => imposto(chave, v)} placeholder="0" /></Campo>)}
    </div>
    <div className="form-grid">
      <div className="field"><span>ISSQN retido na fonte</span><Segmentado rotulo="ISSQN retido na fonte" valor={d.cob.issRetido ? 'sim' : 'nao'} onChange={v => cob({ issRetido: v === 'sim' })} opcoes={simNao} /></div>
      <Campo rotulo="ISSQN"><Sufixo rotulo="ISSQN" sufixo="%" valor={d.cob.impostos.issqn} onChange={v => imposto('issqn', v)} placeholder="0" /></Campo>
    </div>
  </div>;
}

// --- organização e clínica ---

function FormOrganizacao({ fechar }: { fechar: () => void }) {
  const { executar } = useStore();
  const r = useRascunho(() => ({ nome: '' }));
  const salvar = () => r.rodar(async () => {
    if (!r.d.nome.trim()) { r.setErro('Informe o nome da organização.'); return false; }
    const ok = await executar('salvarOrganizacao', [{ id: novoId('org'), nome: r.d.nome }], 'Organização cadastrada');
    if (ok) fechar();
    return ok;
  });
  return <Dialogo titulo="Cadastrar organização" descricao="A organização agrupa as clínicas de um mesmo grupo." fechar={fechar} alterado={r.alterado} onSalvar={salvar} ocupado={r.ocupado} erro={r.erro}>
    <div className="form-grid"><Campo rotulo="Nome da organização" wide><input required maxLength={200} value={r.d.nome} onChange={e => r.patch({ nome: e.target.value })} placeholder="Ex.: Clínica de Oncologia e Mastologia" /></Campo></div>
  </Dialogo>;
}

function FormClinica({ id, fechar }: { id?: string; fechar: () => void }) {
  const { visao, usuario, executar } = useStore();
  const c = visao.banco.clinicas.find(x => x.id === id);
  const e0 = c?.endereco ?? {};
  const r = useRascunho(() => ({
    nome: c?.nome ?? '', logo: c?.logo, organizacaoId: c?.organizacaoId ?? visao.banco.organizacoes[0]?.id ?? '', cnpj: c?.cnpj ?? '', razaoSocial: c?.razaoSocial ?? '',
    cnes: c?.cnes ?? '', email: c?.email ?? '', contatos: (c?.contatos ?? []).map(x => ({ ...x, telefone: formatarTelefone(x.telefone) })),
    endereco: { cep: formatarCep(e0.cep), logradouro: e0.logradouro ?? '', numero: e0.numero ?? '', complemento: e0.complemento ?? '', bairro: e0.bairro ?? '', cidade: e0.cidade ?? '', uf: e0.uf ?? '' },
  }));
  const { d, patch } = r;
  const end = (v: Partial<typeof d.endereco>) => patch({ endereco: { ...d.endereco, ...v } });
  const contato = (k: number, v: Partial<Contato>) => patch({ contatos: d.contatos.map((x, i) => i === k ? { ...x, ...v } : x) });
  const salvar = () => r.rodar(async () => {
    if (!d.nome.trim()) { r.setErro('Informe o nome da clínica.'); return false; }
    const contatos = d.contatos.map(x => ({ rotulo: x.rotulo.trim(), telefone: x.telefone.trim() })).filter(x => x.telefone);
    const ok = await executar('salvarClinica', [{ id: c?.id ?? novoId('clinica'), cor: c?.cor, ...d, contatos }], c ? 'Clínica atualizada' : 'Clínica cadastrada');
    if (ok) fechar();
    return ok;
  });
  return <Dialogo titulo={c ? 'Editar clínica' : 'Cadastrar clínica'} descricao="Identificação, contatos e endereço da clínica. Campos desconhecidos podem ficar em branco." fechar={fechar} alterado={r.alterado} onSalvar={salvar} ocupado={r.ocupado} erro={r.erro}>
    <Secao n="01" titulo="Identificação">
      <div className="form-grid">
        <EnvioLogo nome={d.nome} cor={c?.cor} valor={d.logo} onChange={logo => patch({ logo })} comLogosDaRede />
        <Campo rotulo="Nome da clínica" wide><input required maxLength={200} value={d.nome} onChange={e => patch({ nome: e.target.value })} placeholder="Ex.: COMN" /></Campo>
        {(!c || podeCriarClinica(usuario)) && <Campo rotulo="Organização" wide><select value={d.organizacaoId} onChange={e => patch({ organizacaoId: e.target.value })}>{visao.banco.organizacoes.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></Campo>}
        <Campo rotulo="CNPJ" dica="Informe apenas se confirmado para esta clínica."><input maxLength={25} value={d.cnpj} onChange={e => patch({ cnpj: e.target.value })} placeholder="Não informado" /></Campo>
        <Campo rotulo="Razão social"><input maxLength={300} required={!!d.cnpj.trim()} value={d.razaoSocial} onChange={e => patch({ razaoSocial: e.target.value })} /></Campo>
        <Campo rotulo="CNES" dica="Cadastro Nacional de Estabelecimentos de Saúde: 7 dígitos."><input inputMode="numeric" maxLength={9} value={d.cnes} onChange={e => patch({ cnes: e.target.value.replace(/\D/g, '').slice(0, 7) })} placeholder="0000000" /></Campo>
      </div>
    </Secao>
    <Secao n="02" titulo="Contatos" sub="Aparecem para toda a equipe no topo da unidade.">
      <div className="form-grid">
        <Campo rotulo="E-mail" wide><input type="email" maxLength={200} value={d.email} onChange={e => patch({ email: e.target.value })} placeholder="contato@clinica.com.br" autoComplete="off" /></Campo>
        <Grupo rotulo="Telefones e WhatsApp">
          {d.contatos.length > 0 && <div className="contact-list">{d.contatos.map((x, k) => <div key={k} className="contact-row">
            <input aria-label={`Descrição do contato ${k + 1}`} maxLength={60} value={x.rotulo} onChange={e => contato(k, { rotulo: e.target.value })} placeholder="Ex.: Recepção, WhatsApp, Faturamento" />
            <input aria-label={`Telefone do contato ${k + 1}`} inputMode="tel" maxLength={40} value={x.telefone} onChange={e => contato(k, { telefone: e.target.value.replace(/[^\d\s()+\-.]/g, '') })} onBlur={() => contato(k, { telefone: formatarTelefone(x.telefone) })} placeholder="(84) 3211-0000" />
            <button type="button" className="icon-button" aria-label={`Remover contato ${x.rotulo || k + 1}`} onClick={() => patch({ contatos: d.contatos.filter((_, i) => i !== k) })}><X size={15} /></button>
          </div>)}</div>}
          <button type="button" className="button secondary add-row" onClick={() => patch({ contatos: [...d.contatos, { rotulo: d.contatos.length ? '' : 'Recepção', telefone: '' }] })}><Plus size={15} />Adicionar contato</button>
        </Grupo>
      </div>
    </Secao>
    <Secao n="03" titulo="Endereço">
      <div className="form-grid address-grid">
        <Campo rotulo="CEP"><input inputMode="numeric" maxLength={9} value={d.endereco.cep} onChange={e => end({ cep: e.target.value.replace(/[^\d-]/g, '') })} onBlur={() => end({ cep: formatarCep(d.endereco.cep) || d.endereco.cep })} placeholder="00000-000" /></Campo>
        <Campo rotulo="Logradouro" wide><input maxLength={200} value={d.endereco.logradouro} onChange={e => end({ logradouro: e.target.value })} placeholder="Rua, avenida…" /></Campo>
        <Campo rotulo="Número"><input maxLength={20} value={d.endereco.numero} onChange={e => end({ numero: e.target.value })} placeholder="Ex.: 1200 ou S/N" /></Campo>
        <Campo rotulo="Complemento"><input maxLength={100} value={d.endereco.complemento} onChange={e => end({ complemento: e.target.value })} placeholder="Sala, andar, bloco" /></Campo>
        <Campo rotulo="Bairro"><input maxLength={100} value={d.endereco.bairro} onChange={e => end({ bairro: e.target.value })} /></Campo>
        <Campo rotulo="Cidade"><input maxLength={100} value={d.endereco.cidade} onChange={e => end({ cidade: e.target.value })} /></Campo>
        <Campo rotulo="UF"><select value={d.endereco.uf} onChange={e => end({ uf: e.target.value })}><option value="">—</option>{states.map(s => <option key={s}>{s}</option>)}</select></Campo>
      </div>
    </Secao>
  </Dialogo>;
}

// --- usuário ---

function FormUsuario({ id, fechar }: { id?: string; fechar: () => void }) {
  const { visao, executar } = useStore();
  const us = visao.banco.usuarios.find(x => x.id === id);
  const r = useRascunho<Usuario & { senha: string }>(() => ({ id: us?.id ?? novoId('usuario'), nome: us?.nome ?? '', login: us?.login ?? '', email: us?.email ?? '', papel: us?.papel ?? 'recepcao', clinicas: us?.clinicas ?? [], senha: '' }));
  const { d, patch } = r;
  const todas = d.papel === 'administrador' || d.papel === 'comercial';
  const salvar = () => r.rodar(async () => {
    if (!d.nome.trim() || !d.login.trim()) { r.setErro('Informe nome e login.'); return false; }
    if (!us && d.senha.length < 8) { r.setErro('Defina uma senha inicial com pelo menos 8 caracteres.'); return false; }
    const { senha, ...usuario } = d;
    const ok = await executar('salvarUsuario', [{ ...usuario, clinicas: todas ? [] : usuario.clinicas }], us ? 'Usuário atualizado' : 'Usuário cadastrado', { senha: senha || undefined });
    if (ok) fechar();
    return ok;
  });
  const excluir = us && (() => r.rodar(async () => { const ok = await executar('excluirUsuario', [us.id], `${us.nome} excluído`); if (ok) fechar(); return ok; }));
  return <Dialogo titulo={us ? 'Editar usuário' : 'Cadastrar usuário'} descricao="Quem acessa o guia, com qual papel e em quais clínicas." fechar={fechar} alterado={r.alterado} onSalvar={salvar} onExcluir={excluir || undefined} rotuloExcluir={us?.nome} ocupado={r.ocupado} erro={r.erro}>
    <Secao n="01" titulo="Dados de acesso">
      <div className="form-grid">
        <Campo rotulo="Nome" wide><input required maxLength={200} value={d.nome} onChange={e => patch({ nome: e.target.value })} placeholder="Ex.: Recepção COMN tarde" /></Campo>
        <Campo rotulo="Login" dica="Letras sem acento, números, ponto e hífen."><input required maxLength={100} autoComplete="off" value={d.login} onChange={e => patch({ login: e.target.value.toLowerCase() })} placeholder="recepcao.comn" /></Campo>
        <Campo rotulo="E-mail (opcional)"><input type="email" maxLength={200} value={d.email ?? ''} onChange={e => patch({ email: e.target.value })} placeholder="nome@clinica.com.br" /></Campo>
        <Campo rotulo={us ? 'Nova senha (opcional)' : 'Senha inicial'} wide dica={us ? 'Preencha só para redefinir. A pessoa troca no próximo acesso.' : 'Pelo menos 8 caracteres. A pessoa troca no primeiro acesso.'}><input type="password" autoComplete="new-password" maxLength={256} value={d.senha} onChange={e => patch({ senha: e.target.value })} /></Campo>
      </div>
    </Secao>
    <Secao n="02" titulo="Papel">
      <div className="role-grid" role="radiogroup" aria-label="Papel">{(Object.keys(PAPEIS) as Papel[]).map(p => <label key={p} className={`role-card${d.papel === p ? ' on' : ''}`}><input type="radio" name="papel" checked={d.papel === p} onChange={() => patch({ papel: p })} /><span><strong>{PAPEIS[p].rotulo}</strong><small>{PAPEIS[p].descricao}</small></span></label>)}</div>
    </Secao>
    <Secao n="03" titulo="Clínicas vinculadas">
      {todas ? <p className="info-note">{PAPEIS[d.papel].rotulo} acessa todas as clínicas.</p>
        : <div className="org-checks">{visao.banco.organizacoes.map(o => { const cs = visao.banco.clinicas.filter(c => c.organizacaoId === o.id); return cs.length > 0 && <div key={o.id}><p className="eyebrow">{o.nome.toUpperCase()}</p><div className="check-pills">{cs.map(c => <label key={c.id} className="check-pill"><input type="checkbox" checked={d.clinicas.includes(c.id)} onChange={e => patch({ clinicas: e.target.checked ? [...d.clinicas, c.id] : d.clinicas.filter(x => x !== c.id) })} /><span><Building2 size={12} />{c.nome}</span></label>)}</div></div>; })}</div>}
    </Secao>
  </Dialogo>;
}

// --- senha do próprio usuário ---

function FormSenha({ fechar }: { fechar: () => void }) {
  const { alterarSenha, session } = useAuth();
  const { avisar } = useStore();
  const r = useRascunho(() => ({ atual: '', nova: '', confirmar: '' }));
  const salvar = () => r.rodar(async () => {
    if (r.d.nova.length < 8) { r.setErro('A nova senha precisa de pelo menos 8 caracteres.'); return false; }
    if (r.d.nova !== r.d.confirmar) { r.setErro('A confirmação não confere com a nova senha.'); return false; }
    try { await alterarSenha(r.d.atual, r.d.nova); } catch (e) { r.setErro((e as Error).message); return false; }
    avisar('Senha alterada'); fechar();
    return true;
  });
  return <Dialogo titulo="Trocar minha senha" descricao={session?.trocarSenha ? 'Esta é uma senha inicial. Escolha uma senha só sua.' : 'As outras sessões abertas com o seu usuário serão encerradas.'} fechar={fechar} alterado={r.alterado} onSalvar={salvar} ocupado={r.ocupado} erro={r.erro} rotuloSalvar="Trocar senha">
    <div className="form-grid">
      <Campo rotulo="Senha atual" wide><input type="password" required autoComplete="current-password" maxLength={256} value={r.d.atual} onChange={e => r.patch({ atual: e.target.value })} /></Campo>
      <Campo rotulo="Nova senha" dica="Pelo menos 8 caracteres."><input type="password" required autoComplete="new-password" maxLength={256} value={r.d.nova} onChange={e => r.patch({ nova: e.target.value })} /></Campo>
      <Campo rotulo="Confirmar nova senha"><input type="password" required autoComplete="new-password" maxLength={256} value={r.d.confirmar} onChange={e => r.patch({ confirmar: e.target.value })} /></Campo>
    </div>
  </Dialogo>;
}

export function Formularios() {
  const { form, abrirForm } = useStore();
  const fechar = () => abrirForm(null);
  const f: Formulario = form;
  if (!f) return null;
  // `key` recria o formulário ao trocar de cadastro
  const k = JSON.stringify(f);
  switch (f.tipo) {
    case 'profissional': return <FormProfissional key={k} clinicaId={f.clinicaId} id={f.id} fechar={fechar} />;
    case 'exame': return <FormExame key={k} clinicaId={f.clinicaId} id={f.id} fechar={fechar} />;
    case 'especialidade': return <FormEspecialidade key={k} clinicaId={f.clinicaId} id={f.id} fechar={fechar} />;
    case 'convenio': return <FormConvenio key={k} clinicaId={f.clinicaId} id={f.id} fechar={fechar} />;
    case 'organizacao': return <FormOrganizacao key={k} fechar={fechar} />;
    case 'clinica': return <FormClinica key={k} id={f.id} fechar={fechar} />;
    case 'usuario': return <FormUsuario key={k} id={f.id} fechar={fechar} />;
    case 'senha': return <FormSenha key={k} fechar={fechar} />;
  }
}

// redefinir senha de outro usuário pela tela Usuários
export async function redefinirSenha(id: string, senha: string) {
  const r = await apiFetch(`/api/usuarios/${encodeURIComponent(id)}/senha`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senha }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Não foi possível redefinir a senha.');
}
