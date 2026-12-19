alter table game_private.player_progress add column clock_start timestamptz;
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
  if (r->>'readyAt')::bigint > floor(extract(epoch from clock_timestamp())*1000) or r is null or coalesce(r->>'status','passed')<>'passed' or exists(select from jsonb_each_text(totals) where value::int<0) then raise exception 'Locked'; end if;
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
   'readyAt',case when wait_seconds>0 then floor(extract(epoch from clock_timestamp())*1000)::bigint + wait_seconds::bigint*1000 end,'scores',totals,'node',n.id,'module',m,'revision',rev,'nextModule',n.next_module,
   'speaker',n.speaker,'reply',case when failed and n.kind<>'game_over' then 'A behavior score fell below zero. Your employment ends here.' else n.dialogue end);
 end if;
 update game_private.player_progress set outcome=r, clock_start=case when action='reset' or clock_start is null then clock_timestamp() else clock_start end where player=uid;
 return (select jsonb_build_object('startedAt',floor(extract(epoch from clock_start)*1000)::bigint,'serverNow',floor(extract(epoch from clock_timestamp())*1000)::bigint,'editor',owner_ok,'notes',notes,'outcome',r,'story',game_private.story_doc(m)) from game_private.player_progress where player=uid);
end $$;
notify pgrst,'reload schema';

