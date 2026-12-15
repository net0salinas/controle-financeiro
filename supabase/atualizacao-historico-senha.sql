-- ===========================================================================
-- Atualizacao 15/12/2026: troca de senha no primeiro login e historico
-- Pode ser executada mais de uma vez com seguranca.
-- ===========================================================================

-- 1. Primeiro login (senha provisoria criada pelo Administrador) ------------
alter table public.logins add column if not exists primeiro_login boolean not null default false;

create or replace function public.cf_primeiro_login()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select l.primeiro_login from public.logins l where l.usuario_id = auth.uid()),
    false
  );
$$;

create or replace function public.cf_limpar_primeiro_login()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.logins set primeiro_login = false where usuario_id = auth.uid();
end;
$$;

create or replace function public.cf_marcar_senha_provisoria(p_usuario uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_casa uuid;
  v_alvo uuid;
begin
  v_casa := public.cf_casa_do_usuario();
  if v_casa is null or not public.cf_e_admin(v_casa) then
    raise exception 'Apenas Administradores podem marcar senha provisoria.';
  end if;
  select m.casa_id into v_alvo
    from public.casas_membros m
   where m.usuario_id = p_usuario
   limit 1;
  if v_alvo is distinct from v_casa then
    raise exception 'Pessoa nao pertence a sua casa.';
  end if;
  perform public.cf_garantir_login(p_usuario, null);
  update public.logins set primeiro_login = true where usuario_id = p_usuario;
end;
$$;

revoke all on function public.cf_primeiro_login() from public, anon;
revoke all on function public.cf_limpar_primeiro_login() from public, anon;
revoke all on function public.cf_marcar_senha_provisoria(uuid) from public, anon;
grant execute on function public.cf_primeiro_login() to authenticated;
grant execute on function public.cf_limpar_primeiro_login() to authenticated;
grant execute on function public.cf_marcar_senha_provisoria(uuid) to authenticated;

-- 2. Historico de operacoes -------------------------------------------------
create table if not exists public.historico (
  id           uuid primary key default gen_random_uuid(),
  casa_id      uuid references public.casas (id) on delete cascade,
  usuario_id   uuid references auth.users (id) on delete set null,
  acao         text not null check (acao in ('criar', 'alterar', 'excluir')),
  tabela       text not null,
  registro_id  text,
  descricao    text,
  criado_em    timestamptz not null default now()
);

create index if not exists historico_casa_data_idx
  on public.historico (casa_id, criado_em desc);

alter table public.historico enable row level security;

drop policy if exists cf_historico_ver on public.historico;
create policy cf_historico_ver on public.historico
  for select to authenticated
  using (public.cf_e_membro(casa_id));

revoke all on public.historico from anon, authenticated;
grant select on public.historico to authenticated;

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

  insert into public.historico (casa_id, usuario_id, acao, tabela, registro_id, descricao)
  values (v_casa, v_usuario, v_acao, tg_table_name, v_registro, v_desc);
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['categorias', 'cartoes', 'contas_fixas', 'transacoes', 'receitas', 'reserva_movimentos', 'reserva_config']
  loop
    execute format('drop trigger if exists cf_historico_%s on public.%I', t, t);
    execute format(
      'create trigger cf_historico_%s after insert or update or delete on public.%I for each row execute function public.cf_registrar_historico()',
      t, t
    );
  end loop;
end;
$$;

create or replace function public.cf_historico(p_dias integer default 90, p_limite integer default 200)
returns table (
  id uuid,
  criado_em timestamptz,
  usuario_id uuid,
  usuario text,
  acao text,
  tabela text,
  descricao text
)
language sql
stable
security definer
set search_path = public
as $$
  with minha_casa as (select public.cf_casa_do_usuario() as casa_id)
  select h.id,
         h.criado_em,
         h.usuario_id,
         coalesce(nullif(btrim(m.nome), ''), split_part(u.email, '@', 1), 'Alguém') as usuario,
         h.acao,
         h.tabela,
         h.descricao
  from public.historico h
  join minha_casa mc on h.casa_id = mc.casa_id
  left join public.casas_membros m on m.casa_id = h.casa_id and m.usuario_id = h.usuario_id
  left join auth.users u on u.id = h.usuario_id
  where h.criado_em >= now() - make_interval(days => greatest(1, least(coalesce(p_dias, 90), 365)))
  order by h.criado_em desc
  limit greatest(1, least(coalesce(p_limite, 200), 500));
$$;

revoke all on function public.cf_historico(integer, integer) from public, anon;
grant execute on function public.cf_historico(integer, integer) to authenticated;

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
