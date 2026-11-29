-- Persistência permanente da grade de botões do Controle de Turno (Home).
-- Uma única linha global (id = 'principal'); o app faz upsert a cada alteração.
-- Não há política de DELETE: a linha não pode ser removida pela chave pública.

create table if not exists public.home_grade (
  id text primary key,
  botoes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.home_grade enable row level security;

drop policy if exists "home_grade_select" on public.home_grade;
drop policy if exists "home_grade_insert" on public.home_grade;
drop policy if exists "home_grade_update" on public.home_grade;
drop policy if exists "home_grade_delete" on public.home_grade;

create policy "home_grade_select" on public.home_grade
  for select to anon, authenticated using (true);

create policy "home_grade_insert" on public.home_grade
  for insert to anon, authenticated with check (id = 'principal');

create policy "home_grade_update" on public.home_grade
  for update to anon, authenticated
  using (id = 'principal') with check (id = 'principal');

grant select, insert, update on public.home_grade to anon, authenticated;

insert into public.home_grade (id, botoes, updated_at)
values ('principal', '[]'::jsonb, now())
on conflict (id) do nothing;
