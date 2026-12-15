import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('editor migration: authorization, draft CAS, publishing, history and parent visibility', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;
      create table storage.buckets(id text primary key,name text,public boolean);
      create table storage.objects(id uuid,bucket_id text); alter table storage.objects enable row level security;`);
    let base = await readFile(new URL('../supabase/migrations/202609080001_content_cms.sql',import.meta.url),'utf8');
    base=base.replace('create extension if not exists pgcrypto;','');
    await db.exec(base);
    await db.exec(await readFile(new URL('../supabase/migrations/202609100002_artwork_selection.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/202609140001_editor_safety.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/202612130001_validate_archive.sql',import.meta.url),'utf8'));
    await assert.rejects(db.exec("update public.anime set title=' ' where slug='hyouka'"),/anime_fields/);
    await assert.rejects(db.exec("update public.collections set sort_order=-1 where slug='favorites'"),/collection_fields/);
    await assert.rejects(db.exec("update public.site_settings set home_title=''"),/site_fields/);
    const publish=async(entity,id)=>{
      const row=(await db.query('select revision from public.editor_drafts where entity=$1 and entity_id=$2',[entity,id])).rows[0];
      return db.query('select public.publish_editor_draft($1,$2,$3)',[entity,id,row.revision]);
    };
    const admin='00000000-0000-0000-0000-000000000001';
    await db.exec(`insert into auth.users values('${admin}'); insert into public.content_admins(user_id) values('${admin}');
      select set_config('request.jwt.claim.sub','${admin}',false); set role authenticated;`);
    const [{id,title,revision}]= (await db.query("select id,title,revision from public.anime where slug='hyouka'")).rows;
    const draft = await db.query("select public.save_editor_draft('anime',$1,$2,1,0) as rev",[id,{title:'Draft Hyouka'}]);
    assert.equal(draft.rows[0].rev,1);
    assert.equal((await db.query('select title from public.anime where id=$1',[id])).rows[0].title,title);
    await assert.rejects(db.query("select public.save_editor_draft('anime',$1,$2,1,7)",[id,{title:'Stale'}]),/another tab/);
    await publish('anime',id);
    assert.equal((await db.query('select title,revision from public.anime where id=$1',[id])).rows[0].revision,revision+1);
    assert.equal((await db.query('select * from public.content_revisions')).rows.length,1);
    // A stale base version cannot publish; the draft remains recoverable.
    await db.query("select public.save_editor_draft('anime',$1,$2,1,0)",[id,{title:'Outdated'}]);
    await assert.rejects(publish('anime',id),/Published content changed/);
    assert.equal((await db.query('select * from public.editor_drafts')).rows.length,1);
    await db.query('delete from public.editor_drafts where entity_id=$1',[id]);
    // New records retain unpublished defaults and ignore privileged payload fields.
    const main = (await db.query("select * from public.collections where slug='favorites'")).rows[0];
    const description = "An updated introduction";
    await db.query("select public.save_editor_draft('collections',$1,$2,$3,0)",[main.id,{description},main.revision]);
    assert.equal((await db.query("select description from public.collections where slug='favorites'")).rows[0].description,main.description);
    const updated = (await publish('collections',main.id)).rows[0].publish_editor_draft;
    assert.equal(updated.description,description);
    for(const field of ['slug','sort_order','is_published','title','cover_image_url']) assert.equal(updated[field],main[field]);
    const collectionId=(await db.query("select id from public.collections where slug='drama'")).rows[0].id;
    const fresh='00000000-0000-0000-0000-000000000010';
    await db.query("select public.save_editor_draft('anime',$1,$2,0,0)",[fresh,{collection_id:collectionId,slug:'test-draft',title:'New draft',card_image_url:'/anime/hyouka.jpg',detail_image_url:'/anime/hyouka.jpg',sort_order:8,revision:999,deleted_at:'2020-01-01'}]);
    await publish('anime',fresh);
    const created=(await db.query('select is_published,revision,deleted_at from public.anime where id=$1',[fresh])).rows[0];
    assert.deepEqual(created,{is_published:false,revision:1,deleted_at:null});
    // Trash is hidden, recoverable, and cannot be republished by an old draft.
    await db.query('update public.anime set deleted_at=now(),is_published=false where id=$1',[fresh]);
    await db.query("select public.save_editor_draft('anime',$1,$2,2,0)",[fresh,{title:'Trashed draft'}]);
    await assert.rejects(publish('anime',fresh),/Restore this record/);
    await db.query('update public.anime set deleted_at=null where id=$1',[fresh]);
    assert.equal((await db.query('select revision from public.anime where id=$1',[fresh])).rows[0].revision,3);
    // Settings use the boolean singleton ID, not UUID casting.
    await db.query("select public.save_editor_draft('site_settings','true',$1,1,0)",[{home_title:'Draft home'}]);
    await publish('site_settings','true');
    assert.equal((await db.query('select home_title from public.site_settings')).rows[0].home_title,'Draft home');
    await assert.rejects(db.query('delete from public.anime where id=$1',[id]),/permission denied/);
    await db.query("select public.save_editor_draft('collections',$1,$2,1,0)",[collectionId,{title:'Updated shelf'}]);
    const published=(await publish('collections',collectionId)).rows[0].publish_editor_draft;
    assert.equal(published.id,collectionId);
    assert.equal(published.revision,2);
    await db.exec("reset role; select set_config('request.jwt.claim.sub','',false); set role anon;");
    assert.equal((await db.query("select title from public.collections where id=$1",[collectionId])).rows[0].title,'Updated shelf');
    assert.equal((await db.query("select title from public.anime where id=$1",[id])).rows[0].title,'Draft Hyouka');
    assert.equal((await db.query("select home_title from public.site_settings")).rows[0].home_title,'Draft home');
    assert.equal((await db.query("select id from public.anime where id=$1",[fresh])).rows.length,0);
    // Being signed in does not itself grant editorial privileges.
    await db.exec("reset role; insert into auth.users values('00000000-0000-0000-0000-000000000002'); select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false); set role authenticated;");
    assert.equal((await db.query('select * from public.editor_drafts')).rows.length,0);
    assert.equal((await db.query('select * from public.content_revisions')).rows.length,0);
    await assert.rejects(db.query("select public.save_editor_draft('anime',$1,$2,1,0)",[id,{title:'Not an editor'}]),/Editor access required/);
    await db.exec("reset role; update public.collections set is_published=false where slug='favorites'; select set_config('request.jwt.claim.sub','',false); set role anon;");
    assert.equal((await db.query("select id from public.anime where slug='hyouka'")).rows.length,0);
    await assert.rejects(db.query('select * from public.editor_drafts'),/permission denied/);
    await assert.rejects(db.query("select public.publish_editor_draft('anime',$1,1)",[id]),/permission denied/);
  } finally { await db.close(); }
});
