import "./styles/archive.css";
import {usePageMetadata} from "./lib/usePageMetadata";
import { History } from "./pages/History";
import {configured, needsEditor} from "./lib/archiveData";
import { useEffect } from "react";
import { lazy, Suspense } from "react";
import { useLocation, Route, Routes } from "react-router-dom";
import { Home } from "./pages/Home";
const Detail = lazy(() => import("./components/AnimePage").then(({ AnimePage }) => ({ default: AnimePage })));
import { About } from "./pages/About";
import { NotFound } from "./pages/NotFound";

import { ScrollToTop } from "./components/utils/ScrollToTop";
import { SiteNavigation } from "./components/SiteNavigation";
import { ContentNotice } from "./components/ContentNotice";
import { PageSkeleton } from "./components/PageSkeleton";
import { Collections } from "./pages/Collections";

const Admin = lazy(() => import("./pages/Admin").then((module) => ({ default: module.Admin })));

function App({ AnimePage = Detail }: { AnimePage?: React.ComponentType } = {}) {
  usePageMetadata();
  const admin = useLocation().pathname.startsWith("/admin");
  useEffect(() => {
    if (!configured) return;
    let disposed = false;
    let stop: (()=>void) | undefined;
    function start() {
      if (!needsEditor() || stop) return;
      void import("./lib/editorIdle").then(({watchEditorSession})=>{
        if (!disposed && !stop) stop = watchEditorSession();
      });
    }
    start();
    window.addEventListener("storage",start);
    return () => { disposed=true; stop?.(); window.removeEventListener("storage",start); };
  }, [admin]);
  return (
    <div className={admin?undefined:"archive"}>
      <ScrollToTop />
      {!admin && <SiteNavigation />}
      <ContentNotice />
      <div id="main-content" tabIndex={-1}>
      <Routes>
        {["/", "/romcom", "/drama", "/music", "/collection/:slug"].map(path =>
          <Route key={path} path={path} element={<Home />} />)}
        <Route path="/anime/:id" element={<Suspense fallback={<PageSkeleton />}><AnimePage /></Suspense>} />
        <Route path="/collections" element={<Collections />} />
        <Route path="/admin" element={<Suspense fallback={<PageSkeleton />}><Admin /></Suspense>} />

        <Route path="/history" element={<History />} />
        <Route path="/about" element={<About />} />

        <Route path="*" element={<NotFound />} />
      </Routes>
      </div>
    </div>
  );
}

export default App;
