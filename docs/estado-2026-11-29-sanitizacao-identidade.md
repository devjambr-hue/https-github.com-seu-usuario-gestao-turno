# Estado — 2026-11-29 — sanitização da identidade

## O que foi encontrado

O e-mail corporativo era **auto-declarado**, não autenticado: `AccessContext.identificar()`
só conferia o sufixo do domínio e gravava `smart-inventory-identidade` no
`localStorage`. Bastava digitar o e-mail do root para virar root. O OAuth já
previsto em `client/src/const.ts` nunca foi ativado — o `.env` só tem
`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

O mesmo e-mail estava em código, docs, no bundle de produção e no repositório
público, além de 140 registros no projeto Supabase **pessoal**
`memwdkhzghbzzymnabsc` (região `us-east-1`). As tabelas `user_state` e
`colaboradores` tinham política `allow all for anon`; como a chave anon é pública
por definição, qualquer pessoa com a URL do projeto podia ler, alterar e apagar
esses dados.

## Decisões tomadas

- Domínio e identidade trocados por valores neutros, sem vínculo com e-mail real:
  `gestao-turno.local`, `owner@gestao-turno.local`, `anonimo@gestao-turno.local`.
  O dono antigo salvo no navegador é descartado na leitura de `getOwnerEmail()`.
- `home_grade.updated_by`, `user_state`, `colaboradores` e `solicitacoes_acesso`
  agora usam apenas o domínio novo. Os links operacionais da Home (WMS/Shopee,
  Apps Script, planilhas) **foram preservados**: são URLs de trabalho, não e-mails.
- A chave `jam_c744ac0b` foi **revogada** (`revogada = true`), mantendo o
  histórico de 17 usos. O hash nunca esteve no bundle nem nos logs.
- RLS endurecido sem Auth: `ALL` e `DELETE` removidos de todas as tabelas.
  `user_state`/`colaboradores` ficaram com `SELECT`/`INSERT`/`UPDATE` restritos
  ao domínio novo; logs, solicitações e liberações só expõem linhas desse domínio.
  `home_grade` mantém leitura/escrita na linha `principal` para a grade continuar
  persistindo. **Isso não é autenticação** — a chave anon continua pública.

## Migration aplicada

`supabase/migrations/20261129160000_sanitize_identidade_local.sql`, aplicada como
`sanitize_identidade_local_v2`. A primeira tentativa falhou com `23502` porque
`colaboradores.nome` é `NOT NULL`; corrigido para `nome = 'anonimo'`.

## Dados depois da limpeza

| Tabela | Linhas | Estado |
|---|---:|---|
| `logs_usuarios` | 141 | 140 anonimizados + 1 log de verificação E2E com `owner@gestao-turno.local`; `detalhe`/`user_agent` nulos |
| `colaboradores` | 1 | matrícula `000000`, nome `anonimo`, sem código de alocação |
| `user_state` | 1 | `owner_email` neutro |
| `solicitacoes_acesso` | 1 | e-mail/nome anônimos, sem motivo |
| `emails_liberados` | 0 | — |
| `home_grade` | 1 | 30 botões reais, `updated_by` neutro |

Consultas `%shopee%` em logs, colaboradores, `user_state` e solicitações voltaram
zero. Em `home_grade` os únicos matches são URLs operacionais, sem `@shopee`.

## Verificação

- `npm test` ✅ (47 testes) · `npm run check` ✅ · `npm run build` ✅.
- Navegador local: identidade antiga limpa, entrada com `owner@gestao-turno.local`,
  grade carregada do Supabase (`✓ Salvo no banco`), `/logs` lendo sob o novo RLS e
  novo log gravado com o e-mail neutro. Nenhum erro no console.
- `grep` no repositório pelos identificadores corporativos conhecidos: nenhum
  resultado. Bundle e arquivos raw no GitHub conferidos pelo mesmo critério.

## Backup

Branch `backup/pre-correcoes-email-2026-11-29` em `0575239`, criada antes de
qualquer alteração.

## Publicação

- Código + migration: **`04698e0`** — `fix: remove identificacao corporativa e reforca RLS`.
- Estado: **`ac8811c`** — `docs: registra sanitizacao da identidade`.
- Deploy Netlify: **`6b0c4b58d866b046a6bf05c8`** — https://james-gestao-turno.netlify.app
- Bundle ativo: **`index-DP9thJnB.js`** — sem e-mails corporativos, com
  `owner@gestao-turno.local`.
- GitHub: `origin/main` conferido em
  `ac8811cb0ffaf7526e04ee89f7fa6bcca58f0c43`.

## Pendência que não depende deste repositório

A migração real para OAuth/Supabase Auth continua bloqueada: faltam
`VITE_OAUTH_PORTAL_URL`, `VITE_APP_ID`, um projeto Supabase aprovado pela empresa
e a política externa de acesso. Até lá, a identidade continua declarada no
cliente e o RLS implementado reduz exposição, mas **não prova quem é o usuário**.
Se o app for usado com dados corporativos de verdade, essa é a próxima etapa.
