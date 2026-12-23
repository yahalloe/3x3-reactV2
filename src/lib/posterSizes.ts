// Match .wrap and .grid in archive.css. The browser applies device pixel ratio.
export function posterSizes(count: number, compact: boolean) {
  if (count === 1) return "min(91vw, 504px)";
  const mobile = compact && count === 9 ? "calc((91vw - 12px) / 3)"
    : compact && count === 8 ? "calc((91vw - 6px) / 2)" : "91vw";
  const larger = count === 8
    ? "(max-width: 760px) calc((91vw - 10px) / 2), (max-width: 1050px) calc((91vw - 15px) / 2), (max-width: 1100px) calc((91vw - 45px) / 4), min(21.5vw - 15px, 269px)"
    : "(max-width: 760px) calc((91vw - 20px) / 3), (max-width: 1100px) calc((91vw - 30px) / 3), min((86vw - 40px) / 3, 366px)";
  return '(max-width: 640px) ' + mobile + ', ' + larger;
}

export function stripSizes(count: number) {
  const gaps = (count - 1) * 3;
  return '(max-width: 640px) calc((91vw - ' + gaps + 'px) / ' + count +
    '), (max-width: 1100px) calc((45.5vw - ' + (12 + gaps) + 'px) / ' + count +
    '), calc((min(43vw, 568px) - ' + (12 + gaps) + 'px) / ' + count + ')';
}
