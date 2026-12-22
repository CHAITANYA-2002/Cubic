import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/**
 * False in prerendered HTML and during hydration, true once React owns the page.
 * Forms use it to keep their submit button disabled until their handlers are attached, so a
 * visitor who submits before hydration never sends the form natively (and never puts their
 * details in the URL).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
