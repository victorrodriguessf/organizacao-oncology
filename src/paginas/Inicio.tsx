// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Building2, FlaskConical, LayoutGrid, List, Settings2, ShieldCheck, Stethoscope, Users } from 'lucide-react';
import { useStore } from '../store';
import { podeGerenciarUnidades } from '../lib/permissoes';
import { especialidadesDo } from '../lib/regras';
import { Empty, LogoMarca } from '../ui';

export const unidadeLink = (id: string, resto = '') => `/unidades/${encodeURIComponent(id)}${resto}`;

type Modo = 'grade' | 'lista';
const CHAVE_MODO = 'oncology:unidades-modo';
const lerModo = (): Modo => { try { return localStorage.getItem(CHAVE_MODO) === 'lista' ? 'lista' : 'grade'; } catch { return 'grade'; } };
const ordem = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base', numeric: true });

export function Inicio() {
  const { visao, usuario, clinicas, ultimaClinica } = useStore();
  const [modo, setModo] = useState<Modo>(lerModo);
  useEffect(() => { try { localStorage.setItem(CHAVE_MODO, modo); } catch { /* segue em memória */ } }, [modo]);
  const b = visao.banco;
  // Central e Recepção com uma unidade só não têm o que escolher: vão direto ao atendimento
  if (clinicas.length === 1 && !podeGerenciarUnidades(usuario)) return <Navigate to={unidadeLink(clinicas[0].id)} replace />;
  const nomesEsp = new Set(b.especialidades.filter(e => b.profissionais.some(p => especialidadesDo(p).includes(e.id))).map(e => e.nome.toLocaleLowerCase('pt-BR')));
  const orgDe = (organizacaoId: string) => b.organizacoes.find(o => o.id === organizacaoId)?.nome ?? '';
  // uma grade só, em ordem: organização e, dentro dela, a unidade (sem buracos entre grupos)
  const unidades = [...clinicas]
    .sort((x, y) => ordem(orgDe(x.organizacaoId), orgDe(y.organizacaoId)) || ordem(x.nome, y.nome))
    .map(c => {
      const org = orgDe(c.organizacaoId);
      return {
        c, org: org && org !== c.nome ? org : c.razaoSocial || 'Unidade da rede',
        profissionais: b.profissionais.filter(p => p.clinicaId === c.id).length,
        especialidades: b.especialidades.filter(e => e.clinicaId === c.id).length,
        exames: b.exames.filter(e => e.clinicaId === c.id).length,
        atual: c.id === ultimaClinica,
      };
    });
  const marca = (c: (typeof unidades)[number]['c']) => c.logo ? <img src={c.logo} alt={c.nome} /> : <span className="text-brand"><LogoMarca nome={c.nome} cor={c.cor} />{c.nome}</span>;
  const cor = (c: (typeof unidades)[number]['c']) => ({ '--unit-color': c.cor ?? 'var(--primary)' } as React.CSSProperties);
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

  return <>
    <section className="page-card home-intro reveal">
      <span className="page-icon"><Building2 size={22} /></span>
      <div className="page-card-text"><h1>Guia comercial</h1><p>Profissionais, convênios, exames e preparos de cada clínica num só lugar. Comece escolhendo uma unidade.</p></div>
      <span className="badge">{plural(clinicas.length, 'unidade', 'unidades')} com acesso</span>
    </section>
    <div className="overview-numbers stat-cards reveal">
      <div className="tone-a"><Users size={19} /><strong>{b.profissionais.length}</strong><span>fichas de profissionais</span></div>
      <div className="tone-b"><Building2 size={19} /><strong>{clinicas.length}</strong><span>unidades com acesso</span></div>
      <div className="tone-c"><Stethoscope size={19} /><strong>{nomesEsp.size}</strong><span>especialidades com profissional</span></div>
      <div className="tone-d"><ShieldCheck size={19} /><strong>{b.convenios.length}</strong><span>convênios cadastrados</span></div>
    </div>
    <section className="reveal">
      <div className="section-heading">
        <div><h2>Unidades</h2><p>Em ordem de organização e nome da unidade.</p></div>
        <div className="heading-actions">
          <div className="segmented view-switch" role="radiogroup" aria-label="Exibição das unidades">
            <button type="button" role="radio" aria-checked={modo === 'grade'} className={modo === 'grade' ? 'active' : ''} onClick={() => setModo('grade')}><LayoutGrid size={15} />Grade</button>
            <button type="button" role="radio" aria-checked={modo === 'lista'} className={modo === 'lista' ? 'active' : ''} onClick={() => setModo('lista')}><List size={15} />Lista</button>
          </div>
          {podeGerenciarUnidades(usuario) && <Link className="button secondary" to="/clinicas"><Settings2 size={15} />Gerenciar unidades</Link>}
        </div>
      </div>
      {!unidades.length && <Empty title="Nenhuma unidade vinculada" icon={<Building2 size={25} />}>Peça ao Administrador para vincular seu usuário a uma clínica.</Empty>}

      {unidades.length > 0 && modo === 'grade' && <div className="unit-grid">{unidades.map((u, i) =>
        <Link to={unidadeLink(u.c.id)} className={`unit-tile${u.atual ? ' current' : ''}`} key={u.c.id} style={cor(u.c)}>
          <div className="unit-tile-top"><span className="unit-index">{String(i + 1).padStart(2, '0')}{u.atual && <em>Última acessada</em>}</span><span className="round-arrow"><ArrowUpRight size={18} /></span></div>
          <div className="unit-image">{marca(u.c)}</div>
          <h3>{u.c.nome}</h3><p className="cnpj">{u.org}</p>
          <div className="unit-tile-stats"><span><Users size={14} />{plural(u.profissionais, 'profissional', 'profissionais')}</span><span><Stethoscope size={14} />{plural(u.especialidades, 'especialidade', 'especialidades')}</span><span><FlaskConical size={14} />{plural(u.exames, 'exame', 'exames')}</span></div>
          <div className="unit-tile-link">{u.atual ? 'Continuar na unidade' : 'Entrar na unidade'}<ArrowRight size={15} /></div>
        </Link>)}</div>}

      {unidades.length > 0 && modo === 'lista' && <div className="unit-list" role="list">
        <div className="unit-list-head" aria-hidden="true"><span>#</span><span>Unidade</span><span>Profissionais</span><span>Especialidades</span><span>Exames</span><span /></div>
        {unidades.map((u, i) =>
          <Link role="listitem" to={unidadeLink(u.c.id)} className={`unit-row${u.atual ? ' current' : ''}`} key={u.c.id} style={cor(u.c)}>
            <span className="unit-index">{String(i + 1).padStart(2, '0')}</span>
            <span className="unit-row-main"><span className="unit-row-logo">{u.c.logo ? <img src={u.c.logo} alt="" /> : <LogoMarca nome={u.c.nome} cor={u.c.cor} />}</span><span className="unit-row-name"><strong>{u.c.nome}{u.atual && <em>Última acessada</em>}</strong><small>{u.org}</small></span></span>
            <span className="unit-row-stats">
              <span className="unit-row-stat" title="Profissionais"><Users size={14} />{u.profissionais}<small>{u.profissionais === 1 ? 'profissional' : 'profissionais'}</small></span>
              <span className="unit-row-stat" title="Especialidades"><Stethoscope size={14} />{u.especialidades}<small>{u.especialidades === 1 ? 'especialidade' : 'especialidades'}</small></span>
              <span className="unit-row-stat" title="Exames"><FlaskConical size={14} />{u.exames}<small>{u.exames === 1 ? 'exame' : 'exames'}</small></span>
            </span>
            <span className="unit-row-go">{u.atual ? 'Continuar' : 'Entrar'}<ArrowRight size={15} /></span>
          </Link>)}
      </div>}
    </section>
    <div className="home-note reveal"><ShieldCheck size={23} /><div><strong>Cada unidade com suas informações.</strong><p>Convênios, horários, exames e regras são consultados no contexto da clínica selecionada. Use Ctrl K para buscar a qualquer momento.</p></div><span>Mais clareza para cuidar.</span></div>
  </>;
}
