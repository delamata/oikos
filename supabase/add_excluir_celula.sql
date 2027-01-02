-- Excluir célula (Administração → Células → Editar célula → Excluir
-- célula). Só Pastor/administrador pode.
--
-- A primeira versão desta função recusava a exclusão quando a célula
-- tinha gente ou histórico de frequência: "Essa célula ainda tem N
-- pessoa(s) cadastrada(s). Transfira-as para outra célula antes de
-- excluir." Na prática isso travava até célula que a tela mostrava
-- vazia — a tela conta só quem está ativo, a função contava todas as
-- linhas, inclusive inativos e transferidos que ninguém vê ali.
--
-- Agora a célula pode ser excluída, e quem estava nela passa para
-- "Sem célula definida" — a fila de Administração → Sem célula, de onde
-- o administrador aloca cada pessoa depois. Nada de cadastro se perde.
--
-- Como em excluir_membro(), a função trabalha em dois tempos:
--   p_forcar = false (padrão) → não apaga nada; devolve
--       { "ok": false, "itens": [...] } com o que vai acontecer,
--       para o app perguntar antes;
--   p_forcar = true           → faz de verdade.
--
-- O que é apagado junto, e não volta: os encontros de frequência da
-- célula e as presenças lançadas neles (celula_encontros /
-- presencas_celula apontam para a célula pelo nome). O histórico
-- importado da planilha antiga (frequencia_historico) não tem chave
-- estrangeira e fica guardado, com o nome da célula como texto.
--
-- Rode uma vez no SQL Editor do Supabase, depois de add_frequencia.sql.

-- A função grava celula = null em members. Sem isso o banco recusa com
-- members_celula_required_check (veja permitir_membro_sem_celula.sql);
-- repetir o drop aqui deixa este arquivo funcionar sozinho.
alter table members drop constraint if exists members_celula_required_check;

-- A versão antiga tinha outra assinatura (um argumento só). Sem o drop,
-- as duas conviveriam e a chamada do app ficaria ambígua.
drop function if exists excluir_celula(text);

create or replace function excluir_celula(p_celula text, p_forcar boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_pessoas int := 0;
  v_ativas int := 0;
  v_encontros int := 0;
  v_presencas int := 0;
  v_historico int := 0;
  v_itens text[] := array[]::text[];
begin
  if not coalesce((select is_full from meu_perfil()), false) then
    raise exception 'Só Pastor ou administrador pode excluir células.';
  end if;
  if not exists (select 1 from celula_hierarquia where celula = p_celula) then
    raise exception 'Célula não encontrada: %', p_celula;
  end if;

  select count(*), count(*) filter (where active)
    into v_pessoas, v_ativas
    from members where celula = p_celula;

  select count(*) into v_encontros from celula_encontros where celula = p_celula;

  select count(*) into v_presencas
    from presencas_celula pc
    join celula_encontros e on e.id = pc.encontro_id
   where e.celula = p_celula;

  if to_regclass('public.frequencia_historico') is not null then
    execute 'select count(*) from public.frequencia_historico where celula = $1'
      into v_historico using p_celula;
  end if;

  if v_pessoas > 0 then
    v_itens := array_append(v_itens,
      v_pessoas || ' pessoa(s) passam para "Sem célula definida"' ||
      case when v_ativas < v_pessoas
           then ' — ' || v_ativas || ' ativa(s) e ' || (v_pessoas - v_ativas) || ' fora da contagem (inativo, transferido ou perdido), que a tela não mostra'
           else '' end);
  end if;
  if v_encontros > 0 then
    v_itens := array_append(v_itens,
      v_encontros || ' encontro(s) de frequência e ' || v_presencas || ' presença(s) apagados para sempre');
  end if;
  if v_historico > 0 then
    v_itens := array_append(v_itens,
      v_historico || ' linha(s) do histórico da planilha antiga continuam guardadas, com o nome da célula como texto');
  end if;

  -- Primeira chamada: nada muda, o app mostra a lista e pergunta.
  if not p_forcar and array_length(v_itens, 1) is not null then
    return jsonb_build_object(
      'ok', false,
      'motivo', 'vinculos',
      'celula', p_celula,
      'itens', to_jsonb(v_itens)
    );
  end if;

  if p_forcar then
    -- A movimentação entra antes do update, que é quando ainda dá para
    -- ler a célula anterior de cada pessoa.
    insert into movimentacoes (member_id, campo, valor_anterior, valor_novo)
      select id, 'celula', celula, null from members where celula = p_celula;

    update members set celula = null where celula = p_celula;

    delete from presencas_celula
     where encontro_id in (select id from celula_encontros where celula = p_celula);
    delete from celula_encontros where celula = p_celula;
  end if;

  delete from celula_hierarquia where celula = p_celula;

  return jsonb_build_object(
    'ok', true,
    'celula', p_celula,
    'pessoas', v_pessoas,
    'encontros', v_encontros,
    'presencas', v_presencas
  );
end;
$$;

grant execute on function excluir_celula(text, boolean) to authenticated;

-- Conferência (opcional): o que uma exclusão levaria junto, sem fazer
-- nada — é a chamada sem forçar.
-- select excluir_celula('Nadjane');
