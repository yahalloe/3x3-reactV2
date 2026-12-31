import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { useEnhanced } from "./useEnhanced";

const darkDevice = "(prefers-color-scheme: dark)";
function watchDevice(changed: () => void) {
  const query = matchMedia(darkDevice);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

/** Whether the dark theme is on, and a way to switch it. */
export function useTheme(): [dark: boolean, toggle: () => void] {
  const [stored, set] = useState(() => {
    if (import.meta.env.SSR) return null;
    try {
      return localStorage.getItem("archive.theme");
    } catch {
      return null;
    }
  });
  // Follow the device until the visitor picks a theme.
  const device = useSyncExternalStore(watchDevice, () => matchMedia(darkDevice).matches, () => false);
  const enhanced = useEnhanced();
  const dark = enhanced && (stored ? stored === "dark" : device);
  useLayoutEffect(() => {
    // index.html already set the theme. Leave it alone until hydration catches up.
    if (!enhanced) return;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = dark ? "#191a23" : "#fffcf7";
  }, [enhanced, dark]);
  return [dark, () => {
    const next = dark ? "light" : "dark";
    set(next);
    try {
      localStorage.setItem("archive.theme", next);
    } catch {
      /* session only */
    }
  }];
}
