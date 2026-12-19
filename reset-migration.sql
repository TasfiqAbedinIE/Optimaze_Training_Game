begin;
alter table game_private.shift_one add column if not exists completed_at timestamptz;
alter table game_private.shift_one alter column completed_at set default clock_timestamp();
create or replace function game_private.account(op text, mail text, pw text, ticket text, station integer, game_name text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid;
 addr text := lower(btrim(mail));
 hashed text;
 token text;
 n integer;
 k text;
begin
 if op in ('signup','login') then
  if addr is null or length(addr)>254 or addr !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     or pw is null or length(pw)<8 then
   return '{"error":"Enter a valid email and a password of at least 8 characters."}';
  end if;
  if octet_length(pw)>72 then
   return '{"error":"Password is too long."}';
  end if;
  delete from game_private.attempts where started < now()-interval '10 minutes';
  foreach k in array array['ip:'||coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'cf-connecting-ip','shared'),'mail:'||addr] loop
   insert into game_private.attempts as a values (extensions.digest(k,'sha256'),now(),1)
   on conflict(bucket) do update set hits=a.hits+1 returning hits into n;
   if n > (case when left(k,3)='ip:' then 60 else 10 end) then
    return '{"error":"Too many attempts. Try again in 10 minutes."}';
   end if;
  end loop;
  if op='signup' then
   if game_name is null or char_length(btrim(game_name)) not between 1 and 30 or game_name !~ '[^[:space:]]' or game_name ~ '[[:cntrl:]]' then
    return '{"error":"Enter a username of 1 to 30 characters."}';
   end if;
   insert into game_private.users(email,username,password_hash)
   values(addr,btrim(game_name),extensions.crypt(pw,extensions.gen_salt('bf',12)))
   on conflict(email) do nothing returning id into uid;
  else
   select id,password_hash into uid,hashed from game_private.users where email=addr;
   if extensions.crypt(pw,coalesce(hashed,extensions.gen_salt('bf',12))) is distinct from hashed then
    uid:=null;
   end if;
  end if;
  if uid is null then return '{"error":"Could not sign in or create account. Check the email and password."}'; end if;
  delete from game_private.sessions where expires<=now();
  token:=encode(extensions.gen_random_bytes(32),'hex');
  insert into game_private.sessions(token_hash,player) values(extensions.digest(token,'sha256'),uid);
 elsif op in ('restore','save','logout','reset_all','reset_last') then
  if op='logout' then
   delete from game_private.sessions where token_hash=extensions.digest(ticket,'sha256');
   return '{"ok":true}';
  end if;
  select u.id,u.email into uid,addr from game_private.sessions s join game_private.users u on u.id=s.player
   where s.token_hash=extensions.digest(ticket,'sha256') and s.expires>now();
  if uid is null then return '{"error":"Session expired. Sign in again.","expired":true}'; end if;
  if op='save' then
   insert into game_private.shift_one(player,mission) values(uid,station) on conflict do nothing;
  elsif op='reset_all' then
   delete from game_private.shift_one where player=uid;
  elsif op='reset_last' then
   delete from game_private.shift_one where player=uid and mission=station
    and station=(select mission from game_private.shift_one where player=uid order by completed_at desc nulls last,mission desc limit 1);
   if not found then return '{"error":"Progress changed. Reload and try again."}'; end if;
  end if;
 else return '{"error":"Invalid action"}';
 end if;
 return jsonb_build_object('id',uid,'username',(select username from game_private.users where id=uid),'email',addr,'token',token,'missions',
  array(select mission from game_private.shift_one where player=uid order by completed_at nulls first,mission));
end $$;
commit;
