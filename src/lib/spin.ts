/** Shuffle runs through this many posters, or up to one lap more, in this many seconds. */
export const SPIN_POSTERS = 13;
export const SPIN_SECONDS = 1.6;

/** The show to open so that the spin ends on the pick. */
export const spinStart = (pick: number, count: number) =>
  (((pick - SPIN_POSTERS) % count) + count) % count;

/** How far a spin has come. It opens at full speed, then slows down onto the show. */
export const spun = (time: number) => 1 - (1 - Math.min(1, time)) ** 3;
