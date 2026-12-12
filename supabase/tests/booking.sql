-- Run against a disposable migrated Supabase database. All changes roll back.
begin;
do $$
declare
  buyer_id uuid := gen_random_uuid();
  start_time timestamptz := (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '5 days 17 hours') at time zone 'Asia/Kolkata';
  price int;
  b bookings;
  next_b bookings;
begin
  insert into auth.users(id) values(buyer_id);
  price := slot_quote(start_time, 90, false, false, false);
  b := reserve(buyer_id,start_time,90,false,false,false,price);
  begin
    perform reserve(buyer_id,start_time+interval '1 hour',60,false,false,false,slot_quote(start_time+interval '1 hour',60,false,false,false));
    raise exception 'Overlapping reservation was accepted';
  exception when exclusion_violation or unique_violation then null;
  end;
  update payments set order_id='test-order' where booking=b.id;
  perform capture('test-order','test-pay',price,'INR');
  perform capture('test-order','test-pay',price,'INR');
  if (select status from bookings where id=b.id)<>'confirmed' or (select count(*) from email_jobs where booking=b.id)<>2 then
    raise exception 'Duplicate capture changed fulfillment';
  end if;
  perform cancel_booking(b.id,buyer_id);
  if (select status from payments where booking=b.id)<>'refund_due' then raise exception 'Cancellation did not queue refund'; end if;
  b := reserve(buyer_id,start_time,90,false,false,false,price);
  update bookings set expires_at=now()-interval '1 second' where id=b.id;
  update payments set order_id='late-order' where booking=b.id;
  next_b := reserve(buyer_id,start_time,90,false,false,false,price);
  perform capture('late-order','late-pay',price,'INR');
  if (select status from payments where booking=b.id)<>'refund_due' or exists(select from pages where id=b.id) then raise exception 'Late payment gained access'; end if;
  if (select status from bookings where id=next_b.id)<>'held' then raise exception 'Replacement hold lost'; end if;
  if has_function_privilege('authenticated','public.capture(text,text,integer,text)','execute') then raise exception 'Client can forge payment confirmation'; end if;
end $$;
rollback;

