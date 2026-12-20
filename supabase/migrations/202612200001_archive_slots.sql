-- Run scripts/audit-content.sql first. Never silently move an existing title.
begin;
alter table public.collections drop constraint collection_fields;
alter table public.collections add constraint collection_fields check (
  deleted_at is not null or (
    length(trim(title)) > 0
    and ((slug='favorites' and sort_order=0)
      or (slug<>'favorites' and sort_order between 1 and 9))
    and (cover_image_url='' or cover_image_url ~ '^(https://[^/[:space:]]+|/[^/])')
  )
) not valid;

-- Hidden entries keep their place. Trash releases it until restore.
create unique index anime_active_slot_unique
  on public.anime (collection_id,sort_order) where deleted_at is null;
create unique index collection_active_slot_unique
  on public.collections (sort_order) where deleted_at is null;
commit;
