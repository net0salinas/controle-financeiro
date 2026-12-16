-- ============================================================
-- CORRECAO UNICA: parcelas FUTURAS que nasceram marcadas como PAGAS
-- ============================================================
--
-- Ate a versao 1.22.2 (desktop) / 1.24.2 (mobile), ao salvar um
-- lancamento parcelado com situacao "Pago", o aplicativo copiava a
-- situacao e a data de pagamento para TODAS as parcelas criadas,
-- inclusive as dos meses futuros. A partir da 1.22.3 / 1.24.3 somente
-- a parcela atual herda a situacao; as futuras nascem "A pagar".
--
-- Este script desmarca as parcelas FUTURAS (data posterior a hoje) dos
-- parcelamentos criados pelo formulario que ficaram como pagas.
-- As parcelas do mes atual e passadas NAO sao tocadas.
--
-- COMO USAR (Supabase > Database > SQL Editor):
--   1. Copie e rode o BLOCO 1 (previsualizacao) e confira o que sera
--      desmarcado (deve listar as parcelas de 2027 em diante, por ex.).
--   2. Se estiver certo, copie e rode o BLOCO 2 (update).
-- ============================================================

-- ------------------------------------------------------------
-- BLOCO 1 - PREVISUALIZACAO (somente leitura)
-- ------------------------------------------------------------
select
  t.grupo_parcela                                   as grupo,
  min(t.descricao) over (partition by t.grupo_parcela) as descricao,
  t.parcela_numero,
  t.parcela_total,
  t.data,
  t.valor,
  t.status,
  t.data_pagamento
from public.transacoes t
where t.importado = false
  and t.grupo_parcela is not null
  and t.parcela_total > 1
  and t.status = 'pago'
  and t.data > current_date
order by t.data, t.descricao;

-- ------------------------------------------------------------
-- BLOCO 2 - APLICAR (desmarca as parcelas futuras)
-- ------------------------------------------------------------
update public.transacoes t
set status = 'pendente',
    data_pagamento = null
where t.importado = false
  and t.grupo_parcela is not null
  and t.parcela_total > 1
  and t.status = 'pago'
  and t.data > current_date;

-- ------------------------------------------------------------
-- CONFERENCIA (opcional): deve retornar 0 linhas
-- ------------------------------------------------------------
-- select count(*) as futuras_ainda_pagas
-- from public.transacoes t
-- where t.importado = false
--   and t.grupo_parcela is not null
--   and t.parcela_total > 1
--   and t.status = 'pago'
--   and t.data > current_date;
