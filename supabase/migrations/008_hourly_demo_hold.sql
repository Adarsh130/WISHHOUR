begin;

-- Use the same locked slot and settings-based price as a regular hourly hold.
create function public.hold_demo_slot(p_buyer uuid, p_start timestamptz)
returns public.bookings
language plpgsql
set search_path = public, pg_temp
as $$
declare
  held public.bookings;
begin
  held := public.hold_slot(p_buyer, p_start);
  update public.bookings set is_demo = true
  where id = held.id
  returning * into strict held;
  return held;
end;
$$;

revoke all on function public.hold_demo_slot(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.hold_demo_slot(uuid, timestamptz) to service_role;

commit;
