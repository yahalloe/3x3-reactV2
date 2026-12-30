export function label(c: { title: string }) {
  return (
    (
      {
        "All-time favorites": "Favorites",
        "The romcom shelf": "Romcom",
        "The drama shelf": "Drama",
        "The music shelf": "Music",
      } as Record<string, string>
    )[c.title] ?? c.title.replace(/ 3[x×]3$/i, "")
  );
}
/** The heading above a collection, without its 3×3. */
export function boardTitle(c: { slug: string; title: string }, homeTitle: string) {
  return c.slug === "favorites"
    ? homeTitle.replace(/yahalloe?['’]s/i, "Yahallo’s").replace(/\s*3[x×]3$/i, "")
    : label(c);
}
export const notes: Record<string, string> = {
  hyouka: "My most rewatched show. The foreshadowing still gets me.",
  edgerunner: "The best show of 2022. Hands down.",
  frieren: "Fern’s pout. Her chemistry with Stark. Chef’s kiss.",
  monogatari:
    "“Renai Circulation” got me to watch. The sheer weirdness kept me there.",
  suzumiya:
    "Imagine being the only one in the club who doesn’t know you can rewrite reality.",
  "made-in-abyss":
    "Riko’s mother might be at the bottom. Getting down is the easy part.",
  "hunter-x-hunter":
    "Gon goes looking for his father and finds Killua along the way.",
  "bunny-girl-senpai":
    "A crowded library, a girl in bunny ears, and only one person who can see her.",
  "86-eighty-six": "Those last two episodes were worth every day of the wait.",
  oregairu:
    "Three people who can barely talk to each other start solving everyone else’s problems.",
  chuunibyou:
    "Yuta wants to leave his imaginary powers behind. Rikka has other plans.",
  "the-dangers-in-my-heart":
    "A quiet corner of the school library becomes a very unlikely meeting place.",
  saekano:
    "Making a dating sim gets complicated when the heroine is a classmate.",
  "tamako-love-story":
    "How do you confess to someone you’ve known your whole life?",
  nisekoi: "A fake relationship, a locked pendant, and far too many keys.",
  "kaguya-sama": "Two geniuses. Three little words. Neither one will go first.",
  "golden-time":
    "Banri gets a fresh start at college, even if his past won’t let go.",
  makeine: "All you need to know is that Yanami has her own calorie tracker.",
  erased: "A tense mystery that knows exactly when to slow down.",
  "the-apothecary-diaries":
    "Maomao’s curiosity and sharp wit make every case a pleasure.",
  sakurasou: "Warm, chaotic, and unexpectedly sincere. An easy one to revisit.",
  "mal-49233": "Tanya’s idea of a quiet desk job keeps getting further away.",
  "mal-28851":
    "Years after bullying Shoko, Shoya tries to find a way to say sorry.",
  "mal-61316": "A tower beyond the desert might hold the answers Subaru needs.",
  "mal-32281": "Pretty good movie, ngl.",
  "mal-17729": "The guilty pleasure I end up bingeing every couple of years.",
  "re-creators": "A love letter to anime and the people who make it.",
};

// Cards are links. Exclude spoiler disclosures, embedded players, profile fields and web addresses.
export function cardExcerpt(note: unknown) {
  if (typeof note !== "string") return "";
  return note.split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => !/^(spoiler|spotify|favorite character|first watched|favorite soundtrack)\s*:/i.test(line))
    .map(line => line.replace(/^[>-]\s+/, "").replace(/(\*\*|\*|~~|`)(.+?)\1/g, "$2"))
    .join(" ").replace(/\s*\(https:\/\/[^\s)]+\)|\s*https:\/\/\S+/g, "").replace(/\s+/g, " ").trim().slice(0, 300);
}
