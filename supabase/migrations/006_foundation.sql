begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  email text,
  avatar text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, name, email, avatar)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.email,
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger wishhour_create_profile
after insert on auth.users
for each row execute function public.create_profile_for_auth_user();

insert into public.profiles (id, name, email, avatar)
select
  id,
  coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name'),
  email,
  coalesce(raw_user_meta_data->>'avatar_url', raw_user_meta_data->>'picture')
from auth.users
on conflict (id) do nothing;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

alter table public.slots
  add column is_blocked boolean not null default false,
  add column blocked_by uuid references public.profiles(id),
  add column blocked_at timestamptz,
  add column block_reason text,
  add constraint slots_start_at_ist_hour
    check (
      date_trunc('hour', starts_at at time zone 'Asia/Kolkata')
        = starts_at at time zone 'Asia/Kolkata'
    ) not valid;

alter table public.bookings
  alter column expires_at set default (now() + interval '20 minutes'),
  add column created_at timestamptz not null default now();

alter table public.bookings
  add constraint bookings_one_hour_slot
  check (ends_at = starts_at + interval '1 hour') not valid;

alter table public.payments
  add column booking_id uuid,
  add column utr text,
  add column screenshot_path text,
  add column submitted_at timestamptz,
  add column verified_by uuid references public.profiles(id),
  add column verified_at timestamptz,
  add column created_at timestamptz not null default now();

update public.payments
set booking_id = booking
where booking_id is null;

alter table public.payments
  alter column booking_id set not null,
  drop constraint if exists payments_booking_fkey,
  add constraint payments_booking_id_fkey
    foreign key (booking_id) references public.bookings(id),
  add constraint payments_utr_unique unique (utr),
  add constraint payments_booking_ids_match check (booking_id = booking);

alter table public.payments
  drop constraint if exists payments_status_check,
  add constraint payments_status_check
  check (
    status in (
      'created',
      'captured',
      'refund_due',
      'refund_pending',
      'refunded',
      'awaiting_payment',
      'submitted',
      'verified',
      'rejected',
      'expired'
    )
  );

create function public.sync_payment_booking_ids()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.booking is null then
    new.booking := new.booking_id;
  end if;
  if new.booking_id is null then
    new.booking_id := new.booking;
  elsif new.booking is distinct from new.booking_id then
    raise exception 'booking and booking_id must match';
  end if;
  return new;
end;
$$;

create trigger wishhour_sync_payment_booking_ids
before insert or update of booking, booking_id on public.payments
for each row execute function public.sync_payment_booking_ids();

create function public.guard_manual_payment_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    if old.status <> 'awaiting_payment'
      or new.status <> 'submitted'
      or new.utr is null
      or new.verified_by is not null
      or new.verified_at is not null
    then
      raise exception 'Only an admin can verify or reject a payment';
    end if;
    new.submitted_at := now();
  end if;
  return new;
end;
$$;

create trigger wishhour_guard_manual_payment_update
before update of status, verified_by, verified_at on public.payments
for each row execute function public.guard_manual_payment_update();

alter table public.payments
  add constraint payments_submitted_requires_utr
    check (
      status not in ('submitted', 'verified', 'rejected')
      or (utr is not null and submitted_at is not null)
    ),
  add constraint payments_review_requires_admin
    check (
      status not in ('verified', 'rejected')
      or (verified_by is not null and verified_at is not null)
    );

alter table public.pages
  add column created_at timestamptz not null default now();

alter table public.media
  add column created_at timestamptz not null default now();

alter table public.wishes
  add column created_at timestamptz not null default now();

create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id)
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id),
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index slots_availability_lookup on public.slots (starts_at, is_blocked);
create index bookings_slot_lookup on public.bookings (starts_at);
create index bookings_hold_expiry on public.bookings (expires_at) where status = 'held';
create index payments_booking_id on public.payments (booking_id);
create index payments_review_queue on public.payments (created_at) where status in ('submitted', 'awaiting_payment');
create index audit_log_created_at on public.audit_log (created_at desc);
create index audit_log_admin_id on public.audit_log (admin_id, created_at desc);
comment on index public.booked_slot is
  'Prevents more than one active booking from claiming the same slot.';
comment on column public.payments.amount is
  'Stored as integer paise; format as INR with two decimal places for display.';

create function public.can_read_public_page(p_page uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.pages p
    join public.bookings b on b.id = p.id
    where p.id = p_page
      and p.status = 'approved'
      and not p.hidden
      and b.status = 'confirmed'
      and b.starts_at <= now()
  );
$$;

alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.audit_log enable row level security;

grant select on public.profiles to authenticated;
grant select on public.slots to anon, authenticated;
grant update (is_blocked, blocked_by, blocked_at, block_reason) on public.slots to authenticated;
grant select on public.payments to authenticated;
grant update (utr, screenshot_path, submitted_at, status, verified_by, verified_at) on public.payments to authenticated;
grant select (id, slug, name, age, message, theme, music_id, status, created_at) on public.pages to anon;
grant select on public.media, public.wishes to anon, authenticated;
grant update (status) on public.media, public.wishes to authenticated;
grant select on public.settings to anon, authenticated;
grant insert, update, delete on public.settings to authenticated;
grant select, insert on public.audit_log to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.can_read_public_page(uuid) to anon, authenticated;

create policy profiles_read_own
on public.profiles for select to authenticated
using (id = (select auth.uid()));

create policy profiles_admin_read
on public.profiles for select to authenticated
using ((select public.is_admin()));

create policy slots_read_availability
on public.slots for select to anon, authenticated
using (true);

create policy slots_admin_block
on public.slots for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy payments_buyer_read
on public.payments for select to authenticated
using (
  exists (
    select 1 from public.bookings b
    where b.id = payments.booking_id
      and b.buyer = (select auth.uid())
  )
);

create policy payments_admin_read
on public.payments for select to authenticated
using ((select public.is_admin()));

create policy payments_buyer_submit
on public.payments for update to authenticated
using (
  status = 'awaiting_payment'
  and exists (
    select 1 from public.bookings b
    where b.id = payments.booking_id
      and b.buyer = (select auth.uid())
  )
)
with check (
  status = 'submitted'
  and exists (
    select 1 from public.bookings b
    where b.id = payments.booking_id
      and b.buyer = (select auth.uid())
  )
);

create policy payments_admin_update
on public.payments for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy pages_public_live_or_memory
on public.pages for select to anon, authenticated
using ((select public.can_read_public_page(id)));

create policy pages_admin_read
on public.pages for select to authenticated
using ((select public.is_admin()));

create policy media_public_approved
on public.media for select to anon, authenticated
using (
  status = 'approved'
  and (select public.can_read_public_page(page))
  and (
    wish is null
    or exists (
      select 1 from public.wishes w
      where w.id = media.wish
        and w.status = 'approved'
    )
  )
);

create policy media_buyer_read
on public.media for select to authenticated
using (
  exists (
    select 1
    from public.bookings b
    where b.id = media.page
      and b.buyer = (select auth.uid())
  )
);

create policy media_admin_read
on public.media for select to authenticated
using ((select public.is_admin()));

create policy media_admin_moderate
on public.media for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy wishes_public_approved
on public.wishes for select to anon, authenticated
using (
  status = 'approved'
  and (select public.can_read_public_page(page))
);

create policy wishes_buyer_read
on public.wishes for select to authenticated
using (
  exists (
    select 1
    from public.bookings b
    where b.id = wishes.page
      and b.buyer = (select auth.uid())
  )
);

create policy wishes_admin_read
on public.wishes for select to authenticated
using ((select public.is_admin()));

create policy wishes_admin_moderate
on public.wishes for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy settings_admin_write
on public.settings for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy settings_read_public
on public.settings for select to anon, authenticated
using (true);

create policy audit_log_admin_read
on public.audit_log for select to authenticated
using ((select public.is_admin()));

create policy audit_log_admin_insert
on public.audit_log for insert to authenticated
with check (
  admin_id = (select auth.uid())
  and (select public.is_admin())
);

revoke all on function public.create_profile_for_auth_user() from public, anon, authenticated;
revoke all on function public.sync_payment_booking_ids() from public, anon, authenticated;
revoke all on function public.guard_manual_payment_update() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.can_read_public_page(uuid) from public;

commit;
