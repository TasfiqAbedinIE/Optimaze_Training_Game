-- Phase 4. Apply once after accounts-only.sql and map-editor.sql.
begin;
alter table public.gameplay add column interaction_rules jsonb not null default '{}';
alter table game_private.player_progress
 add column inventory text[] not null default '{}',
 add column completed_targets text[] not null default '{}';

alter function game_private.story_doc(text) rename to map_story_doc;
create function game_private.story_doc(m text) returns jsonb language sql stable set search_path='' as $$
 select doc || jsonb_build_object('interactions',true,'nodes',
  (select jsonb_agg(n || case when rules ? (n->>'id') then jsonb_build_object('rules',rules->(n->>'id'))
    else '{}'::jsonb end order by i) from jsonb_array_elements(doc->'nodes') with ordinality a(n,i)))
 from (select game_private.map_story_doc(m) doc,interaction_rules rules from public.gameplay where code=m) s
$$;

alter function game_private.publish_story(jsonb) rename to publish_map_story;
create function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
declare
 m text:=doc->>'code'; n jsonb; rule jsonb; e jsonb; topic jsonb;
 config jsonb:='{}'; targets text[]; items text[]; before_count int;
begin
 perform game_private.publish_map_story(doc);
 if (doc->>'interactions') is distinct from 'true' and exists(
   select from public.gameplay where code=m and interaction_rules<>'{}')
 then raise exception 'Reopen the updated editor'; end if;
 for e in select value from jsonb_array_elements(doc->'entities') loop
  if not (e ? 'topics') then continue; end if;
  if e->>'type'<>'npc' or jsonb_typeof(e->'topics')<>'array' or jsonb_array_length(e->'topics')>8
   then raise exception 'Invalid character topics'; end if;
  for topic in select value from jsonb_array_elements(e->'topics') loop
   if not coalesce(jsonb_typeof(topic->'question')='string' and length(trim(topic->>'question')) between 1 and 120
    and jsonb_typeof(topic->'reply')='string' and length(trim(topic->>'reply')) between 1 and 500,false)
    then raise exception 'Incomplete character response'; end if;
  end loop;
 end loop;
 for n in select value from jsonb_array_elements(doc->'nodes') where value ? 'rules' loop
  if n->>'type'<>'exploration' or jsonb_typeof(n->'rules')<>'array' or jsonb_array_length(n->'rules')>32
   then raise exception 'Invalid mission rules'; end if;
  targets:='{}';
  for rule in select value from jsonb_array_elements(n->'rules') loop
   if not coalesce(jsonb_typeof(rule->'required')='boolean'
    and jsonb_typeof(rule->'target')='string'
    and jsonb_typeof(rule->'label')='string' and length(trim(rule->>'label')) between 1 and 100
    and jsonb_typeof(rule->'need')='string' and length(rule->>'need')<=60
    and jsonb_typeof(rule->'give')='string' and length(rule->>'give')<=60
    and jsonb_typeof(rule->'blocked')='string' and length(rule->>'blocked')<=300
    and (rule->>'need')=trim(rule->>'need') and (rule->>'give')=trim(rule->>'give')
    and (rule->>'target'<>n->>'target' or (rule->>'required')::boolean)
    and (rule->>'target' in ('Cutting','Sewing','Printing','Embroidery','Store','HR','IE Office')
     or exists(select from jsonb_array_elements(doc->'entities') a where a->>'id'=rule->>'target'
      and a->>'scope' in ('',n->>'id'))),false)
    or rule->>'target'=any(targets) then raise exception 'Invalid, duplicate or hidden objective'; end if;
   targets:=array_append(targets,rule->>'target');
  end loop;
  -- Items without a local source can be carried from earlier missions.
  select array_agg(r->>'need') into items from jsonb_array_elements(n->'rules') r
   where r->>'need'='' or not exists(select from jsonb_array_elements(n->'rules') s where s->>'give'=r->>'need');
  items:=coalesce(items,'{}');
  loop
   before_count:=cardinality(items);
   for rule in select value from jsonb_array_elements(n->'rules') loop
    if rule->>'target'<>n->>'target' and rule->>'need'=any(items) and not(rule->>'give'=any(items))
     then items:=array_append(items,rule->>'give'); end if;
   end loop;
   exit when cardinality(items)=before_count;
  end loop;
  if exists(select from jsonb_array_elements(n->'rules') r where not(r->>'need'=any(items)))
   then raise exception 'Circular item requirement'; end if;
  if cardinality(targets)>0 then config:=config||jsonb_build_object(n->>'id',n->'rules'); end if;
 end loop;
 update public.gameplay set interaction_rules=config where code=m;
end $$;

-- Delegate existing authentication, owner checks, score changes and transitions.
alter function game_private.story(text,text,jsonb) rename to map_story;
create function game_private.story(ticket text, action text, payload jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare
 uid uuid; result jsonb; r jsonb; m text; node public.dialogue_nodes; rev int;
 rules jsonb; rule jsonb; target_id text:=payload->>'building';
 bag text[]; done text[];
begin
 if action in ('play','editor','publish') then return game_private.map_story(ticket,action,payload); end if;
 select player into uid from game_private.sessions where token_hash=extensions.digest(ticket,'sha256') and expires>now();
 if uid is null then return '{"expired":true,"error":"Please sign in again."}'; end if;
 if action in ('interact','enter') then
  select outcome,inventory,completed_targets into r,bag,done from game_private.player_progress where player=uid for update;
  m:=r->>'module';
  if r->>'status' is distinct from 'active' or m is distinct from payload->>'module'
   or r->>'node' is distinct from payload->>'node'
   or (r->>'readyAt')::bigint>floor(extract(epoch from clock_timestamp())*1000)
   then return '{"error":"Mission is not active. Reload to continue."}'; end if;
  select revision,coalesce(interaction_rules->(r->>'node'),'[]') into rev,rules from public.gameplay where code=m for share;
  if rev is distinct from (payload->>'revision')::int or rev is distinct from (r->>'revision')::int
   then return '{"error":"Story changed. Reload or restart."}'; end if;
  select * into strict node from public.dialogue_nodes where module=m and id=r->>'node';
  select value into rule from jsonb_array_elements(rules) where value->>'target'=target_id;
  if node.kind<>'exploration' or target_id is null or (action='enter')<>(target_id=node.target)
   or (action='interact' and rule is null) then raise exception 'Wrong destination'; end if;
  if action='enter' and exists(select from jsonb_array_elements(rules) o where (o->>'required')::boolean
    and o->>'target'<>node.target and not(o->>'target'=any(done)))
   then return '{"error":"Finish the required objectives first."}'; end if;
  if rule->>'need'<>'' and not(rule->>'need'=any(bag))
   then return jsonb_build_object('error',coalesce(nullif(rule->>'blocked',''),'Requires '||(rule->>'need'))); end if;
  if rule->>'give'<>'' and not(rule->>'give'=any(bag)) then bag:=array_append(bag,rule->>'give'); end if;
  if action='interact' and not(target_id=any(done)) then done:=array_append(done,target_id); end if;
 end if;
 result:=game_private.map_story(ticket,case when action='interact' then 'load' else action end,payload);
 if result is null or result ? 'error' then return result; end if;
 if action in ('enter','interact','reset','answer','continue') then
  update game_private.player_progress set
   inventory=case when action='reset' then '{}'::text[] else coalesce(bag,inventory) end,
   completed_targets=case when action='interact' then done else '{}'::text[] end where player=uid;
 end if;
 return (select result||jsonb_build_object('inventory',inventory,'completed',completed_targets)
  from game_private.player_progress where player=uid);
end $$;
revoke all on function game_private.story_doc(text),game_private.map_story_doc(text),
 game_private.publish_story(jsonb),game_private.publish_map_story(jsonb),
 game_private.map_story(text,text,jsonb),game_private.story(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.story(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
