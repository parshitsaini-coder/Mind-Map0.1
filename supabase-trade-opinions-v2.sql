-- Public Opinion links v2: replies + emoji reactions on comments.
-- Run ONCE in the Supabase SQL editor, AFTER supabase-trade-opinions.sql. Safe to re-run.
-- Until it is run, the link keeps working exactly as before (no Reply / reaction buttons work).

alter table public.trade_comments
  add column if not exists parent_id uuid references public.trade_comments(id) on delete cascade;

create table if not exists public.trade_comment_reactions (
  comment_id uuid not null references public.trade_comments(id) on delete cascade,
  author_token text not null,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (comment_id, author_token, emoji)
);
alter table public.trade_comment_reactions enable row level security;   -- no policies: only the functions below touch it

-- Return type changed (parent_id, reactions) -> drop the old versions first.
drop function if exists public.get_trade_comments(text, text);
drop function if exists public.add_trade_comment(text, text, text, text, text);

create or replace function public.get_trade_comments(p_share_id text, p_token text default '')
returns table (id uuid, trade_id text, author_name text, body text, created_at timestamptz, can_delete boolean,
               parent_id uuid, reactions jsonb)
language sql
security definer
set search_path = public
as $$
  select c.id, c.trade_id, c.author_name, c.body, c.created_at,
         (c.author_token = coalesce(p_token, '') and coalesce(p_token, '') <> '')
           or exists (select 1 from public.trade_shares s2 where s2.id = c.share_id and s2.user_id = auth.uid()),
         c.parent_id,
         coalesce((
           select jsonb_object_agg(r.emoji, jsonb_build_object('n', r.n, 'mine', r.mine))
           from (
             select emoji, count(*)::int as n,
                    bool_or(author_token = coalesce(p_token, '') and coalesce(p_token, '') <> '') as mine
             from public.trade_comment_reactions where comment_id = c.id group by emoji
           ) r
         ), '{}'::jsonb)
  from public.trade_comments c
  join public.trade_shares s on s.id = c.share_id
  where c.share_id = p_share_id
    and s.ended_at is null
    and (s.expires_at is null or s.expires_at > now())
  order by c.created_at asc
  limit 2000;
$$;
grant execute on function public.get_trade_comments(text, text) to anon, authenticated;

create or replace function public.add_trade_comment(
  p_share_id text, p_trade_id text, p_name text, p_body text, p_token text, p_parent_id uuid default null
)
returns table (id uuid, trade_id text, author_name text, body text, created_at timestamptz, can_delete boolean,
               parent_id uuid, reactions jsonb)
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.trade_shares%rowtype;
  v_name text := btrim(coalesce(p_name, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_parent uuid := p_parent_id;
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

  if v_parent is not null then
    -- replies live one level deep: replying to a reply attaches to the same root comment
    select coalesce(pc.parent_id, pc.id) into v_parent
      from public.trade_comments pc
      where pc.id = p_parent_id and pc.share_id = p_share_id and pc.trade_id = p_trade_id;
    if v_parent is null then raise exception 'The comment you replied to is gone'; end if;
  end if;

  if (select count(*) from public.trade_comments c
        where c.author_token = p_token and c.created_at > now() - interval '1 minute') >= 8 then
    raise exception 'Too many comments — wait a minute';
  end if;
  if (select count(*) from public.trade_comments c
        where c.share_id = p_share_id and c.created_at > now() - interval '1 day') >= 300 then
    raise exception 'Comment limit reached for today';
  end if;

  return query
    insert into public.trade_comments as c (share_id, trade_id, author_name, body, author_token, parent_id)
    values (p_share_id, p_trade_id, v_name, v_body, p_token, v_parent)
    returning c.id, c.trade_id, c.author_name, c.body, c.created_at, true, c.parent_id, '{}'::jsonb;
end;
$$;
grant execute on function public.add_trade_comment(text, text, text, text, text, uuid) to anon, authenticated;

-- Toggle one emoji reaction (same emoji again removes it). Returns that comment's reactions.
create or replace function public.toggle_trade_reaction(p_comment_id uuid, p_emoji text, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.trade_shares%rowtype;
  c public.trade_comments%rowtype;
begin
  if p_emoji not in ('👍','❤️','🔥','😂','😮','🎯') then raise exception 'Emoji not allowed'; end if;
  if length(coalesce(p_token, '')) < 8 or length(p_token) > 80 then raise exception 'Bad token'; end if;
  select * into c from public.trade_comments where id = p_comment_id;
  if not found then raise exception 'Comment not found'; end if;
  select * into s from public.trade_shares where id = c.share_id;
  if s.ended_at is not null or (s.expires_at is not null and s.expires_at <= now()) then
    raise exception 'This link is not active';
  end if;
  if (select count(*) from public.trade_comment_reactions r
        where r.author_token = p_token and r.created_at > now() - interval '1 minute') >= 40 then
    raise exception 'Too many reactions — wait a minute';
  end if;

  if exists (select 1 from public.trade_comment_reactions where comment_id = p_comment_id and author_token = p_token and emoji = p_emoji) then
    delete from public.trade_comment_reactions where comment_id = p_comment_id and author_token = p_token and emoji = p_emoji;
  else
    insert into public.trade_comment_reactions (comment_id, author_token, emoji) values (p_comment_id, p_token, p_emoji);
  end if;

  return coalesce((
    select jsonb_object_agg(r.emoji, jsonb_build_object('n', r.n, 'mine', r.mine))
    from (
      select emoji, count(*)::int as n, bool_or(author_token = p_token) as mine
      from public.trade_comment_reactions where comment_id = p_comment_id group by emoji
    ) r
  ), '{}'::jsonb);
end;
$$;
grant execute on function public.toggle_trade_reaction(uuid, text, text) to anon, authenticated;
