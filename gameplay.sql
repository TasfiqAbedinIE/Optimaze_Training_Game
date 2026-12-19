create table public.gameplay (
 code text primary key check(code ~ '^D[1-9][0-9]*M[1-9][0-9]*$'),
 location text not null, prompt text not null, choices jsonb not null
);
alter table public.gameplay enable row level security;
revoke all on public.gameplay from public,anon,authenticated;
grant select on public.gameplay to anon,authenticated;
create policy read_tasks on public.gameplay for select to anon,authenticated using(true);
insert into public.gameplay values ('D1M1','Factory gate','Good morning! First day? I need to verify your ID before you go in.',
'[
 {"answer":"Good morning! Here’s my ID. Where should I sign in?","reply":"All clear. Welcome to the factory!","scores":{"Respect":2,"Communication":2,"Integrity":1,"Patience":1,"Responsibility":2}},
 {"answer":"I forgot my ID. I’ll wait here while you call HR.","reply":"HR confirmed your details. Here’s a temporary pass.","scores":{"Respect":1,"Communication":1,"Integrity":2,"Patience":2,"Responsibility":0}},
 {"answer":"I’m late. Step aside, I’m going in.","reply":"You tried to bypass security. Your employment ends here.","scores":{"Respect":-2,"Communication":0,"Integrity":0,"Patience":-1,"Responsibility":-1}}
]');
create table game_private.gate_progress (
 player uuid primary key references game_private.users on delete cascade,
 outcome jsonb, notes text not null default '' check(length(notes)<=10000)
);
alter table game_private.gate_progress enable row level security;
revoke all on game_private.gate_progress from public,anon,authenticated;
create function game_private.gate(ticket text, action text, choice integer, memo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid; result jsonb;
begin
 select player into uid from game_private.sessions where token_hash=extensions.digest(ticket,'sha256') and expires>now();
 if uid is null then return '{"expired":true,"error":"Please sign in again."}'; end if;
 insert into game_private.gate_progress(player) values(uid) on conflict do nothing;
 select outcome into result from game_private.gate_progress where player=uid for update;
 if action='answer' and result is null and choice between 0 and 2 then
  select choices->choice into result from public.gameplay where code='D1M1';
  update game_private.gate_progress set outcome=result where player=uid;
 elsif action='reset' then
  update game_private.gate_progress set outcome=null where player=uid;
 elsif action='notes' then
  if result is null or exists(select from jsonb_each_text(result->'scores') where value::int<0) then raise exception 'Locked'; end if;
  update game_private.gate_progress set notes=memo where player=uid;
 end if;
 return (select jsonb_build_object('outcome',outcome,'notes',notes) from game_private.gate_progress where player=uid);
end $$;
create function public.game_gate(ticket text,action text,choice integer default null,memo text default null)
returns jsonb language sql security invoker set search_path='' as $$
 select game_private.gate(ticket,action,choice,memo)
$$;
revoke all on function game_private.gate(text,text,integer,text),public.game_gate(text,text,integer,text) from public,anon,authenticated;
grant execute on function game_private.gate(text,text,integer,text),public.game_gate(text,text,integer,text) to anon;
notify pgrst,'reload schema';
