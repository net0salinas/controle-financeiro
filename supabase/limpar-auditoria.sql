-- ===========================================================================
-- ATENÇÃO: use este arquivo SOMENTE no projeto do CONTROLE FINANCEIRO.
--
-- Ele remove os objetos do Auditoria TI que foram criados por engano nesse
-- projeto (quando o schema.sql do Auditoria foi colado no lugar do schema do
-- financeiro). Não apaga nada do controle financeiro.
--
-- Se você já tem o Financeiro com dados, NÃO execute: crie um projeto novo.
-- ===========================================================================

drop trigger if exists ao_criar_usuario on auth.users;

drop function if exists public.criar_perfil_novo_usuario() cascade;
drop function if exists public.dashboard_nuvem(uuid) cascade;
drop function if exists public.dashboard_nuvem() cascade;
drop function if exists public.registrar_auditoria(jsonb) cascade;
drop function if exists public.listar_auditorias(date, date, text, uuid, text, integer, integer, text, text) cascade;
drop function if exists public.listar_auditorias(date, date, text, uuid, text, integer, integer) cascade;
drop function if exists public.painel_diretoria(date, date, uuid) cascade;
drop function if exists public.mover_auditorias(uuid[], uuid) cascade;
drop function if exists public.baixar_auditorias(uuid[]) cascade;
drop function if exists public.excluir_auditorias(uuid[]) cascade;
drop function if exists public.registrar_verificacao(text) cascade;
drop function if exists public.listar_verificacoes(integer) cascade;
drop function if exists public.criar_pasta(text) cascade;
drop function if exists public.renomear_pasta(uuid, text) cascade;
drop function if exists public.excluir_pasta(uuid) cascade;
drop function if exists public.meu_papel() cascade;
drop function if exists public.marcar_senha_alterada() cascade;

drop view if exists public.ultimas_auditorias cascade;
drop view if exists public.pastas_com_total cascade;

drop table if exists public.verificacoes cascade;
drop table if exists public.auditoria_itens cascade;
drop table if exists public.auditorias cascade;
drop table if exists public.pastas cascade;
drop table if exists public.perfis cascade;

-- Depois deste arquivo, rode o supabase/schema.sql do Controle Financeiro.
