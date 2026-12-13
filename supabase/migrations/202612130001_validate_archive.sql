begin;
-- Enforce new writes without rewriting legacy records.
alter table public.anime add constraint anime_fields check (
 deleted_at is not null or (length(trim(title)) > 0 and sort_order between 0 and 8
 and card_image_url ~ '^(https://[^/[:space:]]+|/[^/])'
 and (detail_image_url='' or detail_image_url ~ '^(https://[^/[:space:]]+|/[^/])'))
) not valid;
alter table public.collections add constraint collection_fields check (
 deleted_at is not null or (length(trim(title)) > 0 and sort_order between 0 and 8
 and (cover_image_url='' or cover_image_url ~ '^(https://[^/[:space:]]+|/[^/])'))
) not valid;
alter table public.site_settings add constraint site_fields check (
 length(trim(home_title))>0 and length(trim(about_title))>0
) not valid;
commit;
