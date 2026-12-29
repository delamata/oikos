-- Promove visitantes (ou frequentadores) a Membro em lote, registrando a
-- mudança em movimentações como se tivesse sido feita pela tela.
--
-- Por que não basta `update members set posicao = 'Membro'`:
--   • `posicao` é derivada — o gatilho members_posicao_sync a recalcula a
--     partir de `status_pessoa` e `funcao` (ver add_hierarquia_status.sql).
--     Quem manda é `status_pessoa`.
--   • Nada no banco registra movimentação: quem grava é o app. Sem o
--     insert abaixo, a promoção não aparece no histórico da pessoa nem
--     em "Avançaram na jornada" nos Relatórios.
--
-- Rode no SQL Editor do Supabase. Troque a lista de matrículas na CTE
-- `alvo` — é o número que aparece na primeira coluna do Cadastro.

-- ---------------------------------------------------------------------
-- 1. Confira quem vai mudar (rode sozinho primeiro)
-- ---------------------------------------------------------------------
select numero, nome, celula, status_pessoa, funcao, posicao
from members
where numero in (273, 275, 276, 279, 280, 281, 282)
order by numero;

-- ---------------------------------------------------------------------
-- 2. Promove. É uma instrução só: ou vale tudo, ou não vale nada.
--    Quem já é Membro fica de fora, então rodar duas vezes não duplica
--    nada no histórico.
-- ---------------------------------------------------------------------
with alvo as (
  select id, posicao, status_pessoa
  from members
  where numero in (273, 275, 276, 279, 280, 281, 282)
    and status_pessoa is distinct from 'Membro'
),
atualizados as (
  update members m
     set status_pessoa = 'Membro'
    from alvo a
   where m.id = a.id
  returning m.id
)
insert into movimentacoes (member_id, campo, valor_anterior, valor_novo)
select a.id, 'status_pessoa', a.status_pessoa, 'Membro'
  from alvo a join atualizados u on u.id = a.id
union all
select a.id, 'posicao', a.posicao, 'Membro'
  from alvo a join atualizados u on u.id = a.id;

-- ---------------------------------------------------------------------
-- 3. Confira o resultado
-- ---------------------------------------------------------------------
select numero, nome, celula, status_pessoa, funcao, posicao
from members
where numero in (273, 275, 276, 279, 280, 281, 282)
order by numero;

-- ---------------------------------------------------------------------
-- Variante: todos os visitantes de uma célula, sem listar matrícula.
-- Troque o nome da célula e use esta CTE `alvo` no lugar da de cima.
-- ---------------------------------------------------------------------
-- with alvo as (
--   select id, posicao, status_pessoa
--   from members
--   where celula = 'Edvaldo e Paula'
--     and active
--     and situacao_saida = 'ativo'
--     and status_pessoa = 'Visitante'
-- ), ...
