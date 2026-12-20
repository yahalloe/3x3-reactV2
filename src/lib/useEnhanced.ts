import { useSyncExternalStore } from "react";

// Render the same public snapshot on the server and during initial hydration.
const subscribe = () => () => {};
export function useEnhanced() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
