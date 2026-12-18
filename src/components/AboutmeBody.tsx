import { Header } from "./Header";
import { animePickerUrl } from "../lib/publicNavigation";
import { BackButton } from "../components/BackButton";
import { useContent } from "../content/ContentProvider";

export function AboutmeBody() {
  const { settings } = useContent();
  return (
    <main className="page-surface min-h-[65vh]">
      <Header title={settings.aboutTitle} />
      <div className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
        <p className="section-label mb-5">Behind the list</p>
        <div className="border-l-2 border-coral-400 pl-5 text-lg leading-8 text-zinc-300 sm:text-xl sm:leading-9">
          <p>
            {settings.aboutBody}
          </p>
          <p className="pt-6">I was such a weeb that I even studied Japanese.</p>
          <p className="pt-6">I also made an open-source anime picker that lets you find something to rewatch from your own list. If you're interested, check it out <a href={animePickerUrl} target="_blank" rel="noreferrer" className="font-bold text-coral-300 transition hover:text-coral-200">on Anime Picker</a>.</p>
          <p className="pt-6">
            Feel free to reach out to me on{" "}
            <a className="font-bold text-coral-300 transition hover:text-coral-200" href="https://github.com/yahalloe" target="_blank" rel="noopener noreferrer">Github.</a>
          </p>
        </div>
        <div className="pt-10">
          <BackButton />
        </div>
      </div>
    </main>
  );
}
