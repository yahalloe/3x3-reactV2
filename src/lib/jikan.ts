// Pin the archive's entries to the intended series rather than a title-search sequel.
const catalogIds: Record<string, number> = {
  hyouka: 12189, edgerunner: 42310, frieren: 52991, monogatari: 5081,
  suzumiya: 849, madeInAbyss1: 34599, hunter: 11061, bunnyGirl: 37450,
  "86": 41457, oregairu: 14813, chuunibyou: 14741, bokuyaba: 52578,
  saekano: 23277, tamako: 21647, nisekoi: 18897, kaguyasama: 37999,
  goldenTime: 17895, makeine: 57524, erased: 31043, maomao: 54492,
  sakuraSou: 13759, rere: 34561,
  "made-in-abyss": 34599, "hunter-x-hunter": 11061, "bunny-girl-senpai": 37450,
  "86-eighty-six": 41457, "the-dangers-in-my-heart": 52578,
  "tamako-love-story": 21647, "kaguya-sama": 37999, "golden-time": 17895,
  "the-apothecary-diaries": 54492, sakurasou: 13759, "re-creators": 34561,
};

export function knownMalId(slug: string): number | undefined {
  const match = /^mal-([1-9]\d*)$/.exec(slug);
  return match ? Number(match[1]) : catalogIds[slug];
}

/** A show found by the anime search. The shape and this file's name date from Jikan, which closed in October 2026. */
export interface JikanSearchResult {
  malId: number | null;
  source?: "kitsu";
  kitsuId?: string;
  title: string;
  type: string | null;
  year: number | null;
  imageUrl: string | null;
  synopsis: string | null;
}

export function animeImportFields(entry: JikanSearchResult) {
  return {
    slug: entry.malId ? `mal-${entry.malId}` : `kitsu-${entry.kitsuId}`,
    title: entry.title,
    cardImageUrl: entry.imageUrl ?? "",
    detailImageUrl: entry.imageUrl ?? "",
    synopsis: entry.synopsis ?? "",
  };
}
