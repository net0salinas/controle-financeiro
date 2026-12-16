-- ============================================================
-- CORRECAO UNICA: parcelas criadas pela REGRA ANTIGA (1.22.1 ou
-- anterior no desktop / 1.24.1 ou anterior no mobile)
-- ============================================================
--
-- Na regra antiga, ao lancar uma compra parcelada pelo formulario o
-- aplicativo entendia o valor digitado como o TOTAL da compra e dividia
-- pelo numero de parcelas. O valor que a pessoa digitava, na verdade, era
-- o valor de CADA parcela.
--
-- Como na regra antiga a soma das parcelas gravadas era exatamente o
-- valor digitado, a correcao e: novo valor de cada parcela do grupo =
-- SOMA das parcelas do grupo.
--
-- Importacoes de fatura (planilha) NAO sao tocadas: elas usam a coluna
-- "importado = true" e ja tinham os valores corretos de cada parcela.
--
-- COMO USAR (Supabase > Database > SQL Editor):
--
-- 1. Ajuste o :corte abaixo para um momento ANTES de voce atualizar os
--    aplicativos para a versao nova (1.22.2 desktop / 1.24.2 mobile).
--    Sugestao: '2026-12-16 09:00:00-03' (16/12/2026, 9h da manha).
--    Assim, lancamentos parcelados criados DEPOIS da atualizacao
--    (que ja seguem a regra nova) nao sao alterados.
--
-- 2. Rode primeiro o PASSO 1 (previsualizacao). Confira a lista: cada
--    linha mostra o grupo, quantos registros tem, o valor atual de cada
--    parcela e o valor corrigido (soma do grupo). Ex.: 12 parcelas de
--    65,33 viram 12 parcelas de 784,00.
--
-- 3. Se a lista estiver certa, rode o PASSO 2 (update) e depois o
--    PASSO 3 (conferencia). O script pode ser rodado mais de uma vez
--    sem prejuizo: grupos ja corrigidos continuam com a soma correta
--    (valor x N = soma), desde que o :corte nao alcance lancamentos
--    novos criados na regra nova.
-- ============================================================

-- ------------------------------------------------------------
-- PASSO 1 - PREVISUALIZACAO (rode e confira antes de aplicar)
-- ------------------------------------------------------------
with corte as (
  select timestamptz '2026-12-16 09:00:00-03' as momento
),
grupos as (
  select
    t.grupo_parcela                          as grupo,
    max(t.parcela_total)                     as parcela_total,
    count(*)                                 as registros,
    round(sum(t.valor), 2)                   as novo_valor,
    min(t.valor)                             as valor_atual_menor,
    max(t.valor)                             as valor_atual_maior,
    min(t.descricao)                         as descricao,
    max(t.data)                              as ultima_parcela,
    max(t.criado_em)                         as criado_ate
  from public.transacoes t, corte c
  where t.importado = false
    and t.grupo_parcela is not null
    and t.parcela_total > 1
    and t.criado_em < c.momento
  group by t.grupo_parcela
)
select
  g.grupo,
  g.descricao,
  g.parcela_total,
  g.registros,
  g.valor_atual_menor,
  g.valor_atual_maior,
  g.novo_valor,
  g.ultima_parcela,
  g.criado_ate
from grupos g
order by g.criado_ate desc;

-- ------------------------------------------------------------
-- PASSO 2 - APLICAR (descomente e rode depois de conferir o passo 1)
-- ------------------------------------------------------------
-- with corte as (
--   select timestamptz '2026-12-16 09:00:00-03' as momento
-- ),
-- grupos as (
--   select
--     t.grupo_parcela as grupo,
--     round(sum(t.valor), 2) as novo_valor
--   from public.transacoes t, corte c
--   where t.importado = false
--     and t.grupo_parcela is not null
--     and t.parcela_total > 1
--     and t.criado_em < c.momento
--   group by t.grupo_parcela
-- )
-- update public.transacoes t
-- set valor = g.novo_valor
-- from grupos g
-- where t.grupo_parcela = g.grupo;

-- ------------------------------------------------------------
-- PASSO 3 - CONFERENCIA (cada grupo deve ter todas as parcelas iguais)
-- ------------------------------------------------------------
-- select
--   t.grupo_parcela,
--   min(t.descricao) as descricao,
--   max(t.parcela_total) as parcela_total,
--   count(*) as registros,
--   count(distinct t.valor) as valores_diferentes,
--   min(t.valor) as valor_por_parcela,
--   round(sum(t.valor), 2) as total_da_compra
-- from public.transacoes t
-- where t.importado = false
--   and t.grupo_parcela is not null
--   and t.parcela_total > 1
-- group by t.grupo_parcela
-- having count(distinct t.valor) > 1;
-- (Se algum grupo ainda aparecer aqui com valores diferentes, informe
--  no Suporte/observacoes ou edite as parcelas na tela Lancamentos.)
