-- Lets Studio rearrange a full shelf. Run it once in the Supabase SQL editor.
-- No show is moved or changed by this migration itself.
begin;

-- The old index checked spots row by row, so two shows could never trade places.
-- This keeps the same rule, one show per spot, and checks it once the whole move is done.
drop index if exists public.anime_active_slot_unique;
alter table public.anime add constraint anime_active_slot_unique
  exclude using btree (collection_id with =, sort_order with =) where (deleted_at is null)
  deferrable initially immediate;

-- p_moves lists only the shows that move: [{"id": "...", "revision": 3, "spot": 0}].
-- Every move is saved, or none are.
create function public.arrange_shelf(p_collection_id uuid, p_moves jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare unchanged integer;
begin
  if not public.is_content_admin() then raise exception 'Editor access required'; end if;
  -- Lock the shows, and stop if another tab has edited, moved or trashed one of them.
  select count(*) into unchanged from (
    select a.id from public.anime a
    join jsonb_to_recordset(p_moves) as m(id uuid, revision integer) on m.id = a.id and m.revision = a.revision
    where a.collection_id = p_collection_id and a.deleted_at is null
    for update of a
  ) locked;
  if unchanged <> jsonb_array_length(p_moves) then
    raise exception 'This shelf changed in another tab. Refresh and try again.';
  end if;
  with moves as (
    select * from jsonb_to_recordset(p_moves) as m(id uuid, revision integer, spot integer)
  ), arranged as (
    update public.anime a set sort_order = m.spot from moves m where a.id = m.id
    returning a.id, a.revision, a.sort_order
  )
  -- Moving a show must not make its saved draft look out of date.
  update public.editor_drafts d set base_revision = a.revision,
    revision = nextval('public.editor_draft_revision_seq'),
    payload = case when d.payload->>'collection_id' = p_collection_id::text
      then d.payload || jsonb_build_object('sort_order', a.sort_order) else d.payload end
  from arranged a join moves m on m.id = a.id
  where d.user_id = auth.uid() and d.entity = 'anime' and d.entity_id = a.id::text
    and d.base_revision = m.revision;
end;
$$;
revoke all on function public.arrange_shelf(uuid,jsonb) from public, anon;
grant execute on function public.arrange_shelf(uuid,jsonb) to authenticated;
commit;
