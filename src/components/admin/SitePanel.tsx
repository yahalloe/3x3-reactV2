import { useEffect, useState, type RefObject } from "react";
import type { Collection, SiteSettings } from "../../content/ContentProvider";
import { restoreSettings, settingsPayload } from "../../lib/editorPayloads";
import { DraftBar, type DraftHandle } from "./DraftBar";
import { Field, SectionTitle, TextArea } from "./EditorControls";

export interface PanelProps {
  account: string;
  bar: RefObject<DraftHandle | null>;
  onPublishing: (busy: boolean) => void;
  onPublished: () => Promise<void>;
}

const fields = [["homeTitle", "Homepage title"], ["aboutTitle", "About title"], ["footerText", "Footer text"]] as const;

/** The homepage introduction and the text around the archive. */
export function SitePanel({ home, settings, account, bar, introBar, onPublishing, onPublished }: PanelProps & {
  home?: Collection; settings: SiteSettings; introBar: RefObject<DraftHandle | null>;
}) {
  const [intro, setIntro] = useState<{ text: string; revision: number } | null>(null);
  const [form, setForm] = useState(settings);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setForm(settings); }, [settings, dirty]);
  const change = (patch: Partial<SiteSettings>) => { setDirty(true); setForm(current => ({ ...current, ...patch })); };

  return <>
    {home && <section className="admin-panel max-w-3xl mb-5 grid gap-4">
      <SectionTitle title="Main 3×3">This introduction appears above the first collection on desktop and mobile.</SectionTitle>
      <TextArea label="Main 3×3 description" rows={3} value={intro?.text ?? home.description}
        onChange={text => setIntro({ text, revision: intro?.revision ?? home.revision! })} />
      <DraftBar key={home.id + ":" + (intro?.revision ?? home.revision)} ref={introBar}
        entity="collections" id={home.id} account={account}
        payload={{ description: intro?.text ?? home.description }} original={{ description: home.description }}
        baseRevision={intro?.revision ?? home.revision!}
        dirty={intro !== null && intro.text !== home.description}
        onRestore={payload => setIntro({ text: String(payload.description ?? home.description), revision: home.revision! })}
        onDiscard={() => setIntro(null)} onPublishing={onPublishing}
        onPublished={async () => { await onPublished(); setIntro(null); }} />
    </section>}
    <section className="admin-panel max-w-3xl">
      <SectionTitle title="Site text">Edit the homepage title, footer and About page.</SectionTitle>
      <form onSubmit={event => event.preventDefault()} className="grid gap-5">
        {fields.map(([key, label]) => <Field key={key} label={label} value={form[key]} onChange={value => change({ [key]: value })} />)}
        <TextArea label="About text" value={form.aboutBody} onChange={aboutBody => change({ aboutBody })} />
        <DraftBar key={"site:" + form.revision} ref={bar} entity="site_settings" id="true" account={account}
          payload={settingsPayload(form)} original={settingsPayload(settings)} baseRevision={form.revision ?? 1}
          dirty={dirty && JSON.stringify(settingsPayload(form)) !== JSON.stringify(settingsPayload(settings))}
          onRestore={payload => { setDirty(true); setForm(current => restoreSettings(current, payload)); }}
          onDiscard={() => { setDirty(false); setForm(settings); }}
          onPublishing={onPublishing} onPublished={async () => { await onPublished(); setDirty(false); }} />
      </form>
    </section>
  </>;
}
