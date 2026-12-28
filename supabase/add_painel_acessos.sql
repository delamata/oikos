-- Painel de Acessos (Administração → Acessos).
--
-- A tela precisa dizer, para cada pessoa do cadastro, se ela já tem
-- login, se foi convidada por e-mail e quando entrou pela última vez.
-- Isso mora em `profiles` e em `auth.users`, que o navegador não lê:
-- a RLS de profiles só deixa cada um ver a própria linha, e auth.users
-- não é exposta. Esta função resolve tudo de uma vez, e só responde
-- para quem tem acesso total.
--
-- Rode uma vez no SQL Editor do Supabase, depois de
-- add_troca_senha_primeiro_acesso.sql.

create or replace function acessos_da_rede()
returns table (
  member_id uuid,
  email text,
  tem_login boolean,
  senha_trocada boolean,
  ultimo_acesso timestamptz,
  convite_email text
)
language sql security definer stable as $$
  select
    m.id,
    lower(coalesce(u.email, i.email, m.email)),
    (p.user_id is not null),
    coalesce(p.senha_trocada, false),
    u.last_sign_in_at,
    i.email
  from members m
  left join profiles p on p.member_id = m.id
  left join auth.users u on u.id = p.user_id
  left join member_invites i on i.member_id = m.id
  where (select is_full from meu_perfil())
    and (p.user_id is not null or i.email is not null or m.email is not null)
$$;

revoke all on function acessos_da_rede() from public;
grant execute on function acessos_da_rede() to authenticated;

comment on function acessos_da_rede() is
  'Administração → Acessos: quem tem login, quem foi convidado e quando entrou. Só responde para Pastor/admin.';

-- Conferência (opcional):
-- select count(*) filter (where tem_login) as com_login,
--        count(*) filter (where not tem_login and convite_email is not null) as convidados
--   from acessos_da_rede();
