import { Link } from "react-router-dom";
import { useEffect } from "react";
import { Footer } from "../components/Footer";
import { Mark } from "../components/ArchiveIcon";

export function NotFound() {
  useEffect(() => { document.title = "Page not found · Yahallo’s Anime Archive"; }, []);
  return <>
    <main className="wrap intro">
      <h1>Page <Mark>404</Mark></h1>
      <p className="description" style={{ marginTop: 14 }}>We couldn’t find this page.</p>
      <Link className="history-link" to="/">Return to the archive</Link>
    </main>
    <Footer />
  </>;
}
