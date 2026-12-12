-- Strategy Tester share links: "Let viewers edit" (run once in the Supabase SQL editor).
-- Safe to re-run. Existing links stay view-only until the owner switches editing on.

alter table public.strategy_shares add column if not exists allow_edit boolean not null default false;
alter table public.strategy_shares add column if not exists edit_seq integer not null default 0;
alter table public.strategy_shares add column if not exists edits_applied integer not null default 0;
alter table public.strategy_shares add column if not exists edits jsonb not null default '[]';

-- Visitors now also learn whether editing is on (return type changed → drop first).
drop function if exists public.get_strategy_share(text);
create or replace function public.get_strategy_share(share_id text)
returns table (
  strategy_name text, payload jsonb, theme_name text,
  expires_at timestamptz, ended_at timestamptz, view_count integer, updated_at timestamptz,
  allow_edit boolean, edit_seq integer
)
language sql
security definer
set search_path = public
as $$
  select strategy_name, payload, theme_name, expires_at, ended_at, view_count, updated_at, allow_edit, edit_seq
  from public.strategy_shares
  where id = share_id;
$$;
grant execute on function public.get_strategy_share(text) to anon, authenticated;

-- One visitor edit. `op` is either
--   {"k":"cell","rk":"2026-12-09" | "2026-12-09#abc","f":"<field id>","v":<value>}
--   {"k":"addOption","f":"<field id>","o":{"id":"...","label":"...","color":"#rrggbb"}}
-- Only works while the owner has editing switched ON and the link is live; only
-- touches columns that are actually shared (hidden columns are not in the payload).
-- The edit is applied to the shared copy AND logged, so the owner's app can
-- merge it into their own data (see useStrategyShareSync).
create or replace function public.edit_strategy_share(share_id text, op jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.strategy_shares%rowtype;
  kind text := op->>'k';
  fid text := op->>'f';
  rk text := op->>'rk';
  newseq integer;
  new_fields jsonb;
  new_log jsonb;
  field_exists boolean;
begin
  select * into r from public.strategy_shares where id = share_id for update;
  if not found then raise exception 'not-found'; end if;
  if r.ended_at is not null or (r.expires_at is not null and r.expires_at < now()) then raise exception 'ended'; end if;
  if not r.allow_edit then raise exception 'edit-disabled'; end if;
  if length(op::text) > 12000 then raise exception 'too-large'; end if;

  select exists (
    select 1 from jsonb_array_elements(coalesce(r.payload->'strategy'->'fields', '[]'::jsonb)) f where f->>'id' = fid
  ) into field_exists;
  if fid is null or not field_exists then raise exception 'bad-field'; end if;

  if kind = 'cell' then
    if rk is null or rk !~ '^\d{4}-\d{2}-\d{2}(#[A-Za-z0-9_-]{1,40})?$' then raise exception 'bad-row'; end if;
    if not (op ? 'v') then raise exception 'bad-op'; end if;
    r.payload := jsonb_set(
      r.payload,
      array['entries', rk],
      coalesce(r.payload->'entries'->rk, '{}'::jsonb) || jsonb_build_object(fid, op->'v'),
      true
    );
  elsif kind = 'addOption' then
    if jsonb_typeof(op->'o') <> 'object' or coalesce(op->'o'->>'id','') = '' or coalesce(op->'o'->>'label','') = '' then raise exception 'bad-op'; end if;
    select jsonb_agg(
             case when f->>'id' = fid and not exists (select 1 from jsonb_array_elements(coalesce(f->'options','[]'::jsonb)) x where x->>'id' = op->'o'->>'id')
                  then jsonb_set(f, '{options}', coalesce(f->'options','[]'::jsonb) || jsonb_build_array(op->'o'))
                  else f end
             order by ord)
      into new_fields
      from jsonb_array_elements(r.payload->'strategy'->'fields') with ordinality as t(f, ord);
    r.payload := jsonb_set(r.payload, '{strategy,fields}', new_fields);
  else
    raise exception 'bad-op';
  end if;

  newseq := r.edit_seq + 1;
  -- keep only edits the owner hasn't merged yet (max 300)
  select coalesce(jsonb_agg(e order by (e->>'seq')::int), '[]'::jsonb) into new_log
    from (
      select e from jsonb_array_elements(r.edits || jsonb_build_array(op || jsonb_build_object('seq', newseq, 't', now())) ) e
      where (e->>'seq')::int > r.edits_applied
      order by (e->>'seq')::int desc limit 300
    ) s;

  update public.strategy_shares
     set payload = r.payload, edits = new_log, edit_seq = newseq, updated_at = now()
   where id = share_id;
  return newseq;
end;
$$;
grant execute on function public.edit_strategy_share(text, jsonb) to anon, authenticated;
