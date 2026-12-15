-- ===========================================================================
-- Correcao 15/12/2026: historico nao quebra exclusao em cascata de casa/categorias
-- Execute uma vez no SQL Editor do Supabase. Pode rodar quantas vezes quiser.
-- ===========================================================================
create or replace function public.cf_registrar_historico()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_linha jsonb;
  v_casa uuid;
  v_usuario uuid := auth.uid();
  v_acao text;
  v_desc text;
  v_registro text;
begin
  if tg_op = 'INSERT' then
    v_linha := to_jsonb(new);
    v_acao := 'criar';
  elsif tg_op = 'UPDATE' then
    v_linha := to_jsonb(new);
    v_acao := 'alterar';
  else
    v_linha := to_jsonb(old);
    v_acao := 'excluir';
  end if;

  -- Importacao/limpeza da planilha nao poluem o historico.
  if tg_table_name in ('transacoes', 'receitas')
     and coalesce((v_linha->>'importado')::boolean, false) then
    return null;
  end if;

  v_casa := nullif(v_linha->>'casa_id', '')::uuid;
  v_registro := v_linha->>'id';

  -- Sem casa (ou casa sendo apagada em cascata) nao ha o que registrar.
  if v_casa is null then
    return null;
  end if;
  if not exists (select 1 from public.casas c where c.id = v_casa) then
    return null;
  end if;

  if tg_table_name in ('transacoes', 'receitas', 'reserva_movimentos') then
    v_desc := coalesce(nullif(btrim(coalesce(v_linha->>'descricao', '')), ''), tg_table_name);
    v_desc := v_desc || ' · R$ ' || to_char(coalesce((v_linha->>'valor')::numeric, 0), 'FM9999999990.00');
    if tg_table_name = 'receitas'
       and nullif(btrim(coalesce(v_linha->>'pessoa', '')), '') is not null then
      v_desc := v_desc || ' · ' || (v_linha->>'pessoa');
    end if;
  elsif tg_table_name = 'contas_fixas' then
    v_desc := coalesce(v_linha->>'nome', 'Conta fixa') || ' · R$ ' ||
              to_char(coalesce((v_linha->>'valor')::numeric, 0), 'FM9999999990.00');
  elsif tg_table_name = 'cartoes' then
    v_desc := coalesce(v_linha->>'nome', 'Cartao');
  elsif tg_table_name = 'categorias' then
    v_desc := coalesce(v_linha->>'nome', 'Categoria');
  elsif tg_table_name = 'reserva_config' then
    v_desc := 'Meta da reserva · R$ ' ||
              to_char(coalesce((v_linha->>'meta')::numeric, 0), 'FM9999999990.00');
  else
    v_desc := tg_table_name;
  end if;

  begin
    insert into public.historico (casa_id, usuario_id, acao, tabela, registro_id, descricao)
    values (v_casa, v_usuario, v_acao, tg_table_name, v_registro, v_desc);
  exception
    when foreign_key_violation then
      null;
  end;
  return null;
end;
$$;
