import type { MouseEvent } from "react";
import type { NavigateFunction } from "react-router-dom";
import { loadedDetail } from "./detailPage";

const name = "poster";
let arrived: (() => void) | undefined;
let moving: Promise<unknown> = Promise.resolve();

/** Resolves once the poster that is opening, if any, has reached its place. */
export const posterMoved = () => moving;

/** Called by App once a new route is in the document. */
export function routeRendered() {
  arrived?.();
  arrived = undefined;
}

function onScreen(element: HTMLElement) {
  const { top, bottom } = element.getBoundingClientRect();
  return bottom > 0 && top < innerHeight;
}

/** Navigate while one poster moves to its place on the next page. Falls back to a plain navigation. */
export function movePoster(poster: HTMLElement | null, navigate: () => void, destination: string) {
  if (!poster || !document.startViewTransition || !loadedDetail() ||
      matchMedia("(prefers-reduced-motion: reduce)").matches) {
    navigate();
    return;
  }
  let target: HTMLElement | null = null;
  poster.style.viewTransitionName = name;
  const transition = document.startViewTransition(async () => {
    poster.style.viewTransitionName = "";
    await new Promise<void>((resolve) => {
      arrived = resolve;
      // The page is frozen while this runs, so never wait long for the route.
      setTimeout(resolve, 400);
      navigate();
    });
    target = document.querySelector<HTMLElement>(destination);
    if (target && onScreen(target)) target.style.viewTransitionName = name;
  });
  // A skipped transition still navigates.
  transition.ready.catch(() => {});
  moving = transition.finished.catch(() => {}).finally(() => {
    if (target) target.style.viewTransitionName = "";
  });
}

/** Take over an ordinary click on a link. New tabs and modified clicks keep their usual behavior. */
export function followPoster(
  event: MouseEvent<HTMLAnchorElement>, navigate: NavigateFunction, poster: HTMLElement | null, destination: string,
) {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const to = event.currentTarget.getAttribute("href")!;
  movePoster(poster, () => void navigate(to), destination);
}

export const showPoster = "#show .frame[aria-hidden=false]";
export const boardPoster = (slug: string) => `.grid [data-show="${slug}"] .cover`;
