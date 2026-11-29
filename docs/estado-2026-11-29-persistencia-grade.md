# Estado — 2026-11-29 — persistência permanente da grade (Controle de Turno)

## Problema
A Home guardava os botões apenas no `localStorage` (`home-grade-botoes-v1`).
Limpar cache, trocar navegador ou reinstalar o app apagava nome, links, cores,
alarmes, check lists, trilhas e a ordem dos botões.

## Solução
- **Supabase**: nova tabela `public.home_grade`, com uma única linha global
  (`id = 'principal'`) contendo `botoes jsonb`, `updated_at` e `updated_by`.
  - RLS habilitada; políticas de `SELECT`/`INSERT`/`UPDATE` para `anon` e
    `authenticated`, restritas a `id = 'principal'`.
  - **Sem política de DELETE** — a linha não pode ser removida pela chave pública.
  - Migration versionada em `supabase/migrations/20261129000000_home_grade_permanente.sql`.
- **Home** (`client/src/pages/Home.tsx`):
  - ao abrir, lê a grade do banco: se houver botões válidos, eles substituem os
    locais; se o banco estiver vazio, a grade atual do navegador é enviada
    (migração automática na primeira vez);
  - **toda alteração** (nome, link, cor, alarme, checklist, trilha, ordem por
    arraste, criação, exclusão e importação de modelo) dispara um `upsert`
    automático (debounce de 500 ms);
  - `pagehide`/`visibilitychange` usam `fetch` com `keepalive` para não perder
    a última alteração ao fechar ou recarregar;
  - indicador no cabeçalho: “Carregando do banco…”, “Salvando alteração…”,
    “✓ Salvo no banco (automático)” ou aviso de falha;
  - quando a grade remota substitui uma grade local diferente, a versão local
    é copiada para `home-grade-botoes-local-anterior-v1` (recuperável).
- **Modelo compartilhado** em `shared/homeGrade.ts` (tipos + normalização), com
  `shared/homeGrade.test.ts` (5 testes). Total: **46 testes passando**.

## Verificação
- `npm test` ✅ (46) · `npm run check` ✅ · `npm run build` ✅.
- **E2E no navegador local**:
  1. primeiro acesso com banco vazio → 30 botões do navegador enviados ao banco;
  2. editar o primeiro botão → nome gravado no jsonb;
  3. criar 5 botões → banco passou a 35 botões;
  4. limpar `localStorage` e recarregar → grade voltou com 35 botões e a edição;
  5. dados de teste revertidos; tabela deixada **vazia** de propósito, para que
     o primeiro acesso real envie a grade já configurada em cada navegador.

## Publicação
- Commit: **`45b200d`** — `feat: persiste grade do controle de turno no Supabase`
- Migration aplicada ao projeto Supabase `memwdkhzghbzzymnabsc` (`home_grade_permanente`).
- Deploy Netlify: **`6b0c3de049e83302aa52aea5`** — https://james-gestao-turno.netlify.app
- Bundle ativo: **`index-B3gEHWo-.js`** (contém “Salvo no banco” e `home_grade`).
- Log `logs_usuarios`: **`9672b411-1935-4b56-aa1d-05b6cbfdb648`**.
- Backup do estado anterior ao trabalho: branch `backup/pre-persistencia-2026-11-29` (`b8de635`).

## Observação
A versão anterior ao deploy continuava com o botão “Salvar localmente” removido
(rollback para `b8de635`); esta mudança **não** reintroduz esse botão — a gravação
agora é automática e centralizada.
