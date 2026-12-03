// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Gerenciar organizações e unidades, separado da tela inicial para ela ficar só de consulta.
import { Link } from 'react-router-dom';
import { ArrowUpRight, Building2, Edit3, Plus } from 'lucide-react';
import { useStore } from '../store';
import { podeCriarClinica, podeEditar, podeGerenciarUnidades } from '../lib/permissoes';
import { Empty, LogoMarca } from '../ui';
import { Breadcrumb, Crumb } from './Unidade';
import { unidadeLink } from './Inicio';

const cnpj = (v?: string) => v ? v.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5') : '';

export function Clinicas() {
  const { visao, usuario, clinicas, abrirForm } = useStore();
  const b = visao.banco;
  if (!podeGerenciarUnidades(usuario)) return <Empty title="Seu usuário só consulta as unidades" icon={<Building2 size={25} />} action={<Link className="button primary" to="/">Voltar às unidades</Link>} />;
  const criar = podeCriarClinica(usuario);
  // Administrador e Comercial também veem organizações ainda sem clínica
  const orgs = b.organizacoes.filter(o => criar || clinicas.some(c => c.organizacaoId === o.id));
  return <>
    <Breadcrumb><Crumb>Gerenciar unidades</Crumb></Breadcrumb>
    <div className="page-title reveal"><div><span className="eyebrow">ADMINISTRAÇÃO DA REDE</span><h1>Gerenciar unidades</h1><p>Organizações, clínicas, logos e dados cadastrais de cada unidade.</p></div>
      {criar && <div className="heading-actions"><button className="button secondary" onClick={() => abrirForm({ tipo: 'organizacao' })}><Plus size={15} />Organização</button><button className="button primary" onClick={() => abrirForm({ tipo: 'clinica' })}><Plus size={15} />Clínica</button></div>}</div>
    {!orgs.length && <Empty title="Nenhuma organização cadastrada" icon={<Building2 size={25} />} />}
    {orgs.map(o => {
      const daOrg = clinicas.filter(c => c.organizacaoId === o.id);
      return <section key={o.id} className="panel manage-org reveal">
        <h2><Building2 size={16} />{o.nome}<small>{daOrg.length} {daOrg.length === 1 ? 'unidade' : 'unidades'}</small></h2>
        {daOrg.length ? daOrg.map(c => <div key={c.id} className="manage-row">
          <span className="manage-logo">{c.logo ? <img src={c.logo} alt={`Logo ${c.nome}`} /> : <LogoMarca nome={c.nome} cor={c.cor} />}</span>
          <span className="manage-name"><strong>{c.nome}</strong><small>{[c.razaoSocial, c.cnpj && `CNPJ ${cnpj(c.cnpj)}`].filter(Boolean).join(' · ') || 'Dados cadastrais não informados'}</small></span>
          <span className="manage-count">{b.profissionais.filter(p => p.clinicaId === c.id).length} profissionais · {b.convenios.filter(x => x.clinicaId === c.id).length} convênios</span>
          <Link className="text-button" to={unidadeLink(c.id)}>Abrir<ArrowUpRight size={14} /></Link>
          {podeEditar(usuario, c.id) && <button className="button secondary" onClick={() => abrirForm({ tipo: 'clinica', id: c.id })}><Edit3 size={15} />Editar</button>}
        </div>) : <p className="small-empty">Nenhuma clínica nesta organização.</p>}
      </section>;
    })}
  </>;
}
