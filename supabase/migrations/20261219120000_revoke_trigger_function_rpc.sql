-- create_profile_for_new_user() is a trigger function, but sat in the public API where anyone could call it as an RPC
-- (Supabase security advisor 0028/0029). Postgres refuses to run a trigger function outside a trigger, so this is
-- hygiene, not an exploit fix. The trigger on auth.users keeps working: triggers don't need EXECUTE for the caller.
revoke execute on function public.create_profile_for_new_user() from public, anon, authenticated;
