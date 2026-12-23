-- Phase 5F.1. Named exits use the existing versioned portal graph.
begin;
do $migration$
declare
 fn text:=pg_get_functiondef('game_private.validate_before_activity(jsonb)'::regprocedure);
 guard text:='(sx>=x and sx<x+w and sy>=y and sy<y+h)';
begin
 if strpos(fn,guard)=0 then raise exception 'Unexpected zone validator'; end if;
 -- A manual exit can share an arrival tile. Automatic exits must stay clear.
 execute replace(fn,guard,'(coalesce(p#>>''{exit,activation}'','''')<>''manual'' and sx>=x and sx<x+w and sy>=y and sy<y+h)');
end $migration$;
alter function game_private.validate_layout(jsonb) rename to validate_before_exits;
create function game_private.validate_layout(d jsonb) returns void language plpgsql set search_path='' as $$
declare p jsonb; e jsonb;
begin
 perform game_private.validate_before_exits(d);
 for p in select z->'portal' from jsonb_array_elements(d->'zonePortals') z where z->'portal' ? 'exit' loop
  e:=p->'exit';
  if not coalesce(jsonb_typeof(e)='object' and jsonb_typeof(e->'label')='string'
   and length(trim(e->>'label')) between 1 and 60 and e->>'activation' in ('manual','auto')
   and jsonb_typeof(e->'visible')='boolean' and p->'twoWay'='false'::jsonb,false)
   then raise exception 'Set exit name, activation and marker visibility'; end if;
 end loop;
end $$;
revoke all on function game_private.validate_before_exits(jsonb),game_private.validate_layout(jsonb) from public,anon,authenticated;
-- Permit staff interactions along a verified return path through an earlier module.
do $activity$
declare
 fn text:=pg_get_functiondef('game_private.activity(uuid,text,jsonb)'::regprocedure);
 old_clause text:=$old$  select game_private.story_doc(doc->'startEvent'->>'after')->'campus' into campus;
  if not exists(select from jsonb_array_elements(campus->'layout'->'buildings') b where b->'portal'->>'id'=doc->'campus'->>'id')$old$;
 new_clause text:=$new$  if payload->>'parent' is not null and payload->>'parent' is distinct from doc#>>'{startEvent,after}'
     and not exists(select from game_private.played_topics h where h.player=uid and h.run_start=started and h.module=payload->>'parent')
   then return '{"error":"Map unavailable."}'; end if;
  select game_private.story_doc(coalesce(payload->>'parent',doc#>>'{startEvent,after}'))->'campus' into campus;
  if not exists(select from (select campus->'layout' as d union all select value from jsonb_each(campus->'destinations')) maps,
    lateral jsonb_array_elements(d->'buildings') b where b->'portal'->>'id'=doc->'campus'->>'id')$new$;
begin
 if strpos(fn,old_clause)=0 then raise exception 'Unexpected activity resolver'; end if;
 execute replace(fn,old_clause,new_clause);
end $activity$;
notify pgrst,'reload schema';
commit;
