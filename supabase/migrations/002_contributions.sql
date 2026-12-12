create function submit_contribution(p_page uuid,p_guest boolean,p_author text,p_body text,p_path text) returns void language plpgsql as $$
declare b bookings; w uuid;
begin
select * into b from bookings where id=p_page for share;
if b.status<>'confirmed' or (p_guest and now()>=b.ends_at) or (not p_guest and now()>=b.starts_at-interval '2 hours') then raise exception 'Contributions closed'; end if;
if p_guest then insert into wishes(page,author,body) values(p_page,p_author,p_body) returning id into w; end if;
if p_path is not null then insert into media(page,wish,path) values(p_page,w,p_path); end if;
end $$;
revoke all on function submit_contribution(uuid,boolean,text,text,text) from public,anon,authenticated;
grant execute on function submit_contribution(uuid,boolean,text,text,text) to service_role;
