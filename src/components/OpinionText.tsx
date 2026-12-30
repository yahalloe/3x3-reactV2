import { useState, type ReactNode } from "react";

// Links come first so that their own punctuation is never read as formatting.
const formatting = /(https:\/\/[^\s<>()*`]+[^\s<>()*`.,!?:;'"]|\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|`[^`]+`)/g;

function inline(text: string): ReactNode {
  return text.split(formatting).map((part, index) => {
    if (part.startsWith("https://")) return <a key={index} className="note-link" href={part} target="_blank" rel="noreferrer">{part.slice(8).replace(/\/$/, "")}</a>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{inline(part.slice(2, -2))}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith("~~") && part.endsWith("~~")) return <s key={index}>{inline(part.slice(2, -2))}</s>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index} className="rounded bg-white/10 px-1">{part.slice(1, -1)}</code>;
    return part;
  });
}

function Track({id}: {id:string}) {
  const [playing,setPlaying] = useState(false);
  return playing
    ? <iframe title="Favorite soundtrack on Spotify" className="my-3 w-full rounded-xl" height="152"
        src={"https://open.spotify.com/embed/track/"+id} allow="encrypted-media; fullscreen" referrerPolicy="no-referrer" />
    : <button type="button" className="text-link" onClick={()=>setPlaying(true)}>Load Spotify player ↗</button>;
}

// Render only supported formatting as React nodes; saved HTML remains inert text.
export function OpinionText({ text }: { text: string }) {
  return <div className="whitespace-pre-wrap break-words">{text.split("\n").map((line, index) => {
    const track = /^Spotify: https:\/\/open\.spotify\.com\/track\/([a-zA-Z0-9]{22})(?:\?\S*)?$/.exec(line.trim());
    if (track) return <Track key={track[1]+index} id={track[1]}/>;
    if (line.startsWith("Spoiler: ")) return <details key={index} className="my-2">
      <summary>Show spoiler</summary>{inline(line.slice(9))}
    </details>;
    const field = /^(Favorite character|First watched|Favorite soundtrack): (.+)$/.exec(line);
    if (field) return <p key={index}><strong>{field[1]}</strong> · {inline(field[2])}</p>;
    if (line.startsWith("> ")) return <blockquote key={index} className="my-2 border-l-2 border-coral-300/50 pl-4 text-zinc-400">{inline(line.slice(2))}</blockquote>;
    if (line.startsWith("- ")) return <div key={index} className="flex gap-2"><span aria-hidden="true">•</span><span>{inline(line.slice(2))}</span></div>;
    return <div key={index} className="min-h-[1lh]">{inline(line)}</div>;
  })}</div>;
}
