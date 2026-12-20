begin;
create table game_private.played_topics(
 id bigint generated always as identity primary key,
 player uuid not null references game_private.users on delete cascade,
 run_start timestamptz not null, module text not null, title text not null,
 topic text not null, visible_at timestamptz not null default now(),
 topic_key text generated always as (md5(topic)) stored,
 unique(player,run_start,module,topic_key)
);
alter table game_private.played_topics enable row level security;
revoke all on game_private.played_topics from public,anon,authenticated;

-- Recover decision prompts only when the published version still matches.
insert into game_private.played_topics(player,run_start,module,title,topic)
 select h.player,p.clock_start,h.module,g.title,n.dialogue
 from game_private.player_history h join game_private.player_progress p on p.player=h.player
 join public.gameplay g on g.code=h.module and g.revision=h.revision
 join public.dialogue_nodes n on n.module=h.module and n.id=h.node_id
 where h.created_at>=p.clock_start and n.kind<>'condition' and n.dialogue is not null
 order by h.id on conflict do nothing;

alter function game_private.story(text,text,jsonb) rename to story_before_history;
revoke all on function game_private.story_before_history(text,text,jsonb) from public,anon,authenticated;
create function game_private.story(ticket text,action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid; started timestamptz; result jsonb; r jsonb; doc jsonb; prompt text; m text; available_at timestamptz;
begin
 if action not in ('history','topic','load','answer','enter','continue','reset','activate','explore','replay','interact') then
  return game_private.story_before_history(ticket,action,payload);
 end if;
 select player into uid from game_private.sessions where token_hash=extensions.digest(ticket,'sha256') and expires>now();
 if uid is null then return '{"expired":true,"error":"Please sign in again."}'; end if;
 if action='history' then
  return jsonb_build_object('played',coalesce((
   select jsonb_agg(jsonb_build_object('code',module,'title',title,'topics',topics) order by first_id)
   from (select module,(array_agg(title order by id desc))[1] title,jsonb_agg(topic order by id) topics,min(id) first_id
    from game_private.played_topics t join game_private.player_progress p using(player)
    where t.player=uid and t.run_start=p.clock_start and t.visible_at<=clock_timestamp() group by module) entries
  ),'[]'::jsonb));
 end if;
 if action='topic' then
  select clock_start,outcome into started,r from game_private.player_progress where player=uid for update;
  m:=coalesce(r->>'module','D1M1');
  insert into game_private.played_topics(player,run_start,module,title,topic)
   select uid,started,m,g.title,q->>'question' from public.gameplay g
   cross join lateral jsonb_array_elements(g.map_entities) e
   cross join lateral jsonb_array_elements(e->'topics') q
   where g.code=m and m=payload->>'module' and g.revision=(payload->>'revision')::int
    and floor(extract(epoch from started)*1000)::bigint=(payload->>'runId')::bigint
    and e->>'id'=payload->>'entity' and q->>'question'=payload->>'question'
    and (coalesce(e->>'scope','')='' or e->>'scope'=coalesce(r->>'node',g.start_node))
    and exists(select from game_private.played_topics where player=uid and run_start=started and module=m and visible_at<=clock_timestamp())
   limit 1 on conflict(player,run_start,module,topic_key) do update set title=excluded.title;
  if not found then return '{"error":"This topic is unavailable. Reload the game."}'; end if;
  return '{"saved":true}';
 end if;
 result:=game_private.story_before_history(ticket,action,payload);
 if result is null or result ? 'error' or coalesce((result->>'pendingStart')::boolean,false) then return result; end if;
 doc:=result->'story'; r:=result->'outcome'; m:=doc->>'code';
 if r->>'revision' is not null and r->>'revision'<>doc->>'revision' then return result; end if;
 select clock_start into started from game_private.player_progress where player=uid;
 if r->>'status' in ('passed','failed') then prompt:=r->>'reply';
 else
  select n->>'text' into prompt from jsonb_array_elements(doc->'nodes') n
   where n->>'id'=coalesce(r->>'node',doc->>'start') and n->>'type'<>'condition';
 end if;
 available_at:=coalesce(to_timestamp((r->>'readyAt')::double precision/1000),clock_timestamp());
 if started is not null and prompt is not null then
  insert into game_private.played_topics(player,run_start,module,title,topic,visible_at)
   values(uid,started,m,doc->>'title',prompt,available_at) on conflict do nothing;
 end if;
 return result;
end $$;
revoke all on function game_private.story(text,text,jsonb) from public,anon,authenticated;
grant execute on function game_private.story(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;

