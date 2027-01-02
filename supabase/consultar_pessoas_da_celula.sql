-- Quem está cadastrado numa célula.
--
-- Consulta só de leitura: não muda nada no banco. Está escrita para a
-- célula da Nadjane — para usar em outra, troque o texto entre '%...%'
-- na primeira linha de cada bloco. A busca ignora maiúsculas e aceita
-- pedaço do nome ('%nadj%' também acha).
--
-- Rode no SQL Editor do Supabase. Lá você é superusuário, então a RLS
-- não esconde nada: a lista vem completa, inclusive quem está inativo.

-- =====================================================================
-- 0. Antes de tudo: o nome da célula é "Nadjane" mesmo?
--    Às vezes Nadjane é a líder e a célula tem outro nome. Este bloco
--    mostra as duas coisas — a célula que casa com o texto, e a pessoa.
-- =====================================================================
select 'célula' as achei_em, h.celula as nome, null as posicao, h.celula as celula
  from celula_hierarquia h
 where h.celula ilike '%Nadjane%'
union all
select 'pessoa', m.nome, m.posicao, coalesce(m.celula, '(sem célula)')
  from members m
 where m.nome ilike '%Nadjane%'
 order by 1, 2;

-- =====================================================================
-- 1. A ficha da célula: responsáveis, dia, horário e quantas pessoas.
-- =====================================================================
select h.celula,
       d.nome                as discipulador,
       o.nome                as obreiro,
       h.dia_semana,
       h.horario,
       count(*) filter (where m.active)                                    as ativos,
       count(*) filter (where not m.active)                                as fora_da_contagem,
       count(*)                                                            as total_cadastros
  from celula_hierarquia h
  left join members d on d.id = h.discipulador_id
  left join members o on o.id = h.obreiro_id
  left join members m on m.celula = h.celula
 where h.celula ilike '%Nadjane%'
 group by h.celula, d.nome, o.nome, h.dia_semana, h.horario
 order by h.celula;

-- =====================================================================
-- 2. A lista de gente. Ativos primeiro, depois quem saiu da contagem.
-- =====================================================================
select m.numero                                    as "nº",
       m.nome,
       m.tipo,
       m.status_pessoa                             as status,
       coalesce(m.funcao, '—')                     as funcao,
       m.batizado,
       m.encontro,
       to_char(m.nasc, 'DD/MM/YYYY')               as nascimento,
       extract(year from age(m.nasc))::int         as idade,
       m.tel                                       as telefone,
       case when m.active then 'Ativo'
            else coalesce(m.situacao_saida, '—') end as situacao
  from members m
 where m.celula ilike '%Nadjane%'
 order by m.active desc, m.nome;

-- =====================================================================
-- 3. O resumo, para bater com os números da tela do sistema.
--    Só ativos, que é o que o app conta.
-- =====================================================================
select m.status_pessoa                                   as status,
       count(*)                                          as pessoas,
       count(*) filter (where m.tipo = 'Adultos')        as adultos,
       count(*) filter (where m.tipo = 'Jovens')         as jovens,
       count(*) filter (where m.tipo = 'Kids e Juvenis') as kids,
       count(*) filter (where m.batizado = 'Sim')        as batizados
  from members m
 where m.celula ilike '%Nadjane%'
   and m.active
 group by rollup (m.status_pessoa)
 order by m.status_pessoa nulls last;
