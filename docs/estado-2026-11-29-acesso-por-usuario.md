# Estado — 2026-11-29 — acesso por usuário

## O que mudou

Ao liberar um e-mail em `/acessos`, o root agora cria também uma configuração
de acesso própria para aquele endereço. Ela fica em `public.acessos_config`, com
chave igual ao e-mail normalizado. Nenhuma célula da matriz é compartilhada com
a config global ou com outro e-mail: personalizar um acesso não reflete nos
demais.

A tela `/acessos` passou a ter **Personalizar** para cada e-mail liberado. O
root escolhe quais perfis aquele acesso pode assumir e edita, por rota, os
sinalizadores **ver no menu** e **abrir tela**. Cada pessoa vê o próprio acesso
em **Meu acesso** (`/meu-acesso`), somente leitura, com os perfis que o root
liberou.

O endereço root continua fora do repositório, do bundle e desta documentação:
ele vive apenas em `public.config_root`, lido pela RPC `james_root_email()`.

## Regras de negócio

- O gatilho é a liberação do e-mail, tanto pela adição direta na `/acessos`
  quanto pela aprovação de solicitação: a trigger `emails_liberados_config`
  cria a linha em branco em todo `INSERT` de `emails_liberados`.
- A matriz entregue na criação é uma **cópia congelada** dos padrões do papel
  (`matrizInicial`). Ela nunca é uma referência à config global; mudanças
  posteriores nos padrões ou em outro e-mail não chegam até ela.
- Re-adicionar um e-mail já liberado **não apaga** a personalização: a trigger
  usa `on conflict do nothing` e a RPC só grava a matriz inicial no primeiro
  acesso (`v_novo`).
- `CAMINHO_MEU_ACESSO` é forçado como `ver/acessar = true` em todos os perfis,
  inclusive na matriz inicial e na normalização. É a única tela pela qual a
  pessoa sempre confere o próprio acesso.
- `/acessos` continua restrito ao root. O usuário comum vê **Meu acesso** no
  menu; a edição da matriz acontece apenas no painel do root.
- Um banco sem a linha de config (ou sem Supabase) usa o fallback
  `matrizInicial(papel)` no cliente. Isso não cria nem altera linha no banco.

## Banco

Migration `supabase/migrations/20261129160004_acesso_por_usuario.sql`, aplicada
em `memwdkhzghbzzymnabsc` como `acesso_por_usuario`:

- cria `public.acessos_config` (`email` PK, `permissoes jsonb`, `perfis text[]`,
  `personalizado`, `created_at`, `updated_at`, `created_by`), com RLS e sem
  acesso direto para `anon`/`authenticated`;
- faz o backfill dos e-mails já liberados antes da migration, sem apagar nada;
- cria a função `james_garante_config_acesso()` e a trigger
  `emails_liberados_config` (`AFTER INSERT` em `emails_liberados`);
- substitui a assinatura de `james_adicionar_email` de 3 para 5 argumentos
  (`p_permissoes` e `p_perfis` opcionais), mantendo válidas as chamadas antigas
  com 3 argumentos;
- cria `james_config_acesso(p_email)` e `james_salvar_config_acesso(...)`,
  ambas `SECURITY DEFINER` com `search_path` fixo em `public`.

A RPC de salvamento recusa e-mail não liberado, matriz que não seja objeto,
`root` dentro de `p_perfis` e perfis fora de `gestor`/`operador`.

## Código

- `shared/permissions.ts`: `CAMINHO_MEU_ACESSO`, entrada no catálogo, liberação
  fixa em `permissaoPadrao`/`normalizaPermissoes` e nova `matrizInicial(papel)`.
- `shared/permissions.test.ts`: testes da matriz congelada, do próprio acesso e
  da normalização.
- `client/src/lib/acessoConfig.ts`: leitura/escrita da config por e-mail e
  fallback quando a RPC falha.
- `client/src/lib/acessoParticular.ts`: `adicionarEmailParticular` envia matriz
  e perfis na criação.
- `client/src/contexts/AccessContext.tsx`: carrega a config do e-mail e aplica
  a matriz e os perfis próprios no lugar dos padrões globais.
- `client/src/pages/Acessos.tsx`: botão **Personalizar**, editor de matriz e
  de perfis, gravado pela RPC do root.
- `client/src/pages/MeuAcesso.tsx` e `client/src/App.tsx`: rota somente leitura.
- `client/src/components/AppLayout.tsx`: **MEU ACESSO** na barra superior e na
  lateral, na mesma posição das duas navegações.

## Verificação

- `npm test` ✅ (51 testes) · `npm run check` ✅ · `npm run build` ✅.
- Conferência no banco: a trigger criou linhas em branco (`permissoes = {}`) para
  os dois e-mails de teste. Depois de personalizar apenas o primeiro, ele ficou
  com `personalizado = true`, `perfis = ['operador']` e
  `permissoes.operador./logs = {"ver":false,"acessar":true}`; o segundo continuou
  `personalizado = false` e `permissoes = {}`.
- E2E local: o root abriu `/acessos`, personalizou o primeiro e-mail e recebeu a
  confirmação. No login desse e-mail, `/meu-acesso` mostrou **Sim** em *abrir
  tela* para `/logs`; no login do segundo, mostrou **Não**. Ambos viram
  **MEU ACESSO** no menu e nenhum viu **GESTÃO DE ACESSOS**.
- E2E local: o segundo e-mail recebeu `PERMISSÃO INSUFICIENTE` ao tentar abrir
  `/acessos`. Nenhuma aba de teste registrou erro de console.
- Os dois e-mails temporários e suas linhas de config foram removidos ao final.
  O endereço root não aparece no bundle nem no `git grep`.

## Backup

Branch `backup/pre-acesso-por-usuario-2026-11-29`, criada em `0d0e6ee` antes de
qualquer alteração desta feature.

## Publicação

- Commit de código/migration: `f4f2542` — `feat: cria acesso particular e personalizado por e-mail`.
- Deploy Netlify: `6b0c6bf560cbf70e0b15a295` (produção), bundle
  `assets/index-DOstpaD2.js` conferido no HTML de
  https://james-gestao-turno.netlify.app.
- Smoke em produção: login root entrou como **Root / Programador**, `/acessos`
  carregou a lista com **Personalizar**, `/meu-acesso` abriu sem erro de console.
- O bundle público não contém o endereço root; o `git grep` também não.
- GitHub: push de `f4f2542` e deste documento para `origin/main`.

## Limitação conhecida

Não há OAuth nem Supabase Auth: faltam `VITE_OAUTH_PORTAL_URL`, `VITE_APP_ID`,
um projeto Supabase aprovado pela empresa e a política externa correspondente.
Sem isso, a identidade continua auto-declarada na tela de entrada. As RPCs
`james_config_acesso` e `james_salvar_config_acesso` recebem o e-mail informado
pelo cliente, e o RLS reduz exposição, mas **não autentica ninguém**. Personalizar
o próprio acesso pela tela do usuário exigiria primeiro uma identidade verificada;
por isso a edição ficou só no root.
