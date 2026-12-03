// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Usuários, papéis, cópia de segurança e restauração. A cópia
// é do banco do servidor e as senhas ficam de fora dela.
import { useState } from 'react';
import { Building2, Download, KeyRound, Plus, RotateCcw, ShieldCheck, Upload, UserRound, Users } from 'lucide-react';
import { apiFetch } from '../auth';
import { useStore } from '../store';
import { PAPEIS, podeCriarUsuario } from '../lib/permissoes';
import type { Usuario } from '../lib/modelo';
import { Avatar, Chip, Confirmar, Empty, Indicador, Indicadores } from '../ui';
import { redefinirSenha } from '../Formularios';
import { Breadcrumb, Crumb } from './Unidade';

export function Usuarios() {
  const { visao, usuario, abrirForm, aplicarVisao, avisar } = useStore();
  const [copia, setCopia] = useState<{ nome: string; banco: unknown } | null>(null);
  const [confirmandoDemo, setConfirmandoDemo] = useState(false);
  const [senhaDe, setSenhaDe] = useState<Usuario | null>(null);
  const [ocupado, setOcupado] = useState(false);
  if (!podeCriarUsuario(usuario)) return <Empty title="Só o Administrador gerencia usuários" icon={<ShieldCheck size={25} />} />;
  const b = visao.banco;
  const nomeClinica = (id: string) => b.clinicas.find(c => c.id === id)?.nome ?? id;
  const editam = b.usuarios.filter(u => u.papel !== 'recepcao' && u.papel !== 'central').length;
  const porUnidade = b.usuarios.filter(u => u.clinicas.length > 0).length;

  const enviar = async (url: string, corpo: unknown, sucesso: string) => {
    setOcupado(true);
    try {
      const r = await apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      const c = await r.json().catch(() => ({}));
      if (!r.ok) { avisar(c.error || 'Não foi possível concluir.', true); return false; }
      aplicarVisao(c.visao); avisar(sucesso); return true;
    } catch { avisar('Sem conexão com o servidor.', true); return false; } finally { setOcupado(false); }
  };
  const baixar = async () => {
    try {
      const r = await apiFetch('/api/copia');
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url; a.download = `oncology-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      URL.revokeObjectURL(url);
    } catch { avisar('Não foi possível baixar a cópia.', true); }
  };
  const lerCopia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    if (arquivo.size > 20_000_000) { avisar('Arquivo grande demais para ser uma cópia do guia.', true); return; }
    try { setCopia({ nome: arquivo.name, banco: JSON.parse(await arquivo.text()) }); } catch { avisar('O arquivo não é uma cópia válida (JSON).', true); }
  };

  return <>
    <Breadcrumb><Crumb>Usuários</Crumb></Breadcrumb>
    <div className="page-title reveal"><div><span className="eyebrow">ADMINISTRAÇÃO DE ACESSO</span><h1>Usuários</h1><p>Quem acessa o guia, com qual papel e em quais unidades.</p></div><button className="button primary" onClick={() => abrirForm({ tipo: 'usuario' })}><Plus size={15} />Usuário</button></div>
    <Indicadores>
      <Indicador icone={<Users size={19} />} valor={b.usuarios.length} rotulo="usuários" />
      <Indicador icone={<ShieldCheck size={19} />} valor={editam} rotulo="podem editar" />
      <Indicador icone={<Building2 size={19} />} valor={porUnidade} rotulo="vinculados a unidades" />
    </Indicadores>
    <section className="panel user-list reveal">{b.usuarios.map(u => <div key={u.id} className="user-row">
      <Avatar nome={u.nome} />
      <span className="user-name"><strong>{u.nome}{u.id === usuario.id && <small> (você)</small>}</strong><small>{u.login}{u.email ? ` · ${u.email}` : ''}</small></span>
      <span className="chip-row">
        <Chip tom={u.papel === 'recepcao' || u.papel === 'central' ? 'neutro' : 'verde'}>{u.clinicas.length ? <UserRound size={12} /> : <ShieldCheck size={12} />}{PAPEIS[u.papel].rotulo}</Chip>
        {u.clinicas.length ? u.clinicas.map(id => <Chip key={id} tom="exame"><Building2 size={12} />{nomeClinica(id)}</Chip>) : <Chip tom="exame">Todas as clínicas</Chip>}
      </span>
      <span className="row-actions"><button className="text-button" onClick={() => setSenhaDe(u)}><KeyRound size={14} />Senha</button><button className="button secondary" onClick={() => abrirForm({ tipo: 'usuario', id: u.id })}>Editar</button></span>
      {senhaDe?.id === u.id && <NovaSenha usuario={u} fechar={() => setSenhaDe(null)} />}
    </div>)}</section>
    <div className="admin-cards">
      <section className="panel">
        <h2>Cópia de segurança</h2>
        <p>Baixa o banco do guia (unidades, cadastros e usuários) em JSON. As senhas não entram na cópia. O servidor também guarda a versão anterior a cada gravação.</p>
        {copia ? <Confirmar perigo rotulo={ocupado ? 'Restaurando…' : 'Restaurar'} texto={<>Restaurar <b>{copia.nome}</b> substitui todos os dados do guia para todos os usuários. Continuar?</>} cancelar={() => setCopia(null)} confirmar={async () => { if (!ocupado && await enviar('/api/copia', { banco: copia.banco }, 'Cópia restaurada')) setCopia(null); }} />
          : <div className="inline-actions start"><button className="button secondary" onClick={baixar}><Download size={15} />Baixar cópia</button><label className="button secondary file-button"><Upload size={15} />Restaurar cópia<input type="file" accept=".json,application/json" className="sr-only" onChange={lerCopia} /></label></div>}
      </section>
      {visao.demonstracao && <section className="panel">
        <h2>Restaurar demonstração</h2>
        <p>Apaga tudo o que foi cadastrado nesta instalação de demonstração e volta aos dados fictícios iniciais.</p>
        {confirmandoDemo ? <Confirmar perigo rotulo="Apagar e restaurar" texto="Apagar tudo?" cancelar={() => setConfirmandoDemo(false)} confirmar={async () => { if (await enviar('/api/demonstracao/restaurar', {}, 'Demonstração restaurada')) setConfirmandoDemo(false); }} />
          : <div className="inline-actions start"><button className="button secondary" onClick={() => setConfirmandoDemo(true)}><RotateCcw size={15} />Restaurar demonstração</button></div>}
      </section>}
    </div>
  </>;
}

function NovaSenha({ usuario, fechar }: { usuario: Usuario; fechar: () => void }) {
  const { avisar } = useStore();
  const [senha, setSenha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senha.length < 8) { avisar('A senha precisa de pelo menos 8 caracteres.', true); return; }
    setOcupado(true);
    try { await redefinirSenha(usuario.id, senha); avisar(`Senha de ${usuario.nome} redefinida. Ela será pedida na troca no próximo acesso.`); fechar(); }
    catch (x) { avisar((x as Error).message, true); } finally { setOcupado(false); }
  };
  return <form className="reset-password" onSubmit={salvar}><label><span>Nova senha para {usuario.nome}</span><input type="password" autoComplete="new-password" minLength={8} maxLength={256} value={senha} onChange={e => setSenha(e.target.value)} autoFocus /></label><button type="button" className="button secondary" onClick={fechar}>Cancelar</button><button type="submit" className="button primary" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Redefinir senha'}</button></form>;
}
