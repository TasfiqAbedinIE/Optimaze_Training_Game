-- Phase 5E. Sequences run on successful completion of a published module.
begin;
alter table public.gameplay add column finish_sequence jsonb not null default '[]';
alter function game_private.story_doc(text) rename to doc_before_sequences;
create function game_private.story_doc(m text) returns jsonb language sql stable set search_path='' as $$
 select game_private.doc_before_sequences(m)||jsonb_build_object('sequence',finish_sequence)
 from public.gameplay where code=m
$$;

alter function game_private.publish_story(jsonb) rename to publish_before_sequences;
create function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
declare
 m text:=doc->>'code'; steps jsonb:=coalesce(doc->'sequence','[]'); s jsonb; k text;
 campus jsonb; layout jsonb; entities jsonb; link jsonb; i int:=0; depth int:=0;
begin
 if not(doc ? 'sequence') and exists(select from public.gameplay where code=m and finish_sequence<>'[]')
 then raise exception 'Reload the sequence editor before publishing'; end if;
 perform game_private.publish_before_sequences(doc);
 if jsonb_array_length(steps)>32 then raise exception 'Use at most 32 sequence steps'; end if;
 campus:=game_private.doc_before_sequences(m)->'campus';
 layout:=campus->'layout';
 entities:=coalesce(doc->'entities','[]')||coalesce(layout->'characters','[]');
 perform game_private.check_activity_effects(steps);
 for s in select value from jsonb_array_elements(steps) loop
  i:=i+1; k:=s->>'kind';
  if k is null or k not in ('say','hint','walk','follow','player','wait','pause','lock','unlock','map','score','next')
   or (k in ('say','hint') and not coalesce(length(trim(s->>'text')) between 1 and 500,false))
   or (k='pause' and not coalesce((s->>'seconds')::int between 1 and 300,false))
   or (k in ('walk','follow') and not exists(select from jsonb_array_elements(entities) e
       where e->>'type'='npc' and e->>'id'=s->>'actor' and coalesce(e->>'scope','')=''))
   or (k in ('walk','follow','player','wait') and not coalesce(
    (s->>'x')::int between 0 and coalesce((layout->>'width')::int*16,600)-1 and
    (s->>'y')::int between 0 and coalesce((layout->>'height')::int*16,360)-1,false))
   or (k in ('walk','follow','player') and not coalesce(s->>'speed' in ('16','32','48','64','96'),false))
   or (k='wait' and not coalesce((s->>'w')::int between 1 and 4096 and (s->>'h')::int between 1 and 4096,false))
   or (k='next' and (i<>jsonb_array_length(steps) or not exists(select from public.gameplay
     where code=s->>'code' and code<>m and coalesce(start_event->>'after','') in ('',m))))
  then raise exception 'Invalid sequence step %',i; end if;
  if k='map' then
   depth:=depth+1;
   select b->'portal' into link from jsonb_array_elements(coalesce(layout->'buildings','[]')||coalesce(layout->'zonePortals','[]')) b
    where b->>'id'=s->>'portal';
   layout:=campus->'destinations'->((link->>'id')||':'||(link->>'revision'));
   if layout is null or depth>24 then raise exception 'Invalid linked map at step %',i; end if;
   entities:=coalesce(layout->'characters','[]');
  end if;
 end loop;
 update public.gameplay set finish_sequence=steps where code=m;
 if exists(with recursive edges(src,dst) as (
  select module,next_module from public.dialogue_nodes where next_module is not null
  union select start_event->>'after',code from public.gameplay where coalesce(start_event->>'after','')<>''
  union select code,finish_sequence->-1->>'code' from public.gameplay where finish_sequence->-1->>'kind'='next'
 ), links(reached) as (select dst from edges where src=m union select dst from edges join links on src=reached)
 select from links where reached=m) then raise exception 'Sequence creates a module cycle'; end if;
end $$;

alter function game_private.story(text,text,jsonb) rename to story_before_sequences;
create function game_private.story(ticket text,action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid; r jsonb; m text; stamp timestamptz; steps jsonb; i int; s jsonb; result jsonb;
begin
 if action not in ('sequence','continue','explore','topic','inspect','replay') then
  return game_private.story_before_sequences(ticket,action,payload);
 end if;
 select player into uid from game_private.sessions where token_hash=extensions.digest(ticket,'sha256') and expires>now();
 if uid is null then return '{"expired":true,"error":"Please sign in again."}'; end if;
 select outcome,clock_start into r,stamp from game_private.player_progress where player=uid for update;
 m:=r->>'module'; i:=coalesce((r->>'sequenceStep')::int,0);
 if r->>'status'='passed' then
  select finish_sequence into steps from public.gameplay where code=m and revision=(r->>'revision')::int for share;
  s:=steps->i;
 end if;
 if action<>'sequence' then
  if s is not null then return '{"error":"Finish the current sequence first."}'; end if;
  return game_private.story_before_sequences(ticket,action,payload);
 end if;
 if s is null or m is distinct from payload->>'module' or r->>'revision' is distinct from payload->>'revision'
  or floor(extract(epoch from stamp)*1000)::bigint is distinct from (payload->>'runId')::bigint
  or i is distinct from (payload->>'step')::int or (r->>'readyAt')::bigint>extract(epoch from clock_timestamp())*1000
 then return '{"error":"Sequence changed. Reload the game to resume."}'; end if;
 if s->>'kind'='next' then
  update game_private.player_progress set outcome=jsonb_set(r,'{nextModule}',s->'code') where player=uid;
  result:=game_private.story_before_sequences(ticket,'continue','{}');
  if result is null or result ? 'error' then raise exception 'Unable to start the next module'; end if;
  return result;
 elsif s->>'kind'='wait' and not coalesce(
  abs((payload->>'x')::numeric-(s->>'x')::numeric)*2<=(s->>'w')::numeric and
  abs((payload->>'y')::numeric-(s->>'y')::numeric)*2<=(s->>'h')::numeric,false)
 then return '{"error":"Reach the destination first."}';
 elsif s->>'kind'='score' then
  r:=game_private.award_activity(uid,game_private.story_doc(m),'sequence:'||m||':'||i,s->'effects');
 end if;
 r:=r||jsonb_build_object('sequenceStep',i+1,'sequencePoint',jsonb_build_array((payload->>'x')::int,(payload->>'y')::int));
 update game_private.player_progress set outcome=r where player=uid;
 return jsonb_build_object('outcome',r);
end $$;
revoke all on function game_private.doc_before_sequences(text),game_private.story_doc(text),
 game_private.publish_before_sequences(jsonb),game_private.publish_story(jsonb),
 game_private.story_before_sequences(text,text,jsonb),game_private.story(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.story(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
