begin;
-- Keep stored snapshots immutable. Resolve only the references used by the game.
alter table public.gameplay add column campus_pinned boolean not null default false;

create function game_private.live_links(d jsonb, owner_key uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare field text; items jsonb;
begin
 foreach field in array array['buildings','zonePortals'] loop
  if not (d ? field) then continue; end if;
  select jsonb_agg(case when v.revision is null or b#>'{portal,pinned}'='true'::jsonb then b
    else jsonb_set(b,'{portal}',(b->'portal')||jsonb_build_object('revision',v.revision,'name',v.layout->>'name')) end order by i)
  into items from jsonb_array_elements(d->field) with ordinality a(b,i)
  left join game_private.maps m on m.owner_id=owner_key and m.id::text=b#>>'{portal,id}'
  left join game_private.map_versions v on v.map_id=m.id and v.revision=m.published_revision;
  if items is not null then d:=jsonb_set(d,array[field],items); end if;
 end loop;
 return d;
end $$;

-- Use the existing bounded traversal and ownership checks at every depth.
do $migration$
declare fn text:=pg_get_functiondef('game_private.portal_maps(jsonb,uuid,boolean)'::regprocedure);
begin
 if strpos(fn,'select v.layout into target')=0 then raise exception 'Unexpected portal resolver'; end if;
 execute replace(replace(fn,'game_private.portal_maps(','game_private.live_graph('),
  'select v.layout into target','select game_private.live_links(v.layout,owner_key) into target');
end $migration$;

create or replace function game_private.doc_before_responses(m text) returns jsonb language sql stable set search_path='' as $$
 select game_private.story_without_campus(m)||jsonb_build_object('campus',
  case when g.campus_id is not null then jsonb_build_object('id',v.map_id,'revision',v.revision,
   'pinned',g.campus_pinned,'layout',l.d,'destinations',game_private.live_graph(l.d,a.owner_id,false)) end)
 from public.gameplay g left join game_private.map_versions v on (v.map_id,v.revision)=(g.campus_id,g.campus_revision)
 left join game_private.maps a on a.id=v.map_id
 cross join lateral (select game_private.live_links(v.layout,a.owner_id) d) l where g.code=m
$$;

-- A stale story editor cannot silently assign an obsolete campus.
alter function game_private.publish_story(jsonb) rename to publish_before_live_maps;
create function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
declare pinned boolean:=coalesce(doc#>'{campus,pinned}'='true'::jsonb,false); rev int; uid uuid;
begin
 if doc#>>'{campus,id}' is not null then
  select owner_id into strict uid from game_private.maps where id=(doc#>>'{campus,id}')::uuid;
  perform pg_advisory_xact_lock(hashtextextended('game_maps:'||uid::text,0));
  select published_revision into strict rev from game_private.maps where id=(doc#>>'{campus,id}')::uuid;
  if not pinned and rev is not null then doc:=jsonb_set(doc,'{campus,revision}',to_jsonb(rev)); end if;
 end if;
 perform game_private.publish_before_live_maps(doc);
 update public.gameplay set campus_pinned=pinned where code=doc->>'code';
end $$;

create function game_private.sync_live_maps(uid uuid) returns void language plpgsql set search_path='' as $$
declare g record; n record; c jsonb; d jsonb; r jsonb; p jsonb; step jsonb; leg text; label text; actors jsonb;
begin
 -- Check incoming doors and zones before making the publication visible.
 for g in select v.layout from game_private.maps a join game_private.map_versions v
  on (a.id,a.published_revision)=(v.map_id,v.revision) where a.owner_id=uid loop
  begin
   perform game_private.live_graph(game_private.live_links(g.layout,uid),uid,true);
  exception when others then raise exception 'Check the entrance from %: %',g.layout->>'name',sqlerrm;
  end;
 end loop;
 update public.gameplay s set campus_revision=a.published_revision from game_private.maps a
 where s.campus_id=a.id and a.owner_id=uid and not s.campus_pinned and s.campus_revision<>a.published_revision;

 for g in select s.* from public.gameplay s join game_private.maps a on a.id=s.campus_id where a.owner_id=uid loop
  c:=game_private.doc_before_responses(g.code)->'campus';
  d:=c->'layout';
  actors:=g.map_entities||coalesce(d->'characters','[]')||coalesce(d->'machines','[]');
  if g.start_event->>'kind' in ('npc','object','zone') and not exists(
    select from jsonb_array_elements(actors) a where a->>'id'=g.start_event->>'target')
   then raise exception 'Missing start target in %',g.code; end if;
  if exists(select from jsonb_array_elements(g.map_entities) e where
    (e->>'x')::int>(d->>'width')::int*16-10 or (e->>'y')::int>(d->>'height')::int*16-17 or
    exists(select from jsonb_array_elements(coalesce(d->'buildings','[]')||coalesce(d->'machines','[]')) b
     where (e->>'x')::numeric/16 between (b->>'x')::numeric-.374 and (b->>'x')::numeric+(b->>'w')::int+.374
     and (e->>'y')::numeric/16 between (b->>'y')::numeric-.374 and (b->>'y')::numeric+(b->>'h')::int+.374))
   then raise exception 'Check the story markers in %',g.code; end if;
  if exists(with targets as (
    select target from public.dialogue_nodes where module=g.code and kind='exploration' and remote is null
    union select item->>'target' from jsonb_each(g.interaction_rules) t, lateral jsonb_array_elements(t.value) item)
   select from targets where not exists(select from jsonb_array_elements(g.map_entities||coalesce(d->'buildings','[]')) b where b->>'id'=target))
   then raise exception 'Missing mission target in %',g.code; end if;
  for step in select value from jsonb_array_elements(g.finish_sequence) loop
   if step->>'kind'='map' then
    select b->'portal' into p from jsonb_array_elements(coalesce(d->'buildings','[]')||coalesce(d->'zonePortals','[]')) b where b->>'id'=step->>'portal';
    d:=c->'destinations'->((p->>'id')||':'||(p->>'revision'));
    actors:=coalesce(d->'characters','[]');
    if d is null then raise exception 'Missing sequence portal in %',g.code; end if;
   elsif step->>'kind' in ('walk','follow','wait','player') and (
     (step->>'x')::int>=(d->>'width')::int*16 or (step->>'y')::int>=(d->>'height')::int*16 or
     (step->>'kind' in ('walk','follow') and not exists(select from jsonb_array_elements(actors) a where a->>'id'=step->>'actor')))
    then raise exception 'Check the completion sequence in %',g.code;
   end if;
  end loop;
 end loop;

 -- Rebind by stable map, portal and target IDs, never by display name.
 for n in select t.* from public.dialogue_nodes t join public.gameplay s on s.code=t.module
  join game_private.maps a on a.id=s.campus_id where t.remote is not null and a.owner_id=uid loop
  r:=n.remote;
  c:=game_private.doc_before_responses(coalesce(nullif(r->>'parent',''),n.module))->'campus';
  p:=c;d:=c->'layout';
  for leg in select jsonb_array_elements_text(r->'trail') loop
   select b->'portal' into p from jsonb_array_elements(coalesce(d->'buildings','[]')||coalesce(d->'zonePortals','[]')) b where b->>'id'=leg;
   d:=c->'destinations'->((p->>'id')||':'||(p->>'revision'));
  end loop;
  if d is null or p->>'id' is distinct from r->>'map' then raise exception 'Missing route to % in %',r->>'name',n.module; end if;
  r:=r||jsonb_build_object('revision',p->'revision','name',d->>'name');
  if game_private.mission_map(n.module,r) is null then raise exception 'Missing return link for %',n.module; end if;
  if r->>'kind'='zone' then
   perform game_private.validate_layout(jsonb_set(d,'{spawn}',jsonb_build_object('x',(r->>'x')::int+.5,'y',(r->>'y')::int+.5)));
  else
   select b->>'name' into label from jsonb_array_elements(case when r->>'kind'='building' then d->'buildings' else d->'characters' end) b where b->>'id'=r->>'id';
   if label is null then raise exception 'Missing target % in %',r->>'label',n.module; end if;
   r:=r||jsonb_build_object('label',label);
  end if;
  if r<>n.remote then update public.dialogue_nodes set remote=r where module=n.module and id=n.id; end if;
 end loop;
end $$;

alter function game_private.maps_rpc(text,text,jsonb) rename to maps_before_live_links;
create function game_private.maps_rpc(ticket text,action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; uid uuid;
begin
 result:=game_private.maps_before_live_links(ticket,action,payload);
 if result ? 'error' or not (result ? 'layout') then return result; end if;
 select owner_id into strict uid from game_private.maps where id=(result->>'id')::uuid;
 if action='publish' then perform game_private.sync_live_maps(uid); end if;
 if action in ('open','publish') or payload->'resolveLinks'='true' then
  result:=jsonb_set(result,'{layout}',game_private.live_links(result->'layout',uid));
 end if;
 return result;
exception when raise_exception then
 if action='publish' then return jsonb_build_object('error','Map not published. '||sqlerrm); end if;
 raise;
end $$;
revoke all on function game_private.live_links(jsonb,uuid),game_private.live_graph(jsonb,uuid,boolean),
 game_private.sync_live_maps(uuid),game_private.publish_before_live_maps(jsonb),game_private.publish_story(jsonb),
 game_private.maps_before_live_links(text,text,jsonb),game_private.maps_rpc(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.maps_rpc(text,text,jsonb) to anon;
select game_private.sync_live_maps(player) from game_private.story_owner;
notify pgrst,'reload schema';
commit;
