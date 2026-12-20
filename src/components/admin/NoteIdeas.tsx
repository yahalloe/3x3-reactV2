// Suggestions are never inserted or published without an editor action.
const ideas: Record<string,string> = {
  edgerunner: "It's the best show of 2022. Hands down. Night City looks like a place where you can become anyone, and then you see what David has to give up to get there. That quiet trip to the moon hits a little harder the second time around.",
  monogatari: "I came for Renai Circulation. I’d already watched most of the popular shows, and then I found this weird little world where a whole conversation could feel like an action scene.",
  suzumiya: "Kyon just wants a normal school year. Haruhi wants aliens, time travelers, and espers. Watching him try to keep a straight face while all three sit in the clubroom is half the fun.",
  "made-in-abyss": "Every new layer looks like a place worth exploring. Then the show reminds you what it costs to climb back up. Somehow the music still makes the next descent sound like a good idea.",
  "hunter-x-hunter": "Gon and Killua can spend an episode figuring out a game and make it feel like the most important thing in the world. Their friendship gives even the strangest detours a reason to matter.",
  "bunny-girl-senpai": "The title gets your attention, but the way Sakuta and Mai talk to each other is the real draw. One minute they’re trading insults and the next they’ve said something painfully honest."
};

export function NoteIdeas({slug, note, update}: {slug:string;note:string;update:(value:string)=>void}) {
  const idea = Object.hasOwn(ideas, slug) ? ideas[slug] : undefined;
  return <details className="import-panel">
    <summary>Personal notes and soundtrack</summary>
    {idea && <div className="mb-4">
      <p className="studio-caption">Draft to personalize</p>
      <p className="my-2">{idea}</p>
      <button type="button" className="editor-secondary-button" disabled={note.includes(idea)}
        onClick={()=>update((note.trim() && !idea.startsWith(note.trim()) ? note.trim()+"\n\n" : "")+idea)}>Use draft</button>
    </div>}
    <p className="text-sm">Add a line to Your take, then fill in the details. Spoilers stay hidden until opened.</p>
    <div className="mt-3 flex flex-wrap gap-2">
      {["Favorite character", "First watched", "Favorite soundtrack", "Spoiler", "Spotify"].map(label =>
        <button type="button" key={label} className="editor-secondary-button"
          onClick={()=>update((note ? note+"\n" : "")+label+": ")}>{label}</button>)}
    </div>
    <p className="studio-caption">For Spotify, paste a public open.spotify.com track link after the label.</p>
  </details>;
}
