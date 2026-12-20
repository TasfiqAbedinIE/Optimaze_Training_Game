-- Run once after missions.sql. The existing story RPC still owns all session,
-- owner, transition, revision and module checks.
begin;
alter table public.gameplay add column map_entities jsonb not null default '[]';
alter table public.dialogue_nodes drop constraint valid_destination,
 add constraint valid_destination check(case when kind='exploration' then
 target is not null and (target in ('Cutting','Sewing','Printing','Embroidery','Store','HR','IE Office')
 or target ~ '^map_[a-z0-9-]{1,60}$') and trim(speaker)<>''
 else target is null end);

alter function game_private.story_doc(text) rename to story_doc_without_map;
create function game_private.story_doc(m text) returns jsonb language sql stable set search_path='' as $$
 select game_private.story_doc_without_map(m)||jsonb_build_object('entities',map_entities)
 from public.gameplay where code=m
$$;

alter function game_private.publish_story(jsonb) rename to publish_story_without_map;
create function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
declare
 items jsonb:=coalesce(doc->'entities','[]');
 item jsonb;
 m text:=doc->>'code';
begin
 if jsonb_typeof(items)<>'array' or jsonb_array_length(items)>60 then raise exception 'Invalid campus layout'; end if;
 if (select count(distinct e->>'id') from jsonb_array_elements(items) e)<>jsonb_array_length(items)
 then raise exception 'Invalid or duplicate marker ID'; end if;
 for item in select value from jsonb_array_elements(items) loop
  if not coalesce((
    jsonb_typeof(item)='object' and (item->>'id') ~ '^map_[a-z0-9-]{1,60}$'
    and item->>'type' in ('npc','object','sign','zone')
    and jsonb_typeof(item->'name')='string' and length(trim(item->>'name')) between 1 and 60
    and jsonb_typeof(item->'message')='string' and length(item->>'message')<=500
    and jsonb_typeof(item->'scope')='string'
    and jsonb_typeof(item->'x')='number' and jsonb_typeof(item->'y')='number'
    and (item->>'x')::int between 10 and 590 and (item->>'y')::int between 16 and 343
    and mod((item->>'x')::int,2)=0 and mod((item->>'y')::int,2)=0
    and (item->>'type'<>'zone' or (
      jsonb_typeof(item->'w')='number' and jsonb_typeof(item->'h')='number'
      and (item->>'w')::int between 16 and 2*least((item->>'x')::int,600-(item->>'x')::int)
      and (item->>'h')::int between 16 and 2*least((item->>'y')::int,360-(item->>'y')::int)
    ))),false) then raise exception 'Invalid map element'; end if;
 end loop;
 perform game_private.publish_story_without_map(doc);
 if exists(select from jsonb_array_elements(items) e where e->>'scope'<>'' and
  not exists(select from public.dialogue_nodes where module=m and kind='exploration' and id=e->>'scope'))
 then raise exception 'Invalid mission visibility'; end if;
 if exists(select from public.dialogue_nodes n where n.module=m and n.target ~ '^map_' and
  not exists(select from jsonb_array_elements(items) e where e->>'id'=n.target and e->>'scope' in ('',n.id)))
 then raise exception 'Missing or hidden mission target'; end if;
 -- Stale clients cannot accidentally remove a published layout.
 if not (doc ? 'entities') and exists(select from public.gameplay where code=m and map_entities<>'[]')
 then raise exception 'Update the editor before publishing'; end if;
 update public.gameplay set map_entities=items where code=m;
end $$;
revoke all on function game_private.story_doc(text),game_private.publish_story(jsonb),
 game_private.story_doc_without_map(text),game_private.publish_story_without_map(jsonb)
 from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
