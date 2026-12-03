// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Converte a base extraída da planilha (library.json) e os cadastros da versão anterior (manual.json)
// no banco por clínica. Nada é presumido: dias e turnos que não viram horário ficam como texto,
// e cada cadastro importado guarda as células de origem.
import type { Library } from "../types.ts";
import { labelCase, normalized, type GuideData, type GuideExam, type GuideProfessional, type GuideUnit } from "../guide-types.ts";
import { DIAS, VERSAO, type Banco, type Clinica, type Convenio, type Especialidade, type Exame, type Horario, type ItemCatalogo, type Organizacao, type Profissional, type Usuario } from "./modelo.ts";
import { corDoIndice, gruposPlanosDoConvenio, slug } from "./regras.ts";

// --- projeção da versão anterior (guide-store.ts): base importada + cadastros manuais ---

export interface ManualAnterior { version: 1; revision: number; professionals: Record<string, GuideProfessional>; units: Record<string, GuideUnit>; exams: Record<string, GuideExam> }
const unique = (values: string[]) => [...new Map(values.filter(Boolean).map((v) => [normalized(v), v])).values()];
const aliases: Record<string, string> = { "nutricionista": "Nutrição", "psicologa": "Psicologia", "dermatologista": "Dermatologia", "neurocirurgiao": "Neurocirurgia", "ortopedista": "Ortopedia", "hematologista": "Hematologia", "clinica da dor": "Clínica da Dor", "clinico geral": "Clínico Geral", "geriatra/paliativista": "Geriatria / Cuidados Paliativos", "onco-hematologia pediatrica": "Oncologia e Hematologia Pediátrica", "pediatria onco-hematologica": "Oncologia e Hematologia Pediátrica", "onco-genetica": "Oncogenética" };
function specialties(raw: string) {
  if (normalized(raw) === "geriatria / cuidados paliativos" || normalized(raw) === "geriatra/paliativista") return ["Geriatria / Cuidados Paliativos"];
  return raw.split(/\s*\/\s*/).map((v) => aliases[normalized(v)] || v);
}

export function projecaoAnterior(base: Library, manual?: ManualAnterior | null): GuideData {
  const units = base.units.map((u) => ({ ...u, cnpj: "", legalName: "", entityId: `unit:${u.id}` }));
  const unitMap = new Map<string, GuideUnit>(units.map((u) => [u.id, u]));
  for (const u of Object.values(manual?.units ?? {})) unitMap.set(u.id, u);
  const professionals: GuideProfessional[] = base.professionals.map((p) => {
    const placements: GuideProfessional["placements"] = [];
    const memberships = base.memberships.filter((m) => m.professionalId === p.id && unitMap.has(m.unit));
    for (const unitId of unique(memberships.map((m) => m.unit))) {
      const rows = memberships.filter((m) => m.unit === unitId);
      const scheduleMap = new Map(rows.filter((m) => m.days || m.shift || m.notes).map((m) => { const item = { days: m.days, shift: m.shift, notes: m.notes }; return [JSON.stringify(item), item]; }));
      // só os vínculos exportados pela COMN dizem quais convênios o profissional atende nesta unidade
      const payers = unitId === "COMN" ? unique(base.links.filter((l) => l.professionalId === p.id && l.kind !== "Forma de pagamento").map((l) => l.payer)) : [];
      placements.push({ unitId, specialties: unique(rows.flatMap((m) => specialties(m.specialty))), payers, schedules: [...scheduleMap.values()], notes: "", active: true });
    }
    const rqes = unique(base.memberships.filter((m) => m.professionalId === p.id && m.rqe && !["CRN", "CRP"].includes(m.rqe.toUpperCase())).map((m) => m.rqe));
    const versions = memberships.map((m) => ({ unitId: m.unit, name: m.name, specialty: m.specialty, rqe: m.rqe, days: m.days, shift: m.shift, source: { sheet: m.source.sheet, cell: m.source.cell } }));
    const names = unique([...p.aliases, ...memberships.map((m) => m.name)]);
    const divergences = [...(new Set(names.map(normalized)).size > 1 ? ["Grafias diferentes do nome nas abas da planilha."] : []), ...(rqes.length > 1 ? ["Informações diferentes de RQE nas abas da planilha."] : [])];
    return { id: p.id, name: p.name, council: p.council, registration: p.registration, uf: "", rqe: rqes.join(" / "), notes: "", placements, sources: p.sources.map((s) => ({ sheet: s.sheet, cell: s.cell })), versions, divergences, origin: "imported", updatedAt: null };
  });
  const people = new Map(professionals.map((p) => [p.id, p]));
  for (const p of Object.values(manual?.professionals ?? {})) people.set(p.id, { ...p, versions: p.versions || [], divergences: p.divergences || [] });
  return { revision: manual?.revision ?? 0, units: [...unitMap.values()], professionals: [...people.values()], exams: Object.values(manual?.exams ?? {}), catalog: base.procedures.map((p) => ({ id: p.id, name: p.description, code: p.code, category: p.category })), importedAt: base.meta.extractedAt };
}

// --- unidades da planilha → organizações e clínicas ---

// Ids e organizações seguem os da demonstração, para a demonstração e a base real falarem a mesma língua.
// "Oncoclínicas · Mossoró" passou a se chamar "Nossa Clínica".
export const UNIDADES: Record<string, { id: string; nome: string; organizacao: Organizacao; logo: string }> = {
  COMN: { id: "comn", nome: "COMN", organizacao: { id: "oncologia-mastologia", nome: "Clínica de Oncologia e Mastologia" }, logo: "/logos/comn.webp" },
  OC: { id: "oncoclinicas", nome: "Oncoclínicas", organizacao: { id: "oncoclinicas", nome: "Oncoclínicas" }, logo: "/logos/oncoclinicas.webp" },
  CSM: { id: "sao-marcos", nome: "Clínica São Marcos", organizacao: { id: "sao-marcos", nome: "Clínica São Marcos" }, logo: "/logos/sao-marcos.webp" },
  PROMATER: { id: "promater", nome: "Promater", organizacao: { id: "promater", nome: "Promater" }, logo: "/logos/promater.webp" },
  MOSSORO: { id: "oncoclinicas-mossoro", nome: "Nossa Clínica", organizacao: { id: "oncoclinicas-mossoro", nome: "Nossa Clínica" }, logo: "/logos/nossa-clinica.webp" },
};
// cores das unidades na versão anterior (scripts/extract_workbook.py)
const CORES: Record<string, string> = { COMN: "#557e38", OC: "#00a99d", CSM: "#ca817a", PROMATER: "#668aac", MOSSORO: "#6a9e93" };
const CURTOS: Record<string, string> = { COMN: "COMN", OC: "Oncoclínicas", CSM: "São Marcos", PROMATER: "Promater", MOSSORO: "Mossoró" };
const LOGOS_ANTIGAS = new Set(["/logos/comn.jpeg", "/logos/oncoclinicas.png", "/logos/sao-marcos.png", "/logos/oncology.png"]);

export const ADMINISTRADOR_INICIAL: Usuario = { id: "admin", nome: "Administrador", login: "admin", papel: "administrador", clinicas: [] };

// Banco com só a estrutura: as cinco unidades da planilha e o Administrador
export function bancoInicial(): Banco {
  const organizacoes = new Map<string, Organizacao>();
  const clinicas: Clinica[] = [];
  for (const [sigla, u] of Object.entries(UNIDADES)) {
    organizacoes.set(u.organizacao.id, u.organizacao);
    clinicas.push({ id: u.id, organizacaoId: u.organizacao.id, nome: u.nome, logo: u.logo, cor: CORES[sigla] });
  }
  return { versao: VERSAO, organizacoes: [...organizacoes.values()], clinicas, usuarios: [ADMINISTRADOR_INICIAL], especialidades: [], convenios: [], exames: [], profissionais: [] };
}

// --- dias e turnos em texto → horários, só quando os dois estão explícitos ---

const NOMES_DIAS: [RegExp, (typeof DIAS)[number]][] = [
  // palavra inteira: "quinzenal" não é quinta, "sexto" não é sexta
  [/^seg(unda)?$/, "Seg"], [/^ter(ca)?$/, "Ter"], [/^qua(rta)?$/, "Qua"], [/^qui(nta)?$/, "Qui"], [/^sex(ta)?$/, "Sex"], [/^sab(ado)?$/, "Sáb"],
];
function diasDoTexto(t: string): string[] | null {
  const palavras = normalized(t).replace(/-feira/g, "").split(/[^a-z]+/).filter(Boolean);
  const dias: string[] = [];
  for (let i = 0; i < palavras.length; i++) {
    const dia = NOMES_DIAS.find(([re]) => re.test(palavras[i]))?.[1];
    if (!dia) { if (!["e", "a", "as", "ate", "de", "feira"].includes(palavras[i])) return null; continue; }
    // "segunda a sexta": intervalo
    const anterior = dias[dias.length - 1];
    if (anterior && ["a", "ate"].includes(palavras[i - 1])) {
      for (let k = DIAS.indexOf(anterior as never) + 1; k <= DIAS.indexOf(dia); k++) dias.push(DIAS[k]);
    } else dias.push(dia);
  }
  return dias.length ? [...new Set(dias)] : null;
}
const hora = (h: string, m?: string) => `${h.padStart(2, "0")}:${(m ?? "00").padStart(2, "0")}`;
function faixaDoTexto(t: string): { inicio: string; fim: string } | null {
  const m = normalized(t).match(/^(\d{1,2})\s*(?:h|:)\s*(\d{2})?\s*(?:h)?\s*(?:as|a|ate|-|–)\s*(\d{1,2})\s*(?:h|:)?\s*(\d{2})?\s*h?$/);
  if (!m) return null;
  const inicio = hora(m[1], m[2]), fim = hora(m[3], m[4]);
  return Number(m[1]) < 24 && Number(m[3]) < 24 && inicio < fim ? { inicio, fim } : null;
}
export function horariosDaPlanilha(schedules: { days: string; shift: string; notes: string }[]): { horarios: Horario[]; texto?: string } {
  const horarios: Horario[] = [];
  const sobra: string[] = [];
  for (const s of schedules) {
    const dias = s.days ? diasDoTexto(s.days) : null;
    const faixa = s.shift ? faixaDoTexto(s.shift) : null;
    const livres = dias?.filter((d) => !horarios.some((h) => h.dia === d));
    if (dias && faixa && !s.notes && livres?.length === dias.length) horarios.push(...dias.map((dia) => ({ dia, ...faixa })));
    else sobra.push([s.days, s.shift, s.notes].filter(Boolean).join(" · "));
  }
  return { horarios, texto: sobra.filter(Boolean).join("\n") || undefined };
}

// --- projeção da versão anterior → banco por clínica ---

const REDE_GERAL = "Geral";

export function bancoDaPlanilha(guia: GuideData, usuarios: Usuario[] = [ADMINISTRADOR_INICIAL]): Banco {
  const b = bancoInicial();
  b.usuarios = usuarios;
  const clinicaDe = new Map<string, string>();
  for (const u of guia.units) {
    const padrao = UNIDADES[u.id];
    const id = padrao?.id ?? `clinica-${slug(u.id)}`;
    clinicaDe.set(u.id, id);
    const existente = b.clinicas.find((c) => c.id === id);
    // dados da unidade editados na versão anterior (nome curto, CNPJ, razão social, logo) prevalecem
    const clinica: Clinica = {
      id, organizacaoId: padrao?.organizacao.id ?? "oncology",
      nome: padrao && u.short === CURTOS[u.id] ? padrao.nome : u.short,
      logo: u.logo && !LOGOS_ANTIGAS.has(u.logo) ? u.logo : padrao?.logo ?? u.logo ?? undefined,
      cor: u.color, cnpj: u.cnpj || undefined, razaoSocial: u.legalName || undefined,
    };
    if (existente) Object.assign(existente, clinica);
    else {
      if (!b.organizacoes.some((o) => o.id === clinica.organizacaoId)) b.organizacoes.push({ id: clinica.organizacaoId, nome: "Oncology Group" });
      b.clinicas.push(clinica);
    }
  }

  const especialidades = new Map<string, Especialidade>();
  const especialidade = (clinicaId: string, nome: string) => {
    const id = `esp-${clinicaId}-${slug(nome) || "nao-informada"}`;
    if (!especialidades.has(id)) especialidades.set(id, { id, clinicaId, nome: nome || "Não informada", icone: "Stethoscope" });
    return id;
  };
  const convenios = new Map<string, Convenio>();
  const redeDe = (clinicaId: string, nome: string) => {
    const id = `conv-${clinicaId}-${slug(nome)}`;
    if (!convenios.has(id)) {
      const n = [...convenios.values()].filter((c) => c.clinicaId === clinicaId).length;
      const c: Convenio = { id, clinicaId, nome: labelCase(nome), cor: corDoIndice(n), subtipos: [{ id: `${id}-geral`, nome: REDE_GERAL }] };
      convenios.set(id, { ...c, gruposPlanos: gruposPlanosDoConvenio({ ...c, subtipos: [] }), observacoesGerais: [] });
    }
    return `${id}-geral`;
  };

  const fichas = new Map<string, Profissional>();
  const fichaId = (clinicaId: string, pessoa: string) => `prof-${clinicaId}-${pessoa}`.replace(/[^A-Za-z0-9._:-]/g, "-").slice(0, 120);
  for (const p of guia.professionals) {
    for (const v of p.placements.filter((a) => a.active)) {
      const clinicaId = clinicaDe.get(v.unitId);
      if (!clinicaId) continue;
      const esp = (v.specialties.length ? v.specialties : [""]).map((s) => especialidade(clinicaId, s));
      const { horarios, texto } = horariosDaPlanilha(v.schedules);
      const versoes = p.versions.filter((x) => x.unitId === v.unitId);
      const id = fichaId(clinicaId, p.id);
      fichas.set(id, {
        id, clinicaId, especialidadeId: esp[0], outrasEspecialidades: esp.slice(1),
        nome: labelCase(p.name), conselho: p.council || undefined, registro: p.registration || undefined, uf: p.uf || undefined, rqe: p.rqe || undefined,
        horarios, horariosTexto: texto, procedimentos: [], exames: [],
        // a exportação da COMN lista os convênios do profissional: entram como consulta na rede "Geral"
        atende: Object.fromEntries(v.payers.map((pg) => [redeDe(clinicaId, pg), "c"])),
        restricoes: [], observacoes: [p.notes, v.notes].filter(Boolean).join("\n\n"),
        fontes: (versoes.length ? versoes.map((x) => x.source) : p.sources).map((s) => ({ aba: s.sheet, celula: s.cell })),
        divergencias: p.divergences.length ? p.divergences : undefined,
        atualizadoEm: p.updatedAt ?? undefined, atualizadoPor: p.updatedAt ? "Versão anterior" : undefined,
      });
    }
  }

  const exames: Exame[] = [];
  for (const e of guia.exams.filter((x) => x.active)) {
    const clinicaId = clinicaDe.get(e.unitId);
    if (!clinicaId) continue;
    exames.push({
      id: e.id, clinicaId, nome: e.name, codigo: e.code || undefined, categoria: e.category || undefined,
      preparo: [], observacoes: e.description || undefined, subtipos: e.payers.map((pg) => redeDe(clinicaId, pg)),
      atualizadoEm: e.updatedAt, atualizadoPor: "Versão anterior",
    });
    for (const pid of e.professionalIds) fichas.get(fichaId(clinicaId, pid))?.exames.push(e.id);
  }

  return { ...b, especialidades: [...especialidades.values()], convenios: [...convenios.values()], exames, profissionais: [...fichas.values()] };
}

// Acrescenta ao banco o que a planilha tem e ele ainda não: nunca muda nem apaga o que já existe
export function acrescentarDaPlanilha(atual: Banco, daPlanilha: Banco) {
  const novo = structuredClone(atual);
  const conta = { clinicas: 0, especialidades: 0, convenios: 0, profissionais: 0, exames: 0 };
  const chave = (p: Profissional) => p.conselho && p.registro ? `${p.clinicaId}|${p.conselho}|${p.registro}` : `${p.clinicaId}|${slug(p.nome)}`;
  const temClinica = new Set(novo.clinicas.map((c) => c.id));
  for (const o of daPlanilha.organizacoes) if (!novo.organizacoes.some((x) => x.id === o.id)) novo.organizacoes.push(o);
  for (const c of daPlanilha.clinicas) if (!temClinica.has(c.id)) { novo.clinicas.push(c); temClinica.add(c.id); conta.clinicas++; }
  const juntar = <T extends { id: string }>(lista: T[], de: T[], k: keyof typeof conta) => {
    const ids = new Set(lista.map((x) => x.id));
    for (const x of de) if (!ids.has(x.id)) { lista.push(x); conta[k]++; }
  };
  const fichas = new Set(novo.profissionais.map(chave));
  const novas = daPlanilha.profissionais.filter((p) => !fichas.has(chave(p)) && !novo.profissionais.some((x) => x.id === p.id));
  const usadas = new Set(novas.flatMap((p) => [p.especialidadeId, ...(p.outrasEspecialidades ?? []), ...Object.keys(p.atende)]));
  juntar(novo.especialidades, daPlanilha.especialidades.filter((e) => usadas.has(e.id) && !novo.especialidades.some((x) => x.clinicaId === e.clinicaId && slug(x.nome) === slug(e.nome))), "especialidades");
  juntar(novo.convenios, daPlanilha.convenios.filter((c) => c.subtipos.some((s) => usadas.has(s.id))), "convenios");
  // a ficha nova aponta para a especialidade com o mesmo nome que já exista na clínica
  const espDe = (clinicaId: string, id: string) => {
    const nome = daPlanilha.especialidades.find((e) => e.id === id)?.nome ?? "";
    return novo.especialidades.find((e) => e.clinicaId === clinicaId && slug(e.nome) === slug(nome))?.id ?? id;
  };
  const redes = new Set(novo.convenios.flatMap((c) => c.subtipos.map((s) => s.id)));
  for (const p of novas) {
    novo.profissionais.push({
      ...p, especialidadeId: espDe(p.clinicaId, p.especialidadeId),
      outrasEspecialidades: p.outrasEspecialidades?.map((e) => espDe(p.clinicaId, e)),
      atende: Object.fromEntries(Object.entries(p.atende).filter(([id]) => redes.has(id))), exames: [],
    });
    conta.profissionais++;
  }
  // exame que a clínica ainda não tem (mesmo nome e código); só leva as redes que existem no banco
  for (const e of daPlanilha.exames) {
    if (!temClinica.has(e.clinicaId)) continue;
    if (novo.exames.some((x) => x.id === e.id || (x.clinicaId === e.clinicaId && slug(x.nome) === slug(e.nome) && (x.codigo ?? "") === (e.codigo ?? "")))) continue;
    novo.exames.push({ ...e, subtipos: e.subtipos.filter((id) => redes.has(id)) });
    conta.exames++;
  }
  return { banco: novo, conta };
}

export const catalogoDa = (guia: GuideData): ItemCatalogo[] => guia.catalog.map((c) => ({ id: c.id, nome: c.name, codigo: c.code, categoria: c.category }));
