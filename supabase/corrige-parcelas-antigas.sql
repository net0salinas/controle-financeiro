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
-- Regra antiga: cada parcela normal = base (valor digitado / N, arredondado
-- para baixo) e a ULTIMA parcela = base + resto (para fechar o total).
-- Recuperando o valor digitado (X):
--   X = valor da parcela normal x (N - 1) + valor da ULTIMA parcela
-- Isso vale tanto para grupos completos (1..N) quanto para grupos criados
-- com "esta na parcela" (so as parcelas restantes existem).
--
-- Importacoes de fatura (planilha) NAO sao tocadas: elas usam a coluna
-- "importado = true" e ja tinham os valores corretos de cada parcela.
--
-- COMO USAR (Supabase > Database > SQL Editor):
--
-- 1. Ajuste o "corte" abaixo (aparece nos 3 passos) para o momento em que
--    voce terminou de atualizar os aplicativos para a versao nova
--    (1.22.2 desktop / 1.24.2 mobile). Tudo criado ANTES desse momento
--    seguiu a regra antiga; tudo DEPOIS ja segue a regra nova e nao pode
--    ser alterado. Sugestao: '2026-12-16 15:30:00-03'.
--
-- 2. Rode o PASSO 1 (previsualizacao) e confira a lista: cada linha mostra
--    a compra, quantas parcelas existem, o valor atual de cada uma e o
--    valor corrigido. Ex.: 6 parcelas de 16,00 viram 6 de 96,00.
--    A coluna "atencao" marca grupos em que todas as parcelas tem o mesmo
--    valor — nesses casos confira se o valor corrigido faz sentido (o
--    valor multiplicado) antes de aplicar.
--
-- 3. Se a lista estiver certa, rode o PASSO 2 (update) e depois o
--    PASSO 3 (conferencia: cada grupo deve ficar com todas as parcelas
--    iguais).
-- ============================================================

-- ------------------------------------------------------------
-- PASSO 1 - PREVISUALIZACAO (rode e confira antes de aplicar)
-- ------------------------------------------------------------
with corte as (
  select timestamptz '2026-12-16 15:30:00-03' as momento
),
grupos as (
  select
    t.grupo_parcela                                                    as grupo,
    max(t.parcela_total)                                               as parcela_total,
    count(*)                                                           as registros,
    min(t.valor)                                                       as valor_atual_menor,
    max(t.valor)                                                       as valor_atual_maior,
    max(case when t.parcela_numero = t.parcela_total then t.valor end) as valor_ultima,
    min(case when t.parcela_numero < t.parcela_total then t.valor end) as valor_normal,
    min(t.descricao)                                                   as descricao,
    max(t.data)                                                        as ultima_parcela,
    max(t.criado_em)                                                   as criado_ate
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
  case
    when g.valor_normal is null then null
    else round(g.valor_normal * (g.parcela_total - 1) + coalesce(g.valor_ultima, g.valor_normal), 2)
  end as novo_valor,
  case
    when g.valor_normal is null then 'confira: so a ultima parcela existe (nao sera alterada)'
    when g.valor_atual_menor = g.valor_atual_maior then 'confira: todas iguais'
    else 'ok'
  end as atencao,
  g.ultima_parcela,
  g.criado_ate
from grupos g
order by g.criado_ate desc;

-- (Opcional) Para ver tambem os grupos IMPORTADOS (nao sao alterados):
-- select min(descricao) as descricao, max(parcela_total) as parcela_total,
--        count(*) as registros, min(valor) as valor_por_parcela,
--        round(sum(valor), 2) as total
-- from public.transacoes
-- where importado = true and grupo_parcela is not null and parcela_total > 1
-- group by grupo_parcela order by descricao;

-- ------------------------------------------------------------
-- PASSO 2 - APLICAR (descomente e rode depois de conferir o passo 1)
-- ------------------------------------------------------------
-- with corte as (
--   select timestamptz '2026-12-16 15:30:00-03' as momento
-- ),
-- grupos as (
--   select
--     t.grupo_parcela                                                    as grupo,
--     max(t.parcela_total)                                               as parcela_total,
--     max(case when t.parcela_numero = t.parcela_total then t.valor end) as valor_ultima,
--     min(case when t.parcela_numero < t.parcela_total then t.valor end) as valor_normal
--   from public.transacoes t, corte c
--   where t.importado = false
--     and t.grupo_parcela is not null
--     and t.parcela_total > 1
--     and t.criado_em < c.momento
--   group by t.grupo_parcela
--   having min(case when t.parcela_numero < t.parcela_total then t.valor end) is not null
-- )
-- update public.transacoes t
-- set valor = round(g.valor_normal * (g.parcela_total - 1) + coalesce(g.valor_ultima, g.valor_normal), 2)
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
--  ou edite as parcelas na tela Lancamentos.)
