begin;
-- Check the same lower-centre sprite footprint used by the walking engine.
create function game_private.item_blocks(p jsonb, px numeric, py numeric)
returns boolean language sql immutable set search_path='' as $$
 select abs(px-(p->>'x')::numeric)<w/2+.375 and py>(p->>'y')::numeric+.4-h-.375 and py<(p->>'y')::numeric+.775
 from (select (p->>case when coalesce((p->>'turn')::int,0)%2=0 then 'width' else 'height' end)::numeric*coalesce((p->>'scale')::numeric,100)/1600 w,
              (p->>case when coalesce((p->>'turn')::int,0)%2=0 then 'height' else 'width' end)::numeric*coalesce((p->>'scale')::numeric,100)/1600 h) bounds
$$;
alter function game_private.validate_layout(jsonb) rename to validate_before_item_settings;
create function game_private.validate_layout(d jsonb) returns void language plpgsql set search_path='' as $$
declare p jsonb; signs jsonb:=coalesce(d->'signs','[]'); actors jsonb:=coalesce(d->'characters','[]');
begin
 perform game_private.validate_before_item_settings(d);
 if jsonb_typeof(signs)<>'array' or jsonb_array_length(signs)>60 or exists(
  select from jsonb_array_elements(signs) s where s->>'type' is distinct from 'sign'
  or s-array['type','name','id','x','y','message','scope']<>'{}') then raise exception 'Invalid permanent sign'; end if;
 if signs<>'[]' then
  -- Reuse the existing name, coordinate, terrain and spacing rules without storing signs as people.
  perform game_private.validate_camera_layout(jsonb_set(d,'{characters}',(
   select jsonb_agg(s||'{"type":"npc","role":"Employee"}'::jsonb) from jsonb_array_elements(signs) s)));
  if exists(select from jsonb_array_elements(signs) s,jsonb_array_elements(actors) a
    where s->>'id'=a->>'id' or ((s->>'x')::int-(a->>'x')::int)^2+((s->>'y')::int-(a->>'y')::int)^2<784)
   then raise exception 'Separate permanent signs and people'; end if;
 end if;
 for p in select value from jsonb_array_elements(d->'props') loop
  if not coalesce(jsonb_typeof(coalesce(p->'solid','false'))='boolean'
    and coalesce(p->'turn','0') in ('0','1','2','3')
    and jsonb_typeof(coalesce(p->'scale','100'))='number' and coalesce((p->>'scale')::numeric,100) between 25 and 400
    and (not(p ?| array['width','height']) and p->'solid' is distinct from 'true'::jsonb or
     jsonb_typeof(p->'width')='number' and jsonb_typeof(p->'height')='number'
     and (p->>'width')::numeric between 1 and 64 and (p->>'height')::numeric between 1 and 64),false)
   then raise exception 'Invalid item settings'; end if;
  if p->'solid' is distinct from 'true'::jsonb then continue; end if;
  if game_private.item_blocks(p,coalesce((d#>>'{spawn,x}')::numeric,.5),coalesce((d#>>'{spawn,y}')::numeric,(d->>'height')::int-.5))
   or exists(select from jsonb_array_elements(actors||signs) a where game_private.item_blocks(p,(a->>'x')::numeric/16,(a->>'y')::numeric/16))
   or exists(select from jsonb_array_elements(d->'buildings') b where game_private.item_blocks(p,
    (b->>'x')::numeric+case b->>'side' when 'west' then -.75 when 'east' then (b->>'w')::numeric+.75 else (b->>'w')::numeric/2 end,
    (b->>'y')::numeric+case b->>'side' when 'north' then -.75 when 'south' then (b->>'h')::numeric+.75 else (b->>'h')::numeric/2 end))
   then raise exception 'Keep starts, entrances, people and signs clear of solid items'; end if;
 end loop;
end $$;
revoke all on function game_private.item_blocks(jsonb,numeric,numeric),game_private.validate_before_item_settings(jsonb),
 game_private.validate_layout(jsonb) from public,anon,authenticated;
commit;
