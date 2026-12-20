-- Author-defined forms and training questions. Keep submitted data and keys private.
begin;
alter table public.dialogue_nodes add column response jsonb;
create table game_private.submissions(
 id bigint generated always as identity primary key,
 player uuid not null references game_private.users(id) on delete cascade,
 module text not null, revision int not null, node_id text not null,
 prompt text not null, labels jsonb not null, answers jsonb not null,
 correct boolean, created_at timestamptz not null default now()
);
create index submissions_module on game_private.submissions(module,id desc);
create index submissions_player on game_private.submissions(player);
alter table game_private.submissions enable row level security;
revoke all on game_private.submissions from public,anon,authenticated;

alter function game_private.publish_story(jsonb) rename to publish_before_responses;
create function game_private.publish_story(doc jsonb) returns void language plpgsql set search_path='' as $$
declare n jsonb; r jsonb; f jsonb; opts jsonb; graded boolean;
begin
 if not(doc ? 'supportsResponses') and exists(select from public.dialogue_nodes where module=doc->>'code' and response is not null)
 then raise exception 'Reopen the current story editor'; end if;
 perform game_private.publish_before_responses(doc);
 for n in select value from jsonb_array_elements(doc->'nodes') where value ? 'response' loop
  r:=n->'response';
  graded:=r->>'kind'='quiz' or r->>'key'<>'';
  if not coalesce(r->>'kind' in ('form','written','quiz') and jsonb_typeof(r->'key')='string'
    and length(r->>'key')<=500 and (r->>'kind'<>'form' or not graded)
    and jsonb_typeof(r->'fields')='array' and jsonb_array_length(r->'fields') between 1 and 20
    and (r->>'kind'='form' or jsonb_array_length(r->'fields')=1)
    and n->>'type'=case when graded then 'question' else 'dialogue' end
    and jsonb_array_length(n->'choices')=case when graded then 2 else 1 end
    and not exists(select from jsonb_array_elements(n->'choices') c where c->'conditions'<>'{}'),false)
   then raise exception 'Invalid response configuration'; end if;
  for f in select value from jsonb_array_elements(r->'fields') loop
   opts:=f->'options';
   if not coalesce(jsonb_typeof(f->'label')='string' and length(trim(f->>'label')) between 1 and 100
    and jsonb_typeof(f->'required')='boolean' and jsonb_typeof(opts)='array'
    and case r->>'kind'
     when 'quiz' then f->>'format'='radio' and (f->>'required')::bool and opts ? (r->>'key')
     when 'written' then f->>'format'='paragraph' and (f->>'required')::bool
     else f->>'format' in ('text','paragraph','number','date','select') end,false)
   then raise exception 'Invalid response field'; end if;
   if f->>'format' in ('select','radio') and
    (jsonb_array_length(opts) not between 2 and 12 or exists(select from jsonb_array_elements(opts) o
     where jsonb_typeof(o)<>'string' or length(trim(o#>>'{}'))=0 or length(o#>>'{}')>160)
     or (select count(distinct trim(o)) from jsonb_array_elements_text(opts) o)<>jsonb_array_length(opts))
    then raise exception 'Invalid options'; end if;
  end loop;
  update public.dialogue_nodes set response=r where module=doc->>'code' and id=n->>'id';
 end loop;
end $$;

alter function game_private.story_doc(text) rename to doc_before_responses;
create function game_private.response_doc(doc jsonb,include_keys boolean) returns jsonb
language sql stable set search_path='' as $$
 select doc||jsonb_build_object('supportsResponses',true,'nodes',(
  select jsonb_agg(n||case when d.response is null then '{}'::jsonb
   else jsonb_build_object('response',case when include_keys then d.response else d.response-'key' end) end order by i)
  from jsonb_array_elements(doc->'nodes') with ordinality a(n,i)
  join public.dialogue_nodes d on d.module=doc->>'code' and d.id=n->>'id'))
$$;
create function game_private.story_doc(m text) returns jsonb language sql stable set search_path='' as $$
 select game_private.response_doc(game_private.doc_before_responses(m),false)
$$;

alter function game_private.story(text,text,jsonb) rename to story_before_responses;
create function game_private.story(ticket text,action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid; res jsonb; spec jsonb; f jsonb; answers jsonb:=payload->'answers'; val text;
 m text:=payload->>'module'; nid text:=payload->>'node'; prompt_text text; ok boolean; choice text; idx int:=0;
begin
 if action in ('responses','answer') then
  select player into uid from game_private.sessions where token_hash=extensions.digest(ticket,'sha256') and expires>now();
  if uid is null then return '{"expired":true,"error":"Please sign in again."}'; end if;
 end if;
 if action='responses' then
  if not exists(select from game_private.story_owner o join game_private.users u on o.player=u.id
    where o.player=uid and u.email='tasfiq.ipe.aust@gmail.com') then return '{"error":"Editor access denied."}'; end if;
  return jsonb_build_object('rows',coalesce((select jsonb_agg(item order by seq desc) from (
   select s.id seq,jsonb_build_object('player',u.username,'node',s.node_id,'revision',s.revision,'prompt',s.prompt,
    'labels',s.labels,'answers',s.answers,'correct',s.correct,'created',s.created_at) item
   from game_private.submissions s join game_private.users u on u.id=s.player
   where s.module=payload->>'code' order by s.id desc limit 100) recent),'[]'));
 end if;
 if action='answer' then
  perform 1 from game_private.player_progress where player=uid for update;
  perform 1 from public.gameplay where code=m for share;
  select response,dialogue into spec,prompt_text from public.dialogue_nodes where module=m and id=nid;
  if spec is not null then
   if jsonb_typeof(answers) is distinct from 'array' or jsonb_array_length(answers)<>jsonb_array_length(spec->'fields')
    then return '{"error":"Complete the response first."}'; end if;
   for f in select value from jsonb_array_elements(spec->'fields') loop
    val:=answers->>idx;
    if jsonb_typeof(answers->idx)<>'string' or ((f->>'required')::boolean and val !~ '[^[:space:]]')
     or length(val)>(case when f->>'format'='paragraph' then 2000 else 300 end)
     or (val<>'' and case f->>'format'
      when 'number' then val !~ '^-?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$'
      when 'date' then val !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or not pg_input_is_valid(val,'date')
      when 'radio' then not (f->'options' ? val)
      when 'select' then not (f->'options' ? val)
      else false end)
     then return jsonb_build_object('error','Check field '||(idx+1)); end if;
    idx:=idx+1;
   end loop;
   if spec->>'kind'='quiz' then ok:=answers->>0=spec->>'key';
   elsif spec->>'key'<>'' then ok:=lower(trim(answers->>0))=lower(trim(spec->>'key')); end if;
   select id into strict choice from public.dialogue_choices where module=m and node_id=nid
    and position=case when ok is false then 2 else 1 end;
   payload:=payload||jsonb_build_object('choice',choice);
  end if;
 end if;
 res:=game_private.story_before_responses(ticket,action,payload);
 if res is null or res ? 'error' then return res; end if;
 if action in ('editor','publish') and res ? 'stories' then
  return jsonb_set(res,'{stories}',(select jsonb_agg(game_private.response_doc(s,true) order by i)
   from jsonb_array_elements(res->'stories') with ordinality a(s,i)));
 end if;
 if spec is not null then
  insert into game_private.submissions(player,module,revision,node_id,prompt,labels,answers,correct)
  values(uid,m,(payload->>'revision')::int,nid,prompt_text,
   (select jsonb_agg(fld->>'label' order by i) from jsonb_array_elements(spec->'fields') with ordinality a(fld,i)),answers,ok);
 end if;
 return res;
end $$;
revoke all on function game_private.publish_story(jsonb),game_private.publish_before_responses(jsonb),
 game_private.doc_before_responses(text),game_private.response_doc(jsonb,boolean),game_private.story_doc(text),
 game_private.story_before_responses(text,text,jsonb),game_private.story(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.story(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
