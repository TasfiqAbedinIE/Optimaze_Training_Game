alter table public.dialogue_choices add column delay_seconds integer not null default 0
 check(delay_seconds between 0 and 86400);

create or replace function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
declare m text:=doc->>'code'; rev int; attrs text[]:=array['Respect','Communication','Integrity','Patience','Responsibility'];
begin
 perform pg_advisory_xact_lock(6408932);
 select revision into rev from public.gameplay where code=m for update;
 if coalesce(rev,0) is distinct from (doc->>'revision')::int then raise exception 'Revision conflict'; end if;
 if coalesce(trim(doc->>'title'),'')='' or coalesce(trim(doc->>'location'),'')='' or doc->>'start' is null or
    jsonb_array_length(doc->'nodes') not between 1 and 150 then raise exception 'Invalid module'; end if;
 insert into public.gameplay(code,title,location,start_node,revision)
 values(m,doc->>'title',doc->>'location',doc->>'start',1)
 on conflict(code) do update set title=excluded.title,location=excluded.location,start_node=excluded.start_node,revision=public.gameplay.revision+1;
 delete from public.dialogue_nodes where module=m;
 insert into public.dialogue_nodes
 select m,n->>'id',n->>'type',n->>'speaker',n->>'text',nullif(n->>'nextModule',''),i
 from jsonb_array_elements(doc->'nodes') with ordinality a(n,i);
 insert into public.dialogue_choices
 select m,n->>'id',c->>'id',c->>'answer',c->>'next',c->'effects',c->'conditions',i,(c->>'delaySeconds')::integer
 from jsonb_array_elements(doc->'nodes') a(n), lateral jsonb_array_elements(n->'choices') with ordinality b(c,i);
 if not exists(select from public.dialogue_nodes where module=m and id=doc->>'start' and kind in ('question','dialogue')) then raise exception 'Start with a question or dialogue'; end if;
 if exists(select from public.dialogue_choices where module=m and
  (jsonb_typeof(effects)<>'object' or jsonb_typeof(conditions)<>'object' or not(effects ?& attrs)
   or exists(select from jsonb_each(effects||conditions) where not key=any(attrs) or jsonb_typeof(value)<>'number' or value::text!~'^-?[0-9]{1,4}$')
   or exists(select from jsonb_each(effects) where jsonb_typeof(value)<>'number' or value::text!~'^-?[0-9]{1,4}$')))
 then raise exception 'Invalid scores'; end if;
 if exists(select from public.dialogue_nodes n cross join lateral
  (select count(*) k,bool_or(conditions='{}') fallback from public.dialogue_choices where module=m and node_id=n.id) a
  where n.module=m and case when kind in ('complete','game_over') then k<>0 when kind='dialogue' then k<>1 or not fallback else k<2 or not fallback end)
 then raise exception 'Invalid connections or missing unconditional option'; end if;
 if exists(with recursive paths(a,b) as (
  select node_id,next_node from public.dialogue_choices where module=m union
  select p.a,c.next_node from paths p join public.dialogue_choices c on c.node_id=p.b and c.module=m)
  select from paths where a=b union all
  select from public.dialogue_nodes n where module=m and id<>doc->>'start' and not exists(select from paths where a=doc->>'start' and b=n.id))
 then raise exception 'Cycle or unreachable node'; end if;
 if exists(with recursive links(dest) as (
  select next_module from public.dialogue_nodes where module=m union
  select n.next_module from public.dialogue_nodes n join links l on n.module=l.dest)
  select from links where dest=m) then raise exception 'Module cycle'; end if;
end $$;
create or replace function game_private.story_doc(m text) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('code',code,'title',title,'location',location,'start',start_node,'revision',revision,
 'nodes',(select jsonb_agg(jsonb_build_object('id',id,'type',kind,'speaker',speaker,'text',dialogue,'nextModule',coalesce(next_module,''),
 'choices',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'answer',answer,'next',next_node,'effects',effects,'conditions',conditions,'delaySeconds',c.delay_seconds) order by c.position)
 from public.dialogue_choices c where c.module=m and node_id=n.id),'[]')) order by n.position)
 from public.dialogue_nodes n where module=m))
 from public.gameplay where code=m
$$;
create or replace function game_private.story(ticket text, action text, payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid; owner_ok boolean; r jsonb; m text; n public.dialogue_nodes; c public.dialogue_choices; totals jsonb; failed boolean;
 wait_seconds integer:=0; rev int; status text; base jsonb:='{"Respect":0,"Communication":0,"Integrity":0,"Patience":0,"Responsibility":0}';
begin
 if action='play' then return game_private.story_doc(coalesce(payload->>'code','D1M1')); end if;
 select s.player,exists(select from game_private.story_owner where player=u.id) and u.email='tasfiq.ipe.aust@gmail.com'
 into uid,owner_ok from game_private.sessions s join game_private.users u on u.id=s.player
 where s.token_hash=extensions.digest(ticket,'sha256') and s.expires>now();
 if uid is null then return '{"expired":true,"error":"Please sign in again."}'; end if;
 if action in ('editor','publish') then
  if not owner_ok then return '{"error":"Editor access denied."}'; end if;
  if action='publish' then perform game_private.publish_story(payload); end if;
  return jsonb_build_object('stories',(select jsonb_agg(game_private.story_doc(code) order by code) from public.gameplay));
 end if;
 insert into game_private.player_progress(player) values(uid) on conflict do nothing;
 select outcome into r from game_private.player_progress where player=uid for update;
 m:=coalesce(r->>'module','D1M1');
 totals:=coalesce(r->'scores',base);
 if action='reset' then r:=null; m:='D1M1';
 elsif action='notes' then
  if r is null or coalesce(r->>'status','passed')<>'passed' or exists(select from jsonb_each_text(totals) where value::int<0) then raise exception 'Locked'; end if;
  update game_private.player_progress set notes=payload->>'memo' where player=uid;
 elsif action in ('answer','continue') then
  if (r->>'readyAt')::bigint > floor(extract(epoch from clock_timestamp())*1000) then
   return '{"error":"Please wait for the next question."}';
  end if;
  if action='continue' then
   if r->>'status' is distinct from 'passed' or nullif(r->>'nextModule','') is null then raise exception 'No next module'; end if;
   m:=r->>'nextModule';
  elsif r is not null and r->>'status' is distinct from 'active' then raise exception 'Already ended'; end if;
  select revision into rev from public.gameplay where code=m for share;
  select * into strict n from public.dialogue_nodes where module=m and id=case when action='answer' and r->>'node' is not null then r->>'node' else (select start_node from public.gameplay where code=m) end;
  if action='answer' and (n.id is distinct from payload->>'node' or rev is distinct from (payload->>'revision')::int or m is distinct from payload->>'module'
    or (r ? 'revision' and (r->>'revision')::int<>rev)) then return '{"error":"Story changed. Reload or restart."}'; end if;
  failed:=false;
  loop
   if action='answer' or n.kind='condition' then
    if n.kind in ('complete','game_over') then raise exception 'Invalid node'; end if;
    select * into strict c from public.dialogue_choices where module=m and node_id=n.id
     and (n.kind='condition' or id=payload->>'choice')
     and not exists(select from jsonb_each_text(conditions) where (totals->>key)::int<value::int)
     order by position limit 1;
    wait_seconds:=wait_seconds+c.delay_seconds;
    select jsonb_object_agg(key,value::int+(totals->>key)::int),bool_or(value::int+(totals->>key)::int<0)
     into totals,failed from jsonb_each_text(c.effects);
    insert into game_private.player_history(player,module,revision,node_id,choice_id,answer,effects) values(uid,m,rev,n.id,c.id,c.answer,c.effects);
    select * into strict n from public.dialogue_nodes where module=m and id=c.next_node;
   end if;
   exit when failed or n.kind<>'condition';
   action:='auto';
  end loop;
  status:=case when failed or n.kind='game_over' then 'failed' when n.kind='complete' then 'passed' else 'active' end;
  r:=jsonb_build_object('status',status,
   'readyAt',case when status='active' and wait_seconds>0 then floor(extract(epoch from clock_timestamp())*1000)::bigint + wait_seconds::bigint*1000 end,'scores',totals,'node',n.id,'module',m,'revision',rev,'nextModule',n.next_module,
   'speaker',n.speaker,'reply',case when failed and n.kind<>'game_over' then 'A behavior score fell below zero. Your employment ends here.' else n.dialogue end);
 end if;
 update game_private.player_progress set outcome=r where player=uid;
 return (select jsonb_build_object('serverNow',floor(extract(epoch from clock_timestamp())*1000)::bigint,'editor',owner_ok,'notes',notes,'outcome',r,'story',game_private.story_doc(m)) from game_private.player_progress where player=uid);
end $$;
notify pgrst,'reload schema';

