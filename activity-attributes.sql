-- Activity scores and conversations before a module starts.
begin;
alter table game_private.player_progress
 add column activity_claims jsonb not null default '{}',
 add column entry_claims jsonb not null default '{}';

create function game_private.check_activity_effects(items jsonb) returns void
language plpgsql set search_path='' as $$
declare changes jsonb;
begin
 for changes in
  select item->'effects' from jsonb_array_elements(items) item where item ? 'effects'
  union all
  select topic->'effects' from jsonb_array_elements(items) item,
   lateral jsonb_array_elements(item->'topics') topic where topic ? 'effects'
 loop
  if exists(select from jsonb_each(changes) where
   key not in ('Respect','Communication','Integrity','Patience','Responsibility','Intelligence','Creativity')
   or jsonb_typeof(value)<>'number' or value::text !~ '^-?[0-9]{1,4}$')
   then raise exception 'Invalid activity attribute change'; end if;
 end loop;
end $$;

alter function game_private.validate_layout(jsonb) rename to validate_before_activity;
create function game_private.validate_layout(d jsonb) returns void language plpgsql set search_path='' as $$
begin
 perform game_private.validate_before_activity(d);
 perform game_private.check_activity_effects(d->'characters');
 perform game_private.check_activity_effects(d->'machines');
 perform game_private.check_activity_effects(b->'interior'->'machines') from jsonb_array_elements(d->'buildings') b;
end $$;
alter function game_private.publish_story(jsonb) rename to publish_before_activity;
create function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
begin
 perform game_private.check_activity_effects(doc->'entities');
 perform game_private.check_activity_effects(n->'rules') from jsonb_array_elements(doc->'nodes') n;
 perform game_private.publish_before_activity(doc);
end $$;

-- The caller holds the progress row lock. Never accept point values from a player.
create function game_private.award_activity(uid uuid,doc jsonb,claim text,changes jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare r jsonb; claims jsonb; totals jsonb; failed boolean;
begin
 select outcome,activity_claims into r,claims from game_private.player_progress where player=uid for update;
 if claims ? claim then return r; end if;
 if not exists(select from jsonb_each_text(changes) where value::int<>0) then
  if claim like 'choice:%' then
   update game_private.player_progress set activity_claims=claims||jsonb_build_object(claim,true) where player=uid;
  end if;
  return r;
 end if;
 r:=coalesce(r,jsonb_build_object('module',doc->'code','revision',doc->'revision','status','active','node',doc->'start'));
 select jsonb_object_agg(k,least(50,greatest(0,v))),bool_or(v<0) into totals,failed from
  (select k,coalesce((r->'scores'->>k)::int,0)+coalesce((changes->>k)::int,0) v
   from unnest(array['Respect','Communication','Integrity','Patience','Responsibility','Intelligence','Creativity']) k) s;
 r:=r||jsonb_build_object('scores',totals);
 if failed then
  r:=r||jsonb_build_object('status','failed','speaker','Training','reply','An attribute fell below zero.');
 end if;
 update game_private.player_progress set outcome=r,activity_claims=claims||jsonb_build_object(claim,true) where player=uid;
 return r;
end $$;

-- Resolve a character or inspection from the published module and its linked snapshots.
create function game_private.activity(uid uuid,action text,payload jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 r jsonb; started timestamptz; doc jsonb; campus jsonb; layout jsonb; entities jsonb;
 m text; leg text; link jsonb; actor jsonb; topic jsonb; idx int; claim text;
 trail jsonb:=coalesce(payload->'trail','[]'); outside boolean:=coalesce((payload->>'outside')::boolean,false);
begin
 select clock_start,outcome into started,r from game_private.player_progress where player=uid for update;
 m:=coalesce(r->>'module','D1M1');
 select game_private.story_doc(code) into doc from public.gameplay where code=m for share;
 if started is null or m is distinct from payload->>'module'
  or doc->>'revision' is distinct from payload->>'revision'
  or (r ? 'revision' and r->>'revision' is distinct from doc->>'revision')
  or floor(extract(epoch from started)*1000)::bigint is distinct from (payload->>'runId')::bigint
  or r->>'status'='failed' or jsonb_array_length(trail)>25
 then return '{"error":"Story changed. Reload the game."}'; end if;
 campus:=doc->'campus';
 if outside then
  select game_private.story_doc(doc->'startEvent'->>'after')->'campus' into campus;
  if not exists(select from jsonb_array_elements(campus->'layout'->'buildings') b where b->'portal'->>'id'=doc->'campus'->>'id')
   then return '{"error":"Map unavailable."}'; end if;
 end if;
 layout:=campus->'layout';
 for leg in select jsonb_array_elements_text(trail) loop
  select b into link from jsonb_array_elements(coalesce(layout->'buildings','[]')||coalesce(layout->'zonePortals','[]')) b where b->>'id'=leg;
  layout:=case when link ? 'portal' then campus->'destinations'->((link->'portal'->>'id')||':'||(link->'portal'->>'revision')) else link->'interior' end;
  if layout is null then return '{"error":"Linked map unavailable."}'; end if;
 end loop;
 entities:=case when not outside and trail='[]' then coalesce(doc->'entities','[]') else '[]' end;
 select e into actor from jsonb_array_elements(entities||coalesce(layout->'characters','[]')||coalesce(layout->'machines','[]')) e
  where e->>'id'=payload->>'entity' and (coalesce(e->>'scope','')='' or e->>'scope'=r->>'node') limit 1;
 if actor is null then return '{"error":"This interaction is unavailable. Reload the game."}'; end if;
 if action='topic' then
  select q,(i-1)::int into topic,idx from jsonb_array_elements(actor->'topics') with ordinality t(q,i)
   where q->>'question'=payload->>'question' and (not(payload ? 'index') or i-1=(payload->>'index')::int) limit 1;
  if topic is null then return '{"error":"This topic is unavailable. Reload the game."}'; end if;
  insert into game_private.played_topics(player,run_start,module,title,topic)
   values(uid,started,m,doc->>'title',topic->>'question') on conflict do nothing;
 end if;
 claim:=(case when action='topic' then 'choice:' else 'visit:' end)||jsonb_build_array(m,actor->>'id')::text;
 r:=game_private.award_activity(uid,doc,claim,coalesce(topic,actor)->'effects');
 return jsonb_build_object('saved',true,'outcome',r);
end $$;

alter function game_private.story(text,text,jsonb) rename to story_before_activity;
revoke all on function game_private.story_before_activity(text,text,jsonb) from public,anon,authenticated;
create function game_private.story(ticket text,action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid; result jsonb; r jsonb; doc jsonb; changes jsonb; claim text; target text; items jsonb;
begin
 if action not in ('inspect','topic','interact','activate','reset','replay','continue','explore') then
  return game_private.story_before_activity(ticket,action,payload);
 end if;
 select player into uid from game_private.sessions where token_hash=extensions.digest(ticket,'sha256') and expires>now();
 if uid is null then return '{"expired":true,"error":"Please sign in again."}'; end if;
 if action in ('inspect','topic') then return game_private.activity(uid,action,payload); end if;

 result:=game_private.story_before_activity(ticket,action,payload);
 if result is null or result ? 'error' then return result; end if;
 doc:=result->'story';
 if action in ('reset','continue','explore') then
  update game_private.player_progress set activity_claims='{}',entry_claims='{}' where player=uid;
  return result;
 elsif action='interact' then
  target:=payload->>'building';
  select obj->'effects' into changes from jsonb_array_elements(doc->'nodes') n,
   lateral jsonb_array_elements(n->'rules') obj where n->>'id'=payload->>'node' and obj->>'target'=target;
  claim:='objective:'||jsonb_build_array(doc->'code',payload->'node',target)::text;
 else
  if action='activate' then
   update game_private.player_progress set entry_claims=activity_claims where player=uid;
  else
   update game_private.player_progress set activity_claims=entry_claims where player=uid;
  end if;
  target:=doc->'startEvent'->>'target';
  items:=coalesce(doc->'entities','[]')||coalesce(doc#>'{campus,layout,characters}','[]')||coalesce(doc#>'{campus,layout,machines}','[]');
  select e->'effects' into changes from jsonb_array_elements(items) e where e->>'id'=target limit 1;
  claim:='visit:'||jsonb_build_array(doc->>'code',target)::text;
 end if;
 if changes is null then return result; end if;
 r:=game_private.award_activity(uid,doc,claim,changes);
 return result||jsonb_build_object('outcome',r);
end $$;
revoke all on function game_private.check_activity_effects(jsonb),game_private.validate_layout(jsonb),
 game_private.publish_story(jsonb),game_private.award_activity(uuid,jsonb,text,jsonb),
 game_private.activity(uuid,text,jsonb),game_private.story(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.story(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
