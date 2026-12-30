import { test } from 'node:test';
import assert from 'node:assert/strict';
import {createArchive} from '../scripts/studio/database.mjs';

test('editor migration: authorization, draft CAS, publishing, history and parent visibility', async () => {
  const db = await createArchive();
  try {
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
    const collectionId=(await db.query("select id from public.collections where slug='music'")).rows[0].id;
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
    assert.equal((await db.query("update public.anime set title='Denied' where slug='hyouka' returning id")).rows.length,0);
    await assert.rejects(db.query('insert into public.content_admins(user_id) values(auth.uid())'), /permission denied/);
    await assert.rejects(db.query("select public.publish_editor_draft('anime',$1,1)",[id]), /Editor access required/);
    await assert.rejects(db.query("select public.save_editor_draft('anime',$1,$2,1,0)",[id,{title:'Not an editor'}]),/Editor access required/);
    await db.exec("reset role; update public.collections set is_published=false where slug='favorites'; select set_config('request.jwt.claim.sub','',false); set role anon;");
    assert.equal((await db.query("select id from public.anime where slug='hyouka'")).rows.length,0);
    await assert.rejects(db.query('select * from public.editor_drafts'),/permission denied/);
    await assert.rejects(db.query("select public.publish_editor_draft('anime',$1,1)",[id]),/permission denied/);
  } finally { await db.close(); }
});

test('slot ownership survives stale tabs, unpublishing and Trash restore', async t => {
  const db = await createArchive();
  t.after(()=>db.close());
  const uid = '00000000-0000-0000-0000-000000000003';
  await db.exec(`insert into auth.users values('${uid}'); insert into content_admins(user_id) values('${uid}');
    select set_config('request.jwt.claim.sub','${uid}',false); set role authenticated;`);
  const query = async (sql,params=[]) => (await db.query(sql,params)).rows;
  const [{id:shelf}] = await query("select id from collections where slug='music'");
  const ids = ['00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000022'];
  const publish = id => query("select publish_editor_draft('anime',$1,revision) from editor_drafts where entity_id=$1",[id]);
  for (const id of ids) {
    await query("select save_editor_draft('anime',$1,$2,0,0)", [id,{
      collection_id:shelf,slug:'draft-'+id.slice(-2),title:'Test',card_image_url:'/anime/hyouka.jpg',
      detail_image_url:'/anime/hyouka.jpg',sort_order:7,is_published:true
    }]);
  }
  await publish(ids[0]);
  await assert.rejects(publish(ids[1]),/anime_active_slot_unique/);
  await query('update anime set is_published=false where id=$1',[ids[0]]);
  await assert.rejects(publish(ids[1]),/anime_active_slot_unique/);
  await query('update anime set deleted_at=now() where id=$1',[ids[0]]);
  assert.equal((await publish(ids[1])).length,1,'failed publish retains draft');
  await assert.rejects(query('update anime set deleted_at=null where id=$1',[ids[0]]),/anime_active_slot_unique/);
  await query('update anime set deleted_at=null,sort_order=6 where id=$1',[ids[0]]);
  await assert.rejects(query('update anime set sort_order=9 where id=$1',[ids[0]]),/anime_fields/);
  await query("update collections set sort_order=9 where slug='music'");
  await assert.rejects(query("update collections set sort_order=9 where slug='drama'"),/collection_active_slot_unique/);
  for (const pos of [0,10]) await assert.rejects(query("update collections set sort_order=$1 where slug='music'",[pos]),/collection_fields/);
  await assert.rejects(query("update collections set sort_order=5 where slug='favorites'"),/collection_fields/);
});

test('rearranging a full shelf is all or nothing, and keeps saved drafts publishable', async t => {
  const db = await createArchive();
  t.after(()=>db.close());
  const uid = '00000000-0000-0000-0000-000000000004';
  await db.exec(`insert into auth.users values('${uid}'); insert into content_admins(user_id) values('${uid}');
    select set_config('request.jwt.claim.sub','${uid}',false); set role authenticated;`);
  const query = async (sql,params=[]) => (await db.query(sql,params)).rows;
  const [{id:shelf}] = await query("select id from collections where slug='favorites'");
  const shows = () => query('select id,slug,revision,sort_order from anime where collection_id=$1 order by sort_order',[shelf]);
  const arrange = (moves, collection=shelf) => query('select arrange_shelf($1,$2)',[collection,JSON.stringify(moves)]);
  const before = await shows();
  assert.equal(before.length,9);
  const [first,second,third] = before;
  const move = (show,spot,revision=show.revision) => ({id:show.id,revision,spot});

  await query("select save_editor_draft('anime',$1,$2,$3,0)",[first.id,{title:'Edited',collection_id:shelf,sort_order:0},first.revision]);
  await arrange([move(first,1),move(second,2),move(third,0)]);
  const after = await shows();
  assert.deepEqual(after.slice(0,3).map(show=>show.id),[third.id,first.id,second.id]);
  assert.deepEqual(after.slice(3),before.slice(3),'the other shows are untouched');
  assert.equal((await query('select * from content_revisions')).length,3,'one history entry for each move');

  // The draft follows its show, so publishing it neither fails nor undoes the move.
  const [draft] = await query("select * from editor_drafts where entity_id=$1",[first.id]);
  assert.equal(draft.payload.sort_order,1);
  await query("select publish_editor_draft('anime',$1,$2)",[first.id,draft.revision]);
  const [published] = await query('select title,sort_order from anime where id=$1',[first.id]);
  assert.deepEqual(published,{title:'Edited',sort_order:1});

  const saved = await shows();
  const [a,b] = saved;
  await assert.rejects(arrange([move(a,1),move(b,0,b.revision-1)]),/changed in another tab/);
  await assert.rejects(arrange([move(a,1)]),/anime_active_slot_unique/);
  await assert.rejects(arrange([move(a,9)]),/anime_fields/);
  const [{id:other}] = await query("select id from collections where slug='drama'");
  await assert.rejects(arrange([move(a,1),move(b,0)],other),/changed in another tab/);
  assert.deepEqual(await shows(),saved,'a failed move changes nothing');

  await db.exec("reset role; insert into auth.users values('00000000-0000-0000-0000-000000000005'); select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false); set role authenticated;");
  await assert.rejects(arrange([move(a,1),move(b,0)]),/Editor access required/);
  await db.exec('reset role; set role anon;');
  await assert.rejects(arrange([move(a,1),move(b,0)]),/permission denied/);
});
