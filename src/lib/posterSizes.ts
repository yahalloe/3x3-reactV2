// Match .wrap, .home, .grid and .strip in archive.css. Panels overlap their
// neighbors by --s on each side, so a middle panel is 2 * --s wider than its
// column. The browser applies device pixel ratio.
export function posterSizes(count: number, compact: boolean) {
  const wide = "min(60.72vw, 898px)"; // 66% of .wrap
  if (count === 1) return `(max-width: 640px) calc(100vw - 32px), (max-width: 999px) calc(92vw - 36px), calc(${wide} - 36px)`;
  const mobile = compact && count === 9 ? "calc((100vw - 42px) / 3 + 4px)"
    : compact && count === 8 ? "calc((100vw - 35px) / 2 - 4px)" : "calc(100vw - 32px)";
  const cols = count === 8 ? 4 : 3;
  const space = 30 + 10 * (cols - 1);
  return `(max-width: 640px) ${mobile}, (max-width: 999px) calc((92vw - ${space}px) / ${cols} + 8px), calc((${wide} - ${space}px) / ${cols} + 14px)`;
}

export function stripSizes(count: number) {
  const space = 26 + 10 * (count - 1);
  return `(max-width: 820px) calc((92vw - ${space - 6}px) / ${count} + 8px), calc((min(55.2vw, 816px) - ${space}px) / ${count} + 18px)`;
}
