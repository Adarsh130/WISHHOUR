alter table public.bookings add column is_demo boolean not null default false;

-- Keep the normal quote, hold and overlap checks. Demo holds have no payment row.
create function public.reserve_demo(p_buyer uuid,p_start timestamptz,p_minutes int,
  p_premium boolean,p_memory boolean,p_feature boolean,p_expected int)
returns public.bookings language plpgsql set search_path=public as $$
declare b bookings;
begin
  b := reserve(p_buyer,p_start,p_minutes,p_premium,p_memory,p_feature,p_expected);
  delete from payments where booking=b.id;
  update bookings set is_demo=true where id=b.id returning * into b;
  return b;
end $$;

create function public.complete_demo_checkout(p_id uuid,p_buyer uuid)
returns void language plpgsql set search_path=public as $$
declare b bookings;
begin
  select * into b from bookings where id=p_id and buyer=p_buyer and is_demo for update;
  if not found then raise exception 'Demo booking unavailable'; end if;
  if b.status='confirmed' then return; end if;
  if b.status<>'held' or least(b.expires_at,b.starts_at)<=clock_timestamp() then
    raise exception 'Demo hold expired';
  end if;
  update bookings set status='confirmed' where id=b.id;
  insert into pages(id) values(b.id);
end $$;

revoke all on function public.reserve_demo(uuid,timestamptz,int,boolean,boolean,boolean,int),
  public.complete_demo_checkout(uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_demo(uuid,timestamptz,int,boolean,boolean,boolean,int),
  public.complete_demo_checkout(uuid,uuid) to service_role;
