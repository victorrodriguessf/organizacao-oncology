// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Todos os profissionais das unidades que o usuário vê. Cada clínica tem a própria ficha do médico:
// aqui as fichas do mesmo profissional (mesmo registro, ou mesmo nome sem registro) aparecem juntas.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2 } from 'lucide-react';
import { useStore } from '../store';
import { DIVISOES_TUMOR, type Profissional } from '../lib/modelo';
import { combina, especialidadesDo, pontuacao, semAcento, unicosPorNome } from '../lib/regras';
import { Avatar, Destaque, DivisoesTumor, Empty, Query } from '../ui';
import { fichaLink } from '../cartoes';
import { Breadcrumb, Crumb } from './Unidade';

const POR_PAGINA = 18;
const chave = (p: Profissional) => p.registro ? `${p.conselho ?? ''}:${p.registro}` : `nome:${semAcento(p.nome).trim()}`;

export function ProfissionaisDaRede() {
  const { visao, clinicas } = useStore();
  const b = visao.banco;
  const [q, setQ] = useState('');
  const [clinicaId, setClinica] = useState('');
  const [pagina, setPagina] = useState(0);
  const grupos = new Map<string, Profissional[]>();
  for (const p of b.profissionais) if (!clinicaId || p.clinicaId === clinicaId) grupos.set(chave(p), [...(grupos.get(chave(p)) ?? []), p]);
  const nomeEsp = (id: string) => b.especialidades.find(e => e.id === id)?.nome ?? '';
  const tumoresDe = (fichas: Profissional[]) => unicosPorNome(fichas.flatMap(f => f.tumores ?? []));
  const texto = (fichas: Profissional[]) => [fichas[0].nome, fichas[0].conselho, fichas[0].registro, ...fichas.flatMap(f => especialidadesDo(f).map(nomeEsp)), ...tumoresDe(fichas).map(t => `${t} ${DIVISOES_TUMOR.find(d => d.nome === t)?.palavras ?? ''}`)].join(' ');
  const lista = [...grupos.values()].filter(f => combina(texto(f), q))
    .sort((a, c) => q.trim() ? pontuacao(texto(c), q) - pontuacao(texto(a), q) : a[0].nome.localeCompare(c[0].nome, 'pt-BR'));
  const paginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA));
  const atual = Math.min(pagina, paginas - 1);
  const filtrar = (f: () => void) => { f(); setPagina(0); };
  return <>
    <Breadcrumb><Crumb>Profissionais</Crumb></Breadcrumb>
    <div className="page-title reveal"><div><span className="eyebrow">CORPO CLÍNICO DA REDE</span><h1>Profissionais da rede</h1><p>Encontre um profissional e abra a ficha dele em cada unidade em que atende.</p></div><span className="badge">{grupos.size} profissionais</span></div>
    <div className="filters">
      <Query label="Buscar profissional" value={q} onChange={v => filtrar(() => setQ(v))} placeholder="Buscar nome, especialidade, divisão de tumor ou registro…" />
      {clinicas.length > 1 && <select className="filter-select" aria-label="Unidade" value={clinicaId} onChange={e => filtrar(() => setClinica(e.target.value))}><option value="">Todas as unidades</option>{clinicas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>}
    </div>
    <div className="people-grid">{lista.slice(atual * POR_PAGINA, atual * POR_PAGINA + POR_PAGINA).map(fichas => {
      const p = fichas[0];
      const esps = [...new Set(fichas.flatMap(f => especialidadesDo(f).map(nomeEsp)).filter(Boolean))];
      return <div className="person-card static" key={chave(p)}>
        <Avatar nome={p.nome} foto={p.foto} />
        <div className="person-card-main"><h3><Destaque texto={p.nome} q={q} /></h3>{p.registro && <span>{p.conselho} {p.registro}{p.uf ? ` / ${p.uf}` : ''}</span>}<p>{esps.join(' · ') || 'Especialidade não informada'}</p><DivisoesTumor tumores={tumoresDe(fichas)} max={4} /></div>
        <div className="person-card-foot units">{fichas.map(f => <Link key={f.id} to={fichaLink(f.clinicaId, f.id)}><Building2 size={13} />{b.clinicas.find(c => c.id === f.clinicaId)?.nome ?? f.clinicaId}<ArrowRight size={13} /></Link>)}</div>
      </div>;
    })}</div>
    {!lista.length && <Empty title="Nenhum profissional encontrado">Tente outro nome, especialidade ou número de registro.</Empty>}
    {lista.length > POR_PAGINA && <div className="pagination"><span>{lista.length} profissionais encontrados</span><div><button disabled={atual === 0} onClick={() => setPagina(atual - 1)}>Anterior</button><span>{atual + 1} / {paginas}</span><button disabled={atual === paginas - 1} onClick={() => setPagina(atual + 1)}>Próxima</button></div></div>}
  </>;
}
