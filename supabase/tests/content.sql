begin;
do $$
declare
  u uuid := gen_random_uuid();
  t timestamptz := (date_trunc('day',now() at time zone 'Asia/Kolkata')+interval '3 days') at time zone 'Asia/Kolkata';
  b bookings;
  photo_id uuid;
  guest_id uuid;
begin
  insert into auth.users(id) values(u);
  b:=reserve(u,t,60,false,false,false,slot_quote(t,60,false,false,false));
  update payments set order_id='content-order' where booking=b.id;
  perform capture('content-order','content-payment',b.amount,'INR');
  for i in 1..15 loop
    perform submit_contribution(b.id,false,null,null,'test-photo-'||i);
  end loop;
  begin
    perform submit_contribution(b.id,false,null,null,'overflow-photo');
    raise exception 'Limit was bypassed';
  exception when raise_exception then
    if sqlerrm<>'Photo limit reached' then raise; end if;
  end;
  perform submit_contribution(b.id,true,'A friend','Happy birthday!','guest-photo');
  if exists(select from wishes where page=b.id and status<>'pending') or exists(select from media where page=b.id and status<>'pending') then raise exception 'Unmoderated submission visible'; end if;
  select id into photo_id from media where page=b.id and wish is null limit 1;
  if remove_buyer_photo(photo_id,gen_random_uuid()) is not null then raise exception 'Wrong buyer removed photo'; end if;
  if remove_buyer_photo(photo_id,u) is null then raise exception 'Owner could not remove photo'; end if;
  select id into guest_id from media where page=b.id and wish is not null;
  if remove_buyer_photo(guest_id,u) is not null then raise exception 'Buyer removed guest photo'; end if;
  if not has_table_privilege('anon','public.media','SELECT') or has_table_privilege('authenticated','public.users','UPDATE') then raise exception 'Unexpected client privileges'; end if;
end $$;
rollback;

