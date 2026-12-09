// Modelo de dados por clínica.
// Ids são texto. Cada clínica tem os próprios cadastros: um médico em duas clínicas tem duas fichas.

export type Tipo = "consulta" | "exame";
export type Papel = "administrador" | "comercial" | "coordenador" | "central" | "recepcao";

export const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
// um intervalo por dia
export type Horario = { dia: string; inicio: string; fim: string };
export type Restricao = { texto: string; subtipoId?: string };

// Referência à célula da planilha de origem (BASE DE DADOS GERAL.xlsx)
export type Fonte = { aba: string; celula: string };

export type Organizacao = { id: string; nome: string };
export type Clinica = {
  id: string;
  organizacaoId: string;
  nome: string;
  logo?: string;
  cor?: string;
  cnpj?: string;
  razaoSocial?: string;
};
// clinicas vazio = todas; só vale para Administrador e Comercial. A senha fica fora do banco.
export type Usuario = { id: string; nome: string; login: string; email?: string; papel: Papel; clinicas: string[] };

export type Especialidade = { id: string; clinicaId: string; nome: string; icone: string };
export type Subtipo = { id: string; nome: string };
export type GrupoPlanoStatus = "atende" | "somente_exames" | "nao_atende";
export type GrupoPlano = {
  id?: string;
  status: GrupoPlanoStatus;
  titulo: string;
  nota?: string;
  planos: string[];
};
export type Convenio = {
  id: string;
  clinicaId: string;
  nome: string;
  cor: string;
  logo?: string;
  subtipos: Subtipo[];
  gruposPlanos?: GrupoPlano[];
  observacoesGerais?: string[];
  atualizadoEm?: string;
  atualizadoPor?: string;
};
export type Exame = {
  id: string;
  clinicaId: string;
  nome: string;
  codigo?: string;
  categoria?: string;
  preparo: string[];
  documentos?: string;
  valor?: string;
  observacoes?: string;
  observacoesInternas?: string;
  subtipos: string[];
  atualizadoEm?: string;
  atualizadoPor?: string;
};
// `atende` mapeia subtipo → "c" (consulta), "e" (exame) ou "ce" (ambos)
// Divisões de tumor mais usadas na oncologia. A ficha aceita outras, digitadas.
// As palavras ajudam a busca: "próstata" encontra quem atende Urológico.
export const DIVISOES_TUMOR: { nome: string; palavras: string }[] = [
  { nome: "Mama", palavras: "mama mamário seio" },
  { nome: "Ginecológico", palavras: "colo útero endométrio ovário vulva ginecológica" },
  { nome: "Gastrointestinal alto", palavras: "esôfago estômago gástrico" },
  { nome: "Colorretal", palavras: "cólon reto intestino anal" },
  { nome: "Hepatobiliar e pâncreas", palavras: "fígado hepático vesícula vias biliares pâncreas" },
  { nome: "Pulmão e tórax", palavras: "pulmão pulmonar tórax pleura mesotelioma timo" },
  { nome: "Cabeça e pescoço", palavras: "boca laringe faringe língua garganta" },
  { nome: "Urológico", palavras: "próstata rim renal bexiga testículo pênis" },
  { nome: "Sistema nervoso central", palavras: "cérebro cerebral glioma neuro" },
  { nome: "Pele e melanoma", palavras: "pele melanoma carcinoma basocelular" },
  { nome: "Sarcomas", palavras: "sarcoma osso ósseo partes moles" },
  { nome: "Hematológico", palavras: "linfoma leucemia mieloma sangue" },
  { nome: "Tireoide e endócrinos", palavras: "tireoide adrenal endócrino" },
  { nome: "Neuroendócrinos", palavras: "neuroendócrino carcinoide" },
];

export type Profissional = {
  id: string;
  clinicaId: string;
  especialidadeId: string;
  // especialidades além da principal (a planilha traz médicos com mais de uma)
  outrasEspecialidades?: string[];
  // divisões de tumor que o profissional trata (oncologia): orienta para quem marcar
  tumores?: string[];
  nome: string;
  // foto enviada pela interface: quadrada, reduzida no navegador (data URL WebP)
  foto?: string;
  conselho?: string;
  registro?: string;
  uf?: string;
  rqe?: string;
  horarios: Horario[];
  // dias e turnos como vieram da planilha, quando não dá para converter em horário sem presumir
  horariosTexto?: string;
  idadeMinima?: number;
  procedimentos: string[];
  exames: string[];
  valor?: string;
  atende: Record<string, string>;
  restricoes: Restricao[];
  observacoes: string;
  observacoesInternas?: string;
  // de onde veio o cadastro importado e as divergências encontradas na fonte
  fontes?: Fonte[];
  divergencias?: string[];
  atualizadoEm?: string;
  atualizadoPor?: string;
};

// Item do catálogo de procedimentos da planilha: ajuda a preencher exames, não prova que a clínica faz
export type ItemCatalogo = { id: string; nome: string; codigo: string; categoria: string };

// Sobe quando o formato muda
export const VERSAO = 5;
export type Banco = {
  versao: number;
  organizacoes: Organizacao[];
  clinicas: Clinica[];
  usuarios: Usuario[];
  especialidades: Especialidade[];
  convenios: Convenio[];
  exames: Exame[];
  profissionais: Profissional[];
};

// O que as telas de consulta recebem: os dados de uma clínica
export type DadosClinica = Pick<Banco, "especialidades" | "convenios" | "exames" | "profissionais">;

// Resposta de GET /api/dados: o recorte do banco que o usuário pode ver
export type Visao = {
  revisao: number;
  banco: Banco;
  catalogo: ItemCatalogo[];
  importadoEm: string | null;
  demonstracao: boolean;
};
