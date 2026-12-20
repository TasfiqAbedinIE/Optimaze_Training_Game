-- Versioned building portals. Only published snapshots can be visited.
begin;
create function game_private.portal_maps(root jsonb, owner_key uuid, check_points boolean) returns jsonb
language plpgsql stable set search_path='' as $$
declare
 layouts jsonb:='{}'; queue jsonb[]:=array[root]; pos int:=1;
 b jsonb; p jsonb; target jsonb; k text; total int:=0;
begin
 while pos<=cardinality(queue) loop
  for b in select value from jsonb_array_elements(queue[pos]->'buildings') where value ? 'portal' loop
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

create function game_private.check_portals() returns trigger language plpgsql set search_path='' as $$
begin
 perform game_private.portal_maps(new.draft,new.owner_id,true);
 return new;
end $$;
create trigger validate_portals before insert or update of draft,published_revision on game_private.maps
 for each row execute function game_private.check_portals();

create or replace function game_private.story_doc(m text) returns jsonb language sql stable set search_path='' as $$
 select game_private.story_without_campus(m)||jsonb_build_object('campus',
   case when g.campus_id is not null then jsonb_build_object('id',v.map_id,'revision',v.revision,'layout',v.layout,
    'destinations',game_private.portal_maps(v.layout,a.owner_id,false)) end)
 from public.gameplay g left join game_private.map_versions v on (v.map_id,v.revision)=(g.campus_id,g.campus_revision)
 left join game_private.maps a on a.id=v.map_id
 where g.code=m
$$;
revoke all on function game_private.portal_maps(jsonb,uuid,boolean),game_private.check_portals(),game_private.story_doc(text) from public,anon,authenticated;

-- Editable conversion of the original canvas, rounded to builder coordinates.
do $seed$
declare factory jsonb:=$map${"name":"Factory Map-1","width":38,"height":23,"meters":1,"format":1,"assets":[],"spawn":{"x":2,"y":19},"tiles":"gggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggppppppppggggggggggggggggggggggggggggggppppppppggggggggggggggggggggggggggggggpppgggggggggggggggggggggggggggggggggggpppgggggggggggggggggggggggggggggggggggpppgggggggggggggggggggggggggggggggggggpppggggggggggggggggpppppppppppppggggggpppggggggggggggggggpppppppppppppggggggpppggggggggggggggggpppppppppppppggggggpppggggggggggggggggppgggggggggppggggggpppggggggggggggggggppgggggggggppggggggpppggggggggggggggggppgggggggggpppppppppppggggggggggggggggppgggggggggpppppppppppggggggggggggggggppgggggggggggggppgggggggggggggggggggggppgggggggggggggppgggggggggggppppppppppppgggggggggggggppgggggggggggppppppppppppgggggggggggggppggggggggggggggggggggggggggggggggggggppggggggggggggggggggggggggggggggggggggppggggggggggggggggggggggggggggggggggggggggggggggggg","buildings":[{"id":"map_factory1-0","name":"Cutting","kind":"Factory","x":5.5,"y":11.5,"w":4,"h":6,"side":"east","roof":"#c45b40","wall":"#ffe2a1"},{"id":"map_factory1-1","name":"Sewing","kind":"Factory","x":11.25,"y":3.5,"w":10,"h":6,"side":"south","roof":"#377e99","wall":"#ffe2a1"},{"id":"map_factory1-2","name":"Printing","kind":"Factory","x":24,"y":10.5,"w":5,"h":4,"side":"south","roof":"#92609a","wall":"#ffe2a1"},{"id":"map_factory1-3","name":"Embroidery","kind":"Factory","x":13,"y":14,"w":4,"h":5,"side":"west","roof":"#388476","wall":"#ffe2a1"},{"id":"map_factory1-4","name":"Store","kind":"Warehouse","x":32.75,"y":6.25,"w":4,"h":5,"side":"west","roof":"#ce8839","wall":"#ffe2a1"},{"id":"map_factory1-5","name":"HR","kind":"Office","x":3.25,"y":4.5,"w":6,"h":4,"side":"south","roof":"#ad5868","wall":"#ffe2a1"},{"id":"map_factory1-6","name":"IE Office","kind":"Office","x":22.75,"y":4,"w":6,"h":4,"side":"south","roof":"#5366a1","wall":"#ffe2a1"}],"props":[{"type":"tree","x":0.5625,"y":2.25},{"type":"tree","x":2.0625,"y":2.875},{"type":"tree","x":3.5625,"y":2},{"type":"tree","x":0.75,"y":4.25},{"type":"tree","x":5.8125,"y":2.5625},{"type":"tree","x":7.0625,"y":3.3125},{"type":"tree","x":9.5,"y":1.875},{"type":"tree","x":13.3125,"y":2.125},{"type":"tree","x":14.8125,"y":1.75},{"type":"tree","x":19.0625,"y":2.3125},{"type":"tree","x":20.75,"y":1.9375},{"type":"tree","x":22.6875,"y":3.1875},{"type":"tree","x":24.375,"y":2.0625},{"type":"tree","x":28.625,"y":2},{"type":"tree","x":30.375,"y":2.25},{"type":"tree","x":35.1875,"y":2.125},{"type":"tree","x":36.875,"y":1.75},{"type":"tree","x":1.125,"y":8.25},{"type":"tree","x":0.625,"y":10.3125},{"type":"tree","x":1.5,"y":13.3125},{"type":"tree","x":3,"y":13.8125},{"type":"tree","x":18.25,"y":15.5625},{"type":"tree","x":19.5625,"y":14.625},{"type":"tree","x":15.3125,"y":22.0625},{"type":"tree","x":16.8125,"y":21.5},{"type":"tree","x":21.8125,"y":20.1875},{"type":"tree","x":23.3125,"y":21.3125},{"type":"tree","x":1.25,"y":22.3125},{"type":"tree","x":2.9375,"y":22.0625},{"type":"tree","x":8.625,"y":22.375},{"type":"tree","x":34.1875,"y":14.5},{"type":"tree","x":35.875,"y":13.6875},{"type":"tree","x":36.9375,"y":15.375},{"type":"tree","x":30.5625,"y":20.4375},{"type":"tree","x":32.0625,"y":21.4375},{"type":"tree","x":29.0625,"y":21.9375},{"type":"tree","x":35.6875,"y":21.125},{"type":"tree","x":37.0625,"y":19.9375}]}$map$;
begin
 perform game_private.validate_layout(factory);
 insert into game_private.maps(owner_id,draft)
 select player,factory from game_private.story_owner o
 where not exists(select from game_private.maps m where m.owner_id=o.player and m.draft->>'name'='Factory Map-1');
end $seed$;
notify pgrst,'reload schema';
commit;
