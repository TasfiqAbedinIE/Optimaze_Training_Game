-- Phase 5D.2. Keep portal geometry in the versioned map document.
begin;
alter function game_private.validate_layout(jsonb) rename to validate_before_zones;
create function game_private.validate_layout(d jsonb) returns void language plpgsql set search_path='' as $$
declare
 zones jsonb:=coalesce(d->'zonePortals','[]'); z jsonb; p jsonb;
 x int; y int; w int; h int; cols int:=(d->>'width')::int; rows_n int:=(d->>'height')::int;
 sx numeric:=coalesce((d->'spawn'->>'x')::numeric,.5);
 sy numeric:=coalesce((d->'spawn'->>'y')::numeric,rows_n-.5);
begin
 perform game_private.validate_before_zones(d);
 if exists(select from jsonb_array_elements(d->'buildings') b where b->'interior' ? 'zonePortals' and b->'interior'->'zonePortals'<>'[]')
 then raise exception 'Draw zone portals on independent maps only'; end if;
 if jsonb_array_length(zones)>32 then raise exception 'Limit of 32 zone portals per map'; end if;
 for z in select value from jsonb_array_elements(zones) loop
  p:=z->'portal';
  if not coalesce(z->>'id' ~ '^zone_[a-zA-Z0-9_-]{1,64}$'
   and jsonb_typeof(p)='object' and jsonb_typeof(p->'twoWay')='boolean'
   and p->'fade' in ('0','250','500','1000') and jsonb_typeof(p->'name')='string'
   and length(p->>'name') between 1 and 160,false)
   or exists(select from unnest(array['x','y','w','h']) k where jsonb_typeof(z->k) is distinct from 'number' or z->>k !~ '^[0-9]+$')
   or (select count(*) from jsonb_array_elements(zones || coalesce(d->'buildings','[]')) o where o->>'id'=z->>'id')<>1
  then raise exception 'Invalid zone portal'; end if;
  x:=(z->>'x')::int; y:=(z->>'y')::int; w:=(z->>'w')::int; h:=(z->>'h')::int;
  if w<1 or h<1 or x+w>cols or y+h>rows_n or (sx>=x and sx<x+w and sy>=y and sy<y+h)
   or exists(select from jsonb_array_elements(zones || coalesce(d->'buildings','[]') || coalesce(d->'machines','[]')) o
    where o<>z and (o->>'x')::numeric<x+w and (o->>'y')::numeric<y+h
    and (o->>'x')::numeric+(o->>'w')::numeric>x and (o->>'y')::numeric+(o->>'h')::numeric>y)
   or exists(select from jsonb_array_elements(d->'buildings') b
    cross join lateral (select
     (b->>'x')::numeric + case b->>'side' when 'west' then -.75 when 'east' then (b->>'w')::numeric+.75 else (b->>'w')::numeric/2 end dx,
     (b->>'y')::numeric + case b->>'side' when 'north' then -.75 when 'south' then (b->>'h')::numeric+.75 else (b->>'h')::numeric/2 end dy) door
    where dx>=x and dx<x+w and dy>=y and dy<y+h)
   or exists(select from generate_series(y,y+h-1) j where substr(d->>'tiles',j*cols+x+1,w) ~ '[wXDTCKBPL]')
  then raise exception 'Keep portals on clear ground away from other zones and spawn points'; end if;
 end loop;
end $$;
revoke all on function game_private.validate_layout(jsonb),game_private.validate_before_zones(jsonb) from public,anon,authenticated;

-- Both portal types use the same ownership, arrival and dependency checks.
create or replace function game_private.portal_maps(root jsonb, owner_key uuid, check_points boolean) returns jsonb
language plpgsql stable set search_path='' as $$
declare
 layouts jsonb:='{}'; queue jsonb[]:=array[root]; pos int:=1;
 b jsonb; p jsonb; target jsonb; k text; total int:=0;
begin
 while pos<=cardinality(queue) loop
  for b in select value from jsonb_array_elements(coalesce(queue[pos]->'buildings','[]') || coalesce(queue[pos]->'zonePortals','[]')) where value ? 'portal' loop
   p:=b->'portal';
   if b ? 'interior' or not coalesce(jsonb_typeof(p)='object' and jsonb_typeof(p->'id')='string'
      and jsonb_typeof(p->'revision')='number' and p->>'revision' ~ '^[1-9][0-9]*$'
      and jsonb_typeof(p->'arrival')='object',false)
    then raise exception 'Choose either an interior or a valid map portal'; end if;
   k:=(p->>'id')||':'||(p->>'revision');
   target:=layouts->k;
   if target is null then
    select v.layout into target from game_private.map_versions v
     join game_private.maps m on m.id=v.map_id
     where m.owner_id=owner_key and v.map_id=(p->>'id')::uuid and v.map_id::text=p->>'id'
     and v.revision=(p->>'revision')::int;
    if not found then raise exception 'Choose a published destination map'; end if;
    total:=total+octet_length(target::text);
    if cardinality(queue)>24 or total>3500000 then raise exception 'Too many linked maps or imported images'; end if;
    layouts:=layouts||jsonb_build_object(k,target);
    queue:=array_append(queue,target);
   end if;
   -- Descendants were checked when their immutable versions were saved.
   if check_points and pos=1 then
    perform game_private.validate_layout(jsonb_set(target,'{spawn}',p->'arrival'));
    if exists(select from jsonb_array_elements(target->'buildings') o where o ? 'portal' or o ? 'interior') then
     -- Return and onward interaction zones must be separate.
     if exists(select from jsonb_array_elements(target->'buildings') o
      where (o ? 'portal' or o ? 'interior') and
       (point((p->'arrival'->>'x')::float8,(p->'arrival'->>'y')::float8) <->
        point((o->>'x')::float8 + case o->>'side' when 'west' then -.75 when 'east' then (o->>'w')::float8+.75 else (o->>'w')::float8/2 end,
              (o->>'y')::float8 + case o->>'side' when 'north' then -.75 when 'south' then (o->>'h')::float8+.75 else (o->>'h')::float8/2 end))<1.6)
     then raise exception 'Keep the return point away from other doors'; end if;
    end if;
   end if;
  end loop;
  pos:=pos+1;
 end loop;
 return layouts;
end $$;

create or replace function game_private.maps_rpc(ticket text,action text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid; rec game_private.maps; layout jsonb:=payload->'layout'; mid uuid; ver int; dependency text;
begin
 select s.player into uid from game_private.sessions s
 join game_private.story_owner o on o.player=s.player
 join game_private.users u on u.id=o.player
 where s.token_hash=extensions.digest(ticket,'sha256') and s.expires>now()
 and u.email='tasfiq.ipe.aust@gmail.com';
 if uid is null then return '{"error":"Map editor access denied. Sign in as the game owner."}'; end if;
 if action='list' then
  return jsonb_build_object('maps',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',draft->>'name',
   'revision',revision,'published',published_revision) order by updated_at desc) from game_private.maps where owner_id=uid),'[]'));
 end if;
 mid:=(payload->>'id')::uuid;
 -- Serialize version removal with portal validation and publication for this owner.
 if action in ('save','publish','delete_version') then
  perform pg_advisory_xact_lock(hashtextextended('game_maps:'||uid::text,0));
 end if;
 if action='save' and mid is null then
  perform game_private.validate_layout(layout);
  insert into game_private.maps(owner_id,draft) values(uid,layout) returning * into rec;
 else
  select * into rec from game_private.maps where owner_id=uid and id=mid for update;
  if not found then return '{"error":"Map not found."}'; end if;
  if action in ('save','publish') then
   if rec.revision is distinct from (payload->>'revision')::int then
    return '{"error":"Another tab changed the map. Save a copy or reopen the latest draft."}';
   end if;
   if action='save' then
    perform game_private.validate_layout(layout);
    update game_private.maps set draft=layout,revision=revision+1,updated_at=now() where id=mid returning * into rec;
   elsif rec.published_revision is distinct from rec.revision then
    insert into game_private.map_versions(map_id,revision,layout) values(mid,rec.revision,rec.draft);
    update game_private.maps set published_revision=revision,updated_at=now() where id=mid returning * into rec;
   end if;
  elsif action='delete_version' then
   ver:=(payload->>'version')::int;
   if rec.revision is distinct from (payload->>'revision')::int then
    return '{"error":"Map changed in another tab. Reopen it to refresh versions."}';
   end if;
   if ver is null or rec.published_revision is null or ver>=rec.published_revision then
    return '{"error":"Only older published versions can be deleted."}';
   end if;
   select string_agg(g.code,', ' order by g.code) into dependency from public.gameplay g
    where g.campus_id=mid and g.campus_revision=ver;
   if dependency is not null then
    return jsonb_build_object('error','Still assigned to '||dependency||'. Publish a different map assignment first.');
   end if;
   select ref.label into dependency from (
    select (m.draft->>'name')||' (draft)' label,m.draft layout from game_private.maps m
    union all
    select (v.layout->>'name')||' v'||v.revision,v.layout from game_private.map_versions v
   ) ref where exists (
    select from jsonb_array_elements(coalesce(ref.layout->'buildings','[]') || coalesce(ref.layout->'zonePortals','[]')) b
    where b->'portal'->>'id'=mid::text and b->'portal'->>'revision'=ver::text
   ) limit 1;
   if dependency is not null then
    return jsonb_build_object('error','A portal in '||dependency||' still links here. Remove that reference first.');
   end if;
   delete from game_private.map_versions where map_id=mid and revision=ver;
   if not found then return '{"error":"Version already removed. Reopen the map to refresh."}'; end if;
  elsif action='version' then
   select v.layout into rec.draft from game_private.map_versions v where v.map_id=mid and v.revision=(payload->>'version')::int;
   if not found then return '{"error":"Version not found."}'; end if;
  elsif action is distinct from 'open' then return '{"error":"Unknown map operation."}'; end if;
 end if;
 return jsonb_build_object('id',rec.id,'revision',rec.revision,'published',rec.published_revision,
  'layout',rec.draft,'versions',coalesce((select jsonb_agg(revision order by revision desc)
    from game_private.map_versions where map_id=rec.id),'[]'));
end $$;

notify pgrst,'reload schema';
commit;
