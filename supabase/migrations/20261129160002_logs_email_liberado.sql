-- E-mails liberados pelo root também precisam aparecer no histórico e gravar
-- log. Sem isso, a entrada funciona mas a auditoria falha em silêncio (o app
-- trata log como telemetria e não interrompe a ação do usuário).

drop policy if exists "log inserido pelo app" on public.logs_usuarios;
drop policy if exists "log lido pelo app" on public.logs_usuarios;

-- A checagem usa a RPC `security definer`: uma subconsulta direta na tabela
-- sofreria RLS e esconderia justamente os e-mails externos liberados.
create policy "log inserido pelo app" on public.logs_usuarios
  for insert to anon, authenticated
  with check (
    email like '%@gestao-turno.local'
    or public.james_papel_liberado(email) is not null
  );

create policy "log lido pelo app" on public.logs_usuarios
  for select to anon, authenticated
  using (
    email like '%@gestao-turno.local'
    or public.james_papel_liberado(email) is not null
  );
