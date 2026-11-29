-- Liberação direta de e-mails pelo root, com perfil escolhido no momento.
-- A liberação continua sendo só uma autorização declarada: sem Auth, nada aqui
-- prova que a caixa de e-mail pertence a quem digitou o endereço.

alter table public.emails_liberados
  add column if not exists papel text not null default 'usuario';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'emails_liberados_papel_check'
  ) then
    alter table public.emails_liberados
      add constraint emails_liberados_papel_check
      check (papel in ('root', 'gestor', 'usuario'));
  end if;
end $$;

-- RPCs `security definer`: a tabela não tem política de INSERT/DELETE para anon
-- e as linhas liberadas podem estar fora do domínio padrão.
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

  if v_papel not in ('root', 'gestor', 'usuario') then
    return jsonb_build_object('ok', false, 'erro', 'Perfil inválido.');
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

create or replace function public.james_remover_email(p_email text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  delete from public.emails_liberados where lower(email) = v_email;
  return jsonb_build_object('ok', true, 'email', v_email);
end;
$$;

create or replace function public.james_listar_emails_liberados()
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'email', email,
        'papel', papel,
        'liberado_por', liberado_por,
        'created_at', created_at
      ) order by created_at desc
    ),
    '[]'::jsonb
  )
  from public.emails_liberados;
$$;

-- A porta de entrada precisa saber qual papel aplicar ao e-mail aprovado.
create or replace function public.james_papel_liberado(p_email text)
returns text
language sql
stable
security definer
set search_path to 'public'
as $$
  select papel
  from public.emails_liberados
  where lower(email) = lower(trim(coalesce(p_email, '')))
  limit 1;
$$;
