begin;
do $$
declare
  buyer_id uuid := gen_random_uuid();
  t timestamptz := (date_trunc('day',now() at time zone 'Asia/Kolkata') + interval '240 days 9 hours') at time zone 'Asia/Kolkata';
  b bookings;
begin
  insert into auth.users(id) values(buyer_id);
  b := reserve_demo(buyer_id,t,75,false,false,false,slot_quote(t,75,false,false,false));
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
