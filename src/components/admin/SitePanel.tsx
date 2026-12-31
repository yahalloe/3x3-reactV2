import type { SiteSettings } from "../../content/ContentProvider";
import type { Shelf, SiteText } from "../../lib/studioModel";
import { Field, TextArea } from "./EditorControls";
import { DraftNote } from "./DraftNote";

/** The homepage introduction and the words around the archive. */
export function SitePanel({ site, home, onChange, onIntro, onRetry, onKeep, onDiscard }: {
  site: SiteText; home?: Shelf; onChange: (patch: Partial<SiteSettings>) => void; onIntro: (text: string) => void;
  onRetry: () => void; onKeep: (item: SiteText | Shelf) => void; onDiscard: (item: SiteText | Shelf) => void;
}) {
  const { form } = site;
  return <section className="page" aria-labelledby="site-heading">
    <h1 id="site-heading">Site text</h1>
    <p className="page-lead">The words around your shows. The title and introduction of a shelf can also be edited on its board.</p>
    <DraftNote item={site} onRetry={onRetry} onKeep={() => onKeep(site)} onDiscard={() => onDiscard(site)} />
    {home && <DraftNote item={home} name="the homepage introduction" onRetry={onRetry} onKeep={() => onKeep(home)} onDiscard={() => onDiscard(home)} />}
    <div className="card stack">
      <h2>Homepage</h2>
      <Field label="Homepage title" value={form.homeTitle} onChange={homeTitle => onChange({ homeTitle })} />
      {home && <TextArea label="Introduction" value={home.form.description} onChange={onIntro} />}
      <Field label="Footer text" value={form.footerText} required={false} onChange={footerText => onChange({ footerText })} />
    </div>
    <div className="card stack">
      <h2>About page</h2>
      <Field label="About title" value={form.aboutTitle} onChange={aboutTitle => onChange({ aboutTitle })} />
      <TextArea label="About text" rows={5} value={form.aboutBody} onChange={aboutBody => onChange({ aboutBody })} />
    </div>
  </section>;
}
