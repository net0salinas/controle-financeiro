-- ===========================================================================
-- Controle Financeiro — esquema do Supabase (v1.13)
--
-- Como usar: Database > SQL Editor, cole este arquivo inteiro e execute.
-- Pode ser executado novamente sem erro: ele cria o que falta e migra os
-- dados que já existiam.
--
-- Regras:
--   - Os dados pertencem a uma CASA (grupo familiar). Cada usuário pertence a
--     uma casa e enxerga tudo o que é dela.
--   - Quem não é membro não vê nem altera nada (RLS).
--   - usuario_id continua registrando quem criou o registro.
--   - Anexos ficam no Storage (balde privado "anexos"), na pasta da casa.
-- ===========================================================================

-- 0. Funções básicas -------------------------------------------------------
create or replace function public.cf_tocar_atualizado_em()
returns trigger
language plpgsql
as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;

-- 1. Casas (grupo familiar) ------------------------------------------------
-- Gera um código de convite curto e único. É plpgsql para não validar a
-- tabela casas na criação (ela ainda não existe na primeira execução).
create or replace function public.cf_codigo_convite()
returns text
language plpgsql
as $$
declare
  v text;
begin
  loop
    v := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.casas where codigo_convite = v);
  end loop;
  return v;
end;
$$;

create table if not exists public.casas (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null default 'Minha casa',
  dono_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  codigo_convite  text not null unique default public.cf_codigo_convite(),
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);

create table if not exists public.casas_membros (
  casa_id     uuid not null references public.casas (id) on delete cascade,
  usuario_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  papel       text not null default 'membro' check (papel in ('dono', 'membro')),
  nome        text,
  criado_em   timestamptz not null default now(),
  primary key (casa_id, usuario_id)
);

-- Cada usuário pertence a uma única casa.
create unique index if not exists casas_membros_usuario_uk
  on public.casas_membros (usuario_id);

-- 2. Tabelas de dados ------------------------------------------------------
create table if not exists public.categorias (
  id             uuid primary key default gen_random_uuid(),
  usuario_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  casa_id        uuid references public.casas (id) on delete cascade,
  nome           text not null,
  cor            text not null default '#2457c5',
  tipo           text not null default 'despesa' check (tipo in ('despesa', 'receita')),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);

create table if not exists public.cartoes (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  casa_id         uuid references public.casas (id) on delete cascade,
  nome            text not null,
  banco           text,
  limite          numeric(12, 2),
  dia_fechamento  integer not null default 15 check (dia_fechamento between 1 and 28),
  dia_vencimento  integer not null default 22 check (dia_vencimento between 1 and 28),
  ativo           boolean not null default true,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);

create table if not exists public.contas_fixas (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  casa_id         uuid references public.casas (id) on delete cascade,
  nome            text not null,
  categoria_id    uuid references public.categorias (id) on delete set null,
  valor           numeric(12, 2) not null default 0,
  dia_vencimento  integer not null default 5 check (dia_vencimento between 1 and 31),
  ativo           boolean not null default true,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);

create table if not exists public.transacoes (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  casa_id           uuid references public.casas (id) on delete cascade,
  data              date not null,
  descricao         text not null,
  categoria_id      uuid references public.categorias (id) on delete set null,
  valor             numeric(12, 2) not null check (valor > 0),
  forma             text not null default 'pix'
                    check (forma in ('pix', 'debito', 'credito', 'dinheiro', 'boleto', 'folha', 'va', 'vale')),
  cartao_id         uuid references public.cartoes (id) on delete set null,
  status            text not null default 'pendente' check (status in ('pago', 'pendente')),
  data_pagamento    date,
  parcela_numero    integer,
  parcela_total     integer,
  grupo_parcela     uuid,
  conta_fixa_id     uuid references public.contas_fixas (id) on delete set null,
  pessoa            text,
  assinatura        boolean not null default false,
  nota_mercado      boolean not null default false,
  codigo_pagamento  text,
  anexo_nome        text,
  anexo_caminho     text,
  observacoes       text,
  criado_em         timestamptz not null default now(),
  atualizado_em     timestamptz not null default now()
);

create table if not exists public.receitas (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  casa_id         uuid references public.casas (id) on delete cascade,
  tipo            text not null default 'outro' check (tipo in ('salario', 'va', 'vale', 'outro')),
  descricao       text,
  valor           numeric(12, 2) not null check (valor > 0),
  data_prevista   date not null,
  data_recebida   date,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);

create table if not exists public.reserva_movimentos (
  id             uuid primary key default gen_random_uuid(),
  usuario_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  casa_id        uuid references public.casas (id) on delete cascade,
  data           date not null,
  tipo           text not null check (tipo in ('entrada', 'saida')),
  valor          numeric(12, 2) not null check (valor > 0),
  descricao      text,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);

-- Uma linha por casa.
create table if not exists public.reserva_config (
  id             uuid primary key default gen_random_uuid(),
  casa_id        uuid references public.casas (id) on delete cascade,
  meta           numeric(12, 2) not null default 0,
  atualizado_em  timestamptz not null default now()
);

-- 2b. Colunas novas em bancos que já existiam (seguro executar de novo) -----
-- casa_id em todas as tabelas de dados.
alter table public.categorias         add column if not exists casa_id uuid references public.casas (id) on delete cascade;
alter table public.cartoes            add column if not exists casa_id uuid references public.casas (id) on delete cascade;
alter table public.contas_fixas       add column if not exists casa_id uuid references public.casas (id) on delete cascade;
alter table public.transacoes         add column if not exists casa_id uuid references public.casas (id) on delete cascade;
alter table public.receitas           add column if not exists casa_id uuid references public.casas (id) on delete cascade;
alter table public.reserva_movimentos add column if not exists casa_id uuid references public.casas (id) on delete cascade;
alter table public.reserva_config     add column if not exists casa_id uuid references public.casas (id) on delete cascade;

-- Novas colunas de pagamento e anexo.
alter table public.transacoes add column if not exists pessoa text;
alter table public.transacoes add column if not exists assinatura boolean not null default false;
alter table public.transacoes add column if not exists nota_mercado boolean not null default false;
alter table public.transacoes add column if not exists data_pagamento date;
alter table public.transacoes add column if not exists codigo_pagamento text;
alter table public.transacoes add column if not exists anexo_nome text;
alter table public.transacoes add column if not exists anexo_caminho text;

-- 3. Índices ---------------------------------------------------------------
create index if not exists transacoes_usuario_data_idx on public.transacoes (usuario_id, data desc);
create index if not exists transacoes_casa_data_idx on public.transacoes (casa_id, data desc);
create index if not exists transacoes_cartao_idx on public.transacoes (cartao_id);
create index if not exists transacoes_conta_fixa_idx on public.transacoes (conta_fixa_id);
create index if not exists receitas_casa_data_idx on public.receitas (casa_id, data_prevista desc);
create index if not exists reserva_movimentos_casa_data_idx on public.reserva_movimentos (casa_id, data desc);

-- 4. Funções de casa --------------------------------------------------------
create or replace function public.cf_casa_do_usuario()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select casa_id from public.casas_membros where usuario_id = auth.uid() limit 1;
$$;

create or replace function public.cf_e_membro(p_casa uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.casas_membros
    where casa_id = p_casa and usuario_id = auth.uid()
  );
$$;

create or replace function public.cf_sou_dono(p_casa uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.casas
    where id = p_casa and dono_id = auth.uid()
  );
$$;

-- Garante uma casa para o usuário (usado no cadastro e ao entrar no app).
create or replace function public.cf_garantir_casa_para(p_usuario uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_casa uuid;
  v_nome text;
begin
  select casa_id into v_casa
  from public.casas_membros
  where usuario_id = p_usuario
  limit 1;
  if v_casa is not null then
    return v_casa;
  end if;

  select coalesce(nullif(split_part(coalesce(email, ''), '@', 1), ''), 'usuário')
  into v_nome
  from auth.users
  where id = p_usuario;

  insert into public.casas (dono_id, nome)
  values (p_usuario, 'Casa de ' || coalesce(v_nome, 'usuário'))
  returning id into v_casa;

  insert into public.casas_membros (casa_id, usuario_id, papel)
  values (v_casa, p_usuario, 'dono')
  on conflict do nothing;

  return v_casa;
end;
$$;

create or replace function public.cf_garantir_casa()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta primeiro.';
  end if;
  return public.cf_garantir_casa_para(auth.uid());
end;
$$;

-- 5. Migração dos dados que já existiam ------------------------------------
-- 5a. Cria uma casa para cada usuário do projeto que ainda não tem.
do $$
declare
  u record;
begin
  for u in select id from auth.users loop
    perform public.cf_garantir_casa_para(u.id);
  end loop;
end;
$$;

-- 5b. Amarra os registros antigos (por usuário) à casa de quem os criou.
update public.categorias t
   set casa_id = (select m.casa_id from public.casas_membros m where m.usuario_id = t.usuario_id limit 1)
 where t.casa_id is null;
update public.cartoes t
   set casa_id = (select m.casa_id from public.casas_membros m where m.usuario_id = t.usuario_id limit 1)
 where t.casa_id is null;
update public.contas_fixas t
   set casa_id = (select m.casa_id from public.casas_membros m where m.usuario_id = t.usuario_id limit 1)
 where t.casa_id is null;
update public.transacoes t
   set casa_id = (select m.casa_id from public.casas_membros m where m.usuario_id = t.usuario_id limit 1)
 where t.casa_id is null;
update public.receitas t
   set casa_id = (select m.casa_id from public.casas_membros m where m.usuario_id = t.usuario_id limit 1)
 where t.casa_id is null;
update public.reserva_movimentos t
   set casa_id = (select m.casa_id from public.casas_membros m where m.usuario_id = t.usuario_id limit 1)
 where t.casa_id is null;

-- 5c. reserva_config antiga era uma linha por usuário (id = auth.uid()).
--     Agora é uma linha por casa.
alter table public.reserva_config drop constraint if exists reserva_config_id_fkey;
alter table public.reserva_config alter column id drop default;
update public.reserva_config r
   set casa_id = (select m.casa_id from public.casas_membros m where m.usuario_id = r.id limit 1)
 where r.casa_id is null;
-- mantém uma linha por casa (a de maior meta)
delete from public.reserva_config a
 using public.reserva_config b
 where a.casa_id is not null
   and a.casa_id = b.casa_id
   and (a.meta < b.meta or (a.meta = b.meta and a.id::text > b.id::text));
update public.reserva_config set id = casa_id where casa_id is not null and id <> casa_id;
alter table public.reserva_config alter column id set default gen_random_uuid();
create unique index if not exists reserva_config_casa_uk on public.reserva_config (casa_id);

-- 5d. Deixa casa_id obrigatório onde já está preenchido.
do $$
declare
  tabela text;
begin
  foreach tabela in array array['categorias', 'cartoes', 'contas_fixas', 'transacoes', 'receitas', 'reserva_movimentos', 'reserva_config']
  loop
    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = tabela and column_name = 'casa_id' and is_nullable = 'YES'
    ) then
      continue;
    end if;
    execute format(
      'do $mig$ begin
         if not exists (select 1 from public.%I where casa_id is null) then
           alter table public.%I alter column casa_id set not null;
         end if;
       end $mig$;',
      tabela, tabela
    );
  end loop;
end;
$$;

-- 5e. Categorias passam a ser únicas por casa (não mais por usuário).
drop index if exists public.categorias_nome_uk;
create unique index if not exists categorias_casa_nome_uk on public.categorias (casa_id, lower(nome));

-- 6. Preenchimento automático da casa e do usuário -------------------------
create or replace function public.cf_preencher_casa_usuario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.casa_id is null then
    new.casa_id := public.cf_casa_do_usuario();
  end if;
  if new.usuario_id is null then
    new.usuario_id := auth.uid();
  end if;
  return new;
end;
$$;

create or replace function public.cf_preencher_casa()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.casa_id is null then
    new.casa_id := public.cf_casa_do_usuario();
  end if;
  return new;
end;
$$;

do $$
declare
  tabela text;
begin
  foreach tabela in array array['categorias', 'cartoes', 'contas_fixas', 'transacoes', 'receitas', 'reserva_movimentos']
  loop
    execute format('drop trigger if exists cf_casa_%s on public.%I', tabela, tabela);
    execute format(
      'create trigger cf_casa_%s before insert on public.%I for each row execute function public.cf_preencher_casa_usuario()',
      tabela, tabela
    );
    execute format('drop trigger if exists cf_atualiza_%s on public.%I', tabela, tabela);
    execute format(
      'create trigger cf_atualiza_%s before update on public.%I for each row execute function public.cf_tocar_atualizado_em()',
      tabela, tabela
    );
  end loop;
end;
$$;

drop trigger if exists cf_casa_reserva_config on public.reserva_config;
create trigger cf_casa_reserva_config
  before insert on public.reserva_config
  for each row execute function public.cf_preencher_casa();

drop trigger if exists cf_atualiza_reserva_config on public.reserva_config;
create trigger cf_atualiza_reserva_config
  before update on public.reserva_config
  for each row execute function public.cf_tocar_atualizado_em();

drop trigger if exists cf_atualiza_casas on public.casas;
create trigger cf_atualiza_casas
  before update on public.casas
  for each row execute function public.cf_tocar_atualizado_em();

-- 7. Segurança por linha (RLS) ---------------------------------------------
do $$
declare
  tabela text;
begin
  foreach tabela in array array['categorias', 'cartoes', 'contas_fixas', 'transacoes', 'receitas', 'reserva_movimentos']
  loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('drop policy if exists cf_%s_dono on public.%I', tabela, tabela);
    execute format('drop policy if exists cf_%s_casa on public.%I', tabela, tabela);
    execute format(
      'create policy cf_%s_casa on public.%I for all to authenticated using (public.cf_e_membro(casa_id)) with check (public.cf_e_membro(casa_id))',
      tabela, tabela
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', tabela);
  end loop;
end;
$$;

alter table public.reserva_config enable row level security;
drop policy if exists cf_reserva_config_dono on public.reserva_config;
drop policy if exists cf_reserva_config_casa on public.reserva_config;
create policy cf_reserva_config_casa on public.reserva_config
  for all to authenticated
  using (public.cf_e_membro(casa_id))
  with check (public.cf_e_membro(casa_id));
grant select, insert, update, delete on public.reserva_config to authenticated;

alter table public.casas enable row level security;
drop policy if exists cf_casas_ver on public.casas;
create policy cf_casas_ver on public.casas
  for select to authenticated
  using (public.cf_e_membro(id));
drop policy if exists cf_casas_alterar on public.casas;
create policy cf_casas_alterar on public.casas
  for update to authenticated
  using (public.cf_sou_dono(id))
  with check (public.cf_sou_dono(id));
grant select, update on public.casas to authenticated;

alter table public.casas_membros enable row level security;
drop policy if exists cf_membros_ver on public.casas_membros;
create policy cf_membros_ver on public.casas_membros
  for select to authenticated
  using (public.cf_e_membro(casa_id));
grant select on public.casas_membros to authenticated;

-- 8. Categorias padrão -----------------------------------------------------
create or replace function public.cf_semear_categorias(p_casa uuid, p_usuario uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.categorias (usuario_id, casa_id, nome, cor, tipo) values
    (p_usuario, p_casa, 'Alimentação',   '#c2410c', 'despesa'),
    (p_usuario, p_casa, 'Moradia',       '#1d4ed8', 'despesa'),
    (p_usuario, p_casa, 'Transporte',    '#0891b2', 'despesa'),
    (p_usuario, p_casa, 'Saúde',         '#be123c', 'despesa'),
    (p_usuario, p_casa, 'Educação',      '#7c3aed', 'despesa'),
    (p_usuario, p_casa, 'Telefonia',     '#0f766e', 'despesa'),
    (p_usuario, p_casa, 'Energia',       '#b45309', 'despesa'),
    (p_usuario, p_casa, 'Água',          '#0369a1', 'despesa'),
    (p_usuario, p_casa, 'Internet',      '#4338ca', 'despesa'),
    (p_usuario, p_casa, 'Entretenimento','#db2777', 'despesa'),
    (p_usuario, p_casa, 'Vestuário',     '#a16207', 'despesa'),
    (p_usuario, p_casa, 'Cosméticos',    '#be185d', 'despesa'),
    (p_usuario, p_casa, 'Automóvel',     '#475569', 'despesa'),
    (p_usuario, p_casa, 'Empréstimo',    '#9f1239', 'despesa'),
    (p_usuario, p_casa, 'Crédito',       '#6d28d9', 'despesa'),
    (p_usuario, p_casa, 'Outros',        '#64748b', 'despesa'),
    (p_usuario, p_casa, 'Salário',       '#15803d', 'receita'),
    (p_usuario, p_casa, 'Vale alimentação', '#0d9488', 'receita'),
    (p_usuario, p_casa, 'Vale',          '#65a30d', 'receita')
  on conflict do nothing;
$$;

create or replace function public.cf_criar_categorias_padrao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_casa uuid;
begin
  v_casa := public.cf_garantir_casa_para(new.id);
  perform public.cf_semear_categorias(v_casa, new.id);
  return new;
end;
$$;

drop trigger if exists cf_ao_criar_usuario on auth.users;
create trigger cf_ao_criar_usuario
  after insert on auth.users
  for each row execute function public.cf_criar_categorias_padrao();

-- 9. Convite e membros -----------------------------------------------------
create or replace function public.cf_membros_da_casa()
returns table (usuario_id uuid, nome text, email text, papel text, criado_em timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select m.usuario_id,
         coalesce(nullif(m.nome, ''), split_part(u.email, '@', 1)) as nome,
         u.email,
         m.papel,
         m.criado_em
  from public.casas_membros m
  join auth.users u on u.id = m.usuario_id
  where m.casa_id = public.cf_casa_do_usuario()
  order by m.criado_em;
$$;

create or replace function public.cf_renovar_convite()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_casa uuid;
  v_codigo text;
begin
  v_casa := public.cf_casa_do_usuario();
  if v_casa is null then
    raise exception 'Casa não encontrada.';
  end if;
  if not public.cf_sou_dono(v_casa) then
    raise exception 'Apenas o dono da casa pode gerar um novo convite.';
  end if;
  v_codigo := public.cf_codigo_convite();
  update public.casas set codigo_convite = v_codigo where id = v_casa;
  return v_codigo;
end;
$$;

create or replace function public.cf_entrar_na_casa(p_codigo text, p_nome text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_destino uuid;
  v_atual uuid;
  v_outros integer;
  v_tem_dados boolean;
begin
  if v_uid is null then
    raise exception 'Entre na sua conta primeiro.';
  end if;

  select id into v_destino
  from public.casas
  where upper(codigo_convite) = upper(btrim(coalesce(p_codigo, '')))
  limit 1;

  if v_destino is null then
    raise exception 'Código de convite inválido.';
  end if;

  select casa_id into v_atual
  from public.casas_membros
  where usuario_id = v_uid
  limit 1;

  if v_atual = v_destino then
    return v_destino;
  end if;

  if v_atual is not null then
    select count(*) into v_outros
    from public.casas_membros
    where casa_id = v_atual and usuario_id <> v_uid;
    if v_outros > 0 then
      raise exception 'Sua casa atual tem outros membros. Saia dela antes de entrar em outra.';
    end if;

    select exists (select 1 from public.transacoes where casa_id = v_atual)
        or exists (select 1 from public.receitas where casa_id = v_atual)
        or exists (select 1 from public.cartoes where casa_id = v_atual)
        or exists (select 1 from public.contas_fixas where casa_id = v_atual)
        or exists (select 1 from public.reserva_movimentos where casa_id = v_atual)
    into v_tem_dados;
    if v_tem_dados then
      raise exception 'Sua casa atual já tem dados. Saia dela antes de entrar em outra.';
    end if;

    delete from public.casas_membros where usuario_id = v_uid;
    delete from public.casas where id = v_atual; -- remove as categorias padrão
  end if;

  insert into public.casas_membros (casa_id, usuario_id, papel, nome)
  values (v_destino, v_uid, 'membro', nullif(btrim(coalesce(p_nome, '')), ''));

  return v_destino;
end;
$$;

create or replace function public.cf_sair_da_casa()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_atual uuid;
  v_nova uuid;
  v_nome text;
  v_membros integer;
begin
  if v_uid is null then
    raise exception 'Entre na sua conta primeiro.';
  end if;

  select casa_id into v_atual
  from public.casas_membros
  where usuario_id = v_uid
  limit 1;

  if v_atual is null then
    raise exception 'Você não está em uma casa.';
  end if;

  select count(*) into v_membros from public.casas_membros where casa_id = v_atual;
  if v_membros <= 1 then
    raise exception 'Você é o único membro desta casa; não há para onde sair.';
  end if;

  delete from public.casas_membros where usuario_id = v_uid and casa_id = v_atual;

  -- se era o dono, passa a posse para o membro mais antigo
  update public.casas c
     set dono_id = (
       select m.usuario_id from public.casas_membros m
       where m.casa_id = v_atual
       order by m.criado_em
       limit 1
     )
   where c.id = v_atual and c.dono_id = v_uid;

  select coalesce(nullif(split_part(coalesce(email, ''), '@', 1), ''), 'usuário')
  into v_nome
  from auth.users
  where id = v_uid;

  insert into public.casas (dono_id, nome)
  values (v_uid, 'Casa de ' || coalesce(v_nome, 'usuário'))
  returning id into v_nova;

  insert into public.casas_membros (casa_id, usuario_id, papel)
  values (v_nova, v_uid, 'dono');

  perform public.cf_semear_categorias(v_nova, v_uid);

  return v_nova;
end;
$$;

create or replace function public.cf_remover_membro(p_usuario uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_casa uuid;
begin
  v_casa := public.cf_casa_do_usuario();
  if v_casa is null then
    raise exception 'Casa não encontrada.';
  end if;
  if not public.cf_sou_dono(v_casa) then
    raise exception 'Apenas o dono da casa pode remover membros.';
  end if;
  if p_usuario = v_uid then
    raise exception 'Para sair da casa, use a opção "Sair da casa".';
  end if;
  delete from public.casas_membros where casa_id = v_casa and usuario_id = p_usuario;
end;
$$;

revoke all on function public.cf_garantir_casa() from public;
revoke all on function public.cf_garantir_casa_para(uuid) from public;
revoke all on function public.cf_semear_categorias(uuid, uuid) from public;
revoke all on function public.cf_membros_da_casa() from public;
revoke all on function public.cf_entrar_na_casa(text, text) from public;
revoke all on function public.cf_sair_da_casa() from public;
revoke all on function public.cf_renovar_convite() from public;
revoke all on function public.cf_remover_membro(uuid) from public;

grant execute on function public.cf_garantir_casa() to authenticated;
grant execute on function public.cf_membros_da_casa() to authenticated;
grant execute on function public.cf_entrar_na_casa(text, text) to authenticated;
grant execute on function public.cf_sair_da_casa() to authenticated;
grant execute on function public.cf_renovar_convite() to authenticated;
grant execute on function public.cf_remover_membro(uuid) to authenticated;

-- 10. Anexos (Storage) -----------------------------------------------------
-- Balde privado. O caminho é "<casa_id>/<arquivo>"; só membros da casa acessam.
insert into storage.buckets (id, name, public)
values ('anexos', 'anexos', false)
on conflict (id) do nothing;

create or replace function public.cf_pode_anexo(p_caminho text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v text;
begin
  v := split_part(coalesce(p_caminho, ''), '/', 1);
  if v !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;
  return public.cf_e_membro(v::uuid);
exception
  when others then
    return false;
end;
$$;

drop policy if exists cf_anexos_ver on storage.objects;
create policy cf_anexos_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'anexos' and public.cf_pode_anexo(name));

drop policy if exists cf_anexos_enviar on storage.objects;
create policy cf_anexos_enviar on storage.objects
  for insert to authenticated
  with check (bucket_id = 'anexos' and public.cf_pode_anexo(name));

drop policy if exists cf_anexos_atualizar on storage.objects;
create policy cf_anexos_atualizar on storage.objects
  for update to authenticated
  using (bucket_id = 'anexos' and public.cf_pode_anexo(name))
  with check (bucket_id = 'anexos' and public.cf_pode_anexo(name));

drop policy if exists cf_anexos_apagar on storage.objects;
create policy cf_anexos_apagar on storage.objects
  for delete to authenticated
  using (bucket_id = 'anexos' and public.cf_pode_anexo(name));

-- ===========================================================================
-- Depois de rodar:
--   1. crie seu usuário em Authentication > Users e entre no app;
--   2. em Configurações > Casa, copie o código de convite;
--   3. no aparelho da outra pessoa, entre com a conta dela e use o código.
-- ===========================================================================
