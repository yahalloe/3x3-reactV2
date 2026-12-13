-- Read-only preflight. Export these results privately before applying migrations.
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies where schemaname='public' order by tablename, policyname;
select table_name, grantee, privilege_type from information_schema.role_table_grants
where table_schema='public' and grantee in ('anon','authenticated') order by table_name,grantee;
select collection_id, sort_order, count(*) as count, array_agg(title order by id) as titles
from public.anime group by collection_id,sort_order having count(*)>1 or sort_order not between 0 and 8;
select c.slug, count(a.id) as entries from public.collections c
left join public.anime a on a.collection_id=c.id group by c.slug;
select jsonb_build_object('settings',(select jsonb_agg(t) from public.site_settings t),
  'collections',(select jsonb_agg(t) from public.collections t),
  'anime',(select jsonb_agg(t) from public.anime t)) as content_backup;
