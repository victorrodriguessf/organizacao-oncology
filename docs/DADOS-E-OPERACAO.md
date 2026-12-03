# Dados e operação

## Arquivos locais

Os diretórios `data/` e `data-demo/` são ignorados pelo Git.

| Arquivo | Conteúdo | Pode ser regenerado? | Backup |
| --- | --- | --- | --- |
| `data/source/BASE DE DADOS GERAL.xlsx` | Fonte original | Não | Obrigatório |
| `data/workbook.json` | Representação quase integral das células | Sim, pela planilha | Recomendado |
| `data/library.json` | Biblioteca normalizada da planilha | Sim, pela planilha | Recomendado |
| `data/banco.json` | O guia: clínicas, usuários, convênios, exames e profissionais | Não | Obrigatório |
| `data/banco.backup.json` | Versão anterior de `banco.json` | Parcialmente | Obrigatório junto do atual |
| `data/credenciais.json` | Chave JWT, salt e hash das senhas | Deve ser substituído | Não transferir; gerar novo |
| `data/manual.json`, `data/auth.json` | Arquivos da versão anterior | Lidos só na primeira execução | Manter até conferir a migração |

Esses arquivos podem conter dados pessoais, profissionais e comerciais. A autorização de acesso aos dados é independente da autorização para acessar o código.

## Primeira execução e migração

Se `data/banco.json` não existe, o servidor o monta assim:

1. lê `data/library.json` e cria uma clínica por unidade da planilha, com especialidades, convênios, exames e profissionais;
2. se houver `data/manual.json` da versão anterior, aplica por cima dele os profissionais, exames e unidades cadastrados na interface;
3. sem `library.json`, começa só com a rede, as unidades conhecidas e o usuário `admin`.

As credenciais seguem o mesmo princípio. Se houver `data/auth.json` da versão anterior, a senha e a chave do `admin` são aproveitadas. Caso contrário, `admin` / `admin` é criado e o sistema exige a troca no primeiro acesso.

Regras da conversão:

- os convênios que a planilha lista por profissional entram como **consulta** na rede **"Geral"** do convênio; ajuste as redes reais na tela do convênio ou em **Importar**;
- horários só entram em `horarios` quando a planilha traz dia e faixa sem ambiguidade (`Seg 08:00-12:00`). Expressões como "quinzenal" ou "a combinar" ficam apenas no texto original (`horariosTexto`), que a ficha mostra como "Como consta na planilha". O sistema nunca adivinha horário;
- as células de origem de cada profissional ficam em `fontes`.

## Sincronizar com uma nova planilha

```bash
npm run extract -- "data/source/BASE DE DADOS GERAL.xlsx"
npm run sincronizar              # mostra o que entraria, não grava
npm run sincronizar -- --aplicar # grava; a versão anterior fica em banco.backup.json
```

A sincronização **só acrescenta**: unidades, especialidades, convênios, profissionais e exames que o banco ainda não tem. O que já existe, inclusive o que foi editado pela interface, nunca é alterado nem apagado. Mudanças da planilha em registros existentes precisam ser feitas pela interface. O comando pode rodar com o servidor ligado: o servidor percebe a mudança no arquivo e relê o banco.

Antes de sincronizar, faça backup de `data/`. Depois, confira as contagens exibidas e execute `npm test`.

## Importar redes pela interface

Em **Importar**, dentro da unidade, quem edita a clínica pode colar trechos da planilha ou enviar um `.csv` de até 2 MB:

- **Redes do convênio**: uma rede por linha (`Ouro`, `Prata`…);
- **Redes por médico**: médico, rede e atendimento (consulta, exame ou ambos).

A prévia mostra o que será criado e o que será ignorado antes de gravar. Toda importação pode ser desfeita em seguida.

## Gravação

`banco.json` guarda `{ versao, revisao, banco }`. Cada operação informa a revisão que o cliente leu. Se outra pessoa gravou antes, a resposta é HTTP 409, e a tela pede para recarregar.

Durante uma gravação, o sistema:

1. cria a trava `data/.banco.lock/`;
2. relê o arquivo, confere a revisão e executa a operação;
3. escreve um arquivo temporário com permissão `0600`;
4. copia o arquivo anterior para `banco.backup.json`;
5. renomeia o temporário para `banco.json`;
6. remove temporário e trava.

A trava é local ao sistema de arquivos. Ela não coordena duas máquinas ou instâncias com discos diferentes.

## Cópia de segurança e restauração

Na tela **Usuários**, o Administrador pode:

- **Baixar cópia**: o banco inteiro em JSON, **sem senhas** nem chave JWT;
- **Restaurar cópia**: o servidor valida o arquivo inteiro antes de gravar. Ele recusa uma cópia em que o próprio Administrador perderia o acesso.

Depois de uma restauração, os usuários que já existiam mantêm as suas senhas. Usuários que só existem na cópia, como numa restauração em outra instalação, ficam sem senha: o Administrador precisa redefini-la em **Usuários → Senha**.

Frequência mínima sugerida para o backup de `data/`:

- antes e depois de cada importação ou sincronização;
- depois de alterações administrativas relevantes;
- automaticamente todos os dias em ambiente de produção.

O backup deve ser criptografado, ter acesso restrito e política de retenção definida pelo responsável pelos dados. Teste a restauração periodicamente.

Para restaurar pelo disco:

1. pare o processo;
2. preserve uma cópia do diretório atual;
3. recoloque `banco.json` (e `credenciais.json`, se for a mesma instalação);
4. remova apenas uma trava comprovadamente órfã em `data/.banco.lock/`;
5. inicie o servidor e confira a revisão e os registros.

## Demonstração

`npm run demo` usa `data-demo/` (ou `GUIDE_DATA_DIR`) com dados fictícios e a senha `demo` para todos os usuários. Ela nunca lê nem grava `data/`.

## Segredos

Nunca enviar ao Git, chat, e-mail comum ou documentação:

- `data/credenciais.json` ou `data/auth.json`;
- cookies ou JWTs;
- variáveis de ambiente reais;
- tokens do GitHub, Vercel, banco ou DNS;
- backups não criptografados.

Na troca de responsável, gere novas credenciais e revogue as anteriores. A posse de uma cópia do repositório não deve implicar acesso permanente à produção.

## Retenção e privacidade

A base já foi identificada como contendo CPF, data de nascimento, dados de profissionais, funcionários e negociações. Antes de produção, o controlador dos dados deve definir finalidade, base legal, perfis de acesso, retenção, descarte, resposta a incidentes e atendimento aos titulares conforme a LGPD. O código atual não implementa essas decisões organizacionais.
