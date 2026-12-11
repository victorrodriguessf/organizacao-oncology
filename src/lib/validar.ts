// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Validação dos dados que chegam pela API: tipos, tamanhos e formatos. Devolve cópias limpas,
// sem campos a mais. As regras de negócio (permissão, duplicidade) ficam em repositorio.ts.
import { DIAS, DIVISOES_TUMOR, IMPOSTOS, VERSAO, type Banco, type Clinica, type Cobranca, type Contato, type Convenio, type Endereco, type Especialidade, type Exame, type Fonte, type GrupoPlano, type Horario, type Organizacao, type Papel, type Profissional, type Restricao, type Subtipo, type Usuario } from "./modelo.ts";
import { PAPEIS } from "./permissoes.ts";
import { formatarValor, slug, unicosPorNome } from "./regras.ts";

export class ErroValidacao extends Error {}

const falha = (m: string): never => { throw new ErroValidacao(m); };
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
// logos enviadas: imagem reduzida no navegador; logos da instalação: arquivo em /logos/
const LOGO_ENVIADA = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
const LOGO_LOCAL = /^\/logos\/[a-z0-9-]+\.(png|jpe?g|webp)$/;
const COR = /^#[0-9a-fA-F]{6}$/;

function objeto(v: unknown, campo: string): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) falha(`Dados inválidos: ${campo}.`);
  return v as Record<string, unknown>;
}
function texto(v: unknown, campo: string, max = 300, obrigatorio = false): string {
  if (v === undefined || v === null) v = "";
  if (typeof v !== "string") return falha(`Confira ${campo}.`);
  const t = v.trim();
  if (t.length > max) falha(`${campo[0].toUpperCase()}${campo.slice(1)}: no máximo ${max} caracteres.`);
  if (obrigatorio && !t) falha(`Informe ${campo}.`);
  return t;
}
const opcional = (v: unknown, campo: string, max = 300) => texto(v, campo, max) || undefined;
function id(v: unknown, campo = "identificador"): string {
  if (typeof v !== "string" || !ID.test(v)) falha(`Identificador inválido: ${campo}.`);
  return v as string;
}
function lista(v: unknown, campo: string, max: number): unknown[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return falha(`Confira ${campo}.`);
  if (v.length > max) falha(`${campo[0].toUpperCase()}${campo.slice(1)}: no máximo ${max} itens.`);
  return v;
}
const textos = (v: unknown, campo: string, maxItens: number, maxTexto = 300) =>
  lista(v, campo, maxItens).map((x) => texto(x, campo, maxTexto)).filter(Boolean);
const ids = (v: unknown, campo: string, max = 2000) => [...new Set(lista(v, campo, max).map((x) => id(x, campo)))];
function logo(v: unknown): string | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.length > 300_000 || !(LOGO_ENVIADA.test(v) || LOGO_LOCAL.test(v))) falha("Logo inválida. Envie PNG, JPG, SVG ou WebP.");
  return v as string;
}
// foto do profissional: só imagem enviada e reduzida no navegador
function foto(v: unknown): string | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.length > 200_000 || !LOGO_ENVIADA.test(v)) falha("Foto inválida. Envie PNG, JPG ou WebP.");
  return v as string;
}
const quando = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : undefined;
function valor(v: unknown): string | undefined {
  const t = texto(v, "valor", 40);
  if (t && !/^(R\$\s*)?[\d.,]+$/.test(t)) falha("Informe o valor só com números, por exemplo 250,00.");
  return formatarValor(t) || undefined;
}

export function horario(v: unknown): Horario {
  const h = objeto(v, "horário");
  const dia = texto(h.dia, "dia", 5);
  if (!(DIAS as readonly string[]).includes(dia)) falha("Dia de atendimento inválido.");
  const inicio = texto(h.inicio, "início", 5), fim = texto(h.fim, "fim", 5);
  if (!HORA.test(inicio) || !HORA.test(fim)) falha(`Horário de ${dia}: use horas no formato 08:00.`);
  return { dia, inicio, fim };
}

export function profissional(v: unknown): Profissional {
  const p = objeto(v, "profissional");
  const horarios = lista(p.horarios, "horários", DIAS.length).map(horario);
  if (new Set(horarios.map((h) => h.dia)).size !== horarios.length) falha("Informe um horário por dia.");
  const atende: Record<string, string> = {};
  for (const [rede, tipo] of Object.entries(objeto(p.atende ?? {}, "convênios atendidos"))) {
    if (!["c", "e", "ce"].includes(tipo as string)) falha("Marque consulta ou exame em cada rede.");
    atende[id(rede, "rede")] = tipo as string;
  }
  if (Object.keys(atende).length > 3000) falha("Redes demais marcadas.");
  const restricoes: Restricao[] = lista(p.restricoes, "restrições", 50).map((x) => {
    const r = objeto(x, "restrição");
    const t = texto(r.texto, "restrição", 500);
    return r.subtipoId ? { texto: t, subtipoId: id(r.subtipoId, "rede da restrição") } : { texto: t };
  }).filter((r) => r.texto);
  const idade = p.idadeMinima;
  if (idade !== undefined && idade !== null && (typeof idade !== "number" || !Number.isInteger(idade) || idade < 0 || idade > 120)) falha("Idade mínima inválida.");
  const conselho = opcional(p.conselho, "conselho", 12)?.toUpperCase();
  const registro = opcional(p.registro, "registro", 15);
  const uf = opcional(p.uf, "UF", 2)?.toUpperCase();
  if (conselho && !/^[A-Z]{2,12}$/.test(conselho)) falha("Confira o conselho (CRM, CRN, CRP…).");
  if (registro && !/^\d{1,15}$/.test(registro)) falha("O número do registro deve ter só dígitos.");
  if (uf && !/^[A-Z]{2}$/.test(uf)) falha("Confira a UF do registro.");
  const especialidadeId = id(p.especialidadeId, "especialidade");
  return {
    id: id(p.id), clinicaId: id(p.clinicaId, "clínica"), especialidadeId,
    outrasEspecialidades: ids(p.outrasEspecialidades, "especialidades", 30).filter((e) => e !== especialidadeId),
    // "mama", "MAMA" e "Mama" viram a grafia da lista padrão; as outras ficam como digitadas, sem repetir
    tumores: unicosPorNome(textos(p.tumores, "divisão de tumor", 30, 80).map((t) => t.replace(/\s+/g, " ").trim()).map((t) => DIVISOES_TUMOR.find((d) => slug(d.nome) === slug(t))?.nome ?? t)),
    nome: texto(p.nome, "o nome do profissional", 200, true),
    foto: foto(p.foto),
    conselho, registro, uf, rqe: opcional(p.rqe, "RQE", 200),
    horarios, horariosTexto: opcional(p.horariosTexto, "dias e turnos da planilha", 1000),
    idadeMinima: typeof idade === "number" ? idade : undefined,
    procedimentos: textos(p.procedimentos, "procedimentos", 200, 200),
    exames: ids(p.exames, "exames"),
    valor: valor(p.valor), atende, restricoes,
    observacoes: texto(p.observacoes, "observações", 3000),
    observacoesInternas: opcional(p.observacoesInternas, "observações internas", 3000),
  };
}

export function exame(v: unknown): Exame {
  const e = objeto(v, "exame");
  return {
    id: id(e.id), clinicaId: id(e.clinicaId, "clínica"),
    nome: texto(e.nome, "o nome do exame", 500, true),
    codigo: opcional(e.codigo, "código", 30), categoria: opcional(e.categoria, "categoria", 150),
    preparo: textos(e.preparo, "preparo", 60, 1000),
    documentos: opcional(e.documentos, "documentos", 1000),
    valor: valor(e.valor),
    observacoes: opcional(e.observacoes, "observações", 3000),
    observacoesInternas: opcional(e.observacoesInternas, "observações internas", 3000),
    subtipos: ids(e.subtipos, "redes"),
  };
}

function grupo(v: unknown): GrupoPlano {
  const g = objeto(v, "grupo de planos");
  const status = g.status;
  if (status !== "atende" && status !== "somente_exames" && status !== "nao_atende") falha("Grupo de planos inválido.");
  return { status: status as GrupoPlano["status"], titulo: texto(g.titulo, "título do grupo", 100, true), nota: opcional(g.nota, "aviso do grupo", 500), planos: textos(g.planos, "planos", 500, 200) };
}

const so = (t: string) => t.replace(/\D/g, "");
function cnpjDe(v: unknown): string {
  const cnpj = texto(v, "CNPJ", 25).replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (cnpj && !/^[A-Z0-9]{12}\d{2}$/.test(cnpj)) falha("Informe os 14 caracteres do CNPJ ou deixe o campo em branco.");
  return cnpj;
}
function inteiro(v: unknown, campo: string, min: number, max: number): number | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  if (!Number.isInteger(n) || n < min || n > max) falha(`${campo}: informe um número inteiro de ${min} a ${max}.`);
  return n;
}
function percentual(v: unknown, campo: string): number | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const n = typeof v === "number" ? v : Number(String(v).trim().replace("%", "").replace(",", "."));
  if (!Number.isFinite(n) || n < -100 || n > 1000) falha(`${campo}: informe um percentual entre -100 e 1000.`);
  return Math.round(n * 100) / 100;
}
function aliquota(v: unknown, campo: string): number | undefined {
  const n = percentual(v, campo);
  if (n !== undefined && (n < 0 || n > 100)) falha(`${campo}: informe uma alíquota entre 0 e 100.`);
  return n;
}
function impostos(v: unknown): Cobranca["impostos"] {
  if (v === undefined || v === null) return undefined;
  const o = objeto(v, "impostos");
  const r = Object.fromEntries([...IMPOSTOS, { chave: "issqn" as const, rotulo: "ISSQN" }].map(({ chave, rotulo }) => [chave, aliquota(o[chave], rotulo)]).filter(([, x]) => x !== undefined));
  return Object.keys(r).length ? r : undefined;
}
function cobranca(v: unknown): Cobranca | undefined {
  if (v === undefined || v === null) return undefined;
  const c = objeto(v, "regras de cobrança");
  const r: Cobranca = {
    digitosCarteira: inteiro(c.digitosCarteira, "Dígitos da carteira", 1, 40),
    digitosGuia: inteiro(c.digitosGuia, "Dígitos da guia da operadora", 1, 40),
    digitosSenha: inteiro(c.digitosSenha, "Dígitos da senha", 1, 40),
    tabelaHonorarios: opcional(c.tabelaHonorarios, "tabela de honorários", 60),
    percentualPorte: percentual(c.percentualPorte, "Porte"),
    valorUco: valor(c.valorUco),
    valorFilme: valor(c.valorFilme),
    tabelaMedicamentos: opcional(c.tabelaMedicamentos, "tabela de medicamentos", 60),
    versaoMedicamentos: opcional(c.versaoMedicamentos, "versão da tabela de medicamentos", 60),
    percentualMedicamentos: percentual(c.percentualMedicamentos, "Percentual dos medicamentos"),
    tabelaMateriais: opcional(c.tabelaMateriais, "tabela de materiais", 60),
    versaoMateriais: opcional(c.versaoMateriais, "versão da tabela de materiais", 60),
    percentualMateriais: percentual(c.percentualMateriais, "Percentual dos materiais"),
    previsaoPagamento: opcional(c.previsaoPagamento, "previsão de pagamento", 120),
    impostos: impostos(c.impostos),
    issRetido: c.issRetido === true ? true : c.issRetido === false ? false : undefined,
  };
  const limpo = Object.fromEntries(Object.entries(r).filter(([, x]) => x !== undefined)) as Cobranca;
  return Object.keys(limpo).length ? limpo : undefined;
}

export function convenio(v: unknown): Convenio {
  const c = objeto(v, "convênio");
  const subtipos: Subtipo[] = lista(c.subtipos, "redes", 500).map((x) => {
    const s = objeto(x, "rede");
    return { id: id(s.id, "rede"), nome: texto(s.nome, "o nome da rede", 200, true) };
  });
  if (new Set(subtipos.map((s) => s.id)).size !== subtipos.length) falha("Rede repetida no convênio.");
  const cor = typeof c.cor === "string" && COR.test(c.cor) ? c.cor : "#357766";
  return {
    id: id(c.id), clinicaId: id(c.clinicaId, "clínica"), nome: texto(c.nome, "o nome do convênio", 200, true),
    cor, logo: logo(c.logo), subtipos,
    gruposPlanos: c.gruposPlanos === undefined ? undefined : lista(c.gruposPlanos, "grupos de planos", 3).map(grupo),
    observacoesGerais: c.observacoesGerais === undefined ? undefined : textos(c.observacoesGerais, "observações gerais", 100, 1000),
    ...cadastroConvenio(c),
  };
}
function cadastroConvenio(c: Record<string, unknown>): Partial<Convenio> {
  const ans = so(texto(c.registroAns, "registro ANS", 20));
  if (ans && ans.length !== 6) falha("O registro ANS tem 6 dígitos.");
  const r: Partial<Convenio> = {
    razaoSocial: opcional(c.razaoSocial, "razão social do convênio", 300),
    cnpj: cnpjDe(c.cnpj) || undefined,
    codigoPrestador: opcional(c.codigoPrestador, "código do prestador", 40),
    registroAns: ans || undefined,
    inscricaoMunicipal: opcional(c.inscricaoMunicipal, "inscrição municipal", 30),
    inscricaoEstadual: opcional(c.inscricaoEstadual, "inscrição estadual", 30),
    suspensoAtendimento: c.suspensoAtendimento === true || undefined,
    suspensoMarcacao: c.suspensoMarcacao === true || undefined,
    cobranca: cobranca(c.cobranca),
  };
  return Object.fromEntries(Object.entries(r).filter(([, x]) => x !== undefined));
}

export function especialidade(v: unknown): Especialidade {
  const e = objeto(v, "especialidade");
  return { id: id(e.id), clinicaId: id(e.clinicaId, "clínica"), nome: texto(e.nome, "o nome da especialidade", 150, true), icone: /^[A-Za-z]{1,40}$/.test(String(e.icone)) ? String(e.icone) : "Stethoscope" };
}

export function organizacao(v: unknown): Organizacao {
  const o = objeto(v, "organização");
  return { id: id(o.id), nome: texto(o.nome, "o nome da organização", 200, true) };
}

export function clinica(v: unknown): Clinica {
  const c = objeto(v, "clínica");
  const cnpj = cnpjDe(c.cnpj);
  const razaoSocial = opcional(c.razaoSocial, "razão social", 300);
  if (cnpj && !razaoSocial) falha("Informe a razão social para associar o CNPJ.");
  return {
    id: id(c.id), organizacaoId: id(c.organizacaoId, "organização"), nome: texto(c.nome, "o nome da clínica", 200, true),
    logo: logo(c.logo), cor: typeof c.cor === "string" && COR.test(c.cor) ? c.cor : undefined,
    cnpj: cnpj || undefined, razaoSocial,
    ...contatoClinica(c),
  };
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function contatoClinica(c: Record<string, unknown>): Partial<Clinica> {
  const cnes = so(texto(c.cnes, "CNES", 20));
  if (cnes && cnes.length !== 7) falha("O CNES tem 7 dígitos.");
  const email = texto(c.email, "e-mail", 200).toLowerCase();
  if (email && !EMAIL.test(email)) falha("Confira o e-mail da clínica.");
  const contatos: Contato[] = lista(c.contatos, "contatos", 20).map((x) => {
    const t = objeto(x, "contato");
    const telefone = texto(t.telefone, "telefone", 40);
    if (telefone && !/^[\d\s()+\-.]+$/.test(telefone)) falha("Telefone: use só números, espaços, parênteses e traço.");
    return { rotulo: texto(t.rotulo, "descrição do contato", 60), telefone };
  }).filter((x) => x.telefone);
  let endereco: Endereco | undefined;
  if (c.endereco !== undefined && c.endereco !== null) {
    const e = objeto(c.endereco, "endereço");
    const cep = so(texto(e.cep, "CEP", 12));
    if (cep && cep.length !== 8) falha("O CEP tem 8 dígitos.");
    const uf = texto(e.uf, "UF", 2).toUpperCase();
    if (uf && !/^[A-Z]{2}$/.test(uf)) falha("Confira a UF do endereço.");
    const cheio: Endereco = { cep: cep || undefined, logradouro: opcional(e.logradouro, "logradouro", 200), numero: opcional(e.numero, "número", 20), complemento: opcional(e.complemento, "complemento", 100), bairro: opcional(e.bairro, "bairro", 100), cidade: opcional(e.cidade, "cidade", 100), uf: uf || undefined };
    const limpo = Object.fromEntries(Object.entries(cheio).filter(([, x]) => x !== undefined)) as Endereco;
    endereco = Object.keys(limpo).length ? limpo : undefined;
  }
  const r: Partial<Clinica> = { cnes: cnes || undefined, email: email || undefined, contatos: contatos.length ? contatos : undefined, endereco };
  return Object.fromEntries(Object.entries(r).filter(([, x]) => x !== undefined));
}

export function usuario(v: unknown): Usuario {
  const u = objeto(v, "usuário");
  const papel = u.papel as Papel;
  if (!Object.hasOwn(PAPEIS, papel)) falha("Escolha um papel.");
  const login = texto(u.login, "o login", 100, true).toLowerCase();
  if (!/^[a-z0-9._@-]{3,100}$/.test(login)) falha("O login aceita letras sem acento, números, ponto, hífen e @ (mínimo de 3).");
  const email = opcional(u.email, "e-mail", 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) falha("Confira o e-mail.");
  return { id: id(u.id), nome: texto(u.nome, "o nome", 200, true), login, email, papel, clinicas: ids(u.clinicas, "clínicas", 200) };
}

function fonte(v: unknown): Fonte { const f = objeto(v, "fonte"); return { aba: texto(f.aba, "aba", 200), celula: texto(f.celula, "célula", 20) }; }

// Banco inteiro (cópia de segurança restaurada): as mesmas regras de cada item, e referências conferidas
export function banco(v: unknown): Banco {
  const b = objeto(v, "cópia");
  if (b.versao !== VERSAO) falha("Esta cópia é de outra versão do sistema.");
  const comOrigem = (x: unknown) => {
    const p = profissional(x);
    const o = objeto(x, "profissional");
    return { ...p, fontes: o.fontes === undefined ? undefined : lista(o.fontes, "fontes", 200).map(fonte), divergencias: o.divergencias === undefined ? undefined : textos(o.divergencias, "divergências", 50, 500), atualizadoEm: quando(o.atualizadoEm), atualizadoPor: opcional(o.atualizadoPor, "autor", 200) };
  };
  const carimbado = <T,>(f: (x: unknown) => T) => (x: unknown) => { const o = objeto(x, "cadastro"); return { ...f(x), atualizadoEm: quando(o.atualizadoEm), atualizadoPor: opcional(o.atualizadoPor, "autor", 200) }; };
  const novo: Banco = {
    versao: VERSAO,
    organizacoes: lista(b.organizacoes, "organizações", 500).map(organizacao),
    clinicas: lista(b.clinicas, "clínicas", 500).map(clinica),
    usuarios: lista(b.usuarios, "usuários", 2000).map(usuario),
    especialidades: lista(b.especialidades, "especialidades", 20000).map(especialidade),
    convenios: lista(b.convenios, "convênios", 20000).map(carimbado(convenio)),
    exames: lista(b.exames, "exames", 50000).map(carimbado(exame)),
    profissionais: lista(b.profissionais, "profissionais", 50000).map(comOrigem),
  };
  const clinicas = new Set(novo.clinicas.map((c) => c.id));
  const orgs = new Set(novo.organizacoes.map((o) => o.id));
  if (!novo.clinicas.every((c) => orgs.has(c.organizacaoId))) falha("Cópia com clínica sem organização.");
  for (const l of [novo.especialidades, novo.convenios, novo.exames, novo.profissionais]) if (!l.every((x) => clinicas.has(x.clinicaId))) falha("Cópia com cadastro de clínica inexistente.");
  for (const l of [novo.organizacoes, novo.clinicas, novo.usuarios, novo.especialidades, novo.convenios, novo.exames, novo.profissionais]) {
    if (new Set(l.map((x) => x.id)).size !== l.length) falha("Cópia com identificadores repetidos.");
  }
  if (!novo.usuarios.some((u) => u.papel === "administrador")) falha("A cópia precisa de pelo menos um Administrador.");
  return novo;
}
