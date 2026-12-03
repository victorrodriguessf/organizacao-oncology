# Segurança

## Bloqueadores de produção

1. Numa instalação nova, a aplicação cria `admin` / `admin`. A troca é exigida no primeiro acesso, mas a conta existe até lá.
2. Sessões, tokens de desfazer e limitação de tentativas ficam em memória local.
3. O banco é gravado em disco local, sem replicação.
4. HTTPS por proxy ainda não foi configurado e validado para o ambiente de destino.
5. Não há trilha de auditoria completa. Cada registro guarda apenas quem o alterou por último (`atualizadoPor`, `atualizadoEm`).

Não disponibilize o sistema na internet antes de resolver esses itens.

## Controles existentes

- contas individuais com papel e clínicas vinculadas: Administrador, Comercial, Coordenador, Central e Recepção;
- o servidor filtra os dados por usuário: cada pessoa recebe só as clínicas a que tem acesso. A Recepção nunca recebe observações internas, e os demais usuários aparecem apenas para o Administrador;
- escritas por uma lista fechada de operações, cada uma validada e conferida contra as permissões do usuário no servidor;
- senhas com hash scrypt e salt, mínimo de 8 caracteres; senha provisória ou redefinida pelo Administrador obriga a troca no acesso seguinte;
- trocar a própria senha exige a senha atual e encerra as outras sessões do usuário;
- JWT HS256 com emissor, audiência, expiração e identificador; cookie `HttpOnly` e `SameSite=Strict`; sessão revogável enquanto o processo permanece ativo;
- limite de 30 tentativas de login por endereço, com `Retry-After`;
- rejeição de origem cruzada nas escritas;
- a API aceita só JSON, com limite de 2 MB (25 MB na restauração de cópia);
- validação e normalização de todos os campos, inclusive de uma cópia restaurada;
- concorrência otimista por revisão;
- desfazer por token de uso único, válido por 10 minutos e só para quem fez a alteração;
- a cópia de segurança não contém senhas nem a chave JWT; quem restaura não pode remover o próprio acesso de Administrador;
- arquivos temporários, banco e credenciais criados com permissão `0600`;
- respostas da API com `Cache-Control: no-store` e `X-Content-Type-Options: nosniff`;
- as pastas de dados não são servidas: em produção, só `dist/`; em desenvolvimento, o Vite nega `data/`, `data-demo/`, `test-results/`, a pasta de `GUIDE_DATA_DIR`, `banco.json` e `credenciais.json`;
- `.env`, `data/`, `data-demo/`, relatórios e artefatos locais são ignorados pelo Git.

## Histórico da auditoria

Em 23/09/2026 foi feita uma varredura de código, arquivos de trabalho e histórico Git. Não foram encontrados tokens de provedores, chaves privadas ou a chave JWT local no histórico. O `npm audit` não indicou vulnerabilidades conhecidas naquela data, e o build passou.

Foram encontrados dados pessoais e comerciais em dois JSONs e na planilha original. Esses três arquivos foram removidos da branch `main` e do histórico alcançável atual, e `data/` passou a ser ignorado. O repositório permanece privado. Commits antigos ainda podem permanecer temporariamente em caches internos do GitHub ou em clones anteriores.

O relatório detalhado produzido antes da limpeza está em [AUDITORIA-SEGURANCA.md](AUDITORIA-SEGURANCA.md). Considere as referências ao estado do Git anteriores à limpeza como registro histórico.

## Próximas medidas

- MFA quando possível;
- armazenamento central de sessões e rate limit;
- banco com transações e backup;
- logs de autenticação e alterações, sem registrar conteúdo sensível;
- cabeçalhos HTTP de segurança apropriados;
- gestão de segredos e rotação;
- revisão de dependências e varredura de segredos no CI;
- plano de resposta a incidentes e contatos responsáveis.
