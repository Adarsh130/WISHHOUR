-- Run against a disposable migrated Supabase database. All changes roll back.
begin;
do $$
declare
  buyer_id uuid := gen_random_uuid();
  start_time timestamptz := (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '5 days 17 hours') at time zone 'Asia/Kolkata';
  first_booking bookings;
  second_booking bookings;
  first_utr text := 'TEST-UTR-' || gen_random_uuid()::text;
begin
  insert into auth.users(id) values (buyer_id);

  if not exists (
    select 1 from public.profiles
    where id = buyer_id and role = 'user'
  ) then
    raise exception 'Auth user profile was not created';
  end if;

  first_booking := reserve(
    buyer_id,
    start_time,
    60,
    false,
    false,
    false,
    slot_quote(start_time, 60, false, false, false)
  );
  second_booking := reserve(
    buyer_id,
    start_time + interval '1 day',
    60,
    false,
    false,
    false,
    slot_quote(start_time + interval '1 day', 60, false, false, false)
  );

  if first_booking.expires_at < now() + interval '19 minutes'
    or first_booking.expires_at > now() + interval '21 minutes' then
    raise exception 'New holds must expire after 20 minutes';
  end if;

  if (select booking_id from public.payments where booking = first_booking.id)
    <> first_booking.id then
    raise exception 'Legacy and manual payment booking IDs are out of sync';
  end if;

  update public.payments set utr = first_utr where booking = first_booking.id;
  begin
    update public.payments set utr = first_utr where booking = second_booking.id;
    raise exception 'Duplicate UTR was accepted';
  exception when unique_violation then
    null;
  end;

  begin
    update public.bookings
    set ends_at = starts_at + interval '2 hours'
    where id = first_booking.id;
    raise exception 'Non-hourly booking was accepted';
  exception when check_violation then
    null;
  end;
end;
$$;
rollback;
