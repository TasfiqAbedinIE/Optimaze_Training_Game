begin;
-- Extend the existing whitelist for both standalone maps and embedded rooms.
do $migration$
declare fn text:=pg_get_functiondef('game_private.validate_terrain(jsonb)'::regprocedure);
 original text:=$ids$'tree','crate','lamp'$ids$;
begin
 if strpos(fn,original)=0 or strpos(fn,'buildingNames')<>0 then raise exception 'Unexpected terrain validator version'; end if;
 fn:=replace(fn,original,original||$ids$,'blossom','pine','citrus','palm','hedge','topiary','roses','sunflowers','tulips','cactus','pond','fountain','birdbath','arbor','barrow','watering','workstation','executive','conference','reception','swivel','visitor','sofa','armchair','bookshelf','files','cupboard','credenza','whiteboard','noticeboard','copier','cooler'$ids$);
 execute replace(fn,'if not coalesce(jsonb_typeof(d)=',$check$if d ? 'buildingNames' and not coalesce(d->>'buildingNames' in ('approach','always','hidden'),false)
 then raise exception 'Invalid building name setting'; end if;
 if not coalesce(jsonb_typeof(d)=$check$);
 if strpos(pg_get_functiondef('game_private.validate_terrain(jsonb)'::regprocedure),'buildingNames')=0 then raise exception 'Validator unchanged'; end if;
end $migration$;
commit;
