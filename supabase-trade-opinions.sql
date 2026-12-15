-- Trade Journal "Public Opinion" links: viewer comments on each trade card.
-- Run ONCE in the Supabase SQL editor (after the trade_shares table from SUPABASE_SETUP.md 3c-1 exists).
--
-- Visitors need no login. Everything they do goes through the SECURITY DEFINER
-- functions below, so the anon key can never read/list/dump the table directly.
-- A comment is only accepted when the link is live (not ended / expired), the link
-- was created as a Public Opinion link (filters.opinion = true) and the trade
-- really is part of that link.

create table if not exists public.trade_comments (
  id uuid primary key default gen_random_uuid(),
  share_id text not null references public.trade_shares(id) on delete cascade,
  trade_id text not null,
  author_name text not null,
  body text not null,
  author_token text not null,          -- random id kept in the commenter's browser, lets them delete their own comment
  created_at timestamptz not null default now()
);

create index if not exists trade_comments_share_idx on public.trade_comments (share_id, trade_id, created_at);

alter table public.trade_comments enable row level security;

-- The link owner can read and remove every comment on their own links.
drop policy if exists "Owner reads comments on own shares" on public.trade_comments;
create policy "Owner reads comments on own shares"
  on public.trade_comments for select
  using (exists (select 1 from public.trade_shares s where s.id = share_id and s.user_id = auth.uid()));

drop policy if exists "Owner deletes comments on own shares" on public.trade_comments;
create policy "Owner deletes comments on own shares"
  on public.trade_comments for delete
  using (exists (select 1 from public.trade_shares s where s.id = share_id and s.user_id = auth.uid()));

-- Visitors: read all comments of a live link. `can_delete` is true for the commenter's own
-- comments (token matches) and for every comment when the caller is the link owner.
create or replace function public.get_trade_comments(p_share_id text, p_token text default '')
returns table (id uuid, trade_id text, author_name text, body text, created_at timestamptz, can_delete boolean)
language sql
security definer
set search_path = public
as $$
  select c.id, c.trade_id, c.author_name, c.body, c.created_at,
         (c.author_token = coalesce(p_token, '') and coalesce(p_token, '') <> '')
           or exists (select 1 from public.trade_shares s2 where s2.id = c.share_id and s2.user_id = auth.uid())
  from public.trade_comments c
  join public.trade_shares s on s.id = c.share_id
  where c.share_id = p_share_id
    and s.ended_at is null
    and (s.expires_at is null or s.expires_at > now())
  order by c.created_at asc
  limit 2000;
$$;

grant execute on function public.get_trade_comments(text, text) to anon, authenticated;

-- Visitors: add a comment.
create or replace function public.add_trade_comment(
  p_share_id text, p_trade_id text, p_name text, p_body text, p_token text
)
returns table (id uuid, trade_id text, author_name text, body text, created_at timestamptz, can_delete boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.trade_shares%rowtype;
  v_name text := btrim(coalesce(p_name, ''));
  v_body text := btrim(coalesce(p_body, ''));
begin
  if length(v_name) < 1 or length(v_name) > 40 then raise exception 'Name must be 1-40 characters'; end if;
  if length(v_body) < 1 or length(v_body) > 1000 then raise exception 'Comment must be 1-1000 characters'; end if;
  if length(coalesce(p_token, '')) < 8 or length(p_token) > 80 then raise exception 'Bad token'; end if;

  select * into s from public.trade_shares where trade_shares.id = p_share_id;
  if not found or s.ended_at is not null or (s.expires_at is not null and s.expires_at <= now()) then
    raise exception 'This link is not active';
  end if;
  if coalesce(s.filters ->> 'opinion', 'false') <> 'true' then
    raise exception 'Comments are not enabled on this link';
  end if;
  if not exists (select 1 from jsonb_array_elements(s.trades) t where t ->> 'id' = p_trade_id) then
    raise exception 'Trade not found on this link';
  end if;

  -- simple spam brake: 8 comments per minute per browser, 300 per link per day
  if (select count(*) from public.trade_comments c
        where c.author_token = p_token and c.created_at > now() - interval '1 minute') >= 8 then
    raise exception 'Too many comments — wait a minute';
  end if;
  if (select count(*) from public.trade_comments c
        where c.share_id = p_share_id and c.created_at > now() - interval '1 day') >= 300 then
    raise exception 'Comment limit reached for today';
  end if;

  return query
    insert into public.trade_comments as c (share_id, trade_id, author_name, body, author_token)
    values (p_share_id, p_trade_id, v_name, v_body, p_token)
    returning c.id, c.trade_id, c.author_name, c.body, c.created_at, true;
end;
$$;

grant execute on function public.add_trade_comment(text, text, text, text, text) to anon, authenticated;

-- Delete: the commenter (token) or the link owner.
create or replace function public.delete_trade_comment(p_comment_id uuid, p_token text default '')
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  delete from public.trade_comments c
  where c.id = p_comment_id
    and ( (coalesce(p_token, '') <> '' and c.author_token = p_token)
          or exists (select 1 from public.trade_shares s where s.id = c.share_id and s.user_id = auth.uid()) );
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

grant execute on function public.delete_trade_comment(uuid, text) to anon, authenticated;
