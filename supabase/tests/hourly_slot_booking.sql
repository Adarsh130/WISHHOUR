-- Run against a disposable migrated Supabase database. All changes roll back.
begin;
do $$
declare
  buyer_id uuid := gen_random_uuid();
  start_time timestamptz := (
    date_trunc('day', now() at time zone 'Asia/Kolkata')
    + interval '5 days 17 hours'
  ) at time zone 'Asia/Kolkata';
  held public.bookings;
  replacement public.bookings;
  blocked_time timestamptz := (
    date_trunc('day', now() at time zone 'Asia/Kolkata')
    + interval '6 days 17 hours'
  ) at time zone 'Asia/Kolkata';
begin
  insert into auth.users (id) values (buyer_id);

  held := public.hold_slot(buyer_id, start_time);
  if held.ends_at <> held.starts_at + interval '1 hour' then
    raise exception 'Reservation must be exactly one hour';
  end if;
  if held.expires_at < now() + interval '19 minutes'
    or held.expires_at > now() + interval '21 minutes' then
    raise exception 'Hold must expire after 20 minutes';
  end if;
  if held.amount <> (case
    when extract(isodow from start_time at time zone 'Asia/Kolkata') >= 6
      then 62375
    else 49900
  end) then
    raise exception 'Slot amount does not match configured weekday/weekend price';
  end if;
  if exists (select 1 from public.payments where booking_id = held.id) then
    raise exception 'A payment row must be created in the payment phase';
  end if;

  begin
    perform public.hold_slot(buyer_id, start_time);
    raise exception 'A concurrent duplicate slot hold was accepted';
  exception when unique_violation or exclusion_violation then
    null;
  end;

  update public.bookings
  set expires_at = now() - interval '1 second'
  where id = held.id;
  replacement := public.hold_slot(buyer_id, start_time);
  if (select status from public.bookings where id = held.id) <> 'expired'
    or replacement.id = held.id then
    raise exception 'Expired hold did not release its slot';
  end if;

  insert into public.slots (starts_at, is_blocked)
  values (blocked_time, true);
  begin
    perform public.hold_slot(buyer_id, blocked_time);
    raise exception 'A blocked slot was accepted';
  exception when raise_exception then
    if sqlerrm <> 'SLOT_BLOCKED' then
      raise;
    end if;
  end;

  begin
    perform public.hold_slot(buyer_id, start_time + interval '30 days');
    raise exception 'A slot outside the calendar window was accepted';
  exception when raise_exception then
    if sqlerrm <> 'SLOT_OUT_OF_RANGE' then
      raise;
    end if;
  end;
end;
$$;
rollback;
