create view public.shop_customer_stats as
select
  c.shop_id,
  c.id as customer_id,
  c.name,
  c.email,
  coalesce(k.stamps, 0) as stamps,
  (select count(*) from public.redemptions r where r.card_id = k.id) as rewards_claimed,
  k.updated_at as last_visit
from public.customers c
left join public.cards k on k.customer_id = c.id;

grant select on public.shop_customer_stats to anon, authenticated;

insert into storage.buckets (id, name, public)
values
  ('logos', 'logos', true),
  ('receipts', 'receipts', true);

create policy "members upload logos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and exists (
      select 1 from public.shop_members m
      where m.shop_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()
    )
  );

create function public.user_id_by_email(p_email text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select id from auth.users where email = p_email;
$$;

revoke execute on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;
