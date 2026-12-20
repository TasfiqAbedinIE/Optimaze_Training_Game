-- Phase 5D. Equipment belongs to each immutable map or embedded interior.
begin;
alter function game_private.validate_layout(jsonb) rename to validate_camera_layout;
create function game_private.validate_layout(d jsonb) returns void
language plpgsql set search_path='' as $$
declare
 items jsonb:=coalesce(d->'machines','[]'); m jsonb;
 w int; h int; x int; y int; a int; b int; j int; cells text;
begin
 perform game_private.validate_camera_layout(d);
 if jsonb_typeof(items)<>'array' or jsonb_array_length(items)>250 then raise exception 'Invalid equipment list'; end if;
 if jsonb_array_length(items)=0 then return; end if;
 if (select count(distinct e->>'id') from jsonb_array_elements(items) e)<>jsonb_array_length(items)
 or (select count(distinct lower(trim(e->>'code'))) from jsonb_array_elements(items) e)<>jsonb_array_length(items)
 then raise exception 'Duplicate equipment ID'; end if;
 w:=(d->>'width')::int; h:=(d->>'height')::int; cells:=d->>'tiles';
 for m in select value from jsonb_array_elements(items) loop
  x:=(m->>'x')::int; y:=(m->>'y')::int; a:=(m->>'w')::int; b:=(m->>'h')::int;
  if not coalesce(m->>'id' ~ '^eq_[a-z0-9-]{1,48}$'
   and m->>'machine' in ('lock','over','flat','tack','hole','button','cut','fuse','iron','qc','rack','cart')
   and m->>'status' in ('Idle','Running','Maintenance')
   and jsonb_typeof(m->'code')='string' and length(trim(m->>'code')) between 1 and 24
   and jsonb_typeof(m->'operation')='string' and length(m->>'operation')<=80
   and jsonb_typeof(m->'line')='string' and length(m->>'line')<=40
   and jsonb_typeof(m->'model')='string' and length(m->>'model')<=60
   and jsonb_typeof(m->'notes')='string' and length(m->>'notes')<=300
   and jsonb_typeof(m->'staff')='number' and (m->>'staff')::int between 0 and 99
   and jsonb_typeof(m->'cycle')='number' and (m->>'cycle')::numeric between 0 and 86400
   and jsonb_typeof(m->'turn')='number' and (m->>'turn')::int between 0 and 3
   and jsonb_typeof(m->'x')='number' and jsonb_typeof(m->'y')='number'
   and jsonb_typeof(m->'w')='number' and jsonb_typeof(m->'h')='number'
   and a between 1 and 16 and b between 1 and 16 and x>=0 and y>=0 and x+a<=w and y+b<=h,false)
  then raise exception 'Invalid equipment properties'; end if;
  if exists(select from jsonb_array_elements(d->'buildings') o
   where x<(o->>'x')::numeric+(o->>'w')::int and x+a>(o->>'x')::numeric
   and y<(o->>'y')::numeric+(o->>'h')::int and y+b>(o->>'y')::numeric)
  then raise exception 'Equipment overlaps a building'; end if;
  for j in y..y+b-1 loop
   if substring(cells from j*w+x+1 for a) ~ '[wXDTCKBPL]' then raise exception 'Equipment footprint blocked'; end if;
   cells:=overlay(cells placing repeat('X',a) from j*w+x+1 for a);
  end loop;
 end loop;
 -- Reuse entrance, spawn, portal arrival and character clearance checks on a temporary collision layer.
 perform game_private.validate_camera_layout(jsonb_set(d,'{tiles}',to_jsonb(cells)));
end $$;
revoke all on function game_private.validate_layout(jsonb),game_private.validate_camera_layout(jsonb) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
