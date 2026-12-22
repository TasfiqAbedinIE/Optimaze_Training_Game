begin;
-- A remote destination belongs to the node, not to a shared map snapshot.
alter table public.dialogue_nodes add column remote jsonb;
do $migration$
declare fn text:=pg_get_functiondef('game_private.publish_map_story(jsonb)'::regprocedure);
 needle text:=$q$(layout is not null or n.target ~ '^map_') and$q$;
begin
 if strpos(fn,needle)=0 then raise exception 'Unexpected map publisher'; end if;
 execute replace(fn,needle,needle||$q$
  not exists(select from jsonb_array_elements(doc->'nodes') a where a->>'id'=n.id and a ? 'remote' and n.target='map_remote') and$q$);
end $migration$;

-- Follow published links only, including a return through the source building.
create function game_private.mission_map(m text, dest jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare root jsonb:=game_private.story_doc(m)->'campus'; c jsonb:=root; d jsonb; leg text; p jsonb;
begin
 if dest->>'parent'<>'' then
  c:=game_private.story_doc(dest->>'parent')->'campus';
  if not exists(select from jsonb_array_elements(c#>'{layout,buildings}') b where b#>>'{portal,id}'=root->>'id') then return null; end if;
 end if;
 if jsonb_typeof(dest->'trail') is distinct from 'array' or jsonb_array_length(dest->'trail')>25 then return null; end if;
 d:=c->'layout';
 for leg in select jsonb_array_elements_text(dest->'trail') loop
  select b->'portal' into p from jsonb_array_elements(coalesce(d->'buildings','[]')||coalesce(d->'zonePortals','[]')) b where b->>'id'=leg;
  d:=c->'destinations'->((p->>'id')||':'||(p->>'revision'));
  if d is null then return null; end if;
 end loop;
 if root->>'id' is null or dest->>'map'=root->>'id' or dest->>'map' is distinct from coalesce(p,c)->>'id'
  or dest->>'revision' is distinct from coalesce(p,c)->>'revision' then return null; end if;
 return d;
end $$;

alter function game_private.publish_story(jsonb) rename to publish_before_remote;
create function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
declare n jsonb; r jsonb; d jsonb; m text:=doc->>'code';
begin
 perform game_private.publish_before_remote(doc);
 for n in select value from jsonb_array_elements(doc->'nodes') where value ? 'remote' loop
  r:=n->'remote';
  d:=game_private.mission_map(m,r);
  if d is null or n->>'type' is distinct from 'exploration' or n->>'target' is distinct from 'map_remote'
   or jsonb_typeof(r->'parent') is distinct from 'string' or length(r::text)>4096
   or exists(select from jsonb_array_elements(doc->'entities') e where e->>'id'='map_remote')
   then raise exception 'Invalid exploration route'; end if;
  case r->>'kind'
   when 'building' then
    if not exists(select from jsonb_array_elements(d->'buildings') b where b->>'id'=r->>'id') then raise exception 'Unknown building'; end if;
   when 'npc' then
    if not exists(select from jsonb_array_elements(d->'characters') a where a->>'id'=r->>'id') then raise exception 'Unknown character'; end if;
   when 'zone' then
    if not coalesce((r->>'x')::int between 0 and (d->>'width')::int-1 and (r->>'y')::int between 0 and (d->>'height')::int-1,false)
     then raise exception 'Choose a destination tile'; end if;
    perform game_private.validate_layout(jsonb_set(d,'{spawn}',jsonb_build_object('x',(r->>'x')::int+.5,'y',(r->>'y')::int+.5)));
   else raise exception 'Unknown exploration target';
  end case;
  update public.dialogue_nodes set remote=r where module=m and id=n->>'id';
 end loop;
end $$;

alter function game_private.story_doc(text) rename to doc_before_remote;
create function game_private.story_doc(m text) returns jsonb language plpgsql stable set search_path='' as $$
declare doc jsonb:=game_private.doc_before_remote(m); destinations jsonb;
begin
 select jsonb_object_agg(id,remote) into destinations from public.dialogue_nodes where module=m and remote is not null;
 if destinations is null then return doc; end if;
 return jsonb_set(doc,'{nodes}',(select jsonb_agg(case when destinations ? (n->>'id')
  then n||jsonb_build_object('remote',destinations->(n->>'id')) else n end order by i)
  from jsonb_array_elements(doc->'nodes') with ordinality a(n,i)));
end $$;

alter function game_private.story(text,text,jsonb) rename to story_before_remote;
create function game_private.story(ticket text,action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r jsonb; m text:=payload->>'module'; layout jsonb; b jsonb;
 px numeric; py numeric; tx numeric; ty numeric; radius int;
begin
 if action='enter' then
  if not exists(select from game_private.sessions where token_hash=extensions.digest(ticket,'sha256') and expires>now())
   then return '{"expired":true,"error":"Please sign in again."}'; end if;
  select remote into r from public.dialogue_nodes where module=m and id=payload->>'node';
  if r is not null then
   layout:=game_private.mission_map(m,r);
   if payload->'destination' is distinct from r or layout is null or
    jsonb_typeof(payload->'x') is distinct from 'number' or jsonb_typeof(payload->'y') is distinct from 'number'
    then return '{"error":"Reach the selected target on the destination map first."}'; end if;
   px:=(payload->>'x')::numeric; py:=(payload->>'y')::numeric;
   if r->>'kind'='zone' then
    if floor(px/16)<>(r->>'x')::int or floor(py/16)<>(r->>'y')::int then return '{"error":"Walk into the destination zone."}'; end if;
   else
    if r->>'kind'='building' then
     select a into b from jsonb_array_elements(layout->'buildings') a where a->>'id'=r->>'id';
     tx:=16*((b->>'x')::numeric+case b->>'side' when 'west' then -.75 when 'east' then (b->>'w')::numeric+.75 else (b->>'w')::numeric/2 end);
     ty:=16*((b->>'y')::numeric+case b->>'side' when 'north' then -.75 when 'south' then (b->>'h')::numeric+.75 else (b->>'h')::numeric/2 end);
     radius:=10;
    else
     select a into b from jsonb_array_elements(layout->'characters') a where a->>'id'=r->>'id';
     tx:=(b->>'x')::numeric; ty:=(b->>'y')::numeric; radius:=18;
    end if;
    -- Walking characters are animated by the client.
    if b is null or (not (b ? 'walk') and (px-tx)^2+(py-ty)^2>radius^2) then
     return '{"error":"Move closer to the destination."}';
    end if;
   end if;
  end if;
 end if;
 return game_private.story_before_remote(ticket,action,payload);
end $$;
revoke all on function game_private.mission_map(text,jsonb),game_private.publish_before_remote(jsonb),
 game_private.publish_story(jsonb),game_private.doc_before_remote(text),game_private.story_doc(text),
 game_private.story_before_remote(text,text,jsonb),game_private.story(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.story(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
