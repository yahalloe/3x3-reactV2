export interface PositionedItem {
  id: string;
  sortOrder: number;
}

// Stored collection order reserves zero for the homepage; shelf boards start at zero.
export function collectionPositions<T extends PositionedItem & { slug: string }>(items: T[]): T[] {
  return items.filter((item) => item.slug !== "favorites").map((item) => ({ ...item, sortOrder: item.sortOrder - 1 }));
}

/** The nine spots of a shelf. An `order` of ids comes first, then each item's own spot. */
export function boardPositions<T extends PositionedItem>(items: T[], order: (string | null)[] = []) {
  // Resolve legacy collisions consistently, independent of database response order.
  const ordered = [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  const slots = Array.from({ length: 9 }, (_, index) => order[index] ? ordered.find((item) => item.id === order[index]) : undefined);
  for (const item of ordered) {
    const { sortOrder: spot } = item;
    if (!slots.includes(item) && spot >= 0 && spot < 9 && Number.isInteger(spot)) slots[spot] ??= item;
  }
  const displaced = ordered.filter((item) => !slots.includes(item));
  const overflow: T[] = [];
  // Reserve all valid positions first, then fit displaced titles into empty cells.
  // Real gaps remain empty; only a genuinely full board needs an overflow row.
  for (const item of displaced) {
    const empty = slots.findIndex((slot) => slot === undefined);
    if (empty === -1) overflow.push(item);
    else slots[empty] = item;
  }
  return { slots, overflow };
}

export function firstFreePosition(items: PositionedItem[], currentId?: string): number {
  const occupied = new Set(items.filter((item) => item.id !== currentId).map((item) => item.sortOrder));
  return Array.from({ length: 9 }, (_, index) => index).find((index) => !occupied.has(index)) ?? -1;
}

export function positionIsAvailable(items: PositionedItem[], position: number, currentId?: string): boolean {
  return Number.isInteger(position) && position >= 0 && position < 9 &&
    !items.some((item) => item.id !== currentId && item.sortOrder === position);
}

export function passwordValidation(current: string, next: string, confirmation: string): string | null {
  if (!current) return "Enter your current password.";
  if (next.length < 8) return "Use at least 8 characters for your new password.";
  if (next !== confirmation) return "The new passwords do not match.";
  if (current === next) return "Choose a different password from your current one.";
  return null;
}

// A draft may predate another publication or a change in collection capacity.
export function draftPosition(items: PositionedItem[], position: number, id: string) {
  return positionIsAvailable(items, position, id) ? position : firstFreePosition(items, id);
}

/** Move a show to another spot. If the spot is taken, the two shows trade places. */
export function moveToSpot<T>(spots: T[], from: number, to: number): T[] {
  const next = [...spots];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
