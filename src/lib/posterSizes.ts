// Match .wrap and .grid in archive.css. The browser applies device pixel ratio.
export function posterSizes(count: number, compact: boolean) {
  if (count === 1) return "(max-width: 1100px) min(91vw, 640px), min(86vw, 640px)";
  const mobile = compact && count === 9 ? "calc((91vw - 16px) / 3)"
    : compact && count === 8 ? "calc((91vw - 8px) / 2)" : "91vw";
  const larger = count === 8
    ? "(max-width: 900px) calc((91vw - 42px) / 4), (max-width: 1100px) calc((91vw - 54px) / 4), min(21.5vw - 13px, 297px)"
    : "(max-width: 900px) calc((91vw - 28px) / 3), (max-width: 1100px) calc((91vw - 36px) / 3), min((86vw - 36px) / 3, 402px)";
  return '(max-width: 640px) ' + mobile + ', ' + larger;
}

export function stripSizes(count: number) {
  const gaps = (count - 1) * 3;
  return '(max-width: 640px) calc((91vw - ' + gaps + 'px) / ' + count +
    '), (max-width: 1100px) calc((45.5vw - ' + (12 + gaps) + 'px) / ' + count +
    '), calc((min(43vw, 620px) - ' + (12 + gaps) + 'px) / ' + count + ')';
}
