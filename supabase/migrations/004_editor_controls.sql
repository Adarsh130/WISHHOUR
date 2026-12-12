alter table pages add column hidden boolean not null default false;
create function enforce_edit_deadline() returns trigger language plpgsql as $$
begin
 if not exists(select from bookings where id=new.id and status='confirmed' and starts_at>clock_timestamp()+interval '2 hours') then raise exception 'Editing has closed'; end if;
 return new;
end $$;
create trigger edit_deadline before update of revision on pages for each row execute function enforce_edit_deadline();
revoke all on function enforce_edit_deadline() from public,anon,authenticated;
create function remove_buyer_photo(p_id uuid,p_buyer uuid) returns text language plpgsql as $$
declare object_path text;
begin
 delete from media m using bookings b where m.id=p_id and m.wish is null and m.page=b.id and b.buyer=p_buyer and b.status='confirmed' and b.starts_at>clock_timestamp()+interval '2 hours' returning m.path into object_path;
 return object_path;
end $$;
revoke all on function remove_buyer_photo(uuid,uuid) from public,anon,authenticated;
grant execute on function remove_buyer_photo(uuid,uuid) to service_role;

