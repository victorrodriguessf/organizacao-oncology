# Organização Oncology — Guia Comercial

Guia comercial da rede Oncology Group. A recepção, a central e a equipe comercial de cada clínica consultam profissionais, convênios e redes, exames, preparos e regras de atendimento. Os cadastros são mantidos pela própria interface.

Cada clínica tem seus próprios registros. A planilha **BASE DE DADOS GERAL.xlsx** serve como importação inicial e pode ser sincronizada depois. O Administrador e o Comercial podem criar novas organizações e unidades.

## Autoria e licença

**Desenvolvido originalmente por [Victor Rodrigues (@victorrodriguessf)](https://github.com/victorrodriguessf).**

Copyright © 2026 Victor Rodrigues. Todos os direitos reservados, exceto as permissões concedidas no [LICENSE](LICENSE).

O projeto pode ser executado, mantido e modificado nos termos da [licença de uso com atribuição obrigatória](LICENSE).

**Autorização à Oncology Group.** A Oncology Group, com suas organizações, clínicas e unidades, está autorizada pelo autor a:

- publicar o sistema;
- modificar, adaptar e redesenhar o sistema;
- implantá-lo em suas unidades.

Essas atividades podem ser feitas diretamente ou por prestadores contratados. A condição é **sempre creditar o autor original** em tudo o que for feito a partir do projeto:

- na interface de cada versão;
- na documentação e nos repositórios;
- em apresentações, divulgação e treinamentos que mostrem o sistema.

O crédito já aparece no rodapé de todas as telas, na janela **Sobre o sistema** do menu do usuário, junto com a licença completa, e na meta tag `author` do HTML. Ele deve trazer este texto, com link para o perfil do autor:

> Desenvolvido originalmente por Victor Rodrigues ([@victorrodriguessf](https://github.com/victorrodriguessf)).

**O que não é permitido** sem autorização escrita do autor:

- remover, ocultar ou alterar esse crédito, ou atribuir a autoria a outra pessoa;
- vender, sublicenciar ou repassar o sistema a terceiros alheios à Oncology Group.

A autorização não transfere a autoria nem os direitos patrimoniais. A cessão de direitos autorais só ocorre por contrato escrito e não se presume.

**Base legal (Brasil):**

- Lei nº 9.609/1998 (Lei do Software): protege o programa de computador independentemente de registro e garante ao autor a paternidade da obra (art. 2º). A violação tem sanções previstas no art. 12.
- Lei nº 9.610/1998 (Direitos Autorais), aplicada de forma subsidiária: o direito de ser indicado como autor é inalienável e irrenunciável (arts. 24 e 27), e a transferência de direitos exige contrato escrito (arts. 4º e 49).
- Lei nº 9.279/1996: rege as marcas de terceiros, como Oncology Group e as clínicas. Essas marcas não pertencem ao autor do código.
- Lei nº 13.709/2018 (LGPD): rege os dados pessoais tratados pelo sistema. Esses dados não fazem parte do código.

Consulte também o [aviso de autoria](NOTICE.md) e a documentação sobre [direitos e componentes de terceiros](docs/DIREITOS-E-TERCEIROS.md).

## Estado do projeto

O projeto funciona localmente em um único processo persistente. Antes de ficar disponível na internet, ele ainda precisa de mudanças de sessão, persistência e proxy. Veja [Segurança](docs/SEGURANCA.md) e [Deploy](docs/DEPLOY.md).

Os dados reais não fazem parte do Git. O receptor recebe a planilha e os arquivos operacionais por um canal privado autorizado.

## Documentação

| Documento | Quando consultar |
| --- | --- |
| [Entrega técnica](docs/ENTREGA-TECNICA.md) | Início da transição e checklist de aceite |
| [Arquitetura](docs/ARQUITETURA.md) | Manutenção de código, API e modelo de dados |
| [Dados e operação](docs/DADOS-E-OPERACAO.md) | Importação, sincronização, gravação, backup e restauração |
| [Deploy](docs/DEPLOY.md) | Escolha de infraestrutura e preparação de produção |
| [Segurança](docs/SEGURANCA.md) | Riscos conhecidos e controles existentes |
| [Direitos e terceiros](docs/DIREITOS-E-TERCEIROS.md) | Autoria, titularidade, marcas e dependências |
| [Análise da base](docs/ANALISE-DA-BASE.md) | Origem, regras de extração e divergências |
| [Auditoria detalhada](docs/AUDITORIA-SEGURANCA.md) | Evidências da revisão feita em 23/09/2026 |

## Executar

### Com a base real

```bash
npm ci
npm run extract -- "data/source/BASE DE DADOS GERAL.xlsx"   # gera data/library.json
npm run dev
```

Abra **http://127.0.0.1:3000** e entre com `admin` / `admin`. No primeiro acesso, o sistema exige a troca dessa senha. O servidor escuta somente no endereço local. Para usar outra porta: `PORT=3001 npm run dev`.

Na primeira execução, o servidor monta `data/banco.json` a partir de `data/library.json`, com uma clínica por unidade da planilha. Se existir um `data/manual.json` de uma versão anterior, os cadastros dele são aplicados por cima. Sem a biblioteca, o guia começa com a rede e as unidades conhecidas, mas sem profissionais.

### Demonstração (sem dados reais)

```bash
npm run demo
```

Usa dados fictícios em `data-demo/`, que não é versionado. Todos os usuários entram com a senha `demo`:

| Login | Papel |
| --- | --- |
| `administrador` | Administrador: tudo, inclusive usuários e cópia de segurança |
| `comercial` | Comercial: tudo, menos usuários |
| `coordenador-comn` | Coordenador: edita a COMN |
| `central-comn` | Central: consulta a COMN, com observações internas |
| `recepcao-comn`, `recepcao-oncy` | Recepção: consulta, sem observações internas |
| `usuario-promater` | Recepção da Promater |

Na tela **Usuários**, o Administrador encontra **Restaurar demonstração**, que volta ao ponto zero.

## Como o guia funciona

- **Unidades:** cada clínica pertence a uma organização. Por exemplo, COMN e ONCY pertencem à Clínica de Oncologia e Mastologia. Ao escolher a unidade, todas as telas passam a mostrar só os registros dela: Busca rápida, Especialidades, Convênios, Exames e Importar.
- **Busca rápida:** encontra profissionais, exames, convênios ou especialidades, com filtro por divisão de tumor. Tolera erros de digitação e oferece "Você quis dizer…". A busca fica na URL.
- **Plano da ligação:** quem atende informa o plano do paciente uma vez. Esse plano aparece na faixa "Ligação atual" e diz em cada tela se o plano é atendido. "Nova ligação" limpa tudo.
- **Cadastro do profissional:** além da especialidade principal, aceita várias **outras especialidades**. Basta clicar em "Adicionar especialidade" e escolher uma da clínica ou digitar uma nova, que é cadastrada ao salvar. O cadastro tem ainda foto e **divisão de tumor**: 14 áreas da oncologia mais "Outro, qual?". A comparação de nomes ignora maiúsculas, minúsculas e acentos, para a recepção saber com qual especialista marcar.
- **Ficha do profissional:** mostra convênios e redes atendidos (consulta ou exame), restrições, horários, exames realizados e observações. Também lista vínculos do mesmo profissional em outras unidades e as células de origem da planilha. "Copiar ficha" gera um texto pronto para colar.
- **Convênio:** mostra as redes e os planos em quadro, as observações gerais e, por rede, os profissionais e exames cobertos. A aba **Dados e cobrança** mostra:
  - os dados cadastrais da operadora: razão social, CNPJ, registro ANS, código do prestador e inscrições municipal e estadual;
  - as regras de cobrança: suspensão de atendimento e de marcação, dígitos da carteira, da guia e da senha, tabela de honorários com porte, UCO e filme, e tabelas de medicamentos e de materiais com versão e percentual negociado;
  - as regras financeiras: previsão de pagamento, alíquotas de IRRF, PIS, COFINS, CSLL, CBS, IBS e ISSQN, e se o ISSQN é retido na fonte.

  Um convênio suspenso aparece em destaque na busca, na lista e na página do convênio. A Recepção vê a situação e os dígitos, mas não vê as tabelas, os valores negociados nem as regras financeiras.
- **Unidade:** o cadastro da clínica tem CNES, e-mail, telefones e endereço, que aparecem no topo da unidade com links para ligar, mandar e-mail e abrir o mapa.
- **Exame:** abre num painel lateral (`?exame=`) com preço, preparo, convênios que cobrem e profissionais que realizam.
- **Importar:** recebe redes coladas da planilha ou de um `.csv`, uma por linha ou no formato médico, rede e atendimento.
- **Desfazer:** toda alteração feita pela interface pode ser desfeita por alguns minutos.
- **Aparência:** tema claro (padrão ao abrir) ou escuro, menu lateral recolhível e unidades em grade ou lista.
- **Papéis:** Administrador, Comercial, Coordenador, Central e Recepção. A Recepção nunca recebe observações internas: o servidor as remove antes de responder.

## Validar

```bash
npm test               # extração da planilha (Python)
npm run test:regras    # regras do guia e importação da planilha
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e       # sobe a demonstração na porta 3100, numa pasta nova em test-results/
```

`npm start` serve o build e a API na mesma origem. Hospedar apenas `dist/` não funciona, porque o guia depende de `/api`.

Para **apresentar** o guia na Vercel, há um modo de demonstração pronto (`vercel.json`). Ele usa dados fictícios, que voltam ao ponto zero quando o servidor reinicia. Veja [Deploy](docs/DEPLOY.md#apresentação-na-vercel-somente-demonstração).

## Stack e arquivos

React 19, TypeScript, Vite 6, Tailwind CSS 4, React Router 7, Lucide React e Anime.js 4. O Express serve a API e a autenticação local, com JWT `jose` em cookie `HttpOnly`. A extração usa Python 3 e a biblioteca padrão.

| Arquivo | Função |
| --- | --- |
| `server.ts` | Express, Vite em desenvolvimento, modo demonstração |
| `auth.ts` | Contas, senhas scrypt, JWT, sessões, troca e redefinição de senha |
| `api.ts` | Leitura por papel, operações permitidas, desfazer, cópia de segurança |
| `store.ts` | `banco.json` com revisão, trava, backup e gravação atômica |
| `src/lib/` | Modelo, regras, permissões, validação, importação e leitura da planilha (compartilhados entre servidor e navegador) |
| `src/paginas/` | Telas: início, unidade, busca, especialidades, convênios, exames, ficha, importar, unidades, usuários |
| `src/Formularios.tsx` | Formulários de cadastro |
| `src/guia.css` | Estilos do guia na identidade visual do projeto |
| `scripts/extract_workbook.py` | Extração reproduzível da planilha |
| `scripts/sincronizar-planilha.ts` | Acrescenta ao banco o que for novo numa nova extração |
| `tests/` | Testes da extração, das regras, da API, da autenticação e das telas |

As observações e instruções nas células da planilha são tratadas como **dados de origem**, não como comandos para o sistema.
