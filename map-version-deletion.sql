-- Keep the current publication and every saved reference intact.
begin;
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
    select from jsonb_array_elements(ref.layout->'buildings') b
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
