-- ===========================================================================
-- Modulo Combustivel - 15/12/2026
-- Execute uma vez no SQL Editor do Supabase. Pode rodar mais de uma vez.
-- ===========================================================================

create table if not exists public.combustivel (
  id            uuid primary key default gen_random_uuid(),
  usuario_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  casa_id       uuid references public.casas (id) on delete cascade,
  data          date not null,
  km            numeric(12, 1) not null check (km >= 0),
  litros        numeric(10, 3) not null check (litros > 0),
  valor         numeric(12, 2) not null check (valor > 0),
  posto         text,
  observacoes   text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists combustivel_casa_data_idx
  on public.combustivel (casa_id, data desc, km desc);

drop trigger if exists cf_casa_combustivel on public.combustivel;
create trigger cf_casa_combustivel
  before insert on public.combustivel
  for each row execute function public.cf_preencher_casa_usuario();

drop trigger if exists cf_atualiza_combustivel on public.combustivel;
create trigger cf_atualiza_combustivel
  before update on public.combustivel
  for each row execute function public.cf_tocar_atualizado_em();

alter table public.combustivel enable row level security;

drop policy if exists cf_combustivel_ver on public.combustivel;
create policy cf_combustivel_ver on public.combustivel
  for select to authenticated
  using (public.cf_e_membro(casa_id));

drop policy if exists cf_combustivel_incluir on public.combustivel;
create policy cf_combustivel_incluir on public.combustivel
  for insert to authenticated
  with check (public.cf_e_membro(casa_id));

drop policy if exists cf_combustivel_alterar on public.combustivel;
create policy cf_combustivel_alterar on public.combustivel
  for update to authenticated
  using (public.cf_e_membro(casa_id))
  with check (public.cf_e_membro(casa_id));

drop policy if exists cf_combustivel_apagar on public.combustivel;
create policy cf_combustivel_apagar on public.combustivel
  for delete to authenticated
  using (public.cf_e_admin(casa_id));

grant select, insert, update, delete on public.combustivel to authenticated;

-- Historico: inclui abastecimentos -------------------------------------------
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
  elsif tg_table_name = 'combustivel' then
    v_desc := to_char(coalesce((v_linha->>'litros')::numeric, 0), 'FM999999990.000') || ' l · R$ ' ||
              to_char(coalesce((v_linha->>'valor')::numeric, 0), 'FM9999999990.00') ||
              coalesce(' · ' || nullif(btrim(coalesce(v_linha->>'posto', '')), ''), '');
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

drop trigger if exists cf_historico_combustivel on public.combustivel;
create trigger cf_historico_combustivel
  after insert or update or delete on public.combustivel
  for each row execute function public.cf_registrar_historico();
