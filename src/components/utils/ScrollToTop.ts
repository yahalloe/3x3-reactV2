import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

export function ScrollToTop() {
  const { pathname, state } = useLocation();
  const navigation = useNavigationType();
  const previous = useRef(pathname);
  const carouselChange = navigation === "REPLACE" && state?.carousel === true;

  useLayoutEffect(() => {
    const changed = previous.current !== pathname;
    previous.current = pathname;
    if (carouselChange) return;

    window.scrollTo({ top: 0, behavior: "instant" });
    if (changed) {
      document.getElementById("main-content")?.focus({ preventScroll: true });
    }
  }, [pathname, carouselChange]);

  return null;
}
