-- Preserve the installed story logic and require a valid session before serving play.
do $migration$
declare
 definition text := pg_get_functiondef('game_private.story(text,text,jsonb)'::regprocedure);
 branch text := $q$if action='play' then return game_private.story_doc(coalesce(payload->>'code','D1M1')); end if;$q$;
 guard text := $q$if uid is null then return '{"expired":true,"error":"Please sign in again."}'; end if;$q$;
begin
 if strpos(definition,branch)=0 or strpos(definition,guard)=0 then
  raise exception 'Unexpected game_private.story definition';
 end if;
 if strpos(definition,branch)<strpos(definition,guard) then
  execute replace(replace(definition,branch,''),guard,guard||chr(10)||' '||branch);
 end if;
 if (public.game_story('play',null,'{}')->>'expired') is distinct from 'true' then
  raise exception 'Session check failed';
 end if;
end $migration$;
