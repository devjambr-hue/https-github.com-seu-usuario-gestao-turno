# Estado — 2026-11-29 — acesso particular

## O que mudou

Antes, um e-mail fora de `@gestao-turno.local` só entrava se a pessoa pedisse
acesso e o root aprovasse. A tela `/acessos` não tinha como adicionar um
endereço diretamente, e o papel era sempre `usuario`.

Agora o root adiciona e remove e-mails na própria `/acessos` e escolhe o papel
no momento: **usuário** ou **gestor**. Root não é concedido por esta tela: é um
e-mail único, lido do banco. A liberação continua gravada em
`public.emails_liberados`; a porta de entrada consulta o papel gravado e aplica
as permissões correspondentes. Remover a linha revoga o acesso na próxima
validação (recarregar a página ou entrar novamente).

## Regras de negócio

- E-mails do domínio padrão continuam seguindo `shared/permissions.ts`; os
  gestores ali cadastrados não precisam de liberação extra. O root vem da RPC
  `james_root_email()` e pode estar fora do domínio.
- Um e-mail liberado fora do domínio entra informando o próprio endereço na
  porta de entrada — não há senha nem OAuth nesta etapa.
- O papel vem do banco (`emails_liberados.papel`) e também fica em
  `smart-inventory-identidade-papel` no navegador para preservar a sessão entre
  recarregamentos. A cada carga, a liberação é revalidada; se a linha desaparecer,
  a identidade é apagada e a porta de entrada volta a aparecer.
- **A liberação autoriza o endereço declarado, não prova posse da caixa.** Sem
  Auth, digitar um e-mail liberado é suficiente para assumir o papel escolhido.
  Isso é uma limitação conhecida, não um mecanismo de autenticação.

## RPCs e migrations

A tabela não aceita `INSERT`/`DELETE` do cliente e uma linha fora do domínio
também não passa no `SELECT` do RLS. Por isso a escrita e a consulta de papel
passam por funções `SECURITY DEFINER`:

| RPC | Uso |
|---|---|
| `james_adicionar_email` | adiciona/atualiza e-mail como usuário ou gestor (recusa root) |
| `james_remover_email` | remove a liberação |
| `james_listar_emails_liberados` | lista e-mails, papéis e quem liberou |
| `james_papel_liberado` | devolve o papel de um e-mail na porta de entrada |

Migrations aplicadas no projeto Supabase pessoal `memwdkhzghbzzymnabsc`:

- `20261129160001_acesso_particular.sql` — aplicada como `acesso_particular`:
  coluna `papel` e as quatro RPCs. O `check` foi depois endurecido para apenas
  `('gestor','usuario')` pela migration de root único.
- `20261129160002_logs_email_liberado.sql` — aplicada como
  `logs_email_liberado` e depois corrigida como `logs_email_liberado_v2`:
  policies de INSERT/SELECT em `logs_usuarios` aceitam também e-mails liberados.
  A primeira versão usava subconsulta direta em `emails_liberados`, que sofria
  RLS e devolvia 401; a versão final chama `james_papel_liberado(email)`.
- `20261129160003_root_unico.sql` — aplicada como `root_unico`: tabela
  `config_root`, RPC `james_root_email()`, bloqueio de root na RPC de adição e
  policies de log estendidas ao e-mail root. Detalhes no documento específico.

## Verificação

- `npm test` ✅ (47 testes) · `npm run check` ✅ · `npm run build` ✅.
- E2E local: root adicionou `teste.particular@exemplo.com` como gestor; a lista
  mostrou o e-mail; login externo entrou como **Gestor principal**, com
  `smart-inventory-identidade-papel = gestor`; remoção pela UI esvaziou a lista
  e o banco (`emails_liberados` com 0 linhas).
- Log externo: `POST /rest/v1/logs_usuarios` retornou **201**, a linha apareceu
  em `/logs` e a aba nova não registrou erro de console. A correção da policy
  foi confirmada por inserção direta com a chave anon.
- E2E em produção: login com `owner@gestao-turno.local`, `/acessos` carregou o
  formulário, a lista de liberados (vazia) e as solicitações do banco, sem erros
  no console.
- O e-mail e os logs de teste foram removidos ao final; nenhum dado de teste
  ficou no projeto Supabase.

## Backup

Branch `backup/pre-acesso-particular-2026-11-29` em `d56bde8`, criada antes de
qualquer alteração desta feature.

## Publicação

- Código + migrations: **`17995fd`** — `feat: adiciona acesso particular com papel escolhido`.
- Deploy Netlify: **`6b0c5d82143d24a5ecec8a1b`** — https://james-gestao-turno.netlify.app
- Bundle ativo: **`index-BxV8hy21.js`** — conferido no HTML de produção.
- GitHub: `origin/main` contém `17995fd` (código), `9b9f234` (documentação) e
  `db765fd` (registro dos IDs de publicação).

## Pendências que não dependem deste repositório

- OAuth/Supabase Auth real continua bloqueado: faltam `VITE_OAUTH_PORTAL_URL`,
  `VITE_APP_ID`, um projeto Supabase aprovado pela empresa e a política externa.
  Até lá, a identidade é auto-declarada e o RLS reduz exposição, mas **não
  autentica ninguém**.
- A conta Netlify usada no deploy ainda está registrada com um e-mail
  corporativo fora do repositório; a troca depende da conta externa.
