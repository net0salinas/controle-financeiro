-- ===========================================================================
-- Controle Financeiro — esquema do Supabase
--
-- Como usar: Database > SQL Editor, cole este arquivo inteiro e execute.
-- Pode ser executado novamente sem erro.
--
-- Regras:
--   - Cada usuário só enxerga e altera os próprios registros (RLS).
--   - usuario_id recebe auth.uid() por padrão: o aplicativo não precisa enviar.
--   - Tudo usa UUID e carimbos de data/hora (pronto para sincronizar).
-- ===========================================================================

-- 1. Função de updated_at ------------------------------------------------
create or replace function public.cf_tocar_atualizado_em()
returns trigger
language plpgsql
as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;

-- 2. Tabelas --------------------------------------------------------------
create table if not exists public.categorias (
  id             uuid primary key default gen_random_uuid(),
  usuario_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome           text not null,
  cor            text not null default '#2457c5',
  tipo           text not null default 'despesa' check (tipo in ('despesa', 'receita')),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);
create unique index if not exists categorias_nome_uk on public.categorias (usuario_id, lower(nome));

create table if not exists public.cartoes (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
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
  nome            text not null,
  categoria_id    uuid references public.categorias (id) on delete set null,
  valor           numeric(12, 2) not null default 0,
  dia_vencimento  integer not null default 5 check (dia_vencimento between 1 and 31),
  ativo           boolean not null default true,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);

create table if not exists public.transacoes (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data            date not null,
  descricao       text not null,
  categoria_id    uuid references public.categorias (id) on delete set null,
  valor           numeric(12, 2) not null check (valor > 0),
  forma           text not null default 'pix'
                  check (forma in ('pix', 'debito', 'credito', 'dinheiro', 'boleto', 'folha', 'va', 'vale')),
  cartao_id       uuid references public.cartoes (id) on delete set null,
  status          text not null default 'pendente' check (status in ('pago', 'pendente')),
  parcela_numero  integer,
  parcela_total   integer,
  grupo_parcela   uuid,
  conta_fixa_id   uuid references public.contas_fixas (id) on delete set null,
  pessoa          text,
  assinatura      boolean not null default false,
  observacoes     text,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);

create table if not exists public.receitas (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo            text not null default 'outro' check (tipo in ('salario', 'va', 'vale', 'outro')),
  descricao       text,
  valor           numeric(12, 2) not null check (valor > 0),
  data_prevista   date not null,
  data_recebida   date,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);

-- 3. Índices --------------------------------------------------------------
-- 2b. Colunas novas em bancos que já existiam (seguro executar de novo).
alter table public.transacoes add column if not exists pessoa text;
alter table public.transacoes add column if not exists assinatura boolean not null default false;
create index if not exists transacoes_usuario_data_idx on public.transacoes (usuario_id, data desc);
create index if not exists transacoes_cartao_idx on public.transacoes (cartao_id);
create index if not exists transacoes_conta_fixa_idx on public.transacoes (conta_fixa_id);
create index if not exists receitas_usuario_data_idx on public.receitas (usuario_id, data_prevista desc);

-- 4. atualizado_em automático --------------------------------------------
do $$
declare
  tabela text;
begin
  foreach tabela in array array['categorias', 'cartoes', 'contas_fixas', 'transacoes', 'receitas']
  loop
    execute format('drop trigger if exists cf_atualiza_%s on public.%I', tabela, tabela);
    execute format(
      'create trigger cf_atualiza_%s before update on public.%I for each row execute function public.cf_tocar_atualizado_em()',
      tabela, tabela
    );
  end loop;
end;
$$;

-- 5. Segurança por linha --------------------------------------------------
do $$
declare
  tabela text;
begin
  foreach tabela in array array['categorias', 'cartoes', 'contas_fixas', 'transacoes', 'receitas']
  loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('drop policy if exists cf_%s_dono on public.%I', tabela, tabela);
    execute format(
      'create policy cf_%s_dono on public.%I for all to authenticated using (usuario_id = auth.uid()) with check (usuario_id = auth.uid())',
      tabela, tabela
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', tabela);
  end loop;
end;
$$;

-- 6. Categorias padrão para cada novo usuário -----------------------------
create or replace function public.cf_criar_categorias_padrao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.categorias (usuario_id, nome, cor, tipo) values
    (new.id, 'Alimentação',  '#c2410c', 'despesa'),
    (new.id, 'Moradia',      '#1d4ed8', 'despesa'),
    (new.id, 'Transporte',   '#0891b2', 'despesa'),
    (new.id, 'Saúde',        '#be123c', 'despesa'),
    (new.id, 'Educação',     '#7c3aed', 'despesa'),
    (new.id, 'Telefonia',    '#0f766e', 'despesa'),
    (new.id, 'Energia',      '#b45309', 'despesa'),
    (new.id, 'Água',         '#0369a1', 'despesa'),
    (new.id, 'Internet',     '#4338ca', 'despesa'),
    (new.id, 'Entretenimento','#db2777','despesa'),
    (new.id, 'Vestuário',    '#a16207', 'despesa'),
    (new.id, 'Cosméticos',   '#be185d', 'despesa'),
    (new.id, 'Automóvel',    '#475569', 'despesa'),
    (new.id, 'Empréstimo',   '#9f1239', 'despesa'),
    (new.id, 'Crédito',      '#6d28d9', 'despesa'),
    (new.id, 'Outros',       '#64748b', 'despesa'),
    (new.id, 'Salário',      '#15803d', 'receita'),
    (new.id, 'Vale alimentação', '#0d9488', 'receita'),
    (new.id, 'Vale',         '#65a30d', 'receita')
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists cf_ao_criar_usuario on auth.users;
create trigger cf_ao_criar_usuario
  after insert on auth.users
  for each row execute function public.cf_criar_categorias_padrao();

-- 7. Reserva de emergência ------------------------------------------------
create table if not exists public.reserva_movimentos (
  id             uuid primary key default gen_random_uuid(),
  usuario_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data           date not null,
  tipo           text not null check (tipo in ('entrada', 'saida')),
  valor          numeric(12, 2) not null check (valor > 0),
  descricao      text,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);
create index if not exists reserva_movimentos_usuario_data_idx
  on public.reserva_movimentos (usuario_id, data desc);

-- Uma linha por usuário (id = auth.uid()).
create table if not exists public.reserva_config (
  id             uuid primary key references auth.users (id) on delete cascade,
  meta           numeric(12, 2) not null default 0,
  atualizado_em  timestamptz not null default now()
);

do $$
declare
  tabela text;
begin
  foreach tabela in array array['reserva_movimentos', 'reserva_config']
  loop
    execute format('drop trigger if exists cf_atualiza_%s on public.%I', tabela, tabela);
    execute format(
      'create trigger cf_atualiza_%s before update on public.%I for each row execute function public.cf_tocar_atualizado_em()',
      tabela, tabela
    );
    execute format('alter table public.%I enable row level security', tabela);
    execute format('drop policy if exists cf_%s_dono on public.%I', tabela, tabela);
  end loop;
end;
$$;

drop policy if exists cf_reserva_movimentos_dono on public.reserva_movimentos;
create policy cf_reserva_movimentos_dono on public.reserva_movimentos
  for all to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

drop policy if exists cf_reserva_config_dono on public.reserva_config;
create policy cf_reserva_config_dono on public.reserva_config
  for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

grant select, insert, update, delete on public.reserva_movimentos to authenticated;
grant select, insert, update, delete on public.reserva_config to authenticated;

-- ===========================================================================
-- Depois de rodar: crie seu usuário em Authentication > Users e entre no app.
-- ===========================================================================
