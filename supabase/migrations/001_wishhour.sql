begin;
-- The built-in range GiST operator class protects the entire booking interval.
create table public.users(id uuid primary key references auth.users on delete cascade, is_admin boolean not null default false);
create function public.sync_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into users(id) values(new.id); return new; end $$;
create trigger wishhour_user after insert on auth.users for each row execute function public.sync_user();
insert into public.users(id) select id from auth.users on conflict do nothing;
create table pricing(id boolean primary key default true check(id), base integer not null default 49900 check(base>0), weekend integer not null default 10000 check(weekend>=0), peak integer not null default 5000 check(peak>=0), peak_start int not null default 18 check(peak_start between 0 and 23), peak_end int not null default 23 check(peak_end between 1 and 24 and peak_end>peak_start), premium int not null default 9900 check(premium>=0), memory int not null default 14900 check(memory>=0), feature int not null default 19900 check(feature>=0));
insert into pricing default values;
create table slots(starts_at timestamptz primary key);
create table bookings(id uuid primary key default gen_random_uuid(), buyer uuid not null references users, starts_at timestamptz not null references slots, ends_at timestamptz not null, expires_at timestamptz not null default now()+interval '10 minutes', status text not null default 'held' check(status in ('held','expired','confirmed','cancelled')), amount int not null check(amount>0), premium boolean not null, memory boolean not null, feature boolean not null, check(ends_at>starts_at), exclude using gist(tstzrange(starts_at,ends_at,'[)') with &&) where(status in ('held','confirmed')));
create unique index booked_slot on bookings(starts_at) where status in ('held','confirmed');
create index buyer_bookings on bookings(buyer, starts_at);
create table payments(id uuid primary key default gen_random_uuid(), booking uuid not null references bookings, kind text not null check(kind in ('booking','tip')), amount int not null check(amount>0), order_id text unique, provider_id text unique, status text not null default 'created' check(status in ('created','captured','refund_due','refund_pending','refunded')),refund_id text unique);
create unique index booking_payment on payments(booking) where kind='booking';
create table moderation_status(status text primary key);
insert into moderation_status values ('pending'),('approved'),('rejected');
create table music(id text primary key, title text not null, active boolean not null default true);
insert into music values ('candlelight','Candlelight Waltz',true),('daydream','Daydream Bells',true);
create table pages(id uuid primary key references bookings, slug uuid not null unique default gen_random_uuid(), guest_slug uuid not null unique default gen_random_uuid(), name text not null default '', age int check(age between 0 and 125), message text not null default '',theme text not null default 'cute' check(theme in ('cute','romantic','funny','royal')), music_id text references music, status text not null default 'pending' references moderation_status, revision uuid not null default gen_random_uuid());
create table wishes(id uuid primary key default gen_random_uuid(), page uuid not null references pages, author text not null, body text not null, status text not null default 'pending' references moderation_status);
create table media(id uuid primary key default gen_random_uuid(), page uuid not null references pages, wish uuid references wishes, path text unique not null, status text not null default 'pending' references moderation_status);
create index wish_page on wishes(page,status);
create index media_page on media(page,status);
create table reports(id uuid primary key default gen_random_uuid(),page uuid not null references pages, reason text not null,created_at timestamptz default now());
create table email_jobs(id uuid primary key default gen_random_uuid(),booking uuid not null references bookings,kind text not null,due_at timestamptz not null,sent boolean not null default false,unique(booking,kind));
create table rate_limits(key text primary key, bucket timestamptz not null, hits int not null);
create function throttle(p_key text,p_max int) returns boolean language sql as $$
insert into rate_limits as r values(p_key,date_trunc('hour',now()),1) on conflict(key) do update set hits=case when r.bucket=excluded.bucket then r.hits+1 else 1 end,bucket=excluded.bucket returning hits<=p_max $$;
create function slot_quote(p_start timestamptz,p_minutes int,p_premium boolean,p_memory boolean,p_feature boolean) returns int language sql stable as $$
select round(sum(base + case when extract(isodow from t at time zone 'Asia/Kolkata')>=6 then weekend else 0 end + case when extract(hour from t at time zone 'Asia/Kolkata')>=peak_start and extract(hour from t at time zone 'Asia/Kolkata')<peak_end then peak else 0 end)/60.0)::int + max(case when p_premium then premium else 0 end)+max(case when p_memory then memory else 0 end)+max(case when p_feature then feature else 0 end)
from pricing cross join generate_series(p_start,p_start+(p_minutes-1)*interval '1 minute',interval '1 minute') t $$;
create function reserve(p_buyer uuid,p_start timestamptz,p_minutes int,p_premium boolean,p_memory boolean,p_feature boolean,p_expected int) returns bookings language plpgsql as $$
declare b bookings; price int;
begin
if p_start<=now() or p_start>now()+interval '1 year' or date_trunc('hour',p_start at time zone 'Asia/Kolkata')<>p_start at time zone 'Asia/Kolkata' or p_minutes not between 60 and 10080 then raise exception 'Invalid booking interval'; end if;
update bookings set status='expired' where status='held' and expires_at<=clock_timestamp();
price:=slot_quote(p_start,p_minutes,p_premium,p_memory,p_feature);
if price<>p_expected then raise exception 'Price changed. Refresh your quote.'; end if;
insert into slots values(p_start) on conflict do nothing;
insert into bookings(buyer,starts_at,ends_at,amount,premium,memory,feature) values(p_buyer,p_start,p_start+p_minutes*interval '1 minute',price,p_premium,p_memory,p_feature) returning * into b;
insert into payments(booking,kind,amount) values(b.id,'booking',price);
return b; end $$;
create function capture(p_order text,p_id text,p_amount int,p_currency text) returns void language plpgsql as $$
declare p payments; b bookings;
begin
select * into p from payments where order_id=p_order for update;
if not found then raise exception 'Unknown order'; end if;
if p.amount<>p_amount or p_currency<>'INR' then raise exception 'Payment mismatch'; end if;
if p.provider_id=p_id then return; end if;
if p.provider_id is not null then raise exception 'Unexpected second capture'; end if;
select * into b from bookings where id=p.booking for update;
update payments set provider_id=p_id,status='captured' where id=p.id;
if p.kind='tip' and b.status='confirmed' then return; end if;
if p.kind='booking' and b.status='held' and b.expires_at>clock_timestamp() and b.starts_at>clock_timestamp() then
update bookings set status='confirmed' where id=b.id;
insert into pages(id) values(b.id);
insert into email_jobs(booking,kind,due_at) values(b.id,'confirmation',now()),(b.id,'reminder',greatest(now(),b.starts_at-interval '1 hour'));
else
update payments set status='refund_due' where id=p.id;
update bookings set status='expired' where id=b.id and status='held';
end if; end $$;
create function cancel_booking(p_id uuid,p_buyer uuid) returns void language plpgsql as $$
begin
perform 1 from payments where booking=p_id and kind='booking' for update;
update bookings set status='cancelled' where id=p_id and buyer=p_buyer and status='confirmed' and starts_at>=clock_timestamp()+interval '24 hours';
if not found then raise exception 'Cancellation is available at least 24 hours before the slot'; end if;
update payments set status='refund_due' where booking=p_id and status='captured';
end $$;
create function check_media_limit() returns trigger language plpgsql as $$
begin
perform 1 from pages where id=new.page for update;
if new.wish is null and (select count(*) from media where page=new.page and wish is null)>=15 then raise exception 'Photo limit reached'; end if;
if new.wish is not null and not exists(select 1 from wishes where id=new.wish and page=new.page) then raise exception 'Invalid wish'; end if;
return new; end $$;
create trigger media_limit before insert on media for each row execute function check_media_limit();
create unique index guest_photo on media(wish) where wish is not null;
do $$ declare t text; begin
foreach t in array array['users','slots','bookings','payments','moderation_status','pages','media','wishes','pricing','music','reports','rate_limits','email_jobs'] loop
execute format('alter table public.%I enable row level security',t);
execute format('revoke all on public.%I from anon, authenticated',t);
execute format('grant all on public.%I to service_role',t);
end loop; end $$;
grant select on users,bookings,pages,payments to authenticated;
create policy own_user on users for select using(id=auth.uid());
create policy own_bookings on bookings for select using(buyer=auth.uid());
create policy own_pages on pages for select using(exists(select from bookings where bookings.id=pages.id and buyer=auth.uid()));
create policy own_payments on payments for select using(exists(select from bookings where bookings.id=payments.booking and buyer=auth.uid()));
do $$ declare f regprocedure; begin
for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in ('sync_user','slot_quote','throttle','reserve','capture','cancel_booking','check_media_limit') loop
execute format('revoke all on function %s from public,anon,authenticated',f);
execute format('grant execute on function %s to service_role',f);
end loop; end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('celebrations','celebrations',false,2097152,array['image/webp']);
commit;

