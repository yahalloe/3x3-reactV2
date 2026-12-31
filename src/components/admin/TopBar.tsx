import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { hapticTick } from "../../lib/haptics";
import { EditorIcon } from "./EditorIcon";

export type MenuItem = { label: string; note?: ReactNode; current?: boolean; run: () => void } | null;

/** Shelf tabs, search and the menu. A null in the menu draws a line. */
export function TopBar({ shelves, current, badge, menu, onShelf, onFind }: {
  shelves: { id: string; name: string; hidden: boolean }[];
  /** The open shelf, or nothing while another section is open. */
  current?: string;
  badge?: string; menu: MenuItem[]; onShelf: (id: string) => void; onFind: () => void;
}) {
  const tabs = useRef<HTMLElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const names = shelves.map(shelf => shelf.name).join();

  // Slide the underline to the open tab. It is measured, because the names have different lengths.
  useLayoutEffect(() => {
    const nav = tabs.current;
    if (!nav) return;
    const measure = () => {
      const tab = nav.querySelector<HTMLElement>("[aria-current]"), ink = nav.querySelector("i")!;
      ink.style.opacity = tab ? "1" : "0";
      if (!tab) return;
      const label = tab.firstElementChild as HTMLElement;
      ink.style.width = label.offsetWidth + "px";
      ink.style.translate = label.offsetLeft + "px 0";
    };
    measure();
    nav.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    for (const tab of nav.querySelectorAll("button")) observer.observe(tab);
    return () => observer.disconnect();
  }, [current, names]);

  return <header className="top-bar">
    <Link to="/" className="top-home" aria-label="View your site" title="View your site"><img src="/yahallo.svg" alt="" width="38" height="37" /></Link>
    <nav ref={tabs} className="tabs" aria-label="Shelves">
      {shelves.map(shelf => <button key={shelf.id} type="button" aria-current={current === shelf.id ? "page" : undefined} data-hidden={shelf.hidden || undefined}
        onClick={() => { if (current !== shelf.id) hapticTick(); onShelf(shelf.id); }}><span>{shelf.name}</span></button>)}
      <i aria-hidden="true" />
    </nav>
    {badge && <span className="local-badge">{badge}</span>}
    <div className="top-tools">
      <button type="button" className="round" aria-label="Find a show" title="Find a show (Ctrl or ⌘ K)" onClick={onFind}><EditorIcon name="find" /></button>
      <button type="button" className="round" aria-label="More" popoverTarget="studio-menu" onClick={event => {
        const { bottom, right } = event.currentTarget.getBoundingClientRect();
        popover.current!.style.top = bottom + 6 + "px";
        popover.current!.style.right = Math.max(10, document.documentElement.clientWidth - right) + "px";
      }}><EditorIcon name="more" /></button>
    </div>
    <div ref={popover} id="studio-menu" popover="auto">
      {menu.map((item, index) => item ? <button key={item.label} type="button" aria-current={item.current ? "page" : undefined}
        onClick={() => { popover.current?.hidePopover(); hapticTick(); item.run(); }}>{item.label}{item.note && <small>{item.note}</small>}</button>
        : <hr key={index} />)}
    </div>
  </header>;
}
