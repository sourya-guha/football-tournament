import { useSyncExternalStore } from "react";

const never = () => () => {};

/** False on the server and while hydrating, then true. True from the start when a page is opened from another one. */
export const useHydrated = () => useSyncExternalStore(never, () => true, () => false);
