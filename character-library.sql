-- Phase 5F. Placements keep local IDs. Only shared identity is resolved at read time.
begin;
create table game_private.character_library(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references game_private.users(id),
 revision integer not null default 1,
 profile jsonb not null,
 defaults jsonb not null default '{}'
);
alter table game_private.character_library enable row level security;
revoke all on game_private.character_library from public,anon,authenticated;
create index character_library_owner on game_private.character_library(owner_id);

create function game_private.library_actors(items jsonb) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(a||coalesce(c.profile,'{}') order by i),'[]')
 from jsonb_array_elements(items) with ordinality t(a,i)
 left join game_private.character_library c on a->>'type'='npc' and c.id::text=a->>'profileId'
 and exists(select from game_private.story_owner where player=c.owner_id)
$$;
create function game_private.library_layout(d jsonb) returns jsonb
language sql stable set search_path='' as $$
 select case when d ? 'characters' then jsonb_set(d,'{characters}',game_private.library_actors(d->'characters')) else d end
$$;
alter function game_private.story_doc(text) rename to doc_before_library;
create function game_private.story_doc(m text) returns jsonb language plpgsql stable set search_path='' as $$
declare doc jsonb:=game_private.doc_before_library(m); links jsonb;
begin
 if doc ? 'entities' then doc:=jsonb_set(doc,'{entities}',game_private.library_actors(doc->'entities')); end if;
 if doc#>'{campus,layout}' is not null then
  doc:=jsonb_set(doc,'{campus,layout}',game_private.library_layout(doc#>'{campus,layout}'));
  select jsonb_object_agg(key,game_private.library_layout(value)) into links from jsonb_each(doc#>'{campus,destinations}');
  if links is not null then doc:=jsonb_set(doc,'{campus,destinations}',links); end if;
 end if;
 return doc;
end $$;

create function game_private.check_profiles(items jsonb) returns void language plpgsql set search_path='' as $$
declare a jsonb;
begin
 for a in select value from jsonb_array_elements(items) where value ? 'profileId' loop
  perform 1 from game_private.character_library c join game_private.story_owner o on o.player=c.owner_id
   where c.id::text=a->>'profileId' and a->>'type'='npc' for key share of c;
  if not found then raise exception 'Character profile missing. Reopen the library.'; end if;
 end loop;
end $$;
alter function game_private.publish_story(jsonb) rename to publish_before_library;
create function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
begin
 perform game_private.check_profiles(doc->'entities');
 perform game_private.publish_before_library(doc);
end $$;

create function game_private.character_sources(uid uuid) returns table(source text,actor jsonb)
language sql stable set search_path='' as $$
 select g.code||' · '||g.title,a from public.gameplay g,jsonb_array_elements(g.map_entities) a where a->>'type'='npc'
 union all
 select (m.draft->>'name')||' · draft',a from game_private.maps m,jsonb_array_elements(m.draft->'characters') a where m.owner_id=uid
 union all
 select (v.layout->>'name')||' · v'||v.revision,a from game_private.map_versions v
 join game_private.maps m on m.id=v.map_id,jsonb_array_elements(v.layout->'characters') a where m.owner_id=uid
$$;

alter function game_private.maps_rpc(text,text,jsonb) rename to maps_before_library;
create function game_private.maps_rpc(ticket text,action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid; result jsonb; rec game_private.character_library; p jsonb:=payload->'profile';
 d jsonb:=coalesce(payload->'defaults','{}'); t jsonb;
begin
 if action not in ('characters','save_character','delete_character') then
  result:=game_private.maps_before_library(ticket,action,payload);
  if action='save' and result ? 'layout' then perform game_private.check_profiles(result#>'{layout,characters}'); end if;
  if result ? 'layout' then result:=jsonb_set(result,'{layout}',game_private.library_layout(result->'layout')); end if;
  return result;
 end if;
 select s.player into uid from game_private.sessions s join game_private.story_owner o on o.player=s.player
 join game_private.users u on u.id=s.player where s.token_hash=extensions.digest(ticket,'sha256')
 and s.expires>now() and u.email='tasfiq.ipe.aust@gmail.com';
 if uid is null then return '{"error":"Map editor access denied."}'; end if;
 if action='characters' then
  return (with sources as materialized (select * from game_private.character_sources(uid))
   select jsonb_build_object('profiles',coalesce((select jsonb_agg(jsonb_build_object(
    'id',c.id,'revision',c.revision,'profile',c.profile,'defaults',c.defaults,
    'uses',array(select distinct source from sources where actor->>'profileId'=c.id::text order by source))
    order by c.profile->>'name',c.id) from game_private.character_library c where owner_id=uid),'[]'),
    'existing',coalesce((select jsonb_agg(to_jsonb(z) order by source) from
     (select distinct on (actor->>'id') source,actor from sources where not(actor ? 'profileId')
       order by actor->>'id',source like '% · draft' desc,source desc) z),'[]')));
 end if;
 if payload->>'id' is not null then
  select * into rec from game_private.character_library where id=(payload->>'id')::uuid and owner_id=uid for update;
  if not found or rec.revision is distinct from (payload->>'revision')::int then
   return '{"error":"Profile changed. Reopen the character library."}'; end if;
 end if;
 if action='delete_character' then
  if rec.id is null or exists(select from game_private.character_sources(uid) where actor->>'profileId'=rec.id::text)
   then return '{"error":"This character is still linked to a module, draft or map version."}'; end if;
  delete from game_private.character_library where id=rec.id;
  return '{"deleted":true}';
 end if;
 if not coalesce(jsonb_typeof(p)='object' and jsonb_typeof(p->'name')='string' and length(trim(p->>'name')) between 1 and 60
  and p->>'role' in ('Operator','Guard','Storeman','Manager','Employee','Supervisor')
  and p->>'uniform' ~ '^#[0-9a-fA-F]{6}$' and p->>'skin' ~ '^#[0-9a-fA-F]{6}$' and p->>'hair' ~ '^#[0-9a-fA-F]{6}$'
  and p->>'accessory' in ('None','Glasses','Badge') and p->>'gender' in ('Unspecified','Female','Male','Other')
  and jsonb_typeof(p->'department')='string' and length(p->>'department')<=60
  and jsonb_typeof(p->'designation')='string' and length(p->>'designation')<=60
  and p-array['name','role','uniform','skin','hair','accessory','gender','department','designation']='{}'
  and jsonb_typeof(d)='object' and d-array['message','topics']='{}'
  and jsonb_typeof(coalesce(d->'message','""'))='string' and length(coalesce(d->>'message',''))<=500
  and jsonb_array_length(coalesce(d->'topics','[]'))<=8,false) then return '{"error":"Check character details."}'; end if;
 for t in select value from jsonb_array_elements(d->'topics') loop
  if not coalesce(jsonb_typeof(t->'question')='string' and length(trim(t->>'question')) between 1 and 120
   and jsonb_typeof(t->'reply')='string' and length(trim(t->>'reply')) between 1 and 500
   and t-array['question','reply']='{}',false) then return '{"error":"Complete the default choices and replies."}'; end if;
 end loop;
 if rec.id is null then
  insert into game_private.character_library(owner_id,profile,defaults) values(uid,p,d) returning * into rec;
 else
  update game_private.character_library set profile=p,defaults=d,revision=revision+1 where id=rec.id returning * into rec;
 end if;
 return jsonb_build_object('id',rec.id,'revision',rec.revision,'profile',rec.profile,'defaults',rec.defaults);
end $$;
revoke all on function game_private.library_actors(jsonb),game_private.library_layout(jsonb),
 game_private.check_profiles(jsonb),game_private.character_sources(uuid),game_private.doc_before_library(text),
 game_private.story_doc(text),game_private.publish_before_library(jsonb),game_private.publish_story(jsonb),
 game_private.maps_before_library(text,text,jsonb),game_private.maps_rpc(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.maps_rpc(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
