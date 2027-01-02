-- Excluir cadastro (ficha da pessoa → Excluir cadastro).
--
-- Antes isso era um delete direto em members, e o banco recusava com a
-- mensagem crua do Postgres — "update or delete on table members
-- violates foreign key constraint enrollments_student_id_fkey on table
-- enrollments" — sempre que a pessoa tinha matrícula no Trilho do
-- Vencedor, o outro app, que vive no mesmo banco e aponta para members.
-- Quem estava na tela não tinha como saber o que fazer com isso.
--
-- Agora a exclusão passa por esta função, que:
--   1. confere que quem chamou é Pastor/administrador;
--   2. devolve, em português, tudo que está preso ao cadastro, para o
--      app perguntar antes de apagar;
--   3. só apaga de verdade quando o app confirma (p_forcar = true), e aí
--      limpa os vínculos na ordem certa.
--
-- Rode uma vez no SQL Editor do Supabase. Funciona mesmo num banco sem
-- as tabelas do Trilho do Vencedor: elas são checadas com to_regclass
-- antes de qualquer consulta.
--
-- O que a função devolve:
--   { "ok": false, "motivo": "vinculos", "nome": "...",
--     "itens": ["2 matrícula(s) ...", ...] }   -- nada foi apagado
--   { "ok": true, "nome": "...", "matriculas": 2, "presencas": 7, ... }

create or replace function excluir_membro(p_member_id uuid, p_forcar boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_nome text;
  v_matriculas int := 0;
  v_presencas int := 0;
  v_professor int := 0;
  v_parcial int := 0;
  v_celulas text[];
  v_login boolean := false;
  v_itens text[] := array[]::text[];
begin
  if not coalesce((select is_full from meu_perfil()), false) then
    raise exception 'Só Pastor ou administrador pode excluir cadastros.';
  end if;

  select nome into v_nome from members where id = p_member_id;
  if v_nome is null then
    raise exception 'Cadastro não encontrado.';
  end if;

  -- ---------------------------------------------------------------
  -- Trilho do Vencedor: matrículas e presenças apontam para members
  -- com "on delete restrict" — de propósito, para ninguém sumir com o
  -- histórico de curso de alguém sem querer. São elas que barravam a
  -- exclusão aqui.
  -- ---------------------------------------------------------------
  if to_regclass('public.enrollments') is not null then
    execute 'select count(*) from public.enrollments where student_id = $1'
      into v_matriculas using p_member_id;
  end if;

  if to_regclass('public.attendance') is not null then
    execute 'select count(*) from public.attendance where student_id = $1'
      into v_presencas using p_member_id;
  end if;

  -- Vínculos de professor: já são "on delete cascade", não barram a
  -- exclusão, mas somem junto — então entram na lista do aviso.
  if to_regclass('public.module_teachers') is not null then
    execute 'select count(*) from public.module_teachers where teacher_id = $1'
      into v_parcial using p_member_id;
    v_professor := v_professor + v_parcial;
  end if;
  if to_regclass('public.teacher_cohorts') is not null then
    execute 'select count(*) from public.teacher_cohorts where teacher_id = $1'
      into v_parcial using p_member_id;
    v_professor := v_professor + v_parcial;
  end if;
  if to_regclass('public.teacher_courses') is not null then
    execute 'select count(*) from public.teacher_courses where teacher_id = $1'
      into v_parcial using p_member_id;
    v_professor := v_professor + v_parcial;
  end if;

  -- Oikos: discipulador/obreiro de célula também barram (a foreign key
  -- em celula_hierarquia não tem "on delete").
  select coalesce(array_agg(celula order by celula), array[]::text[])
    into v_celulas
    from celula_hierarquia
   where discipulador_id = p_member_id or obreiro_id = p_member_id;

  select exists (select 1 from profiles where member_id = p_member_id) into v_login;

  if v_matriculas > 0 then
    v_itens := array_append(v_itens, v_matriculas || ' matrícula(s) em turma do Trilho do Vencedor');
  end if;
  if v_presencas > 0 then
    v_itens := array_append(v_itens, v_presencas || ' presença(s) de aula no Trilho do Vencedor');
  end if;
  if v_professor > 0 then
    v_itens := array_append(v_itens, v_professor || ' vínculo(s) como professor(a) no Trilho do Vencedor');
  end if;
  if array_length(v_celulas, 1) is not null then
    v_itens := array_append(v_itens,
      'o posto de discipulador(a)/obreiro(a) da(s) célula(s) ' || array_to_string(v_celulas, ', ') ||
      ' (a célula fica sem essa indicação)');
  end if;
  if v_login then
    v_itens := array_append(v_itens,
      'o vínculo com o login do sistema (o acesso em si continua existindo, só deixa de apontar para alguém)');
  end if;

  -- Primeira chamada: nada é apagado, o app mostra a lista e pergunta.
  if not p_forcar and array_length(v_itens, 1) is not null then
    return jsonb_build_object(
      'ok', false,
      'motivo', 'vinculos',
      'nome', v_nome,
      'itens', to_jsonb(v_itens)
    );
  end if;

  if p_forcar then
    update celula_hierarquia set discipulador_id = null where discipulador_id = p_member_id;
    update celula_hierarquia set obreiro_id = null where obreiro_id = p_member_id;

    -- presenças antes das matrículas: attendance_history some em cascata
    -- junto com attendance.
    if to_regclass('public.attendance') is not null then
      execute 'delete from public.attendance where student_id = $1' using p_member_id;
    end if;
    if to_regclass('public.enrollments') is not null then
      execute 'delete from public.enrollments where student_id = $1' using p_member_id;
    end if;
  end if;

  -- O resto (movimentações, frequência, solicitações, profile) já é
  -- "on delete cascade" ou "on delete set null" desde o schema.
  delete from members where id = p_member_id;

  return jsonb_build_object(
    'ok', true,
    'nome', v_nome,
    'matriculas', v_matriculas,
    'presencas', v_presencas,
    'professor', v_professor,
    'celulas', to_jsonb(v_celulas)
  );
end;
$$;

grant execute on function excluir_membro(uuid, boolean) to authenticated;
