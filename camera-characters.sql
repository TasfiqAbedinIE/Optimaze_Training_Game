-- Phase 5C.2. Existing maps default to Fill screen and existing NPCs to Employee.
begin;
alter table game_private.users add column outfit text
 check(outfit in ('Blue','Teal','Green','Red','Amber','Violet'));

-- Preserve session checks and all progression logic in the installed RPC.
do $migration$
declare
 definition text:=pg_get_functiondef('game_private.story(text,text,jsonb)'::regprocedure);
 branch text:=$q$if action in ('interact','enter') then$q$;
 response text:=$q$jsonb_build_object('inventory',inventory,$q$;
begin
 if (select md5(prosrc) from pg_proc where oid='game_private.story(text,text,jsonb)'::regprocedure)<>'f24ba72914d8263b26905ca39e2a59e0'
 then raise exception 'Unexpected story function. Check the installed migrations.'; end if;
 execute replace(replace(definition,branch,$q$if action='outfit' then
  if not coalesce(payload->>'color' in ('Blue','Teal','Green','Red','Amber','Violet'),false)
   then return '{"error":"Choose an employee outfit."}'; end if;
  update game_private.users set outfit=payload->>'color' where id=uid;
  return jsonb_build_object('outfit',payload->>'color');
 end if;
 $q$||branch),response,$q$jsonb_build_object('outfit',(select outfit from game_private.users where id=uid),'inventory',inventory,$q$);
end $migration$;

create function game_private.check_roles(items jsonb) returns void language plpgsql set search_path='' as $$
begin
 if exists(select from jsonb_array_elements(items) e where e ? 'role'
   and not coalesce(e->>'type'='npc' and e->>'role' in ('Operator','Guard','Storeman','Manager','Employee','Supervisor'),false))
 then raise exception 'Invalid character type'; end if;
end $$;

alter function game_private.validate_layout(jsonb) rename to validate_floor_plan;
create function game_private.validate_layout(d jsonb) returns void language plpgsql set search_path='' as $$
declare
 settings jsonb:=d->'camera'; actors jsonb:=coalesce(d->'characters','[]'); actor jsonb; topic jsonb;
 w int; h int; x int; y int;
begin
 perform game_private.validate_floor_plan(d);
 if settings is not null and not coalesce(
  settings->>'mode' in ('fill','fit','fixed') and settings->>'follow' in ('center','edge')
  and jsonb_typeof(settings->'zoom')='number' and (settings->>'zoom')::numeric in (0.5,1,1.5,2,3,4),false)
 then raise exception 'Invalid camera settings'; end if;
 if jsonb_typeof(actors)<>'array' or jsonb_array_length(actors)>60
 or (select count(distinct a->>'id') from jsonb_array_elements(actors) a)<>jsonb_array_length(actors)
 then raise exception 'Invalid character list'; end if;
 perform game_private.check_roles(actors);
 w:=(d->>'width')::int; h:=(d->>'height')::int;
 for actor in select value from jsonb_array_elements(actors) loop
  x:=(actor->>'x')::int; y:=(actor->>'y')::int;
  if not coalesce(actor->>'type'='npc' and actor->>'id' ~ '^actor_[a-z0-9-]{1,60}$'
   and actor ? 'role' and actor->>'scope'=''
   and jsonb_typeof(actor->'name')='string' and length(trim(actor->>'name')) between 1 and 60
   and jsonb_typeof(actor->'message')='string' and length(actor->>'message')<=500
   and jsonb_typeof(actor->'x')='number' and jsonb_typeof(actor->'y')='number'
   and x between 10 and w*16-10 and y between 16 and h*16-17 and mod(x,2)=0 and mod(y,2)=0
   and jsonb_typeof(coalesce(actor->'topics','[]'))='array' and jsonb_array_length(coalesce(actor->'topics','[]'))<=8,false)
  then raise exception 'Invalid map character'; end if;
  if exists(select from generate_series((x-6)/16,(x+5)/16) i,generate_series((y-6)/16,(y+5)/16) j
    where substring(d->>'tiles' from j*w+i+1 for 1) ~ '[wXTCKBPL]')
   or exists(select from jsonb_array_elements(d->'buildings') b
    where x>(b->>'x')::numeric*16-6 and x<((b->>'x')::numeric+(b->>'w')::int)*16+6
    and y>(b->>'y')::numeric*16-6 and y<((b->>'y')::numeric+(b->>'h')::int)*16+6)
  then raise exception 'Move characters onto open ground'; end if;
  for topic in select value from jsonb_array_elements(actor->'topics') loop
   if not coalesce(jsonb_typeof(topic->'question')='string' and length(trim(topic->>'question')) between 1 and 120
    and jsonb_typeof(topic->'reply')='string' and length(trim(topic->>'reply')) between 1 and 500,false)
   then raise exception 'Incomplete character conversation'; end if;
  end loop;
 end loop;
end $$;
create function game_private.check_module_roles() returns trigger language plpgsql set search_path='' as $$
begin
 perform game_private.check_roles(new.map_entities);
 return new;
end $$;
create trigger check_module_roles before insert or update of map_entities on public.gameplay
 for each row execute function game_private.check_module_roles();
revoke all on function game_private.validate_layout(jsonb),game_private.check_roles(jsonb),
 game_private.check_module_roles() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
