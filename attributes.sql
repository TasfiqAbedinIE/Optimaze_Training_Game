begin;
-- Run once after start-events.sql. Keep installed session checks and story wrappers.
do $migration$
declare
 publish_fn text:=pg_get_functiondef('game_private.publish_story_without_map(jsonb)'::regprocedure);
 play_fn text:=pg_get_functiondef('game_private.map_story(text,text,jsonb)'::regprocedure);
 old_base text:='{"Respect":0,"Communication":0,"Integrity":0,"Patience":0,"Responsibility":0}';
 new_base text:='{"Respect":50,"Communication":50,"Integrity":50,"Patience":50,"Responsibility":50,"Intelligence":50,"Creativity":50}';
begin
 if strpos(play_fn,old_base)=0 or strpos(publish_fn,$q$'Responsibility'];$q$)=0
 or strpos(publish_fn,$q$c->'effects',c->'conditions'$q$)=0 then
  raise exception 'Unexpected story version or attributes already installed';
 end if;
 execute replace(replace(publish_fn,$q$'Responsibility'];$q$,$q$'Responsibility','Intelligence','Creativity'];$q$),
  $q$c->'effects',c->'conditions'$q$,$q$'{"Intelligence":0,"Creativity":0}'::jsonb || (c->'effects'),c->'conditions'$q$);
 execute replace(replace(play_fn,old_base,new_base),'A behavior score','An attribute score');
 update public.dialogue_choices set effects='{"Intelligence":0,"Creativity":0}'::jsonb || effects;
 -- Preserve previous gains and losses, including replay snapshots.
 update game_private.player_progress p set outcome=jsonb_set(outcome,'{scores}',
  (select jsonb_object_agg(key,50+coalesce((p.outcome->'scores'->>key)::int,0)) from jsonb_each(new_base::jsonb)))
 where outcome ? 'scores';
 update game_private.player_progress p set entry_snapshot=jsonb_set(entry_snapshot,'{outcome,scores}',
  (select jsonb_object_agg(key,50+coalesce((p.entry_snapshot#>'{outcome,scores}'->>key)::int,0)) from jsonb_each(new_base::jsonb)))
 where entry_snapshot->'outcome' ? 'scores';
end $migration$;
commit;
