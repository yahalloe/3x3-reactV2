import type { Anime, Collection, SiteSettings } from '../content/ContentProvider';
import type { Payload } from './editorDrafts';
export type AnimeForm = Omit<Anime,'editorNote'|'collectionSlug'> & {editorNote:string};
export const animePayload=(a:AnimeForm):Payload=>({collection_id:a.collectionId,slug:a.slug,title:a.title,card_image_url:a.cardImageUrl,detail_image_url:a.detailImageUrl||a.cardImageUrl,synopsis:a.synopsis,editor_note:a.editorNote,streaming_providers:a.streamingProviders,sort_order:a.sortOrder,is_published:a.isPublished,artwork_locked:a.artworkLocked??false,focal_x:a.focalX??50,focal_y:a.focalY??50});
export const restoreAnime=(a:AnimeForm,p:Payload):AnimeForm=>({...a,collectionId:String(p.collection_id??a.collectionId),slug:String(p.slug??a.slug),title:String(p.title??a.title),cardImageUrl:String(p.card_image_url??a.cardImageUrl),detailImageUrl:String(p.detail_image_url??a.detailImageUrl),synopsis:String(p.synopsis??a.synopsis),editorNote:String(p.editor_note??a.editorNote),streamingProviders:(p.streaming_providers??a.streamingProviders) as Anime['streamingProviders'],sortOrder:Number(p.sort_order??a.sortOrder),isPublished:typeof p.is_published==='boolean'?p.is_published:a.isPublished,artworkLocked:typeof p.artwork_locked==='boolean'?p.artwork_locked:a.artworkLocked,focalX:Number(p.focal_x??a.focalX??50),focalY:Number(p.focal_y??a.focalY??50)});
export const collectionPayload=(c:Collection):Payload=>({slug:c.slug,title:c.title,eyebrow:c.eyebrow,description:c.description,cover_image_url:c.coverImageUrl,sort_order:c.sortOrder+1,is_published:c.isPublished});
export const restoreCollection=(c:Collection,p:Payload):Collection=>({...c,slug:String(p.slug??c.slug),title:String(p.title??c.title),eyebrow:String(p.eyebrow??c.eyebrow),description:String(p.description??c.description),coverImageUrl:String(p.cover_image_url??c.coverImageUrl),sortOrder:p.sort_order===undefined?c.sortOrder:Number(p.sort_order)-1,isPublished:typeof p.is_published==='boolean'?p.is_published:c.isPublished});
export const settingsPayload=(s:SiteSettings):Payload=>({home_title:s.homeTitle,archive_label:s.archiveLabel,about_title:s.aboutTitle,about_body:s.aboutBody,footer_text:s.footerText});
export const restoreSettings=(s:SiteSettings,p:Payload):SiteSettings=>({...s,homeTitle:String(p.home_title??s.homeTitle),archiveLabel:String(p.archive_label??s.archiveLabel),aboutTitle:String(p.about_title??s.aboutTitle),aboutBody:String(p.about_body??s.aboutBody),footerText:String(p.footer_text??s.footerText)});

/** Compare two payloads. Postgres returns the fields of a saved draft in its own order. */
export function samePayload(a: Payload, b: Payload) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(key => JSON.stringify(a[key]) === JSON.stringify(b[key]));
}

const fieldNames: Record<string, string> = {
  title: "Title", slug: "Web address", description: "Description", synopsis: "Synopsis",
  editor_note: "Archive note", streaming_providers: "Where to watch",
  card_image_url: "Artwork", detail_image_url: "Artwork", artwork_locked: "Artwork",
  focal_x: "Framing", focal_y: "Framing", collection_id: "Placement", sort_order: "Placement",
  is_published: "Visibility", home_title: "Homepage title", about_title: "About title",
  about_body: "About text", footer_text: "Footer text",
};
/** Names of the fields that publishing would change, for the confirmation. */
export function changedFields(before: Payload, after: Payload) {
  const changed = Object.keys(after).filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  return [...new Set(changed.map(key => fieldNames[key] ?? key))];
}
