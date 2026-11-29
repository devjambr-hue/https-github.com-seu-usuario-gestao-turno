# Estado — 2026-11-29 — root único

## O que mudou

O papel `root` deixou de ser um e-mail previsto no código e passou a ser um
único endereço lido do banco. A tela `/acessos` e a RPC
`james_adicionar_email` só concedem `usuario` ou `gestor`: nenhuma das duas
rotas consegue criar outro root.

O endereço root não está no repositório nem no bundle público. Ele vive em
`public.config_root` (linha `principal`) e é lido pela RPC
`james_root_email()`, declarada como `SECURITY DEFINER` porque a tabela não tem
política para `anon`. Um banco novo criado somente pelas migrations começa sem
root: o valor precisa ser gravado diretamente no Supabase, fora do Git.

## Regras de negócio

- Root é o e-mail configurado no banco, inclusive fora de `@gestao-turno.local`.
- Qualquer outro e-mail aceito entra como `gestor` ou `usuario`, nunca como
  root. `owner@gestao-turno.local` agora é gestor e não abre mais `/acessos`.
- Sem banco (ou sem a RPC) não existe root: `configPadrao().rootEmails` começa
  vazio e `emailPermitido` aceita o e-mail root explícito fora do domínio.
- Enquanto a RPC não responde, `configCarregando` bloqueia a porta de entrada e
  adia a revalidação da identidade antiga. Não há cache do e-mail root no
  `localStorage`: o cliente não pode inventar um root temporário.

## Banco

Migration `supabase/migrations/20261129160003_root_unico.sql`, aplicada em
`memwdkhzghbzzymnabsc` como `root_unico`:

- cria `public.config_root`, com RLS e sem acesso direto para `anon`;
- cria `public.james_root_email()`;
- troca `emails_liberados_papel_check` para `('gestor','usuario')`;
- atualiza `james_adicionar_email` para recusar `root`;
- estende as policies de INSERT/SELECT de `logs_usuarios` ao e-mail root.

Conferência no banco: `james_adicionar_email(..., 'root', ...)` devolveu
`{"ok":false,"erro":"Root é fixo e não pode ser liberado por esta tela."}` e
`james_root_email()` devolveu o endereço configurado.

## Código

- `shared/permissions.ts`: sem `ROOT_PADRAO`; root só pela lista carregada do
  banco.
- `client/src/lib/rootEmail.ts`: RPC `james_root_email()`, sem cache local.
- `client/src/contexts/AccessContext.tsx`: config assíncrona com
  `configCarregando` e revalidação da identidade.
- `client/src/components/AccessGate.tsx`: entrada bloqueada até a config
  carregar.
- `client/src/pages/Acessos.tsx` e `client/src/lib/acessoParticular.ts`:
  `PapelLiberavel = Exclude<Papel, "root">`, seletor só com usuário/gestor.

## Verificação

- `npm test` ✅ (47 testes) · `npm run check` ✅ · `npm run build` ✅.
- Busca pelo endereço root configurado no bundle e no `git grep`: ausente nos
  dois. O endereço não aparece em nenhum arquivo versionado.
- E2E local: login com o e-mail root entrou como **Root / Programador**;
  `/acessos` abriu com apenas `Usuário`/`Gestor` no seletor; `/logs` exibiu o
  login root sem erro de console; `smart-inventory-root-email` não é gravado.
- E2E local: `owner@gestao-turno.local` entrou como **Gestor principal** e
  `/acessos` devolveu `PERMISSÃO INSUFICIENTE`.

## Publicação

- Commit de código/migration: `f3d638a`.
- Deploy Netlify: `6b0c65a3a9cf746306bbb6f5` (produção), bundle
  `assets/index-Dy9Bl0VE.js` conferido em
  https://james-gestao-turno.netlify.app.
- O push para o GitHub é feito separadamente, com PAT digitado no comando; o
  token não fica salvo no repositório.

## Limitação conhecida

Não há OAuth nem Supabase Auth: faltam `VITE_OAUTH_PORTAL_URL`, `VITE_APP_ID`,
um projeto Supabase aprovado pela empresa e a política externa correspondente.
Sem isso, a identidade continua auto-declarada na tela de entrada. As policies
de RLS reduzem a exposição dos dados, mas não autenticam a pessoa. Para impedir
a falsificação de identidade é preciso concluir essa integração.
