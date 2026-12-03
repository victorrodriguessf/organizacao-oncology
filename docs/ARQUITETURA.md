# Arquitetura

## Visão geral

```mermaid
flowchart LR
  U[Navegador] -->|HTML, CSS e JS| V[React + Vite]
  V -->|/api/auth| A[Express: autenticação]
  V -->|/api/dados, /api/operacoes| G[Express: guia]
  A --> C[data/credenciais.json]
  G --> B[data/banco.json]
  X[Planilha XLSX] -->|npm run extract| L[data/library.json]
  L -->|primeira execução| B
  L -->|npm run sincronizar| B
```

Frontend e API usam a mesma origem. Em desenvolvimento, o Express incorpora o middleware do Vite e bloqueia a leitura das pastas de dados (`fs.deny`). Em produção local, `npm start` serve apenas `dist/` e a API.

O modelo de dados por clínica, as regras de atendimento e as telas de guia comercial foram portados de uma aplicação anterior (Next.js), incorporada com autorização do autor. Lá os dados ficavam no `localStorage` do navegador. Aqui a persistência, as permissões e a validação ficam no servidor.

## Componentes

| Arquivo | Responsabilidade |
| --- | --- |
| `server.ts` | Inicialização, middlewares, rotas, Vite e modo demonstração (`GUIDE_DEMO=1`) |
| `auth.ts` | Contas por usuário, hash scrypt, JWT, cookie, sessões, troca/redefinição de senha e limitação de tentativas |
| `api.ts` | Visão filtrada por papel, lista fechada de operações, desfazer, cópia de segurança e restauração |
| `store.ts` | Leitura e gravação de `banco.json` com revisão, trava, backup e renomeação atômica |
| `src/lib/modelo.ts` | Tipos do banco: organizações, clínicas, usuários, especialidades, convênios (com redes), exames e profissionais |
| `src/lib/repositorio.ts` | Operações sobre o banco (salvar, excluir, importar redes) |
| `src/lib/validar.ts` | Validação e normalização de toda entrada vinda do cliente |
| `src/lib/permissoes.ts` | Papéis e o que cada um vê e edita |
| `src/lib/regras.ts` | Busca tolerante, cobertura de convênio, divergências e textos para copiar |
| `src/lib/importar.ts` | Leitura de texto colado ou CSV |
| `src/lib/planilha.ts` | Conversão da `library.json` para o banco e sincronização |
| `src/lib/semente.ts` | Dados fictícios da demonstração |
| `src/store.tsx` | Estado no navegador: visão atual, operações, desfazer, plano da ligação |
| `src/paginas/*` | Telas |
| `src/Formularios.tsx` | Formulários de cadastro |

O código de `src/lib/` roda no servidor e no navegador. O servidor sempre revalida e reexecuta a operação: o cliente nunca envia o banco já alterado.

## Rotas HTTP

| Método | Rota | Acesso | Função |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Público | Verificação simples do processo |
| `POST` | `/api/auth/login` | Público | Autentica e emite o cookie de sessão |
| `GET` | `/api/auth/me` | Sessão | Usuário, expiração e se precisa trocar a senha |
| `POST` | `/api/auth/logout` | Sessão opcional | Invalida a sessão atual |
| `POST` | `/api/auth/senha` | Sessão | Troca a própria senha (exige a atual) |
| `GET` | `/api/dados` | Sessão | Revisão e banco filtrado para o usuário |
| `POST` | `/api/operacoes` | Conforme a operação | Executa uma operação da lista fechada; `comDesfazer` devolve um token |
| `POST` | `/api/operacoes/desfazer` | Quem fez | Volta ao banco anterior se nada mudou depois (token de uso único, 10 min) |
| `POST` | `/api/usuarios/:id/senha` | Administrador | Redefine a senha; a pessoa troca no próximo acesso |
| `GET` | `/api/copia` | Administrador | Baixa o banco sem senhas |
| `POST` | `/api/copia` | Administrador | Restaura uma cópia validada |
| `POST` | `/api/demonstracao/restaurar` | Administrador, só na demonstração | Volta ao ponto zero |

As escritas exigem JSON, a revisão atual e uma origem aceita. Uma tela desatualizada recebe HTTP 409 em vez de sobrescrever mudanças posteriores. Cada operação confere a permissão sobre o registro como está gravado e como vai ficar: mover um profissional para outra clínica exige poder editar as duas. Um Coordenador que tente gravar em outra clínica recebe erro, e nada é gravado.

## Rotas da interface

- `/`: unidades por organização. Central e Recepção com uma unidade só vão direto para ela.
- `/unidades/:clinicaId`: busca rápida (`?q=`, `aba=`, `esp=`).
- `/unidades/:clinicaId/especialidades`, `/convenios`, `/convenios/:convenioId`, `/exames` e `/profissionais/:profissionalId`.
- `/unidades/:clinicaId/importar`: importação de redes (quem edita a clínica).
- Em qualquer tela da unidade, `?exame=<id>` abre o painel lateral do exame.
- `/profissionais`: o mesmo profissional em todas as unidades, agrupado por conselho e registro.
- `/clinicas`: organizações e unidades (Administrador e Comercial).
- `/usuarios`: usuários, senhas, cópia de segurança (Administrador).
- `/login`.

## Autenticação

Cada usuário do banco tem sua conta em `credenciais.json`, com salt e hash scrypt. A chave JWT também fica nesse arquivo. O JWT HS256 vai em cookie `HttpOnly`, `SameSite=Strict`, com validade de oito horas. O identificador do token precisa existir no mapa de sessões em memória. Trocar a senha encerra as outras sessões do usuário. Excluir um usuário remove a credencial dele.

Essa arquitetura funciona em um único processo persistente. Reiniciar o processo invalida todas as sessões. Várias instâncias não compartilham sessões nem contadores de tentativas.

## Modelo de dados

`banco.json` guarda `{ revisao, banco }`. O banco contém:

- **organização** → **clínica** (unidade), com logo, cor, CNPJ e razão social;
- **usuário**: papel e clínicas vinculadas (sem senha);
- por clínica: **especialidades**, **convênios** (com redes e planos), **exames** (preço, preparo, código, redes cobertas) e **profissionais**.

Um profissional que atende em duas unidades tem uma ficha em cada uma. As fichas são ligadas pelo conselho e registro. Os convênios do profissional ficam em `atende[redeId] = { consulta, exame }`.

## Decisões relevantes

- Cada clínica tem seus registros. A planilha é a importação inicial, não a fonte viva.
- A sincronização com a planilha só acrescenta: nunca altera nem apaga o que já existe no banco.
- Horários só entram quando a planilha os informa de forma inequívoca. O texto original fica em `horariosTexto`.
- Convênios listados por profissional na planilha entram como consulta na rede "Geral" do convênio.
- Dados conflitantes da planilha permanecem associados às respectivas fontes (`fontes`).
- As gravações usam arquivo temporário, sincronização, backup e renomeação atômica.
