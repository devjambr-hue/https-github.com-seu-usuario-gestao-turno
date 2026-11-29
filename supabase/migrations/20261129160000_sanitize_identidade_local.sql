-- Remove a identidade corporativa do projeto pessoal e reduz o alcance das
-- políticas públicas. O app passa a usar apenas @gestao-turno.local.
-- A chave anon é pública por definição: estas políticas não são autenticação,
-- só limitam o dano enquanto não existe OAuth/Supabase Auth.

-- ---------------------------------------------------------------------------
-- Dados já gravados
-- ---------------------------------------------------------------------------
update public.logs_usuarios
set email = 'anonimo@gestao-turno.local', detalhe = null, user_agent = null
where email <> 'anonimo@gestao-turno.local';

update public.user_state
set owner_email = 'owner@gestao-turno.local', updated_at = now();

update public.colaboradores
set nome = 'anonimo',
    colaborador = '000000',
    email = 'anonimo@gestao-turno.local',
    codigo_alocacao = null,
    owner_email = 'owner@gestao-turno.local',
    updated_at = now();

update public.solicitacoes_acesso
set email = 'anonimo@gestao-turno.local',
    nome = 'anonimo',
    motivo = null,
    observacao = null,
    decidido_por = null;

update public.home_grade
set updated_by = 'owner@gestao-turno.local'
where updated_by is not null;

-- A chave antiga fica revogada, sem apagar o histórico de uso.
update public.api_keys
set revogada = true, owner_email = 'owner@gestao-turno.local'
where prefixo = 'jam_c744ac0b';

-- ---------------------------------------------------------------------------
-- user_state e colaboradores: ALL -> SELECT/INSERT/UPDATE, sem DELETE
-- ---------------------------------------------------------------------------
drop policy if exists "allow all for anon" on public.user_state;
drop policy if exists "user_state_select" on public.user_state;
drop policy if exists "user_state_insert" on public.user_state;
drop policy if exists "user_state_update" on public.user_state;

create policy "user_state_select" on public.user_state
  for select to anon, authenticated
  using (owner_email = 'owner@gestao-turno.local');
create policy "user_state_insert" on public.user_state
  for insert to anon, authenticated
  with check (owner_email = 'owner@gestao-turno.local');
create policy "user_state_update" on public.user_state
  for update to anon, authenticated
  using (owner_email = 'owner@gestao-turno.local')
  with check (owner_email = 'owner@gestao-turno.local');

drop policy if exists "allow all for anon" on public.colaboradores;
drop policy if exists "colaboradores_select" on public.colaboradores;
drop policy if exists "colaboradores_insert" on public.colaboradores;
drop policy if exists "colaboradores_update" on public.colaboradores;

create policy "colaboradores_select" on public.colaboradores
  for select to anon, authenticated
  using (owner_email = 'owner@gestao-turno.local');
create policy "colaboradores_insert" on public.colaboradores
  for insert to anon, authenticated
  with check (owner_email = 'owner@gestao-turno.local');
create policy "colaboradores_update" on public.colaboradores
  for update to anon, authenticated
  using (owner_email = 'owner@gestao-turno.local')
  with check (owner_email = 'owner@gestao-turno.local');

-- ---------------------------------------------------------------------------
-- Logs, solicitações e liberações: nenhuma linha com domínio corporativo
-- ---------------------------------------------------------------------------
drop policy if exists "log lido pelo app" on public.logs_usuarios;
drop policy if exists "log inserido pelo app" on public.logs_usuarios;

create policy "log lido pelo app" on public.logs_usuarios
  for select to anon, authenticated
  using (email like '%@gestao-turno.local');
create policy "log inserido pelo app" on public.logs_usuarios
  for insert to anon, authenticated
  with check (email like '%@gestao-turno.local');

drop policy if exists "solicitacao_select_anon" on public.solicitacoes_acesso;
drop policy if exists "solicitacao_insert_anon" on public.solicitacoes_acesso;

create policy "solicitacao_select_anon" on public.solicitacoes_acesso
  for select to anon, authenticated
  using (email like '%@gestao-turno.local');
create policy "solicitacao_insert_anon" on public.solicitacoes_acesso
  for insert to anon, authenticated
  with check (email like '%@gestao-turno.local');

drop policy if exists "emails_liberados_select_anon" on public.emails_liberados;
create policy "emails_liberados_select_anon" on public.emails_liberados
  for select to anon, authenticated
  using (email like '%@gestao-turno.local');
