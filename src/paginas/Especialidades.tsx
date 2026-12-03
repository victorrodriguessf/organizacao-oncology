// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Especialidades da unidade e os profissionais de cada uma.
import { useState } from 'react';
import { CalendarCheck, Edit3, Stethoscope, Users } from 'lucide-react';
import { useUnidade } from '../store';
import { especialidadesDo } from '../lib/regras';
import { Chip, Empty, Indicador, Indicadores, useHoje } from '../ui';
import { CartaoProfissional, PilhaAvatares } from '../cartoes';

export function Especialidades() {
  const { dados, clinicaId, podeEditarAtual, abrirForm } = useUnidade();
  const hoje = useHoje();
  const [escolhida, setSel] = useState('');
  // sem escolha (ou escolha que sumiu) cai na primeira, inclusive a recém-cadastrada
  const sel = dados.especialidades.some(e => e.id === escolhida) ? escolhida : dados.especialidades[0]?.id ?? '';
  const atual = dados.especialidades.find(e => e.id === sel);
  const lista = dados.profissionais.filter(p => especialidadesDo(p).includes(sel));
  const atendemHoje = hoje ? dados.profissionais.filter(p => p.horarios.some(h => h.dia === hoje)).length : 0;
  return <>
    <div className="results-heading"><h2>Especialidades</h2><span>Escolha a especialidade para ver os profissionais e o que cada um faz.</span></div>
    <Indicadores>
      <Indicador icone={<Stethoscope size={19} />} valor={dados.especialidades.length} rotulo="especialidades" />
      <Indicador icone={<Users size={19} />} valor={dados.profissionais.length} rotulo="profissionais" />
      <Indicador icone={<CalendarCheck size={19} />} valor={atendemHoje} rotulo="atendem hoje" />
    </Indicadores>
    {!dados.especialidades.length && <Empty title="Nenhuma especialidade cadastrada" icon={<Stethoscope size={25} />} action={podeEditarAtual && <button className="button primary" onClick={() => abrirForm({ tipo: 'especialidade', clinicaId })}>Cadastrar especialidade</button>}>As especialidades organizam os profissionais da unidade.</Empty>}
    <div className="specialty-pills reveal">{dados.especialidades.map((e, i) => {
      const doGrupo = dados.profissionais.filter(p => especialidadesDo(p).includes(e.id));
      return <button type="button" key={e.id} aria-pressed={e.id === sel} className={e.id === sel ? 'active' : ''} onClick={() => setSel(e.id)}>
        <span className={`specialty-icon tone-${i % 4}`}><Stethoscope size={18} /></span>
        <span className="pill-text"><strong>{e.nome}</strong><small>{doGrupo.length} {doGrupo.length === 1 ? 'profissional' : 'profissionais'}</small></span>
        <PilhaAvatares nomes={doGrupo.map(p => p.nome)} max={3} />
      </button>;
    })}</div>
    {atual && <section className="specialty-detail" key={sel}>
      <div className="section-heading"><div><h2>{atual.nome}</h2></div><div className="heading-actions"><Chip tom="exame">{lista.length} {lista.length === 1 ? 'profissional' : 'profissionais'}</Chip>{podeEditarAtual && <button className="button secondary" onClick={() => abrirForm({ tipo: 'especialidade', id: atual.id, clinicaId })}><Edit3 size={15} />Editar</button>}</div></div>
      {lista.length ? <div className="people-grid">{lista.map(p => <CartaoProfissional key={p.id} p={p} especialidade={especialidadesDo(p).length > 1 ? especialidadesDo(p).map(id => dados.especialidades.find(e => e.id === id)?.nome).filter(Boolean).join(' · ') : undefined}
        destaque={<span className="chip-row">{p.procedimentos.length ? p.procedimentos.map(x => <Chip key={x}>{x}</Chip>) : <small>Só consulta</small>}</span>} />)}</div>
        : <Empty title="Nenhum profissional nesta especialidade" icon={<Users size={25} />} action={podeEditarAtual && <button className="button primary" onClick={() => abrirForm({ tipo: 'profissional', clinicaId })}>Cadastrar profissional</button>} />}
    </section>}
  </>;
}
