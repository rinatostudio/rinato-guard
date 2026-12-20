create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references auth.users (id),
  plan text not null default 'free',
  stamps_required int not null default 10,
  logo_url text,
  created_at timestamptz not null default now()
);

create table public.shop_members (
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'staff',
  primary key (shop_id, user_id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  name text not null,
  email text not null,
  phone text,
  created_at timestamptz not null default now(),
  unique (shop_id, email)
);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  stamps int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  title text not null,
  stamps_cost int not null check (stamps_cost > 0)
);

create table public.redemptions (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  reward_id uuid not null references public.rewards (id),
  redeemed_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  plan text not null,
  amount_cents int not null,
  currency text not null default 'eur',
  status text not null default 'pending',
  stripe_session_id text,
  created_at timestamptz not null default now()
);

create table public.login_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.password_resets (
  token_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.cards enable row level security;
alter table public.rewards enable row level security;
alter table public.redemptions enable row level security;
alter table public.orders enable row level security;
alter table public.login_codes enable row level security;
alter table public.password_resets enable row level security;

-- shops
create policy "members read their shop" on public.shops
  for select to authenticated
  using (
    exists (
      select 1 from public.shop_members m
      where m.shop_id = shops.id and m.user_id = auth.uid()
    )
  );

create policy "owners update their shop" on public.shops
  for update to authenticated
  using (((auth.jwt() -> 'user_metadata' ->> 'shop_id')::uuid) = id)
  with check (((auth.jwt() -> 'user_metadata' ->> 'shop_id')::uuid) = id);

-- shop_members
create policy "users read their memberships" on public.shop_members
  for select to authenticated
  using (user_id = auth.uid());

-- customers
create policy "members read their customers" on public.customers
  for select to authenticated
  using (
    exists (
      select 1 from public.shop_members m
      where m.shop_id = customers.shop_id and m.user_id = auth.uid()
    )
  );

-- cards
create policy "signed-in users read cards" on public.cards
  for select to authenticated
  using (auth.uid() is not null);

-- rewards
create policy "members manage rewards" on public.rewards
  for all to authenticated
  using (
    exists (
      select 1 from public.shop_members m
      where m.shop_id = rewards.shop_id and m.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.shop_members m
      where m.shop_id = rewards.shop_id and m.user_id = auth.uid()
    )
  );

-- redemptions
create policy "members read redemptions" on public.redemptions
  for select to authenticated
  using (
    exists (
      select 1
      from public.cards c
      join public.shop_members m on m.shop_id = c.shop_id
      where c.id = redemptions.card_id and m.user_id = auth.uid()
    )
  );

-- orders
create policy "members read orders" on public.orders
  for select to authenticated
  using (
    exists (
      select 1 from public.shop_members m
      where m.shop_id = orders.shop_id and m.user_id = auth.uid()
    )
  );

create function public.add_stamp(p_card_id uuid, p_shop_id uuid)
returns int
language sql
security invoker
set search_path = public
as $$
  update public.cards
     set stamps = stamps + 1, updated_at = now()
   where id = p_card_id and shop_id = p_shop_id
  returning stamps;
$$;
