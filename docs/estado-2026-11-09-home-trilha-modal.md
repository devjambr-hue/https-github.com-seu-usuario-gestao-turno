# Estado salvo — 2026-11-09 (Home: trilha + modal)

## Produção (Netlify)
- Site: `james-gestao-turno` (`107d024e-55bc-4e48-807c-73464bfb5182`)
- URL: https://james-gestao-turno.netlify.app
- Deploy publicado: `6af1f7b83037eb081bc087f2` (`state=ready`)
- Artefato verificado: `assets/index-Dddy9UDS.js`
- Observação: publicação feita via deploy draft + restore da API Netlify (padrão do projeto quando `--prod` retorna 403).

## Código (git)
- Branch: `master`
- Working tree: limpo no momento do salvamento
- Commits recentes:
  - `b84b3de` — `feat: trilha com links/PDF e footer do modal organizado`
  - `629bf5f` — `feat: trilha de conhecimento configuravel por botao`

## Alterações entregues (Home, `client/src/pages/Home.tsx`)
- Modal “Editar botão”: corpo rolável (`max-h`) + rodapé separado; botões **Excluir, Cancelar, Salvar** em **linhas separadas** (largura total), alinhados.
- Trilha de conhecimento: itens com `titulo`, `feito`, `tipo` (`texto`|`link`|`pdf`) e `url`.
  - Suporte a **links e PDFs via URL** (abrem em nova aba, `target="_blank"` + `rel="noreferrer"`).
  - Migração automática de itens antigos `{texto, feito}` → `titulo/tipo texto`.
  - Persistência continua em `localStorage` (`home-grade-botoes-v1`), por navegador/dispositivo.
- Verificação: `npm run check` OK, `npm run build` OK.

## Supabase (log registrado)
- Projeto: `memwdkhzghbzzymnabsc`
- Tabela: `public.logs_usuarios`
- Registro inserido:
  - `id`: `5513235e-9306-49e6-8ddb-de42a81cd70c`
  - `email`: `owner@gestao-turno.local`
  - `evento`: `home_atualizada`
  - `rota`: `/`
  - `created_at`: `2026-11-09 16:46:27.875773+00`
  - `detalhe`: `[Agente OpenCode/Iceman] Home: (1) Trilha de conhecimento com titulo, tipo (texto/link/PDF) e URL; links/PDFs abrem em nova aba; migracao de itens antigos. (2) Modal Editar botao: corpo rolavel e rodape com Salvar/Cancelar/Excluir em linhas separadas e alinhados. tsc+build OK. Deploy Netlify 6af1f7b83037eb081bc087f2 publicado. Commit b84b3de.`

## Como verificar se um e-mail é válido para acesso (antes de executar atividade)

### 1) Regra de entrada (porta de acesso)
- O app aceita **e-mail do domínio liberado** (padrão `@gestao-turno.local`) **ou** **chave de API** (`jam_…`). Outros domínios são negados no `AccessGate` (`client/src/components/AccessGate.tsx`).
- Validação de e-mail (regra base em `shared/permissions.ts`): formato válido **e** termina com `@{dominio}`. Ex.: `nome@gestao-turno.local` → ok; `nome@gmail.com` → negado; `x@sub.gestao-turno.local` não passa pela regra atual de sufixo exato `@dominio`.

**Check rápido (manual):**
- Confirmar domínio esperado (padrão `gestao-turno.local`) e se o e-mail termina com `@gestao-turno.local`.
- No app: tentar entrar na tela de acesso; a mensagem de erro indica se o domínio/chave é aceito.

### 2) Validar contra a configuração vigente (banco)
- A configuração real pode vir de `config_acessos` no Supabase (`dominio`, `rootEmails`, `gestores`, `permissoes`) via `montaConfig`/contexto de acesso. Antes de ações sensíveis, conferir a config vigente (tela de gestão, se tiver acesso, ou consulta controlada no Supabase com permissão adequada).
- Papel derivado (`papelDoEmail`): `root` se em `rootEmails`; `gestor` se em `gestores`; senão `usuario` (operador), desde que o domínio seja permitido.

**Check via Supabase (somente leitura, ambiente autorizado):**
```sql
select dominio, root_emails, gestores
from public.config_acessos
limit 1;
```
(ajustar nomes de colunas conforme schema real antes de usar; confirmar schema com `information_schema.columns`.)

### 3) Validar chave `jam_…` (quando aplicável)
- Chaves são validadas por `public.james_validar_chave` (hash SHA-256 no banco; não expor chave em logs). Resultado indica se é válida/revogada e o e-mail do dono — e o dono ainda precisa pertencer ao domínio aceito.

### 4) Antes de executar atividade
- Confirmar **identidade** (e-mail/chave correta e pertencente ao usuário autorizado).
- Confirmar **domínio permitido** e, se necessário, **papel/permissão** para a rota/ação (matriz `ver`×`acessar`).
- Para inserções/alterações em produção (Supabase/Netlify), registrar em `logs_usuarios` com `detalhe` claro (como feito em `5513235e-9306-49e6-8ddb-de42a81cd70c`).

## Observações/pendências conhecidas
- Configuração da Home é local (`localStorage`), não sincroniza entre dispositivos (decisão pendente se deve migrar para Supabase).
- Não foi adicionado rótulo amigável para o evento `home_atualizada` em `client/src/lib/logs.ts`/UI de logs (opcional).
