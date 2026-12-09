# Deploy

## Situação atual

O projeto está pronto para execução local em um único processo persistente. Ele **não deve ser importado diretamente na Vercel como se fosse apenas um site Vite**, pois depende de API, escrita durável em arquivos e estado de sessão em memória.

O build de frontend é produzido por:

```bash
npm run build
```

A produção local é iniciada por:

```bash
npm start
```

## Por que a Vercel exige adaptação

- `data/banco.json` é alterado em tempo de execução;
- `data/credenciais.json` é criado e alterado em tempo de execução (senhas novas, trocas e redefinições);
- sessões, tokens de desfazer e limites de login vivem em `Map` no processo;
- a trava de escrita depende de um único disco;
- `express.static(dist)` não é a estratégia de assets da integração Express da Vercel;
- o comportamento de HTTPS depende da configuração correta do proxy.

Em ambiente serverless, instâncias podem iniciar, encerrar e executar em paralelo. Arquivos do pacote não são um banco de dados durável e memória local não é compartilhada.

## Apresentação na Vercel (somente demonstração)

Há um modo pronto para **apresentar** o sistema na Vercel, com dados fictícios e senha `demo` para todos os usuários. Ele não serve para uso real.

| Arquivo | Função |
| --- | --- |
| `app.ts` | Monta a API e a autenticação sem ligar o servidor (usado pelo `server.ts` e pela Vercel) |
| `vercel/funcao.ts` | Função da Vercel: demonstração em `/tmp`, sessões sem estado, atrás de proxy HTTPS |
| `scripts/vercel-build.mjs` | Gera `.vercel/output` (Build Output API v3): telas, função num arquivo só e rotas |
| `vercel.json` | Diz à Vercel para usar esse build |

Passo a passo:

1. Importe o repositório na Vercel (**Add New… → Project**). A configuração vem do `vercel.json`; não mude o preset nem os comandos.
2. Em **Settings → Environment Variables**, crie `GUIDE_JWT_SECRET` com 128 caracteres hexadecimais. Para gerar a chave: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`.
3. Faça o deploy. Para conferir o build localmente: `node scripts/vercel-build.mjs`.

Limitações conhecidas:

- cada instância grava no próprio `/tmp`;
- quando uma instância nova acorda, os dados voltam ao ponto zero;
- se a Vercel abrir mais de uma instância ao mesmo tempo, uma alteração pode não aparecer na outra, ou o salvamento pode acusar conflito;
- o login continua valendo entre instâncias, porque usa a mesma chave;
- sair apaga o cookie, mas não revoga o token até ele expirar (8 horas).

## Caminhos de implantação

### Servidor persistente

É a menor mudança técnica. Use VM, container ou plataforma que ofereça processo Node persistente e volume durável. Ainda será necessário:

- trocar a senha inicial `admin` / `admin` antes de expor o endereço (o sistema já exige a troca no primeiro acesso);
- configurar proxy HTTPS e cookies seguros;
- restringir acesso à aplicação e aos backups;
- automatizar backup e monitoramento;
- garantir que somente uma instância grave nos arquivos, ou migrar a persistência;
- definir reinício, logs e atualização sem perda de dados.

### Vercel

Exige refatoração antes do deploy:

1. mover `library.json` para armazenamento privado ou empacotá-lo apenas como fonte de leitura autorizada;
2. mover `banco.json` e `credenciais.json` para banco transacional;
3. trocar sessões em memória por autenticação compatível com múltiplas instâncias;
4. mover limitação de tentativas para armazenamento compartilhado;
5. separar/exportar o Express no formato suportado;
6. configurar build e roteamento do frontend;
7. configurar segredos no ambiente da Vercel;
8. validar cookies, origem, IP do cliente e HTTPS atrás do proxy;
9. executar testes de concorrência, reinício e persistência.

Possíveis categorias de serviço são banco PostgreSQL gerenciado, provedor de identidade e armazenamento privado de objetos. A escolha deve considerar LGPD, região, contrato, backup, acesso e custo.

## Variáveis atuais

| Variável | Padrão | Uso |
| --- | --- | --- |
| `PORT` | `3000` | Porta HTTP |
| `GUIDE_DATA_DIR` | `<raiz>/data` (`<raiz>/data-demo` na demonstração) | Diretório de `banco.json`, `credenciais.json`, backup e trava |
| `GUIDE_LIBRARY` | `<raiz>/data/library.json` | Planilha extraída usada na primeira execução e na sincronização |
| `GUIDE_DEMO` | — | `1` liga a demonstração com dados fictícios (`npm run demo`) |

| `GUIDE_JWT_SECRET` | — | Só na Vercel (`vercel/funcao.ts`): chave fixa das sessões, em hexadecimal |

Fora da Vercel, não há suporte atual a usuário, senha ou segredo JWT via variável de ambiente.

## Checklist antes de produção

- [ ] Remover credencial padrão e implementar provisionamento seguro.
- [ ] Definir armazenamento persistente e testar restauração.
- [ ] Garantir sessões e rate limit entre instâncias.
- [ ] Configurar HTTPS, `trust proxy` e cookie `Secure` corretamente.
- [ ] Criar uma conta por pessoa, com o menor papel necessário, e remover contas sem uso.
- [ ] Definir logs sem dados pessoais ou segredos.
- [ ] Implementar monitoramento e alertas.
- [ ] Rever proteção de dados e contratos dos fornecedores.
- [ ] Executar `npm test`, `npm run test:regras`, `npm run lint`, `npm run build` e `npm run test:e2e`.
- [ ] Fazer teste de aceite com dados não produtivos.
