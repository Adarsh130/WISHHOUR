begin;
do $$
declare
  buyer_id uuid := gen_random_uuid();
  t timestamptz := (date_trunc('day',now() at time zone 'Asia/Kolkata') + interval '5 days 9 hours') at time zone 'Asia/Kolkata';
  b bookings;
begin
  insert into auth.users(id) values(buyer_id);
  b := hold_demo_slot(buyer_id,t);
  if not b.is_demo or b.status <> 'held' or b.ends_at <> t + interval '1 hour'
    or b.expires_at < now() + interval '19 minutes'
    or has_function_privilege('authenticated','public.hold_demo_slot(uuid,timestamptz)','execute')
  then raise exception 'Invalid hourly demo hold'; end if;
  perform complete_demo_checkout(b.id,buyer_id);
  perform complete_demo_checkout(b.id,buyer_id);
  if not exists(select from bookings where id=b.id and is_demo and status='confirmed')
    or not exists(select from pages where id=b.id)
    or exists(select from payments where booking=b.id)
  then raise exception 'Demo checkout did not complete correctly'; end if;
  perform cancel_booking(b.id,buyer_id);
  if exists(select from payments where booking=b.id) then raise exception 'Unexpected demo refund'; end if;
end $$;
rollback;
