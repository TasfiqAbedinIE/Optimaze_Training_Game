-- Phase 5A. Independent of story revisions and player progress.
begin;
create table game_private.maps (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references game_private.users(id),
 revision integer not null default 1 check(revision>0),
 draft jsonb not null,
 published_revision integer,
 updated_at timestamptz not null default now()
);
create index maps_by_owner on game_private.maps(owner_id, updated_at desc);
create table game_private.map_versions (
 map_id uuid not null references game_private.maps(id),
 revision integer not null,
 layout jsonb not null,
 published_at timestamptz not null default now(),
 primary key(map_id,revision)
);
alter table game_private.maps enable row level security;
alter table game_private.map_versions enable row level security;
revoke all on game_private.maps,game_private.map_versions from public,anon,authenticated;

create function game_private.validate_layout(d jsonb) returns void
language plpgsql set search_path='' as $$
declare w int; h int; a jsonb; p jsonb; asset_ids text[]:='{}';
begin
 if not coalesce(jsonb_typeof(d)='object' and octet_length(d::text)<=800000
  and d->'format'='1'::jsonb and jsonb_typeof(d->'name')='string'
  and length(trim(d->>'name')) between 1 and 80
  and jsonb_typeof(d->'width')='number' and jsonb_typeof(d->'height')='number'
  and jsonb_typeof(d->'meters')='number' and (d->>'meters')::numeric between 0.1 and 20
  and jsonb_typeof(d->'tiles')='string' and jsonb_typeof(d->'assets')='array'
  and jsonb_typeof(d->'props')='array',false)
 then raise exception 'Invalid map format'; end if;
 w:=(d->>'width')::int; h:=(d->>'height')::int;
 if w not between 8 and 256 or h not between 8 and 256
  or length(d->>'tiles')<>w*h or d->>'tiles' ~ '[^gscrp]'
  or jsonb_array_length(d->'assets')>16 or jsonb_array_length(d->'props')>500
 then raise exception 'Invalid dimensions, tiles or object count'; end if;
 for a in select value from jsonb_array_elements(d->'assets') loop
  if not coalesce(jsonb_typeof(a->'id')='string' and a->>'id' ~ '^png_[a-z0-9-]{1,48}$'
   and not(a->>'id'=any(asset_ids)) and jsonb_typeof(a->'name')='string'
   and length(a->>'name') between 1 and 80 and jsonb_typeof(a->'src')='string'
   and length(a->>'src')<=100000 and a->>'src' ~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$',false)
  then raise exception 'Invalid map asset'; end if;
  asset_ids:=array_append(asset_ids,a->>'id');
 end loop;
 for p in select value from jsonb_array_elements(d->'props') loop
  if not coalesce(jsonb_typeof(p->'type')='string' and
   (p->>'type' in ('tree','crate','lamp') or p->>'type'=any(asset_ids))
   and jsonb_typeof(p->'x')='number' and jsonb_typeof(p->'y')='number'
   and (p->>'x')::numeric between 0 and w and (p->>'y')::numeric between 0 and h,false)
  then raise exception 'Invalid map object'; end if;
 end loop;
end $$;

create function game_private.maps_rpc(ticket text,action text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid; rec game_private.maps; layout jsonb:=payload->'layout'; mid uuid;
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
  elsif action='version' then
   select v.layout into rec.draft from game_private.map_versions v where v.map_id=mid and v.revision=(payload->>'version')::int;
   if not found then return '{"error":"Version not found."}'; end if;
  elsif action is distinct from 'open' then return '{"error":"Unknown map operation."}'; end if;
 end if;
 return jsonb_build_object('id',rec.id,'revision',rec.revision,'published',rec.published_revision,
  'layout',rec.draft,'versions',coalesce((select jsonb_agg(revision order by revision desc)
    from game_private.map_versions where map_id=rec.id),'[]'));
end $$;
create function public.game_maps(action text,ticket text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
 select game_private.maps_rpc(ticket,action,payload)
$$;
revoke all on function game_private.validate_layout(jsonb),game_private.maps_rpc(text,text,jsonb),
 public.game_maps(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.maps_rpc(text,text,jsonb),public.game_maps(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
