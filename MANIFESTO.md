# Gestão de Turno — versão isolada (somente front-end)

Extração independente do módulo **Gestão de Turno** do projeto
`shopee-inventory-analytics`, reduzida ao **front-end**: todas as telas, layouts,
botões e fluxos visuais do módulo, **sem backend, sem banco e sem chamadas de
rede**. Os dados vêm de um *mock* em memória.

- **Pasta:** `C:\Users\Jamerson Andrade\Documents\Shopee Analytics\gestao-turno`
- **Stack:** React 19 + Vite 7 + TypeScript + Tailwind 4 + wouter (rotas)
- **Porta padrão do dev server:** `5173` (usada `5180` apenas no smoke test)

## O que está incluído

Quatro telas, com seus contextos, componentes e regras de negócio de tela:

| Tela | Rota | Fonte |
| --- | --- | --- |
| Plano de Inventário | `/gestao/turnos` e `/gestao/turnos/plano-inventario` | `client/src/pages/PlanoInventario.tsx` |
| Plano de Ação | `/gestao/turnos/plano-acao` | `client/src/pages/PlanoAcao.tsx` |
| Plano de Execução | `/gestao/turnos/plano-execucao` | `client/src/pages/PlanoExecucao.tsx` |
| Passagem de Turno | `/gestao/turnos/passagem-turno` | `client/src/pages/PassagemTurno.tsx` |

Apoio de tela (mantidos integralmente):

- `client/src/contexts/PlanoAcaoContext.tsx` — matriz 5W2H (estado em `localStorage`)
- `client/src/contexts/ExecucaoContext.tsx` — Kanban de execução (estado em `localStorage`)
- `client/src/components/EditorExecucao.tsx`, `PreviaEvidencia.tsx`, `TabelaHeadcount.tsx`
- `client/src/pages/planoAcaoDefaults.ts`, `client/src/lib/passagemTurno.ts`
- `shared/planoAcao.ts`, `shared/headcount.ts`

Casco da aplicação (compartilhado, mantido como no original): `AppLayout`,
`AccessGate`/`AccessDenied`, `PerfilSwitcher`, `ErrorBoundary`, contextos
`Access`/`Layout`/`Theme`, todos os componentes `client/src/components/ui/*`,
`Sobre.tsx` e `NotFound.tsx`.

O grupo de menu **GESTÃO** foi reduzido ao nó **GESTÃO DE TURNO**
(`shared/management.ts`). O grupo **TOOLS** (entrada SKU HUNTER) foi esvaziado
(`AppLayout.tsx` → `itensTools = []`), pois o SKU Hunter não faz parte deste
módulo.

## O que foi removido

- **Backend inteiro:** `server/`, `drizzle/`, `scripts/`, `gas/`, banco MariaDB e
  arquivos de ambiente (`.env`). Nada é persistido em servidor.
- **Módulos que não são de turno:** SKU Hunter (`Home.tsx`), Etiquetas,
  Plataforma e `UnderConstruction.tsx`.
- **Nós de menu de outros módulos:** Contagens, Endereços, Produtividade.
- **Arquivos compartilhados sem uso aqui:** `shared/inventoryFilters.ts`,
  `shared/etiquetas.ts`, `shared/types.ts`, `shared/_core/`.
- Scripts e dependências de banco/GAS no `package.json` (`db:*`, `sheet:*`, `gas:*`).

## Como o mock funciona

`client/src/lib/trpc.ts` substitui o cliente tRPC real por um mock que devolve os
**mesmos formatos de resposta** do backend, sem rede:

- `trpc.shifts.list.useQuery()` → `{ shifts, persisted }` com a escala padrão
  (`defaultShifts` de `shared/headcount.ts`): Turno 1 `06:00–14:20`,
  Turno 2 `14:20–22:40`, Turno 3 `22:40–06:00`. É a única leitura de backend das
  telas de turno.
- `trpc.platform.getConfig.useQuery()` → configuração de acesso padrão
  (`configPadrao()` de `shared/permissions.ts`), usada pelo `AccessGate`.

O **Plano de Ação** e o **Plano de Execução** já eram 100% client-side no
original (estado em `localStorage`), então não precisaram de mock.

### Entrar no app

A porta de entrada pede um e-mail. Use o e-mail padrão de acesso:

```
owner@gestao-turno.local
```

Domínio liberado: `gestao-turno.local`.

## Comandos

```powershell
npm install      # instala as dependências
npm run dev      # abre em http://localhost:5173
npm run check    # tsc --noEmit
npm test         # vitest (32 testes herdados de shared/inventoryGas.test.ts)
npm run build    # gera dist/public
npm run preview  # serve o build
```

## Observações

- `shared/inventoryGas.ts` e seu teste permanecem porque `client/src/api/gas.ts`
  importa o tipo `InventoryRow`. O arquivo fica inerte: só executa sob runtime
  GAS, que não existe aqui.
- O menu lateral (casco) ainda exibe o link **Plataforma**; nesta extração ele
  cai em 404 — comportamento herdado do layout, não uma rota do módulo.
- Nenhum dado real de inventário/upload foi copiado para esta pasta.
- Repositório git local, sem remoto, com um commit.
