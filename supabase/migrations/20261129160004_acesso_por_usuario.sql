-- Cada e-mail liberado passa a ter uma configuração de acesso própria.
-- A linha é criada no momento da liberação (inclusive pela aprovação de
-- solicitação, que usa outra RPC) e nunca é um ponteiro para a config global:
-- alterar um acesso não pode refletir nos demais.

create table if not exists public.acessos_config (
  email text primary key,
  permissoes jsonb not null default '{}'::jsonb,
  perfis text[] not null default '{}',
  personalizado boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text
);

alter table public.acessos_config enable row level security;
revoke all on public.acessos_config from anon, authenticated;

-- Cobertura para e-mails já liberados antes desta migration.
insert into public.acessos_config (email)
select lower(trim(email)) from public.emails_liberados
on conflict (email) do nothing;

create or replace function public.james_garante_config_acesso()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into public.acessos_config (email)
  values (lower(trim(new.email)))
  on conflict (email) do nothing;
  return new;
end;
$$;

drop trigger if exists emails_liberados_config on public.emails_liberados;
create trigger emails_liberados_config
  after insert on public.emails_liberados
  for each row execute function public.james_garante_config_acesso();

-- A assinatura antiga é substituída para receber a cópia inicial da matriz.
-- Quem chama com três argumentos continua funcionando: os novos são opcionais.
drop function if exists public.james_adicionar_email(text, text, text);

create or replace function public.james_adicionar_email(
  p_email text,
  p_papel text default 'usuario',
  p_liberado_por text default null,
  p_permissoes jsonb default null,
  p_perfis text[] default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_papel text := lower(trim(coalesce(p_papel, 'usuario')));
  v_novo boolean;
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

  select not exists (select 1 from public.emails_liberados where email = v_email)
  into v_novo;

  insert into public.emails_liberados (email, papel, liberado_por)
  values (v_email, v_papel, nullif(trim(coalesce(p_liberado_por, '')), ''))
  on conflict (email) do update
    set papel = excluded.papel,
        liberado_por = excluded.liberado_por,
        solicitacao_id = null,
        created_at = now();

  -- A trigger já garantiu a linha em branco. Só o primeiro acesso recebe a
  -- cópia enviada pela tela; re-adicionar um e-mail não apaga personalização.
  if v_novo then
    update public.acessos_config
    set permissoes = coalesce(p_permissoes, '{}'::jsonb),
        perfis = coalesce(p_perfis, '{}'::text[]),
        personalizado = false,
        created_by = nullif(trim(coalesce(p_liberado_por, '')), ''),
        updated_at = now()
    where email = v_email;
  end if;

  return jsonb_build_object('ok', true, 'email', v_email, 'papel', v_papel);
end;
$$;

-- Leitura da config do próprio acesso. Sem Auth não há como provar posse da
-- caixa; o cliente envia o e-mail identificado e o RLS da tabela bloqueia o
-- acesso direto. Ver `docs/estado-2026-11-29-acesso-por-usuario.md`.
create or replace function public.james_config_acesso(p_email text)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select jsonb_build_object(
    'permissoes', permissoes,
    'perfis', perfis,
    'personalizado', personalizado
  )
  from public.acessos_config
  where email = lower(trim(coalesce(p_email, '')));
$$;

create or replace function public.james_salvar_config_acesso(
  p_email text,
  p_permissoes jsonb,
  p_perfis text[],
  p_liberado_por text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_perfis text[] := coalesce(p_perfis, '{}'::text[]);
begin
  if not exists (select 1 from public.emails_liberados where email = v_email) then
    return jsonb_build_object('ok', false, 'erro', 'E-mail não está liberado.');
  end if;

  if jsonb_typeof(coalesce(p_permissoes, '{}'::jsonb)) <> 'object' then
    return jsonb_build_object('ok', false, 'erro', 'Matriz de permissões inválida.');
  end if;

  -- Root não é perfil concedível; os liberados são apenas gestor/usuário.
  if array_position(v_perfis, 'root') is not null then
    return jsonb_build_object('ok', false, 'erro', 'Root não pode ser atribuído.');
  end if;

  select coalesce(array_agg(distinct p), '{}'::text[]) into v_perfis
  from unnest(v_perfis) as p
  where p in ('gestor', 'operador');

  update public.acessos_config
  set permissoes = p_permissoes,
      perfis = v_perfis,
      personalizado = true,
      updated_at = now(),
      created_by = coalesce(created_by, nullif(trim(coalesce(p_liberado_por, '')), ''))
  where email = v_email;

  return jsonb_build_object('ok', true, 'email', v_email);
end;
$$;
