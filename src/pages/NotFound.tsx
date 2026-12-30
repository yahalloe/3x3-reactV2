import { Link } from "react-router-dom";
import { useEffect } from "react";
import { Footer } from "../components/Footer";
import { Mark } from "../components/ArchiveIcon";

export function NotFound() {
  useEffect(() => { document.title = "Page not found · Yahallo’s Anime Archive"; }, []);
  return <>
    <main className="wrap intro">
      <h1>Page <Mark>404</Mark></h1>
      <div className="speaker" style={{ marginTop: 28 }}>
        <img src="/yahallo.svg" alt="" width="48" height="46" />
        <p className="bubble">We couldn’t find this page.</p>
      </div>
      <Link className="history-link" to="/">Return to the archive</Link>
    </main>
    <Footer />
  </>;
}
