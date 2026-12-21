begin;
-- Apply once after attributes.sql. The failure check still uses the unclamped sum.
do $migration$
declare
 fn text:=pg_get_functiondef('game_private.map_story(text,text,jsonb)'::regprocedure);
 old_base text:='{"Respect":50,"Communication":50,"Integrity":50,"Patience":50,"Responsibility":50,"Intelligence":50,"Creativity":50}';
 addition text:='jsonb_object_agg(key,value::int+(totals->>key)::int)';
begin
 if strpos(fn,old_base)=0 or strpos(fn,addition)=0 then
  raise exception 'Unexpected scoring version or scale already installed';
 end if;
 execute replace(replace(fn,old_base,replace(old_base,':50',':0')),addition,
  'jsonb_object_agg(key,greatest(0,least(50,value::int+(totals->>key)::int)))');
 update game_private.player_progress p set outcome=jsonb_set(outcome,'{scores}',
  (select jsonb_object_agg(key,greatest(0,least(50,value::int-50))) from jsonb_each_text(p.outcome->'scores')))
 where outcome ? 'scores';
 update game_private.player_progress p set entry_snapshot=jsonb_set(entry_snapshot,'{outcome,scores}',
  (select jsonb_object_agg(key,greatest(0,least(50,value::int-50))) from jsonb_each_text(p.entry_snapshot#>'{outcome,scores}')))
 where entry_snapshot->'outcome' ? 'scores';
end $migration$;
commit;
