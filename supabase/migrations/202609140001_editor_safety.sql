-- Additive migration. Export the affected tables and run scripts/audit-content.sql first.
-- Existing published records and their positions are not rewritten.
begin;

grant select on public.content_admins to authenticated;
alter table public.anime add column if not exists revision integer not null default 1;
alter table public.collections add column if not exists revision integer not null default 1;
alter table public.site_settings add column if not exists revision integer not null default 1;
alter table public.anime add column if not exists deleted_at timestamptz;
alter table public.collections add column if not exists deleted_at timestamptz;
alter table public.anime alter column is_published set default false;
alter table public.collections alter column is_published set default false;

-- Global tokens do not reset after publish/discard (avoids stale-tab ABA writes).
create sequence public.editor_draft_revision_seq as integer;
grant usage on sequence public.editor_draft_revision_seq to authenticated;
create table public.editor_drafts (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entity text not null check (entity in ('anime', 'collections', 'site_settings')),
  entity_id text not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  base_revision integer not null,
  revision integer not null default nextval('public.editor_draft_revision_seq'),
  updated_at timestamptz not null default now(),
  primary key(user_id, entity, entity_id)
);
create table public.content_revisions (
  id bigint generated always as identity primary key,
  entity text not null,
  entity_id text not null,
  payload jsonb not null,
  saved_at timestamptz not null default now(),
  saved_by uuid default auth.uid()
);
alter table public.editor_drafts enable row level security;
alter table public.content_revisions enable row level security;
grant select, insert, update, delete on public.editor_drafts to authenticated;
grant select on public.content_revisions to authenticated;
create policy "Own editor drafts" on public.editor_drafts for all to authenticated
  using (user_id = auth.uid() and public.is_content_admin())
  with check (user_id = auth.uid() and public.is_content_admin());
create policy "Editors read history" on public.content_revisions for select to authenticated
  using (public.is_content_admin());

create function public.capture_content_revision() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.content_revisions(entity, entity_id, payload)
  values (tg_table_name, old.id::text, to_jsonb(old));
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function public.capture_content_revision() from public, anon, authenticated;
create trigger capture_anime_revision before update on public.anime
  for each row execute function public.capture_content_revision();
create trigger capture_collection_revision before update on public.collections
  for each row execute function public.capture_content_revision();
create trigger capture_settings_revision before update on public.site_settings
  for each row execute function public.capture_content_revision();

drop policy "Public can read published anime" on public.anime;
drop policy "Public can read published collections" on public.collections;
create policy "Public can read published collections" on public.collections for select to anon, authenticated
using (public.is_content_admin() or (is_published and deleted_at is null));
create policy "Public can read published anime" on public.anime for select to anon, authenticated
using (public.is_content_admin() or (is_published and deleted_at is null and exists (
  select 1 from public.collections c where c.id = collection_id and c.is_published and c.deleted_at is null
)));
-- Trash is recoverable. Ordinary editor clients must not permanently delete records.
revoke delete on public.anime, public.collections from authenticated;

-- A draft update uses compare-and-swap, so another tab cannot silently overwrite it.
create function public.save_editor_draft(p_entity text, p_entity_id text, p_payload jsonb,
  p_base_revision integer, p_expected_revision integer) returns integer
language plpgsql security invoker set search_path = '' as $$
declare next_revision integer;
begin
  if not public.is_content_admin() then raise exception 'Editor access required'; end if;
  if p_expected_revision = 0 then
    insert into public.editor_drafts(entity,entity_id,payload,base_revision)
    values(p_entity,p_entity_id,p_payload,p_base_revision) returning revision into next_revision;
  else
    update public.editor_drafts set payload=p_payload, base_revision=p_base_revision,
      revision=nextval('public.editor_draft_revision_seq'), updated_at=now()
    where user_id=auth.uid() and entity=p_entity and entity_id=p_entity_id and revision=p_expected_revision
    returning revision into next_revision;
    if next_revision is null then raise exception 'Draft changed in another tab. Reload before saving.'; end if;
  end if;
  return next_revision;
end;
$$;

-- Publishing is a single transaction. Only allowlisted content columns are writable.
create function public.publish_editor_draft(p_entity text, p_entity_id text, p_expected_revision integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare d public.editor_drafts; current_revision integer; allowed text[];
  cols text; vals text; updates text; body jsonb; result jsonb;
begin
  if not public.is_content_admin() then raise exception 'Editor access required'; end if;
  select * into d from public.editor_drafts where user_id=auth.uid() and entity=p_entity
    and entity_id=p_entity_id for update;
  if not found or d.revision <> p_expected_revision then raise exception 'Draft changed. Reload before publishing.'; end if;
  case p_entity
    when 'anime' then allowed := array['collection_id','slug','title','card_image_url','detail_image_url','synopsis','editor_note','streaming_providers','sort_order','is_published','artwork_locked','focal_x','focal_y'];
    when 'collections' then allowed := array['slug','title','eyebrow','description','cover_image_url','sort_order','is_published'];
    when 'site_settings' then allowed := array['home_title','archive_label','about_title','about_body','footer_text'];
    else raise exception 'Unknown content type';
  end case;
  execute format('select revision from public.%I where id::text=$1 for update',p_entity)
    into current_revision using p_entity_id;
  if coalesce(current_revision,0) <> d.base_revision then raise exception 'Published content changed. Reload and review your draft.'; end if;
  if p_entity <> 'site_settings' then
    execute format('select to_jsonb(t) from public.%I t where id::text=$1',p_entity) into result using p_entity_id;
    if result->>'deleted_at' is not null then raise exception 'Restore this record from Trash before publishing.'; end if;
  end if;
  body := d.payload || jsonb_build_object('id',p_entity_id);
  select string_agg(format('%I',key),','), string_agg(format('r.%I',key),','),
    string_agg(format('%I=r.%I',key,key),',') into cols,vals,updates
    from jsonb_object_keys(d.payload) key where key=any(allowed);
  if cols is null then raise exception 'Empty draft'; end if;
  if current_revision is null then
    execute format('insert into public.%I(id,%s) select r.id,%s from jsonb_populate_record(null::public.%I,$1) r returning to_jsonb(%I.*)',p_entity,cols,vals,p_entity,p_entity) into result using body;
  else
    execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I,$1) r where t.id=r.id returning to_jsonb(t.*)',p_entity,updates,p_entity) into result using body;
  end if;
  delete from public.editor_drafts where user_id=auth.uid() and entity=p_entity and entity_id=p_entity_id;
  return result;
end;
$$;
revoke all on function public.save_editor_draft(text,text,jsonb,integer,integer) from public, anon;
revoke all on function public.publish_editor_draft(text,text,integer) from public, anon;
grant execute on function public.save_editor_draft(text,text,jsonb,integer,integer) to authenticated;
grant execute on function public.publish_editor_draft(text,text,integer) to authenticated;
commit;
