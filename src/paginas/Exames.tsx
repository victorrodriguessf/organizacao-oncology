// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Exames da unidade: valor particular, quem faz e quem cobre.
import { useState } from 'react';
import { FlaskConical, Plus, Stethoscope, Wallet } from 'lucide-react';
import { useUnidade } from '../store';
import { combina, idsDeRedes, pontuacao } from '../lib/regras';
import { Chip, Empty, Indicador, Indicadores, Query } from '../ui';
import { useExameAberto } from '../cartoes';

export function Exames() {
  const { dados, plano, podeEditarAtual, abrirForm, clinicaId, lembrar } = useUnidade();
  const { abrirExame } = useExameAberto();
  const [q, setQ] = useState('');
  const validos = idsDeRedes(dados);
  const lista = dados.exames.filter(e => combina(`${e.nome} ${e.codigo ?? ''} ${e.categoria ?? ''}`, q))
    .sort((a, b) => q.trim() ? pontuacao(b.nome, q) - pontuacao(a.nome, q) : a.nome.localeCompare(b.nome, 'pt-BR'));
  const comValor = dados.exames.filter(e => e.valor?.trim()).length;
  const comMedico = dados.exames.filter(e => dados.profissionais.some(p => p.exames.includes(e.id))).length;
  return <>
    <div className="results-heading"><h2>Exames</h2><span>Valor particular, médicos que fazem e convênios que cobrem.</span></div>
    <Indicadores>
      <Indicador icone={<FlaskConical size={19} />} valor={dados.exames.length} rotulo="exames" />
      <Indicador icone={<Wallet size={19} />} valor={comValor} rotulo="com valor cadastrado" />
      <Indicador icone={<Stethoscope size={19} />} valor={comMedico} rotulo="com médico vinculado" />
    </Indicadores>
    <div className="filters"><Query label="Filtrar exames" value={q} onChange={setQ} placeholder="Filtrar por nome, código ou categoria…" /></div>
    {lista.length > 0 && <div className="exam-grid">{lista.map(e => {
      const redes = e.subtipos.filter(id => validos.has(id));
      const convenios = dados.convenios.filter(c => c.subtipos.some(s => redes.includes(s.id))).length;
      const medicos = dados.profissionais.filter(p => p.exames.includes(e.id)).length;
      const cobre = plano ? e.subtipos.includes(plano.subtipoId) : null;
      return <button type="button" className="exam-card" key={e.id} onClick={() => { lembrar(clinicaId, { tipo: 'exame', id: e.id }); abrirExame(e.id); }}>
        <span className="specialty-icon exam"><FlaskConical size={22} /></span>{e.categoria && <span className="badge">{e.categoria}</span>}
        <h3>{e.nome}</h3>{e.codigo && <p>Código {e.codigo}</p>}
        <div className="exam-price"><small>Valor particular</small>{e.valor?.trim() ? <strong>{e.valor}</strong> : <strong className="muted">—</strong>}</div>
        <p><b>{medicos}</b> {medicos === 1 ? 'médico' : 'médicos'} · cobre <b>{convenios}</b> {convenios === 1 ? 'convênio' : 'convênios'}</p>
        <span className="chip-row">
          {!e.valor?.trim() && <Chip>Valor não cadastrado</Chip>}
          {!convenios && <Chip>Sem convênio cadastrado</Chip>}
          {!medicos && <Chip tom="aviso">Nenhum médico vinculado</Chip>}
          {cobre != null && (cobre ? <Chip tom="verde" solido>Cobre</Chip> : <Chip tom="perigo" solido>Não cobre</Chip>)}
        </span>
      </button>;
    })}</div>}
    {!lista.length && <Empty title={dados.exames.length ? 'Nenhum exame com esse nome' : 'Nenhum exame cadastrado nesta unidade'} icon={<FlaskConical size={25} />} action={!dados.exames.length && podeEditarAtual && <button className="button primary" onClick={() => abrirForm({ tipo: 'exame', clinicaId })}><Plus size={15} />Cadastrar primeiro exame</button>}>{dados.exames.length ? 'Experimente outro termo.' : 'O catálogo de procedimentos da planilha está disponível no formulário para ajudar no cadastro.'}</Empty>}
  </>;
}
