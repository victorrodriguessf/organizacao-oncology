// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Building2, FlaskConical, Settings2, ShieldCheck, Stethoscope, Users } from 'lucide-react';
import { useStore } from '../store';
import { podeGerenciarUnidades } from '../lib/permissoes';
import { especialidadesDo } from '../lib/regras';
import { Empty, LogoMarca } from '../ui';

export const unidadeLink = (id: string, resto = '') => `/unidades/${encodeURIComponent(id)}${resto}`;

export function Inicio() {
  const { visao, usuario, clinicas, ultimaClinica } = useStore();
  const b = visao.banco;
  // Central e Recepção com uma unidade só não têm o que escolher: vão direto ao atendimento
  if (clinicas.length === 1 && !podeGerenciarUnidades(usuario)) return <Navigate to={unidadeLink(clinicas[0].id)} replace />;
  const nomesEsp = new Set(b.especialidades.filter(e => b.profissionais.some(p => especialidadesDo(p).includes(e.id))).map(e => e.nome.toLocaleLowerCase('pt-BR')));
  const orgs = b.organizacoes.filter(o => clinicas.some(c => c.organizacaoId === o.id));
  let n = 0;
  return <>
    <section className="home-intro reveal"><div><div className="eyebrow">ONCOLOGY GROUP / GUIA DA REDE</div><h1>Pessoas que cuidam.<br /><span>Informações que conectam.</span></h1><p>Profissionais, convênios, exames e preparos de cada clínica<br className="desktop-break" /> num só lugar. Comece escolhendo uma unidade.</p></div><div className="intro-mark" aria-hidden="true"><i /><i /><i /><i /><span>UM ECOSSISTEMA DE CUIDADO</span></div></section>
    <div className="overview-numbers reveal"><div><Users size={19} /><strong>{b.profissionais.length}</strong><span>fichas de profissionais</span></div><div><Building2 size={19} /><strong>{clinicas.length}</strong><span>unidades com acesso</span></div><div><Stethoscope size={19} /><strong>{nomesEsp.size}</strong><span>especialidades com profissional</span></div><div><ShieldCheck size={19} /><strong>{b.convenios.length}</strong><span>convênios cadastrados</span></div></div>
    <section className="reveal">
      <div className="section-heading"><div><span className="eyebrow">NOSSA REDE</span><h2>Um cuidado próximo, em cada unidade.</h2><p>Informações de atendimento organizadas por clínica.</p></div>{podeGerenciarUnidades(usuario) ? <Link className="button secondary" to="/clinicas"><Settings2 size={15} />Gerenciar unidades</Link> : <span className="badge">{clinicas.length} unidades</span>}</div>
      {!orgs.length && <Empty title="Nenhuma unidade vinculada" icon={<Building2 size={25} />}>Peça ao Administrador para vincular seu usuário a uma clínica.</Empty>}
      {orgs.map(o => {
        const lista = clinicas.filter(c => c.organizacaoId === o.id);
        return <div key={o.id} className="org-block">
          {(lista.length > 1 || lista[0].nome !== o.nome) && <p className="org-name"><Building2 size={13} />{o.nome}</p>}
          <div className="unit-grid">{lista.map(c => {
            const fichas = b.profissionais.filter(p => p.clinicaId === c.id);
            const esp = b.especialidades.filter(e => e.clinicaId === c.id).length;
            const exames = b.exames.filter(e => e.clinicaId === c.id).length;
            const atual = c.id === ultimaClinica;
            n++;
            return <Link to={unidadeLink(c.id)} className={`unit-tile${atual ? ' current' : ''}`} key={c.id} style={{ '--unit-color': c.cor ?? '#357766' } as React.CSSProperties}>
              <div className="unit-tile-top"><span className="unit-index">{String(n).padStart(2, '0')}{atual && ' · ÚLTIMA ACESSADA'}</span><span className="round-arrow"><ArrowUpRight size={20} /></span></div>
              <div className="unit-image">{c.logo ? <img src={c.logo} alt={c.nome} /> : <span className="text-brand"><LogoMarca nome={c.nome} cor={c.cor} />{c.nome}</span>}</div>
              <h3>{c.nome}</h3><p className="cnpj">{o.nome !== c.nome ? o.nome : c.razaoSocial || 'Unidade da rede'}</p>
              <div className="unit-tile-stats"><span><Users size={14} />{fichas.length} profissionais</span><span><Stethoscope size={14} />{esp} especialidades</span><span><FlaskConical size={14} />{exames} exames</span></div>
              <div className="unit-tile-link">{atual ? 'Continuar na unidade' : 'Entrar na unidade'}<ArrowRight size={15} /></div>
            </Link>;
          })}</div>
        </div>;
      })}
    </section>
    <div className="home-note reveal"><ShieldCheck size={23} /><div><strong>Cada unidade com suas informações.</strong><p>Convênios, horários, exames e regras são consultados no contexto da clínica selecionada. Use Ctrl K para buscar a qualquer momento.</p></div><span>Mais clareza para cuidar.</span></div>
  </>;
}
