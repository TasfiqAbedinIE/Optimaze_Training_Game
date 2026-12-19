alter table public.gameplay add column questions jsonb;
update public.gameplay g set questions=jsonb_build_array(jsonb_build_object(
 'id','q1','text',prompt,'choices',(
 select jsonb_agg(item || jsonb_build_object('id','c'||n) order by n)
 from jsonb_array_elements(g.choices) with ordinality a(item,n)
 )));
alter table public.gameplay alter column questions set not null,
 drop column prompt, drop column choices;

create function game_private.valid_questions(qs jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare q jsonb; c jsonb; names text[]:=array['Respect','Communication','Integrity','Patience','Responsibility'];
begin
 if jsonb_typeof(qs)<>'array' or jsonb_array_length(qs)=0 or
    jsonb_array_length(qs)<>(select count(distinct v->>'id') from jsonb_array_elements(qs) a(v)) then return false; end if;
 for q in select jsonb_array_elements(qs) loop
  if coalesce(q->>'id','')!~'^[A-Za-z0-9_-]+$' or coalesce(trim(q->>'text'),'')='' or
     jsonb_typeof(q->'choices') is distinct from 'array' or jsonb_array_length(q->'choices')<2 or
     jsonb_array_length(q->'choices')<>(select count(distinct v->>'id') from jsonb_array_elements(q->'choices') a(v)) then return false; end if;
  for c in select jsonb_array_elements(q->'choices') loop
   if coalesce(c->>'id','')!~'^[A-Za-z0-9_-]+$' or coalesce(trim(c->>'answer'),'')='' or coalesce(trim(c->>'reply'),'')=''
      or jsonb_typeof(c->'scores') is distinct from 'object' or not (c->'scores' ?& names)
      or exists(select from jsonb_each(c->'scores') where not key=any(names) or jsonb_typeof(value)<>'number' or value::text!~'^-?[0-9]{1,6}$')
      then return false; end if;
  end loop;
 end loop;
 return true;
end $$;
alter table public.gameplay add constraint valid_questions check(game_private.valid_questions(questions));

drop function public.game_gate(text,text,integer,text);
drop function game_private.gate(text,text,integer,text);
create function game_private.gate(ticket text, action text, question_id text, choice_id text, memo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid; result jsonb; qs jsonb; q jsonb; c jsonb; totals jsonb; failed boolean; history jsonb;
begin
 select player into uid from game_private.sessions where token_hash=extensions.digest(ticket,'sha256') and expires>now();
 if uid is null then return '{"expired":true,"error":"Please sign in again."}'; end if;
 insert into game_private.gate_progress(player) values(uid) on conflict do nothing;
 select outcome into result from game_private.gate_progress where player=uid for update;
 if action='answer' and (result is null or result->>'status'='active') then
  select questions into qs from public.gameplay where code='D1M1';
  history:=coalesce(result->'answers','[]'::jsonb);
  q:=qs->jsonb_array_length(history);
  if q is null or q->>'id' is distinct from question_id then return '{"error":"Question changed. Reload to continue."}'; end if;
  select v into c from jsonb_array_elements(q->'choices') a(v) where v->>'id'=choice_id;
  if c is null then return '{"error":"Invalid choice."}'; end if;
  select jsonb_object_agg(key,value::int+coalesce((result->'scores'->>key)::int,0)),bool_or(value::int<0)
   into totals,failed from jsonb_each_text(c->'scores');
  history:=history||jsonb_build_object('question',question_id,'choice',choice_id);
  result:=jsonb_build_object('answers',history,'reply',c->>'reply','scores',totals,
    'status',case when failed then 'failed' when jsonb_array_length(history)=jsonb_array_length(qs) then 'passed' else 'active' end);
  update game_private.gate_progress set outcome=result where player=uid;
 elsif action='reset' then
  update game_private.gate_progress set outcome=null where player=uid;
 elsif action='notes' then
  if result is null or coalesce(result->>'status','passed')<>'passed' or exists(select from jsonb_each_text(result->'scores') where value::int<0) then raise exception 'Locked'; end if;
  update game_private.gate_progress set notes=memo where player=uid;
 end if;
 return (select jsonb_build_object('outcome',outcome,'notes',notes) from game_private.gate_progress where player=uid);
end $$;
create function public.game_gate(ticket text,action text,question_id text default null,choice_id text default null,memo text default null)
returns jsonb language sql security invoker set search_path='' as $$
 select game_private.gate(ticket,action,question_id,choice_id,memo)
$$;
revoke all on function game_private.gate(text,text,text,text,text),public.game_gate(text,text,text,text,text) from public,anon,authenticated;
grant execute on function game_private.gate(text,text,text,text,text),public.game_gate(text,text,text,text,text) to anon;
notify pgrst,'reload schema';
