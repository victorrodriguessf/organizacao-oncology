// Operações de gravação: funções puras Banco → Banco que conferem a permissão do usuário antes.
// Aqui rodam no servidor (store.ts), que guarda o resultado em disco;
// o navegador só pede a operação pela API.
import { DIGITOS_COBRANCA, type Banco, type Clinica, type Convenio, type DadosClinica, type Especialidade, type Exame, type Organizacao, type Profissional, type Usuario } from "./modelo.ts";
import { podeCriarClinica, podeCriarUsuario, podeEditar, podeVer, podeVerInterno } from "./permissoes.ts";
import { especialidadesDo, juntarRedes, slug, unirAtendimento } from "./regras.ts";

export class ErroRepositorio extends Error {}

const SEM_PERMISSAO = "Seu usuário não pode editar esta clínica.";

function exigir(ok: boolean, mensagem: string): asserts ok {
  if (!ok) throw new ErroRepositorio(mensagem);
}

function gravarEm<T extends { id: string }>(lista: T[], item: T): T[] {
  return lista.some((x) => x.id === item.id) ? lista.map((x) => (x.id === item.id ? item : x)) : [...lista, item];
}

// Confere a clínica nova e, se o item já existia, também a antiga (não dá para "puxar" item de outra clínica)
function conferirClinica(b: Banco, u: Usuario, item: { clinicaId: string }, antes?: { clinicaId: string }) {
  exigir(b.clinicas.some((c) => c.id === item.clinicaId), "Clínica não encontrada.");
  exigir(podeEditar(u, item.clinicaId) && (!antes || podeEditar(u, antes.clinicaId)), SEM_PERMISSAO);
  exigir(!antes || antes.clinicaId === item.clinicaId, "Um cadastro não muda de clínica. Cadastre na outra clínica.");
}

// --- leitura ---

export const clinicasDo = (b: Banco, u: Usuario): Clinica[] => b.clinicas.filter((c) => podeVer(u, c.id));

export function dadosDaClinica(b: Banco, clinicaId: string): DadosClinica {
  return {
    especialidades: b.especialidades.filter((x) => x.clinicaId === clinicaId),
    convenios: b.convenios.filter((x) => x.clinicaId === clinicaId),
    exames: b.exames.filter((x) => x.clinicaId === clinicaId),
    profissionais: b.profissionais.filter((x) => x.clinicaId === clinicaId),
  };
}

// O recorte que vai para o navegador: só as clínicas permitidas; Recepção sem observações internas;
// lista de usuários só para o Administrador (os demais recebem só o próprio cadastro)
export function visaoDo(b: Banco, u: Usuario): Banco {
  const ve = new Set(clinicasDo(b, u).map((c) => c.id));
  const tudo = podeVerInterno(u);
  const semInterno = <T extends { observacoesInternas?: string }>({ observacoesInternas: _, ...resto }: T) => resto as T;
  // Recepção: das regras de cobrança, só os dígitos de carteira, guia e senha (tabelas e valores negociados ficam de fora)
  const semValores = (c: Convenio): Convenio => {
    const digitos = Object.fromEntries(DIGITOS_COBRANCA.filter((k) => c.cobranca?.[k] !== undefined).map((k) => [k, c.cobranca![k]]));
    const { cobranca: _, ...resto } = c;
    return Object.keys(digitos).length ? { ...resto, cobranca: digitos } : resto;
  };
  const daClinica = <T extends { clinicaId: string }>(lista: T[]) => lista.filter((x) => ve.has(x.clinicaId));
  const exames = daClinica(b.exames);
  const profissionais = daClinica(b.profissionais);
  return {
    versao: b.versao,
    organizacoes: b.organizacoes.filter((o) => podeCriarClinica(u) || b.clinicas.some((c) => c.organizacaoId === o.id && ve.has(c.id))),
    clinicas: b.clinicas.filter((c) => ve.has(c.id)),
    usuarios: podeCriarUsuario(u) ? b.usuarios : b.usuarios.filter((x) => x.id === u.id),
    especialidades: daClinica(b.especialidades),
    convenios: tudo ? daClinica(b.convenios) : daClinica(b.convenios).map(semValores),
    exames: tudo ? exames : exames.map(semInterno),
    profissionais: tudo ? profissionais : profissionais.map(semInterno),
  };
}

// --- gravação: sempre confere a permissão antes ---

const carimbo = (u: Usuario) => ({ atualizadoEm: new Date().toISOString(), atualizadoPor: u.nome });

export function salvarProfissional(b: Banco, u: Usuario, p: Profissional): Banco {
  const antes = b.profissionais.find((x) => x.id === p.id);
  conferirClinica(b, u, p, antes);
  const daClinica = new Set(b.especialidades.filter((e) => e.clinicaId === p.clinicaId).map((e) => e.id));
  exigir(daClinica.size > 0, "Cadastre uma especialidade nesta clínica antes do primeiro profissional.");
  exigir(especialidadesDo(p).every((id) => daClinica.has(id)), "Escolha especialidades desta clínica.");
  for (const h of p.horarios) exigir(h.inicio < h.fim, `Horário de ${h.dia}: o início precisa ser antes do fim.`);
  const examesDaClinica = new Set(b.exames.filter((e) => e.clinicaId === p.clinicaId).map((e) => e.id));
  exigir(p.exames.every((id) => examesDaClinica.has(id)), "Escolha exames desta clínica.");
  if (p.conselho && p.registro) {
    const igual = b.profissionais.find((x) => x.id !== p.id && x.clinicaId === p.clinicaId && x.conselho === p.conselho && x.registro === p.registro && (!p.uf || !x.uf || x.uf === p.uf));
    exigir(!igual, `Já existe ${igual?.nome} com este conselho e registro nesta clínica. Edite a ficha existente.`);
  }
  // a origem na planilha não é editável pela interface: vem da ficha guardada
  const origem = antes ? { fontes: antes.fontes, divergencias: antes.divergencias } : { fontes: undefined, divergencias: undefined };
  return { ...b, profissionais: gravarEm(b.profissionais, { ...p, ...origem, ...carimbo(u) }) };
}

export function salvarExameComProfissionais(b: Banco, u: Usuario, e: Exame, profsIds: string[]): Banco {
  conferirClinica(b, u, e, b.exames.find((x) => x.id === e.id));
  const nome = slug(e.nome);
  exigir(!b.exames.some((x) => x.id !== e.id && x.clinicaId === e.clinicaId && slug(x.nome) === nome && (x.codigo ?? "") === (e.codigo ?? "")), "Este exame já está cadastrado nesta clínica.");
  exigir(profsIds.every((id) => b.profissionais.some((p) => p.id === id && p.clinicaId === e.clinicaId)), "Escolha profissionais desta clínica.");
  const examesAtualizados = gravarEm(b.exames, { ...e, ...carimbo(u) });
  const profissionaisAtualizados = b.profissionais.map((p) => {
    if (p.clinicaId !== e.clinicaId) return p;
    const selecionado = profsIds.includes(p.id);
    const jaPossui = p.exames.includes(e.id);
    if (selecionado && !jaPossui) return { ...p, exames: [...p.exames, e.id] };
    if (!selecionado && jaPossui) return { ...p, exames: p.exames.filter((id) => id !== e.id) };
    return p;
  });
  return { ...b, exames: examesAtualizados, profissionais: profissionaisAtualizados };
}

// rede que saiu do convênio não pode continuar marcada em médico nem em exame
function limparRedes(b: Banco, clinicaId: string, ids: Set<string>): Banco {
  if (!ids.size) return b;
  return {
    ...b,
    profissionais: b.profissionais.map((p) => p.clinicaId !== clinicaId ? p : {
      ...p,
      atende: Object.fromEntries(Object.entries(p.atende).filter(([id]) => !ids.has(id))),
      restricoes: p.restricoes.map((r) => r.subtipoId && ids.has(r.subtipoId) ? { texto: r.texto } : r),
    }),
    exames: b.exames.map((e) => e.clinicaId !== clinicaId ? e : { ...e, subtipos: e.subtipos.filter((id) => !ids.has(id)) }),
  };
}

export function salvarConvenio(b: Banco, u: Usuario, c: Convenio): Banco {
  const antes = b.convenios.find((x) => x.id === c.id);
  conferirClinica(b, u, c, antes);
  const nome = slug(c.nome);
  exigir(!b.convenios.some((x) => x.id !== c.id && x.clinicaId === c.clinicaId && slug(x.nome) === nome), `Já existe o convênio ${c.nome.trim()} nesta clínica.`);
  // rede é de um convênio só: id repetido em outro convênio embaralharia médicos e exames
  const outras = new Set(b.convenios.filter((x) => x.id !== c.id).flatMap((x) => x.subtipos.map((s) => s.id)));
  exigir(c.subtipos.every((s) => !outras.has(s.id)), "Rede com identificador de outro convênio.");
  exigir(new Set(c.subtipos.map((s) => slug(s.nome))).size === c.subtipos.length, "Há redes com o mesmo nome neste convênio.");
  const ficam = new Set(c.subtipos.map((s) => s.id));
  const sairam = new Set((antes?.subtipos ?? []).map((s) => s.id).filter((id) => !ficam.has(id)));
  return limparRedes({ ...b, convenios: gravarEm(b.convenios, { ...c, ...carimbo(u) }) }, c.clinicaId, sairam);
}

export function salvarEspecialidade(b: Banco, u: Usuario, e: Especialidade): Banco {
  conferirClinica(b, u, e, b.especialidades.find((x) => x.id === e.id));
  const nome = slug(e.nome);
  exigir(!b.especialidades.some((x) => x.id !== e.id && x.clinicaId === e.clinicaId && slug(x.nome) === nome), `Já existe a especialidade ${e.nome.trim()} nesta clínica.`);
  return { ...b, especialidades: gravarEm(b.especialidades, e) };
}

export function salvarClinica(b: Banco, u: Usuario, c: Clinica): Banco {
  const antes = b.clinicas.find((x) => x.id === c.id);
  exigir(antes ? podeEditar(u, c.id) && u.papel !== "central" && u.papel !== "recepcao" : podeCriarClinica(u), antes ? SEM_PERMISSAO : "Só Administrador e Comercial criam clínicas.");
  exigir(b.organizacoes.some((o) => o.id === c.organizacaoId), "Escolha uma organização válida.");
  // Coordenador troca nome e logo da clínica dele, mas não a muda de organização
  exigir(!antes || antes.organizacaoId === c.organizacaoId || podeCriarClinica(u), "Só Administrador e Comercial mudam a organização de uma clínica.");
  if (c.cnpj) {
    const outra = b.clinicas.find((x) => x.id !== c.id && x.cnpj === c.cnpj);
    exigir(!outra || slug(outra.razaoSocial ?? "") === slug(c.razaoSocial ?? ""), "Este CNPJ já está associado a outra razão social na rede.");
  }
  return { ...b, clinicas: gravarEm(b.clinicas, { ...c, cor: c.cor ?? antes?.cor }) };
}

export function salvarOrganizacao(b: Banco, u: Usuario, o: Organizacao): Banco {
  exigir(podeCriarClinica(u), "Só Administrador e Comercial criam organizações.");
  const nome = slug(o.nome);
  exigir(!b.organizacoes.some((x) => x.id !== o.id && slug(x.nome) === nome), "Já existe uma organização com este nome.");
  return { ...b, organizacoes: gravarEm(b.organizacoes, o) };
}

function comAdministrador(b: Banco): Banco {
  exigir(b.usuarios.some((x) => x.papel === "administrador"), "O sistema precisa de pelo menos um Administrador.");
  return b;
}

export function salvarUsuario(b: Banco, u: Usuario, novo: Usuario): Banco {
  exigir(podeCriarUsuario(u), "Só o Administrador cria usuários.");
  const todas = novo.papel === "administrador" || novo.papel === "comercial";
  exigir(todas || novo.clinicas.length > 0, "Vincule pelo menos uma clínica.");
  exigir(novo.clinicas.every((id) => b.clinicas.some((c) => c.id === id)), "Clínica não encontrada.");
  const login = novo.login.trim().toLowerCase();
  exigir(!b.usuarios.some((x) => x.id !== novo.id && x.login.trim().toLowerCase() === login), "Já existe um usuário com este login.");
  const email = novo.email?.trim().toLowerCase();
  exigir(!email || !b.usuarios.some((x) => x.id !== novo.id && x.email?.trim().toLowerCase() === email), "Já existe um usuário com este e-mail.");
  exigir(novo.id !== u.id || novo.papel === "administrador", "Você não pode tirar o seu próprio acesso de Administrador.");
  return comAdministrador({ ...b, usuarios: gravarEm(b.usuarios, todas ? { ...novo, clinicas: [] } : novo) });
}

// --- exclusão: acha o item, confere a clínica e devolve um banco novo ---

function achar<T extends { id: string; clinicaId: string }>(b: Banco, lista: T[], u: Usuario, id: string): T {
  const item = lista.find((x) => x.id === id);
  exigir(!!item, "Não encontrado.");
  conferirClinica(b, u, item);
  return item;
}

export function excluirProfissional(b: Banco, u: Usuario, id: string): Banco {
  achar(b, b.profissionais, u, id);
  return { ...b, profissionais: b.profissionais.filter((x) => x.id !== id) };
}

export function excluirExame(b: Banco, u: Usuario, id: string): Banco {
  achar(b, b.exames, u, id);
  return {
    ...b,
    exames: b.exames.filter((x) => x.id !== id),
    profissionais: b.profissionais.map((p) => p.exames.includes(id) ? { ...p, exames: p.exames.filter((e) => e !== id) } : p),
  };
}

export function excluirConvenio(b: Banco, u: Usuario, id: string): Banco {
  const c = achar(b, b.convenios, u, id);
  return limparRedes({ ...b, convenios: b.convenios.filter((x) => x.id !== id) }, c.clinicaId, new Set(c.subtipos.map((s) => s.id)));
}

export function excluirEspecialidade(b: Banco, u: Usuario, id: string): Banco {
  achar(b, b.especialidades, u, id);
  const n = b.profissionais.filter((p) => especialidadesDo(p).includes(id)).length;
  exigir(n === 0, n === 1 ? "Mova o profissional desta especialidade antes de excluir." : `Mova os ${n} profissionais desta especialidade antes de excluir.`);
  return { ...b, especialidades: b.especialidades.filter((x) => x.id !== id) };
}

export function excluirUsuario(b: Banco, u: Usuario, id: string): Banco {
  exigir(podeCriarUsuario(u), "Só o Administrador exclui usuários.");
  exigir(id !== u.id, "Você não pode excluir o próprio usuário.");
  exigir(b.usuarios.some((x) => x.id === id), "Não encontrado.");
  return comAdministrador({ ...b, usuarios: b.usuarios.filter((x) => x.id !== id) });
}

// --- importar redes de planilha ---

export function importarRedes(b: Banco, u: Usuario, convenioId: string, nomes: string[]): Banco {
  const c = achar(b, b.convenios, u, convenioId);
  return salvarConvenio(b, u, { ...c, subtipos: juntarRedes(c.id, c.subtipos, nomes) });
}

export function importarRedesPorMedico(b: Banco, u: Usuario, convenioId: string, todos: { profissionalId: string; rede: string; atendimento: "c" | "e" | "ce" }[]): Banco {
  const c = achar(b, b.convenios, u, convenioId);
  const itens = todos.filter((i) => slug(i.rede)); // nome vazio ou só de símbolos não vira rede
  const subtipos = juntarRedes(c.id, c.subtipos, itens.map((i) => i.rede));
  const idDe = (nome: string) => subtipos.find((s) => slug(s.nome) === slug(nome))?.id;
  const porMedico = new Map<string, Record<string, "c" | "e" | "ce">>();
  for (const i of itens) {
    const id = idDe(i.rede);
    if (!id) continue;
    const mapa = porMedico.get(i.profissionalId) ?? {};
    mapa[id] = unirAtendimento(mapa[id], i.atendimento);
    porMedico.set(i.profissionalId, mapa);
  }
  let novo = salvarConvenio(b, u, { ...c, subtipos });
  for (const [id, mapa] of porMedico) {
    const p = achar(novo, novo.profissionais, u, id);
    exigir(p.clinicaId === c.clinicaId, "O profissional é de outra clínica.");
    const unido = Object.fromEntries(Object.entries(mapa).map(([id, v]) => [id, unirAtendimento(p.atende[id] as "c" | "e" | "ce" | undefined, v)]));
    novo = salvarProfissional(novo, u, { ...p, atende: { ...p.atende, ...unido } });
  }
  return novo;
}
