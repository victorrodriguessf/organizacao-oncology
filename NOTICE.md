# Aviso de autoria

**Organização Oncology** foi concebida, projetada e desenvolvida originalmente por:

**Victor Rodrigues** — GitHub: [@victorrodriguessf](https://github.com/victorrodriguessf)

Copyright © 2026 Victor Rodrigues.

O software pode ser mantido e modificado nos termos do arquivo [LICENSE](LICENSE). Toda versão, continuação ou derivação deve preservar o crédito de autoria original.

A **Oncology Group** está expressamente autorizada a publicar, modificar, adaptar e implantar o software em suas unidades (item 4 do [LICENSE](LICENSE)). A condição é creditar o autor original em tudo o que fizer a partir dele: na interface, na documentação, nos repositórios e nos materiais de apresentação, divulgação ou treinamento. O texto do crédito é:

> Desenvolvido originalmente por Victor Rodrigues (@victorrodriguessf).

Este aviso refere-se ao código, à documentação e aos elementos originais do software. Dados, planilhas, marcas, nomes e logotipos pertencem aos seus respectivos titulares e não são abrangidos por este aviso.

## Alterações relevantes e seus autores

Em atendimento ao item 3(e) do [LICENSE](LICENSE), as alterações abaixo estão identificadas separadamente. Elas **não** são de autoria de Victor Rodrigues.

### Funcionalidades de guia comercial

Incorporadas a partir de código de terceiro, com autorização do respectivo autor, que dispensou a menção ao seu nome. Foram adaptadas à stack, ao servidor e à identidade visual deste projeto:

- modelo de dados por clínica (organizações, clínicas, especialidades, convênios com redes e planos, exames e profissionais) e regras de atendimento (`src/lib/modelo.ts`, `src/lib/regras.ts`, `src/lib/repositorio.ts`, `src/lib/validar.ts`);
- papéis Administrador, Comercial, Coordenador, Central e Recepção, com observações internas ocultas para a Recepção (`src/lib/permissoes.ts`);
- busca tolerante a erros com "Você quis dizer", abas de resultado e busca na URL;
- plano do paciente na faixa "Ligação atual" e "Nova ligação";
- quadro de redes por convênio, observações gerais, corpo clínico e exames por rede;
- painel lateral do exame com preparo, cobertura e profissionais;
- ficha do profissional com checadores de convênio, restrições, divergências e "Copiar ficha";
- desfazer alterações;
- importação de redes coladas ou por CSV (`src/lib/importar.ts`);
- cópia de segurança e restauração;
- gestão de organizações, unidades e usuários;
- logos em WebP (`public/logos/*.webp`) e os dados fictícios da demonstração (`src/lib/semente.ts`);
- testes de regras (`tests/regras.check.mjs`, adaptados do original).

### Integração nesta base

A adaptação foi feita sob a direção de Victor Rodrigues, com auxílio do Claude (Anthropic). Ela inclui a persistência no servidor (`store.ts`, `api.ts`), as contas individuais (`auth.ts`), a conversão e sincronização da planilha (`src/lib/planilha.ts`, `scripts/sincronizar-planilha.ts`), o modo de demonstração e as telas reescritas em React Router com o CSS deste projeto (`src/paginas/`, `src/guia.css`).

### Redesenho visual e novas funções (dezembro de 2026)

Esta etapa foi feita sob a direção de Victor Rodrigues, com auxílio do Claude (Anthropic). Ela inclui:

- nova identidade visual com tema claro e escuro (`src/tema.tsx`, `src/styles.css`, `src/guia.css`, `src/login.css`);
- menu lateral recolhível;
- unidades em grade ou lista;
- foto do profissional;
- campo "Divisão de tumor" com "Outro, qual?" e filtro na busca;
- várias especialidades secundárias por profissional;
- renomeação para "Guia Comercial";
- modo de apresentação na Vercel (`app.ts`, `vercel/`, `scripts/vercel-build.mjs`, `vercel.json`);
- dados cadastrais, regras de cobrança (honorários, medicamentos e materiais) e regras financeiras do convênio, com aviso de suspensão;
- CNES, contatos e endereço da clínica;
- janela "Sobre o sistema", com o crédito ao autor original e a licença completa, e a meta tag `author` no HTML.
