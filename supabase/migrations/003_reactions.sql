-- Viewers may receive fixed reaction events while the booking is live.
-- Sends go through the rate-limited server endpoint using the service role.
create function public.live_reaction_topic(topic text) returns boolean
language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from pages p join bookings b on b.id=p.id
    where p.slug::text=substring(topic from 11) and left(topic,10)='spotlight-'
      and b.status='confirmed' and now()>=b.starts_at and now()<b.ends_at
  );
$$;
revoke all on function public.live_reaction_topic(text) from public;
grant execute on function public.live_reaction_topic(text) to anon,authenticated,service_role;
create policy wishhour_receive on realtime.messages for select to anon,authenticated
using (extension='broadcast' and public.live_reaction_topic(realtime.topic()));

