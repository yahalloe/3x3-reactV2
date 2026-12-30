import type { ComponentType } from "react";

let loaded: ComponentType | undefined;

// The show page has its own chunk. Once it is here, it can render without a skeleton.
export const loadDetail = () =>
  import("../components/AnimePage").then(({ AnimePage }) => {
    loaded = AnimePage;
    return { default: AnimePage };
  });

export const loadedDetail = () => loaded;
