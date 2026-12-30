import { Link } from "react-router-dom";
import { Footer } from "../components/Footer";
import { Icon, Mark } from "../components/ArchiveIcon";
import { useContent } from "../content/ContentProvider";
export function About() {
  const { settings } = useContent();
  return (
    <>
      <main className="wrap profile" id="about">
        <div>
          <h1>
            {settings.aboutTitle === "About me" ? (
              <>
                About <Mark>me</Mark>
              </>
            ) : (
              settings.aboutTitle
            )}
          </h1>
          <img className="portrait" src="/yahallo.svg" alt="" width="48" height="46" />
        </div>
        <div className="bio bubble">
          <p>{settings.aboutBody}</p>
          <p>I was such a weeb that I even studied Japanese.</p>
          <p>
            I also built <a href="https://picker.yahallo.me">Anime Picker</a>,
            an open-source tool for choosing what to rewatch from your own list.
          </p>
          <p>
            You can find me on <a href="https://github.com/yahalloe">GitHub</a>{" "}
            and{" "}
            <a href="https://myanimelist.net/profile/yahalloe">MyAnimeList</a>.
          </p>
          <Link className="history-link" to="/">
            Browse my 3×3 <Icon name="chevron-right" />
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
