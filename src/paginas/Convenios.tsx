// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Diretório de convênios da unidade.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Network, Plus, ShieldAlert, ShieldCheck, Sparkles, Stethoscope } from 'lucide-react';
import { useUnidade } from '../store';
import type { Convenio } from '../lib/modelo';
import { combina, gruposPlanosDoConvenio, novoId, observacoesDoConvenio, resumoRedes, avisoSuspensao } from '../lib/regras';
import { Chip, Empty, Indicador, Indicadores, Linhas, LogoMarca, Query } from '../ui';
import { PilhaAvatares } from '../cartoes';
import { unidadeLink } from './Inicio';

// Exemplo fictício para ver como as regras ficam organizadas; o aviso pede para apagar antes do uso real
function exemplo(clinicaId: string): Convenio {
  const id = novoId('conv');
  return {
    id, clinicaId, nome: 'Saúde Mais (exemplo)', cor: '#0b7a69',
    subtipos: ['Essencial', 'Prime', 'Select', 'Preferencial', 'Fácil'].map(n => ({ id: `${id}-${n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')}`, nome: n })),
    gruposPlanos: [
      { status: 'atende', titulo: 'Atende consultas e exames', planos: ['Essencial', 'Prime', 'Select', 'Quality', 'Flex Empresarial', 'Compacto', 'Intercâmbio', 'Federação'] },
      { status: 'somente_exames', titulo: 'Somente exames', nota: 'Não precisa de encaminhamento para a clínica', planos: ['Preferencial', 'Fácil', 'Prático', 'Pleno', 'Flex'] },
      { status: 'nao_atende', titulo: 'Não atendemos', planos: ['Life', 'Ser'] },
    ],
    observacoesGerais: ['Procedimentos ginecológicos não precisam de pacote', 'Biópsia: apenas autorização do procedimento', 'Documentação por e-mail de autorização'],
  };
}

export function Convenios() {
  const { dados, clinicaId, podeEditarAtual, abrirForm, executar } = useUnidade();
  const [busca, setBusca] = useState('');
  const lista = dados.convenios.filter(c => combina(`${c.nome} ${c.subtipos.map(s => s.nome).join(' ')}`, busca));
  const todasRedes = dados.convenios.flatMap(c => resumoRedes(c, dados));
  const redesComMedico = todasRedes.filter(r => r.consultas || r.exames).length;
  const inserirExemplo = () => executar('salvarConvenio', [exemplo(clinicaId)], 'Convênio de exemplo (fictício) adicionado. Apague antes de usar com dados reais.', { desfazer: true });
  return <>
    <div className="results-heading"><h2>Convênios e manuais de atendimento</h2>{podeEditarAtual && <button className="button primary" onClick={() => abrirForm({ tipo: 'convenio', clinicaId })}><Plus size={15} />Novo convênio</button>}</div>
    <Indicadores>
      <Indicador icone={<ShieldCheck size={19} />} valor={dados.convenios.length} rotulo="convênios" />
      <Indicador icone={<Network size={19} />} valor={todasRedes.length} rotulo="redes cadastradas" />
      <Indicador icone={<Stethoscope size={19} />} valor={redesComMedico} rotulo="redes com médico" />
    </Indicadores>
    <div className="filters"><Query label="Buscar convênio" value={busca} onChange={setBusca} placeholder="Buscar convênio ou rede…" /></div>
    {lista.length ? <div className="payer-cards">{lista.map(c => {
      const grupos = gruposPlanosDoConvenio(c);
      const obs = observacoesDoConvenio(c);
      const n = (s: string) => grupos.find(g => g.status === s)?.planos.length ?? 0;
      const redes = resumoRedes(c, dados);
      const comMedico = redes.filter(r => r.consultas || r.exames).length;
      const quem = dados.profissionais.filter(p => c.subtipos.some(s => p.atende[s.id]));
      const semGrupos = !n('atende') && !n('somente_exames') && !n('nao_atende');
      return <Link key={c.id} to={unidadeLink(clinicaId, `/convenios/${encodeURIComponent(c.id)}`)} className="payer-card">
        <div className="payer-card-top"><LogoMarca nome={c.nome} logo={c.logo} cor={c.cor} tamanho="lg" /><span className="round-arrow"><ArrowUpRight size={18} /></span></div>
        <h3>{c.nome}</h3>{avisoSuspensao(c) ? <p className="payer-suspended"><Chip tom="perigo">{avisoSuspensao(c)}</Chip></p> : <p>Manual e regras da carteirinha</p>}
        <PilhaAvatares pessoas={quem} />
        <Linhas itens={[
          { rotulo: 'Redes cadastradas', valor: redes.length },
          { rotulo: 'Redes com médico', valor: comMedico, tom: comMedico ? undefined : 'aviso' },
          ...(semGrupos ? [] : [
            { rotulo: 'Consultas e exames', valor: `${n('atende')} planos`, tom: 'verde' as const },
            { rotulo: 'Somente exames', valor: `${n('somente_exames')} planos`, tom: 'aviso' as const },
            ...(n('nao_atende') ? [{ rotulo: 'Não atendidos', valor: `${n('nao_atende')} planos`, tom: 'perigo' as const }] : []),
          ]),
          // linha sempre presente: os rodapés dos cartões ficam na mesma altura
          { rotulo: <><ShieldAlert size={13} />Regras operacionais</>, valor: obs.length ? `${obs.length} ativas` : 'nenhuma' },
        ]} />
      </Link>;
    })}</div>
      : <Empty title={busca ? 'Nenhum convênio encontrado' : 'Nenhum convênio cadastrado nesta unidade'} icon={<ShieldCheck size={25} />}
        action={podeEditarAtual && !busca && <div className="empty-actions"><button className="button primary" onClick={() => abrirForm({ tipo: 'convenio', clinicaId })}><Plus size={15} />Cadastrar convênio</button><button className="button secondary" onClick={inserirExemplo}><Sparkles size={15} />Inserir exemplo fictício</button></div>}>
        {busca ? 'Experimente outro nome.' : 'Cadastre os convênios com as redes (planos) que a unidade atende.'}</Empty>}
  </>;
}
