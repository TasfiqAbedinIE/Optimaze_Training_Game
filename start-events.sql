-- Phase 5D.1. Module entry conditions and character paths.
begin;
alter table public.gameplay add column start_event jsonb not null default '{"kind":"auto"}';
alter table game_private.player_progress add column opened_module text, add column entry_snapshot jsonb;
create function game_private.validate_walks(items jsonb,w int,h int) returns void language plpgsql set search_path='' as $$
declare actor jsonb; path jsonb; p jsonb;
begin
 for actor in select value from jsonb_array_elements(items) where value ? 'walk' loop
  path:=actor->'walk';
  if not coalesce(actor->>'type'='npc' and path->>'mode' in ('back','loop')
    and jsonb_typeof(path->'speed')='number' and (path->>'speed')::int in (16,32,48,64)
    and jsonb_typeof(path->'pause')='number' and (path->>'pause')::int in (0,1,2,3,5,10)
    and jsonb_typeof(path->'points')='array' and jsonb_array_length(path->'points') between 1 and 12,false)
   then raise exception 'Invalid walking path'; end if;
  for p in select value from jsonb_array_elements(path->'points') loop
   if not coalesce(jsonb_typeof(p->'x')='number' and jsonb_typeof(p->'y')='number'
    and (p->>'x')::int between 0 and w-1 and (p->>'y')::int between 0 and h-1,false)
    then raise exception 'Walking path outside map'; end if;
  end loop;
 end loop;
end $$;
alter function game_private.validate_layout(jsonb) rename to validate_before_walks;
create function game_private.validate_layout(d jsonb) returns void language plpgsql set search_path='' as $$
begin
 perform game_private.validate_before_walks(d);
 perform game_private.validate_walks(d->'characters',(d->>'width')::int*16,(d->>'height')::int*16);
end $$;

alter function game_private.publish_story(jsonb) rename to publish_before_events;
create function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
declare
 ev jsonb:=coalesce(doc->'startEvent','{"kind":"auto"}'); k text:=ev->>'kind'; m text:=doc->>'code';
 prior text:=nullif(ev->>'after',''); dest text:=ev->>'target'; d jsonb;
begin
 if not(doc ? 'startEvent') and exists(select from public.gameplay where code=m and start_event->>'kind'<>'auto')
 then raise exception 'Reopen the updated editor'; end if;
 perform game_private.publish_before_events(doc);
 d:=game_private.module_layout(doc);
 perform game_private.validate_walks(doc->'entities',coalesce((d->>'width')::int*16,600),coalesce((d->>'height')::int*16,360));
 if (ev ? 'repeat' and jsonb_typeof(ev->'repeat')<>'boolean') or k is null or k not in ('auto','map','npc','zone','object') or length(ev->>'hint')>150
  or (k='map' and d is null) or (prior is not null and (k='auto' or m='D1M1' or not exists(select from public.gameplay where code=prior)))
 then raise exception 'Invalid start trigger'; end if;
 if k in ('npc','zone','object') and not exists(
  select from jsonb_array_elements(doc->'entities') e where e->>'type'=k and e->>'scope'='' and e->>'id'=dest
  union all select from jsonb_array_elements(d->'characters') a where k='npc' and a->>'id'=dest
  union all select from jsonb_array_elements(d->'machines') a where k='object' and a->>'id'=dest
 ) then raise exception 'Missing start target'; end if;
 update public.gameplay set start_event=ev where code=m;
 if exists(with recursive edges(src,dst) as (
  select module,next_module from public.dialogue_nodes where next_module is not null
  union select start_event->>'after',code from public.gameplay where coalesce(start_event->>'after','')<>''
 ), links(reached) as (select dst from edges where src=m union select dst from edges join links on src=reached)
 select from links where reached=m) then raise exception 'Module prerequisite cycle'; end if;
end $$;

alter function game_private.story_doc(text) rename to doc_before_events;
create function game_private.story_doc(m text) returns jsonb language sql stable set search_path='' as $$
 select game_private.doc_before_events(m)||jsonb_build_object('startEvent',start_event) from public.gameplay where code=m
$$;

alter function game_private.story(text,text,jsonb) rename to story_before_events;
create function game_private.story(ticket text,action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid; r jsonb; result jsonb; ev jsonb; m text; opened text; dest text; rev int; first_node text;
 pending boolean; events jsonb; snap jsonb;
begin
 if action not in ('load','answer','continue','reset','enter','interact','activate','explore','replay') then
  return game_private.story_before_events(ticket,action,payload);
 end if;
 select player into uid from game_private.sessions where token_hash=extensions.digest(ticket,'sha256') and expires>now();
 if uid is null then return '{"expired":true,"error":"Please sign in again."}'; end if;
 insert into game_private.player_progress(player) values(uid) on conflict do nothing;
 select outcome,opened_module,entry_snapshot into r,opened,snap from game_private.player_progress where player=uid for update;
 m:=coalesce(r->>'module','D1M1');
 select start_event,revision,start_node into ev,rev,first_node from public.gameplay where code=m for share;
 pending:=ev->>'kind' in ('npc','object','zone') and opened is distinct from m and
  (r is null or (r->>'status'='active' and r->>'node'=first_node and (r->>'revision')::int=rev));
 if action='activate' then
  if pending is not true or m is distinct from payload->>'module' or rev is distinct from (payload->>'revision')::int
   or ev->>'kind' is distinct from payload->>'kind' or ev->>'target' is distinct from payload->>'target'
   then return '{"error":"This start trigger is unavailable. Reload the game."}'; end if;
  update game_private.player_progress set opened_module=m,
   entry_snapshot=case when ev->'repeat'='true' then jsonb_build_object('outcome',outcome,'inventory',inventory,'checkpoint',checkpoint,'revision',rev) end
   where player=uid;
  pending:=false;action:='load';
 elsif action='replay' then
  if r->>'status' is distinct from 'passed' or ev->'repeat' is distinct from 'true'::jsonb
   or m is distinct from opened or rev is distinct from (snap->>'revision')::int
   or coalesce((r->>'readyAt')::bigint,0)>extract(epoch from clock_timestamp())*1000
   or m is distinct from payload->>'module' or rev is distinct from (payload->>'revision')::int
   or ev->>'target' is distinct from payload->>'target' then return '{"error":"Replay unavailable."}'; end if;
  update game_private.player_progress set outcome=nullif(snap->'outcome','null'::jsonb),
   inventory=array(select jsonb_array_elements_text(snap->'inventory')),checkpoint=snap->>'checkpoint',completed_targets='{}'
   where player=uid;
  action:='load';
 elsif pending and action in ('answer','enter','interact') then
  return '{"error":"Complete the module start trigger first."}';
 end if;
 if action in ('continue','explore') then
  dest:=case when action='explore' then payload->>'code' else r->>'nextModule' end;
  if r->>'status' is distinct from 'passed' or coalesce((r->>'readyAt')::bigint,0)>extract(epoch from clock_timestamp())*1000
   or not exists(select from public.gameplay where code=dest and
    (start_event->>'after'=m or (action='continue' and coalesce(start_event->>'after','')='')) for share)
   then raise exception 'Module prerequisite not met'; end if;
  if action='explore' then
   update game_private.player_progress set outcome=jsonb_set(outcome,'{nextModule}',to_jsonb(dest)) where player=uid;
   action:='continue';
  end if;
 end if;
 result:=game_private.story_before_events(ticket,action,payload);
 if result is null or result ? 'error' then return result; end if;
 if action in ('continue','reset') then
  update game_private.player_progress set opened_module=null,entry_snapshot=null where player=uid;
  pending:=result->'story'->'startEvent'->>'kind' in ('npc','object','zone');
 end if;
 if result->'outcome'->>'status'='passed' then
  select coalesce(jsonb_agg(jsonb_build_object('code',code,'title',title,'map',campus_id,'kind',start_event->>'kind') order by code),'[]')
   into events from public.gameplay where start_event->>'after'=result->'outcome'->>'module';
 end if;
 return result||jsonb_build_object('pendingStart',coalesce(pending,false),'events',coalesce(events,'[]'));
end $$;
revoke all on function game_private.validate_walks(jsonb,int,int),game_private.validate_before_walks(jsonb),
 game_private.validate_layout(jsonb),game_private.publish_before_events(jsonb),game_private.publish_story(jsonb),
 game_private.doc_before_events(text),game_private.story_doc(text),game_private.story_before_events(text,text,jsonb),
 game_private.story(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.story(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
