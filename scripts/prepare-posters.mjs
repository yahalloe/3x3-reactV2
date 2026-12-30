import { createPoster } from './variants.mjs';
const readJson = async file => JSON.parse(await readFile(file,'utf8'));
let settings = await readJson('scripts/settings.json');
let shelves = await readJson('scripts/shelves.json');
const existing = await readJson('src/lib/posters.json');
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { preferredCover, preferredPortrait } from '../src/lib/covers.ts';

async function publishedCatalog() {
  const { VITE_SUPABASE_URL: host, VITE_SUPABASE_PUBLISHABLE_KEY: key } = process.env;
  if (!host || !key) throw Error("Supply the project URL and publishable key to refresh the catalog");
  const settingsUrl = new URL('/rest/v1/site_settings', host);
  settingsUrl.search = new URLSearchParams({select:'home_title,archive_label,about_title,about_body,footer_text',id:'eq.true'});
  const site = await fetch(settingsUrl,{headers:{apikey:key},redirect:'error'});
  if (!site.ok) throw Error('Could not refresh public site settings');
  const [row] = await site.json();
  if (!row?.home_title) throw Error('Missing site settings');
  settings = {homeTitle:row.home_title, archiveLabel:row.archive_label, aboutTitle:row.about_title,
    aboutBody:row.about_body, footerText:row.footer_text==='© 2023–2026 · Made for the stories worth revisiting.' ? 'Yahallo © 2023–2026' : row.footer_text};
  const shelfUrl = new URL('/rest/v1/collections',host);
  shelfUrl.search = new URLSearchParams({select:'slug,title,description,eyebrow,cover_image_url,sort_order',is_published:'eq.true',deleted_at:'is.null',order:'sort_order.asc'});
  const result = await fetch(shelfUrl,{headers:{apikey:key},redirect:'error'});
  if (!result.ok) throw Error("Could not refresh public shelves");
  shelves = (await result.json()).map(row=>({slug:row.slug,title:row.title,description:row.description??'',eyebrow:row.eyebrow??'',coverImageUrl:row.cover_image_url??'',sortOrder:row.sort_order}));
  const url = new URL('/rest/v1/anime',host);
  url.searchParams.set('select','id,slug,title,card_image_url,detail_image_url,editor_note,streaming_providers,synopsis,sort_order,artwork_locked,focal_x,focal_y,collections!inner(slug)');
  url.searchParams.set('is_published','eq.true');
  url.searchParams.set('deleted_at','is.null');
  url.searchParams.set('order','sort_order.asc,slug.asc');
  const response = await fetch(url, { headers: {apikey:key}, redirect:'error' });
  if (!response.ok) throw Error('Could not read the public catalog: ' + response.status);
  const data = await response.json();
  return data.filter(a=>shelves.some(s=>s.slug===a.collections.slug) && !(a.slug==='dunno' && a.title==='Dunno' && a.card_image_url==='/anime/question.webp'))
    .map(a=>({id:a.id,slug:a.slug, title:a.title, collectionSlug:a.collections.slug, cardImageUrl:a.card_image_url,
      synopsis:a.synopsis??'',editorNote:a.editor_note??'',streamingProviders:a.streaming_providers??[],detailImageUrl:a.detail_image_url??'', sortOrder:a.sort_order,
      artworkLocked:a.artwork_locked, focalX:a.focal_x??50, focalY:a.focal_y??50}));
}
const refresh = process.argv.includes('--refresh') || (process.env.VERCEL && process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_PUBLISHABLE_KEY);
if (process.argv.includes('--build') && !refresh) process.exit(0);
const entries = refresh ? await publishedCatalog() : JSON.parse(await readFile('scripts/published.json','utf8'));
if (!entries.length) throw Error("Refusing to replace the catalog with an empty list");
const output = 'public/anime/responsive';
await mkdir(output, { recursive: true });
// Re-encode saved posters without contacting providers. Remote covers use their largest saved size.
const reencode = process.argv.includes('--reencode');
const sources = {};
async function prepare(item) {
  if (!/^[a-z0-9-]+$/.test(item.slug)) throw Error("Invalid slug");
  const url = preferredCover(item.slug,item.cardImageUrl,item.artworkLocked) || item.cardImageUrl;
  const saved = existing[url];
  if (saved?.avif && !reencode && !process.argv.includes('--force')) {
    sources[url]=saved;
    return;
  }
  let data, keep = false;
  if (/^\/anime\/[a-zA-Z0-9_ .-]+\.(jpe?g|png|webp|avif|gif)$/.test(url)) {
    data = await readFile('public' + url);
  } else if (reencode && saved) {
    data = await readFile('public' + saved.base + '-' + saved.widths.at(-1) + '.webp');
    keep = true;
  } else {
    if (!['https://media.kitsu.app','https://cdn.myanimelist.net','https://s4.anilist.co'].includes(new URL(url).origin)) throw Error('Unsupported poster origin');
    const response = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(45000)});
    if (!response.ok) throw Error(url + ' ' + response.status);
    data = Buffer.from(await response.arrayBuffer());
  }
  sources[url] = await createPoster(item.slug,data,{keep});
}
const originals = await readJson('scripts/original-art.json');
// Saved years keep their artwork after a show leaves the archive.
const years = await readJson('scripts/history.json');
const artwork = [
  ...entries,
  ...originals.filter(({image})=>!image.endsWith('.gif')).map(({slug,image:cardImageUrl})=>({slug:'original-'+slug,cardImageUrl})),
  ...years.flatMap(year=>year.shows).map(({slug,image:cardImageUrl})=>({slug:'history-'+slug,cardImageUrl})),
  ...shelves.filter(s=>s.coverImageUrl).map(s=>({slug:'shelf-'+s.slug,cardImageUrl:s.coverImageUrl})),
  ...entries.flatMap(a=>{
    const image = preferredPortrait(a.slug,a.detailImageUrl||a.cardImageUrl,a.artworkLocked);
    return image ? [{slug:a.slug+'-detail',cardImageUrl:image}] : [];
  }),
  ...entries.filter(a=>a.detailImageUrl && a.detailImageUrl!==a.cardImageUrl).map(a=>({...a,cardImageUrl:a.detailImageUrl}))
];
const unique = [...new Map(artwork.map(item=>[preferredCover(item.slug,item.cardImageUrl,item.artworkLocked)||item.cardImageUrl,item])).values()];
for(let i=0;i<unique.length;i+=4){
  await Promise.all(unique.slice(i,i+4).map(async item=>{
    try { await prepare(item); } catch(error) { console.error(item.slug,error.message);process.exitCode=1; }
  }));
}
if (process.exitCode) throw Error("Posters incomplete. The existing manifest was retained.");
if (refresh) await writeFile('scripts/settings.json', JSON.stringify(settings,null,2)+'\n');
if (refresh) await writeFile('scripts/shelves.json', JSON.stringify(shelves,null,2)+'\n');
if (refresh) await writeFile('scripts/published.json', JSON.stringify(entries,null,2)+'\n');
await writeFile('src/lib/posters.json', JSON.stringify(Object.fromEntries(Object.entries(sources).sort()),null,2)+'\n');
