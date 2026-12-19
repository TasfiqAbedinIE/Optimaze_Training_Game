-- Preserve the original conversation and existing player notes.
alter table public.gameplay rename column questions to legacy_questions;
alter table public.gameplay alter column legacy_questions drop not null,
 drop constraint valid_questions, add column title text, add column start_node text,
 add column revision integer not null default 0;
revoke select on public.gameplay from anon,authenticated;
drop function public.game_gate(text,text,text,text,text);
drop function game_private.gate(text,text,text,text,text);
alter table game_private.gate_progress rename to player_progress;
create table game_private.story_owner(
 player uuid primary key references game_private.users on delete cascade
);
insert into game_private.story_owner select id from game_private.users where email='tasfiq.ipe.aust@gmail.com';
create table public.dialogue_nodes(
 module text references public.gameplay(code), id text check(id ~ '^[A-Za-z0-9_-]{1,60}$'),
 kind text not null check(kind in ('question','dialogue','condition','complete','game_over')),
 speaker text not null, dialogue text not null check(length(trim(dialogue)) between 1 and 4000),
 next_module text references public.gameplay(code), position integer not null, primary key(module,id),
 check(next_module is null or (kind='complete' and next_module<>module))
);
create table public.dialogue_choices(
 module text, node_id text, id text check(id ~ '^[A-Za-z0-9_-]{1,60}$'), answer text not null check(length(trim(answer)) between 1 and 1000),
 next_node text not null, effects jsonb not null, conditions jsonb not null, position integer not null,
 primary key(module,node_id,id), foreign key(module,node_id) references public.dialogue_nodes on delete cascade,
 foreign key(module,next_node) references public.dialogue_nodes deferrable initially deferred
);
alter table public.gameplay add foreign key(code,start_node) references public.dialogue_nodes deferrable initially deferred;
create table game_private.player_history(
 id bigint generated always as identity primary key, player uuid references game_private.users on delete cascade,
 module text, revision integer, node_id text, choice_id text, answer text, effects jsonb, created_at timestamptz default now()
);
alter table game_private.story_owner enable row level security;
alter table game_private.player_history enable row level security;
alter table public.dialogue_nodes enable row level security;
alter table public.dialogue_choices enable row level security;
revoke all on game_private.story_owner,game_private.player_history,public.dialogue_nodes,public.dialogue_choices from public,anon,authenticated;

create function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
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
 select m,n->>'id',c->>'id',c->>'answer',c->>'next',c->'effects',c->'conditions',i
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
select game_private.publish_story($seed${"code":"D1M1","title":"First impressions","location":"Factory gate","start":"gate","revision":0,"nodes":[{"id":"gate","type":"question","speaker":"Guard","text":"Good morning! First day? I need to verify your ID before you go in.","nextModule":"","choices":[{"id":"a1","answer":"Good morning! Here’s my ID. Where do I sign in?","next":"department","conditions":{},"effects":{"Respect":2,"Communication":2,"Integrity":1,"Patience":1,"Responsibility":2}},{"id":"a2","answer":"I forgot my ID. Can you help me check in?","next":"verify","conditions":{},"effects":{"Respect":1,"Communication":1,"Integrity":2,"Patience":2,"Responsibility":0}},{"id":"a3","answer":"Step aside. I’m going in without a check.","next":"dismissed","conditions":{},"effects":{"Respect":-2,"Communication":0,"Integrity":0,"Patience":-1,"Responsibility":-1}}]},{"id":"department","type":"question","speaker":"Guard","text":"Your ID checks out. Which team are you joining?","nextModule":"","choices":[{"id":"a1","answer":"Industrial Engineering. Could you point me to their office?","next":"welcome","conditions":{},"effects":{"Respect":1,"Communication":2,"Integrity":1,"Patience":0,"Responsibility":1}},{"id":"a2","answer":"I’m unsure. Could we check my joining letter?","next":"directions","conditions":{},"effects":{"Respect":1,"Communication":1,"Integrity":2,"Patience":1,"Responsibility":-1}},{"id":"a3","answer":"I don’t have time for questions.","next":"refused","conditions":{},"effects":{"Respect":-3,"Communication":-1,"Integrity":0,"Patience":-1,"Responsibility":0}}]},{"id":"verify","type":"question","speaker":"Guard","text":"I can check with HR. Do you have your appointment letter?","nextModule":"","choices":[{"id":"a1","answer":"Yes, here it is. I’ll wait for clearance.","next":"temporary","conditions":{},"effects":{"Respect":1,"Communication":1,"Integrity":1,"Patience":2,"Responsibility":1}},{"id":"a2","answer":"No. Please call HR to verify my name.","next":"call","conditions":{},"effects":{"Respect":1,"Communication":1,"Integrity":2,"Patience":1,"Responsibility":0}},{"id":"a3","answer":"I’ll use my friend’s badge instead.","next":"dismissed","conditions":{},"effects":{"Respect":0,"Communication":0,"Integrity":-2,"Patience":0,"Responsibility":-1}}]},{"id":"call","type":"question","speaker":"Guard","text":"HR confirmed your name. Will you return the temporary pass at the end of your shift?","nextModule":"","choices":[{"id":"a1","answer":"Yes, I’ll bring it back here.","next":"temporary","conditions":{},"effects":{"Respect":1,"Communication":1,"Integrity":1,"Patience":0,"Responsibility":2}},{"id":"a2","answer":"No, I’ll keep it for tomorrow.","next":"refused","conditions":{},"effects":{"Respect":0,"Communication":0,"Integrity":0,"Patience":0,"Responsibility":-1}}]},{"id":"welcome","type":"complete","speaker":"Guard","text":"Welcome! The IE office is marked on your map.","nextModule":"","choices":[]},{"id":"directions","type":"complete","speaker":"Guard","text":"Your letter says Industrial Engineering. Follow the sign for the IE office.","nextModule":"","choices":[]},{"id":"temporary","type":"complete","speaker":"Guard","text":"HR approved your temporary pass. Please return it here after your shift.","nextModule":"","choices":[]},{"id":"dismissed","type":"game_over","speaker":"Guard","text":"That’s a serious security violation. Your employment ends here.","nextModule":"","choices":[]},{"id":"refused","type":"game_over","speaker":"Guard","text":"I can’t clear you for this shift. HR has ended your placement.","nextModule":"","choices":[]}]}$seed$);
set constraints all immediate; alter table public.gameplay alter column title set not null,alter column start_node set not null;

set constraints all deferred; create function game_private.story_doc(m text) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('code',code,'title',title,'location',location,'start',start_node,'revision',revision,
 'nodes',(select jsonb_agg(jsonb_build_object('id',id,'type',kind,'speaker',speaker,'text',dialogue,'nextModule',coalesce(next_module,''),
 'choices',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'answer',answer,'next',next_node,'effects',effects,'conditions',conditions) order by c.position)
 from public.dialogue_choices c where c.module=m and node_id=n.id),'[]')) order by n.position)
 from public.dialogue_nodes n where module=m))
 from public.gameplay where code=m
$$;
create function game_private.story(ticket text, action text, payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid; owner_ok boolean; r jsonb; m text; n public.dialogue_nodes; c public.dialogue_choices; totals jsonb; failed boolean;
 rev int; status text; base jsonb:='{"Respect":0,"Communication":0,"Integrity":0,"Patience":0,"Responsibility":0}';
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
    select jsonb_object_agg(key,value::int+(totals->>key)::int),bool_or(value::int+(totals->>key)::int<0)
     into totals,failed from jsonb_each_text(c.effects);
    insert into game_private.player_history(player,module,revision,node_id,choice_id,answer,effects) values(uid,m,rev,n.id,c.id,c.answer,c.effects);
    select * into strict n from public.dialogue_nodes where module=m and id=c.next_node;
   end if;
   exit when failed or n.kind<>'condition';
   action:='auto';
  end loop;
  status:=case when failed or n.kind='game_over' then 'failed' when n.kind='complete' then 'passed' else 'active' end;
  r:=jsonb_build_object('status',status,'scores',totals,'node',n.id,'module',m,'revision',rev,'nextModule',n.next_module,
   'speaker',n.speaker,'reply',case when failed and n.kind<>'game_over' then 'A behavior score fell below zero. Your employment ends here.' else n.dialogue end);
 end if;
 update game_private.player_progress set outcome=r where player=uid;
 return (select jsonb_build_object('editor',owner_ok,'notes',notes,'outcome',r,'story',game_private.story_doc(m)) from game_private.player_progress where player=uid);
end $$;
create function public.game_story(action text,ticket text default null,payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$
 select game_private.story(ticket,action,payload)
$$;
revoke all on function game_private.publish_story(jsonb),game_private.story_doc(text),game_private.story(text,text,jsonb),public.game_story(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.story(text,text,jsonb),public.game_story(text,text,jsonb) to anon;
notify pgrst,'reload schema';

