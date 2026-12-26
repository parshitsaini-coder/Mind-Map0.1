-- Editable live links. Run once in Supabase → SQL Editor (safe to re-run).
-- Needs the live_shares table from SUPABASE_SETUP.md section 3c.

alter table public.live_shares add column if not exists permissions jsonb not null default '{}';
alter table public.live_shares add column if not exists guest_ops jsonb not null default '[]';
alter table public.live_shares add column if not exists guest_seq bigint not null default 0;

drop function if exists public.get_live_share(text);
create function public.get_live_share(share_id text)
returns table (
  nodes jsonb, edges jsonb, checklists jsonb, trades jsonb, validation_rules jsonb,
  theme_name text, expires_at timestamptz, ended_at timestamptz, permissions jsonb
)
language sql security definer set search_path = public
as $$
  select nodes, edges, checklists, trades, validation_rules, theme_name, expires_at, ended_at, permissions
  from public.live_shares where id = share_id;
$$;
grant execute on function public.get_live_share(text) to anon, authenticated;

-- Keeps only the node fields a guest may write, given the link's permissions.
-- Anything else (notes, attachments, images, linked trades, locks…) is dropped.
create or replace function public.live_share_clean(patch jsonb, can_text boolean, can_style boolean)
returns jsonb language sql immutable
as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(patch) = 'object' then patch else '{}'::jsonb end)
  where length(value::text) <= 1000 and (
    (can_text and (
         (key = 'label' and jsonb_typeof(value) = 'string')
      or (key = 'date' and (value = 'null' or value #>> '{}' ~ '^\d{4}-\d{2}-\d{2}$'))
      or (key = 'task' and jsonb_typeof(value) in ('object', 'null'))
    )) or
    (can_style and (
         (key = 'shape' and value #>> '{}' in ('rectangle','oval','cloud','hexagon','no-border'))
      -- colours end up in CSS, so no url() or other functions
      or (key in ('color','textColor') and value #>> '{}' ~ '^(#[0-9a-fA-F]{3,8}|var\(--color-[a-z-]+\))$')
      or (key in ('bold','italic','underline') and jsonb_typeof(value) = 'boolean')
      or (key in ('fontSize','sizeScale') and jsonb_typeof(value) = 'number')
      or (key = 'fontFamily' and value #>> '{}' ~ '^[a-z-]{1,20}$')
      or (key in ('customBg','bgSize','glowColor','customBorder','animationClass') and value = 'null')
    ))
  );
$$;

-- The only way a visitor can write. Each change is checked here, so hiding a
-- button in the browser is never the thing that protects the map.
create or replace function public.apply_live_share_edit(share_id text, ops jsonb, guest_name text default 'Guest')
returns table (nodes jsonb, edges jsonb, permissions jsonb)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  s public.live_shares%rowtype;
  op jsonb; n jsonb; e jsonb; clean jsonb; applied jsonb;
  v_nodes jsonb; v_edges jsonb; v_log jsonb; v_seq bigint;
  p_add boolean; p_del boolean; p_text boolean; p_style boolean; p_move boolean; p_link boolean;
  nid text; who text := left(coalesce(nullif(trim(guest_name), ''), 'Guest'), 40);
  fresh text[] := '{}';  -- nodes added in this call
  id_re constant text := '^[A-Za-z0-9_.-]{1,120}$';
begin
  if jsonb_typeof(ops) is distinct from 'array' or jsonb_array_length(ops) > 300
     or length(ops::text) > 300000 then
    raise exception 'bad request';
  end if;

  select * into s from public.live_shares where id = share_id for update;
  if not found or s.ended_at is not null or (s.expires_at is not null and s.expires_at < now())
     or coalesce(s.permissions->>'edit', 'false') <> 'true' then
    raise exception 'editing is not allowed on this link';
  end if;

  p_add := s.permissions->>'add' = 'true';     p_del := s.permissions->>'delete' = 'true';
  p_text := s.permissions->>'text' = 'true';   p_style := s.permissions->>'style' = 'true';
  p_move := s.permissions->>'move' = 'true';   p_link := s.permissions->>'connect' = 'true';
  v_nodes := s.nodes; v_edges := s.edges; v_log := s.guest_ops; v_seq := s.guest_seq;

  for op in select value from jsonb_array_elements(ops) loop
    applied := null;
    nid := op->>'id';
    n := (select value from jsonb_array_elements(v_nodes) where value->>'id' = nid limit 1);

    if op->>'t' = 'addNode' and coalesce(p_add, false) then
      nid := op->'node'->>'id';
      if nid ~ id_re and jsonb_array_length(v_nodes) < 2000
         and not exists (select 1 from jsonb_array_elements(v_nodes) where value->>'id' = nid)
         and jsonb_typeof(op->'node'->'position'->'x') = 'number'
         and jsonb_typeof(op->'node'->'position'->'y') = 'number' then
        n := jsonb_build_object('id', nid, 'type', 'mindNode',
          'position', jsonb_build_object('x', op->'node'->'position'->'x', 'y', op->'node'->'position'->'y'),
          'data', jsonb_build_object('label', 'New Node', 'shape', 'rectangle', 'color', '#e8eddf')
                  || public.live_share_clean(op->'node'->'data', true, true));
        v_nodes := v_nodes || jsonb_build_array(n);
        fresh := fresh || nid;
        applied := jsonb_build_object('t', 'addNode', 'node', n);
      end if;

    elsif op->>'t' = 'delNode' and coalesce(p_del, false) then
      if n is not null and coalesce(n->'data'->>'isRoot', 'false') <> 'true'
         and coalesce(n->'data'->>'locked', 'false') <> 'true' then
        v_nodes := coalesce((select jsonb_agg(value order by ord) from jsonb_array_elements(v_nodes)
                    with ordinality t(value, ord) where value->>'id' <> nid), '[]');
        v_edges := coalesce((select jsonb_agg(value order by ord) from jsonb_array_elements(v_edges)
                    with ordinality t(value, ord) where value->>'source' <> nid and value->>'target' <> nid), '[]');
        applied := jsonb_build_object('t', 'delNode', 'id', nid);
      end if;

    elsif op->>'t' = 'data' then
      clean := public.live_share_clean(op->'patch', coalesce(p_text, false), coalesce(p_style, false));
      if n is not null and coalesce(n->'data'->>'locked', 'false') <> 'true' and clean <> '{}' then
        v_nodes := (select jsonb_agg(case when value->>'id' = nid
                      then jsonb_set(value, '{data}', coalesce(value->'data', '{}') || clean) else value end order by ord)
                    from jsonb_array_elements(v_nodes) with ordinality t(value, ord));
        applied := jsonb_build_object('t', 'data', 'id', nid, 'patch', clean);
      end if;

    elsif op->>'t' = 'move' and coalesce(p_move, false) then
      if n is not null and coalesce(n->'data'->>'locked', 'false') <> 'true'
         and jsonb_typeof(op->'position'->'x') = 'number' and jsonb_typeof(op->'position'->'y') = 'number' then
        clean := jsonb_build_object('x', op->'position'->'x', 'y', op->'position'->'y');
        v_nodes := (select jsonb_agg(case when value->>'id' = nid
                      then jsonb_set(value, '{position}', clean) else value end order by ord)
                    from jsonb_array_elements(v_nodes) with ordinality t(value, ord));
        applied := jsonb_build_object('t', 'move', 'id', nid, 'position', clean);
      end if;

    elsif op->>'t' = 'addEdge' then
      e := op->'edge';
      -- "add" covers the line to a node you just added; "connect" covers the rest
      if (coalesce(p_link, false) or (coalesce(p_add, false) and e->>'target' = any(fresh)))
         and e->>'id' ~ id_re and jsonb_array_length(v_edges) < 4000 and e->>'source' <> e->>'target'
         and not exists (select 1 from jsonb_array_elements(v_edges) where value->>'id' = e->>'id')
         and exists (select 1 from jsonb_array_elements(v_nodes) where value->>'id' = e->>'source')
         and exists (select 1 from jsonb_array_elements(v_nodes) where value->>'id' = e->>'target') then
        e := jsonb_strip_nulls(jsonb_build_object('id', e->>'id', 'source', e->>'source', 'target', e->>'target',
          'type', 'mindEdge', 'animated', true,
          'sourceHandle', case when e->>'sourceHandle' = 'bottom' then 'bottom' end,
          'targetHandle', case when e->>'targetHandle' = 'top' then 'top' end));
        v_edges := v_edges || jsonb_build_array(e);
        applied := jsonb_build_object('t', 'addEdge', 'edge', e);
      end if;

    elsif op->>'t' = 'delEdge' and coalesce(p_link, false) then
      if exists (select 1 from jsonb_array_elements(v_edges) where value->>'id' = nid) then
        v_edges := coalesce((select jsonb_agg(value order by ord) from jsonb_array_elements(v_edges)
                    with ordinality t(value, ord) where value->>'id' <> nid), '[]');
        applied := jsonb_build_object('t', 'delEdge', 'id', nid);
      end if;
    end if;

    if applied is not null then
      if jsonb_array_length(v_log) >= 3000 then
        raise exception 'too many unsynced edits, ask the owner to open the map';
      end if;
      v_seq := v_seq + 1;
      v_log := v_log || jsonb_build_array(applied || jsonb_build_object('seq', v_seq, 'by', who));
    end if;
  end loop;

  update public.live_shares l
     set nodes = v_nodes, edges = v_edges, guest_ops = v_log, guest_seq = v_seq, updated_at = now()
   where l.id = share_id;

  return query select v_nodes, v_edges, s.permissions;
end;
$$;
revoke all on function public.apply_live_share_edit(text, jsonb, text) from public;
grant execute on function public.apply_live_share_edit(text, jsonb, text) to anon, authenticated;
