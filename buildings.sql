-- Phase 5B. Only published map versions may be assigned to a module.
begin;
alter table public.gameplay add column campus_id uuid, add column campus_revision integer,
 add constraint module_campus_version foreign key(campus_id,campus_revision)
 references game_private.map_versions(map_id,revision) match full;
create index gameplay_campus_version on public.gameplay(campus_id,campus_revision);

alter function game_private.validate_layout(jsonb) rename to validate_terrain;
create function game_private.validate_layout(d jsonb) returns void
language plpgsql set search_path='' as $$
declare
 bs jsonb:=coalesce(d->'buildings','[]'); b jsonb; o jsonb;
 w numeric; h numeric; x numeric; y numeric; a numeric; c numeric;
 sx numeric; sy numeric; dx numeric; dy numeric; points point[]:='{}'; pt point;
begin
 perform game_private.validate_terrain(d);
 w:=(d->>'width')::int; h:=(d->>'height')::int;
 if jsonb_typeof(bs)<>'array' or jsonb_array_length(bs)>60 then raise exception 'Invalid building list'; end if;
 if (select count(distinct e->>'id') from jsonb_array_elements(bs) e)<>jsonb_array_length(bs)
 or (select count(distinct lower(trim(e->>'name'))) from jsonb_array_elements(bs) e)<>jsonb_array_length(bs)
 then raise exception 'Building names and IDs must be unique'; end if;
 sx:=coalesce((d->'spawn'->>'x')::numeric,.5); sy:=coalesce((d->'spawn'->>'y')::numeric,h-.5);
 if d ? 'spawn' and not coalesce(jsonb_typeof(d->'spawn'->'x')='number' and jsonb_typeof(d->'spawn'->'y')='number'
  and sx between .375 and w-.375 and sy between .375 and h-.375 and mod(sx*4,1)=0 and mod(sy*4,1)=0,false)
 then raise exception 'Invalid player start'; end if;
 for b in select value from jsonb_array_elements(bs) loop
  x:=(b->>'x')::numeric; y:=(b->>'y')::numeric; a:=(b->>'w')::int; c:=(b->>'h')::int;
  if not coalesce(b->>'id' ~ '^map_[a-z0-9-]{1,60}$' and jsonb_typeof(b->'name')='string'
   and length(trim(b->>'name')) between 1 and 50 and b->>'kind' in ('Office','Factory','Warehouse')
   and b->>'side' in ('north','south','east','west') and b->>'roof' ~ '^#[0-9a-fA-F]{6}$'
   and b->>'wall' ~ '^#[0-9a-fA-F]{6}$' and jsonb_typeof(b->'x')='number' and jsonb_typeof(b->'y')='number'
   and jsonb_typeof(b->'w')='number' and jsonb_typeof(b->'h')='number' and mod(x*4,1)=0 and mod(y*4,1)=0
   and a>=3 and c>=3 and x>=1 and y>=1 and x+a<=w-1 and y+c<=h-1,false)
  then raise exception 'Invalid building'; end if;
  dx:=case b->>'side' when 'west' then x-.75 when 'east' then x+a+.75 else x+a/2 end;
  dy:=case b->>'side' when 'north' then y-.75 when 'south' then y+c+.75 else y+c/2 end;
  if dx<.375 or dx>w-.375 or dy<.375 or dy>h-.375 then raise exception 'Entrance outside campus'; end if;
  foreach pt in array points loop
   if (point(dx,dy) <-> pt)<1.5 then raise exception 'Entrances too close'; end if;
  end loop;
  points:=array_append(points,point(dx,dy));
  for o in select value from jsonb_array_elements(bs) where value->>'id'<>b->>'id' loop
   if (o->>'x')::numeric<x+a+1 and (o->>'x')::numeric+(o->>'w')::int>x-1
    and (o->>'y')::numeric<y+c+1 and (o->>'y')::numeric+(o->>'h')::int>y-1
    then raise exception 'Leave a tile between buildings'; end if;
  end loop;
 end loop;
 points:=array_append(points,point(sx,sy));
 for b in select value from jsonb_array_elements(bs) loop
  x:=(b->>'x')::numeric; y:=(b->>'y')::numeric;
  foreach pt in array points loop
   if pt[0]>x-.375 and pt[0]<x+(b->>'w')::int+.375 and pt[1]>y-.375 and pt[1]<y+(b->>'h')::int+.375
    then raise exception 'Blocked entrance or start'; end if;
  end loop;
 end loop;
end $$;
revoke all on function game_private.validate_layout(jsonb),game_private.validate_terrain(jsonb) from public,anon,authenticated;

alter function game_private.story_doc(text) rename to story_without_campus;
create function game_private.story_doc(m text) returns jsonb language sql stable set search_path='' as $$
 select game_private.story_without_campus(m)||jsonb_build_object('campus',
   case when g.campus_id is not null then jsonb_build_object('id',v.map_id,'revision',v.revision,'layout',v.layout) end)
 from public.gameplay g left join game_private.map_versions v on (v.map_id,v.revision)=(g.campus_id,g.campus_revision)
 where g.code=m
$$;
revoke all on function game_private.story_doc(text),game_private.story_without_campus(text) from public,anon,authenticated;

-- The story RPC verifies the owner. Resolve layout data from the immutable snapshot, never the client.
create function game_private.module_layout(doc jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare d jsonb;
begin
 if doc->'campus' is null or doc->'campus'='null' then return null; end if;
 select layout into strict d from game_private.map_versions
  where map_id=(doc->'campus'->>'id')::uuid and revision=(doc->'campus'->>'revision')::int;
 return d;
end $$;
revoke all on function game_private.module_layout(jsonb) from public,anon,authenticated;

create or replace function game_private.publish_map_story(doc jsonb) returns void language plpgsql set search_path='' as $$
declare
 items jsonb:=coalesce(doc->'entities','[]');
 item jsonb;
 layout jsonb:=game_private.module_layout(doc);
 bs jsonb:=coalesce(layout->'buildings','[]');
 w int:=coalesce((layout->>'width')::int*16,600);
 h int:=coalesce((layout->>'height')::int*16,360);
 m text:=doc->>'code';
begin
 if not(doc ? 'campus') and exists(select from public.gameplay where code=m and campus_id is not null)
 then raise exception 'Reopen the current editor'; end if;
 if jsonb_typeof(items)<>'array' or jsonb_array_length(items)>60 then raise exception 'Invalid campus layout'; end if;
 if (select count(distinct e->>'id') from jsonb_array_elements(items) e)<>jsonb_array_length(items)
 then raise exception 'Invalid or duplicate marker ID'; end if;
 for item in select value from jsonb_array_elements(items) loop
  if exists(select from jsonb_array_elements(bs) b where b->>'id'=item->>'id' or
   ((item->>'x')::numeric/16>(b->>'x')::numeric-.375 and (item->>'x')::numeric/16<(b->>'x')::numeric+(b->>'w')::int+.375
   and (item->>'y')::numeric/16>(b->>'y')::numeric-.375 and (item->>'y')::numeric/16<(b->>'y')::numeric+(b->>'h')::int+.375))
   then raise exception 'Blocked or duplicate marker'; end if;
  if not coalesce((
    jsonb_typeof(item)='object' and (item->>'id') ~ '^map_[a-z0-9-]{1,60}$'
    and item->>'type' in ('npc','object','sign','zone')
    and jsonb_typeof(item->'name')='string' and length(trim(item->>'name')) between 1 and 60
    and jsonb_typeof(item->'message')='string' and length(item->>'message')<=500
    and jsonb_typeof(item->'scope')='string'
    and jsonb_typeof(item->'x')='number' and jsonb_typeof(item->'y')='number'
    and (item->>'x')::int between 10 and w-10 and (item->>'y')::int between 16 and h-17
    and mod((item->>'x')::int,2)=0 and mod((item->>'y')::int,2)=0
    and (item->>'type'<>'zone' or (
      jsonb_typeof(item->'w')='number' and jsonb_typeof(item->'h')='number'
      and (item->>'w')::int between 16 and 2*least((item->>'x')::int,w-(item->>'x')::int)
      and (item->>'h')::int between 16 and 2*least((item->>'y')::int,h-(item->>'y')::int)
    ))),false) then raise exception 'Invalid map element'; end if;
 end loop;
 perform game_private.publish_story_without_map(doc);
 if exists(select from jsonb_array_elements(items) e where e->>'scope'<>'' and
  not exists(select from public.dialogue_nodes where module=m and kind='exploration' and id=e->>'scope'))
 then raise exception 'Invalid mission visibility'; end if;
 if exists(select from public.dialogue_nodes n where n.module=m and n.kind='exploration' and
  (layout is not null or n.target ~ '^map_') and
  not exists(select from jsonb_array_elements(bs) b where b->>'id'=n.target) and
  not exists(select from jsonb_array_elements(items) e where e->>'id'=n.target and e->>'scope' in ('',n.id)))
 then raise exception 'Missing or hidden mission target'; end if;
 -- Stale clients cannot accidentally remove a published layout.
 if not (doc ? 'entities') and exists(select from public.gameplay where code=m and map_entities<>'[]')
 then raise exception 'Update the editor before publishing'; end if;
 update public.gameplay set map_entities=items,campus_id=(doc->'campus'->>'id')::uuid,campus_revision=(doc->'campus'->>'revision')::int where code=m;
end $$;

create or replace function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
declare
 layout jsonb:=game_private.module_layout(doc);
 m text:=doc->>'code'; n jsonb; rule jsonb; e jsonb; topic jsonb;
 config jsonb:='{}'; targets text[]; items text[]; before_count int;
begin
 perform game_private.publish_map_story(doc);
 if (doc->>'interactions') is distinct from 'true' and exists(
   select from public.gameplay where code=m and interaction_rules<>'{}')
 then raise exception 'Reopen the updated editor'; end if;
 for e in select value from jsonb_array_elements(doc->'entities') loop
  if not (e ? 'topics') then continue; end if;
  if e->>'type'<>'npc' or jsonb_typeof(e->'topics')<>'array' or jsonb_array_length(e->'topics')>8
   then raise exception 'Invalid character topics'; end if;
  for topic in select value from jsonb_array_elements(e->'topics') loop
   if not coalesce(jsonb_typeof(topic->'question')='string' and length(trim(topic->>'question')) between 1 and 120
    and jsonb_typeof(topic->'reply')='string' and length(trim(topic->>'reply')) between 1 and 500,false)
    then raise exception 'Incomplete character response'; end if;
  end loop;
 end loop;
 for n in select value from jsonb_array_elements(doc->'nodes') where value ? 'rules' loop
  if n->>'type'<>'exploration' or jsonb_typeof(n->'rules')<>'array' or jsonb_array_length(n->'rules')>32
   then raise exception 'Invalid mission rules'; end if;
  targets:='{}';
  for rule in select value from jsonb_array_elements(n->'rules') loop
   if not coalesce(jsonb_typeof(rule->'required')='boolean'
    and jsonb_typeof(rule->'target')='string'
    and jsonb_typeof(rule->'label')='string' and length(trim(rule->>'label')) between 1 and 100
    and jsonb_typeof(rule->'need')='string' and length(rule->>'need')<=60
    and jsonb_typeof(rule->'give')='string' and length(rule->>'give')<=60
    and jsonb_typeof(rule->'blocked')='string' and length(rule->>'blocked')<=300
    and (rule->>'need')=trim(rule->>'need') and (rule->>'give')=trim(rule->>'give')
    and (rule->>'target'<>n->>'target' or (rule->>'required')::boolean)
    and ((layout is null and rule->>'target' in ('Cutting','Sewing','Printing','Embroidery','Store','HR','IE Office'))
     or exists(select from jsonb_array_elements(layout->'buildings') b where b->>'id'=rule->>'target')
     or exists(select from jsonb_array_elements(doc->'entities') a where a->>'id'=rule->>'target'
      and a->>'scope' in ('',n->>'id'))),false)
    or rule->>'target'=any(targets) then raise exception 'Invalid, duplicate or hidden objective'; end if;
   targets:=array_append(targets,rule->>'target');
  end loop;
  -- Items without a local source can be carried from earlier missions.
  select array_agg(r->>'need') into items from jsonb_array_elements(n->'rules') r
   where r->>'need'='' or not exists(select from jsonb_array_elements(n->'rules') s where s->>'give'=r->>'need');
  items:=coalesce(items,'{}');
  loop
   before_count:=cardinality(items);
   for rule in select value from jsonb_array_elements(n->'rules') loop
    if rule->>'target'<>n->>'target' and rule->>'need'=any(items) and not(rule->>'give'=any(items))
     then items:=array_append(items,rule->>'give'); end if;
   end loop;
   exit when cardinality(items)=before_count;
  end loop;
  if exists(select from jsonb_array_elements(n->'rules') r where not(r->>'need'=any(items)))
   then raise exception 'Circular item requirement'; end if;
  if cardinality(targets)>0 then config:=config||jsonb_build_object(n->>'id',n->'rules'); end if;
 end loop;
 update public.gameplay set interaction_rules=config where code=m;
end $$;
notify pgrst,'reload schema';
commit;
