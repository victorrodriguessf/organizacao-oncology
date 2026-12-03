// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Importar redes de um convênio colando da planilha ou de um CSV.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileSpreadsheet, FileUp } from 'lucide-react';
import { useUnidade } from '../store';
import { slug } from '../lib/regras';
import { decodificarCsv, lerTabela, planejarRedes, planejarRedesPorMedico, semCabecalho } from '../lib/importar';
import { Chip, Empty, LogoMarca, SeletorBusca } from '../ui';
import { unidadeLink } from './Inicio';

type Modo = 'redes' | 'medico';
const ROTULO = { c: 'Consulta', e: 'Exame', ce: 'Consulta e exame' } as const;

function Passo({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return <section className="import-step"><h2><span>{n}</span>{titulo}</h2>{children}</section>;
}

export function Importar() {
  const { dados, clinicaId, podeEditarAtual, executar, avisar } = useUnidade();
  const navigate = useNavigate();
  const [convenioId, setConvenioId] = useState('');
  const [modo, setModo] = useState<Modo>('redes');
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const convenio = dados.convenios.find(c => c.id === convenioId);
  const linhas = useMemo(() => semCabecalho(lerTabela(texto, modo === 'redes' ? ['\t', ';'] : undefined)), [texto, modo]);
  const planoRedes = useMemo(() => convenio && modo === 'redes' ? planejarRedes(convenio, linhas.map(l => l[0])) : null, [convenio, modo, linhas]);
  const planoMedico = useMemo(() => convenio && modo === 'medico' ? planejarRedesPorMedico(dados, linhas) : null, [convenio, modo, linhas, dados]);
  const novasPorMedico = useMemo(() => convenio && planoMedico ? planejarRedes(convenio, planoMedico.itens.map(i => i.rede)).novas : [], [convenio, planoMedico]);
  const total = planoRedes ? planoRedes.novas.length : planoMedico ? planoMedico.itens.length : 0;
  if (!podeEditarAtual) return <Empty title="Importar redes" icon={<FileSpreadsheet size={25} />}>Só quem edita esta unidade pode importar.</Empty>;
  const unidade = (n: number, feito: boolean) => modo === 'medico'
    ? (n === 1 ? 'vínculo' : 'vínculos') + (feito ? (n === 1 ? ' importado' : ' importados') : '')
    : (n === 1 ? 'rede' : 'redes') + (feito ? (n === 1 ? ' importada' : ' importadas') : '');
  const lerArquivo = async (arquivo?: File) => {
    if (!arquivo) return;
    if (arquivo.size > 2_000_000) { avisar('Arquivo grande demais. Envie só as colunas necessárias.', true); return; }
    try { setTexto(decodificarCsv(await arquivo.arrayBuffer())); } catch { avisar('Não deu para ler o arquivo. Cole as colunas aqui ou salve como CSV.', true); }
  };
  const importar = async () => {
    if (!convenio || !total || ocupado) return;
    setOcupado(true);
    const ok = planoRedes
      ? await executar('importarRedes', [convenio.id, planoRedes.novas], `${total} ${unidade(total, true)}`, { desfazer: true, desfeito: 'Importação desfeita' })
      : await executar('importarRedesPorMedico', [convenio.id, planoMedico!.itens.map(i => ({ profissionalId: i.profissionalId, rede: i.rede, atendimento: i.atendimento }))], `${total} ${unidade(total, true)}`, { desfazer: true, desfeito: 'Importação desfeita' });
    setOcupado(false);
    if (ok) { setTexto(''); navigate(unidadeLink(clinicaId, `/convenios/${encodeURIComponent(convenio.id)}`)); }
  };
  return <div className="import-page">
    <div className="results-heading"><h2>Importar redes</h2><span>Traga as redes de um convênio direto da planilha, em quatro passos.</span></div>
    <Passo n={1} titulo="Convênio">
      {dados.convenios.length ? <SeletorBusca rotulo="Convênio" valor={convenioId} onChange={setConvenioId} vazio="Escolha o convênio" placeholder="Buscar convênio…"
        atual={convenio && <span className="inline-brand"><LogoMarca nome={convenio.nome} logo={convenio.logo} cor={convenio.cor} tamanho="sm" />{convenio.nome}</span>}
        opcoes={dados.convenios.map(c => ({ id: c.id, texto: c.nome, rotulo: c.nome }))} /> : <p className="form-hint">Cadastre o convênio primeiro; depois importe as redes dele.</p>}
    </Passo>
    <Passo n={2} titulo="O que a planilha tem">
      <div className="choice-pills">{([['redes', 'Redes do convênio (uma por linha)'], ['medico', 'Redes por médico (médico, rede, atendimento)']] as const).map(([m, r]) => <button key={m} type="button" aria-pressed={modo === m} className={modo === m ? 'active' : ''} onClick={() => setModo(m)}>{r}</button>)}</div>
      {modo === 'medico' && <p className="form-hint">Atendimento é opcional: “consulta”, “exame” ou vazio/“ambos”. Coluna vazia vale “consulta e exame”. O que o médico já tinha é mantido; a planilha só acrescenta.</p>}
    </Passo>
    <Passo n={3} titulo="Cole da planilha">
      <p className="form-hint">No Excel, copie as colunas e cole aqui, ou salve como CSV e escolha o arquivo.</p>
      <textarea className="paste-area" value={texto} onChange={e => setTexto(e.target.value)} rows={8} aria-label="Dados da planilha" placeholder={modo === 'redes' ? 'Gold\nFlex\nNacional' : 'Dra. Ana Lima\tGold\tconsulta\nDr. Bruno Reis\tNacional'} />
      <label className="button secondary file-button"><FileUp size={15} />Escolher arquivo .csv<input type="file" accept=".csv,text/csv" className="sr-only" onChange={e => { lerArquivo(e.target.files?.[0]); e.target.value = ''; }} /></label>
    </Passo>
    {texto.trim() && <Passo n={4} titulo="Prévia">
      <div aria-live="polite">
        {!convenio && <p className="form-hint">Escolha o convênio para ver a prévia.</p>}
        {planoRedes && <div className="panel import-preview">
          <p><strong>{planoRedes.novas.length} novas · {planoRedes.existentes.length} já existiam · {planoRedes.repetidas.length} repetidas</strong></p>
          {([['Novas', planoRedes.novas, 'verde'], ['Já existiam', planoRedes.existentes, 'neutro'], ['Repetidas na planilha', planoRedes.repetidas, 'aviso']] as const).map(([t, l, tom]) => l.length > 0 && <div key={t}><span className="eyebrow">{t.toUpperCase()}</span><div className="chip-row">{l.map((n, i) => <Chip key={n + i} tom={tom}>{n}</Chip>)}</div></div>)}
        </div>}
        {planoMedico && <div className="panel import-preview">
          {planoMedico.itens.length > 0 && <table className="data-table"><thead><tr><th>Médico</th><th>Rede</th><th>Atendimento</th></tr></thead><tbody>{planoMedico.itens.map((i, k) => <tr key={k}><td>{i.nomePlanilha === i.medico ? i.medico : <span className={slug(i.nomePlanilha) === slug(i.medico) ? '' : 'warn-text'}>{i.nomePlanilha} → {i.medico}</span>}</td><td>{i.rede}</td><td>{ROTULO[i.atendimento]}</td></tr>)}</tbody></table>}
          {novasPorMedico.length > 0 && <div><span className="eyebrow">{novasPorMedico.length} {novasPorMedico.length === 1 ? 'REDE NOVA SERÁ CRIADA' : 'REDES NOVAS SERÃO CRIADAS'} NO CONVÊNIO</span><div className="chip-row">{novasPorMedico.map(n => <Chip key={n} tom="verde">{n}</Chip>)}</div></div>}
          {planoMedico.semMedico.length > 0 && <div><strong className="warn-text">Médicos não encontrados</strong><p className="form-hint">Confira o nome como está no cadastro. Nomes que combinam com mais de um médico também ficam de fora.</p><div className="chip-row">{planoMedico.semMedico.map(n => <Chip key={n} tom="aviso">{n}</Chip>)}</div></div>}
        </div>}
      </div>
    </Passo>}
    {convenio && texto.trim() && (total > 0 ? <button className="button primary large" onClick={importar} disabled={ocupado}>{ocupado ? 'Importando…' : `Importar ${total} ${unidade(total, false)}`}</button> : <p className="form-hint">Nada novo para importar.</p>)}
  </div>;
}
