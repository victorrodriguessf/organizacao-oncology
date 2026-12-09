// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Cartões usados em várias telas da unidade. Faixa da semana, "Atende hoje" e restrições do plano.
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, TriangleAlert } from 'lucide-react';
import { DIAS, type Horario, type Profissional } from './lib/modelo';
import { useUnidade } from './store';
import { Avatar, Chip, Destaque, DivisoesTumor, useHoje } from './ui';
import { unidadeLink } from './paginas/Inicio';

// O exame aberto fica na URL (?exame=): o painel lateral sobrevive a recarregar e ao "voltar"
export function useExameAberto() {
  const [params, setParams] = useSearchParams();
  const exameId = params.get('exame');
  const abrirExame = (id: string | null) => setParams(() => { const n = new URLSearchParams(window.location.search); if (id) n.set('exame', id); else n.delete('exame'); return n; }, { replace: !id });
  return { exameId, abrirExame };
}

export const fichaLink = (clinicaId: string, profissionalId: string) => unidadeLink(clinicaId, `/profissionais/${encodeURIComponent(profissionalId)}`);

// Semana em seis colunas: dia com atendimento em verde, hoje em destaque
export function FaixaSemana({ horarios, hoje, texto }: { horarios: Horario[]; hoje: string | null; texto?: string }) {
  if (!horarios.length) return <p className="week-empty"><CalendarDays size={14} />{texto ? texto : 'Horários não informados'}</p>;
  return <div className="week-strip" aria-label="Dias e horários de atendimento">{DIAS.map(d => {
    const h = horarios.find(x => x.dia === d);
    return <div key={d} className={`${h ? 'on' : ''}${d === hoje ? ' today' : ''}`} title={h ? `${d} · ${h.inicio}–${h.fim}` : `${d}: não atende`}><b>{d}</b>{h ? <span>{h.inicio}<br />{h.fim}</span> : <span>—<br />&nbsp;</span>}</div>;
  })}</div>;
}

export function AtendeHoje() { return <Chip tom="verde"><span className="pulse" />Atende hoje</Chip>; }

export function CartaoProfissional({ p, especialidade, destaque, q = '', onAbrir }: { p: Profissional; especialidade?: string; destaque?: React.ReactNode; q?: string; onAbrir?: () => void }) {
  const { plano } = useUnidade();
  const hoje = useHoje();
  const atendeHoje = !!hoje && p.horarios.some(h => h.dia === hoje);
  // restrições do plano da ligação aparecem por extenso; as demais viram só a contagem
  const doPlano = plano ? p.restricoes.filter(r => r.subtipoId === plano.subtipoId) : [];
  const outras = p.restricoes.length - doPlano.length;
  return <Link className="person-card" to={fichaLink(p.clinicaId, p.id)} onClick={onAbrir}>
    <Avatar nome={p.nome} foto={p.foto} />
    <div className="person-card-main"><h3><Destaque texto={p.nome} q={q} /></h3>{(p.conselho || p.registro) && <span>{p.conselho} {p.registro}{p.uf ? ` / ${p.uf}` : ''}</span>}{especialidade && <p>{especialidade}</p>}<DivisoesTumor tumores={p.tumores} max={3} /></div>
    <ArrowUpRight size={18} />
    <div className="person-card-week"><FaixaSemana horarios={p.horarios} hoje={hoje} texto={p.horariosTexto} /></div>
    {(atendeHoje || p.restricoes.length > 0 || p.valor) && <div className="person-card-chips">
      {atendeHoje && <AtendeHoje />}
      {doPlano.map((r, k) => <Chip key={k} tom="aviso"><TriangleAlert size={12} />{r.texto}</Chip>)}
      {outras > 0 && <Chip tom="aviso"><TriangleAlert size={12} />{outras === 1 ? '1 restrição' : `${outras} restrições`}</Chip>}
      {p.valor && <Chip>Particular {p.valor}</Chip>}
    </div>}
    {destaque && <div className="person-card-foot">{destaque}</div>}
  </Link>;
}

// Rostos de quem atende, sobrepostos; além do máximo, "+n"
export function PilhaAvatares({ pessoas, max = 4 }: { pessoas: { nome: string; foto?: string }[]; max?: number }) {
  const nomes = pessoas.map(p => p.nome);
  if (!nomes.length) return null;
  const resto = nomes.length - max;
  return <div className="avatar-stack" aria-hidden="true">{pessoas.slice(0, max).map((p, i) => <Avatar key={`${p.nome}-${i}`} nome={p.nome} foto={p.foto} />)}{resto > 0 && <span>+{resto}</span>}</div>;
}
