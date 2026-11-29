-- Root passa a ser uma único endereço definido no banco, fora do domínio padrão.
-- O e-mail em si não vive no repositório nem no bundle: fica em config_root e
-- é lido só pela RPC `james_root_email`. Assim, liberar outros e-mails na tela
-- nunca pode transformar alguém em root.

create table if not exists public.config_root (
  id text primary key,
  email text not null default ''
);

alter table public.config_root enable row level security;
revoke all on public.config_root from anon, authenticated;

-- SECURITY DEFINER é necessário porque a tabela não tem política para anon.
create or replace function public.james_root_email()
returns text
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(
    (select lower(trim(email)) from public.config_root where id = 'principal'),
    ''
  );
$$;

-- Só usuário/gestor podem ser liberados pela tela; root é fixo no banco.
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'emails_liberados_papel_check'
  ) then
    alter table public.emails_liberados
      drop constraint emails_liberados_papel_check;
  end if;
end $$;

alter table public.emails_liberados
  add constraint emails_liberados_papel_check
  check (papel in ('gestor', 'usuario'));

create or replace function public.james_adicionar_email(
  p_email text,
  p_papel text default 'usuario',
  p_liberado_por text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_papel text := lower(trim(coalesce(p_papel, 'usuario')));
begin
  if v_email = '' or position('@' in v_email) = 0 or length(v_email) > 254 then
    return jsonb_build_object('ok', false, 'erro', 'Informe um e-mail válido.');
  end if;

  if v_papel not in ('gestor', 'usuario') then
    return jsonb_build_object(
      'ok', false,
      'erro', 'Root é fixo e não pode ser liberado por esta tela.'
    );
  end if;

  insert into public.emails_liberados (email, papel, liberado_por)
  values (v_email, v_papel, nullif(trim(coalesce(p_liberado_por, '')), ''))
  on conflict (email) do update
    set papel = excluded.papel,
        liberado_por = excluded.liberado_por,
        solicitacao_id = null,
        created_at = now();

  return jsonb_build_object('ok', true, 'email', v_email, 'papel', v_papel);
end;
$$;

-- A auditoria também precisa aceitar o e-mail root, que não está em
-- `emails_liberados` e está fora do domínio padrão.
drop policy if exists "log inserido pelo app" on public.logs_usuarios;
drop policy if exists "log lido pelo app" on public.logs_usuarios;

create policy "log inserido pelo app" on public.logs_usuarios
  for insert to anon, authenticated
  with check (
    email like '%@gestao-turno.local'
    or public.james_papel_liberado(email) is not null
    or lower(email) = public.james_root_email()
  );

create policy "log lido pelo app" on public.logs_usuarios
  for select to anon, authenticated
  using (
    email like '%@gestao-turno.local'
    or public.james_papel_liberado(email) is not null
    or lower(email) = public.james_root_email()
  );
