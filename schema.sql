create table public.shift_one (
 player uuid references auth.users on delete cascade default auth.uid(),
 mission smallint check (mission between 0 and 4),
 primary key (player, mission)
);
alter table public.shift_one enable row level security;
revoke all on public.shift_one from anon, authenticated;
grant select, insert, update on public.shift_one to authenticated;
create policy own_progress on public.shift_one for all to authenticated
 using ((select auth.uid()) = player)
 with check ((select auth.uid()) = player);
