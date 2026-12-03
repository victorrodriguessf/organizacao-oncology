// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Conversão da planilha (projeção da versão anterior) para o banco por clínica. Dados fictícios.
// Roda com: npm run test:regras   (imprime "ok" quando tudo passa)
import assert from "node:assert";
import { ADMINISTRADOR_INICIAL, acrescentarDaPlanilha, bancoDaPlanilha, bancoInicial, horariosDaPlanilha, projecaoAnterior } from "../src/lib/planilha.ts";
import { banco as validarBanco } from "../src/lib/validar.ts";
import { VERSAO } from "../src/lib/modelo.ts";

// --- horários: só converte quando dias e horas estão explícitos ---
assert.deepEqual(horariosDaPlanilha([{ days: "Segunda a quarta", shift: "8h às 12h", notes: "" }]).horarios.map((h) => [h.dia, h.inicio, h.fim]),
  [["Seg", "08:00", "12:00"], ["Ter", "08:00", "12:00"], ["Qua", "08:00", "12:00"]]);
assert.deepEqual(horariosDaPlanilha([{ days: "Terça e sexta-feira", shift: "13:30 - 18h", notes: "" }]).horarios.map((h) => h.dia), ["Ter", "Sex"]);
{
  const r = horariosDaPlanilha([{ days: "Segunda", shift: "Manhã", notes: "" }]);
  assert.deepEqual(r.horarios, [], "turno sem hora não vira horário");
  assert.equal(r.texto, "Segunda · Manhã", "o texto original é guardado");
}
assert.equal(horariosDaPlanilha([{ days: "Quinzenal", shift: "8h às 12h", notes: "" }]).horarios.length, 0, "dia ambíguo não vira horário");
assert.equal(horariosDaPlanilha([{ days: "Segunda", shift: "14h às 8h", notes: "" }]).horarios.length, 0, "fim antes do início não vale");
assert.equal(horariosDaPlanilha([{ days: "Segunda", shift: "8h às 12h", notes: "agenda pela central" }]).horarios.length, 0, "observação no horário mantém o texto");

// --- estrutura inicial ---
const inicial = bancoInicial();
assert.equal(inicial.versao, VERSAO);
assert.deepEqual(inicial.clinicas.map((c) => c.id).sort(), ["comn", "oncoclinicas", "oncoclinicas-mossoro", "promater", "sao-marcos"]);
assert.equal(inicial.clinicas.find((c) => c.id === "oncoclinicas-mossoro").nome, "Nossa Clínica");
assert.deepEqual(inicial.usuarios, [ADMINISTRADOR_INICIAL]);
for (const c of inicial.clinicas) assert(inicial.organizacoes.some((o) => o.id === c.organizacaoId), `${c.id} sem organização`);

// --- projeção fictícia ---
const fonte = (cell) => ({ sheet: "COMN", cell });
const unidade = (id, short) => ({ id, name: short, short, logo: null, color: "#557e38", cnpj: "", legalName: "", entityId: "" });
const guia = {
  revision: 1, importedAt: "2026-01-01T00:00:00Z", catalog: [{ id: "cat-1", name: "Ultrassom", code: "40901", category: "Imagem" }],
  units: [{ ...unidade("COMN", "COMN"), cnpj: "12345678000190", legalName: "Clínica Fictícia Ltda" }, unidade("OC", "Oncoclínicas"), unidade("CSM", "São Marcos"), unidade("PROMATER", "Promater"), unidade("MOSSORO", "Mossoró")],
  professionals: [
    { id: "p1", name: "ANA TESTE", council: "CRM", registration: "1234", uf: "RN", rqe: "55", notes: "", divergences: ["RQE diferente entre abas"], origin: "imported", updatedAt: null, sources: [fonte("B2")],
      versions: [{ unitId: "COMN", name: "ANA TESTE", specialty: "Mastologia", rqe: "55", days: "", shift: "", source: fonte("B2") }],
      placements: [
        { unitId: "COMN", specialties: ["Mastologia", "Oncologia Clínica"], payers: ["UNIMED", "Particular Plus"], schedules: [{ days: "Segunda", shift: "8h às 12h", notes: "" }], notes: "Encaixe às sextas", active: true },
        { unitId: "OC", specialties: ["Mastologia"], payers: [], schedules: [], notes: "", active: false },
      ] },
    { id: "p2", name: "Bruno Fictício", council: "", registration: "", uf: "", rqe: "", notes: "", divergences: [], origin: "manual", updatedAt: "2026-02-01T00:00:00Z", sources: [], versions: [],
      placements: [{ unitId: "OC", specialties: [], payers: ["Unimed"], schedules: [{ days: "Às vezes", shift: "Tarde", notes: "" }], notes: "", active: true }] },
  ],
  exams: [
    { id: "ex1", unitId: "COMN", name: "Ultrassom de mamas", code: "40901", category: "Imagem", description: "Agendar pela recepção", payers: ["UNIMED"], professionalIds: ["p1"], active: true, updatedAt: "2026-02-01T00:00:00Z" },
    { id: "ex2", unitId: "COMN", name: "Inativo", code: "", category: "", description: "", payers: [], professionalIds: [], active: false, updatedAt: "2026-02-01T00:00:00Z" },
  ],
};
const b = bancoDaPlanilha(guia);
assert.doesNotThrow(() => validarBanco(JSON.parse(JSON.stringify(b))), "o banco convertido passa na validação da cópia");
const comn = b.clinicas.find((c) => c.id === "comn");
assert.equal(comn.cnpj, "12345678000190");
assert.equal(comn.razaoSocial, "Clínica Fictícia Ltda");
assert.equal(b.clinicas.find((c) => c.id === "oncoclinicas-mossoro").nome, "Nossa Clínica", "nome curto antigo não sobrescreve o novo nome");

const ana = b.profissionais.find((p) => p.id === "prof-comn-p1");
assert.ok(ana, "uma ficha por vínculo ativo");
assert.equal(b.profissionais.filter((p) => p.nome === "Ana Teste").length, 1, "vínculo inativo não vira ficha");
assert.equal(ana.nome, "Ana Teste", "nome em caixa alta vira nome próprio");
assert.deepEqual([ana.conselho, ana.registro, ana.uf, ana.rqe], ["CRM", "1234", "RN", "55"]);
assert.equal(b.especialidades.find((e) => e.id === ana.especialidadeId).nome, "Mastologia");
assert.equal(ana.outrasEspecialidades.length, 1, "segunda especialidade fica em outrasEspecialidades");
assert.deepEqual(ana.horarios, [{ dia: "Seg", inicio: "08:00", fim: "12:00" }]);
assert.equal(ana.observacoes, "Encaixe às sextas");
assert.deepEqual(ana.fontes, [{ aba: "COMN", celula: "B2" }]);
assert.deepEqual(ana.divergencias, ["RQE diferente entre abas"]);
assert.deepEqual(ana.exames, ["ex1"]);
// convênios da planilha: rede única "Geral", marcada como consulta
const unimed = b.convenios.find((c) => c.id === "conv-comn-unimed");
assert.deepEqual(unimed.subtipos, [{ id: "conv-comn-unimed-geral", nome: "Geral" }]);
assert.equal(ana.atende["conv-comn-unimed-geral"], "c");
assert.equal(Object.keys(ana.atende).length, 2);
assert.ok(b.convenios.some((c) => c.id === "conv-oncoclinicas-unimed"), "o mesmo convênio em outra clínica é outro cadastro");

const bruno = b.profissionais.find((p) => p.id === "prof-oncoclinicas-p2");
assert.deepEqual(bruno.horarios, [], "horário vago não é adivinhado");
assert.equal(bruno.horariosTexto, "Às vezes · Tarde");
assert.equal(b.especialidades.find((e) => e.id === bruno.especialidadeId).nome, "Não informada");
assert.equal(bruno.atualizadoPor, "Versão anterior");

assert.equal(b.exames.length, 1, "exame inativo fica de fora");
assert.deepEqual([b.exames[0].codigo, b.exames[0].categoria, b.exames[0].observacoes], ["40901", "Imagem", "Agendar pela recepção"]);
assert.deepEqual(b.exames[0].subtipos, ["conv-comn-unimed-geral"]);

// --- sincronizar: só acrescenta, nunca muda o que existe ---
const editado = structuredClone(b);
editado.profissionais.find((p) => p.id === "prof-comn-p1").observacoes = "editado na tela";
const zero = acrescentarDaPlanilha(editado, b);
assert.deepEqual(zero.conta, { clinicas: 0, especialidades: 0, convenios: 0, profissionais: 0, exames: 0 }, "nada novo");
assert.equal(zero.banco.profissionais.find((p) => p.id === "prof-comn-p1").observacoes, "editado na tela", "edição manual preservada");

const vazio = { ...bancoInicial(), especialidades: [{ id: "esp-propria", clinicaId: "comn", nome: "MASTOLOGIA", icone: "" }] };
const { banco: cheio, conta } = acrescentarDaPlanilha(vazio, b);
assert.equal(conta.profissionais, 2);
assert.equal(conta.exames, 1);
assert.equal(cheio.profissionais.find((p) => p.id === "prof-comn-p1").especialidadeId, "esp-propria", "usa a especialidade de mesmo nome que já existe");
assert.ok(!cheio.especialidades.some((e) => e.id === "esp-comn-mastologia"), "não duplica a especialidade");
assert.deepEqual(cheio.profissionais.find((p) => p.id === "prof-comn-p1").exames, [], "vínculo com exame fica para o cadastro");
assert.doesNotThrow(() => validarBanco(JSON.parse(JSON.stringify(cheio))));
// ficha com o mesmo conselho e registro já cadastrada (com outro id) não é repetida
const mesmo = structuredClone(vazio);
mesmo.especialidades.push({ id: "e-x", clinicaId: "comn", nome: "Outra", icone: "" });
mesmo.profissionais.push({ ...ana, id: "manual-1", especialidadeId: "e-x", outrasEspecialidades: [], atende: {}, exames: [] });
assert.equal(acrescentarDaPlanilha(mesmo, b).conta.profissionais, 1);

// --- da base extraída (library.json) até o banco, com cadastros da versão anterior (manual.json) ---
{
  const src = (cell) => ({ sheetId: "sheet-1", sheet: "COMN", row: 2, cell });
  const membro = (extra) => ({ id: "m", professionalId: "p1", name: "ANA TESTE", registration: "1234", specialty: "Mastologia", rqe: "55", unit: "COMN", section: "", birthDate: null, birthDateRaw: "", cpf: "", contract: "", startDate: null, days: "Segunda", shift: "8h às 12h", notes: "", source: src("B2"), ...extra });
  const library = {
    meta: { source: "ficticia.xlsx", sha256: "x", extractedAt: "2026-01-01T00:00:00Z", sheetCount: 1, nonemptyRows: 1, nonemptyCells: 1, formulaCount: 0, duplicateLinks: 0 },
    units: [{ id: "COMN", name: "COMN", short: "COMN", logo: "/logos/comn.jpeg", color: "#557e38" }, { id: "OC", name: "Oncoclínicas", short: "Oncoclínicas", logo: null, color: "#00a99d" }],
    professionals: [{ id: "p1", name: "ANA TESTE", registration: "1234", council: "CRM", aliases: ["ANA TESTE"], specialties: ["Mastologia"], units: ["COMN"], sources: [src("B2")] }],
    memberships: [membro({ id: "m1" }), membro({ id: "m2", unit: "OC", specialty: "Nutricionista", rqe: "CRN", days: "", shift: "", source: src("B9") })],
    links: [{ id: "l1", name: "ANA TESTE", payer: "UNIMED", kind: "Convênio", professionalId: "p1", duplicate: false, source: src("C2") }, { id: "l2", name: "ANA TESTE", payer: "CARTAO DE DEBITO", kind: "Forma de pagamento", professionalId: "p1", duplicate: false, source: src("C3") }],
    procedures: [{ id: "proc-1", code: "40901", category: "Imagem", description: "Ultrassom", notes: "", enabledPayers: "", disabledPayers: "", source: src("D2") }],
    tariffs: [], gaps: [], services: [], negotiations: [], negotiationNotes: [], mappingNotes: [], payerLists: [], mossoro: [], employees: [], issues: [], sheets: [],
  };
  const guiaBase = projecaoAnterior(library);
  assert.deepEqual(guiaBase.catalog, [{ id: "proc-1", name: "Ultrassom", code: "40901", category: "Imagem" }]);
  const pl = guiaBase.professionals[0].placements;
  assert.deepEqual(pl.find((x) => x.unitId === "COMN").payers, ["UNIMED"], "forma de pagamento não é convênio");
  assert.deepEqual(pl.find((x) => x.unitId === "OC").payers, [], "só a exportação da COMN diz os convênios");
  assert.deepEqual(pl.find((x) => x.unitId === "OC").specialties, ["Nutrição"], "apelido de especialidade vira o nome padrão");
  assert.equal(guiaBase.professionals[0].rqe, "55", "CRN no campo de RQE não é RQE");
  const banco = bancoDaPlanilha(guiaBase);
  assert.equal(banco.clinicas.find((c) => c.id === "comn").logo, "/logos/comn.webp", "logo antiga da instalação vira a nova");
  assert.equal(banco.profissionais.length, 2, "uma ficha por clínica");
  assert.deepEqual(banco.profissionais.find((p) => p.clinicaId === "comn").horarios, [{ dia: "Seg", inicio: "08:00", fim: "12:00" }]);

  // cadastros manuais da versão anterior prevalecem: unidade editada, profissional desativado e exame
  const manual = {
    version: 1, revision: 7,
    units: { COMN: { ...guiaBase.units.find((u) => u.id === "COMN"), short: "COMN Natal", cnpj: "12345678000190", legalName: "Clínica Fictícia Ltda" } },
    professionals: { p1: { ...guiaBase.professionals[0], placements: pl.map((x) => x.unitId === "OC" ? { ...x, active: false } : { ...x, notes: "Encaixe às sextas" }), origin: "updated", updatedAt: "2026-02-01T00:00:00Z" } },
    exams: { ex1: { id: "ex1", unitId: "COMN", name: "Ultrassom", code: "40901", category: "Imagem", description: "", payers: ["UNIMED"], professionalIds: ["p1"], active: true, updatedAt: "2026-02-01T00:00:00Z" } },
  };
  const comManual = bancoDaPlanilha(projecaoAnterior(library, manual));
  const comn = comManual.clinicas.find((c) => c.id === "comn");
  assert.deepEqual([comn.nome, comn.cnpj], ["COMN Natal", "12345678000190"], "unidade editada na versão anterior mantém os dados");
  assert.equal(comManual.profissionais.length, 1, "vínculo desativado não vira ficha");
  const ficha = comManual.profissionais[0];
  assert.deepEqual([ficha.observacoes, ficha.exames, ficha.atualizadoPor], ["Encaixe às sextas", ["ex1"], "Versão anterior"]);
  assert.deepEqual(comManual.exames[0].subtipos, [ficha.atende && Object.keys(ficha.atende)[0]]);
  assert.doesNotThrow(() => validarBanco(JSON.parse(JSON.stringify(comManual))));
}

console.log("ok");
