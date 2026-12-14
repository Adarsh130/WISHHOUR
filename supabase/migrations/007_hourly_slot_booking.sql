begin;

alter table public.bookings
  drop constraint if exists bookings_one_hour_slot;

create function public.enforce_one_hour_booking()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.ends_at <> new.starts_at + interval '1 hour' then
    raise exception using
      errcode = '23514',
      message = 'Bookings must be exactly one hour';
  end if;
  return new;
end;
$$;

create trigger wishhour_enforce_one_hour_booking
before insert or update of starts_at, ends_at on public.bookings
for each row execute function public.enforce_one_hour_booking();

insert into public.settings (key, value)
values
  ('booking_base_price_paise', '49900'::jsonb),
  ('weekend_multiplier', '1.25'::jsonb)
on conflict (key) do nothing;

create function public.hold_slot(p_buyer uuid, p_start timestamptz)
returns public.bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  b public.bookings;
  slot_blocked boolean;
  base_price integer;
  weekend_multiplier numeric;
  slot_price integer;
  ist_start timestamp without time zone;
begin
  if p_start is null or p_buyer is null then
    raise exception using errcode = '22023', message = 'Invalid booking request';
  end if;

  if p_start <= clock_timestamp() then
    raise exception using errcode = 'P0001', message = 'SLOT_IN_PAST';
  end if;

  ist_start := p_start at time zone 'Asia/Kolkata';
  if date_trunc('hour', ist_start) <> ist_start
    or ist_start::date < (now() at time zone 'Asia/Kolkata')::date
    or ist_start::date > (now() at time zone 'Asia/Kolkata')::date + 29 then
    raise exception using errcode = 'P0001', message = 'SLOT_OUT_OF_RANGE';
  end if;

  update public.bookings
  set status = 'expired'
  where status = 'held'
    and expires_at <= clock_timestamp();

  insert into public.slots (starts_at)
  values (p_start)
  on conflict (starts_at) do nothing;

  select s.is_blocked
  into slot_blocked
  from public.slots s
  where s.starts_at = p_start
  for update;

  if slot_blocked then
    raise exception using errcode = 'P0001', message = 'SLOT_BLOCKED';
  end if;

  select (s.value #>> '{}')::integer
  into base_price
  from public.settings s
  where s.key = 'booking_base_price_paise';

  select (s.value #>> '{}')::numeric
  into weekend_multiplier
  from public.settings s
  where s.key = 'weekend_multiplier';

  if base_price is null or base_price <= 0
    or base_price > 100000000
    or weekend_multiplier is null
    or weekend_multiplier < 0.01
    or weekend_multiplier > 10 then
    raise exception 'Booking price settings are missing or invalid';
  end if;

  slot_price := case
    when extract(isodow from ist_start) >= 6
      then round(base_price * weekend_multiplier)::integer
    else base_price
  end;

  insert into public.bookings (
    buyer,
    starts_at,
    ends_at,
    expires_at,
    status,
    amount,
    premium,
    memory,
    feature
  )
  values (
    p_buyer,
    p_start,
    p_start + interval '1 hour',
    clock_timestamp() + interval '20 minutes',
    'held',
    slot_price,
    false,
    false,
    false
  )
  returning * into b;

  return b;
end;
$$;

revoke all on function public.hold_slot(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.enforce_one_hour_booking() from public, anon, authenticated;
grant execute on function public.hold_slot(uuid, timestamptz) to service_role;

comment on function public.hold_slot(uuid, timestamptz) is
  'Atomically reserves one IST hourly slot for 20 minutes and calculates its price from settings.';

commit;
