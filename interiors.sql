-- Extend private validation for versioned floor plans and solid terrain.
begin;
create or replace function game_private.validate_terrain(d jsonb) returns void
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
  or length(d->>'tiles')<>w*h or d->>'tiles' ~ '[^gscrpwafbXDTCKBPL]'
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

create or replace function game_private.validate_layout(d jsonb) returns void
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
  if b ? 'interior' then
   if jsonb_typeof(b->'interior')<>'object' or b->'interior' ? 'buildings' or not (b->'interior' ? 'spawn')
    then raise exception 'Interior must have an exit and cannot contain buildings'; end if;
   perform game_private.validate_layout(b->'interior');
  end if;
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

 foreach pt in array points loop
  if exists (
   select 1 from generate_series(floor(pt[0]-.375)::int,ceil(pt[0]+.375)::int-1) i,
    generate_series(floor(pt[1]-.375)::int,ceil(pt[1]+.375)::int-1) j
   where substring(d->>'tiles' from (j*w+i+1)::int for 1) ~ '[wXTCKBPL]'
  ) then raise exception 'Keep starts and entrances clear of water, walls and furniture'; end if;
 end loop;
end $$;
revoke all on function game_private.validate_layout(jsonb),game_private.validate_terrain(jsonb) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
